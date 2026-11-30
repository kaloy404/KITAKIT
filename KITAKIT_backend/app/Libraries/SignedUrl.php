<?php

namespace App\Libraries;

/**
 * Short-lived signed URLs for authenticated file endpoints (posters, proofs, templates,
 * certificates), so the React app can use them directly in <img src> or <a href>
 * without sending an Authorization header.
 *
 * A signature is bound to one path, one account and an expiry time.
 */
final class SignedUrl
{
    /**
     * Signed absolute URL for the current admin/organizer, e.g. SignedUrl::make('api/organizer/events/3/poster').
     */
    public static function make(string $path, int $ttlSeconds = 3600): string
    {
        helper('url');
        $path = trim($path, '/');

        $type = CurrentUser::type();
        $id   = CurrentUser::id();
        if ($type === null || $id === null) {
            return site_url($path);
        }

        $expires = time() + $ttlSeconds;

        return site_url($path) . '?' . http_build_query([
            'auth'      => $type . '.' . $id,
            'expires'   => $expires,
            'signature' => self::signature($path, $type, $id, $expires),
        ]);
    }

    /**
     * Returns ['type' => ..., 'id' => ...] when the signature is valid for this path.
     *
     * @return array{type: string, id: int}|null
     */
    public static function verify(string $path, ?string $auth, ?string $expires, ?string $signature): ?array
    {
        if ($auth === null || $expires === null || $signature === null || ! ctype_digit($expires) || (int) $expires < time()) {
            return null;
        }
        if (! preg_match('/^(admin|organizer)\.(\d+)$/', $auth, $m)) {
            return null;
        }

        $expected = self::signature(trim($path, '/'), $m[1], (int) $m[2], (int) $expires);

        return hash_equals($expected, $signature) ? ['type' => $m[1], 'id' => (int) $m[2]] : null;
    }

    private static function signature(string $path, string $type, int $id, int $expires): string
    {
        return hash_hmac('sha256', "{$path}|{$type}|{$id}|{$expires}", self::key());
    }

    /**
     * Uses encryption.key from .env when set; otherwise a random key stored in writable/.
     */
    private static function key(): string
    {
        $configured = (string) (config('Encryption')->key ?? '');
        if ($configured !== '') {
            return $configured;
        }

        $file = WRITEPATH . 'kitakit-signing.key';
        if (! is_file($file)) {
            file_put_contents($file, bin2hex(random_bytes(32)), LOCK_EX);
            @chmod($file, 0600);
        }

        return trim((string) file_get_contents($file));
    }
}
