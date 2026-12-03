<?php

namespace App\Libraries;

/**
 * Holds the account authenticated by ApiAuthFilter for the current request.
 */
final class CurrentUser
{
    private static ?string $type  = null;
    private static ?array $account = null;
    private static ?int $tokenId   = null;

    /**
     * @param 'admin'|'organizer'  $type
     * @param array<string, mixed> $account
     */
    public static function set(string $type, array $account, int $tokenId): void
    {
        self::$type    = $type;
        self::$account = $account;
        self::$tokenId = $tokenId;
    }

    public static function clear(): void
    {
        self::$type = self::$account = self::$tokenId = null;
    }

    public static function type(): ?string
    {
        return self::$type;
    }

    public static function id(): ?int
    {
        return self::$account === null ? null : (int) self::$account['id'];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function account(): ?array
    {
        return self::$account;
    }

    public static function tokenId(): ?int
    {
        return self::$tokenId;
    }

    public static function isAdmin(): bool
    {
        return self::$type === 'admin';
    }

    public static function isOrganizer(): bool
    {
        return self::$type === 'organizer';
    }
}
