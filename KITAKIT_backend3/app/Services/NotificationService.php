<?php

namespace App\Services;

use App\Models\AnnouncementModel;
use App\Models\CertificateModel;
use App\Models\EventPassModel;
use App\Models\PaymentModel;
use Throwable;

/**
 * Composes every participant email and can rebuild any email from its log row (retries).
 *
 * All methods take a registration bundle: ['registration', 'participant', 'event'].
 */
class NotificationService
{
    private EmailService $mailer;

    public function __construct(?EmailService $mailer = null)
    {
        helper('kitakit');
        $this->mailer = $mailer ?? new EmailService();
    }

    /**
     * Registration received (paid, pending payment) or confirmed (free) email.
     *
     * @param array<string, array<string, mixed>> $b
     *
     * @return array<string, mixed> email log row
     */
    public function registrationReceived(array $b, ?int $logId = null): array
    {
        $event     = $b['event'];
        $confirmed = $b['registration']['status'] === 'confirmed';
        $pass      = $confirmed ? $this->passFile($b) : null;
        $subject   = $confirmed
            ? "You're registered: {$event['title']}"
            : "Registration received: {$event['title']}";

        $html = $this->mailer->render('registration_confirmation', $this->baseData($b) + [
            'confirmed'   => $confirmed,
            'hasPass'     => $pass !== null,
            'hasQrImage'  => ! empty($event['payment_qr_path']),
        ], $subject);

        $log = $this->mailer->send('registration_confirmation', $b['participant']['email'], $subject, $html, $this->refs($b), $pass ? [$pass] : [], $logId);
        $this->markPassEmailed($b, $log, $pass);

        return $log;
    }

    /**
     * Event pass ("virtual ID") email with the pass attached.
     *
     * @param array<string, array<string, mixed>> $b
     *
     * @return array<string, mixed>
     */
    public function passEmail(array $b, ?int $logId = null): array
    {
        $pass = $this->passFile($b);
        if ($pass === null || !is_file($pass) || !is_readable($pass)) {
            $message = 'The event pass could not be generated. Check that the registration is confirmed and the pass template is valid.';
            if ($logId !== null) {
                return $this->failLog($logId, $message);
            }
            throw \App\Exceptions\ApiException::unprocessable($message);
        }
        $subject = "Your {$b['event']['pass_label']}: {$b['event']['title']}";
        $html    = $this->mailer->render('event_pass', $this->baseData($b) + ['hasPass' => $pass !== null], $subject);

        $log = $this->mailer->send('virtual_id', $b['participant']['email'], $subject, $html, $this->refs($b), $pass ? [$pass] : [], $logId);
        $this->markPassEmailed($b, $log, $pass);

        return $log;
    }

    /**
     * Payment verified (with pass) or rejected (with remarks).
     *
     * @param array<string, array<string, mixed>> $b
     * @param array<string, mixed>                $payment
     *
     * @return array<string, mixed>
     */
    public function paymentUpdate(array $b, array $payment, ?int $logId = null): array
    {
        $verified = $payment['status'] === 'verified';
        $pass     = $verified && $b['registration']['status'] === 'confirmed' ? $this->passFile($b) : null;
        $subject  = $verified
            ? "Payment confirmed: {$b['event']['title']}"
            : "Action needed: payment for {$b['event']['title']}";

        $html = $this->mailer->render('payment_update', $this->baseData($b) + [
            'payment'  => $payment,
            'verified' => $verified,
            'hasPass'  => $pass !== null,
        ], $subject);

        $log = $this->mailer->send('payment_update', $b['participant']['email'], $subject, $html, $this->refs($b), $pass ? [$pass] : [], $logId);
        $this->markPassEmailed($b, $log, $pass);

        return $log;
    }

    /**
     * @param array<string, mixed>                $announcement
     * @param array<string, array<string, mixed>> $b
     *
     * @return array<string, mixed>
     */
    public function announcement(array $announcement, array $b, ?int $logId = null): array
    {
        $subject = '[' . $b['event']['title'] . '] ' . $announcement['subject'];
        $html    = $this->mailer->render('announcement', $this->baseData($b) + ['announcement' => $announcement], $subject);

        return $this->mailer->send(
            'announcement',
            $b['participant']['email'],
            $subject,
            $html,
            $this->refs($b) + ['announcement_id' => (int) $announcement['id']],
            [],
            $logId,
        );
    }

    /**
     * @param array<string, array<string, mixed>> $b
     * @param array<string, mixed>                $form
     *
     * @return array<string, mixed>
     */
    public function evaluationInvite(array $b, array $form, ?int $logId = null): array
    {
        $subject = "We'd love your feedback: {$b['event']['title']}";
        $html    = $this->mailer->render('evaluation_invite', $this->baseData($b) + [
            'form'           => $form,
            'evaluationLink' => kitakit_frontend_link('evaluationLinkPath', $b['registration']['access_token']),
        ], $subject);

        return $this->mailer->send('evaluation_invite', $b['participant']['email'], $subject, $html, $this->refs($b), [], $logId);
    }

    /**
     * @param array<string, array<string, mixed>> $b
     * @param array<string, mixed>                $certificate
     *
     * @return array<string, mixed>
     */
    public function certificateEmail(array $b, array $certificate, ?int $logId = null): array
    {
        $file    = (new FileStorage())->absolute($certificate['file_path']);
        if (!$file || !is_file($file)) {
            throw new \RuntimeException('The certificate attachment is missing. Generate the certificate again before emailing.');
        }
        $subject = "Your certificate: {$b['event']['title']}";
        $html    = $this->mailer->render('certificate', $this->baseData($b) + ['certificate' => $certificate], $subject);

        $log = $this->mailer->send('certificate', $b['participant']['email'], $subject, $html, $this->refs($b), $file ? [$file] : [], $logId);

        if ($log['status'] === 'sent') {
            (new CertificateModel())->update($certificate['id'], ['last_emailed_at' => kitakit_now()]);
        }

        return $log;
    }

    /**
     * Rebuilds and re-sends the email described by a log row.
     *
     * @param array<string, mixed> $log
     *
     * @return array<string, mixed>
     */
    public function retry(array $log): array
    {
        $logId  = (int) $log['id'];
        $bundle = $log['registration_id'] ? (new RegistrationService())->bundle((int) $log['registration_id']) : null;

        if ($bundle === null) {
            return $this->failLog($logId, 'Cannot retry: the registration linked to this email no longer exists.');
        }

        switch ($log['type']) {
            case 'registration_confirmation':
                return $this->registrationReceived($bundle, $logId);

            case 'virtual_id':
                return $this->passEmail($bundle, $logId);

            case 'payment_update':
                $payment = (new PaymentModel())->where('registration_id', $bundle['registration']['id'])
                    ->whereIn('status', ['verified', 'rejected'])
                    ->orderBy('reviewed_at', 'DESC')
                    ->first();

                return $payment === null
                    ? $this->failLog($logId, 'Cannot retry: no reviewed payment found.')
                    : $this->paymentUpdate($bundle, $payment, $logId);

            case 'announcement':
                $announcement = $log['announcement_id'] ? (new AnnouncementModel())->find($log['announcement_id']) : null;

                return $announcement === null
                    ? $this->failLog($logId, 'Cannot retry: the announcement was deleted.')
                    : $this->announcement($announcement, $bundle, $logId);

            case 'evaluation_invite':
                $form = (new EvaluationService())->formForEvent((int) $bundle['event']['id']);

                return $form === null
                    ? $this->failLog($logId, 'Cannot retry: the evaluation form was deleted.')
                    : $this->evaluationInvite($bundle, $form, $logId);

            case 'certificate':
                $certificate = (new CertificateModel())->where('registration_id', $bundle['registration']['id'])->first();

                return $certificate === null
                    ? $this->failLog($logId, 'Cannot retry: the certificate was revoked.')
                    : $this->certificateEmail($bundle, $certificate, $logId);
        }

        return $this->failLog($logId, 'Unknown email type.');
    }

    // ------------------------------------------------------------------

    /**
     * @param array<string, array<string, mixed>> $b
     *
     * @return array<string, mixed>
     */
    private function baseData(array $b): array
    {
        return [
            'event'        => $b['event'],
            'participant'  => $b['participant'],
            'registration' => $b['registration'],
            'fullName'     => kitakit_full_name($b['participant'], false),
            'schedule'     => EventPassService::scheduleText($b['event']),
            'portalLink'   => kitakit_frontend_link('participantLinkPath', $b['registration']['access_token']),
        ];
    }

    /**
     * @param array<string, array<string, mixed>> $b
     *
     * @return array{event_id: int, registration_id: int}
     */
    private function refs(array $b): array
    {
        return ['event_id' => (int) $b['event']['id'], 'registration_id' => (int) $b['registration']['id']];
    }

    /**
     * @param array<string, array<string, mixed>> $b
     */
    private function passFile(array $b): ?string
    {
        if ($b['registration']['status'] !== 'confirmed') {
            return null;
        }

        try {
            $pass = (new EventPassService())->ensure($b);

            return (new FileStorage())->absolute($pass['file_path']);
        } catch (Throwable $e) {
            log_message('error', 'Could not attach event pass: {message}', ['message' => $e->getMessage()]);

            return null;
        }
    }

    /**
     * @param array<string, array<string, mixed>> $b
     * @param array<string, mixed>                $log
     */
    private function markPassEmailed(array $b, array $log, ?string $pass): void
    {
        if ($pass !== null && $log['status'] === 'sent') {
            (new EventPassModel())->where('registration_id', $b['registration']['id'])
                ->set('last_emailed_at', kitakit_now())
                ->update();
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function failLog(int $logId, string $message): array
    {
        $logs = new \App\Models\EmailLogModel();
        $log  = $logs->find($logId);
        $logs->update($logId, ['status' => 'failed', 'attempts' => (int) $log['attempts'] + 1, 'error_message' => $message]);

        return $logs->find($logId);
    }
}
