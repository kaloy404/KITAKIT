<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Libraries\CurrentUser;
use App\Libraries\SignedUrl;
use App\Models\AdminModel;
use App\Models\EventModel;
use App\Models\OrganizerModel;
use Throwable;

/**
 * Data and actions of the React admin workspace (src/pages/Admin), in the shapes its pages use.
 */
class AdminWorkspaceService
{
    private const ORGANIZER_DECISIONS = ['Organizer deactivated', 'Organizer reactivated'];

    public function __construct()
    {
        helper(['kitakit', 'url']);
    }

    // ------------------------------------------------------------------
    // Read
    // ------------------------------------------------------------------

    /**
     * Everything the admin workspace shows, in one call.
     *
     * @return array<string, mixed>
     */
    public function workspace(): array
    {
        return [
            'account'    => $this->account(),
            'organizers' => $this->organizers(),
            'events'     => $this->events(),
            'reports'    => $this->reports(),
            'auditLogs'  => $this->auditLogs(),
            'settings'   => (new PlatformSettings())->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function account(?array $admin = null): array
    {
        $admin ??= (new AdminModel())->find((int) CurrentUser::id());

        return [
            'id'       => (int) $admin['id'],
            'name'     => (string) (($admin['name'] ?? '') ?: 'Administrator'),
            'email'    => (string) $admin['email'],
            'username' => (string) $admin['username'],
            'role'     => 'admin',
            'avatar'   => ! empty($admin['avatar_path']) ? SignedUrl::make('api/admin/account/avatar', 86400) : null,
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function organizers(?int $onlyId = null): array
    {
        $db      = db_connect();
        $builder = $db->table('organizers o')
            ->select('o.id, o.name, o.email, o.organization_name, o.contact_number, o.country, o.country_confirmed_at, o.is_active, o.created_at')
            ->select('(SELECT COUNT(*) FROM events e WHERE e.organizer_id = o.id AND e.deleted_at IS NULL) AS events_count', false)
            ->where('o.deleted_at', null)
            ->orderBy('o.created_at', 'DESC')
            ->orderBy('o.id', 'DESC');
        if ($onlyId !== null) {
            $builder->where('o.id', $onlyId);
        }
        $rows = $builder->get()->getResultArray();

        $decisions = $this->latestDecisions($onlyId);
        $notices   = $this->latestNotices();

        return array_map(function (array $row) use ($decisions, $notices): array {
            $decision = $decisions[(int) $row['id']] ?? null;
            $notice   = $notices[strtolower((string) $row['email'])] ?? null;

            return [
                'id'            => (int) $row['id'],
                'name'          => (string) $row['name'],
                'email'         => (string) $row['email'],
                'organization'  => (string) ($row['organization_name'] ?? ''),
                'contactNumber' => (string) ($row['contact_number'] ?? ''),
                'country'       => !empty($row['country_confirmed_at']) && !empty($row['country']) ? $row['country'] : null,
                'events'        => (int) $row['events_count'],
                'status'        => (bool) $row['is_active'] ? 'Active' : 'Deactivated',
                'joined'        => $row['created_at'] ? date('Y-m-d', strtotime($row['created_at'])) : null,
                'joinedAt'      => $this->iso($row['created_at']),
                'lastDecision'  => $decision === null ? null : [
                    'reason'   => (string) ($decision['reason'] ?? ''),
                    'notes'    => (string) ($decision['notes'] ?? ''),
                    'actor'    => (string) $decision['actor_name'],
                    'date'     => $this->iso($decision['created_at']),
                    'reportId' => $decision['report_id'] ? $this->reportCode((int) $decision['report_id']) : '',
                ],
                'statusNotice' => $decision === null ? null : $this->notice($row, $decision, $notice),
            ];
        }, $rows);
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function events(?int $onlyId = null): array
    {
        $builder = db_connect()->table('events e')
            ->select('e.id, e.title, e.slug, e.status, e.category, e.event_date, e.end_date, e.location, e.venue_name, e.capacity,
                      e.suspended_at, e.suspension_reason, e.organizer_id, o.name AS organizer_name, o.organization_name')
            ->select("(SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status <> 'cancelled') AS registered", false)
            ->join('organizers o', 'o.id = e.organizer_id', 'left')
            ->where('e.deleted_at', null)
            ->orderBy('e.event_date', 'DESC')
            ->orderBy('e.id', 'DESC');
        if ($onlyId !== null) {
            $builder->where('e.id', $onlyId);
        }

        return array_map(fn (array $row): array => [
            'id'               => (int) $row['id'],
            'name'             => (string) $row['title'],
            'slug'             => (string) $row['slug'],
            'organizer'        => (string) (($row['organization_name'] ?? '') ?: ($row['organizer_name'] ?? '—')),
            'organizerName'    => (string) ($row['organizer_name'] ?? ''),
            'organizerId'      => $row['organizer_id'] !== null ? (int) $row['organizer_id'] : null,
            'category'         => (string) (($row['category'] ?? '') ?: 'Uncategorized'),
            'venue'            => (string) (($row['venue_name'] ?? '') ?: ($row['location'] ?? '')),
            'date'             => $row['event_date'] ? date('Y-m-d', strtotime($row['event_date'])) : null,
            'startsAt'         => $this->iso($row['event_date']),
            'registered'       => (int) $row['registered'],
            'capacity'         => (int) ($row['capacity'] ?? 0),
            'status'           => $this->eventStatus($row),
            'suspensionReason' => (string) ($row['suspension_reason'] ?? ''),
        ], $builder->get()->getResultArray());
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function reports(?int $onlyId = null): array
    {
        $db = db_connect();
        if (! $db->tableExists('reports')) {
            return [];
        }

        $builder = $db->table('reports r')
            ->select('r.*, e.title AS event_title, o.name AS organizer_name, o.organization_name')
            ->join('events e', 'e.id = r.event_id', 'left')
            ->join('organizers o', 'o.id = r.organizer_id', 'left')
            ->orderBy('r.created_at', 'DESC')
            ->orderBy('r.id', 'DESC');
        if ($onlyId !== null) {
            $builder->where('r.id', $onlyId);
        }

        return array_map(fn (array $row): array => [
            'id'          => $this->reportCode((int) $row['id']),
            'recordId'    => (int) $row['id'],
            'subject'     => (string) $row['subject'],
            'eventId'     => $row['event_id'] !== null ? (int) $row['event_id'] : null,
            'organizerId' => $row['organizer_id'] !== null ? (int) $row['organizer_id'] : null,
            'target'      => (string) (($row['event_title'] ?? '') ?: (($row['organization_name'] ?? '') ?: ($row['organizer_name'] ?? '—'))),
            'reportedBy'  => (string) $row['reporter_name'],
            'reporterEmail' => (string) ($row['reporter_email'] ?? ''),
            'reason'      => (string) $row['reason'],
            'priority'    => (string) $row['priority'],
            'date'        => $row['created_at'] ? date('Y-m-d', strtotime($row['created_at'])) : null,
            'status'      => (string) $row['status'],
            'notes'       => (string) ($row['notes'] ?? ''),
            'resolution'  => (string) ($row['resolution'] ?? ''),
            'reviewedBy'  => (string) ($row['reviewed_by'] ?? ''),
            'reviewedAt'  => $this->iso($row['reviewed_at']),
        ], $builder->get()->getResultArray());
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function auditLogs(int $limit = 1000): array
    {
        $db = db_connect();
        if (! $db->tableExists('audit_logs')) {
            return [];
        }

        $rows = $db->table('audit_logs')->orderBy('created_at', 'DESC')->orderBy('id', 'DESC')->limit($limit)->get()->getResultArray();

        return array_map(function (array $row): array {
            $organizerId = $row['target_type'] === 'organizer' ? (int) $row['target_id'] : null;

            return [
                'id'          => sprintf('LOG-%05d', $row['id']),
                'actor'       => (string) $row['actor_name'],
                'action'      => (string) $row['action'],
                'target'      => (string) ($row['target'] ?? ''),
                'category'    => (string) $row['category'],
                'date'        => $this->iso($row['created_at']),
                'status'      => (string) $row['status'],
                'reason'      => trim(implode(' — ', array_filter([(string) ($row['reason'] ?? ''), (string) ($row['notes'] ?? '')]))),
                'decisionReason' => (string) ($row['reason'] ?? ''),
                'notes'       => (string) ($row['notes'] ?? ''),
                'reportId'    => $row['report_id'] ? $this->reportCode((int) $row['report_id']) : '',
                'organizerId' => $organizerId,
                'type'        => match ($row['action']) {
                    'Organizer deactivated' => 'deactivated',
                    'Organizer reactivated' => 'reactivated',
                    'Organizer registered'  => 'registration',
                    default                 => null,
                },
            ];
        }, $rows);
    }

    // ------------------------------------------------------------------
    // Actions
    // ------------------------------------------------------------------

    /**
     * Activates or deactivates an organizer, records why, and e-mails them a notice.
     *
     * @return array<string, mixed> the organizer
     */
    public function setOrganizerStatus(int $id, string $status, string $reason, string $notes = '', ?int $reportId = null): array
    {
        $model     = new OrganizerModel();
        $organizer = $model->find($id);
        if ($organizer === null) {
            throw ApiException::notFound('Organizer');
        }
        if (! in_array($status, ['Active', 'Deactivated'], true)) {
            throw ApiException::validation(['status' => 'Use "Active" or "Deactivated".']);
        }

        $reason = trim($reason);
        $notes  = trim($notes);
        $errors = [];
        if ($reason === '') {
            $errors['reason'] = 'Choose a reason for this decision.';
        } elseif ($reason === 'Other' && $notes === '') {
            $errors['notes'] = 'Describe the reason in the notes.';
        }
        if (mb_strlen($notes) > 2000) {
            $errors['notes'] = 'Keep the notes under 2000 characters.';
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        $active = $status === 'Active';
        if ((bool) $organizer['is_active'] === $active) {
            throw ApiException::conflict('This organizer is already ' . strtolower($status) . '.');
        }

        $model->update($id, ['is_active' => $active ? 1 : 0]);
        if (! $active) {
            (new TokenService())->revokeAll('organizer', $id);
        }

        (new AuditService())->record(
            $active ? 'Organizer reactivated' : 'Organizer deactivated',
            (string) $organizer['name'],
            'Organizers',
            ['target_type' => 'organizer', 'target_id' => $id, 'reason' => $reason, 'notes' => $notes, 'report_id' => $reportId]
        );

        $this->sendStatusNotice($organizer, $active, $reason, $notes);

        return $this->organizers($id)[0];
    }

    /**
     * Suspends a published event (registration closes, public page shows the notice) or restores it.
     *
     * @return array<string, mixed> the event
     */
    public function setEventStatus(int $id, string $status, string $reason = ''): array
    {
        $event = (new EventModel())->find($id);
        if ($event === null) {
            throw ApiException::notFound('Event');
        }

        $suspended = ! empty($event['suspended_at']);

        if ($status === 'Suspended') {
            if ($event['status'] !== 'published' || $suspended) {
                throw ApiException::conflict('Only published events can be suspended.');
            }
            db_connect()->table('events')->where('id', $id)->update([
                'suspended_at'      => kitakit_now(),
                'suspension_reason' => mb_substr(trim($reason), 0, 500) ?: null,
            ]);
            $action = 'Event suspended';
        } elseif ($status === 'Published') {
            if (! $suspended) {
                throw ApiException::conflict('This event is not suspended.');
            }
            db_connect()->table('events')->where('id', $id)->update(['suspended_at' => null, 'suspension_reason' => null]);
            $action = 'Event restored';
        } else {
            throw ApiException::validation(['status' => 'Use "Suspended" or "Published".']);
        }

        (new AuditService())->record($action, (string) $event['title'], 'Events', [
            'target_type' => 'event', 'target_id' => $id, 'reason' => trim($reason),
        ]);

        return $this->events($id)[0];
    }

    /**
     * Pending -> Under review -> Resolved | Dismissed (notes required to close).
     *
     * @return array<string, mixed> the report
     */
    public function reviewReport(int $id, string $status, string $notes = '', string $resolution = ''): array
    {
        $db     = db_connect();
        $report = $db->table('reports')->where('id', $id)->get()->getRowArray();
        if ($report === null) {
            throw ApiException::notFound('Report');
        }

        $notes = trim($notes);
        $valid = match ($status) {
            'Under review'          => $report['status'] === 'Pending',
            'Resolved', 'Dismissed' => $report['status'] === 'Under review',
            default                 => false,
        };
        if (! $valid) {
            throw ApiException::conflict("A report that is {$report['status']} cannot be marked {$status}.");
        }
        if ($status !== 'Under review' && $notes === '') {
            throw ApiException::validation(['notes' => 'Write investigation notes before closing the report.']);
        }

        $account = CurrentUser::account() ?? [];
        $db->table('reports')->where('id', $id)->update([
            'status'      => $status,
            'notes'       => $notes !== '' ? mb_substr($notes, 0, 5000) : $report['notes'],
            'resolution'  => $status === 'Under review' ? $report['resolution'] : (mb_substr(trim($resolution), 0, 200) ?: $status),
            'reviewed_by' => mb_substr((string) (($account['name'] ?? '') ?: ($account['username'] ?? 'Administrator')), 0, 150),
            'reviewed_at' => kitakit_now(),
            'updated_at'  => kitakit_now(),
        ]);

        (new AuditService())->record('Report ' . strtolower($status), $this->reportCode($id), 'Moderation', [
            'target_type' => 'report', 'target_id' => $id, 'reason' => $notes, 'report_id' => $id,
        ]);

        return $this->reports($id)[0];
    }

    /**
     * @param array<string, mixed> $input
     *
     * @return array<string, bool|string>
     */
    public function saveSettings(array $input): array
    {
        $settings = new PlatformSettings();
        $changed  = $settings->save($input);

        if ($changed !== []) {
            (new AuditService())->record('Platform preferences updated', 'Settings', 'Settings', [
                'target_type' => 'settings', 'reason' => 'Changed: ' . implode(', ', $changed),
            ]);
        }

        return $settings->all();
    }

    /**
     * Profile page: name, e-mail and picture (data URL = new picture, null = remove, anything else = keep).
     *
     * @param array<string, mixed> $input
     *
     * @return array<string, mixed>
     */
    public function updateAccount(array $input): array
    {
        $id    = (int) CurrentUser::id();
        $model = new AdminModel();
        $admin = $model->find($id);

        $name  = trim((string) ($input['name'] ?? $admin['name'] ?? ''));
        $email = strtolower(trim((string) ($input['email'] ?? $admin['email'])));

        $errors = [];
        if ($name === '' || mb_strlen($name) > 150) {
            $errors['name'] = 'Enter your name (up to 150 characters).';
        }
        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 150) {
            $errors['email'] = 'Enter a valid e-mail address.';
        } elseif ($model->where('email', $email)->where('id !=', $id)->countAllResults() > 0
            || (new OrganizerModel())->where('email', $email)->countAllResults() > 0) {
            $errors['email'] = 'This e-mail address is already used by another account.';
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        $update  = ['name' => $name, 'email' => $email];
        $storage = new FileStorage();
        $old     = $admin['avatar_path'] ?? null;

        if (array_key_exists('avatar', $input)) {
            $avatar = $input['avatar'];
            if ($avatar === null || $avatar === '') {
                $update['avatar_path'] = null;
            } elseif (is_string($avatar) && str_starts_with($avatar, 'data:')) {
                $update['avatar_path'] = $this->storeAvatar($avatar, $id);
            }
        }

        $model->update($id, $update);
        if (array_key_exists('avatar_path', $update) && $old && $old !== $update['avatar_path']) {
            $storage->delete($old);
        }

        (new AuditService())->record('Profile updated', $name, 'Account', ['target_type' => 'admin', 'target_id' => $id]);

        return $this->account($model->find($id));
    }

    /**
     * A participant (or anyone) reports an event listing.
     *
     * @param array<string, mixed> $event
     * @param array<string, mixed> $input {name, email?, reason, subject?}
     *
     * @return array<string, mixed>
     */
    public function createReport(array $event, array $input): array
    {
        $name    = trim((string) ($input['name'] ?? $input['fullName'] ?? ''));
        $email   = strtolower(trim((string) ($input['email'] ?? '')));
        $reason  = trim((string) ($input['reason'] ?? $input['details'] ?? ''));
        $subject = trim((string) ($input['subject'] ?? '')) ?: 'Reported event listing';

        $errors = [];
        if ($name === '' || mb_strlen($name) > 150) {
            $errors['name'] = 'Enter your name.';
        }
        if ($email !== '' && ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errors['email'] = 'Enter a valid e-mail address.';
        }
        if (mb_strlen($reason) < 10 || mb_strlen($reason) > 2000) {
            $errors['reason'] = 'Describe the problem in 10 to 2000 characters.';
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        $priority = in_array($input['priority'] ?? '', ['High', 'Medium', 'Low'], true) ? $input['priority'] : 'Medium';
        $db       = db_connect();
        $db->table('reports')->insert([
            'event_id'       => (int) $event['id'],
            'organizer_id'   => (int) $event['organizer_id'],
            'subject'        => mb_substr($subject, 0, 200),
            'reason'         => $reason,
            'reporter_name'  => $name,
            'reporter_email' => $email !== '' ? $email : null,
            'priority'       => $priority,
            'status'         => 'Pending',
            'created_at'     => kitakit_now(),
            'updated_at'     => kitakit_now(),
        ]);
        $id = (int) $db->insertID();

        (new AuditService())->record('Report submitted', (string) $event['title'], 'Moderation', [
            'target_type' => 'report', 'target_id' => $id, 'report_id' => $id, 'reason' => $subject,
        ]);

        return ['id' => $this->reportCode($id), 'status' => 'Pending'];
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    /**
     * Country name for an IANA time zone, e.g. "Asia/Manila" -> "Philippines".
     */
    public static function countryFromTimezone(?string $timezone): ?string
    {
        $timezone = trim((string) $timezone);
        if ($timezone === '' || ! in_array($timezone, \DateTimeZone::listIdentifiers(), true)) {
            return null;
        }

        try {
            $code = (new \DateTimeZone($timezone))->getLocation()['country_code'] ?? '';
        } catch (Throwable) {
            return null;
        }
        if (! is_string($code) || ! preg_match('/^[A-Z]{2}$/', $code)) {
            return null;
        }

        $name = class_exists(\Locale::class) ? \Locale::getDisplayRegion('-' . $code, 'en') : '';
        $name = ['Hong Kong SAR China' => 'Hong Kong', 'Macao SAR China' => 'Macau', 'Myanmar (Burma)' => 'Myanmar', 'Türkiye' => 'Turkey'][$name] ?? $name;

        return $name !== '' && $name !== $code ? $name : null;
    }

    /**
     * @param array<string, mixed> $row
     */
    private function eventStatus(array $row): string
    {
        return match (true) {
            $row['status'] === 'draft'                        => 'Draft',
            $row['status'] === 'cancelled'                    => 'Cancelled',
            ! empty($row['suspended_at'])                     => 'Suspended',
            $row['status'] === 'completed'                    => 'Completed',
            strtotime(kitakit_event_end($row)) < time()       => 'Completed',
            default                                           => 'Published',
        };
    }

    /**
     * Latest activation decision per organizer.
     *
     * @return array<int, array<string, mixed>>
     */
    private function latestDecisions(?int $onlyId): array
    {
        $db = db_connect();
        if (! $db->tableExists('audit_logs')) {
            return [];
        }

        $builder = $db->table('audit_logs')->where('target_type', 'organizer')->whereIn('action', self::ORGANIZER_DECISIONS)
            ->orderBy('created_at', 'ASC')->orderBy('id', 'ASC');
        if ($onlyId !== null) {
            $builder->where('target_id', $onlyId);
        }

        $latest = [];
        foreach ($builder->get()->getResultArray() as $row) {
            $latest[(int) $row['target_id']] = $row;
        }

        return $latest;
    }

    /**
     * Latest account-status e-mail per recipient.
     *
     * @return array<string, array<string, mixed>>
     */
    private function latestNotices(): array
    {
        $latest = [];
        $rows   = db_connect()->table('email_logs')->select('recipient_email, subject, status, error_message, created_at, sent_at')
            ->where('type', 'account_status')->orderBy('id', 'ASC')->get()->getResultArray();
        foreach ($rows as $row) {
            $latest[strtolower((string) $row['recipient_email'])] = $row;
        }

        return $latest;
    }

    /**
     * @param array<string, mixed>      $organizer
     * @param array<string, mixed>      $decision
     * @param array<string, mixed>|null $email
     *
     * @return array<string, string|null>
     */
    private function notice(array $organizer, array $decision, ?array $email): array
    {
        $action = $decision['action'] === 'Organizer reactivated' ? 'reactivated' : 'deactivated';

        $delivery = match ($email['status'] ?? null) {
            'sent'   => 'Sent by e-mail',
            'failed' => 'E-mail failed: ' . mb_substr((string) ($email['error_message'] ?? 'unknown error'), 0, 160),
            'queued' => str_contains((string) ($email['error_message'] ?? ''), 'disabled')
                ? 'Queued (e-mail delivery is turned off: kitakit.emailEnabled)'
                : 'Queued',
            default => 'Not sent',
        };

        return [
            'recipient' => (string) $organizer['email'],
            'subject'   => (string) ($email['subject'] ?? "KITAKIT account {$action}"),
            'message'   => "Your organizer account was {$action}. Reason: {$decision['reason']}. Contact platform support for assistance.",
            'createdAt' => $this->iso($decision['created_at']),
            'delivery'  => $delivery,
        ];
    }

    /**
     * @param array<string, mixed> $organizer
     */
    private function sendStatusNotice(array $organizer, bool $active, string $reason, string $notes): void
    {
        try {
            $mailer  = new EmailService();
            $subject = 'KITAKIT account ' . ($active ? 'reactivated' : 'deactivated');
            $html    = $mailer->render('account_status', [
                'name'      => (string) $organizer['name'],
                'active'    => $active,
                'reason'    => $reason,
                'notes'     => $notes,
                'loginLink' => rtrim((string) config('Kitakit')->frontendUrl, '/') . '/login',
            ], $subject);
            $mailer->send('account_status', (string) $organizer['email'], $subject, $html);
        } catch (Throwable $e) {
            log_message('error', 'Account status notice failed: {message}', ['message' => $e->getMessage()]);
        }
    }

    private function storeAvatar(string $dataUrl, int $adminId): string
    {
        if (! preg_match('#\Adata:image/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\r\n]+)\z#', $dataUrl, $m)) {
            throw ApiException::validation(['avatar' => 'Upload a JPG, PNG or WebP picture.']);
        }
        $bytes = base64_decode($m[2], true);
        if ($bytes === false || $bytes === '' || strlen($bytes) > 2 * 1024 * 1024) {
            throw ApiException::validation(['avatar' => 'Use a picture of 2 MB or less.']);
        }
        $info = @getimagesizefromstring($bytes);
        $ext  = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2] ?? 0] ?? null;
        if ($ext === null) {
            throw ApiException::validation(['avatar' => 'Upload a JPG, PNG or WebP picture.']);
        }

        return (new FileStorage())->put('avatars/admins/' . $adminId, bin2hex(random_bytes(12)) . '.' . $ext, $bytes);
    }

    private function reportCode(int $id): string
    {
        return sprintf('RPT-%03d', $id);
    }

    private function iso(?string $value): ?string
    {
        return $value ? date(DATE_ATOM, strtotime($value)) : null;
    }
}
