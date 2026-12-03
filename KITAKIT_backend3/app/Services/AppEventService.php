<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Libraries\SignedUrl;
use App\Models\AttendanceRecordModel;
use App\Models\CheckinWindowModel;
use App\Models\EventModel;
use App\Models\EventSessionModel;
use App\Models\PassTemplateModel;
use App\Models\RegistrationModel;
use App\Models\ParticipantModel;
use App\Libraries\Transaction;

/**
 * Translates between the React frontend's data shapes and the backend tables.
 *
 * Inbound : the event wizard payload (name, startDate, startTime, venue, posterUrl as a data URL,
 *           registrationFields, payment, sessions, attendance, digitalPass, ...) is mapped onto
 *           events, event_sessions, checkin_windows and pass_templates. Settings without a column
 *           are kept in events.app_settings (JSON) so drafts reopen exactly as they were saved.
 * Outbound: events and registrations are returned in the shapes the pages already read
 *           (id, name, date, venue, status "Draft"/"Published", registered, checkedIn, activity, ...).
 */
class AppEventService
{
    public const CHECKIN_LABEL = 'Event check-in';

    private const STATUS_LABELS = [
        'draft'     => 'Draft',
        'published' => 'Published',
        'completed' => 'Completed',
        'cancelled' => 'Cancelled',
    ];

    /** Image types accepted from the wizard's file pickers (they send data URLs). */
    private const IMAGE_TYPES = [
        IMAGETYPE_JPEG => 'jpg',
        IMAGETYPE_PNG  => 'png',
        IMAGETYPE_WEBP => 'webp',
    ];

    private FileStorage $storage;

    public function __construct()
    {
        helper(['kitakit', 'url', 'text']);
        $this->storage = new FileStorage();
    }

    // ==================================================================
    // Inbound: save the wizard payload
    // ==================================================================

    /**
     * Creates or updates an event from the wizard payload.
     *
     * @param array<string, mixed>      $payload  CreateEvent buildPayload()
     * @param string                    $status   "draft" or "published"
     * @param array<string, mixed>|null $existing current row when updating
     *
     * @return array<string, mixed> the saved events row
     */
    public function save(
    array $payload,
    string $status,
    int $organizerId,
    ?array $existing
): array {
    $events = new EventService();

    // Drafts and published (upcoming or ongoing) events can be edited.
    // Cancelled and completed events are read-only.
    if ($existing !== null) {
        $events->assertEditable($existing);
    }

    // A published event stays published: saving it applies the changes
    // to the live event (it is never silently turned back into a draft).
    $wasPublished = $existing !== null && $existing['status'] === 'published';
    $publish      = $status === 'published' || $wasPublished;

    $settings = $this->settingsFrom($payload);

    $columns = $this->columnsFrom(
        $payload,
        $settings,
        $existing
    );

    if ($publish) {
        $this->assertReadyToPublish(
            $payload,
            $settings,
            $wasPublished ? $existing : null
        );

        $columns = $events->prepare(
            $columns,
            $existing
        );

        // Already-live events may be running or past their start;
        // only new publications must still lie in the future.
        $events->assertPublishable(
            array_merge(
                $existing ?? [],
                $columns
            ),
            ! $wasPublished
        );
    } else {
        $columns = $this->lenientDraft($columns);
    }

    $poster = $this->incomingImage(
        $payload['posterUrl'] ?? null
    );

    $template = $this->incomingImage(
        $payload['digitalPass']['template'] ?? null
    );

    $posterFile = null;
    $templateFile = null;
    $obsoleteFiles = [];

    $model = new EventModel();

    try {
        if ($poster['bytes'] !== null) {
            $posterFile = $this->storeImage(
                $poster,
                'events',
                'posterUrl'
            );
        }

        if ($template['bytes'] !== null) {
            $templateFile = $this->storeImage(
                $template,
                'templates/passes',
                'digitalPass.template',
                true
            );
        }

        $saved = Transaction::run(function () use (
            $model,
            $columns,
            $settings,
            $existing,
            $organizerId,
            $publish,
            $wasPublished,
            $events,
            $posterFile,
            $poster,
            $templateFile,
            $template,
            &$obsoleteFiles
        ): array {
            $row = $columns + [
                'app_settings' => json_encode(
                    $settings,
                    JSON_UNESCAPED_UNICODE |
                    JSON_UNESCAPED_SLASHES |
                    JSON_THROW_ON_ERROR
                ),
            ];

            if ($posterFile !== null) {
                $row['image'] = basename(
                    $posterFile['path']
                );
            } elseif ($poster['clear']) {
                $row['image'] = null;
            }

            if ($existing === null) {
                $row += [
                    'organizer_id' => $organizerId,
                    'slug' => $events->uniqueSlug(
                        (string) $row['title']
                    ),
                    'status' => 'draft',
                ];

                $insertId = $model->insert($row, true);

if ($insertId === false || (int) $insertId < 1) {
    // Capture the database error before the transaction rolls back.
    $databaseError = db_connect()->error();
    $validationErrors = $model->errors();

    if (!empty($validationErrors)) {
        throw ApiException::validation(
            $validationErrors,
            'Please correct the event details.'
        );
    }

    $details = sprintf(
        'Event insert failed. Database error %s: %s',
        $databaseError['code'] ?? 'unknown',
        $databaseError['message'] ?? 'No database error was returned.'
    );

    log_message('error', $details);

    throw new \RuntimeException(
        ENVIRONMENT === 'development'
            ? $details
            : 'The event could not be saved.'
    );
}

$id = (int) $insertId;
            } else {
                $id = (int) $existing['id'];

                // Drafts follow their title; a published event keeps its link.
                if (
                    $existing['status'] === 'draft' &&
                    $existing['title'] !==
                    $row['title']
                ) {
                    $row['slug'] =
                        $events->uniqueSlug(
                            (string) $row['title'],
                            $id
                        );
                }

                if (!$model->update($id, $row)) {
                    throw new \RuntimeException(
                        'The event could not be updated.'
                    );
                }
            }

            // Save all related records before committing.
            // Sessions are updated in place so their ids (and anything
            // linked to them) survive edits of a published event.
            $syncedSessions = $this->syncSessions(
                $id,
                $settings['sessions']
            );

            if ($syncedSessions !== $settings['sessions']) {
                $settings['sessions'] = $syncedSessions;

                $model->update($id, [
                    'app_settings' => json_encode(
                        $settings,
                        JSON_UNESCAPED_UNICODE |
                        JSON_UNESCAPED_SLASHES |
                        JSON_THROW_ON_ERROR
                    ),
                ]);
            }

            $this->syncCheckinWindow(
                $id,
                $settings
            );

            $oldTemplate = $this->syncPassTemplate(
                $id,
                $settings['digitalPass'],
                $templateFile,
                $template['clear']
            );

            if ($oldTemplate !== null) {
                $obsoleteFiles[] = $oldTemplate;
            }

            if ($publish && ! $wasPublished) {
                $published = $model->update(
                    $id,
                    [
                        'status' => 'published',
                        'published_at' => kitakit_now(),
                    ]
                );

                if (!$published) {
                    throw new \RuntimeException(
                        'The event could not be published.'
                    );
                }
            }

            $saved = $model->find($id);

            if ($saved === null) {
                throw new \RuntimeException(
                    'The saved event could not be loaded.'
                );
            }

            return $saved;
        });
    } catch (\Throwable $error) {
        // The database transaction rolled back.
        // Remove only the newly uploaded files.
        $this->removeUnusedEventFiles([
            $posterFile['path'] ?? null,
            $templateFile['path'] ?? null,
        ]);

        throw $error;
    }

    if (
        $existing !== null &&
        ($posterFile !== null || $poster['clear']) &&
        !empty($existing['image'])
    ) {
        $obsoleteFiles[] =
            str_contains($existing['image'], '/')
                ? $existing['image']
                : 'uploads/events/' .
                    $existing['image'];
    }

    // Delete replaced files only after a successful save.
    $this->removeUnusedEventFiles($obsoleteFiles);

    return $saved;
}

private function removeUnusedEventFiles(
    array $paths
): void {
    foreach (
        array_unique(array_filter($paths))
        as $path
    ) {
        try {
            $this->storage->delete($path);
        } catch (\Throwable) {
            log_message(
                'error',
                'An unused event image could not be removed.'
            );
        }
    }
}

    /**
     * The wizard settings that have no column of their own, kept as JSON.
     *
     * @param array<string, mixed> $payload
     *
     * @return array<string, mixed>
     */
    private function settingsFrom(array $payload): array
    {
        $fields = [];
        foreach ((array) ($payload['registrationFields'] ?? []) as $field) {
            if (! is_array($field) || trim((string) ($field['id'] ?? '')) === '') {
                continue;
            }
            $fields[] = [
                'id'       => mb_substr((string) $field['id'], 0, 60),
                'label'    => mb_substr(trim((string) ($field['label'] ?? '')), 0, 120),
                'type'     => mb_substr((string) ($field['type'] ?? 'text'), 0, 20),
                'required' => (bool) ($field['required'] ?? false),
            ];
        }

        $payment = null;
        if (is_array($payload['payment'] ?? null)) {
            $p       = $payload['payment'];
            $payment = [
                'amount'        => is_numeric($p['amount'] ?? null) ? (float) $p['amount'] : 0,
                'currency'      => (string) ($p['currency'] ?? 'PHP'),
                'method'        => mb_substr((string) ($p['method'] ?? ''), 0, 60),
                'accountName'   => mb_substr((string) ($p['accountName'] ?? ''), 0, 150),
                'accountNumber' => mb_substr((string) ($p['accountNumber'] ?? ''), 0, 150),
                'instructions'  => mb_substr((string) ($p['instructions'] ?? ''), 0, 4000),
                'requireProof'  => (bool) ($p['requireProof'] ?? true),
            ];
        }

        $sessions = [];
        foreach ((array) ($payload['sessions'] ?? []) as $session) {
            if (! is_array($session)) {
                continue;
            }
            $sessions[] = [
                'id'      => mb_substr((string) ($session['id'] ?? bin2hex(random_bytes(6))), 0, 60),
                'name'    => mb_substr(trim((string) ($session['name'] ?? '')), 0, 200),
                'start'   => (string) ($session['start'] ?? ''),
                'end'     => (string) ($session['end'] ?? ''),
                'speaker' => mb_substr(trim((string) ($session['speaker'] ?? '')), 0, 150),
            ];
        }

        $pass = is_array($payload['digitalPass'] ?? null) ? $payload['digitalPass'] : [];

        return [
            'startDate'            => (string) ($payload['startDate'] ?? ''),
            'startTime'            => (string) ($payload['startTime'] ?? ''),
            'endDate'              => (string) ($payload['endDate'] ?? ''),
            'endTime'              => (string) ($payload['endTime'] ?? ''),
            'registrationDeadline' => (string) ($payload['registrationDeadline'] ?? ''),
            'timeZone'             => (string) ($payload['timeZone'] ?? config('App')->appTimezone),
            'registrationFields'   => $fields,
            'payment'              => $payment,
            'sessions'             => $sessions,
            'attendance'           => [
                'checkInStart' => (string) ($payload['attendance']['checkInStart'] ?? ''),
                'checkInEnd'   => (string) ($payload['attendance']['checkInEnd'] ?? ''),
            ],
            'digitalPass' => [
                'label'        => mb_substr(trim((string) ($pass['label'] ?? 'Event Pass')), 0, 100) ?: 'Event Pass',
                'namePosition' => $this->position($pass['namePosition'] ?? null, ['x' => 50, 'y' => 42, 'size' => 5]),
                'qrPosition'   => $this->position($pass['qrPosition'] ?? null, ['x' => 50, 'y' => 72, 'size' => 27]),
            ],
        ];
    }

    /**
     * @param array<string, mixed>      $payload
     * @param array<string, mixed>      $settings
     * @param array<string, mixed>|null $existing
     *
     * @return array<string, mixed>
     */
    private function columnsFrom(array $payload, array $settings, ?array $existing): array
    {
        $title = trim((string) ($payload['name'] ?? $payload['title'] ?? ''));
        if ($title === '') {
            throw ApiException::validation(['name' => 'An event name is required.']);
        }

        $start    = $this->localDateTime($settings['startDate'], $settings['startTime']);
        $end      = $this->localDateTime($settings['endDate'], $settings['endTime']);
        $deadline = $this->localDateTime($settings['registrationDeadline']);
        $type     = strtolower((string) ($payload['type'] ?? 'free')) === 'paid' ? 'paid' : 'free';
        $capacity = (int) ($payload['capacity'] ?? 0);
        $payment  = $settings['payment'];

        $instructions = null;
        if ($type === 'paid' && $payment !== null) {
            $lines = array_filter([
                $payment['method'] !== '' ? 'Payment method: ' . $payment['method'] : null,
                $payment['accountName'] !== '' ? 'Account name: ' . $payment['accountName'] : null,
                $payment['accountNumber'] !== '' ? 'Account details: ' . $payment['accountNumber'] : null,
                $payment['instructions'] !== '' ? $payment['instructions'] : null,
            ]);
            $instructions = $lines !== [] ? implode("\n", $lines) : null;
        }

        return [
            'title'                 => mb_substr($title, 0, 200),
            'description'           => trim((string) ($payload['description'] ?? '')) ?: null,
            'category'              => mb_substr(trim((string) ($payload['category'] ?? '')), 0, 100) ?: null,
            'location'              => mb_substr(trim((string) ($payload['venue'] ?? '')), 0, 255) ?: 'To be announced',
            'event_date'            => $start ?? ($existing['event_date'] ?? date('Y-m-d 09:00:00', strtotime('+30 days'))),
            'end_date'              => $end,
            'registration_deadline' => $deadline,
            'capacity'              => $capacity > 0 ? $capacity : null,
            'registration_type'     => $type,
            'registration_fee'      => $type === 'paid' && $payment !== null && $payment['amount'] > 0 ? $payment['amount'] : null,
            'payment_instructions'  => $instructions,
            'pass_label'            => $settings['digitalPass']['label'],
        ];
    }

    /**
     * Drafts may be incomplete: drop values that contradict each other instead of failing.
     *
     * @param array<string, mixed> $columns
     *
     * @return array<string, mixed>
     */
    private function lenientDraft(array $columns): array
    {
        $start = strtotime((string) $columns['event_date']);
        if ($columns['end_date'] !== null && strtotime($columns['end_date']) <= $start) {
            $columns['end_date'] = null;
        }
        if ($columns['end_date'] === null) {
            $columns['end_date'] = date('Y-m-d 23:59:59', $start);
        }
        if ($columns['registration_deadline'] !== null && strtotime($columns['registration_deadline']) > strtotime($columns['end_date'])) {
            $columns['registration_deadline'] = null;
        }

        return $columns;
    }

    /**
     * The same checks the wizard runs before publishing, enforced on the server too.
     *
     * @param array<string, mixed>      $payload
     * @param array<string, mixed>      $settings
     * @param array<string, mixed>|null $live     the stored row when the event is already published
     */
    private function assertReadyToPublish(array $payload, array $settings, ?array $live = null): void
    {
        $errors = [];
        $start  = $this->localDateTime($settings['startDate'], $settings['startTime']);
        $end    = $this->localDateTime($settings['endDate'], $settings['endTime']);

        // A live event may already be running; only a new or moved start must be in the future.
        $startMoved = $live === null
            || $start === null
            || strtotime($start) !== strtotime((string) $live['event_date']);

        if ($start === null || $end === null) {
            $errors['startDate'] = 'Set the event start and end date and time.';
        } elseif ($startMoved && strtotime($start) <= time()) {
            $errors['startDate'] = $live === null
                ? 'The event must start in the future to be published.'
                : 'A new start date and time must be in the future.';
        }
        if ($this->localDateTime($settings['registrationDeadline']) === null) {
            $errors['registrationDeadline'] = 'Set the registration deadline.';
        }
        if ((int) ($payload['capacity'] ?? 0) < 1) {
            $errors['capacity'] = 'Enter a valid participant capacity.';
        }
        $open  = $this->localDateTime($settings['attendance']['checkInStart']);
        $close = $this->localDateTime($settings['attendance']['checkInEnd']);
        if ($open === null || $close === null || strtotime($close) <= strtotime($open)) {
            $errors['checkInStart'] = 'Set a check-in opening and closing time.';
        }

        if ($errors !== []) {
            throw ApiException::validation($errors, 'This event is not ready to publish.');
        }
    }

    /**
     * Brings event_sessions in line with the wizard's agenda.
     *
     * Sessions the wizard received from the server carry the id "session-{rowId}" and are
     * updated in place; new ones are inserted and missing ones removed. Returns the agenda
     * with every stored session renamed to its "session-{rowId}" id, so the next save
     * (also of a published event) updates the same rows.
     *
     * @param list<array<string, string>> $sessions
     *
     * @return list<array<string, string>>
     */
    private function syncSessions(int $eventId, array $sessions): array
    {
        $model   = new EventSessionModel();
        $current = [];
        foreach ($model->where('event_id', $eventId)->findAll() as $row) {
            $current[(int) $row['id']] = $row;
        }

        $kept   = [];
        $result = [];

        foreach (array_values($sessions) as $index => $session) {
            $start = $this->localDateTime($session['start']);
            $end   = $this->localDateTime($session['end']);
            if ($session['name'] === '' || $start === null || $end === null || $end <= $start) {
                $result[] = $session; // incomplete draft session: kept in the settings only

                continue;
            }

            $row = [
                'title'      => $session['name'],
                'speaker'    => $session['speaker'] !== '' ? $session['speaker'] : null,
                'starts_at'  => $start,
                'ends_at'    => $end,
                'sort_order' => $index,
            ];

            $rowId = null;
            if (preg_match('/^session-(\d+)$/', (string) $session['id'], $match) === 1
                && isset($current[(int) $match[1]]) && ! isset($kept[(int) $match[1]])) {
                $rowId = (int) $match[1];
                $model->update($rowId, $row);
            } else {
                $rowId = (int) $model->insert($row + ['event_id' => $eventId], true);
            }

            $kept[$rowId]  = true;
            $session['id'] = 'session-' . $rowId;
            $result[]      = $session;
        }

        $removed = array_diff(array_keys($current), array_keys($kept));
        if ($removed !== []) {
            $model->whereIn('id', array_values($removed))->delete();
        }

        return $result;
    }

    /**
     * Keeps one "Event check-in" window in line with attendance.checkInStart / checkInEnd.
     *
     * @param array<string, mixed> $settings
     */
    private function syncCheckinWindow(int $eventId, array $settings): void
    {
        $windows = new CheckinWindowModel();
        $open    = $this->localDateTime($settings['attendance']['checkInStart']);
        $close   = $this->localDateTime($settings['attendance']['checkInEnd']);
        $window  = $windows->where('event_id', $eventId)->where('label', self::CHECKIN_LABEL)->first();

        if ($open === null || $close === null || $close <= $open) {
            $used = $window !== null && (new AttendanceRecordModel())->where('checkin_window_id', $window['id'])->countAllResults() > 0;
            if ($window !== null && ! $used) {
                $windows->delete($window['id']);
            }

            return;
        }

        $row = ['opens_at' => $open, 'closes_at' => $close, 'counts_for_certificate' => 1];
        if ($window === null) {
            $windows->insert($row + ['event_id' => $eventId, 'label' => self::CHECKIN_LABEL]);
        } else {
            $windows->update($window['id'], $row);
        }
    }

    /**
     * Saves the pass background and converts the editor's percentages to the pixel layout
     * the server uses for the PNG pass attached to confirmation e-mails.
     *
     * @param array<string, mixed>                                      $pass
     * @param array{path: string, width: int, height: int}|null         $file
     */
    private function syncPassTemplate(
    int $eventId,
    array $pass,
    ?array $file,
    bool $clear
): ?string {
    $model = new PassTemplateModel();

    $existing = $model
        ->where('event_id', $eventId)
        ->first();

    if ($clear && $existing !== null) {
        if (!$model->delete($existing['id'])) {
            throw new \RuntimeException(
                'The old pass template could not be removed.'
            );
        }

        // The caller deletes this file after committing.
        return $existing['image_path'];
    }

    if ($file === null && $existing === null) {
        return null;
    }

    $width = (int) (
        $file['width'] ??
        $existing['image_width']
    );

    $height = (int) (
        $file['height'] ??
        $existing['image_height']
    );

    $name = $pass['namePosition'];
    $qr = $pass['qrPosition'];

    $qrSize = (int) round(
        min(
            $width * $qr['size'] / 100,
            $height
        )
    );

    $row = [
        'name_x' => (int) round(
            $width * $name['x'] / 100
        ),
        'name_y' => (int) round(
            $height * $name['y'] / 100
        ),
        'name_font_size' => max(
            8,
            (int) round(
                $width * $name['size'] / 100
            )
        ),
        'name_max_width' => (int) round(
            $width * 0.9
        ),
        'name_font_color' => '#171717',
        'name_align' => 'center',
        'qr_size' => max(1, $qrSize),
        'qr_x' => (int) max(
            0,
            min(
                $width - $qrSize,
                round(
                    $width * $qr['x'] / 100 -
                    $qrSize / 2
                )
            )
        ),
        'qr_y' => (int) max(
            0,
            min(
                $height - $qrSize,
                round(
                    $height * $qr['y'] / 100 -
                    $qrSize / 2
                )
            )
        ),
    ];

    if ($file !== null) {
        $row += [
            'image_path' => $file['path'],
            'image_width' => $width,
            'image_height' => $height,
        ];
    }

    $ok = $existing === null
        ? $model->insert(
            $row + ['event_id' => $eventId]
        )
        : $model->update(
            $existing['id'],
            $row
        );

    if (!$ok) {
        throw new \RuntimeException(
            'The pass template could not be saved.'
        );
    }

    return $file !== null && $existing !== null
        ? $existing['image_path']
        : null;
}

    // ==================================================================
    // Outbound: events
    // ==================================================================

    /**
     * Event in the shape the organizer pages read.
     *
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed>
     */
    public function presentForOrganizer(array $event): array
    {
        $id    = (int) $event['id'];
        $shape = $this->baseShape($event);
        $stats = $this->counts($id);

        $shape['posterUrl']               = ! empty($event['image']) ? SignedUrl::make("api/app/events/{$id}/poster", 86400) : '';
        $shape['digitalPass']['template'] = $this->hasTemplate($id) ? SignedUrl::make("api/app/events/{$id}/pass-template", 86400) : '';

        return $shape + $stats + [
            'activity'          => $this->activity($id, 'created_at'),
            'confirmedActivity' => $this->activity($id, 'confirmed_at'),
            'promotionEnabled'  => $event['status'] !== 'cancelled',
        ];
    }

    /**
     * Event as shown on the public registration page (no organizer-only data).
     *
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed>
     */
    public function presentPublic(array $event): array
    {
        $id    = (int) $event['id'];
        $shape = $this->baseShape($event);
        $issue = $this->registrationIssue($event);

        $shape['posterUrl']               = ! empty($event['image']) ? site_url("api/app/public/events/{$id}/poster") : '';
        $shape['digitalPass']['template'] = $this->hasTemplate($id) ? site_url("api/app/public/events/{$id}/pass-template") : '';
        $shape['registrationOpen']        = $issue === null;
        $shape['registrationIssue']       = $issue;
        $shape['spotsLeft']               = (new RegistrationService())->remainingSlots($event);

        foreach (['payment', 'attendance', 'createdAt', 'updatedAt', 'publishedAt'] as $private) {
            unset($shape[$private]);
        }
        if ($shape['type'] === 'Paid') {
            $shape['paymentInstructions'] = (string) ($event['payment_instructions'] ?? '');
        }

        return $shape;
    }

    /**
     * Why registration is closed (or full), or null when people can register.
     *
     * @param array<string, mixed> $event
     */
    public function registrationIssue(array $event): ?string
    {
        $registrations = new RegistrationService();
        $reason        = $registrations->closedReason($event);
        if ($reason !== null) {
            return $reason;
        }

        $left = $registrations->remainingSlots($event);

        return $left === 0 ? 'This event has reached its registration capacity.' : null;
    }

    /**
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed>
     */
    private function baseShape(array $event): array
    {
        $id       = (int) $event['id'];
        $settings = $this->settings($event);
        $fromApp  = isset($settings['startDate']);

        $start = $fromApp ? $this->localDateTime($settings['startDate'], $settings['startTime']) : $event['event_date'];
        $end   = $fromApp ? $this->localDateTime($settings['endDate'], $settings['endTime']) : kitakit_event_end($event);

        // ============================================================
// DYNAMIC EVENT STATUS
// ============================================================

$status = self::STATUS_LABELS[$event['status']]
    ?? ucfirst((string) $event['status']);

$now = time();

$startTimestamp = strtotime(
    (string) $event['event_date']
);

$endTimestamp = strtotime(
    kitakit_event_end($event)
);

if ($status === 'Published') {

    if (
        $endTimestamp !== false &&
        $now >= $endTimestamp
    ) {
        $status = 'Completed';

    } elseif (
        $startTimestamp !== false &&
        $now >= $startTimestamp
    ) {
        $status = 'Ongoing';

    } else {
        $status = 'Published';
    }
}

        $isPaid  = $event['registration_type'] === 'paid';
        $payment = $settings['payment'] ?? null;
        if ($isPaid && $payment === null) {
            $payment = [
                'amount' => (float) ($event['registration_fee'] ?? 0), 'currency' => config('Kitakit')->currency, 'method' => '',
                'accountName' => '', 'accountNumber' => '', 'instructions' => (string) ($event['payment_instructions'] ?? ''), 'requireProof' => true,
            ];
        }

        $window = (new CheckinWindowModel())->where('event_id', $id)->orderBy('opens_at', 'ASC')->first();

        return [
            'id'                   => (string) $id,
            'name'                 => $event['title'],
            'title'                => $event['title'],
            'slug'                 => $event['slug'],
            'category'             => (string) ($event['category'] ?? ''),
            'description'          => (string) ($event['description'] ?? ''),
            'venue'                => kitakit_event_venue($event),
            'address'              => $event['address'] ?? null,
            'date'                 => $start !== null ? substr($start, 0, 10) : '',
            'startDate'            => $fromApp ? $settings['startDate'] : substr((string) $event['event_date'], 0, 10),
            'startTime'            => $fromApp ? $settings['startTime'] : substr((string) $event['event_date'], 11, 5),
            'endDate'              => $fromApp ? $settings['endDate'] : substr((string) $end, 0, 10),
            'endTime'              => $fromApp ? $settings['endTime'] : substr((string) $end, 11, 5),
            'startsAt'             => $this->iso($start),
            'endsAt'               => $this->iso($end),
            'timeZone'             => $settings['timeZone'] ?? config('App')->appTimezone,
            'registrationDeadline' => $fromApp ? $settings['registrationDeadline'] : $this->localInput($event['registration_deadline']),
            'registrationClosesAt' => $this->iso($event['registration_deadline']),
            'registrationOpen'     => $event['status'] === 'published' && $this->registrationIssue($event) === null,
            'capacity'             => $event['capacity'] !== null ? (int) $event['capacity'] : null,
            'type'                 => $isPaid ? 'Paid' : 'Free',
            'status'               => $status,
            'registrationFields'   => $settings['registrationFields'] ?? [
                ['id' => 'full_name', 'label' => 'Full name', 'type' => 'text', 'required' => true],
                ['id' => 'email', 'label' => 'Email address', 'type' => 'email', 'required' => true],
                ['id' => 'organization', 'label' => 'Organization / School', 'type' => 'text', 'required' => false],
            ],
            'payment'    => $isPaid ? $payment : null,
            'sessions'   => $this->sessionsForDisplay($settings['sessions'] ?? $this->sessionsFromTable($id), (string) $event['status']),
            'attendance' => $settings['attendance'] ?? [
                'checkInStart' => $this->localInput($window['opens_at'] ?? null),
                'checkInEnd'   => $this->localInput($window['closes_at'] ?? null),
            ],
            'digitalPass' => [
                'label'        => $event['pass_label'] ?: 'Event Pass',
                'template'     => '',
                'namePosition' => $settings['digitalPass']['namePosition'] ?? ['x' => 50, 'y' => 42, 'size' => 5],
                'qrPosition'   => $settings['digitalPass']['qrPosition'] ?? ['x' => 50, 'y' => 72, 'size' => 27],
            ],
            'registrationUrl' => $event['status'] === 'draft' ? null : '/events/' . $id . '/register',
            'createdAt'       => $this->iso($event['created_at'] ?? null),
            'updatedAt'       => $this->iso($event['updated_at'] ?? null),
            'publishedAt'     => $this->iso($event['published_at'] ?? null),
        ];
    }

    /**
     * @return array{registered: int, confirmed: int, checkedIn: int, revenue: float}
     */
    private function counts(int $eventId): array
    {
        $db = db_connect();

        $registered = $db->table('registrations')->where('event_id', $eventId)->whereIn('status', ['pending', 'confirmed'])->countAllResults();
        $confirmed  = $db->table('registrations')->where('event_id', $eventId)->where('status', 'confirmed')->countAllResults();
        $checkedIn  = (int) ($db->table('attendance_records')->select('COUNT(DISTINCT registration_id) AS total')
            ->where('event_id', $eventId)->get()->getRowArray()['total'] ?? 0);
        $revenue = (float) ($db->table('payments p')->select('SUM(p.amount) AS total')
            ->join('registrations r', 'r.id = p.registration_id')
            ->where('r.event_id', $eventId)->where('p.status', 'verified')
            ->get()->getRowArray()['total'] ?? 0);

        return ['registered' => $registered, 'confirmed' => $confirmed, 'checkedIn' => $checkedIn, 'revenue' => $revenue];
    }

    /**
     * Registrations per weekday over the last 7 days, Monday first (the dashboard chart's order).
     *
     * @return list<int>
     */
    private function activity(int $eventId, string $column): array
    {
        $result = array_fill(0, 7, 0);
        $since  = date('Y-m-d 00:00:00', strtotime('-6 days'));

        $rows = db_connect()->table('registrations')->select($column)
            ->where('event_id', $eventId)->where("{$column} >=", $since)
            ->get()->getResultArray();

        foreach ($rows as $row) {
            if (! empty($row[$column])) {
                $result[(int) date('N', strtotime($row[$column])) - 1]++;
            }
        }

        return $result;
    }

    /**
     * Adds the fields the dashboard's "Today's schedule" reads (title, date, startTime,
     * endTime, status) next to the wizard's own fields (name, start, end, speaker).
     *
     * @param list<array<string, string>> $sessions
     *
     * @return list<array<string, string>>
     */
    private function sessionsForDisplay(array $sessions, string $eventStatus): array
    {
        $now = time();

        return array_map(static function (array $session) use ($now, $eventStatus): array {
            $start = strtotime(str_replace('T', ' ', (string) ($session['start'] ?? ''))) ?: null;
            $end   = strtotime(str_replace('T', ' ', (string) ($session['end'] ?? ''))) ?: null;

            $status = match (true) {
                $eventStatus === 'cancelled'      => 'Cancelled',
                $start === null                   => 'Upcoming',
                $now < $start                     => 'Upcoming',
                $end !== null && $now <= $end     => 'Ongoing',
                default                           => 'Completed',
            };

            return $session + [
                'title'     => (string) ($session['name'] ?? ''),
                'date'      => $start !== null ? date('Y-m-d', $start) : '',
                'startTime' => $start !== null ? date('H:i', $start) : '',
                'endTime'   => $end !== null ? date('H:i', $end) : '',
                'status'    => $status,
            ];
        }, $sessions);
    }

    /**
     * @return list<array<string, string>>
     */
    private function sessionsFromTable(int $eventId): array
    {
        return array_map(fn (array $s): array => [
            'id'      => 'session-' . $s['id'],
            'name'    => $s['title'],
            'start'   => (string) $this->localInput($s['starts_at']),
            'end'     => (string) $this->localInput($s['ends_at']),
            'speaker' => (string) ($s['speaker'] ?? ''),
        ], (new EventSessionModel())->where('event_id', $eventId)->orderBy('starts_at', 'ASC')->findAll());
    }

    // ==================================================================
    // Outbound: participants
    // ==================================================================

    /**
     * Active registrations of the organizer's events in the attendance pages' shape.
     *
     * @param list<int> $eventIds
     *
     * @return list<array<string, mixed>>
     */
    public function participantsFor(array $eventIds): array
    {
        if ($eventIds === []) {
            return [];
        }

        $rows = db_connect()->table('registrations r')
            ->select('r.*, p.first_name, p.middle_name, p.last_name, p.email, p.organization, p.contact_number, p.position')
            ->join('participants p', 'p.id = r.participant_id')
            ->whereIn('r.event_id', $eventIds)
            ->whereIn('r.status', ['pending', 'confirmed'])
            ->orderBy('r.created_at', 'DESC')
            ->get()->getResultArray();

        $latest = $this->latestAttendance(array_map(static fn (array $r): int => (int) $r['id'], $rows));

        return array_map(fn (array $row): array => $this->presentParticipant($row, $latest[(int) $row['id']] ?? null), $rows);
    }

    /**
     * @param array<string, mixed>      $row registrations row joined with the participant columns
     * @param array<string, mixed>|null $attendance latest attendance_records row
     *
     * @return array<string, mixed>
     */
    public function presentParticipant(array $row, ?array $attendance): array
    {
        $answers = json_decode((string) ($row['answers'] ?? ''), true);

        return [
            'id'               => (string) $row['id'],
            'eventId'          => (string) $row['event_id'],
            'fullName'         => kitakit_full_name($row, false),
            'email'            => $row['email'],
            'organization'     => (string) ($row['organization'] ?? ''),
            'answers'          => is_array($answers) ? $answers : (object) [],
            'attendanceToken'  => $row['qr_token'],
            'registrationCode' => $row['registration_code'],
            'status'           => $row['status'],
            'registeredAt'     => $this->iso($row['created_at']),
            'checkedInAt'      => $this->iso($attendance['checked_in_at'] ?? null),
            'checkedOutAt'     => $this->iso($attendance['checked_out_at'] ?? null),
            'source'           => ($attendance['method'] ?? '') === 'manual' ? 'Manual' : 'Kiosk',
        ];
    }

    /**
     * Most recent attendance record per registration.
     *
     * @param list<int> $registrationIds
     *
     * @return array<int, array<string, mixed>>
     */
    public function latestAttendance(array $registrationIds): array
    {
        if ($registrationIds === []) {
            return [];
        }

        $latest = [];
        $rows   = (new AttendanceRecordModel())->whereIn('registration_id', $registrationIds)
            ->orderBy('checked_in_at', 'ASC')->orderBy('id', 'ASC')->findAll();
        foreach ($rows as $row) {
            $latest[(int) $row['registration_id']] = $row;
        }

        return $latest;
    }

    /**
     * Registration row joined with its participant.
     *
     * @return array<string, mixed>|null
     */
    public function registrationRow(int $registrationId): ?array
    {
        return db_connect()->table('registrations r')
            ->select('r.*, p.first_name, p.middle_name, p.last_name, p.email, p.organization, p.contact_number, p.position')
            ->join('participants p', 'p.id = r.participant_id')
            ->where('r.id', $registrationId)
            ->get()->getRowArray();
    }

    // ==================================================================
    // Helpers
    // ==================================================================

    /**
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed>
     */
    public function settings(array $event): array
    {
        $settings = json_decode((string) ($event['app_settings'] ?? ''), true);

        return is_array($settings) ? $settings : [];
    }

    public function hasTemplate(int $eventId): bool
    {
        $template = (new PassTemplateModel())->where('event_id', $eventId)->first();

        return $template !== null && $this->storage->absolute($template['image_path']) !== null;
    }

    /**
     * "2026-12-10" + "09:00" or "2026-12-10T09:00" (event time zone) -> "2026-12-10 09:00:00".
     */
    public function localDateTime(?string $date, ?string $time = null): ?string
    {
        $date = trim((string) $date);
        if ($date === '') {
            return null;
        }
        if ($time !== null) {
            if (trim($time) === '') {
                return null;
            }
            $date .= 'T' . trim($time);
        }
        $value = kitakit_datetime($date);

        return is_string($value) ? $value : null;
    }

    /**
     * "2026-12-10 09:00:00" -> "2026-12-10T09:00" (value for <input type="datetime-local">).
     */
    private function localInput(?string $value): string
    {
        return $value ? str_replace(' ', 'T', substr($value, 0, 16)) : '';
    }

    /**
     * Server-local "Y-m-d H:i:s" -> ISO 8601 with offset, e.g. "2026-12-10T09:00:00+08:00".
     */
    public function iso(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        $time = strtotime($value);

        return $time === false ? null : date('c', $time);
    }

    /**
     * @param mixed                $value
     * @param array<string, float> $default
     *
     * @return array{x: float, y: float, size: float}
     */
    private function position(mixed $value, array $default): array
    {
        $value = is_array($value) ? $value : [];
        $get   = static fn (string $key): float => is_numeric($value[$key] ?? null) ? (float) $value[$key] : (float) $default[$key];

        return [
            'x'    => max(0.0, min(100.0, $get('x'))),
            'y'    => max(0.0, min(100.0, $get('y'))),
            'size' => max(1.0, min(100.0, $get('size'))),
        ];
    }

    /**
     * Reads an image field from the wizard: a data URL is a new image, an empty string
     * removes the image, anything else (the URL we sent out) keeps the current one.
     *
     * @return array{bytes: string|null, type: int|null, clear: bool}
     */
    private function incomingImage(mixed $value): array
    {
        $value = is_string($value) ? trim($value) : '';

        if ($value === '') {
            return ['bytes' => null, 'type' => null, 'clear' => true];
        }
        if (! str_starts_with($value, 'data:')) {
            return ['bytes' => null, 'type' => null, 'clear' => false];
        }
        if (! preg_match('#^data:image/[a-z0-9.+-]+;base64,(.+)$#is', $value, $m)) {
            throw ApiException::validation(['image' => 'Upload a JPG, PNG or WebP image.']);
        }

        $bytes = base64_decode(preg_replace('/\s+/', '', $m[1]), true);
        if ($bytes === false || $bytes === '') {
            throw ApiException::validation(['image' => 'The image could not be read.']);
        }

        return ['bytes' => $bytes, 'type' => null, 'clear' => false];
    }

    /**
     * Validates and writes decoded image bytes. WebP templates are converted to PNG
     * so the server can draw e-mailed passes with GD.
     *
     * @param array{bytes: string|null, type: int|null, clear: bool} $image
     *
     * @return array{path: string, width: int, height: int}
     */
    private function storeImage(array $image, string $directory, string $field, bool $forTemplate = false): array
    {
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');
        $bytes  = (string) $image['bytes'];

        if (strlen($bytes) > $config->maxUploadKb * 1024) {
            throw ApiException::validation([$field => sprintf('The image must be %s MB or smaller.', round($config->maxUploadKb / 1024, 1))]);
        }

        $info = @getimagesizefromstring($bytes);
        if ($info === false || ! isset(self::IMAGE_TYPES[$info[2]])) {
            throw ApiException::validation([$field => 'Upload a JPG, PNG or WebP image.']);
        }

        $extension = self::IMAGE_TYPES[$info[2]];
        if ($forTemplate && $info[2] === IMAGETYPE_WEBP) {
            $gd = @imagecreatefromstring($bytes);
            if ($gd !== false) {
                ob_start();
                imagepng($gd);
                $bytes     = (string) ob_get_clean();
                $extension = 'png';
                imagedestroy($gd);
            }
        }

        $path = $this->storage->put($directory, bin2hex(random_bytes(16)) . '.' . $extension, $bytes);

        return ['path' => $path, 'width' => (int) $info[0], 'height' => (int) $info[1]];
    }
}
