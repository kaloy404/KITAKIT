<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\FacebookPostModel;
use Throwable;

/**
 * Facebook post captions (LLM or built-in template) and publishing to the organizer's
 * connected Facebook Page.
 *
 * Without an n8n workflow (kitakit.n8nFacebookWebhookUrl + kitakit.n8nWebhookSecret) KITAKIT
 * posts to the Page directly through the Graph API. With one, the workflow below posts it:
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
    $config = config('Kitakit');

    // With an n8n workflow (URL + secret) n8n posts to the Page; otherwise
    // KITAKIT posts to the connected Page directly through the Graph API.
    $useN8n = $config->n8nFacebookWebhookUrl !== ''
        && $config->n8nWebhookSecret !== '';

    if (!in_array($post['status'], ['draft', 'failed'], true)) {
        throw ApiException::conflict(
            'This post is already ' . $post['status'] . '.'
        );
    }

    if (trim((string) $post['caption']) === '') {
        throw ApiException::unprocessable(
            'Enter a caption before publishing.'
        );
    }

    $organizerId = (int) ($event['organizer_id'] ?? 0);

    if (
        $organizerId <= 0
        || (int) $post['event_id'] !== (int) $event['id']
    ) {
        throw ApiException::unprocessable(
            'Invalid event or organizer.'
        );
    }

    if (! $this->hasConnectedPage($organizerId)) {
        throw ApiException::unprocessable(
            'Connect your Facebook Page first (Event Promotion -> Facebook).'
        );
    }

    try {
        $facebook = (new OrganizerFacebookService())
            ->publishingCredentials($organizerId);
    } catch (ApiException $e) {
        throw $e;
    } catch (Throwable) {
        // e.g. encryption.key changed after the Page was connected
        throw ApiException::unprocessable(
            'Your Facebook Page connection can no longer be read. Reconnect your Page (Event Promotion -> Facebook).'
        );
    }

    $graphVersion = (string) config('Facebook')->graphVersion;

    if (!preg_match('/^v\d+\.\d+$/', $graphVersion)) {
        throw ApiException::unprocessable(
            'Configure a valid Facebook Graph API version.'
        );
    }

    // Prepare the poster before making any publishing request.
    $poster = null;

    if (!empty($post['poster_path'])) {
        $path = (new FileStorage())->absolute(
            (string) $post['poster_path']
        );

        if (!$path || !is_readable($path)) {
            throw ApiException::unprocessable(
                'The saved poster is missing. Upload it again.'
            );
        }

        $size = filesize($path);

        // Keep the Base64 webhook payload reasonably small.
        if ($size === false || $size > 8 * 1024 * 1024) {
            throw ApiException::unprocessable(
                'Use a poster smaller than 8 MB.'
            );
        }

        $info = @getimagesize($path);
        $mime = $info['mime'] ?? '';

        $extensions = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
        ];

        if (!isset($extensions[$mime])) {
            throw ApiException::unprocessable(
                'Upload a JPG or PNG poster for Facebook.'
            );
        }

        $bytes = file_get_contents($path);

        if ($bytes === false) {
            throw ApiException::unprocessable(
                'Could not read the poster.'
            );
        }

        $poster = [
            'base64' => base64_encode($bytes),
            'mime_type' => $mime,
            'filename' => 'event-poster.'
                . $extensions[$mime],
        ];
    }

    $payload = [
        'post_id' => (int) $post['id'],
        'page_id' => $facebook['page_id'],
        'page_access_token' => $facebook['page_access_token'],
        'graph_version' => $graphVersion,
        'caption' => (string) $post['caption'],
        'poster' => $poster,
    ];

    // Claim this draft once to prevent concurrent publish clicks.
    $db = db_connect();

    $claimed = $db->table('facebook_posts')
        ->where('id', $post['id'])
        ->whereIn('status', ['draft', 'failed'])
        ->update([
            'status' => 'publishing',
            'error_message' => null,
            'updated_at' => kitakit_now(),
        ]);

    if (!$claimed || $db->affectedRows() !== 1) {
        throw ApiException::conflict(
            'This post is already being processed.'
        );
    }

    if (! $useN8n) {
        return $this->publishToPage($post, $facebook);
    }

    try {
        $response = $this->http(120)->post(
            $config->n8nFacebookWebhookUrl,
            [
                'json' => $payload,
                'headers' => [
                    'X-Webhook-Secret' => $config->n8nWebhookSecret,
                    'Accept' => 'application/json',
                ],
                'allow_redirects' => false,
            ]
        );

        $body = json_decode(
            (string) $response->getBody(),
            true
        );

        if (
            $response->getStatusCode() < 200
            || $response->getStatusCode() >= 300
            || !is_array($body)
            || empty($body['facebook_post_id'])
            || !is_string($body['facebook_post_id'])
        ) {
            throw new \RuntimeException(
                'Publishing confirmation was not received.'
            );
        }

        $this->posts->update($post['id'], [
            'status' => 'published',
            'facebook_post_id' => $this->str(
                $body['facebook_post_id'],
                100
            ),
            'post_url' => $this->str(
                $body['post_url'] ?? null,
                255
            ),
            'n8n_execution_id' => $this->str(
                $body['execution_id'] ?? null,
                100
            ),
            'published_at' => kitakit_now(),
            'error_message' => null,
        ]);
    } catch (Throwable $e) {
        // A timeout does not prove that Facebook failed to post.
        // Keep it publishing to prevent an accidental duplicate.
        $this->posts->update($post['id'], [
            'error_message' =>
                'Publishing could not be confirmed. Check the '
                . 'Facebook Page and n8n execution before retrying.',
        ]);

        log_message(
            'error',
            'Facebook publishing confirmation missing for post {id}.',
            ['id' => $post['id']]
        );

        throw new ApiException(
            'Publishing could not be confirmed. Check Facebook '
            . 'and n8n before retrying.',
            502
        );
    }

    return $this->posts->find($post['id']);
}

    /**
     * Whether the organizer has connected a Facebook Page they can publish to.
     */
    public function hasConnectedPage(int $organizerId): bool
    {
        $db = db_connect();
        if (! $db->tableExists('organizer_facebook')) {
            return false;
        }

        $row = $db->table('organizer_facebook')->select('page_id, page_token')
            ->where('organizer_id', $organizerId)->get()->getRowArray();

        return ! empty($row['page_id']) && ! empty($row['page_token']);
    }

    /**
     * Posts the caption (with the poster as a photo, when there is one) to the connected Page.
     * The Page token is sent to Facebook only and never logged or returned.
     *
     * @param array<string, mixed>                              $post
     * @param array{page_id: string, page_access_token: string} $page
     *
     * @return array<string, mixed> updated post
     */
    private function publishToPage(array $post, array $page): array
    {
        /** @var \Config\Facebook $facebook */
        $facebook = config('Facebook');
        $base     = rtrim($facebook->graphBaseUrl, '/') . '/' . $facebook->graphVersion . '/' . rawurlencode($page['page_id']);
        $poster   = (new FileStorage())->absolute($post['poster_path'] ?? null);

        try {
            $client = $this->http(60);
            $response = $poster !== null
                ? $client->post($base . '/photos', ['multipart' => [
                    'source'       => new \CURLFile($poster),
                    'caption'      => (string) $post['caption'],
                    'access_token' => $page['page_access_token'],
                ]])
                : $client->post($base . '/feed', ['form_params' => [
                    'message'      => (string) $post['caption'],
                    'access_token' => $page['page_access_token'],
                ]]);

            $status = $response->getStatusCode();
            $body   = json_decode((string) $response->getBody(), true);
            $postId = is_array($body) ? (string) ($body['post_id'] ?? $body['id'] ?? '') : '';

            if ($status >= 300 || ! is_array($body) || isset($body['error']) || $postId === '') {
                $reason = is_array($body) ? (string) ($body['error']['message'] ?? '') : '';
                log_message('error', 'Facebook Page post failed. HTTP {status}; code={code}', [
                    'status' => $status,
                    'code'   => is_array($body) ? (int) ($body['error']['code'] ?? 0) : 0,
                ]);

                throw new \RuntimeException($reason !== ''
                    ? 'Facebook rejected the post: ' . $reason
                    : "Facebook rejected the post (HTTP {$status}). Reconnect your Page and try again.");
            }

            $this->posts->update($post['id'], [
                'status'           => 'published',
                'facebook_post_id' => $this->str($postId, 100),
                'post_url'         => 'https://www.facebook.com/' . rawurlencode($postId),
                'published_at'     => kitakit_now(),
                'error_message'    => null,
            ]);
        } catch (Throwable $e) {
            $this->posts->update($post['id'], ['status' => 'failed', 'error_message' => mb_substr($e->getMessage(), 0, 5000)]);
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
        $lines[] = '👉 Register here: ' . kitakit_event_link($event);
        $lines[] = '';
        $lines[] = '#KitaKits #' . preg_replace('/[^A-Za-z0-9]/', '', ucwords((string) $event['title']));

        return implode("\n", $lines);
    }

    /**
     * Caption for the React AI studio: follows the organizer's instructions and can revise
     * the current caption. Uses the configured LLM; without one it returns the template caption.
     *
     * @param array<string, mixed> $event
     *
     * @return array{caption: string, model: string}
     */
    public function promotionCaption(array $event, string $instructions, string $purpose = '', string $currentCaption = ''): array
    {
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');

        if ($config->llmApiUrl === '' || $config->llmApiKey === '') {
            return ['caption' => $this->templateCaption($event), 'model' => 'template'];
        }

        $request = 'Write a Facebook post for this event.';
        if (trim($currentCaption) !== '') {
            $request = "Revise this Facebook post:\n---\n" . trim($currentCaption) . "\n---";
        }
        $request .= "\nOrganizer instructions: " . (trim($instructions) !== '' ? trim($instructions) : 'none')
            . ($purpose !== '' ? "\nPurpose: {$purpose}" : '')
            . "\nEvent facts:\n" . implode("\n", $this->facts($event));

        $response = $this->http(30)->post($config->llmApiUrl, [
            'headers' => ['Authorization' => 'Bearer ' . $config->llmApiKey, 'Content-Type' => 'application/json'],
            'json'    => [
                'model'       => $config->llmModel,
                'temperature' => 0.8,
                'max_tokens'  => 600,
                'messages'    => [
                    [
                        'role'    => 'system',
                        'content' => 'You write engaging Facebook posts for events. Use short paragraphs, a few relevant emojis, '
                            . 'a clear call to action with the registration link, and 2-4 hashtags. Use only the facts provided. '
                            . 'Return only the post text.',
                    ],
                    ['role' => 'user', 'content' => $request],
                ],
            ],
        ]);

       $httpStatus = $response->getStatusCode();
$body = json_decode((string) $response->getBody(), true);

$caption = trim(
    (string) ($body['choices'][0]['message']['content'] ?? '')
);

if ($httpStatus >= 400 || $caption === '') {
    $providerMessage = (string) (
        $body['error']['message']
        ?? 'No caption text was returned.'
    );

    // Avoid including the API key in diagnostic logs.
    if ($config->llmApiKey !== '') {
        $providerMessage = str_replace(
            $config->llmApiKey,
            '[REDACTED]',
            $providerMessage
        );
    }

    $finishReason = (string) (
        $body['choices'][0]['finish_reason'] ?? 'unknown'
    );

    log_message(
        'error',
        'Caption generation failed. HTTP {status}; '
        . 'model={model}; finish_reason={reason}; message={message}',
        [
            'status'  => $httpStatus,
            'model'   => $config->llmModel,
            'reason'  => $finishReason,
            'message' => $providerMessage,
        ]
    );

    throw new ApiException(
        'Caption generation failed. Check the backend log for details.',
        502
    );
}
        return ['caption' => $caption, 'model' => $config->llmModel];
    }

    /**
     * Facts about the event given to the LLM.
     *
     * @param array<string, mixed> $event
     *
     * @return list<string>
     */
    private function facts(array $event): array
    {
        return [
            'Title: ' . $event['title'],
            'Description: ' . trim(strip_tags((string) $event['description'])),
            'When: ' . EventPassService::scheduleText($event),
            'Venue: ' . (kitakit_event_venue($event) ?: 'To be announced'),
            'Fee: ' . ($event['registration_type'] === 'paid' ? kitakit_money($event['registration_fee']) : 'Free'),
            'Registration deadline: ' . ($event['registration_deadline'] ? kitakit_format_datetime($event['registration_deadline']) : 'None'),
            'Registration link: ' . kitakit_event_link($event),
        ];
    }

    /**
     * @param array<string, mixed> $event
     */
    private function llmCaption(array $event, ?string $tone): string
    {
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');

        $facts = $this->facts($event);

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
