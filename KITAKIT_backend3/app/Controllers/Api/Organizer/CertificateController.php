<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Libraries\SignedUrl;
use App\Models\CertificateModel;
use App\Models\CertificateTemplateModel;
use App\Services\CertificateService;
use App\Services\FileStorage;
use App\Services\NotificationService;
use App\Services\RegistrationService;
use Throwable;

/**
 * Certificate template, eligibility, issuance and delivery.
 */
class CertificateController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/certificate-template
     */
    public function template(int $eventId)
    {
        $this->ownedEvent($eventId);
        $service  = new CertificateService();
        $template = $service->template($eventId);

        return $this->success([
            'template' => $template === null ? null : $this->presentTemplate($eventId, $template),
            'rules'    => $service->rules($template),
            'uses_default_design' => $template === null || ($template['image_path'] ?? '') === '',
            'preview_url' => SignedUrl::make("api/organizer/events/{$eventId}/certificate-template/preview", 600),
        ]);
    }

    /**
     * POST /api/organizer/events/{eventId}/certificate-template  (multipart or JSON)
     * image? (JPG/PNG; omit to keep the built-in design), name_x, name_y, name_max_width?, name_font_size?,
     * name_font_color?, name_align?, number_x?, number_y?, number_font_size?, min_checkins?, requires_evaluation?
     */
    public function saveTemplate(int $eventId)
    {
        $this->ownedEvent($eventId);

        $model    = new CertificateTemplateModel();
        $storage  = new FileStorage();
        $existing = $model->where('event_id', $eventId)->first();
        $file     = $this->request->getFile('image');
        $hasFile  = $file !== null && $file->getError() !== UPLOAD_ERR_NO_FILE;
        $hasImage = $hasFile || ($existing !== null && $existing['image_path'] !== '');
        $required = $hasImage && ($existing === null || $existing['image_path'] === '') ? 'required' : 'if_exist|required';

        $data = $this->validateOrFail($this->payload(), [
            'name_x'              => "{$required}|is_natural",
            'name_y'              => "{$required}|is_natural",
            'name_max_width'      => 'permit_empty|is_natural_no_zero',
            'name_font_size'      => 'permit_empty|is_natural_no_zero|less_than_equal_to[500]',
            'name_font_color'     => 'permit_empty|regex_match[/^#[0-9a-fA-F]{6}$/]',
            'name_align'          => 'permit_empty|in_list[left,center,right]',
            'number_x'            => 'permit_empty|is_natural',
            'number_y'            => 'permit_empty|is_natural',
            'number_font_size'    => 'permit_empty|is_natural_no_zero|less_than_equal_to[200]',
            'min_checkins'        => 'permit_empty|is_natural',
            'requires_evaluation' => 'permit_empty|in_list[0,1]',
        ], ['name_font_color' => ['regex_match' => 'Use a hex colour such as #000000.']]);

        $defaults = [
            'name_max_width' => null, 'name_font_size' => 64, 'name_font_color' => '#000000', 'name_align' => 'center',
            'number_x' => null, 'number_y' => null, 'number_font_size' => null, 'min_checkins' => null, 'requires_evaluation' => 0,
        ];
        foreach ($defaults as $field => $default) {
            if (array_key_exists($field, $data) && $data[$field] === '') {
                $data[$field] = $default;
            }
        }
        if (isset($data['requires_evaluation'])) {
            $data['requires_evaluation'] = (int) $data['requires_evaluation'];
        }

        $upload = $hasFile ? $storage->store($file, 'templates/certificates/' . $eventId, FileStorage::TEMPLATE_IMAGES, 'image') : null;
        if ($upload !== null) {
            $data['image_path']   = $upload['path'];
            $data['image_width']  = $upload['width'];
            $data['image_height'] = $upload['height'];
        }

        // A template without an image stores only the eligibility rules; the built-in design is used.
        $base = [
            'image_path' => '', 'image_width' => 0, 'image_height' => 0, 'name_x' => 0, 'name_y' => 0,
        ] + $defaults;
        $merged = array_merge($existing ?? $base, $data);

        if ($merged['image_path'] !== '') {
            $errors = [];
            if ((int) $merged['name_x'] > (int) $merged['image_width'] || (int) $merged['name_y'] > (int) $merged['image_height']) {
                $errors['name_x'] = "The name position must be inside the image ({$merged['image_width']}×{$merged['image_height']}).";
            }
            if ($merged['number_x'] !== null && $merged['number_y'] !== null
                && ((int) $merged['number_x'] > (int) $merged['image_width'] || (int) $merged['number_y'] > (int) $merged['image_height'])) {
                $errors['number_x'] = 'The certificate number position must be inside the image.';
            }
            if ($errors !== []) {
                $storage->delete($upload['path'] ?? null);

                throw ApiException::validation($errors);
            }
        }

        if ($existing === null) {
            $id = $model->insert($merged + ['event_id' => $eventId], true);
        } else {
            $id = (int) $existing['id'];
            if ($data !== []) {
                $model->update($id, $data);
            }
            if ($upload !== null && $existing['image_path'] !== '') {
                $storage->delete($existing['image_path']);
            }
        }

        return $this->success($this->presentTemplate($eventId, $model->find($id)), 'Certificate template saved.');
    }

    /**
     * DELETE /api/organizer/events/{eventId}/certificate-template
     */
    public function deleteTemplate(int $eventId)
    {
        $this->ownedEvent($eventId);
        $model    = new CertificateTemplateModel();
        $template = $model->where('event_id', $eventId)->first();

        if ($template === null) {
            throw ApiException::notFound('Certificate template');
        }

        $model->delete($template['id']);
        (new FileStorage())->delete($template['image_path']);

        return $this->success(null, 'Certificate template removed. Default rules and design apply.');
    }

    /**
     * GET /api/organizer/events/{eventId}/certificate-template/image
     */
    public function templateImage(int $eventId)
    {
        $this->ownedEvent($eventId);
        $template = (new CertificateService())->template($eventId);

        return $this->sendFile((string) (new FileStorage())->absolute($template['image_path'] ?? null));
    }

    /**
     * GET /api/organizer/events/{eventId}/certificate-template/preview
     */
    public function preview(int $eventId)
    {
        $event = $this->ownedEvent($eventId);

        return $this->sendBinary((new CertificateService())->preview($event), 'image/png', 'certificate-preview.png');
    }

    /**
     * GET /api/organizer/events/{eventId}/certificates?q=
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $model = (new CertificateModel())
            ->select('certificates.*, registrations.registration_code, participants.first_name, participants.middle_name,
                      participants.last_name, participants.email')
            ->join('registrations', 'registrations.id = certificates.registration_id')
            ->join('participants', 'participants.id = registrations.participant_id')
            ->where('certificates.event_id', $eventId);

        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()
                ->like('participants.first_name', $q)->orLike('participants.last_name', $q)
                ->orLike('participants.email', $q)->orLike('certificates.certificate_number', $q)
                ->groupEnd();
        }

        $model->orderBy('certificates.issued_at', 'DESC');
        [$rows, $meta] = $this->paginateModel($model, 50);

        foreach ($rows as &$row) {
            $row['full_name']    = kitakit_full_name($row, false);
            $row['download_url'] = SignedUrl::make("api/organizer/events/{$eventId}/certificates/{$row['id']}/download");
            unset($row['file_path']);
        }

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * GET /api/organizer/events/{eventId}/certificates/eligibility
     */
    public function eligibility(int $eventId)
    {
        $this->ownedEvent($eventId);
        $service = new CertificateService();
        $list    = $service->eligibilityList($eventId);

        return $this->success([
            'rules'        => $service->rules($service->template($eventId)),
            'confirmed'    => count($list),
            'eligible'     => count(array_filter($list, static fn (array $r): bool => $r['eligible'])),
            'issued'       => count(array_filter($list, static fn (array $r): bool => $r['certificate_id'] !== null)),
            'registrants'  => $list,
        ]);
    }

    /**
     * POST /api/organizer/events/{eventId}/certificates/issue
     * {registration_ids?: [1,2,3], email?: true, rerender?: false}
     * Without registration_ids, every eligible confirmed registrant is processed.
     */
    public function issue(int $eventId)
    {
        $event   = $this->ownedEvent($eventId);
        $input   = $this->payload();
        $service = new CertificateService();
        $email   = kitakit_bool($input['email'] ?? true);
        if ($email) {
    (new \App\Services\OrganizerGmailService())
        ->requireConnection(
            $this->organizerId()
        );
}
        $rerender = kitakit_bool($input['rerender'] ?? false);

        if (isset($input['registration_ids'])) {
            if (! is_array($input['registration_ids']) || $input['registration_ids'] === []) {
                throw ApiException::validation(['registration_ids' => 'Provide a non-empty list of registration IDs.']);
            }
            $ids = array_map('intval', $input['registration_ids']);
        } else {
            $ids = array_column(array_filter($service->eligibilityList($eventId), static fn (array $r): bool => $r['eligible']), 'registration_id');
        }

        $ids = array_slice(
    array_unique($ids),
    0,
    25
);
        @set_time_limit(0);
        $registrations = new RegistrationService();
        $notifier      = new NotificationService();
        $result        = ['issued' => 0, 'already_issued' => 0, 'emailed' => 0, 'skipped' => []];

        foreach ($ids as $id) {
            try {
                $bundle = $this->registrationBundle($event, $id);
                $before = (new CertificateModel())->where('registration_id', $id)->first();
                $certificate = $service->issue($bundle, $rerender);

                if ($before === null || $rerender) {
                    $result['issued']++;
                } else {
                    $result['already_issued']++;
                }

                if ($email && ($before === null || $rerender) && $notifier->certificateEmail($bundle, $certificate)['status'] === 'sent') {
                    $result['emailed']++;
                }
            } catch (ApiException $e) {
                $result['skipped'][] = ['registration_id' => $id, 'reason' => $e->getMessage()];
            } catch (Throwable $e) {
                log_message('error', 'Certificate issue failed for registration {id}: {message}', ['id' => $id, 'message' => $e->getMessage()]);
                $result['skipped'][] = ['registration_id' => $id, 'reason' => 'Unexpected error: ' . $e->getMessage()];
            }
        }

        return $this->success($result + ['processed' => count($ids)], "Issued {$result['issued']} certificate(s).");
    }

    /**
     * GET /api/organizer/events/{eventId}/certificates/{id}/download
     */
    public function download(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $certificate = $this->find($eventId, $id);

        return $this->sendFile((string) (new FileStorage())->absolute($certificate['file_path']), $certificate['certificate_number'] . '.png', false);
    }

    /**
     * POST /api/organizer/events/{eventId}/certificates/{id}/email
     */
    public function email(int $eventId, int $id)
    {
        $event       = $this->ownedEvent($eventId);
        $certificate = $this->find($eventId, $id);
        $bundle      = $this->registrationBundle($event, $certificate['registration_id']);

        $log = (new NotificationService())->certificateEmail($bundle, $certificate);

        return $this->success($log, $log['status'] === 'sent' ? 'Certificate emailed.' : 'Email not delivered: ' . $log['error_message']);
    }

    /**
     * DELETE /api/organizer/events/{eventId}/certificates/{id}
     */
    public function revoke(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $certificate = $this->find($eventId, $id);

        (new CertificateModel())->delete($id);
        (new FileStorage())->delete($certificate['file_path']);

        return $this->success(null, 'Certificate revoked.');
    }

    // ------------------------------------------------------------------

    /**
     * @return array<string, mixed>
     */
    private function find(int $eventId, int $id): array
    {
        $certificate = (new CertificateModel())->where('event_id', $eventId)->find($id);
        if ($certificate === null) {
            throw ApiException::notFound('Certificate');
        }

        return $certificate;
    }

    /**
     * @param array<string, mixed> $template
     *
     * @return array<string, mixed>
     */
    private function presentTemplate(int $eventId, array $template): array
    {
        $template['image_url'] = $template['image_path'] !== ''
            ? SignedUrl::make("api/organizer/events/{$eventId}/certificate-template/image")
            : null;
        unset($template['image_path']);

        return $template;
    }
}
