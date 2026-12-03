<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\OrganizerModel;
use RuntimeException;
use Throwable;

class OrganizerGmailService
{
    private const SCOPE =
        'https://www.googleapis.com/auth/gmail.send';

    private function table()
    {
        return db_connect()->table('organizer_gmail');
    }

    private function row(int $id): ?array
    {
        return $this->table()
            ->where('organizer_id', $id)
            ->get()
            ->getRowArray();
    }

    private function encode(string $text): string
    {
        return rtrim(
            strtr(base64_encode($text), '+/', '-_'),
            '='
        );
    }

    private function encrypt(string $text): string
    {
        return base64_encode(
            service('encrypter')->encrypt($text)
        );
    }

    private function decrypt(string $text): string
    {
        return service('encrypter')->decrypt(
            base64_decode($text, true)
        );
    }

    private function config()
    {
        $config = config('Gmail');

        if (
            !$config->clientId ||
            !$config->clientSecret ||
            !$config->redirectUri
        ) {
            throw ApiException::unprocessable(
                'Gmail is not configured. Set gmail.clientId, ' .
                'gmail.clientSecret and gmail.redirectUri on the server.'
            );
        }

        return $config;
    }

    public function status(int $id): array
    {
        $row = $this->row($id);

        return [
            'connected' => !empty($row['refresh_token']),
            'email' => $row['email'] ?? null,
        ];
    }

    public function requireConnection(int $id): void
    {
        $organizer = (new OrganizerModel())->find($id);

        if (!$organizer || !$organizer['is_active']) {
            throw ApiException::unprocessable(
                'The organizer account is not active.'
            );
        }

        if (!$this->status($id)['connected']) {
            throw ApiException::unprocessable(
                'Connect your Gmail account before sending event emails.'
            );
        }
    }

    public function connect(int $id): array
    {
        $config = $this->config();

        $state = bin2hex(random_bytes(32));
        $verifier = $this->encode(random_bytes(48));

        $data = [
            'state_hash' => hash('sha256', $state),
            'verifier' => $this->encrypt($verifier),
            'expires_at' => time() + 600,
        ];

        if ($this->row($id)) {
            $this->table()
                ->where('organizer_id', $id)
                ->update($data);
        } else {
            $this->table()->insert(
                $data + ['organizer_id' => $id]
            );
        }

        $query = http_build_query([
            'client_id' => $config->clientId,
            'redirect_uri' => $config->redirectUri,
            'response_type' => 'code',
            'access_type' => 'offline',
            'prompt' => 'consent select_account',
            'scope' => 'openid email ' . self::SCOPE,
            'state' => $state,
            'code_challenge' => $this->encode(
                hash('sha256', $verifier, true)
            ),
            'code_challenge_method' => 'S256',
        ]);

        return [
            'url' =>
                'https://accounts.google.com/o/oauth2/v2/auth?' .
                $query,
        ];
    }

    public function exchange(
        int $id,
        string $code,
        string $state
    ): array {
        $config = $this->config();
        $row = $this->row($id);

        if (
            !$code ||
            !$state ||
            !$row ||
            empty($row['state_hash']) ||
            (int) $row['expires_at'] < time() ||
            !hash_equals(
                $row['state_hash'],
                hash('sha256', $state)
            )
        ) {
            throw ApiException::unprocessable(
                'This Gmail connection request expired. Connect Gmail again.'
            );
        }

        // Bind the request to this organizer and consume it once.
        $this->table()
            ->where('organizer_id', $id)
            ->where('state_hash', $row['state_hash'])
            ->update([
                'state_hash' => null,
                'verifier' => null,
                'expires_at' => null,
            ]);

        if (db_connect()->affectedRows() !== 1) {
            throw ApiException::conflict(
                'This connection request was already used.'
            );
        }

        $token = $this->request(
            'POST',
            'https://oauth2.googleapis.com/token',
            [
                'form_params' => [
                    'code' => $code,
                    'client_id' => $config->clientId,
                    'client_secret' => $config->clientSecret,
                    'redirect_uri' => $config->redirectUri,
                    'grant_type' => 'authorization_code',
                    'code_verifier' => $this->decrypt(
                        $row['verifier']
                    ),
                ],
            ]
        );

        $scopes = explode(' ', $token['scope'] ?? '');

        if (
            empty($token['refresh_token']) ||
            !in_array(self::SCOPE, $scopes, true)
        ) {
            throw ApiException::unprocessable(
                'Allow KITAKIT to send email, then connect Gmail again.'
            );
        }

        $profile = $this->request(
            'GET',
            'https://openidconnect.googleapis.com/v1/userinfo',
            [
                'headers' => [
                    'Authorization' =>
                        'Bearer ' . $token['access_token'],
                ],
            ]
        );

        if (
            empty($profile['email_verified']) ||
            !filter_var(
                $profile['email'] ?? '',
                FILTER_VALIDATE_EMAIL
            )
        ) {
            throw ApiException::unprocessable(
                'Google did not return a verified email address.'
            );
        }

        $this->table()
            ->where('organizer_id', $id)
            ->update([
                'email' => $profile['email'],
                'refresh_token' => $this->encrypt(
                    $token['refresh_token']
                ),
            ]);

        return $this->status($id);
    }

    public function disconnect(int $id): void
    {
        $row = $this->row($id);

        // Remove local access even if Google is temporarily unavailable.
        $this->table()
            ->where('organizer_id', $id)
            ->delete();

        if (!empty($row['refresh_token'])) {
            try {
                $this->request(
                    'POST',
                    'https://oauth2.googleapis.com/revoke',
                    [
                        'form_params' => [
                            'token' => $this->decrypt(
                                $row['refresh_token']
                            ),
                        ],
                    ]
                );
            } catch (Throwable) {
                // Local credentials have already been removed.
            }
        }
    }

    public function send(
        int $id,
        string $to,
        string $subject,
        string $html,
        array $attachments
    ): void {
        $this->requireConnection($id);

        $config = $this->config();
        $row = $this->row($id);

        $token = $this->request(
            'POST',
            'https://oauth2.googleapis.com/token',
            [
                'form_params' => [
                    'client_id' => $config->clientId,
                    'client_secret' => $config->clientSecret,
                    'grant_type' => 'refresh_token',
                    'refresh_token' => $this->decrypt(
                        $row['refresh_token']
                    ),
                ],
            ]
        );

        if (
            !filter_var($to, FILTER_VALIDATE_EMAIL) ||
            !filter_var(
                $row['email'],
                FILTER_VALIDATE_EMAIL
            )
        ) {
            throw new RuntimeException(
                'Invalid sender or participant email address.'
            );
        }

        $boundary = 'kitakit_' . bin2hex(random_bytes(16));

        $mime =
            'From: KITAKIT <' . $row['email'] . ">\r\n" .
            'To: <' . $to . ">\r\n" .
            'Date: ' . date(DATE_RFC2822) . "\r\n" .
            'Subject: ' .
            mb_encode_mimeheader(
                $subject,
                'UTF-8',
                'B',
                "\r\n"
            ) .
            "\r\nMIME-Version: 1.0\r\n" .
            'Content-Type: multipart/mixed; boundary="' .
            $boundary .
            "\"\r\n\r\n" .
            '--' . $boundary . "\r\n" .
            "Content-Type: text/html; charset=UTF-8\r\n" .
            "Content-Transfer-Encoding: base64\r\n\r\n" .
            chunk_split(
                base64_encode($html),
                76,
                "\r\n"
            );

        foreach ($attachments as $path) {
            if (
                !is_file($path) ||
                filesize($path) > 10 * 1024 * 1024
            ) {
                throw new RuntimeException(
                    'Email attachment is missing or too large.'
                );
            }

            $bytes = file_get_contents($path);

            if ($bytes === false) {
                throw new RuntimeException(
                    'Cannot read email attachment.'
                );
            }

            // Both generated certificates and event passes are PNG files.
            $filename = preg_replace('/[^A-Za-z0-9._-]/', '_', basename($path));
            $filename = $filename ?: 'attachment.png';

            $mime .=
                '--' . $boundary . "\r\n" .
                "Content-Type: image/png\r\n" .
                "Content-Disposition: attachment; filename=\"" . $filename . "\"\r\n" .
                "Content-Transfer-Encoding: base64\r\n\r\n" .
                chunk_split(
                    base64_encode($bytes),
                    76,
                    "\r\n"
                );
        }

        $mime .= '--' . $boundary . "--\r\n";

        $result = $this->request(
            'POST',
            'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
            [
                'headers' => [
                    'Authorization' =>
                        'Bearer ' . $token['access_token'],
                ],
                'json' => [
                    'raw' => $this->encode($mime),
                ],
            ]
        );

        if (empty($result['id'])) {
            throw new RuntimeException(
                'Gmail did not confirm that it accepted the message.'
            );
        }
    }

    private function request(
        string $method,
        string $url,
        array $options
    ): array {
        try {
            $response = service(
                'curlrequest',
                [],
                null,
                null,
                false
            )->request(
                $method,
                $url,
                $options + [
                    'http_errors' => false,
                    'timeout' => 25,
                    'connect_timeout' => 10,
                ]
            );
        } catch (Throwable) {
            throw new RuntimeException(
                'Could not reach Google. Check email logs before retrying; delivery may be unconfirmed.'
            );
        }

        $status = $response->getStatusCode();

        if ($status < 200 || $status >= 300) {
            throw new RuntimeException(
                'Google rejected the request (HTTP ' .
                $status .
                '). Check Gmail permissions, quota, or reconnect your account.'
            );
        }

        return json_decode(
            $response->getBody(),
            true
        ) ?: [];
    }
}