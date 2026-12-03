<?php

namespace App\Services;

use App\Libraries\CurrentUser;
use Throwable;

/**
 * Read-only history of administrative actions (Admin -> Audit logs).
 */
class AuditService
{
    /**
     * Records an action. Never throws: a failed audit write must not undo the action itself.
     *
     * @param array{target_type?: string, target_id?: int, reason?: string|null, notes?: string|null, report_id?: int|null, status?: string} $extra
     */
    public function record(string $action, string $target, string $category, array $extra = []): void
    {
        helper('kitakit');

        try {
            $db = db_connect();
            if (! $db->tableExists('audit_logs')) {
                return;
            }

            [$actorType, $actorId, $actorName] = $this->actor();

            $db->table('audit_logs')->insert([
                'actor_type'  => $actorType,
                'actor_id'    => $actorId,
                'actor_name'  => mb_substr($actorName, 0, 150),
                'action'      => mb_substr($action, 0, 150),
                'category'    => mb_substr($category, 0, 50),
                'target_type' => $extra['target_type'] ?? null,
                'target_id'   => $extra['target_id'] ?? null,
                'target'      => mb_substr($target, 0, 255),
                'reason'      => ($extra['reason'] ?? '') !== '' ? $extra['reason'] : null,
                'notes'       => ($extra['notes'] ?? '') !== '' ? $extra['notes'] : null,
                'report_id'   => $extra['report_id'] ?? null,
                'status'      => $extra['status'] ?? 'Success',
                'created_at'  => kitakit_now(),
            ]);
        } catch (Throwable $e) {
            log_message('error', 'Audit log write failed: {message}', ['message' => $e->getMessage()]);
        }
    }

    /**
     * @return array{0: string, 1: int|null, 2: string}
     */
    private function actor(): array
    {
        $account = CurrentUser::account();

        if (CurrentUser::isAdmin() && $account !== null) {
            return ['admin', (int) $account['id'], (string) (($account['name'] ?? '') ?: ($account['username'] ?? 'Administrator'))];
        }
        if (CurrentUser::isOrganizer() && $account !== null) {
            return ['organizer', (int) $account['id'], (string) ($account['name'] ?? 'Organizer')];
        }

        return ['system', null, 'System'];
    }
}
