<?php

namespace App\Libraries;

/**
 * Holds the kiosk session and event authenticated by KioskAuthFilter.
 */
final class KioskContext
{
    private static ?array $kiosk = null;
    private static ?array $event = null;

    /**
     * @param array<string, mixed> $kiosk
     * @param array<string, mixed> $event
     */
    public static function set(array $kiosk, array $event): void
    {
        self::$kiosk = $kiosk;
        self::$event = $event;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function kiosk(): ?array
    {
        return self::$kiosk;
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function event(): ?array
    {
        return self::$event;
    }
}
