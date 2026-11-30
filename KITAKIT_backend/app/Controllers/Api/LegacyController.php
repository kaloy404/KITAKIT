<?php

namespace App\Controllers\Api;

use App\Controllers\Api\Admin\EventController as AdminEventController;
use App\Controllers\Api\Organizer\EventController as OrganizerEventController;
use App\Exceptions\ApiException;
use App\Libraries\CurrentUser;
use App\Models\EventModel;
use App\Models\RegistrationModel;
use App\Services\RegistrationService;

/**
 * Keeps the project's original shared URLs working (GET /api/events, PATCH /api/registrations/{id}/status)
 * by sending each request to the admin or organizer implementation.
 */
class LegacyController extends BaseApiController
{
    /**
     * GET /api/events - admins see every event, organizers see their own.
     */
    public function events()
    {
        return CurrentUser::isAdmin()
            ? $this->delegate(AdminEventController::class, 'index')
            : $this->delegate(OrganizerEventController::class, 'index');
    }

    /**
     * GET /api/events/{id}
     */
    public function event(int $id)
    {
        return CurrentUser::isAdmin()
            ? $this->delegate(AdminEventController::class, 'show', $id)
            : $this->delegate(OrganizerEventController::class, 'show', $id);
    }

    /**
     * PATCH /api/registrations/{id}/status {status: confirmed|cancelled|rejected, reason?}
     * Attendance is recorded with check-ins (kiosk or /attendance/check-in), not with this status.
     */
    public function registrationStatus(int $id)
    {
        $data = $this->validateOrFail($this->payload(), [
            'status' => 'required|in_list[confirmed,cancelled,rejected,attended]',
            'reason' => 'permit_empty|string|max_length[2000]',
        ]);

        $registration = (new RegistrationModel())->find($id);
        $event        = $registration === null ? null : (new EventModel())->find($registration['event_id']);

        if ($event === null || (int) $event['organizer_id'] !== CurrentUser::id()) {
            throw ApiException::notFound('Registration');
        }

        $service = new RegistrationService();
        $bundle  = $service->bundle($id);

        switch ($data['status']) {
            case 'confirmed':
                $bundle = $service->confirm($bundle);
                break;

            case 'cancelled':
            case 'rejected':
                $reason = ($data['reason'] ?? '') !== '' ? $data['reason'] : ($data['status'] === 'rejected' ? 'Rejected by organizer.' : null);
                $bundle = $service->cancel($bundle, CurrentUser::id(), $reason);
                break;

            default:
                throw ApiException::unprocessable(
                    'Attendance is recorded by checking the participant in: POST /api/organizer/events/'
                    . $event['id'] . '/attendance/check-in.'
                );
        }

        $registration = $bundle['registration'];
        unset($registration['qr_token'], $registration['access_token']);

        return $this->success($registration, 'Registration status updated.');
    }

    /**
     * Runs an action of another API controller with this request.
     */
    private function delegate(string $class, string $method, mixed ...$params)
    {
        /** @var BaseApiController $controller */
        $controller = new $class();
        $controller->initController($this->request, $this->response, $this->logger);

        return $controller->_remap($method, ...$params);
    }
}
