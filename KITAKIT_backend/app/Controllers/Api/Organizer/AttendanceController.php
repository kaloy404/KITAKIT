<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Models\AttendanceCorrectionModel;
use App\Models\AttendanceRecordModel;
use App\Models\RegistrationModel;
use App\Services\AttendanceService;

/**
 * Attendance lists, manual check-in and audited corrections.
 */
class AttendanceController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/attendance?window_id=&method=kiosk|manual&q=
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $model = (new AttendanceRecordModel())
            ->select('attendance_records.*, checkin_windows.label AS window_label, registrations.registration_code,
                      participants.first_name, participants.middle_name, participants.last_name, participants.email,
                      participants.organization, kiosk_sessions.kiosk_name')
            ->join('checkin_windows', 'checkin_windows.id = attendance_records.checkin_window_id')
            ->join('registrations', 'registrations.id = attendance_records.registration_id')
            ->join('participants', 'participants.id = registrations.participant_id')
            ->join('kiosk_sessions', 'kiosk_sessions.id = attendance_records.kiosk_session_id', 'left')
            ->where('attendance_records.event_id', $eventId);

        if (($windowId = (int) $this->request->getGet('window_id')) > 0) {
            $model->where('attendance_records.checkin_window_id', $windowId);
        }
        $method = $this->request->getGet('method');
        if (in_array($method, ['kiosk', 'manual'], true)) {
            $model->where('attendance_records.method', $method);
        }
        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()
                ->like('participants.first_name', $q)->orLike('participants.last_name', $q)
                ->orLike('participants.email', $q)->orLike('registrations.registration_code', $q)
                ->groupEnd();
        }

        $model->orderBy('attendance_records.checked_in_at', 'DESC');
        [$rows, $meta] = $this->paginateModel($model, 50);

        foreach ($rows as &$row) {
            $row['full_name'] = kitakit_full_name($row, false);
        }

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * GET /api/organizer/events/{eventId}/attendance/summary
     * Per confirmed registrant: check-ins and which windows were attended.
     */
    public function summary(int $eventId)
    {
        $this->ownedEvent($eventId);
        $db = db_connect();

        $windows = $db->table('checkin_windows')->select('id, label, opens_at, closes_at, counts_for_certificate')
            ->where('event_id', $eventId)->orderBy('opens_at', 'ASC')->get()->getResultArray();

        $registrants = $db->table('registrations r')
            ->select('r.id AS registration_id, r.registration_code, p.first_name, p.middle_name, p.last_name, p.email, p.organization')
            ->join('participants p', 'p.id = r.participant_id')
            ->where('r.event_id', $eventId)
            ->where('r.status', 'confirmed')
            ->orderBy('p.last_name', 'ASC')->orderBy('p.first_name', 'ASC')
            ->get()->getResultArray();

        $records = $db->table('attendance_records')->select('registration_id, checkin_window_id, checked_in_at')
            ->where('event_id', $eventId)->get()->getResultArray();

        $byRegistration = [];
        foreach ($records as $record) {
            $byRegistration[$record['registration_id']][$record['checkin_window_id']] = $record['checked_in_at'];
        }

        $counted = array_column(array_filter($windows, static fn (array $w): bool => (bool) $w['counts_for_certificate']), 'id');

        $rows = array_map(static function (array $r) use ($byRegistration, $windows, $counted): array {
            $attended = $byRegistration[$r['registration_id']] ?? [];

            return [
                'registration_id'   => (int) $r['registration_id'],
                'registration_code' => $r['registration_code'],
                'name'              => kitakit_full_name($r, false),
                'email'             => $r['email'],
                'organization'      => $r['organization'],
                'checkins'          => count($attended),
                'counted_checkins'  => count(array_intersect(array_keys($attended), $counted)),
                'windows'           => array_map(static fn (array $w): array => [
                    'window_id'     => (int) $w['id'],
                    'checked_in_at' => $attended[$w['id']] ?? null,
                ], $windows),
            ];
        }, $registrants);

        return $this->success([
            'windows'          => $windows,
            'confirmed'        => count($registrants),
            'attended_any'     => count(array_filter($rows, static fn (array $r): bool => $r['checkins'] > 0)),
            'registrants'      => $rows,
        ]);
    }

    /**
     * POST /api/organizer/events/{eventId}/attendance/check-in
     * {registration_id | registration_code | qr_token | code, checkin_window_id, checked_in_at?}
     */
    public function manualCheckIn(int $eventId)
    {
        $event = $this->ownedEvent($eventId);
        $input = $this->normalizeDates($this->payload(), ['checked_in_at']);
        $data  = $this->validateOrFail($input, [
            'checkin_window_id' => 'required|is_natural_no_zero',
            'checked_in_at'     => 'permit_empty|valid_date[Y-m-d H:i:s]',
        ]);

        $registration = $this->resolveRegistration($eventId, $input);

        $record = (new AttendanceService())->manualCheckIn(
            $event,
            $registration,
            (int) $data['checkin_window_id'],
            ($data['checked_in_at'] ?? '') ?: null,
            $this->organizerId(),
        );

        return $this->created($record, 'Checked in.');
    }

    /**
     * GET /api/organizer/events/{eventId}/attendance/corrections
     */
    public function corrections(int $eventId)
    {
        $this->ownedEvent($eventId);

        $model = (new AttendanceCorrectionModel())
            ->select('attendance_corrections.*, checkin_windows.label AS window_label, registrations.registration_code,
                      participants.first_name, participants.middle_name, participants.last_name, organizers.name AS corrected_by_name')
            ->join('checkin_windows', 'checkin_windows.id = attendance_corrections.checkin_window_id')
            ->join('registrations', 'registrations.id = attendance_corrections.registration_id')
            ->join('participants', 'participants.id = registrations.participant_id')
            ->join('organizers', 'organizers.id = attendance_corrections.corrected_by', 'left')
            ->where('registrations.event_id', $eventId)
            ->orderBy('attendance_corrections.created_at', 'DESC');

        [$rows, $meta] = $this->paginateModel($model, 50);

        foreach ($rows as &$row) {
            $row['full_name'] = kitakit_full_name($row, false);
        }

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * POST /api/organizer/events/{eventId}/attendance/corrections
     * add:         {action: "add", registration_id, checkin_window_id, checked_in_at, reason}
     * remove:      {action: "remove", attendance_record_id, reason}
     * change_time: {action: "change_time", attendance_record_id, checked_in_at, reason}
     */
    public function correct(int $eventId)
    {
        $event = $this->ownedEvent($eventId);
        $input = $this->normalizeDates($this->payload(), ['checked_in_at']);
        $action = (string) ($input['action'] ?? '');

        $rules = [
            'action' => 'required|in_list[add,remove,change_time]',
            'reason' => 'required|string|min_length[5]|max_length[2000]',
        ];
        if ($action === 'add') {
            $rules += [
                'registration_id'   => 'required|is_natural_no_zero',
                'checkin_window_id' => 'required|is_natural_no_zero',
                'checked_in_at'     => 'required|valid_date[Y-m-d H:i:s]',
            ];
        } elseif (in_array($action, ['remove', 'change_time'], true)) {
            $rules['attendance_record_id'] = 'required|is_natural_no_zero';
            if ($action === 'change_time') {
                $rules['checked_in_at'] = 'required|valid_date[Y-m-d H:i:s]';
            }
        }

        $data       = $this->validateOrFail($input, $rules, ['reason' => ['required' => 'A reason is required for every attendance correction.']]);
        $correction = (new AttendanceService())->correct($event, $data, $this->organizerId());

        return $this->created($correction, 'Attendance corrected.');
    }

    /**
     * @param array<string, mixed> $input
     *
     * @return array<string, mixed>
     */
    private function resolveRegistration(int $eventId, array $input): array
    {
        $service = new AttendanceService();

        if (! empty($input['registration_id'])) {
            $registration = (new RegistrationModel())->where('event_id', $eventId)->find((int) $input['registration_id']);
            if ($registration === null) {
                throw ApiException::notFound('Registration');
            }

            return $registration;
        }

        $code = trim((string) ($input['code'] ?? ''));
        if ($code !== '' && preg_match('/[a-f0-9]{64}/i', $code, $m)) {
            return $service->findRegistration($eventId, $m[0], null);
        }

        return $service->findRegistration(
            $eventId,
            isset($input['qr_token']) ? (string) $input['qr_token'] : null,
            $code !== '' ? $code : (isset($input['registration_code']) ? (string) $input['registration_code'] : null),
        );
    }
}
