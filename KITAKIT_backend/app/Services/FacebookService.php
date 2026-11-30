<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\FacebookPostModel;
use Throwable;

/**
 * Facebook post captions (LLM or built-in template) and publishing through an n8n webhook.
 *
 * Publishing flow:
 *   1. POST to kitakit.n8nFacebookWebhookUrl with the caption, event details and a poster URL.
 *   2. n8n posts to the Facebook Page, then calls
 *      POST /api/webhooks/n8n/facebook-posts/{id}  (header X-Webhook-Secret)
 *      with {"status":"published","facebook_post_id":"...","post_url":"..."} or {"status":"failed","error_message":"..."}.
 *   If the webhook answers synchronously with facebook_post_id, the post is marked published immediately.
 */
class FacebookService
{
    private FacebookPostModel $posts;

    public function __construct()
    {
        helper(['kitakit', 'url']);
        $this->posts = new FacebookPostModel();
    }

    /**
     * @param array<string, mixed> $event
     *
     * @return array{caption: string, model: string}
     */
    public function generateCaption(array $event, ?string $tone = null): array
    {
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');

        if ($config->llmApiUrl !== '' && $config->llmApiKey !== '') {
            try {
                return ['caption' => $this->llmCaption($event, $tone), 'model' => $config->llmModel];
            } catch (Throwable $e) {
                log_message('error', 'LLM caption generation failed, using template: {message}', ['message' => $e->getMessage()]);
            }
        }

        return ['caption' => $this->templateCaption($event), 'model' => 'template'];
    }

    /**
     * @param array<string, mixed> $post
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed> updated post
     */
    public function publish(array $post, array $event): array
    {
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');

        if ($config->n8nFacebookWebhookUrl === '') {
            throw ApiException::unprocessable('Facebook publishing is not configured. Set kitakit.n8nFacebookWebhookUrl in .env.');
        }
        if (! in_array($post['status'], ['draft', 'failed'], true)) {
            throw ApiException::conflict('This post is already ' . $post['status'] . '.');
        }
        if (trim((string) $post['caption']) === '') {
            throw ApiException::validation(['caption' => 'Write or generate a caption before publishing.']);
        }

        $this->posts->update($post['id'], ['status' => 'publishing', 'error_message' => null]);

        $payload = [
            'post_id'      => (int) $post['id'],
            'caption'      => $post['caption'],
            'poster_url'   => $post['poster_path'] ? site_url('api/webhooks/n8n/facebook-posts/' . $post['id'] . '/poster') : null,
            'callback_url' => site_url('api/webhooks/n8n/facebook-posts/' . $post['id']),
            'event'        => [
                'id'         => (int) $event['id'],
                'title'      => $event['title'],
                'event_date' => $event['event_date'],
                'end_date'   => kitakit_event_end($event),
                'venue'      => kitakit_event_venue($event),
                'address'    => $event['address'],
                'category'   => $event['category'],
                'url'        => kitakit_event_link($event['slug']),
            ],
        ];

        try {
            $response = $this->http(20)->post($config->n8nFacebookWebhookUrl, [
                'json'    => $payload,
                'headers' => ['X-Webhook-Secret' => $config->n8nWebhookSecret, 'Accept' => 'application/json'],
            ]);

            $status = $response->getStatusCode();
            $body   = json_decode((string) $response->getBody(), true);
            $body   = is_array($body) ? (array_is_list($body) ? ($body[0] ?? []) : $body) : [];

            if ($status >= 400) {
                throw new \RuntimeException("n8n responded with HTTP {$status}.");
            }

            $update = ['n8n_execution_id' => $this->str($body['executionId'] ?? $body['execution_id'] ?? null, 100)];
            if (! empty($body['facebook_post_id'])) {
                $update += [
                    'status'           => 'published',
                    'facebook_post_id' => $this->str($body['facebook_post_id'], 100),
                    'post_url'         => $this->str($body['post_url'] ?? null, 255),
                    'published_at'     => kitakit_now(),
                ];
            }

            $this->posts->update($post['id'], $update);
        } catch (Throwable $e) {
            $this->posts->update($post['id'], ['status' => 'failed', 'error_message' => $e->getMessage()]);
        }

        return $this->posts->find($post['id']);
    }

    /**
     * Applies the result reported by n8n.
     *
     * @param array<string, mixed> $post
     * @param array<string, mixed> $data
     *
     * @return array<string, mixed>
     */
    public function applyCallback(array $post, array $data): array
    {
        $status = strtolower((string) ($data['status'] ?? ''));
        if (! in_array($status, ['published', 'failed'], true)) {
            throw ApiException::validation(['status' => 'status must be "published" or "failed".']);
        }

        $update = ['status' => $status];
        if (! empty($data['execution_id']) || ! empty($data['executionId'])) {
            $update['n8n_execution_id'] = $this->str($data['execution_id'] ?? $data['executionId'], 100);
        }

        if ($status === 'published') {
            $update += [
                'facebook_post_id' => $this->str($data['facebook_post_id'] ?? null, 100),
                'post_url'         => $this->str($data['post_url'] ?? null, 255),
                'published_at'     => kitakit_now(),
                'error_message'    => null,
            ];
        } else {
            $update['error_message'] = (string) ($data['error_message'] ?? 'Publishing failed in n8n.');
        }

        $this->posts->update($post['id'], $update);

        return $this->posts->find($post['id']);
    }

    /**
     * @param array<string, mixed> $event
     */
    public function templateCaption(array $event): string
    {
        $lines   = [];
        $lines[] = '📣 ' . mb_strtoupper((string) $event['title']);
        $lines[] = '';

        if (! empty($event['description'])) {
            $description = trim(strip_tags((string) $event['description']));
            $lines[]     = mb_strlen($description) > 280 ? mb_substr($description, 0, 277) . '…' : $description;
            $lines[]     = '';
        }

        $lines[] = '🗓️ ' . EventPassService::scheduleText($event);
        if (kitakit_event_venue($event) !== '') {
            $lines[] = '📍 ' . kitakit_event_venue($event);
        }
        $lines[] = $event['registration_type'] === 'paid'
            ? '🎟️ Registration fee: ' . kitakit_money($event['registration_fee'])
            : '🎟️ Free admission — registration required';
        if (! empty($event['registration_deadline'])) {
            $lines[] = '⏰ Register on or before ' . kitakit_format_datetime($event['registration_deadline'], 'F j, Y g:i A');
        }

        $lines[] = '';
        $lines[] = '👉 Register here: ' . kitakit_event_link($event['slug']);
        $lines[] = '';
        $lines[] = '#KitaKits #' . preg_replace('/[^A-Za-z0-9]/', '', ucwords((string) $event['title']));

        return implode("\n", $lines);
    }

    /**
     * @param array<string, mixed> $event
     */
    private function llmCaption(array $event, ?string $tone): string
    {
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');

        $facts = [
            'Title: ' . $event['title'],
            'Description: ' . trim(strip_tags((string) $event['description'])),
            'When: ' . EventPassService::scheduleText($event),
            'Venue: ' . (kitakit_event_venue($event) ?: 'To be announced'),
            'Fee: ' . ($event['registration_type'] === 'paid' ? kitakit_money($event['registration_fee']) : 'Free'),
            'Registration deadline: ' . ($event['registration_deadline'] ? kitakit_format_datetime($event['registration_deadline']) : 'None'),
            'Registration link: ' . kitakit_event_link($event['slug']),
        ];

        $response = $this->http(30)->post($config->llmApiUrl, [
            'headers' => ['Authorization' => 'Bearer ' . $config->llmApiKey, 'Content-Type' => 'application/json'],
            'json'    => [
                'model'       => $config->llmModel,
                'temperature' => 0.8,
                'max_tokens'  => 500,
                'messages'    => [
                    [
                        'role'    => 'system',
                        'content' => 'You write engaging Facebook posts announcing events. Use short paragraphs, a few relevant emojis, '
                            . 'a clear call to action with the registration link, and 2-4 hashtags. Use only the facts provided. '
                            . 'Return only the post text.',
                    ],
                    [
                        'role'    => 'user',
                        'content' => "Write a Facebook post" . ($tone ? " in a {$tone} tone" : '') . " for this event:\n" . implode("\n", $facts),
                    ],
                ],
            ],
        ]);

        if ($response->getStatusCode() >= 400) {
            throw new \RuntimeException('LLM API returned HTTP ' . $response->getStatusCode());
        }

        $body    = json_decode((string) $response->getBody(), true);
        $caption = trim((string) ($body['choices'][0]['message']['content'] ?? ''));

        if ($caption === '') {
            throw new \RuntimeException('LLM API returned an empty caption.');
        }

        return $caption;
    }

    /**
     * A fresh (non-shared) HTTP client so options never leak between calls.
     */
    private function http(int $timeout): \CodeIgniter\HTTP\CURLRequest
    {
        return \Config\Services::curlrequest(['timeout' => $timeout, 'http_errors' => false], null, null, false);
    }

    private function str(mixed $value, int $max): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return mb_substr((string) $value, 0, $max);
    }
}
