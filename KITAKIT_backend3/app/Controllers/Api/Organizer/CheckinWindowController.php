<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Models\AttendanceRecordModel;
use App\Models\CheckinWindowModel;
use App\Models\EventSessionModel;

/**
 * Check-in windows: time ranges during which kiosks accept check-ins.
 */
class CheckinWindowController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/checkin-windows
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $windows = (new CheckinWindowModel())
            ->select('checkin_windows.*, event_sessions.title AS session_title,
                      (SELECT COUNT(*) FROM attendance_records a WHERE a.checkin_window_id = checkin_windows.id) AS checked_in', false)
            ->join('event_sessions', 'event_sessions.id = checkin_windows.event_session_id', 'left')
            ->where('checkin_windows.event_id', $eventId)
            ->orderBy('checkin_windows.opens_at', 'ASC')
            ->findAll();

        $now = kitakit_now();
        foreach ($windows as &$window) {
            $window['checked_in'] = (int) $window['checked_in'];
            $window['is_open']    = $window['opens_at'] <= $now && $window['closes_at'] >= $now;
        }

        return $this->success($windows);
    }

    /**
     * POST /api/organizer/events/{eventId}/checkin-windows
     * {label, opens_at, closes_at, event_session_id?, counts_for_certificate?: true}
     */
    public function create(int $eventId)
    {
        $event = $this->editableEvent($eventId);
        $data  = $this->validateWindow($event, $this->payload(), null);

        $data['event_id']                 = $eventId;
        $data['counts_for_certificate'] ??= 1;

        $model = new CheckinWindowModel();
        $id    = $model->insert($data, true);

        return $this->created($model->find($id), 'Check-in window created.');
    }

    /**
     * PUT /api/organizer/events/{eventId}/checkin-windows/{id}
     */
    public function update(int $eventId, int $id)
    {
        $event  = $this->editableEvent($eventId);
        $model  = new CheckinWindowModel();
        $window = $model->where('event_id', $eventId)->find($id);

        if ($window === null) {
            throw ApiException::notFound('Check-in window');
        }

        $data = $this->validateWindow($event, $this->payload(), $window);
        if ($data !== []) {
            $model->update($id, $data);
        }

        return $this->success($model->find($id), 'Check-in window updated.');
    }

    /**
     * DELETE /api/organizer/events/{eventId}/checkin-windows/{id} - only windows without check-ins.
     */
    public function destroy(int $eventId, int $id)
    {
        $this->editableEvent($eventId);
        $model = new CheckinWindowModel();

        if ($model->where('event_id', $eventId)->find($id) === null) {
            throw ApiException::notFound('Check-in window');
        }
        if ((new AttendanceRecordModel())->where('checkin_window_id', $id)->countAllResults() > 0) {
            throw ApiException::conflict('This window already has check-ins and cannot be deleted. Adjust its times instead.');
        }

        $model->delete($id);

        return $this->success(null, 'Check-in window deleted.');
    }

    /**
     * @param array<string, mixed>      $event
     * @param array<string, mixed>      $input
     * @param array<string, mixed>|null $existing
     *
     * @return array<string, mixed>
     */
    private function validateWindow(array $event, array $input, ?array $existing): array
    {
        $required = $existing === null ? 'required' : 'if_exist|required';
        $input    = $this->normalizeDates(
            $this->only($input, ['label', 'opens_at', 'closes_at', 'event_session_id', 'counts_for_certificate']),
            ['opens_at', 'closes_at']
        );

        $data = $this->validateOrFail($input, [
            'label'                  => "{$required}|string|max_length[100]",
            'opens_at'               => "{$required}|valid_date[Y-m-d H:i:s]",
            'closes_at'              => "{$required}|valid_date[Y-m-d H:i:s]",
            'event_session_id'       => 'permit_empty|is_natural_no_zero',
            'counts_for_certificate' => 'permit_empty|in_list[0,1]',
        ]);

        if (array_key_exists('event_session_id', $data)) {
            if ($data['event_session_id'] === '' || $data['event_session_id'] === null) {
                $data['event_session_id'] = null;
            } elseif ((new EventSessionModel())->where('event_id', $event['id'])->find((int) $data['event_session_id']) === null) {
                throw ApiException::validation(['event_session_id' => 'This session does not belong to the event.']);
            }
        }
        if (array_key_exists('counts_for_certificate', $data)) {
            $data['counts_for_certificate'] = $data['counts_for_certificate'] === '' ? 1 : (int) $data['counts_for_certificate'];
        }

        $merged = array_merge($existing ?? [], $data);
        if ($merged['closes_at'] <= $merged['opens_at']) {
            throw ApiException::validation(['closes_at' => 'The window must close after it opens.']);
        }
        if ($merged['opens_at'] > kitakit_event_end($event)) {
            throw ApiException::validation(['opens_at' => 'The window cannot open after the event ends.']);
        }

        return $data;
    }
}
