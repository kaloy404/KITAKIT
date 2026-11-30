<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Models\EmailLogModel;
use App\Services\NotificationService;

/**
 * Email delivery log of an event, with manual retry.
 */
class EmailLogController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/email-logs?status=&type=&q=
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $model = (new EmailLogModel())->where('event_id', $eventId);

        $status = $this->request->getGet('status');
        if (in_array($status, ['queued', 'sent', 'failed'], true)) {
            $model->where('status', $status);
        }
        $type = $this->request->getGet('type');
        if (in_array($type, ['registration_confirmation', 'virtual_id', 'payment_update', 'announcement', 'evaluation_invite', 'certificate'], true)) {
            $model->where('type', $type);
        }
        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()->like('recipient_email', $q)->orLike('subject', $q)->groupEnd();
        }

        $model->orderBy('id', 'DESC');
        [$rows, $meta] = $this->paginateModel($model, 50);

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * POST /api/organizer/events/{eventId}/email-logs/{id}/retry - failed or queued emails only.
     */
    public function retry(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);

        $log = (new EmailLogModel())->where('event_id', $eventId)->find($id);
        if ($log === null) {
            throw ApiException::notFound('Email log');
        }
        if ($log['status'] === 'sent') {
            throw ApiException::conflict('This email was already delivered.');
        }

        $log = (new NotificationService())->retry($log);

        return $this->success($log, $log['status'] === 'sent' ? 'Email sent.' : 'Email still not delivered: ' . $log['error_message']);
    }
}
