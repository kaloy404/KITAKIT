<?php

namespace App\Controllers\Api;

use App\Libraries\KioskContext;
use App\Models\CheckinWindowModel;
use App\Services\AttendanceService;

/**
 * Endpoints used by check-in kiosks (header X-Kiosk-Token).
 */
class KioskController extends BaseApiController
{
    /**
     * GET /api/kiosk/session - kiosk, event and today's check-in windows.
     */
    public function session()
    {
        $kiosk = KioskContext::kiosk();
        $event = KioskContext::event();
        $db    = db_connect();

        $windows = (new CheckinWindowModel())->where('event_id', $event['id'])->orderBy('opens_at', 'ASC')->findAll();
        $counts  = array_column(
            $db->table('attendance_records')->select('checkin_window_id, COUNT(*) AS total')
                ->where('event_id', $event['id'])->groupBy('checkin_window_id')->get()->getResultArray(),
            'total',
            'checkin_window_id'
        );
        $open = array_column((new AttendanceService())->openWindows((int) $event['id']), 'id');

        return $this->success([
            'kiosk' => [
                'id'           => (int) $kiosk['id'],
                'kiosk_name'   => $kiosk['kiosk_name'],
                'activated_at' => $kiosk['activated_at'],
            ],
            'event' => [
                'id'        => (int) $event['id'],
                'title'     => $event['title'],
                'venue'      => kitakit_event_venue($event),
                'event_date' => $event['event_date'],
                'end_date'   => kitakit_event_end($event),
            ],
            'server_time' => kitakit_now(),
            'windows'     => array_map(static fn (array $w): array => [
                'id'         => (int) $w['id'],
                'label'      => $w['label'],
                'opens_at'   => $w['opens_at'],
                'closes_at'  => $w['closes_at'],
                'is_open'    => in_array($w['id'], $open, false),
                'checked_in' => (int) ($counts[$w['id']] ?? 0),
            ], $windows),
        ]);
    }

    /**
     * POST /api/kiosk/heartbeat - keeps last_seen_at fresh (updated by the filter).
     */
    public function heartbeat()
    {
        return $this->success(['server_time' => kitakit_now()], 'OK');
    }

    /**
     * POST /api/kiosk/check-in
     * {"code": "<scanned QR text or registration code>"}  or {"qr_token": "..."} / {"registration_code": "..."}
     * Optional: "checkin_window_id" to target one open window.
     */
    public function checkIn()
    {
        $input = $this->payload();
        $code  = trim((string) ($input['code'] ?? ''));

        $qrToken          = $input['qr_token'] ?? null;
        $registrationCode = $input['registration_code'] ?? null;

        if ($code !== '') {
            if (preg_match('/[a-f0-9]{64}/i', $code, $m)) {
                $qrToken = $m[0]; // also works when the QR contains a URL with the token
            } else {
                $registrationCode = $code;
            }
        }

        $windowId = isset($input['checkin_window_id']) && $input['checkin_window_id'] !== '' ? (int) $input['checkin_window_id'] : null;

        $result = (new AttendanceService())->kioskCheckIn(
            KioskContext::kiosk(),
            KioskContext::event(),
            is_string($qrToken) ? $qrToken : null,
            is_string($registrationCode) ? $registrationCode : null,
            $windowId,
        );

        return $this->success($result, 'Welcome, ' . $result['participant']['name'] . '!');
    }
}
