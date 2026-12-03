<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Libraries\SignedUrl;
use App\Models\PassTemplateModel;
use App\Services\EventPassService;
use App\Services\FileStorage;
use App\Services\NotificationService;
use App\Services\RegistrationService;
use Throwable;

/**
 * Event pass template designer and bulk pass generation.
 *
 * Coordinates are pixels of the uploaded image:
 *   name_x/name_y = anchor point (per name_align) and vertical centre of the name
 *   qr_x/qr_y     = top-left corner of the QR code, qr_size = its side length
 */
class PassTemplateController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/pass-template
     */
    public function show(int $eventId)
    {
        $this->ownedEvent($eventId);
        $template = (new PassTemplateModel())->where('event_id', $eventId)->first();

        return $this->success($template === null ? null : $this->present($eventId, $template));
    }

    /**
     * POST /api/organizer/events/{eventId}/pass-template  (multipart)
     * image (JPG/PNG, required the first time), name_x, name_y, name_max_width?, name_font_size?,
     * name_font_color? (#RRGGBB), name_align? (left|center|right), qr_x, qr_y, qr_size
     */
    public function save(int $eventId)
    {
        $this->editableEvent($eventId);

        $model    = new PassTemplateModel();
        $existing = $model->where('event_id', $eventId)->first();
        $storage  = new FileStorage();
        $file     = $this->request->getFile('image');
        $hasFile  = $file !== null && $file->getError() !== UPLOAD_ERR_NO_FILE;

        if ($existing === null && ! $hasFile) {
            throw ApiException::validation(['image' => 'Upload the pass background image (JPG or PNG).']);
        }

        $required = $existing === null ? 'required' : 'if_exist|required';
        $data     = $this->validateOrFail($this->payload(), [
            'name_x'          => "{$required}|is_natural",
            'name_y'          => "{$required}|is_natural",
            'name_max_width'  => 'permit_empty|is_natural_no_zero',
            'name_font_size'  => 'permit_empty|is_natural_no_zero|less_than_equal_to[500]',
            'name_font_color' => 'permit_empty|regex_match[/^#[0-9a-fA-F]{6}$/]',
            'name_align'      => 'permit_empty|in_list[left,center,right]',
            'qr_x'            => "{$required}|is_natural",
            'qr_y'            => "{$required}|is_natural",
            'qr_size'         => "{$required}|is_natural_no_zero",
        ], ['name_font_color' => ['regex_match' => 'Use a hex colour such as #000000.']]);

        $defaults = ['name_max_width' => null, 'name_font_size' => 48, 'name_font_color' => '#000000', 'name_align' => 'center'];
        foreach ($defaults as $field => $default) {
            if (array_key_exists($field, $data) && $data[$field] === '') {
                $data[$field] = $default;
            }
        }

        $upload = $hasFile ? $storage->store($file, 'templates/passes/' . $eventId, FileStorage::TEMPLATE_IMAGES, 'image') : null;
        if ($upload !== null) {
            $data['image_path']   = $upload['path'];
            $data['image_width']  = $upload['width'];
            $data['image_height'] = $upload['height'];
        }

        $merged = array_merge($existing ?? ['name_font_size' => 48, 'name_font_color' => '#000000', 'name_align' => 'center'], $data);

        try {
            $this->assertInside($merged);
        } catch (ApiException $e) {
            $storage->delete($upload['path'] ?? null);

            throw $e;
        }

        if ($existing === null) {
            $id = $model->insert($merged + ['event_id' => $eventId], true);
        } else {
            $id = (int) $existing['id'];
            if ($data !== []) {
                $model->update($id, $data);
            }
            if ($upload !== null) {
                $storage->delete($existing['image_path']);
            }
        }

        return $this->success($this->present($eventId, $model->find($id)), 'Pass template saved. Use "generate passes" to refresh existing passes.');
    }

    /**
     * DELETE /api/organizer/events/{eventId}/pass-template - passes fall back to the built-in design.
     */
    public function destroy(int $eventId)
    {
        $this->editableEvent($eventId);
        $model    = new PassTemplateModel();
        $template = $model->where('event_id', $eventId)->first();

        if ($template === null) {
            throw ApiException::notFound('Pass template');
        }

        $model->delete($template['id']);
        (new FileStorage())->delete($template['image_path']);

        return $this->success(null, 'Pass template removed. The built-in pass design will be used.');
    }

    /**
     * GET /api/organizer/events/{eventId}/pass-template/image
     */
    public function image(int $eventId)
    {
        $this->ownedEvent($eventId);
        $template = (new PassTemplateModel())->where('event_id', $eventId)->first();

        return $this->sendFile((string) (new FileStorage())->absolute($template['image_path'] ?? null));
    }

    /**
     * GET /api/organizer/events/{eventId}/pass-template/preview - sample pass PNG.
     */
    public function preview(int $eventId)
    {
        $event    = $this->ownedEvent($eventId);
        $template = (new PassTemplateModel())->where('event_id', $eventId)->first();

        return $this->sendBinary((new EventPassService())->preview($event, $template), 'image/png', 'pass-preview.png');
    }

    /**
     * POST /api/organizer/events/{eventId}/passes/generate {email?: false}
     * Regenerates the pass of every confirmed registration (e.g. after changing the template).
     */
    public function generateAll(int $eventId)
    {
        $event = $this->ownedEvent($eventId);
        $email = kitakit_bool($this->payload()['email'] ?? false);

        @set_time_limit(0);

        $ids = array_column(
            db_connect()->table('registrations')->select('id')->where('event_id', $eventId)->where('status', 'confirmed')->get()->getResultArray(),
            'id'
        );

        $service       = new RegistrationService();
        $passes        = new EventPassService();
        $notifier      = new NotificationService();
        $result        = ['generated' => 0, 'emailed' => 0, 'failed' => []];

        foreach ($ids as $id) {
            try {
                $bundle = $service->bundle((int) $id);
                $passes->generate($bundle);
                $result['generated']++;

                if ($email && $notifier->passEmail($bundle)['status'] === 'sent') {
                    $result['emailed']++;
                }
            } catch (Throwable $e) {
                $result['failed'][] = ['registration_id' => (int) $id, 'error' => $e->getMessage()];
            }
        }

        return $this->success($result + ['total' => count($ids)], "Generated {$result['generated']} of " . count($ids) . " pass(es) for {$event['title']}.");
    }

    /**
     * @param array<string, mixed> $t
     */
    private function assertInside(array $t): void
    {
        $w = (int) $t['image_width'];
        $h = (int) $t['image_height'];
        $errors = [];

        if ((int) $t['name_x'] > $w || (int) $t['name_y'] > $h) {
            $errors['name_x'] = "The name position must be inside the image ({$w}×{$h}).";
        }
        if ((int) $t['qr_x'] + (int) $t['qr_size'] > $w || (int) $t['qr_y'] + (int) $t['qr_size'] > $h) {
            $errors['qr_size'] = "The QR code must fit inside the image ({$w}×{$h}).";
        }
        if ((int) $t['qr_size'] < 80) {
            $errors['qr_size'] = 'The QR code should be at least 80 pixels so kiosks can scan it.';
        }

        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
    }

    /**
     * @param array<string, mixed> $template
     *
     * @return array<string, mixed>
     */
    private function present(int $eventId, array $template): array
    {
        $template['image_url']   = SignedUrl::make("api/organizer/events/{$eventId}/pass-template/image");
        $template['preview_url'] = SignedUrl::make("api/organizer/events/{$eventId}/pass-template/preview", 600);
        unset($template['image_path']);

        return $template;
    }
}
