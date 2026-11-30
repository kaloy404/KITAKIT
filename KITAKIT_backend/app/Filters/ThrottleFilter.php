<?php

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/**
 * Per-IP rate limit for login, signup and public registration endpoints.
 */
class ThrottleFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        /** @var \Config\Kitakit $config */
        $config    = config('Kitakit');
        $throttler = service('throttler');
        $bucket    = 'kitakit_' . md5($request->getIPAddress() . '|' . $request->getUri()->getPath());
        // Optional per-route limit, e.g. ['filter' => 'throttle:60']
        $limit = isset($arguments[0]) && ctype_digit((string) $arguments[0])
            ? (int) $arguments[0]
            : $config->loginAttemptsPerMinute;

        if ($throttler->check($bucket, max(1, $limit), MINUTE) === false) {
            CorsFilter::applyHeaders($request, service('response'));

            return service('response')
                ->setStatusCode(429)
                ->setHeader('Retry-After', (string) max(1, $throttler->getTokenTime()))
                ->setJSON([
                    'status'  => 'error',
                    'message' => 'Too many attempts. Please wait a moment and try again.',
                ]);
        }

        return null;
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
        return null;
    }
}
