<?php

namespace App\Controllers\Api;

use App\Exceptions\ApiException;
use App\Models\FacebookPostModel;
use App\Services\FacebookService;
use App\Services\FileStorage;

/**
 * Callbacks from n8n. Every request must carry the shared secret in X-Webhook-Secret.
 */
class WebhookController extends BaseApiController
{
    /**
     * POST /api/webhooks/n8n/facebook-posts/{id}
     * {"status": "published"|"failed", "facebook_post_id"?, "post_url"?, "error_message"?, "execution_id"?}
     */
    public function facebookPostResult(int $id)
    {
        $this->assertSecret();
        $post = $this->post($id);

        $updated = (new FacebookService())->applyCallback($post, $this->payload());

        return $this->success(['id' => (int) $updated['id'], 'status' => $updated['status']], 'Recorded.');
    }

    /**
     * GET /api/webhooks/n8n/facebook-posts/{id}/poster
     */
    public function facebookPostPoster(int $id)
    {
        $this->assertSecret();
        $post = $this->post($id);

        return $this->sendFile((string) (new FileStorage())->absolute($post['poster_path']));
    }

    private function assertSecret(): void
    {
        $secret = (string) config('Kitakit')->n8nWebhookSecret;
        $given  = $this->request->getHeaderLine('X-Webhook-Secret');

        if ($secret === '' || ! hash_equals($secret, $given)) {
            throw ApiException::unauthorized('Invalid webhook secret.');
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function post(int $id): array
    {
        $post = (new FacebookPostModel())->find($id);
        if ($post === null) {
            throw ApiException::notFound('Facebook post');
        }

        return $post;
    }
}
