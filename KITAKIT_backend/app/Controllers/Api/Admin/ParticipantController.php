<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\BaseApiController;
use App\Exceptions\ApiException;
use App\Models\ParticipantModel;

/**
 * Administrator view of participant profiles.
 */
class ParticipantController extends BaseApiController
{
    /**
     * GET /api/admin/participants?q=&page=&per_page=
     */
    public function index()
    {
        $model = (new ParticipantModel())->select(
            'participants.*, (SELECT COUNT(*) FROM registrations r WHERE r.participant_id = participants.id) AS registrations_count',
            false
        );

        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()
                ->like('participants.first_name', $q)->orLike('participants.last_name', $q)
                ->orLike('participants.email', $q)->orLike('participants.organization', $q)
                ->groupEnd();
        }

        $model->orderBy('participants.last_name', 'ASC')->orderBy('participants.first_name', 'ASC');
        [$rows, $meta] = $this->paginateModel($model);

        foreach ($rows as &$row) {
            $row['registrations_count'] = (int) $row['registrations_count'];
        }

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * GET /api/admin/participants/{id}
     */
    public function show(int $id)
    {
        $participant = (new ParticipantModel())->find($id);
        if ($participant === null) {
            throw ApiException::notFound('Participant');
        }

        $registrations = db_connect()->table('registrations r')
            ->select('r.id, r.registration_code, r.status, r.source, r.confirmed_at, r.cancelled_at, r.created_at,
                      e.id AS event_id, e.title AS event_title, e.event_date, e.status AS event_status')
            ->join('events e', 'e.id = r.event_id')
            ->where('r.participant_id', $id)
            ->orderBy('e.event_date', 'DESC')
            ->get()->getResultArray();

        return $this->success($participant + ['registrations' => $registrations]);
    }
}
