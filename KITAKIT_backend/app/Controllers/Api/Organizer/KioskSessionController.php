<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Models\KioskSessionModel;

/**
 * Kiosk activation and revocation. The device token is shown only once, at activation.
 */
class KioskSessionController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/kiosks
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $kiosks = (new KioskSessionModel())
            ->select("kiosk_sessions.id, kiosk_sessions.event_id, kiosk_sessions.kiosk_name, kiosk_sessions.activated_at,
                      kiosk_sessions.last_seen_at, kiosk_sessions.status, kiosk_sessions.ended_at, kiosk_sessions.ip_address,
                      kiosk_sessions.user_agent, kiosk_sessions.created_at,
                      (SELECT COUNT(*) FROM attendance_records a WHERE a.kiosk_session_id = kiosk_sessions.id) AS checkins", false)
            ->where('kiosk_sessions.event_id', $eventId)
            ->orderBy('kiosk_sessions.status', 'ASC')
            ->orderBy('kiosk_sessions.activated_at', 'DESC')
            ->findAll();

        foreach ($kiosks as &$kiosk) {
            $kiosk['checkins'] = (int) $kiosk['checkins'];
            $kiosk['online']   = $kiosk['status'] === 'active' && $kiosk['last_seen_at'] !== null
                && strtotime($kiosk['last_seen_at']) >= time() - 120;
        }

        return $this->success($kiosks);
    }

    /**
     * POST /api/organizer/events/{eventId}/kiosks {kiosk_name}
     * Returns device_token once; enter it on the kiosk device (sent as X-Kiosk-Token).
     */
    public function create(int $eventId)
    {
        $event = $this->ownedEvent($eventId);
        if ($event['status'] !== 'published') {
            throw ApiException::unprocessable('Publish the event before activating kiosks.');
        }

        $data  = $this->validateOrFail($this->payload(), ['kiosk_name' => 'required|string|max_length[100]']);
        $token = kitakit_random_token(32);
        $model = new KioskSessionModel();

        $id = $model->insert([
            'event_id'          => $eventId,
            'kiosk_name'        => trim($data['kiosk_name']),
            'device_token_hash' => kitakit_hash_token($token),
            'activated_by'      => $this->organizerId(),
            'activated_at'      => kitakit_now(),
            'status'            => 'active',
        ], true);

        $kiosk = $model->find($id);
        unset($kiosk['device_token_hash']);

        return $this->created($kiosk + ['device_token' => $token], 'Kiosk activated. Copy the device token now; it will not be shown again.');
    }

    /**
     * POST /api/organizer/events/{eventId}/kiosks/{id}/end
     */
    public function end(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $model = new KioskSessionModel();
        $kiosk = $model->where('event_id', $eventId)->find($id);

        if ($kiosk === null) {
            throw ApiException::notFound('Kiosk');
        }
        if ($kiosk['status'] === 'ended') {
            throw ApiException::conflict('This kiosk session has already ended.');
        }

        $model->update($id, ['status' => 'ended', 'ended_at' => kitakit_now(), 'ended_by' => $this->organizerId()]);

        $kiosk = $model->find($id);
        unset($kiosk['device_token_hash']);

        return $this->success($kiosk, 'Kiosk session ended. The device can no longer check people in.');
    }
}
