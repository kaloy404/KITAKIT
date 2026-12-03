<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\AnnouncementModel;
use App\Models\EventModel;
use Throwable;

/**
 * Sends announcements to an event's registrants and dispatches scheduled ones.
 *
 * Audience:
 *   confirmed  -> confirmed registrations only
 *   all_active -> pending + confirmed registrations
 */
class AnnouncementService
{
    private AnnouncementModel $announcements;

    public function __construct()
    {
        helper('kitakit');
        $this->announcements = new AnnouncementModel();
    }

    /**
     * @param array<string, mixed> $announcement
     */
    public function recipientCount(array $announcement): int
    {
        return db_connect()->table('registrations')
            ->where('event_id', $announcement['event_id'])
            ->whereIn('status', $this->statuses($announcement['audience']))
            ->countAllResults();
    }

    /**
     * Sends now. The status moves draft/scheduled -> sending -> sent|failed.
     *
     * @param array<string, mixed> $announcement
     *
     * @return array{announcement: array<string, mixed>, recipients: int, sent: int, failed: int, queued: int}
     */
    public function send(array $announcement): array
    {
        if (! in_array($announcement['status'], ['draft', 'scheduled', 'failed'], true)) {
            throw ApiException::conflict('This announcement was already sent (status: ' . $announcement['status'] . ').');
        }

        // Claim the row so a scheduler run and a manual send cannot both deliver it.
        $db = db_connect();
        $db->table('announcements')
            ->where('id', $announcement['id'])
            ->where('status', $announcement['status'])
            ->update(['status' => 'sending', 'updated_at' => kitakit_now()]);

        if ($db->affectedRows() === 0) {
            throw ApiException::conflict('This announcement is already being sent.');
        }

        $event = (new EventModel())->withDeleted()->find($announcement['event_id']);
        $rows  = $db->table('registrations r')
            ->select('r.*, p.first_name, p.middle_name, p.last_name, p.email, p.contact_number, p.organization, p.position')
            ->join('participants p', 'p.id = r.participant_id')
            ->where('r.event_id', $announcement['event_id'])
            ->whereIn('r.status', $this->statuses($announcement['audience']))
            ->get()->getResultArray();

        $notifier = new NotificationService();
        $counts   = ['sent' => 0, 'failed' => 0, 'queued' => 0];

        foreach ($rows as $row) {
            $bundle = [
                'registration' => $row,
                'participant'  => [
                    'id'             => $row['participant_id'],
                    'first_name'     => $row['first_name'],
                    'middle_name'    => $row['middle_name'],
                    'last_name'      => $row['last_name'],
                    'email'          => $row['email'],
                    'contact_number' => $row['contact_number'],
                    'organization'   => $row['organization'],
                    'position'       => $row['position'],
                ],
                'event' => $event,
            ];

            try {
                $log = $notifier->announcement($announcement, $bundle);
                $counts[$log['status']] = ($counts[$log['status']] ?? 0) + 1;
            } catch (Throwable $e) {
                $counts['failed']++;
                log_message('error', 'Announcement {id} to {email} failed: {message}', [
                    'id' => $announcement['id'], 'email' => $row['email'], 'message' => $e->getMessage(),
                ]);
            }
        }

        $allFailed = $rows !== [] && $counts['failed'] === count($rows);
        $this->announcements->update($announcement['id'], [
            'status'  => $allFailed ? 'failed' : 'sent',
            'sent_at' => kitakit_now(),
        ]);

        return [
            'announcement' => $this->announcements->find($announcement['id']),
            'recipients'   => count($rows),
            'sent'         => $counts['sent'],
            'failed'       => $counts['failed'],
            'queued'       => $counts['queued'],
        ];
    }

    /**
     * Sends every scheduled announcement whose time has come. Used by `php spark announcements:dispatch`.
     *
     * @return list<array<string, mixed>>
     */
    public function dispatchDue(): array
    {
        $due = $this->announcements->where('status', 'scheduled')
            ->where('scheduled_at <=', kitakit_now())
            ->orderBy('scheduled_at', 'ASC')
            ->findAll();

        $results = [];
        foreach ($due as $announcement) {
            try {
                $result    = $this->send($announcement);
                $results[] = ['id' => (int) $announcement['id'], 'subject' => $announcement['subject']] + array_diff_key($result, ['announcement' => true]);
            } catch (Throwable $e) {
                $results[] = ['id' => (int) $announcement['id'], 'subject' => $announcement['subject'], 'error' => $e->getMessage()];
            }
        }

        return $results;
    }

    /**
     * @return list<string>
     */
    private function statuses(string $audience): array
    {
        return $audience === 'all_active' ? ['pending', 'confirmed'] : ['confirmed'];
    }
}
