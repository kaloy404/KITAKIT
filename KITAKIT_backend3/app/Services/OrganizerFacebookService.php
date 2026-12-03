<?php

namespace App\Services;

use App\Exceptions\ApiException;
use Config\Services;

class OrganizerFacebookService
{
    private function table()
    {
        return db_connect()->table('organizer_facebook');
    }

    private function row(int $id): ?array
    {
        return $this->table()
            ->where('organizer_id', $id)
            ->get()
            ->getRowArray();
    }

    private function encrypt(string $value): string
    {
        return base64_encode(
            service('encrypter')->encrypt($value)
        );
    }

    private function decrypt(string $value): string
    {
        $decoded = base64_decode($value, true);

        if ($decoded === false) {
            throw ApiException::unprocessable(
                'Reconnect your Facebook Page.'
            );
        }

        return service('encrypter')->decrypt($decoded);
    }

    private function config()
    {
        $config = config('Facebook');

        if (
            !preg_match('/^\d+$/', $config->appId)
            || !preg_match('/^\d+$/', $config->configId)
            || $config->appSecret === ''
            || str_starts_with($config->appSecret, 'YOUR_')
            || !filter_var(
                $config->redirectUri,
                FILTER_VALIDATE_URL
            )
            || parse_url(
                $config->redirectUri,
                PHP_URL_HOST
            ) === 'kitakit.example'
            || !preg_match(
                '/^v\d+\.\d+$/',
                $config->graphVersion
            )
        ) {
            throw ApiException::unprocessable(
                'Replace the Facebook placeholders in the backend .env.'
            );
        }

        return $config;
    }

    /**
     * Calls only Facebook's configured Graph API host.
     * Tokens and complete provider responses are never logged.
     */
    private function graph(
        string $path,
        array $query = [],
        ?string $token = null
    ): array {
        $config = $this->config();

        $options = [
            'http_errors' => false,
            'allow_redirects' => false,
            'timeout' => 30,
            'connect_timeout' => 10,
            'query' => $query,
            'headers' => [
                'Accept' => 'application/json',
            ],
        ];

        if ($token !== null) {
            $options['headers']['Authorization'] =
                'Bearer ' . $token;
        }

        try {
            $response = Services::curlrequest(
                [],
                null,
                null,
                false
            )->get(
                'https://graph.facebook.com/'
                . $config->graphVersion
                . '/'
                . ltrim($path, '/'),
                $options
            );
        } catch (\Throwable) {
            throw new ApiException(
                'Could not reach Facebook. Try connecting again.',
                502
            );
        }

        $body = json_decode(
            (string) $response->getBody(),
            true
        );

        if (
            $response->getStatusCode() < 200
            || $response->getStatusCode() >= 300
            || !is_array($body)
            || isset($body['error'])
        ) {
            $errorCode = (int) (
                $body['error']['code'] ?? 0
            );

            log_message(
                'error',
                'Facebook connection failed. HTTP {status}; code={code}',
                [
                    'status' => $response->getStatusCode(),
                    'code' => $errorCode,
                ]
            );

            throw new ApiException(
                'Facebook rejected the request. Check the app settings, '
                . 'Page permissions, and your account access, then reconnect.',
                502
            );
        }

        return $body;
    }

    private function pendingPages(?array $row): array
    {
        if (
            !$row
            || empty($row['pending_pages'])
            || (int) $row['pending_expires_at'] < time()
        ) {
            return [];
        }

        return json_decode(
            $this->decrypt($row['pending_pages']),
            true,
            512,
            JSON_THROW_ON_ERROR
        );
    }

    public function status(int $id): array
{
    $row = $this->row($id);

    $pages = array_map(
        static fn(array $page): array => [
            'id' => $page['id'],
            'name' => $page['name'],
        ],
        $this->pendingPages($row)
    );

    $connected = !empty($row['page_id'])
        && !empty($row['page_token']);

    $page = null;

    if ($connected) {
        $page = [
            'id' => (string) $row['page_id'],
            'name' => (string) $row['page_name'],
            'picture_url' => null,
        ];

        try {
            $picture = $this->graph(
                rawurlencode((string) $row['page_id'])
                    . '/picture',
                [
                    'redirect' => 'false',
                    'width' => 200,
                    'height' => 200,
                ],
                $this->decrypt($row['page_token'])
            );

            $url = $picture['data']['url'] ?? null;

            if (
                is_string($url)
                && filter_var($url, FILTER_VALIDATE_URL)
                && parse_url($url, PHP_URL_SCHEME) === 'https'
            ) {
                $page['picture_url'] = $url;
            }
        } catch (\Throwable) {
            // A missing picture should not hide the saved Page.
            // Never expose tokens or provider error details.
            log_message(
                'warning',
                'Facebook Page picture could not be loaded.'
            );
        }
    }

    // Page access tokens remain on the backend.
    return [
        'connected' => $connected,
        'page' => $page,
        'pages' => $pages,
    ];
}

    public function connect(int $id): array
    {
        $config = $this->config();
        $state = bin2hex(random_bytes(32));

        $data = [
            'state_hash' => hash('sha256', $state),
            'state_expires_at' => time() + 600,
            'pending_pages' => null,
            'pending_expires_at' => null,
        ];

        if ($this->row($id)) {
            $this->table()
                ->where('organizer_id', $id)
                ->update($data);
        } else {
            $this->table()->insert(
                ['organizer_id' => $id] + $data
            );
        }

        return [
            'url' => 'https://www.facebook.com/'
                . $config->graphVersion
                . '/dialog/oauth?'
                . http_build_query(
                    [
                        'client_id' => $config->appId,
                        'config_id' => $config->configId,
                        'redirect_uri' => $config->redirectUri,
                        'response_type' => 'code',
                        'state' => $state,
                    ],
                    '',
                    '&',
                    PHP_QUERY_RFC3986
                ),
        ];
    }

    public function exchange(
        int $id,
        string $code,
        string $state
    ): array {
        $config = $this->config();
        $row = $this->row($id);
        $stateHash = hash('sha256', $state);

        if (
            !$row
            || empty($row['state_hash'])
            || (int) $row['state_expires_at'] < time()
            || !hash_equals($row['state_hash'], $stateHash)
        ) {
            throw ApiException::unprocessable(
                'This Facebook connection expired. Connect again.'
            );
        }

        // Consume this state once and bind it to this organizer.
        $this->table()
            ->where('organizer_id', $id)
            ->where('state_hash', $stateHash)
            ->where('state_expires_at >=', time())
            ->update(['state_expires_at' => 0]);

        if (db_connect()->affectedRows() !== 1) {
            throw ApiException::conflict(
                'This Facebook connection request was already used.'
            );
        }

        $shortToken = $this->graph('oauth/access_token', [
            'client_id' => $config->appId,
            'client_secret' => $config->appSecret,
            'redirect_uri' => $config->redirectUri,
            'code' => $code,
        ]);

        if (empty($shortToken['access_token'])) {
            throw new ApiException(
                'Facebook did not return an access token.',
                502
            );
        }

        $longToken = $this->graph('oauth/access_token', [
            'grant_type' => 'fb_exchange_token',
            'client_id' => $config->appId,
            'client_secret' => $config->appSecret,
            'fb_exchange_token' => $shortToken['access_token'],
        ]);

        $userToken = (string) (
            $longToken['access_token'] ?? ''
        );

        if ($userToken === '') {
            throw new ApiException(
                'Facebook did not complete the token exchange.',
                502
            );
        }

        $pages = [];
        $after = null;

        // Follow pagination without trusting a returned external URL.
        for ($batch = 0; $batch < 20; $batch++) {
            $query = [
                'fields' => 'id,name,access_token,tasks',
                'limit' => 100,
            ];

            if ($after !== null) {
                $query['after'] = $after;
            }

            $result = $this->graph(
                'me/accounts',
                $query,
                $userToken
            );

            foreach ($result['data'] ?? [] as $page) {
                if (
                    empty($page['id'])
                    || empty($page['access_token'])
                    || !in_array(
                        'CREATE_CONTENT',
                        $page['tasks'] ?? [],
                        true
                    )
                ) {
                    continue;
                }

                $pages[] = [
                    'id' => (string) $page['id'],
                    'name' => (string) $page['name'],
                    'token' => (string) $page['access_token'],
                ];
            }

            if (empty($result['paging']['next'])) {
                break;
            }

            $after = $result['paging']['cursors']['after']
                ?? null;

            if ($after === null || $batch === 19) {
                throw ApiException::unprocessable(
                    'Too many Pages were returned. Authorize fewer Pages.'
                );
            }
        }

        if ($pages === []) {
            throw ApiException::unprocessable(
                'No publishable Pages were returned. '
                . 'Select a Page you can create content on '
                . 'and grant the requested Page permissions.'
            );
        }

        // Do not overwrite a newer connection attempt.
        $this->table()
            ->where('organizer_id', $id)
            ->where('state_hash', $stateHash)
            ->where('state_expires_at', 0)
            ->update([
                'pending_pages' => $this->encrypt(
                    json_encode($pages, JSON_THROW_ON_ERROR)
                ),
                'pending_expires_at' => time() + 900,
            ]);

        if (db_connect()->affectedRows() !== 1) {
            throw ApiException::conflict(
                'A newer Facebook connection was started. Use that connection.'
            );
        }

        return $this->status($id);
    }

    public function selectPage(int $id, string $pageId): array
    {
        $row = $this->row($id);
        $selected = null;

        foreach ($this->pendingPages($row) as $page) {
            if ($page['id'] === $pageId) {
                $selected = $page;
                break;
            }
        }

        if ($selected === null) {
            throw ApiException::unprocessable(
                'Select a Page from your current Facebook authorization.'
            );
        }

        // Confirm the selected Page token still works.
        $verified = $this->graph(
            $pageId,
            ['fields' => 'id,name'],
            $selected['token']
        );

        if ((string) ($verified['id'] ?? '') !== $pageId) {
            throw ApiException::unprocessable(
                'Facebook could not verify this Page.'
            );
        }

        $this->table()
            ->where('organizer_id', $id)
            ->where('state_hash', $row['state_hash'])
            ->where('pending_expires_at >=', time())
            ->update([
                'page_id' => $pageId,
                'page_name' => (string) $verified['name'],
                'page_token' => $this->encrypt(
                    $selected['token']
                ),
                'state_hash' => null,
                'state_expires_at' => null,
                'pending_pages' => null,
                'pending_expires_at' => null,
            ]);

        if (db_connect()->affectedRows() !== 1) {
            throw ApiException::conflict(
                'The Page selection expired or changed. Connect again.'
            );
        }

        return $this->status($id);
    }

    public function disconnect(int $id): void
    {
        // Removes this organizer's local connection.
        $this->table()
            ->where('organizer_id', $id)
            ->delete();
    }

    /**
     * Backend publishing code only.
     * Never return this result from a frontend API endpoint.
     */
    public function publishingCredentials(int $id): array
    {
        $row = $this->row($id);

        if (empty($row['page_id']) || empty($row['page_token'])) {
            throw ApiException::unprocessable(
                'Connect your Facebook Page before publishing.'
            );
        }

        return [
            'page_id' => $row['page_id'],
            'page_access_token' => $this->decrypt(
                $row['page_token']
            ),
        ];
    }
}