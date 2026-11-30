<?php

namespace App\Filters;

use App\Libraries\CurrentUser;
use App\Libraries\SignedUrl;
use App\Models\AdminModel;
use App\Models\OrganizerModel;
use App\Services\TokenService;
use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/**
 * Bearer-token authentication for admins and organizers.
 *
 * Usage in routes: ['filter' => 'apiauth:admin'] or 'apiauth:admin,organizer'.
 */
class ApiAuthFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        CurrentUser::clear();

        $allowed = $arguments !== null && $arguments !== [] ? (array) $arguments : ['admin', 'organizer'];
        $header  = trim($request->getHeaderLine('Authorization'));

        // Signed file URLs (see App\Libraries\SignedUrl) work without the Authorization header.
        if ($header === '' && strtoupper($request->getMethod()) === 'GET' && $request->getGet('signature') !== null) {
            return $this->fromSignedUrl($request, $allowed);
        }

        if (! preg_match('/^Bearer\s+([A-Za-z0-9]{32,128})$/i', $header, $matches)) {
            return $this->deny(401, 'Missing or malformed Authorization header. Use: Bearer <token>.');
        }

        $resolved = (new TokenService())->resolve($matches[1]);
        if ($resolved === null) {
            return $this->deny(401, 'Your session is invalid or has expired. Please log in again.');
        }

        if (! in_array($resolved['type'], $allowed, true)) {
            return $this->deny(403, 'Your account type cannot access this resource.');
        }

        CurrentUser::set($resolved['type'], $resolved['account'], (int) $resolved['token']['id']);

        return null;
    }

    /**
     * @param list<string> $allowed
     */
    private function fromSignedUrl(RequestInterface $request, array $allowed): ?ResponseInterface
    {
        $signed = SignedUrl::verify(
            $request->getPath(),
            $request->getGet('auth'),
            $request->getGet('expires'),
            $request->getGet('signature'),
        );

        if ($signed === null || ! in_array($signed['type'], $allowed, true)) {
            return $this->deny(401, 'This link has expired. Reload the page to get a fresh one.');
        }

        $account = $signed['type'] === 'admin'
            ? AdminModel::present((new AdminModel())->find($signed['id']))
            : OrganizerModel::present((new OrganizerModel())->find($signed['id']));

        if ($account === null || ! (bool) $account['is_active']) {
            return $this->deny(401, 'This account is no longer active.');
        }

        CurrentUser::set($signed['type'], $account, 0);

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
