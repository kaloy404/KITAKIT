<?php

namespace App\Services;

use App\Exceptions\ApiException;

/**
 * Platform-wide switches managed in Admin -> Settings (table platform_settings).
 *
 *  organizerRegistration  new organizer sign-ups          (AuthController::organizerRegister)
 *  attendeeRegistration   participant registrations       (RegistrationService::closedReason)
 *  eventPublication       publishing new events           (EventService::assertPublishable)
 *  accountNotifications   organizer notices in the admin top bar (React only)
 *  timezone               time zone of the audit log      (React only)
 */
class PlatformSettings
{
    public const DEFAULTS = [
        'organizerRegistration' => true,
        'attendeeRegistration'  => true,
        'eventPublication'      => true,
        'accountNotifications'  => true,
        'timezone'              => 'Asia/Manila',
    ];

    public const TIMEZONES = ['Asia/Manila', 'Asia/Singapore', 'Asia/Tokyo', 'UTC'];

    /** @var array<string, bool|string>|null */
    private static ?array $cache = null;

    /**
     * @return array<string, bool|string>
     */
    public function all(): array
    {
        if (self::$cache !== null) {
            return self::$cache;
        }

        $settings = self::DEFAULTS;
        $db       = db_connect();

        if ($db->tableExists('platform_settings')) {
            foreach ($db->table('platform_settings')->get()->getResultArray() as $row) {
                if (! array_key_exists($row['name'], $settings)) {
                    continue;
                }
                $settings[$row['name']] = is_bool(self::DEFAULTS[$row['name']])
                    ? $row['value'] === '1'
                    : (string) $row['value'];
            }
        }

        // The .env switch still turns organizer sign-up off for the whole installation.
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');
        if (! $config->allowOrganizerSignup) {
            $settings['organizerRegistration'] = false;
        }

        return self::$cache = $settings;
    }

    public function get(string $name): bool|string
    {
        return $this->all()[$name] ?? self::DEFAULTS[$name];
    }

    public function enabled(string $name): bool
    {
        return $this->get($name) === true;
    }

    /**
     * Saves the given settings and returns the names that changed.
     *
     * @param array<string, mixed> $input
     *
     * @return list<string>
     */
    public function save(array $input): array
    {
        helper('kitakit');
        $current = $this->all();
        $changes = [];
        $errors  = [];

        foreach (self::DEFAULTS as $name => $default) {
            if (! array_key_exists($name, $input)) {
                continue;
            }
            $value = $input[$name];

            if (is_bool($default)) {
                if (! is_bool($value) && ! in_array($value, [0, 1, '0', '1', 'true', 'false'], true)) {
                    $errors[$name] = 'Use true or false.';

                    continue;
                }
                $value = filter_var($value, FILTER_VALIDATE_BOOLEAN);
            } else {
                $value = trim((string) $value);
                if ($name === 'timezone' && ! in_array($value, self::TIMEZONES, true)) {
                    $errors[$name] = 'Choose one of: ' . implode(', ', self::TIMEZONES) . '.';

                    continue;
                }
            }

            if ($current[$name] !== $value) {
                $changes[$name] = $value;
            }
        }

        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        $db = db_connect();
        foreach ($changes as $name => $value) {
            $row = ['value' => is_bool($value) ? ($value ? '1' : '0') : $value, 'updated_at' => kitakit_now()];
            if ($db->table('platform_settings')->where('name', $name)->countAllResults() > 0) {
                $db->table('platform_settings')->where('name', $name)->update($row);
            } else {
                $db->table('platform_settings')->insert($row + ['name' => $name]);
            }
        }

        self::$cache = null;

        return array_keys($changes);
    }
}
