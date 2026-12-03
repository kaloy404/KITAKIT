<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\BaseApiController;
use App\Libraries\CurrentUser;
use App\Models\AdminModel;
use App\Services\AdminWorkspaceService;
use App\Services\FileStorage;

/**
 * Endpoints of the React admin workspace (src/pages/Admin). All require an admin token.
 *
 *   GET  /api/admin/workspace                       organizers, events, reports, audit logs, settings, account
 *   POST /api/admin/organizers/{id}/status          {status: Active|Deactivated, reason, notes?, report_id?}
 *   POST /api/admin/events/{id}/status              {status: Suspended|Published, reason?}
 *   POST /api/admin/reports/{id}/review             {status: Under review|Resolved|Dismissed, notes?, resolution?}
 *   GET  /api/admin/settings, PUT /api/admin/settings
 *   GET  /api/admin/account, PUT /api/admin/account {name, email, avatar?: data URL|null}
 *   GET  /api/admin/account/avatar                  (bearer token or signed URL)
 */
class WorkspaceController extends BaseApiController
{
    private AdminWorkspaceService $service;

    public function __construct()
    {
        $this->service = new AdminWorkspaceService();
    }

    public function index()
    {
        return $this->success($this->service->workspace());
    }

    public function organizerStatus(int $id)
    {
        $input    = $this->payload();
        $reportId = $this->reportId($input['report_id'] ?? $input['reportId'] ?? null);

        $organizer = $this->service->setOrganizerStatus(
            $id,
            (string) ($input['status'] ?? ''),
            (string) ($input['reason'] ?? ''),
            (string) ($input['notes'] ?? ''),
            $reportId
        );

        return $this->success(
            $organizer,
            $organizer['status'] === 'Active' ? 'Organizer reactivated.' : 'Organizer deactivated and signed out.'
        );
    }

    public function eventStatus(int $id)
    {
        $input = $this->payload();
        $event = $this->service->setEventStatus($id, (string) ($input['status'] ?? ''), (string) ($input['reason'] ?? ''));

        return $this->success($event, $event['status'] === 'Suspended' ? 'Event suspended. Registration is closed.' : 'Event restored.');
    }

    public function reviewReport(int $id)
    {
        $input  = $this->payload();
        $report = $this->service->reviewReport(
            $id,
            (string) ($input['status'] ?? ''),
            (string) ($input['notes'] ?? ''),
            (string) ($input['resolution'] ?? '')
        );

        return $this->success($report, 'Report ' . strtolower($report['status']) . '.');
    }

    public function settings()
    {
        return $this->success((new \App\Services\PlatformSettings())->all());
    }

    public function saveSettings()
    {
        return $this->success($this->service->saveSettings($this->payload()), 'Settings saved.');
    }

    public function account()
    {
        return $this->success($this->service->account());
    }

    public function updateAccount()
    {
        return $this->success($this->service->updateAccount($this->payload()), 'Profile updated.');
    }

    public function avatar()
    {
        $admin = (new AdminModel())->find((int) CurrentUser::id());

        return $this->sendFile((string) (new FileStorage())->absolute($admin['avatar_path'] ?? null));
    }

    /**
     * Accepts 12 or "RPT-012".
     */
    private function reportId(mixed $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        return preg_match('/(\d+)$/', (string) $value, $m) === 1 ? (int) $m[1] : null;
    }
}
