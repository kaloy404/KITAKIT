<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Libraries\Transaction;
use App\Models\AttendanceCorrectionModel;
use App\Models\AttendanceRecordModel;
use App\Models\CheckinWindowModel;
use App\Models\ParticipantModel;
use App\Models\RegistrationModel;
use Throwable;

/**
 * Check-ins (kiosk and manual) and audited attendance corrections.
 */
class AttendanceService
{
    private AttendanceRecordModel $records;
    private CheckinWindowModel $windows;

    public function __construct()
    {
        helper('kitakit');
        $this->records = new AttendanceRecordModel();
        $this->windows = new CheckinWindowModel();
    }

    /**
     * Windows of the event that are open at the given time, earliest closing first.
     *
     * @return list<array<string, mixed>>
     */
    public function openWindows(int $eventId, ?string $at = null): array
    {
        $at ??= kitakit_now();

        return $this->windows->where('event_id', $eventId)
            ->where('opens_at <=', $at)
            ->where('closes_at >=', $at)
            ->orderBy('closes_at', 'ASC')
            ->findAll();
    }

    /**
     * Finds a registration of the event by QR token or registration code.
     *
     * @return array<string, mixed>
     */
    public function findRegistration(int $eventId, ?string $qrToken, ?string $code): array
    {
        $query = (new RegistrationModel())->where('event_id', $eventId);

        // Passes encode "KITAKIT:PASS:<qr token>"; a typed code may also be a raw token.
        $qrToken = $qrToken !== null ? preg_replace('/^KITAKIT:PASS:/i', '', trim($qrToken)) : null;
        $code    = $code !== null ? preg_replace('/^KITAKIT:PASS:/i', '', trim($code)) : null;
        if (($qrToken === null || $qrToken === '') && $code !== null && preg_match('/^[a-f0-9]{64}$/i', $code)) {
            [$qrToken, $code] = [$code, null];
        }

        if ($qrToken !== null && $qrToken !== '') {
            $query->where('qr_token', strtolower(trim($qrToken)));
        } elseif ($code !== null && $code !== '') {
            $query->where('registration_code', strtoupper(trim($code)));
        } else {
            throw ApiException::validation(['qr_token' => 'Scan a QR code or enter a registration code.']);
        }

        $registration = $query->first();
        if ($registration === null) {
            throw new ApiException('This QR code is not registered for this event.', 404);
        }

        return $registration;
    }

    /**
     * Kiosk check-in: records attendance in every open window (or the requested one).
     *
     * @param array<string, mixed> $kiosk
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed>
     */
    public function kioskCheckIn(array $kiosk, array $event, ?string $qrToken, ?string $code, ?int $windowId = null): array
    {
        $registration = $this->findRegistration((int) $event['id'], $qrToken, $code);
        $participant  = (new ParticipantModel())->find($registration['participant_id']);
        $name         = kitakit_full_name($participant ?? []);

        if ($registration['status'] === 'pending') {
            throw ApiException::unprocessable("{$name}'s registration is still pending (payment not yet verified).");
        }
        if ($registration['status'] === 'cancelled') {
            throw ApiException::unprocessable("{$name}'s registration was cancelled.");
        }

        $open = $this->openWindows((int) $event['id']);
        if ($windowId !== null) {
            $open = array_values(array_filter($open, static fn (array $w): bool => (int) $w['id'] === $windowId));
        }
        if ($open === []) {
            throw ApiException::unprocessable('No check-in window is open right now.');
        }

        $now     = kitakit_now();
        $checked = [];
        $already = [];

        foreach ($open as $window) {
            $existing = $this->records->where('registration_id', $registration['id'])
                ->where('checkin_window_id', $window['id'])
                ->first();

            if ($existing !== null) {
                $already[] = $this->windowResult($window, $existing['checked_in_at']);

                continue;
            }

            if ($this->insertRecord([
                'event_id'          => $event['id'],
                'registration_id'   => $registration['id'],
                'checkin_window_id' => $window['id'],
                'kiosk_session_id'  => $kiosk['id'],
                'method'            => 'kiosk',
                'checked_in_at'     => $now,
                'recorded_by'       => null,
            ])) {
                $checked[] = $this->windowResult($window, $now);
            } else {
                $already[] = $this->windowResult($window, $now);
            }
        }

        if ($checked === []) {
            $first = $already[0];

            throw ApiException::conflict(sprintf(
                '%s is already checked in for %s (at %s).',
                $name,
                $first['label'],
                kitakit_format_datetime($first['checked_in_at'], 'g:i A'),
            ));
        }

        return [
            'participant' => [
                'name'         => $name,
                'organization' => $participant['organization'] ?? null,
                'position'     => $participant['position'] ?? null,
            ],
            'registration_code'  => $registration['registration_code'],
            'checked_in'         => $checked,
            'already_checked_in' => $already,
        ];
    }

    /**
     * Organizer records a live check-in. The time must fall inside the window;
     * anything after the fact must go through correct() with a reason.
     *
     * @param array<string, mixed> $event
     * @param array<string, mixed> $registration
     *
     * @return array<string, mixed> attendance row
     */
    public function manualCheckIn(array $event, array $registration, int $windowId, ?string $checkedInAt, int $organizerId): array
    {
        if ($registration['status'] !== 'confirmed') {
            throw ApiException::unprocessable('Only confirmed registrations can be checked in.');
        }

        $window = $this->eventWindow((int) $event['id'], $windowId);
        $at     = $checkedInAt ?? kitakit_now();

        if ($at < $window['opens_at'] || $at > $window['closes_at']) {
            throw ApiException::unprocessable(
                'The check-in time is outside "' . $window['label'] . '". Use an attendance correction (with a reason) instead.'
            );
        }

        $this->assertNotCheckedIn((int) $registration['id'], $window);

        $id = $this->insertRecord([
            'event_id'          => $event['id'],
            'registration_id'   => $registration['id'],
            'checkin_window_id' => $window['id'],
            'kiosk_session_id'  => null,
            'method'            => 'manual',
            'checked_in_at'     => $at,
            'recorded_by'       => $organizerId,
        ], true);

        if ($id === false) {
            throw ApiException::conflict('This participant is already checked in for "' . $window['label'] . '".');
        }

        return $this->records->find($id);
    }

    /**
     * Audited correction: add, remove or change_time.
     *
     * @param array<string, mixed> $event
     * @param array<string, mixed> $data action, reason, registration_id, checkin_window_id, attendance_record_id, checked_in_at
     *
     * @return array<string, mixed> correction row
     */
    public function correct(array $event, array $data, int $organizerId): array
    {
        $corrections = new AttendanceCorrectionModel();
        $reason      = trim((string) $data['reason']);

        $correctionId = Transaction::run(function () use ($event, $data, $organizerId, $corrections, $reason): int {
            switch ($data['action']) {
                case 'add':
                    $registration = (new RegistrationModel())->where('event_id', $event['id'])->find((int) $data['registration_id']);
                    if ($registration === null) {
                        throw ApiException::notFound('Registration');
                    }
                    if ($registration['status'] !== 'confirmed') {
                        throw ApiException::unprocessable('Only confirmed registrations can receive attendance.');
                    }

                    $window = $this->eventWindow((int) $event['id'], (int) $data['checkin_window_id']);
                    $this->assertNotCheckedIn((int) $registration['id'], $window);

                    $recordId = (int) $this->records->insert([
                        'event_id'          => $event['id'],
                        'registration_id'   => $registration['id'],
                        'checkin_window_id' => $window['id'],
                        'kiosk_session_id'  => null,
                        'method'            => 'manual',
                        'checked_in_at'     => $data['checked_in_at'],
                        'recorded_by'       => $organizerId,
                    ], true);

                    return (int) $corrections->insert([
                        'attendance_record_id'  => $recordId,
                        'registration_id'       => $registration['id'],
                        'checkin_window_id'     => $window['id'],
                        'action'                => 'add',
                        'previous_checked_in_at' => null,
                        'new_checked_in_at'     => $data['checked_in_at'],
                        'reason'                => $reason,
                        'corrected_by'          => $organizerId,
                    ], true);

                case 'remove':
                case 'change_time':
                    $record = $this->records->where('event_id', $event['id'])->find((int) $data['attendance_record_id']);
                    if ($record === null) {
                        throw ApiException::notFound('Attendance record');
                    }

                    $correctionId = (int) $corrections->insert([
                        'attendance_record_id'   => $record['id'],
                        'registration_id'        => $record['registration_id'],
                        'checkin_window_id'      => $record['checkin_window_id'],
                        'action'                 => $data['action'],
                        'previous_checked_in_at' => $record['checked_in_at'],
                        'new_checked_in_at'      => $data['action'] === 'change_time' ? $data['checked_in_at'] : null,
                        'reason'                 => $reason,
                        'corrected_by'           => $organizerId,
                    ], true);

                    if ($data['action'] === 'remove') {
                        $this->records->delete($record['id']);
                    } else {
                        $this->records->update($record['id'], ['checked_in_at' => $data['checked_in_at'], 'recorded_by' => $organizerId]);
                    }

                    return $correctionId;
            }

            throw ApiException::validation(['action' => 'Action must be add, remove or change_time.']);
        });

        return $corrections->find($correctionId);
    }

    /**
     * Number of check-ins that count toward the certificate.
     */
    public function countedCheckins(int $registrationId): int
    {
        return $this->records->join('checkin_windows', 'checkin_windows.id = attendance_records.checkin_window_id')
            ->where('attendance_records.registration_id', $registrationId)
            ->where('checkin_windows.counts_for_certificate', 1)
            ->countAllResults();
    }

    // ------------------------------------------------------------------

    /**
     * @return array<string, mixed>
     */
    private function eventWindow(int $eventId, int $windowId): array
    {
        $window = $this->windows->where('event_id', $eventId)->find($windowId);
        if ($window === null) {
            throw ApiException::notFound('Check-in window');
        }

        return $window;
    }

    /**
     * @param array<string, mixed> $window
     */
    private function assertNotCheckedIn(int $registrationId, array $window): void
    {
        $exists = $this->records->where('registration_id', $registrationId)
            ->where('checkin_window_id', $window['id'])
            ->countAllResults() > 0;

        if ($exists) {
            throw ApiException::conflict('This participant is already checked in for "' . $window['label'] . '".');
        }
    }

    /**
     * Inserts a record; returns false (instead of throwing) when the unique
     * registration+window index rejects a concurrent duplicate.
     *
     * @param array<string, mixed> $row
     */
    private function insertRecord(array $row, bool $returnId = false): int|bool
    {
        try {
            $id = $this->records->insert($row, true);
        } catch (Throwable $e) {
            if (Transaction::isDuplicateKey($e)) {
                return false;
            }

            throw $e;
        }

        if ($id === false) {
            if (Transaction::isDuplicateKey()) {
                return false;
            }

            throw new \RuntimeException('Unable to save the attendance record.');
        }

        return $returnId ? (int) $id : true;
    }

    /**
     * @param array<string, mixed> $window
     *
     * @return array{window_id: int, label: string, checked_in_at: string}
     */
    private function windowResult(array $window, string $checkedInAt): array
    {
        return ['window_id' => (int) $window['id'], 'label' => (string) $window['label'], 'checked_in_at' => $checkedInAt];
    }
}
