<?php

namespace App\Controllers\Api;

use App\Exceptions\ApiException;
use App\Models\EventModel;
use App\Models\EventSessionModel;
use App\Services\EventService;
use App\Services\FileStorage;
use App\Services\RegistrationService;

/**
 * Public event listing, details and registration (no authentication).
 */
class PublicEventController extends BaseApiController
{
    /**
     * GET /api/public/events?q=&include_past=0&page=1&per_page=12
     */
    public function index()
    {
        $model = (new EventModel())->whereIn('status', ['published', 'completed']);

        if (! kitakit_bool($this->request->getGet('include_past'))) {
            $model->where('status', 'published')->where('end_date >=', kitakit_now());
        }

        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()->like('title', $q)->orLike('location', $q)->orLike('venue_name', $q)->orLike('description', $q)->groupEnd();
        }

        if (($category = trim((string) $this->request->getGet('category'))) !== '') {
            $model->where('category', $category);
        }

        $model->orderBy('event_date', 'ASC');
        [$rows, $meta] = $this->paginateModel($model, 12);

        $service = new EventService();

        return $this->success(array_map(static fn (array $e): array => $service->presentPublic($e), $rows), 'OK', 200, $meta);
    }

    /**
     * GET /api/public/events/{slug}
     */
    public function show(string $slug)
    {
        $event = $this->findVisible($slug);

        $data             = (new EventService())->presentPublic($event);
        $data['sessions'] = (new EventSessionModel())
            ->select('id, title, description, speaker, location, starts_at, ends_at, sort_order')
            ->where('event_id', $event['id'])
            ->orderBy('sort_order', 'ASC')->orderBy('starts_at', 'ASC')
            ->findAll();

        return $this->success($data);
    }

    /**
     * GET /api/public/events/{slug}/image
     */
    public function image(string $slug)
    {
        $event = $this->findVisible($slug);

        return $this->sendFile((string) (new FileStorage())->absolute($event['image']), null, true, 3600);
    }

    /**
     * GET /api/public/events/{slug}/payment-qr
     */
    public function paymentQr(string $slug)
    {
        $event = $this->findVisible($slug);
        if ($event['registration_type'] !== 'paid') {
            throw ApiException::notFound('Payment QR');
        }

        return $this->sendFile((string) (new FileStorage())->absolute($event['payment_qr_path']), null, true, 3600);
    }

    /**
     * POST /api/public/events/{slug}/register
     * {first_name, middle_name?, last_name, email, contact_number?, organization?, position?, source?: link|qr}
     * ("full_name" is accepted instead of first_name + last_name.)
     */
    public function register(string $slug)
    {
        return $this->registerFor($this->findVisible($slug));
    }

    /**
     * POST /api/events/{id}/registrations - original URL of the project, by event id.
     * Accepts {full_name, email, contact_number} as before, or the detailed name fields.
     */
    public function registerById(int $id)
    {
        $event = (new EventModel())->whereIn('status', ['published', 'completed', 'cancelled'])->find($id);
        if ($event === null) {
            throw ApiException::notFound('Event');
        }

        return $this->registerFor($event);
    }

    /**
     * @param array<string, mixed> $event
     */
    private function registerFor(array $event)
    {
        $input = RegistrationService::normalizePerson($this->payload());
        $rules = RegistrationService::participantRules() + ['source' => 'permit_empty|in_list[link,qr]'];
        $data  = $this->validateOrFail($input, $rules, [
            'contact_number' => ['regex_match' => 'Enter a valid contact number (digits, spaces, +, - and parentheses).'],
        ]);

        $bundle = (new RegistrationService())->register($event, $data, $data['source'] ?? 'link');
        $reg    = $bundle['registration'];

        $message = $reg['status'] === 'confirmed'
            ? 'You are registered! Your event pass has been sent to your email.'
            : 'Registration received. Please submit your payment to confirm your slot.';

        return $this->created([
            'registration_code' => $reg['registration_code'],
            'status'            => $reg['status'],
            'access_token'      => $reg['access_token'],
            'portal_url'        => kitakit_frontend_link('participantLinkPath', $reg['access_token']),
            'payment_required'  => $reg['status'] === 'pending' && $event['registration_type'] === 'paid',
        ], $message);
    }

    /**
     * Published, completed and cancelled events are publicly visible; drafts are not.
     *
     * @return array<string, mixed>
     */
    private function findVisible(string $slug): array
    {
        $event = (new EventModel())->where('slug', $slug)
            ->whereIn('status', ['published', 'completed', 'cancelled'])
            ->first();

        if ($event === null) {
            throw ApiException::notFound('Event');
        }

        return $event;
    }
}
