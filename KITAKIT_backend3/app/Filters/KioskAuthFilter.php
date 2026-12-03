<?php

namespace App\Filters;

use App\Libraries\KioskContext;
use App\Models\EventModel;
use App\Models\KioskSessionModel;
use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/**
 * Authenticates kiosk devices using the X-Kiosk-Token header.
 * Only active kiosk sessions of published events are accepted.
 */
class KioskAuthFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        helper('kitakit');

        $token = trim($request->getHeaderLine('X-Kiosk-Token'));
        if (! preg_match('/^[a-f0-9]{64}$/i', $token)) {
            return $this->deny(401, 'Missing or invalid kiosk token.');
        }

        $kiosks = new KioskSessionModel();
        $kiosk  = $kiosks->where('device_token_hash', kitakit_hash_token(strtolower($token)))->first();

        if ($kiosk === null) {
            return $this->deny(401, 'Unknown kiosk token.');
        }
        if ($kiosk['status'] !== 'active') {
            return $this->deny(401, 'This kiosk session has been ended by the organizer.');
        }

        $event = (new EventModel())->find($kiosk['event_id']);
        if ($event === null || $event['status'] !== 'published') {
            return $this->deny(403, 'The event for this kiosk is not open for check-in.');
        }

        $kiosks->update($kiosk['id'], [
            'last_seen_at' => kitakit_now(),
            'ip_address'   => substr($request->getIPAddress(), 0, 45),
            'user_agent'   => substr($request->getHeaderLine('User-Agent'), 0, 255),
        ]);

        KioskContext::set($kiosk, $event);

        return null;
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
        return null;
    }

    private function deny(int $status, string $message): ResponseInterface
    {
        $response = service('response');
        CorsFilter::applyHeaders(service('request'), $response);

        return $response->setStatusCode($status)->setJSON(['status' => 'error', 'message' => $message]);
    }
}
