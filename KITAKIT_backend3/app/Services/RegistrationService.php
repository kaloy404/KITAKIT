<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Libraries\Transaction;
use App\Models\EventModel;
use App\Models\ParticipantModel;
use App\Models\RegistrationModel;
use CodeIgniter\Database\BaseConnection;
use Throwable;

/**
 * Registration workflow: capacity-safe sign-up, confirmation and cancellation.
 *
 * A "bundle" is ['registration' => row, 'participant' => row, 'event' => row].
 */
class RegistrationService
{
    private RegistrationModel $registrations;

    public function __construct()
    {
        helper('kitakit');
        $this->registrations = new RegistrationModel();
    }

    /**
     * Validation rules for participant details.
     *
     * @return array<string, string|list<string>>
     */
    public static function participantRules(bool $partial = false, bool $withEmail = true): array
    {
        $required = $partial ? 'if_exist|required' : 'required';

        $rules = [
            'first_name'     => "{$required}|string|max_length[100]",
            'middle_name'    => 'permit_empty|string|max_length[100]',
            'last_name'      => "{$required}|string|max_length[100]",
            'email'          => "{$required}|valid_email|max_length[255]",
            'contact_number' => ['permit_empty', 'max_length[20]', 'regex_match[/^[0-9+()\-\s]{7,20}$/]'],
            'organization'   => 'permit_empty|string|max_length[150]',
            'position'       => 'permit_empty|string|max_length[100]',
        ];

        if (! $withEmail) {
            unset($rules['email']);
        }

        return $rules;
    }

    /**
     * Accepts the original form's single "full_name" field: when first_name/last_name are
     * missing, "Maria Clara Santos" becomes first_name "Maria Clara" + last_name "Santos".
     *
     * @param array<string, mixed> $input
     *
     * @return array<string, mixed>
     */
    public static function normalizePerson(array $input): array
    {
        $fullName = trim((string) ($input['full_name'] ?? ''));

        if ($fullName !== '' && trim((string) ($input['first_name'] ?? '')) === '' && trim((string) ($input['last_name'] ?? '')) === '') {
            $parts = preg_split('/\s+/', $fullName) ?: [];
            $input['last_name']  = count($parts) > 1 ? array_pop($parts) : '';
            $input['first_name'] = implode(' ', $parts);
            if ($input['last_name'] === '') {
                $input['last_name'] = $input['first_name'];
            }
        }
        unset($input['full_name']);

        return $input;
    }

    // ------------------------------------------------------------------
    // Lookups
    // ------------------------------------------------------------------

    /**
     * @return array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>}|null
     */
    public function bundle(int $registrationId): ?array
    {
        $registration = $this->registrations->find($registrationId);

        return $registration === null ? null : $this->expand($registration);
    }

    /**
     * @return array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>}|null
     */
    public function bundleByAccessToken(string $accessToken): ?array
    {
        $registration = $this->registrations->where('access_token', strtolower($accessToken))->first();

        return $registration === null ? null : $this->expand($registration);
    }

    /**
     * @param array<string, mixed> $registration
     *
     * @return array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>}|null
     */
    public function expand(array $registration): ?array
    {
        $participant = (new ParticipantModel())->find($registration['participant_id']);
        $event       = (new EventModel())->withDeleted()->find($registration['event_id']);

        if ($participant === null || $event === null) {
            return null;
        }

        return ['registration' => $registration, 'participant' => $participant, 'event' => $event];
    }

    /**
     * Pending + confirmed registrations (these occupy capacity).
     */
    public function activeCount(int $eventId): int
    {
        return $this->registrations->where('event_id', $eventId)
            ->whereIn('status', ['pending', 'confirmed'])
            ->countAllResults();
    }

    /**
     * @param array<string, mixed> $event
     */
    public function remainingSlots(array $event): ?int
    {
        if ($event['capacity'] === null || $event['capacity'] === '') {
            return null;
        }

        return max(0, (int) $event['capacity'] - $this->activeCount((int) $event['id']));
    }

    /**
     * Why registration is closed, or null when it is open.
     *
     * @param array<string, mixed> $event
     */
    public function closedReason(array $event): ?string
    {
        $now = time();

        return match (true) {
            ! empty($event['deleted_at']), $event['status'] === 'draft' => 'This event is not open for registration.',
            $event['status'] === 'cancelled'                             => 'This event has been cancelled.',
            $event['status'] === 'completed'                             => 'This event has already ended.',
            ! empty($event['suspended_at'])                              => 'This event has been suspended by the KITAKIT administrator.',
            ! (new PlatformSettings())->enabled('attendeeRegistration')  => 'Registration is temporarily closed on KITAKIT.',
            ! empty($event['registration_opens_at']) && strtotime($event['registration_opens_at']) > $now
                => 'Registration opens on ' . kitakit_format_datetime($event['registration_opens_at']) . '.',
            ! empty($event['registration_deadline']) && strtotime($event['registration_deadline']) < $now
                => 'The registration deadline has passed.',
            strtotime(kitakit_event_end($event)) < $now                  => 'This event has already ended.',
            default                                                      => null,
        };
    }

    // ------------------------------------------------------------------
    // Registration
    // ------------------------------------------------------------------

    /**
     * Registers a participant for an event.
     *
     * Options:
     *   - by_organizer (bool): skip the registration window checks (still enforces capacity)
     *   - confirm      (bool): confirm immediately even for paid events
     *   - notify       (bool): send the confirmation email (default true)
     *
     * @param array<string, mixed> $event
     * @param array<string, mixed> $person first_name, middle_name, last_name, email, contact_number, organization, position
     * @param array<string, bool>  $options
     *
     * @return array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>}
     */
    public function register(array $event, array $person, string $source = 'link', array $options = []): array
    {
        $byOrganizer = (bool) ($options['by_organizer'] ?? false);
        $notify      = (bool) ($options['notify'] ?? true);

        if (! $byOrganizer && ($reason = $this->closedReason($event)) !== null) {
            throw ApiException::unprocessable($reason);
        }
        if ($byOrganizer && in_array($event['status'], ['cancelled', 'completed'], true)) {
            throw ApiException::unprocessable('Registrations cannot be added to a ' . $event['status'] . ' event.');
        }

        $confirmNow = $event['registration_type'] === 'free' || (bool) ($options['confirm'] ?? false);
        $email      = strtolower(trim((string) $person['email']));

        $result = Transaction::run(function (BaseConnection $db) use ($event, $person, $email, $source, $confirmNow): array {
            $locked = $this->lockEvent($db, (int) $event['id']);

            $participants = new ParticipantModel();
            $participant  = $participants->where('email', $email)->first();

            if ($participant === null) {
                $participantId = (int) $participants->insert([
                    'first_name'     => trim((string) $person['first_name']),
                    'middle_name'    => $this->nullable($person['middle_name'] ?? null),
                    'last_name'      => trim((string) $person['last_name']),
                    'email'          => $email,
                    'contact_number' => $this->nullable($person['contact_number'] ?? null),
                    'organization'   => $this->nullable($person['organization'] ?? null),
                    'position'       => $this->nullable($person['position'] ?? null),
                ], true);
            } else {
                // Never overwrite an existing profile from an unauthenticated form; only fill blanks.
                $participantId = (int) $participant['id'];
                $fill = [];
                foreach (['middle_name', 'contact_number', 'organization', 'position'] as $field) {
                    if (empty($participant[$field]) && ($value = $this->nullable($person[$field] ?? null)) !== null) {
                        $fill[$field] = $value;
                    }
                }
                if ($fill !== []) {
                    $participants->update($participantId, $fill);
                }
            }

            $existing = $this->registrations
                ->where('event_id', $event['id'])
                ->where('participant_id', $participantId)
                ->first();

            if ($existing !== null && $existing['status'] !== 'cancelled') {
                return ['duplicate' => (int) $existing['id']];
            }

            $this->assertCapacity($locked);

            $now = kitakit_now();
            $row = [
                'event_id'            => $event['id'],
                'participant_id'      => $participantId,
                'registration_code'   => $this->uniqueCode(),
                'qr_token'            => kitakit_random_token(),
                'access_token'        => kitakit_random_token(),
                'source'              => in_array($source, ['link', 'qr'], true) ? $source : 'link',
                'status'              => $confirmNow ? 'confirmed' : 'pending',
                'confirmed_at'        => $confirmNow ? $now : null,
                'cancelled_at'        => null,
                'cancelled_by'        => null,
                'cancellation_reason' => null,
            ];

            if ($existing !== null) {
                // Re-registering after a cancellation re-activates the same row with fresh tokens.
                $this->registrations->update($existing['id'], $row);

                return ['id' => (int) $existing['id']];
            }

            return ['id' => (int) $this->registrations->insert($row, true)];
        });

        if (isset($result['duplicate'])) {
            $bundle = $this->bundle($result['duplicate']);
            if ($notify && $bundle !== null && ! $byOrganizer) {
                $this->safely(fn () => (new NotificationService())->registrationReceived($bundle));
            }

            throw ApiException::conflict($byOrganizer
                ? 'This participant is already registered for this event.'
                : 'This email is already registered for this event. We have re-sent the registration link to your inbox.');
        }

        $bundle = $this->bundle($result['id']);

        if ($bundle['registration']['status'] === 'confirmed') {
            $this->safely(fn () => (new EventPassService())->generate($bundle));
        }
        if ($notify) {
            $this->safely(fn () => (new NotificationService())->registrationReceived($bundle));
        }

        return $bundle;
    }

    /**
     * Confirms a pending or cancelled registration (capacity is re-checked for cancelled ones).
     *
     * @param array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>} $bundle
     *
     * @return array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>}
     */
    public function confirm(array $bundle, bool $notify = true): array
    {
        $registration = $bundle['registration'];
        if ($registration['status'] === 'confirmed') {
            return $bundle;
        }
        if (in_array($bundle['event']['status'], ['cancelled', 'completed'], true)) {
            throw ApiException::unprocessable('Registrations of a ' . $bundle['event']['status'] . ' event cannot be confirmed.');
        }

        Transaction::run(function (BaseConnection $db) use ($registration): void {
            $locked = $this->lockEvent($db, (int) $registration['event_id']);
            if ($registration['status'] === 'cancelled') {
                $this->assertCapacity($locked);
            }

            $this->registrations->update($registration['id'], [
                'status'              => 'confirmed',
                'confirmed_at'        => kitakit_now(),
                'cancelled_at'        => null,
                'cancelled_by'        => null,
                'cancellation_reason' => null,
            ]);
        });

        $bundle = $this->bundle((int) $registration['id']);
        $this->safely(fn () => (new EventPassService())->generate($bundle));

        if ($notify) {
            $this->safely(fn () => (new NotificationService())->passEmail($bundle));
        }

        return $bundle;
    }

    /**
     * @param array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>} $bundle
     *
     * @return array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>}
     */
    public function cancel(array $bundle, ?int $organizerId, ?string $reason): array
    {
        if ($bundle['registration']['status'] === 'cancelled') {
            throw ApiException::conflict('This registration is already cancelled.');
        }

        $this->registrations->update($bundle['registration']['id'], [
            'status'              => 'cancelled',
            'cancelled_at'        => kitakit_now(),
            'cancelled_by'        => $organizerId,
            'cancellation_reason' => $this->nullable($reason),
        ]);

        return $this->bundle((int) $bundle['registration']['id']);
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    /**
     * Locks the event row so concurrent registrations cannot exceed capacity.
     *
     * @return array<string, mixed>
     */
    private function lockEvent(BaseConnection $db, int $eventId): array
    {
        $sql = 'SELECT id, capacity FROM ' . $db->prefixTable('events') . ' WHERE id = ? AND deleted_at IS NULL';
        if ($db->DBDriver === 'MySQLi') {
            $sql .= ' FOR UPDATE'; // row lock (MySQL); SQLite already serialises writers
        }

        $row = $db->query($sql, [$eventId])->getRowArray();

        if ($row === null) {
            throw ApiException::notFound('Event');
        }

        return $row;
    }

    /**
     * @param array<string, mixed> $lockedEvent
     */
    private function assertCapacity(array $lockedEvent): void
    {
        if ($lockedEvent['capacity'] === null) {
            return;
        }

        if ($this->activeCount((int) $lockedEvent['id']) >= (int) $lockedEvent['capacity']) {
            throw ApiException::conflict('Sorry, this event is already full.');
        }
    }

    private function uniqueCode(): string
    {
        $prefix = strtoupper(config('Kitakit')->registrationCodePrefix);

        for ($i = 0; $i < 10; $i++) {
            $code = $prefix . '-' . kitakit_random_code(8);
            if ($this->registrations->where('registration_code', $code)->countAllResults() === 0) {
                return $code;
            }
        }

        throw new \RuntimeException('Unable to generate a unique registration code.');
    }

    private function nullable(mixed $value): ?string
    {
        $value = is_string($value) ? trim($value) : $value;

        return $value === null || $value === '' ? null : (string) $value;
    }

    /**
     * Side effects (emails, pass files) must never undo a completed registration.
     */
    private function safely(callable $callback): void
    {
        try {
            $callback();
        } catch (Throwable $e) {
            log_message('error', 'Registration side effect failed: {message}', ['message' => $e->getMessage()]);
        }
    }
}
