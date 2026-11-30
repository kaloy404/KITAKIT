<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Models\AnnouncementModel;
use App\Services\AnnouncementService;

/**
 * Event announcements: drafts, scheduled sends and immediate sends.
 * Scheduled announcements are delivered by `php spark announcements:dispatch` (run it every minute).
 */
class AnnouncementController extends OrganizerBaseController
{
    private const FIELDS = ['type', 'subject', 'message', 'audience', 'scheduled_at'];

    /**
     * GET /api/organizer/events/{eventId}/announcements?status=
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $model = (new AnnouncementModel())->select(
            "announcements.*,
             (SELECT COUNT(*) FROM email_logs l WHERE l.announcement_id = announcements.id AND l.status = 'sent') AS emails_sent,
             (SELECT COUNT(*) FROM email_logs l WHERE l.announcement_id = announcements.id AND l.status = 'failed') AS emails_failed,
             (SELECT COUNT(*) FROM email_logs l WHERE l.announcement_id = announcements.id AND l.status = 'queued') AS emails_queued",
            false
        )->where('announcements.event_id', $eventId);

        $status = $this->request->getGet('status');
        if (in_array($status, ['draft', 'scheduled', 'sending', 'sent', 'failed'], true)) {
            $model->where('announcements.status', $status);
        }

        $model->orderBy('announcements.created_at', 'DESC');
        [$rows, $meta] = $this->paginateModel($model);

        foreach ($rows as &$row) {
            foreach (['emails_sent', 'emails_failed', 'emails_queued'] as $key) {
                $row[$key] = (int) $row[$key];
            }
        }

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * POST /api/organizer/events/{eventId}/announcements
     * {type, subject, message, audience?: confirmed|all_active, scheduled_at?, send_now?: bool}
     */
    public function create(int $eventId)
    {
        $event = $this->ownedEvent($eventId);
        if ($event['status'] === 'draft') {
            throw ApiException::unprocessable('Publish the event before sending announcements.');
        }

        $input = $this->payload();
        $data  = $this->validateAnnouncement($this->only($input, self::FIELDS), false);

        $data += ['event_id' => $eventId, 'created_by' => $this->organizerId(), 'audience' => 'confirmed'];
        $data['status'] = ! empty($data['scheduled_at']) ? 'scheduled' : 'draft';

        $model = new AnnouncementModel();
        $id    = $model->insert($data, true);
        $announcement = $model->find($id);

        if (kitakit_bool($input['send_now'] ?? false)) {
            $result = (new AnnouncementService())->send($announcement);

            return $this->created($result, "Announcement sent to {$result['sent']} of {$result['recipients']} recipient(s).");
        }

        return $this->created(
            $announcement + ['recipient_count' => (new AnnouncementService())->recipientCount($announcement)],
            $announcement['status'] === 'scheduled' ? 'Announcement scheduled.' : 'Announcement saved as a draft.'
        );
    }

    /**
     * GET /api/organizer/events/{eventId}/announcements/{id}
     */
    public function show(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $announcement = $this->find($eventId, $id);

        $emails = db_connect()->table('email_logs')
            ->select('status, COUNT(*) AS total')
            ->where('announcement_id', $id)
            ->groupBy('status')
            ->get()->getResultArray();

        return $this->success($announcement + [
            'recipient_count' => (new AnnouncementService())->recipientCount($announcement),
            'emails'          => array_column($emails, 'total', 'status'),
        ]);
    }

    /**
     * PUT /api/organizer/events/{eventId}/announcements/{id} - drafts, scheduled and failed ones only.
     * Setting scheduled_at schedules it; clearing it (null) returns it to draft.
     */
    public function update(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $announcement = $this->find($eventId, $id);
        $this->assertEditable($announcement);

        $data = $this->validateAnnouncement($this->only($this->payload(), self::FIELDS), true);

        if (array_key_exists('scheduled_at', $data)) {
            $data['status'] = $data['scheduled_at'] !== null ? 'scheduled' : 'draft';
        }

        $model = new AnnouncementModel();
        if ($data !== []) {
            $model->update($id, $data);
        }

        return $this->success($model->find($id), 'Announcement updated.');
    }

    /**
     * DELETE /api/organizer/events/{eventId}/announcements/{id}
     */
    public function destroy(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $announcement = $this->find($eventId, $id);
        $this->assertEditable($announcement);

        (new AnnouncementModel())->delete($id);

        return $this->success(null, 'Announcement deleted.');
    }

    /**
     * POST /api/organizer/events/{eventId}/announcements/{id}/send - sends immediately.
     */
    public function send(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $result = (new AnnouncementService())->send($this->find($eventId, $id));

        return $this->success($result, "Announcement sent to {$result['sent']} of {$result['recipients']} recipient(s).");
    }

    // ------------------------------------------------------------------

    /**
     * @param array<string, mixed> $input
     *
     * @return array<string, mixed>
     */
    private function validateAnnouncement(array $input, bool $partial): array
    {
        $required = $partial ? 'if_exist|required' : 'required';
        $input    = $this->normalizeDates($input, ['scheduled_at']);

        $data = $this->validateOrFail($input, [
            'type'         => "{$required}|in_list[reminder,schedule_change,venue_change,general]",
            'subject'      => "{$required}|string|max_length[200]",
            'message'      => "{$required}|string|max_length[20000]",
            'audience'     => 'permit_empty|in_list[confirmed,all_active]',
            'scheduled_at' => 'permit_empty|valid_date[Y-m-d H:i:s]',
        ]);

        if (array_key_exists('audience', $data) && $data['audience'] === '') {
            unset($data['audience']);
        }
        if (array_key_exists('scheduled_at', $data) || array_key_exists('scheduled_at', $input)) {
            $data['scheduled_at'] = ($data['scheduled_at'] ?? '') !== '' ? $data['scheduled_at'] : null;
            if ($data['scheduled_at'] !== null && $data['scheduled_at'] <= kitakit_now()) {
                throw ApiException::validation(['scheduled_at' => 'Schedule the announcement in the future, or send it now.']);
            }
        }

        return $data;
    }

    /**
     * @return array<string, mixed>
     */
    private function find(int $eventId, int $id): array
    {
        $announcement = (new AnnouncementModel())->where('event_id', $eventId)->find($id);
        if ($announcement === null) {
            throw ApiException::notFound('Announcement');
        }

        return $announcement;
    }

    /**
     * @param array<string, mixed> $announcement
     */
    private function assertEditable(array $announcement): void
    {
        if (! in_array($announcement['status'], ['draft', 'scheduled', 'failed'], true)) {
            throw ApiException::conflict('Sent announcements cannot be changed or deleted.');
        }
    }
}
