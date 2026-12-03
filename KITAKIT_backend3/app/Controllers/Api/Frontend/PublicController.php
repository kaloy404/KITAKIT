<?php

namespace App\Controllers\Api\Frontend;

use App\Controllers\Api\BaseApiController;
use App\Exceptions\ApiException;
use App\Models\EventModel;
use App\Models\PassTemplateModel;
use App\Models\RegistrationModel;
use App\Services\AdminWorkspaceService;
use App\Services\AppEventService;
use App\Services\FileStorage;
use App\Services\RegistrationService;

/**
 * Public endpoints for the React registration page /events/:eventId/register.
 * No login. Draft events are never visible here.
 */
class PublicController extends BaseApiController
{
    private AppEventService $app;

    public function __construct()
    {
        helper('kitakit');
        $this->app = new AppEventService();
    }

    /**
     * GET /api/app/public/events/{id or slug}
     */
    public function show(string $key)
    {
        return $this->success($this->app->presentPublic($this->visibleEvent($key)));
    }

    /**
     * POST /api/app/public/events/{id or slug}/register
     * {fullName, email, organization?, answers?: {field_id: value}}
     */
    public function register(string $key)
    {
        $event    = $this->visibleEvent($key);
        $input    = $this->payload();
        $answers  = is_array($input['answers'] ?? null) ? $input['answers'] : [];
        $settings = $this->app->settings($event);

        $fullName     = trim((string) ($input['fullName'] ?? $answers['fullName'] ?? ''));
        $email        = strtolower(trim((string) ($input['email'] ?? $answers['email'] ?? '')));
        $organization = trim((string) ($input['organization'] ?? $answers['organization'] ?? ''));

        $errors = [];
        if (mb_strlen($fullName) < 2 || mb_strlen($fullName) > 100) {
            $errors['fullName'] = 'Enter a name between 2 and 100 characters.';
        }
        if (mb_strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $errors['email'] = 'Enter a valid email address.';
        }
        // The page has inputs for name, email and organization; organization is required when the organizer said so.
        foreach ($settings['registrationFields'] ?? [] as $field) {
            if (($field['id'] ?? '') === 'organization' && ! empty($field['required']) && $organization === '') {
                $errors['organization'] = ($field['label'] ?: 'Organization') . ' is required.';
            }
        }
        if ($errors !== []) {
            throw ApiException::validation($errors, (string) reset($errors));
        }

        $clean = [];
        foreach ($answers as $key => $value) {
            if (is_scalar($value) && ! in_array($key, ['fullName', 'email'], true)) {
                $clean[mb_substr((string) $key, 0, 60)] = mb_substr(trim((string) $value), 0, 500);
            }
        }

        $parts = preg_split('/\s+/', $fullName) ?: [$fullName];
        $last  = count($parts) > 1 ? array_pop($parts) : '';

        $bundle = (new RegistrationService())->register($event, [
            'first_name'     => mb_substr(implode(' ', $parts), 0, 100),
            'last_name'      => mb_substr($last, 0, 100),
            'email'          => $email,
            'organization'   => $organization !== '' ? mb_substr($organization, 0, 150) : null,
            'contact_number' => isset($clean['contact_number']) && $clean['contact_number'] !== '' ? mb_substr($clean['contact_number'], 0, 20) : null,
            'position'       => isset($clean['position']) && $clean['position'] !== '' ? mb_substr($clean['position'], 0, 100) : null,
        ], ($input['source'] ?? '') === 'qr' ? 'qr' : 'link');

        $registrationId = (int) $bundle['registration']['id'];
        (new RegistrationModel())->update($registrationId, ['answers' => json_encode($clean, JSON_UNESCAPED_UNICODE)]);

        $participant = $this->app->presentParticipant($this->app->registrationRow($registrationId), null);

        return $this->created($participant, $bundle['registration']['status'] === 'confirmed'
            ? 'You are registered. Download your event pass.'
            : 'Registration received. Your pass will be ready once your payment is verified.');
    }

    /**
     * GET /api/app/public/events/{id or slug}/poster
     */
    public function poster(string $key)
    {
        $event = $this->visibleEvent($key);

        return $this->sendFile((string) (new FileStorage())->absolute($event['image'] ?? null), null, true, 3600);
    }

    /**
     * GET /api/app/public/events/{id or slug}/pass-template
     */
    public function passTemplate(string $key)
    {
        $event    = $this->visibleEvent($key);
        $template = (new PassTemplateModel())->where('event_id', $event['id'])->first();

        return $this->sendFile((string) (new FileStorage())->absolute($template['image_path'] ?? null), null, true, 3600);
    }

    /**
     * Published, completed or cancelled event by numeric id or slug.
     *
     * @return array<string, mixed>
     */
    /**
     * POST /api/app/public/events/{id or slug}/report {name, email?, reason, subject?}
     * Reports a listing to the KITAKIT administrator (Admin -> Moderation).
     */
    public function report(string $key)
    {
        $event = $this->visibleEvent($key);

        return $this->created(
            (new AdminWorkspaceService())->createReport($event, $this->payload()),
            'Thank you. The KITAKIT team will review this event.'
        );
    }

    private function visibleEvent(string $key): array
    {
        $model = (new EventModel())->whereIn('status', ['published', 'completed', 'cancelled']);
        $event = ctype_digit($key)
            ? $model->where('id', (int) $key)->first()
            : $model->where('slug', $key)->first();

        if ($event === null) {
            throw new ApiException('This registration link does not match a published event.', 404);
        }

        return $event;
    }
}
