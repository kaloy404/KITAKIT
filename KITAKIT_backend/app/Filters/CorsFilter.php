<?php

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/**
 * Adds CORS headers for the React frontend and answers pre-flight requests.
 *
 * Headers are placed on the shared response before the controller runs, so
 * early 401/403/429 responses from other filters carry them as well.
 */
class CorsFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        $response = service('response');
        self::applyHeaders($request, $response);

        if (strtoupper($request->getMethod()) === 'OPTIONS') {
            return $response->setStatusCode(204)->setBody('');
        }

        return null;
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
        self::applyHeaders($request, $response);

        return $response;
    }

    /**
     * Also called by the auth filters on early error responses, so the browser can read
     * 401/403/429 bodies regardless of the filter execution order.
     */
    public static function applyHeaders(RequestInterface $request, ResponseInterface $response): void
    {
        $origin = rtrim($request->getHeaderLine('Origin'), '/');
        if ($origin === '') {
            return;
        }

        /** @var \Config\Kitakit $config */
        $config  = config('Kitakit');
        $allowed = $config->allowedOrigins();

        if (in_array('*', $allowed, true)) {
            $response->setHeader('Access-Control-Allow-Origin', '*');
        } elseif (in_array($origin, $allowed, true)) {
            $response->setHeader('Access-Control-Allow-Origin', $origin);
            $response->setHeader('Vary', 'Origin');
        } else {
            return;
        }

        $response->setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        $response->setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, X-Requested-With, X-Kiosk-Token');
        $response->setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        $response->setHeader('Access-Control-Max-Age', '86400');
    }
}
