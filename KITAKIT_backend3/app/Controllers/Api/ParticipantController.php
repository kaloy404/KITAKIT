<?php

namespace App\Controllers\Api;

use App\Exceptions\ApiException;
use App\Models\AttendanceRecordModel;
use App\Models\CertificateModel;
use App\Models\EventPassModel;
use App\Models\ParticipantModel;
use App\Models\PaymentModel;
use App\Services\CertificateService;
use App\Services\EvaluationService;
use App\Services\EventPassService;
use App\Services\EventService;
use App\Services\FileStorage;
use App\Services\PaymentService;
use App\Services\QrCodeService;
use App\Services\RegistrationService;

/**
 * Participant self-service, authorised by the 64-character access token
 * sent in the registration email (/api/participant/{token}/...).
 */
class ParticipantController extends BaseApiController
{
    /**
     * GET /api/participant/{token}
     */
    public function show(string $token)
    {
        return $this->success($this->overview($this->bundle($token)));
    }

    /**
     * PUT /api/participant/{token}/profile
     * {first_name?, middle_name?, last_name?, contact_number?, organization?, position?}  (email cannot change)
     */
    public function updateProfile(string $token)
    {
        $b    = $this->bundle($token);
        $data = $this->validateOrFail(
            $this->only($this->payload(), ['first_name', 'middle_name', 'last_name', 'contact_number', 'organization', 'position']),
            RegistrationService::participantRules(true, false),
            ['contact_number' => ['regex_match' => 'Enter a valid contact number.']]
        );

        foreach (['middle_name', 'contact_number', 'organization', 'position'] as $field) {
            if (array_key_exists($field, $data) && trim((string) $data[$field]) === '') {
                $data[$field] = null;
            }
        }

        if ($data !== []) {
            (new ParticipantModel())->update($b['participant']['id'], $data);
        }

        return $this->success($this->overview($this->bundle($token)), 'Profile updated.');
    }

    /**
     * POST /api/participant/{token}/cancel  {reason?}
     */
    public function cancel(string $token)
    {
        $b     = $this->bundle($token);
        $event = $b['event'];

        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');
        $cutoff = strtotime((string) $event['event_date']) - $config->selfCancelCutoffHours * 3600;

        if (time() >= $cutoff) {
            throw ApiException::unprocessable('Registrations can no longer be cancelled online. Please contact the organizer.');
        }

        $verified = (new PaymentModel())->where('registration_id', $b['registration']['id'])->where('status', 'verified')->countAllResults();
        if ($verified > 0) {
            throw ApiException::unprocessable('Your payment was already verified. Please contact the organizer to cancel.');
        }

        $reason = mb_substr(trim((string) ($this->payload()['reason'] ?? '')), 0, 1000);
        (new RegistrationService())->cancel($b, null, $reason !== '' ? $reason : 'Cancelled by participant.');

        return $this->success($this->overview($this->bundle($token)), 'Your registration has been cancelled.');
    }

    /**
     * POST /api/participant/{token}/payments  (multipart: method, reference_number?, proof file)
     */
    public function submitPayment(string $token)
    {
        $b    = $this->bundle($token);
        $data = $this->validateOrFail($this->payload(), [
            'method'           => 'required|string|max_length[50]',
            'reference_number' => 'permit_empty|string|max_length[100]',
        ]);

        $payment = (new PaymentService())->submit($b, $data, $this->request->getFile('proof'));

        return $this->created($this->presentPayment($payment), 'Payment submitted. The organizer will review it shortly.');
    }

    /**
     * GET /api/participant/{token}/qr  - QR image to show at the kiosk.
     */
    public function qr(string $token)
    {
        $b = $this->bundle($token);
        $this->assertConfirmed($b);

        return $this->sendBinary((new QrCodeService())->png($b['registration']['qr_token'], 12), 'image/png', 'qr-' . $b['registration']['registration_code'] . '.png');
    }

    /**
     * GET /api/participant/{token}/pass?download=1
     */
    public function pass(string $token)
    {
        $b = $this->bundle($token);
        $this->assertConfirmed($b);

        $pass = (new EventPassService())->ensure($b);
        (new EventPassModel())->update($pass['id'], ['downloaded_at' => kitakit_now()]);

        return $this->sendFile(
            (string) (new FileStorage())->absolute($pass['file_path']),
            $b['registration']['registration_code'] . '-pass.png',
            ! kitakit_bool($this->request->getGet('download')),
        );
    }

    /**
     * GET /api/participant/{token}/evaluation
     */
    public function evaluation(string $token)
    {
        $b       = $this->bundle($token);
        $service = new EvaluationService();
        $form    = $service->formForEvent((int) $b['event']['id']);

        if ($form === null) {
            throw ApiException::notFound('Evaluation form');
        }

        $submitted = $service->hasResponded((int) $form['id'], (int) $b['registration']['id']);
        $reason    = $b['registration']['status'] !== 'confirmed'
            ? 'Only confirmed participants can answer the evaluation.'
            : $service->closedReason($form);

        return $this->success([
            'form' => [
                'id'           => (int) $form['id'],
                'title'        => $form['title'],
                'instructions' => $form['instructions'],
                'opens_at'     => $form['opens_at'],
                'closes_at'    => $form['closes_at'],
            ],
            'questions' => array_map(static fn (array $q): array => [
                'id'            => (int) $q['id'],
                'question_text' => $q['question_text'],
                'type'          => $q['type'],
                'rating_scale'  => (int) $q['rating_scale'],
                'is_required'   => (bool) $q['is_required'],
            ], $service->questions((int) $form['id'])),
            'submitted'     => $submitted,
            'open'          => ! $submitted && $reason === null,
            'closed_reason' => $submitted ? 'You have already submitted this evaluation.' : $reason,
            'event'         => ['title' => $b['event']['title']],
        ]);
    }

    /**
     * POST /api/participant/{token}/evaluation
     * {"answers": [{"question_id": 1, "value": 5}, {"question_id": 2, "value": "Great event"}]}
     */
    public function submitEvaluation(string $token)
    {
        $b       = $this->bundle($token);
        $service = new EvaluationService();
        $form    = $service->formForEvent((int) $b['event']['id']);

        if ($form === null) {
            throw ApiException::notFound('Evaluation form');
        }

        $answers = $this->payload()['answers'] ?? null;
        if (! is_array($answers)) {
            throw ApiException::validation(['answers' => 'Send your answers as an "answers" list.']);
        }

        $response = $service->submit($form, $b['registration'], $answers);

        return $this->created(['response_id' => (int) $response['id'], 'submitted_at' => $response['submitted_at']], 'Thank you for your feedback!');
    }

    /**
     * GET /api/participant/{token}/certificate?download=1
     * Issues the certificate on first request when the participant is eligible and the event has ended.
     */
    public function certificate(string $token)
    {
        $b           = $this->bundle($token);
        $certificate = (new CertificateModel())->where('registration_id', $b['registration']['id'])->first();
        $storage     = new FileStorage();

        if ($certificate === null || $storage->absolute($certificate['file_path']) === null) {
            $ended = $b['event']['status'] === 'completed' || strtotime(kitakit_event_end($b['event'])) <= time();
            if (! $ended) {
                throw ApiException::unprocessable('Certificates become available after the event ends.');
            }

            $certificate = (new CertificateService())->issue($b);
        }

        (new CertificateModel())->update($certificate['id'], ['downloaded_at' => kitakit_now()]);

        return $this->sendFile(
            (string) $storage->absolute($certificate['file_path']),
            $certificate['certificate_number'] . '.png',
            ! kitakit_bool($this->request->getGet('download')),
        );
    }

    // ------------------------------------------------------------------

    /**
     * @return array<string, array<string, mixed>>
     */
    private function bundle(string $token): array
    {
        $bundle = (new RegistrationService())->bundleByAccessToken($token);
        if ($bundle === null || ! empty($bundle['event']['deleted_at'])) {
            throw ApiException::notFound('Registration');
        }

        return $bundle;
    }

    /**
     * @param array<string, array<string, mixed>> $b
     */
    private function assertConfirmed(array $b): void
    {
        if ($b['registration']['status'] !== 'confirmed') {
            throw ApiException::unprocessable(
                $b['registration']['status'] === 'pending'
                    ? 'Your event pass will be available once your registration is confirmed.'
                    : 'This registration was cancelled.'
            );
        }
    }

    /**
     * Everything the participant portal needs in one response.
     *
     * @param array<string, array<string, mixed>> $b
     *
     * @return array<string, mixed>
     */
    private function overview(array $b): array
    {
        $reg       = $b['registration'];
        $event     = $b['event'];
        $token     = $reg['access_token'];
        $confirmed = $reg['status'] === 'confirmed';

        $payments = (new PaymentModel())->where('registration_id', $reg['id'])->orderBy('id', 'DESC')->findAll();
        $awaiting = array_filter($payments, static fn (array $p): bool => $p['status'] === 'submitted') !== [];

        $attendance = (new AttendanceRecordModel())
            ->select('attendance_records.checked_in_at, attendance_records.method, checkin_windows.label')
            ->join('checkin_windows', 'checkin_windows.id = attendance_records.checkin_window_id')
            ->where('attendance_records.registration_id', $reg['id'])
            ->orderBy('attendance_records.checked_in_at', 'ASC')
            ->findAll();

        $evaluationService = new EvaluationService();
        $form              = $evaluationService->formForEvent((int) $event['id']);
        $evaluated         = $form !== null && $evaluationService->hasResponded((int) $form['id'], (int) $reg['id']);

        $certificate = (new CertificateModel())->where('registration_id', $reg['id'])->first();
        $ended       = $event['status'] === 'completed' || strtotime(kitakit_event_end($event)) <= time();
        $eligibility = $confirmed ? (new CertificateService())->check($b) : null;
        $pass        = (new EventPassModel())->where('registration_id', $reg['id'])->first();
        $cutoff      = strtotime((string) $event['event_date']) - config('Kitakit')->selfCancelCutoffHours * 3600;

        return [
            'registration' => [
                'id'                  => (int) $reg['id'],
                'registration_code'   => $reg['registration_code'],
                'status'              => $reg['status'],
                'source'              => $reg['source'],
                'qr_token'            => $confirmed ? $reg['qr_token'] : null,
                'confirmed_at'        => $reg['confirmed_at'],
                'cancelled_at'        => $reg['cancelled_at'],
                'cancellation_reason' => $reg['cancellation_reason'],
                'registered_at'       => $reg['created_at'],
            ],
            'participant' => [
                'first_name'     => $b['participant']['first_name'],
                'middle_name'    => $b['participant']['middle_name'],
                'last_name'      => $b['participant']['last_name'],
                'full_name'      => kitakit_full_name($b['participant'], false),
                'email'          => $b['participant']['email'],
                'contact_number' => $b['participant']['contact_number'],
                'organization'   => $b['participant']['organization'],
                'position'       => $b['participant']['position'],
            ],
            'event'            => (new EventService())->presentPublic($event, false),
            'payment_required' => $reg['status'] === 'pending' && $event['registration_type'] === 'paid' && ! $awaiting,
            'payments'         => array_map(fn (array $p): array => $this->presentPayment($p), $payments),
            'pass'             => [
                'available'    => $confirmed,
                'url'          => $confirmed ? site_url("api/participant/{$token}/pass") : null,
                'qr_url'       => $confirmed ? site_url("api/participant/{$token}/qr") : null,
                'generated_at' => $pass['generated_at'] ?? null,
            ],
            'attendance' => $attendance,
            'evaluation' => [
                'exists'        => $form !== null,
                'submitted'     => $evaluated,
                'open'          => $form !== null && $confirmed && ! $evaluated && $evaluationService->closedReason($form) === null,
                'closed_reason' => $form !== null ? $evaluationService->closedReason($form) : null,
            ],
            'certificate' => [
                'issued'             => $certificate !== null,
                'certificate_number' => $certificate['certificate_number'] ?? null,
                'available'          => $certificate !== null || ($ended && ($eligibility['eligible'] ?? false)),
                'url'                => $certificate !== null || ($ended && ($eligibility['eligible'] ?? false)) ? site_url("api/participant/{$token}/certificate") : null,
                'eligibility'        => $eligibility,
            ],
            'can_cancel' => $reg['status'] !== 'cancelled' && time() < $cutoff
                && array_filter($payments, static fn (array $p): bool => $p['status'] === 'verified') === [],
        ];
    }

    /**
     * @param array<string, mixed> $payment
     *
     * @return array<string, mixed>
     */
    private function presentPayment(array $payment): array
    {
        return [
            'id'               => (int) $payment['id'],
            'amount'           => (float) $payment['amount'],
            'method'           => $payment['method'],
            'reference_number' => $payment['reference_number'],
            'status'           => $payment['status'],
            'remarks'          => $payment['remarks'],
            'submitted_at'     => $payment['created_at'],
            'reviewed_at'      => $payment['reviewed_at'],
        ];
    }
}
