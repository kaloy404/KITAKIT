<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Libraries\SignedUrl;
use App\Models\FacebookPostModel;
use App\Services\FacebookService;
use App\Services\FileStorage;

/**
 * Facebook post drafts: caption generation, editing and publishing through n8n.
 */
class FacebookPostController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/facebook-posts
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $posts = (new FacebookPostModel())->where('event_id', $eventId)->orderBy('id', 'DESC')->findAll();

        return $this->success(array_map(fn (array $p): array => $this->present($eventId, $p), $posts));
    }

    /**
     * POST /api/organizer/events/{eventId}/facebook-posts {caption?, generate?: true, tone?}
     * Uses a copy of the event image; upload a different poster with .../{id}/poster.
     */
    public function create(int $eventId)
    {
        $event = $this->ownedEvent($eventId);
        $input = $this->payload();
        $data  = $this->validateOrFail($input, [
            'caption' => 'permit_empty|string|max_length[10000]',
            'tone'    => 'permit_empty|string|max_length[50]',
        ]);

        $storage = new FileStorage();
        $poster  = null;
        if (($source = $storage->absolute($event['image'])) !== null) {
            $poster = $storage->put('facebook/' . $eventId, bin2hex(random_bytes(8)) . '.' . pathinfo($source, PATHINFO_EXTENSION), (string) file_get_contents($source));
        }

        $row = [
            'event_id'         => $eventId,
            'caption'          => ($data['caption'] ?? '') ?: null,
            'poster_path'      => $poster,
            'status'           => 'draft',
            'generation_count' => 0,
            'created_by'       => $this->organizerId(),
        ];

        $generate = kitakit_bool($input['generate'] ?? ($row['caption'] === null));
        if ($generate) {
            $generated = (new FacebookService())->generateCaption($event, ($data['tone'] ?? '') ?: null);
            $row['generated_caption'] = $generated['caption'];
            $row['llm_model']         = $generated['model'];
            $row['generation_count']  = 1;
            $row['caption'] ??= $generated['caption'];
        }

        $model = new FacebookPostModel();
        $id    = $model->insert($row, true);

        return $this->created($this->present($eventId, $model->find($id)), 'Facebook post draft created.');
    }

    /**
     * PUT /api/organizer/events/{eventId}/facebook-posts/{id} {caption}
     */
    public function update(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $post = $this->editablePost($eventId, $id);
        $data = $this->validateOrFail($this->payload(), ['caption' => 'required|string|max_length[10000]']);

        (new FacebookPostModel())->update($post['id'], ['caption' => $data['caption']]);

        return $this->success($this->present($eventId, (new FacebookPostModel())->find($id)), 'Caption saved.');
    }

    /**
     * DELETE /api/organizer/events/{eventId}/facebook-posts/{id}
     */
    public function destroy(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $post = $this->editablePost($eventId, $id);

        (new FacebookPostModel())->delete($id);
        (new FileStorage())->delete($post['poster_path']);

        return $this->success(null, 'Draft deleted.');
    }

    /**
     * POST /api/organizer/events/{eventId}/facebook-posts/{id}/generate {tone?, apply?: true}
     * apply=false keeps the current caption and only stores the new suggestion in generated_caption.
     */
    public function generate(int $eventId, int $id)
    {
        $event = $this->ownedEvent($eventId);
        $post  = $this->editablePost($eventId, $id);
        $input = $this->payload();
        $data  = $this->validateOrFail($input, ['tone' => 'permit_empty|string|max_length[50]']);

        $generated = (new FacebookService())->generateCaption($event, ($data['tone'] ?? '') ?: null);
        $update    = [
            'generated_caption' => $generated['caption'],
            'llm_model'         => $generated['model'],
            'generation_count'  => (int) $post['generation_count'] + 1,
        ];
        if (kitakit_bool($input['apply'] ?? true)) {
            $update['caption'] = $generated['caption'];
        }

        (new FacebookPostModel())->update($id, $update);

        return $this->success($this->present($eventId, (new FacebookPostModel())->find($id)), 'Caption generated.');
    }

    /**
     * GET /api/organizer/events/{eventId}/facebook-posts/{id}/poster
     */
    public function poster(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $post = (new FacebookPostModel())->where('event_id', $eventId)->find($id);

        return $this->sendFile((string) (new FileStorage())->absolute($post['poster_path'] ?? null));
    }

    /**
     * POST /api/organizer/events/{eventId}/facebook-posts/{id}/poster (multipart "poster")
     */
    public function uploadPoster(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $post    = $this->editablePost($eventId, $id);
        $storage = new FileStorage();
        $file    = $storage->store($this->request->getFile('poster'), 'facebook/' . $eventId, FileStorage::IMAGES, 'poster');

        (new FacebookPostModel())->update($id, ['poster_path' => $file['path']]);
        $storage->delete($post['poster_path']);

        return $this->success($this->present($eventId, (new FacebookPostModel())->find($id)), 'Poster updated.');
    }

    /**
     * POST /api/organizer/events/{eventId}/facebook-posts/{id}/publish
     */
    public function publish(int $eventId, int $id)
    {
        $event = $this->ownedEvent($eventId);
        if ($event['status'] !== 'published') {
            throw ApiException::unprocessable('Publish the event before posting it on Facebook.');
        }

        $post    = $this->editablePost($eventId, $id);
        $updated = (new FacebookService())->publish($post, $event);

        $message = match ($updated['status']) {
            'published'  => 'Posted to Facebook.',
            'publishing' => 'Sent to n8n. The status will update when Facebook confirms the post.',
            default      => 'Publishing failed: ' . $updated['error_message'],
        };

        return $this->success($this->present($eventId, $updated), $message);
    }

    // ------------------------------------------------------------------

    /**
     * @return array<string, mixed>
     */
    private function editablePost(int $eventId, int $id): array
    {
        $post = (new FacebookPostModel())->where('event_id', $eventId)->find($id);
        if ($post === null) {
            throw ApiException::notFound('Facebook post');
        }
        if (! in_array($post['status'], ['draft', 'failed'], true)) {
            throw ApiException::conflict('This post is ' . $post['status'] . ' and can no longer be changed.');
        }

        return $post;
    }

    /**
     * @param array<string, mixed> $post
     *
     * @return array<string, mixed>
     */
    private function present(int $eventId, array $post): array
    {
        $post['poster_url'] = ! empty($post['poster_path'])
            ? SignedUrl::make("api/organizer/events/{$eventId}/facebook-posts/{$post['id']}/poster")
            : null;
        unset($post['poster_path']);

        return $post;
    }
}
