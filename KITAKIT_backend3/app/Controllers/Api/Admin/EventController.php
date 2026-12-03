<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\BaseApiController;
use App\Exceptions\ApiException;
use App\Models\EventModel;
use App\Models\KioskSessionModel;
use App\Models\OrganizerModel;
use App\Services\EventService;

/**
 * Administrator oversight of every event.
 */
class EventController extends BaseApiController
{
    /**
     * GET /api/admin/events?status=&organizer_id=&q=&page=&per_page=
     */
    public function index()
    {
        $model = (new EventModel())->select(
            "events.id, events.organizer_id, events.title, events.slug, events.category, events.location, events.venue_name, events.event_date, events.end_date,
             events.registration_type, events.registration_fee, events.capacity, events.status, events.published_at,
             events.cancelled_at, events.created_at, organizers.name AS organizer_name, organizers.organization_name,
             (SELECT COUNT(*) FROM registrations r WHERE r.event_id = events.id AND r.status IN ('pending','confirmed')) AS active_registrations",
            false
        )->join('organizers', 'organizers.id = events.organizer_id', 'left');

        $status = $this->request->getGet('status');
        if (in_array($status, ['draft', 'published', 'cancelled', 'completed'], true)) {
            $model->where('events.status', $status);
        }
        if (($organizerId = (int) $this->request->getGet('organizer_id')) > 0) {
            $model->where('events.organizer_id', $organizerId);
        }
        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()->like('events.title', $q)->orLike('events.location', $q)->orLike('events.venue_name', $q)->orLike('organizers.name', $q)->groupEnd();
        }

        $model->orderBy('events.event_date', 'DESC');
        [$rows, $meta] = $this->paginateModel($model);

        foreach ($rows as &$row) {
            $row['active_registrations'] = (int) $row['active_registrations'];
        }

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * GET /api/admin/events/{id}
     */
    public function show(int $id)
    {
        $event     = $this->find($id);
        $service   = new EventService();
        $organizer = (new OrganizerModel())->withDeleted()->find($event['organizer_id']);

        return $this->success([
            'event'     => $service->presentForOrganizer($event),
            'organizer' => OrganizerModel::present($organizer),
            'stats'     => $service->stats($event),
        ]);
    }

    /**
     * POST /api/admin/events/{id}/cancel {reason}
     * Participants are not emailed; the organizer can send an announcement.
     */
    public function cancel(int $id)
    {
        $event = $this->find($id);
        if (in_array($event['status'], ['cancelled', 'completed'], true)) {
            throw ApiException::conflict('This event is already ' . $event['status'] . '.');
        }

        $data = $this->validateOrFail($this->payload(), ['reason' => 'required|string|min_length[3]|max_length[2000]']);

        (new EventModel())->update($id, [
            'status'              => 'cancelled',
            'cancelled_at'        => kitakit_now(),
            'cancellation_reason' => '[Cancelled by administrator] ' . $data['reason'],
        ]);

        (new KioskSessionModel())->where('event_id', $id)->where('status', 'active')
            ->set(['status' => 'ended', 'ended_at' => kitakit_now()])
            ->update();

        (new \App\Services\AuditService())->record('Event cancelled', (string) $event['title'], 'Events', [
            'target_type' => 'event', 'target_id' => $id, 'reason' => $data['reason'],
        ]);

        return $this->success((new EventService())->presentForOrganizer($this->find($id)), 'Event cancelled.');
    }

    /**
     * @return array<string, mixed>
     */
    private function find(int $id): array
    {
        $event = (new EventModel())->find($id);
        if ($event === null) {
            throw ApiException::notFound('Event');
        }

        return $event;
    }
}
