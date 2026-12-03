<?php

/**
 * KITAKIT helper functions.
 * Load with helper('kitakit').
 */

if (! function_exists('kitakit_now')) {
    /**
     * Current time in the application timezone, formatted for MySQL DATETIME.
     */
    function kitakit_now(): string
    {
        return date('Y-m-d H:i:s');
    }
}

if (! function_exists('kitakit_datetime')) {
    /**
     * Normalises a date/time string from the frontend into "Y-m-d H:i:s".
     *
     * Accepts "2026-12-01 09:00", "2026-12-01T09:00" (datetime-local),
     * "2026-12-01 09:00:00" and ISO-8601 strings with an offset
     * (converted to the application timezone).
     *
     * Returns null for empty input and false when the value cannot be parsed.
     */
    function kitakit_datetime(mixed $value): string|false|null
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (! is_string($value)) {
            return false;
        }

        $value    = trim($value);
        $timezone = new DateTimeZone(date_default_timezone_get());
        $formats  = ['Y-m-d H:i:s', 'Y-m-d H:i', 'Y-m-d\TH:i', 'Y-m-d\TH:i:s', 'Y-m-d\TH:i:s.v'];

        foreach ($formats as $format) {
            $date = DateTimeImmutable::createFromFormat('!' . $format, $value, $timezone);
            if ($date !== false && $date->format($format) === $value) {
                return $date->format('Y-m-d H:i:s');
            }
        }

        // ISO-8601 with timezone offset, e.g. 2026-12-01T01:00:00.000Z
        if (preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/', $value)) {
            try {
                return (new DateTimeImmutable($value))->setTimezone($timezone)->format('Y-m-d H:i:s');
            } catch (Exception) {
                return false;
            }
        }

        return false;
    }
}

if (! function_exists('kitakit_random_token')) {
    /**
     * Cryptographically secure random token as lowercase hex (64 chars by default).
     */
    function kitakit_random_token(int $bytes = 32): string
    {
        return bin2hex(random_bytes($bytes));
    }
}

if (! function_exists('kitakit_hash_token')) {
    /**
     * SHA-256 hash used to store API and kiosk tokens.
     */
    function kitakit_hash_token(string $token): string
    {
        return hash('sha256', $token);
    }
}

if (! function_exists('kitakit_random_code')) {
    /**
     * Human-friendly random code without ambiguous characters (0/O, 1/I).
     */
    function kitakit_random_code(int $length = 8): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $max      = strlen($alphabet) - 1;
        $code     = '';

        for ($i = 0; $i < $length; $i++) {
            $code .= $alphabet[random_int(0, $max)];
        }

        return $code;
    }
}

if (! function_exists('kitakit_full_name')) {
    /**
     * "Juan P. Dela Cruz" from a participant row.
     *
     * @param array<string, mixed> $person
     */
    function kitakit_full_name(array $person, bool $middleInitial = true): string
    {
        $first  = trim((string) ($person['first_name'] ?? ''));
        $middle = trim((string) ($person['middle_name'] ?? ''));
        $last   = trim((string) ($person['last_name'] ?? ''));

        if ($middle !== '' && $middleInitial) {
            $middle = mb_strtoupper(mb_substr($middle, 0, 1)) . '.';
        }

        return trim(preg_replace('/\s+/', ' ', "{$first} {$middle} {$last}"));
    }
}

if (! function_exists('kitakit_frontend_link')) {
    function kitakit_frontend_link(
        string $pathSetting,
        string $token
    ): string {
        $config = config('Kitakit');

        if (trim((string) $config->{$pathSetting}) === '') {
            return '';
        }

        $request = service('request');

        $origin = rtrim($config->frontendUrl, '/');

        $proxyOrigin = $request->getHeaderLine(
            'X-Kitakit-Origin'
        );

        if (
            ENVIRONMENT === 'development' &&
            in_array(
                $request->getIPAddress(),
                ['127.0.0.1', '::1'],
                true
            ) &&
            filter_var($proxyOrigin, FILTER_VALIDATE_URL) &&
            preg_match(
                '#^http://(?:\d{1,3}\.){3}\d{1,3}:(5173|4173)$#',
                $proxyOrigin
            )
        ) {
            $origin = rtrim($proxyOrigin, '/');
        }

        $path = str_replace(
            '{token}',
            rawurlencode($token),
            (string) $config->{$pathSetting}
        );

        return $origin . '/' . ltrim($path, '/');
    }
}

if (! function_exists('kitakit_event_link')) {
    /**
     * Public frontend URL of an event page. Accepts the event row (supports {id} and {slug})
     * or just the slug.
     *
     * @param array<string, mixed>|string $event
     */
    function kitakit_event_link(array|string $event): string
    {
        /** @var Config\Kitakit $config */
        $config = config('Kitakit');
        $slug   = is_array($event) ? (string) ($event['slug'] ?? '') : $event;
        $id     = is_array($event) ? (string) ($event['id'] ?? '') : '';
        $path   = str_replace(['{slug}', '{id}'], [rawurlencode($slug), rawurlencode($id)], $config->eventLinkPath);

        return rtrim($config->frontendUrl, '/') . '/' . ltrim($path, '/');
    }
}

if (! function_exists('kitakit_event_end')) {
    /**
     * End time of an event; events without end_date run until the end of their start day.
     *
     * @param array<string, mixed> $event
     */
    function kitakit_event_end(array $event): string
    {
        if (! empty($event['end_date'])) {
            return (string) $event['end_date'];
        }

        return date('Y-m-d 23:59:59', strtotime((string) $event['event_date']));
    }
}

if (! function_exists('kitakit_event_venue')) {
    /**
     * Display venue: "Sample Events Center, Cebu City" from venue_name + location.
     *
     * @param array<string, mixed> $event
     */
    function kitakit_event_venue(array $event): string
    {
        $parts = [];
        foreach (['venue_name', 'location'] as $field) {
            $value = trim((string) ($event[$field] ?? ''));
            if ($value !== '' && ! in_array(mb_strtolower($value), array_map('mb_strtolower', $parts), true)) {
                $parts[] = $value;
            }
        }

        return implode(', ', $parts);
    }
}

if (! function_exists('kitakit_money')) {
    function kitakit_money(mixed $amount): string
    {
        return config('Kitakit')->currency . ' ' . number_format((float) $amount, 2);
    }
}

if (! function_exists('kitakit_format_datetime')) {
    /**
     * "Dec 1, 2026 9:00 AM" for emails and generated documents.
     */
    function kitakit_format_datetime(?string $value, string $format = 'M j, Y g:i A'): string
    {
        if ($value === null || $value === '') {
            return '';
        }

        $time = strtotime($value);

        return $time === false ? $value : date($format, $time);
    }
}

if (! function_exists('kitakit_bool')) {
    /**
     * Interprets "1", "true", "on", "yes", true and 1 as true.
     */
    function kitakit_bool(mixed $value): bool
    {
        return filter_var($value, FILTER_VALIDATE_BOOLEAN);
    }
}
