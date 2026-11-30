<?php

namespace App\Controllers\Api\Organizer;

use App\Models\AttendanceRecordModel;
use App\Models\CertificateModel;
use App\Models\EventPassModel;
use App\Models\PaymentModel;
use App\Models\RegistrationModel;
use App\Services\EventPassService;
use App\Services\EvaluationService;
use App\Services\FileStorage;
use App\Services\NotificationService;
use App\Services\RegistrationService;

/**
 * Registrations of an organizer's event.
 */
class RegistrationController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/registrations?status=&source=&q=&page=&per_page=
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $model = $this->listQuery($eventId);
        [$rows, $meta] = $this->paginateModel($model, 25);

        return $this->success(array_map(fn (array $row): array => $this->presentRow($row), $rows), 'OK', 200, $meta);
    }

    /**
     * GET /api/organizer/events/{eventId}/registrations/export - CSV download (honours the same filters).
     */
    public function export(int $eventId)
    {
        $event = $this->ownedEvent($eventId);
        $rows  = $this->listQuery($eventId)->findAll();

        $handle = fopen('php://temp', 'r+');
        fwrite($handle, "\xEF\xBB\xBF"); // UTF-8 BOM so Excel shows accents correctly
        fputcsv($handle, ['Registration Code', 'Status', 'Source', 'Last Name', 'First Name', 'Middle Name', 'Email',
            'Contact Number', 'Organization', 'Position', 'Payment Status', 'Check-ins', 'Registered At', 'Confirmed At'], ',', '"', '');

        foreach ($rows as $row) {
            fputcsv($handle, [
                $row['registration_code'], $row['status'], $row['source'], $row['last_name'], $row['first_name'],
                $row['middle_name'], $row['email'], $row['contact_number'], $row['organization'], $row['position'],
                $row['payment_status'] ?? '', (int) $row['checkins'], $row['created_at'], $row['confirmed_at'],
            ], ',', '"', '');
        }

        rewind($handle);
        $csv = (string) stream_get_contents($handle);
        fclose($handle);

        return $this->sendBinary($csv, 'text/csv; charset=UTF-8', $event['slug'] . '-registrations.csv', false);
    }

    /**
     * POST /api/organizer/events/{eventId}/registrations
     * Participant fields + confirm?: bool (confirm a paid registration immediately) + notify?: bool
     */
    public function create(int $eventId)
    {
        $event = $this->ownedEvent($eventId);
        $input = RegistrationService::normalizePerson($this->payload());
        $data  = $this->validateOrFail($input, RegistrationService::participantRules(), [
            'contact_number' => ['regex_match' => 'Enter a valid contact number.'],
        ]);

        $bundle = (new RegistrationService())->register($event, $data, 'link', [
            'by_organizer' => true,
            'confirm'      => kitakit_bool($input['confirm'] ?? false),
            'notify'       => kitakit_bool($input['notify'] ?? true),
        ]);

        return $this->created($this->detail($bundle), 'Participant registered.');
    }

    /**
     * GET /api/organizer/events/{eventId}/registrations/{id}
     */
    public function show(int $eventId, int $id)
    {
        $event = $this->ownedEvent($eventId);

        return $this->success($this->detail($this->registrationBundle($event, $id)));
    }

    /**
     * POST /api/organizer/events/{eventId}/registrations/{id}/confirm {notify?: true}
     */
    public function confirm(int $eventId, int $id)
    {
        $event  = $this->ownedEvent($eventId);
        $bundle = $this->registrationBundle($event, $id);
        $bundle = (new RegistrationService())->confirm($bundle, kitakit_bool($this->payload()['notify'] ?? true));

        return $this->success($this->detail($bundle), 'Registration confirmed.');
    }

    /**
     * POST /api/organizer/events/{eventId}/registrations/{id}/cancel {reason?}
     */
    public function cancel(int $eventId, int $id)
    {
        $event  = $this->ownedEvent($eventId);
        $bundle = $this->registrationBundle($event, $id);
        $data   = $this->validateOrFail($this->payload(), ['reason' => 'permit_empty|string|max_length[2000]']);

        $bundle = (new RegistrationService())->cancel($bundle, $this->organizerId(), $data['reason'] ?? null);

        return $this->success($this->detail($bundle), 'Registration cancelled.');
    }

    /**
     * POST /api/organizer/events/{eventId}/registrations/{id}/resend
     * Re-sends the pass (confirmed) or the registration/payment instructions email (pending).
     */
    public function resend(int $eventId, int $id)
    {
        $event  = $this->ownedEvent($eventId);
        $bundle = $this->registrationBundle($event, $id);

        if ($bundle['registration']['status'] === 'cancelled') {
            throw \App\Exceptions\ApiException::unprocessable('Cancelled registrations do not receive emails.');
        }

        $notifier = new NotificationService();
        $log      = $bundle['registration']['status'] === 'confirmed'
            ? $notifier->passEmail($bundle)
            : $notifier->registrationReceived($bundle);

        return $this->success($log, $log['status'] === 'sent' ? 'Email sent.' : 'Email could not be sent: ' . $log['error_message']);
    }

    /**
     * GET /api/organizer/events/{eventId}/registrations/{id}/pass
     */
    public function pass(int $eventId, int $id)
    {
        $event  = $this->ownedEvent($eventId);
        $bundle = $this->registrationBundle($event, $id);

        if ($bundle['registration']['status'] !== 'confirmed') {
            throw \App\Exceptions\ApiException::unprocessable('Passes are only available for confirmed registrations.');
        }

        $pass = kitakit_bool($this->request->getGet('regenerate'))
            ? (new EventPassService())->generate($bundle)
            : (new EventPassService())->ensure($bundle);

        return $this->sendFile((string) (new FileStorage())->absolute($pass['file_path']), $bundle['registration']['registration_code'] . '-pass.png');
    }

    // ------------------------------------------------------------------

    private function listQuery(int $eventId): RegistrationModel
    {
        $model = (new RegistrationModel())->select(
            "registrations.*, participants.first_name, participants.middle_name, participants.last_name,
             participants.email, participants.contact_number, participants.organization, participants.position,
             (SELECT p.status FROM payments p WHERE p.registration_id = registrations.id ORDER BY p.id DESC LIMIT 1) AS payment_status,
             (SELECT COUNT(*) FROM attendance_records a WHERE a.registration_id = registrations.id) AS checkins",
            false
        )->join('participants', 'participants.id = registrations.participant_id')
            ->where('registrations.event_id', $eventId);

        $status = $this->request->getGet('status');
        if (in_array($status, ['pending', 'confirmed', 'cancelled'], true)) {
            $model->where('registrations.status', $status);
        }
        $source = $this->request->getGet('source');
        if (in_array($source, ['link', 'qr'], true)) {
            $model->where('registrations.source', $source);
        }
        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()
                ->like('participants.first_name', $q)->orLike('participants.last_name', $q)
                ->orLike('participants.email', $q)->orLike('registrations.registration_code', $q)
                ->orLike('participants.organization', $q)
                ->groupEnd();
        }

        return $model->orderBy('registrations.created_at', 'DESC');
    }

    /**
     * @param array<string, mixed> $row
     *
     * @return array<string, mixed>
     */
    private function presentRow(array $row): array
    {
        unset($row['qr_token'], $row['access_token']);
        $row['full_name'] = kitakit_full_name($row, false);
        $row['checkins']  = (int) $row['checkins'];

        return $row;
    }

    /**
     * @param array<string, array<string, mixed>> $b
     *
     * @return array<string, mixed>
     */
    private function detail(array $b): array
    {
        $reg   = $b['registration'];
        $form  = (new EvaluationService())->formForEvent((int) $b['event']['id']);
        $token = $reg['access_token'];

        $attendance = (new AttendanceRecordModel())
            ->select('attendance_records.*, checkin_windows.label')
            ->join('checkin_windows', 'checkin_windows.id = attendance_records.checkin_window_id')
            ->where('attendance_records.registration_id', $reg['id'])
            ->orderBy('attendance_records.checked_in_at', 'ASC')
            ->findAll();

        unset($reg['qr_token'], $reg['access_token']);

        return [
            'registration' => $reg,
            'participant'  => $b['participant'] + ['full_name' => kitakit_full_name($b['participant'], false)],
            'portal_url'   => kitakit_frontend_link('participantLinkPath', $token),
            'payments'     => (new PaymentModel())->where('registration_id', $reg['id'])->orderBy('id', 'DESC')->findAll(),
            'attendance'   => $attendance,
            'pass'         => (new EventPassModel())->where('registration_id', $reg['id'])->first(),
            'evaluated'    => $form !== null && (new EvaluationService())->hasResponded((int) $form['id'], (int) $reg['id']),
            'certificate'  => (new CertificateModel())->where('registration_id', $reg['id'])->first(),
            'emails'       => db_connect()->table('email_logs')
                ->select('id, type, subject, status, attempts, error_message, sent_at, created_at')
                ->where('registration_id', $reg['id'])
                ->orderBy('id', 'DESC')
                ->limit(20)
                ->get()->getResultArray(),
        ];
    }
}
