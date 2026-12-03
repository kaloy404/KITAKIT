<?php

namespace App\Services;

use App\Models\EmailLogModel;
use Throwable;

/**
 * Sends HTML email through CodeIgniter's Email library and records every
 * attempt in email_logs (queued -> sent | failed, with attempt count).
 */
class EmailService
{
    private EmailLogModel $logs;

    public function __construct()
    {
        helper('kitakit');
        $this->logs = new EmailLogModel();
    }

    /**
     * Renders app/Views/emails/{view}.php inside the shared email layout.
     *
     * @param array<string, mixed> $data
     */
    public function render(string $view, array $data, string $title): string
    {
        $data['frontendUrl'] = config('Kitakit')->frontendUrl;

        return view('emails/layout', [
            'title'   => $title,
            'content' => view('emails/' . $view, $data),
        ]);
    }

    /**
     * Sends an email and returns the email_logs row.
     *
     * @param array{event_id?: int|null, registration_id?: int|null, announcement_id?: int|null} $refs
     * @param list<string> $attachments Absolute file paths
     * @param int|null     $logId       Existing log row to update (retries)
     *
     * @return array<string, mixed>
     */
    public function send(string $type, string $to, string $subject, string $html, array $refs = [], array $attachments = [], ?int $logId = null): array
    {
        $subject = mb_substr($subject, 0, 255);

        if ($logId === null) {
            $logId = (int) $this->logs->insert([
                'event_id'        => $refs['event_id'] ?? null,
                'registration_id' => $refs['registration_id'] ?? null,
                'announcement_id' => $refs['announcement_id'] ?? null,
                'recipient_email' => $to,
                'type'            => $type,
                'subject'         => $subject,
                'status'          => 'queued',
                'attempts'        => 0,
            ], true);
        } else {
            $this->logs->update($logId, ['subject' => $subject, 'recipient_email' => $to]);
        }

        $log = $this->logs->find($logId);

        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');
        if (! $config->emailEnabled) {
            $this->logs->update($logId, [
                'status'        => 'queued',
                'error_message' => 'Email delivery is disabled (kitakit.emailEnabled = false). Run "php spark emails:retry" after enabling it.',
            ]);

            return $this->logs->find($logId);
        }

        /** @var \Config\Email $emailConfig */
        $emailConfig = config('Email');
        $attempts    = (int) $log['attempts'] + 1;
        $error       = null;

        try {
    if (
        in_array(
            $type,
            ['evaluation_invite', 'certificate', 'virtual_id'],
            true
        )
    ) {
        $event = (new \App\Models\EventModel())->find(
            (int) ($refs['event_id'] ?? 0)
        );

        if (!$event) {
            throw new \RuntimeException(
                'Event not found.'
            );
        }

        (new OrganizerGmailService())->send(
            (int) $event['organizer_id'],
            $to,
            $subject,
            $html,
            $attachments
        );

        $sent = true;
    } else {
        if (
            trim(
                (string) $emailConfig->fromEmail
            ) === ''
        ) {
            throw new \RuntimeException(
                'Set email.fromEmail in .env before sending email.'
            );
        }

        $email = service('email', null, false);

        $email->setFrom(
            $emailConfig->fromEmail,
            $emailConfig->fromName ?: 'KITAKIT'
        );

        $email->setTo($to);
        $email->setSubject($subject);
        $email->setMailType('html');
        $email->setMessage($html);

        $email->setAltMessage(
            $this->plainText($html)
        );

        foreach ($attachments as $path) {
            if (is_file($path)) {
                $email->attach($path);
            }
        }

        $sent = $email->send(false);

        if (!$sent) {
            $error = trim(
                strip_tags(
                    $email->printDebugger(['headers'])
                )
            );
        }
    }
} catch (Throwable $e) {
    $sent = false;
    $error = $e->getMessage();
}

        $this->logs->update($logId, $sent
            ? ['status' => 'sent', 'attempts' => $attempts, 'sent_at' => kitakit_now(), 'error_message' => null]
            : ['status' => 'failed', 'attempts' => $attempts, 'error_message' => mb_substr((string) $error, 0, 5000)]);

        if (! $sent) {
            log_message('error', 'Email to {to} failed: {error}', ['to' => $to, 'error' => $error]);
        }

        return $this->logs->find($logId);
    }

    private function plainText(string $html): string
    {
        $text = preg_replace(['/<br\s*\/?>/i', '/<\/(p|div|h[1-6]|li|tr)>/i'], "\n", $html);
        $text = html_entity_decode(strip_tags((string) $text), ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return trim(preg_replace("/\n{3,}/", "\n\n", preg_replace('/[ \t]+/', ' ', $text)));
    }
}
