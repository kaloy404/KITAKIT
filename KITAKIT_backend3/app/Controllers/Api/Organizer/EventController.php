<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Models\AnnouncementModel;
use App\Models\EventModel;
use App\Models\EventSessionModel;
use App\Models\KioskSessionModel;
use App\Services\AnnouncementService;
use App\Services\EventService;
use App\Services\FileStorage;

/**
 * Organizer event management: CRUD, publishing, cancellation, image, payment QR and stats.
 *
 * Event fields: title, description, category, location, venue_name, address, event_date, end_date,
 * registration_opens_at, registration_deadline, capacity, registration_type, registration_fee,
 * payment_instructions, pass_label, slug, status.
 */
class EventController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events?status=&category=&q=&sort=oldest&page=&per_page=
     */
    public function index()
    {
        $model = (new EventModel())->select(
            "events.*,
             (SELECT COUNT(*) FROM registrations r WHERE r.event_id = events.id AND r.status IN ('pending','confirmed')) AS active_registrations,
             (SELECT COUNT(*) FROM registrations r WHERE r.event_id = events.id AND r.status = 'pending') AS pending_registrations",
            false
        )->where('events.organizer_id', $this->organizerId());

        $status = $this->request->getGet('status');
        if (in_array($status, ['draft', 'published', 'cancelled', 'completed'], true)) {
            $model->where('events.status', $status);
        }
        if (($category = trim((string) $this->request->getGet('category'))) !== '') {
            $model->where('events.category', $category);
        }
        $q = trim((string) ($this->request->getGet('q') ?? $this->request->getGet('search') ?? ''));
        if ($q !== '') {
            $model->groupStart()
                ->like('events.title', $q)->orLike('events.location', $q)
                ->orLike('events.venue_name', $q)->orLike('events.description', $q)
                ->groupEnd();
        }

        $model->orderBy('events.event_date', $this->request->getGet('sort') === 'oldest' ? 'ASC' : 'DESC');

        [$rows, $meta] = $this->paginateModel($model);
        $service = new EventService();

        $rows = array_map(static function (array $row) use ($service): array {
            $row['active_registrations']  = (int) $row['active_registrations'];
            $row['pending_registrations'] = (int) $row['pending_registrations'];

            return $service->presentForOrganizer($row);
        }, $rows);

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * POST /api/organizer/events
     * {title, location, event_date, end_date?, description?, category?, venue_name?, address?,
     *  registration_opens_at?, registration_deadline?, capacity?, registration_type?: free|paid,
     *  registration_fee?, payment_instructions?, pass_label?, slug?, status?: draft|published}
     */
    public function create()
    {
        $service = new EventService();
        $input   = $this->normalizeDates($this->payload(), EventService::DATE_FIELDS);
        $rules   = $service->rules(false) + [
            'slug'   => 'permit_empty|alpha_dash|max_length[200]',
            'status' => 'permit_empty|in_list[draft,published]',
        ];
        $data = $this->validateOrFail($input, $rules);
        $data = $service->prepare($data);

        $slug = strtolower(trim((string) ($data['slug'] ?? '')));
        if ($slug !== '' && $service->uniqueSlug($slug) !== $slug) {
            throw ApiException::validation(['slug' => 'This link is already taken.']);
        }

        $row = $this->only($data, EventService::EDITABLE_FIELDS) + [
            'organizer_id' => $this->organizerId(),
            'slug'         => $slug !== '' ? $slug : $service->uniqueSlug($data['title']),
            'status'       => 'draft',
        ];
        $row['pass_label'] ??= 'Event Pass';

        if (($data['status'] ?? '') === 'published') {
            $service->assertPublishable($row);
            $row['status']       = 'published';
            $row['published_at'] = kitakit_now();
        }

        $model = new EventModel();
        $id    = $model->insert($row, true);

        return $this->created(
            $service->presentForOrganizer($model->find($id)),
            $row['status'] === 'published' ? 'Event created and published.' : 'Event created as a draft.'
        );
    }

    /**
     * GET /api/organizer/events/{id}
     */
    public function show(int $id)
    {
        $event    = $this->ownedEvent($id);
        $sessions = (new EventSessionModel())->where('event_id', $id)
            ->orderBy('sort_order', 'ASC')->orderBy('starts_at', 'ASC')
            ->findAll();

        return $this->success((new EventService())->presentForOrganizer($event) + ['sessions' => $sessions]);
    }

    /**
     * PUT|PATCH /api/organizer/events/{id} - partial updates are allowed.
     * "status" may also be sent: published, draft, completed, or cancelled (with cancellation_reason).
     */
    public function update(int $id)
    {
        $event   = $this->editableEvent($id);
        $service = new EventService();
        $payload = $this->payload();

        $input = $this->only($payload, [...EventService::EDITABLE_FIELDS, 'slug']);
        $input = $this->normalizeDates($input, EventService::DATE_FIELDS);
        $data  = $this->validateOrFail($input, $service->rules(true) + ['slug' => 'permit_empty|alpha_dash|max_length[200]']);
        $data  = $service->prepare($data, $event);

        if (array_key_exists('slug', $data)) {
            $slug = strtolower(trim((string) $data['slug']));
            if ($slug === '') {
                unset($data['slug']);
            } elseif ($service->uniqueSlug($slug, $id) !== $slug) {
                throw ApiException::validation(['slug' => 'This link is already taken.']);
            } else {
                $data['slug'] = $slug;
            }
        } elseif ($event['status'] === 'draft' && isset($data['title']) && $data['title'] !== $event['title']) {
            // Drafts follow their title; published links never change silently.
            $data['slug'] = $service->uniqueSlug($data['title'], $id);
        }

        $status = $payload['status'] ?? null;
        if ($status !== null && ! in_array($status, ['draft', 'published', 'cancelled', 'completed'], true)) {
            throw ApiException::validation(['status' => 'Status must be draft, published, cancelled or completed.']);
        }

        $merged = array_merge($event, $data);
        if ($event['status'] === 'published') {
            $service->assertPublishable($merged, false);
        }

        if ($data !== []) {
            (new EventModel())->update($id, $data);
        }

        $message = 'Event updated.';
        if ($status !== null && $status !== $event['status']) {
            $event   = (new EventModel())->find($id);
            $message = match ($status) {
                'published' => $this->transitionPublish($event),
                'draft'     => $this->transitionUnpublish($event),
                'completed' => $this->transitionComplete($event),
                'cancelled' => $this->transitionCancel($event, (string) ($payload['cancellation_reason'] ?? $payload['reason'] ?? ''), kitakit_bool($payload['notify'] ?? false))['message'],
            };
        } elseif ($event['status'] === 'published') {
            $changed = array_filter(
                ['event_date', 'end_date', 'location', 'venue_name', 'address'],
                static fn (string $f): bool => array_key_exists($f, $data) && (string) $data[$f] !== (string) $event[$f]
            );
            if ($changed !== []) {
                $message .= ' The schedule or venue changed; consider sending an announcement to registrants.';
            }
        }

        return $this->success($service->presentForOrganizer((new EventModel())->find($id)), $message);
    }

    /**
     * DELETE /api/organizer/events/{id} - soft delete; only events without active registrations.
     */
    public function destroy(int $id)
    {
        $event  = $this->ownedEvent($id);
        $active = db_connect()->table('registrations')->where('event_id', $id)->whereIn('status', ['pending', 'confirmed'])->countAllResults();

        if ($active > 0 && $event['status'] !== 'cancelled') {
            throw ApiException::conflict("This event has {$active} active registration(s). Cancel the event instead of deleting it.");
        }

        (new EventModel())->delete($id);

        return $this->success(null, 'Event deleted.');
    }

    /**
     * POST /api/organizer/events/{id}/publish
     */
    public function publish(int $id)
    {
        $message = $this->transitionPublish($this->ownedEvent($id));

        return $this->success((new EventService())->presentForOrganizer((new EventModel())->find($id)), $message);
    }

    /**
     * POST /api/organizer/events/{id}/unpublish - back to draft while nobody has registered.
     */
    public function unpublish(int $id)
    {
        $message = $this->transitionUnpublish($this->ownedEvent($id));

        return $this->success((new EventService())->presentForOrganizer((new EventModel())->find($id)), $message);
    }

    /**
     * POST /api/organizer/events/{id}/cancel {reason, notify?: true}
     * With notify, an announcement is emailed to every pending and confirmed registrant.
     */
    public function cancel(int $id)
    {
        $input  = $this->payload();
        $result = $this->transitionCancel($this->ownedEvent($id), (string) ($input['reason'] ?? ''), kitakit_bool($input['notify'] ?? true));

        return $this->success([
            'event'        => (new EventService())->presentForOrganizer((new EventModel())->find($id)),
            'notification' => $result['notification'],
        ], $result['message']);
    }

    /**
     * POST /api/organizer/events/{id}/complete
     */
    public function complete(int $id)
    {
        $message = $this->transitionComplete($this->ownedEvent($id));

        return $this->success((new EventService())->presentForOrganizer((new EventModel())->find($id)), $message);
    }

    /**
     * GET /api/organizer/events/{id}/stats
     */
    public function stats(int $id)
    {
        return $this->success((new EventService())->stats($this->ownedEvent($id)));
    }

    // ------------------------------------------------------------------
    // Event image and payment QR
    // ------------------------------------------------------------------

    /**
     * GET /api/organizer/events/{id}/image
     */
    public function image(int $id)
    {
        $event = $this->ownedEvent($id);

        return $this->sendFile((string) (new FileStorage())->absolute($event['image']));
    }

    /**
     * POST /api/organizer/events/{id}/image  (multipart field "image": JPG/PNG/WEBP, max 5 MB)
     * Stored in writable/uploads/events like the original EventImageController.
     */
    public function uploadImage(int $id)
    {
        $event   = $this->editableEvent($id);
        $storage = new FileStorage();
        $file    = $this->request->getFile('image') ?? $this->request->getFile('poster');
        $stored  = $storage->store($file, 'events', FileStorage::IMAGES, 'image');

        (new EventModel())->update($id, ['image' => basename($stored['path'])]);
        $storage->delete($event['image']);

        return $this->success((new EventService())->presentForOrganizer((new EventModel())->find($id)), 'Event image uploaded.');
    }

    /**
     * DELETE /api/organizer/events/{id}/image
     */
    public function deleteImage(int $id)
    {
        $event = $this->editableEvent($id);
        if (empty($event['image'])) {
            throw ApiException::notFound('Event image');
        }

        (new EventModel())->update($id, ['image' => null]);
        (new FileStorage())->delete($event['image']);

        return $this->success((new EventService())->presentForOrganizer((new EventModel())->find($id)), 'Event image deleted.');
    }

    /**
     * GET /api/organizer/events/{id}/payment-qr
     */
    public function paymentQr(int $id)
    {
        $event = $this->ownedEvent($id);

        return $this->sendFile((string) (new FileStorage())->absolute($event['payment_qr_path']));
    }

    /**
     * POST /api/organizer/events/{id}/payment-qr  (multipart field "payment_qr")
     */
    public function uploadPaymentQr(int $id)
    {
        $event   = $this->editableEvent($id);
        $storage = new FileStorage();
        $stored  = $storage->store($this->request->getFile('payment_qr'), 'payment-qr/' . $id, FileStorage::IMAGES, 'payment_qr');

        (new EventModel())->update($id, ['payment_qr_path' => $stored['path']]);
        $storage->delete($event['payment_qr_path']);

        return $this->success((new EventService())->presentForOrganizer((new EventModel())->find($id)), 'Payment QR uploaded.');
    }

    /**
     * DELETE /api/organizer/events/{id}/payment-qr
     */
    public function deletePaymentQr(int $id)
    {
        $event = $this->editableEvent($id);
        if (empty($event['payment_qr_path'])) {
            throw ApiException::notFound('Payment QR');
        }
        if ($event['status'] === 'published' && $event['registration_type'] === 'paid' && empty($event['payment_instructions'])) {
            throw ApiException::unprocessable('Add payment instructions first; a published paid event needs a way to pay.');
        }

        (new EventModel())->update($id, ['payment_qr_path' => null]);
        (new FileStorage())->delete($event['payment_qr_path']);

        return $this->success((new EventService())->presentForOrganizer((new EventModel())->find($id)), 'Payment QR removed.');
    }

    // ------------------------------------------------------------------
    // Status transitions (shared by the dedicated endpoints and update()).
    // ------------------------------------------------------------------

    /**
     * @param array<string, mixed> $event
     */
    private function transitionPublish(array $event): string
    {
        if ($event['status'] !== 'draft') {
            throw ApiException::conflict('Only draft events can be published (current status: ' . $event['status'] . ').');
        }

        (new EventService())->assertPublishable($event);
        (new EventModel())->update($event['id'], [
            'status'       => 'published',
            'published_at' => $event['published_at'] ?? kitakit_now(),
        ]);

        return 'Event published. Registration is now open.';
    }

    /**
     * @param array<string, mixed> $event
     */
    private function transitionUnpublish(array $event): string
    {
        if ($event['status'] !== 'published') {
            throw ApiException::conflict('Only published events can be moved back to draft.');
        }
        if (db_connect()->table('registrations')->where('event_id', $event['id'])->countAllResults() > 0) {
            throw ApiException::conflict('People have already registered. Cancel the event instead.');
        }

        (new EventModel())->update($event['id'], ['status' => 'draft']);

        return 'Event moved back to draft.';
    }

    /**
     * @param array<string, mixed> $event
     */
    private function transitionComplete(array $event): string
    {
        if ($event['status'] !== 'published') {
            throw ApiException::conflict('Only published events can be marked as completed.');
        }
        if (strtotime((string) $event['event_date']) > time()) {
            throw ApiException::unprocessable('An event cannot be completed before it starts.');
        }

        (new EventModel())->update($event['id'], ['status' => 'completed']);
        $this->endKiosks((int) $event['id']);

        return 'Event marked as completed.';
    }

    /**
     * @param array<string, mixed> $event
     *
     * @return array{message: string, notification: array<string, mixed>|null}
     */
    private function transitionCancel(array $event, string $reason, bool $notify): array
    {
        if (in_array($event['status'], ['cancelled', 'completed'], true)) {
            throw ApiException::conflict('This event is already ' . $event['status'] . '.');
        }

        $reason = trim($reason);
        if (mb_strlen($reason) < 3 || mb_strlen($reason) > 2000) {
            throw ApiException::validation(['reason' => 'Give a cancellation reason (3 to 2,000 characters).']);
        }

        (new EventModel())->update($event['id'], [
            'status'              => 'cancelled',
            'cancelled_at'        => kitakit_now(),
            'cancellation_reason' => $reason,
        ]);
        $this->endKiosks((int) $event['id']);

        $delivery = null;
        if ($notify) {
            $announcements  = new AnnouncementModel();
            $announcementId = $announcements->insert([
                'event_id'   => $event['id'],
                'type'       => 'general',
                'subject'    => 'Event cancelled: ' . mb_substr($event['title'], 0, 150),
                'message'    => "We are sorry to inform you that {$event['title']} has been cancelled.\n\nReason: {$reason}",
                'audience'   => 'all_active',
                'status'     => 'draft',
                'created_by' => $this->organizerId(),
            ], true);

            $result   = (new AnnouncementService())->send($announcements->find($announcementId));
            $delivery = array_diff_key($result, ['announcement' => true]) + ['announcement_id' => (int) $announcementId];
        }

        return ['message' => 'Event cancelled.', 'notification' => $delivery];
    }

    private function endKiosks(int $eventId): void
    {
        (new KioskSessionModel())->where('event_id', $eventId)->where('status', 'active')
            ->set(['status' => 'ended', 'ended_at' => kitakit_now(), 'ended_by' => $this->organizerId()])
            ->update();
    }
}
