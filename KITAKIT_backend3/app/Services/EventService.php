<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Libraries\CurrentUser;
use App\Libraries\SignedUrl;
use App\Models\EventModel;
use App\Models\OrganizerModel;

/**
 * Event validation rules, business checks, slugs, statistics and presenters.
 */
class EventService
{
    public const EDITABLE_FIELDS = [
        'title', 'description', 'category', 'location', 'venue_name', 'address', 'event_date', 'end_date',
        'registration_opens_at', 'registration_deadline', 'capacity', 'registration_type', 'registration_fee',
        'payment_instructions', 'pass_label',
    ];

    public const DATE_FIELDS = ['event_date', 'end_date', 'registration_opens_at', 'registration_deadline'];

    public function __construct()
    {
        helper(['kitakit', 'url', 'text']);
    }

    /**
     * @return array<string, string>
     */
    public function rules(bool $partial): array
    {
        $required = $partial ? 'if_exist|required' : 'required';

        return [
            'title'                 => "{$required}|string|min_length[3]|max_length[200]",
            'description'           => 'permit_empty|string|max_length[20000]',
            'category'              => 'permit_empty|string|max_length[100]',
            'location'              => "{$required}|string|max_length[255]",
            'venue_name'            => 'permit_empty|string|max_length[200]',
            'address'               => 'permit_empty|string|max_length[500]',
            'event_date'            => "{$required}|valid_date[Y-m-d H:i:s]",
            'end_date'              => 'permit_empty|valid_date[Y-m-d H:i:s]',
            'registration_opens_at' => 'permit_empty|valid_date[Y-m-d H:i:s]',
            'registration_deadline' => 'permit_empty|valid_date[Y-m-d H:i:s]',
            'capacity'              => 'permit_empty|is_natural_no_zero',
            'registration_type'     => 'permit_empty|in_list[free,paid]',
            'registration_fee'      => 'permit_empty|decimal|greater_than_equal_to[0]',
            'payment_instructions'  => 'permit_empty|string|max_length[5000]',
            'pass_label'            => 'permit_empty|string|max_length[100]',
        ];
    }

    /**
     * Cross-field rules on the merged (existing + incoming) event.
     *
     * @param array<string, mixed>      $data     incoming values
     * @param array<string, mixed>|null $existing current row when updating
     *
     * @return array<string, mixed> cleaned data ready to save
     */
    public function prepare(array $data, ?array $existing = null): array
    {
        $nullable = ['description', 'category', 'venue_name', 'address', 'end_date', 'registration_opens_at',
            'registration_deadline', 'capacity', 'registration_fee', 'payment_instructions'];
        foreach ($nullable as $field) {
            if (array_key_exists($field, $data) && ($data[$field] === '' || $data[$field] === null)) {
                $data[$field] = null;
            }
        }
        foreach (['title', 'location'] as $field) {
            if (isset($data[$field])) {
                $data[$field] = trim((string) $data[$field]);
            }
        }
        if (array_key_exists('pass_label', $data) && trim((string) $data['pass_label']) === '') {
            $data['pass_label'] = 'Event Pass';
        }
        if (array_key_exists('registration_type', $data) && ($data['registration_type'] === '' || $data['registration_type'] === null)) {
            $data['registration_type'] = $existing['registration_type'] ?? 'free';
        }
        if ($existing === null) {
            $data['registration_type'] ??= 'free';
        }

        // Moving the start without sending an end keeps the event's duration.
        if ($existing !== null && ! empty($data['event_date']) && ! array_key_exists('end_date', $data)
            && ! empty($existing['end_date']) && $data['event_date'] !== $existing['event_date']) {
            $shift            = strtotime((string) $data['event_date']) - strtotime((string) $existing['event_date']);
            $data['end_date'] = date('Y-m-d H:i:s', strtotime((string) $existing['end_date']) + $shift);
        }

        // An event without an end time runs until the end of its start day.
        $event = array_merge($existing ?? [], $data);
        if (empty($event['end_date']) && (array_key_exists('end_date', $data) || array_key_exists('event_date', $data) || $existing === null)) {
            $data['end_date'] = kitakit_event_end(['event_date' => $event['event_date'], 'end_date' => null]);
            $event['end_date'] = $data['end_date'];
        }

        $errors = [];

        if (strtotime(kitakit_event_end($event)) <= strtotime((string) $event['event_date'])) {
            $errors['end_date'] = 'The event must end after it starts.';
        }
        if (! empty($event['registration_opens_at']) && ! empty($event['registration_deadline'])
            && strtotime($event['registration_deadline']) <= strtotime($event['registration_opens_at'])) {
            $errors['registration_deadline'] = 'The registration deadline must be after registration opens.';
        }
        if (! empty($event['registration_deadline']) && strtotime($event['registration_deadline']) > strtotime(kitakit_event_end($event))) {
            $errors['registration_deadline'] = 'The registration deadline cannot be after the event ends.';
        }
        if (! empty($event['registration_opens_at']) && strtotime($event['registration_opens_at']) >= strtotime(kitakit_event_end($event))) {
            $errors['registration_opens_at'] = 'Registration must open before the event ends.';
        }

        if (($event['registration_type'] ?? 'free') === 'paid') {
            if (($event['registration_fee'] ?? null) === null || (float) $event['registration_fee'] <= 0) {
                $errors['registration_fee'] = 'Paid events need a registration fee greater than zero.';
            }
        } else {
            $data['registration_fee'] = null;
        }

        if ($existing !== null) {
            $registrations = (new RegistrationService())->activeCount((int) $existing['id']);
            $hasAny        = db_connect()->table('registrations')->where('event_id', $existing['id'])->countAllResults() > 0;

            if (isset($data['registration_type']) && $data['registration_type'] !== $existing['registration_type'] && $hasAny) {
                $errors['registration_type'] = 'The registration type cannot change once people have registered.';
            }
            if (array_key_exists('capacity', $data) && $data['capacity'] !== null && (int) $data['capacity'] < $registrations) {
                $errors['capacity'] = "Capacity cannot be lower than the {$registrations} active registration(s).";
            }
            if (isset($data['registration_fee'], $existing['registration_fee']) && $hasAny
                && (float) $data['registration_fee'] !== (float) $existing['registration_fee']
                && $existing['registration_type'] === 'paid') {
                $errors['registration_fee'] = 'The fee cannot change once people have registered.';
            }
        }

        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        return $data;
    }

    public function uniqueSlug(string $title, ?int $ignoreId = null): string
    {
        $base = url_title(convert_accented_characters($title), '-', true);
        $base = trim(mb_substr($base !== '' ? $base : 'event', 0, 200), '-');
        $slug = $base;
        $model = new EventModel();

        for ($i = 2; ; $i++) {
            $query = $model->withDeleted()->where('slug', $slug);
            if ($ignoreId !== null) {
                $query->where('id !=', $ignoreId);
            }
            if ($query->countAllResults() === 0) {
                return $slug;
            }
            $slug = $base . '-' . $i;
        }
    }

    /**
     * @param array<string, mixed> $event
     */
    public function assertEditable(array $event): void
    {
        if (in_array($event['status'], ['cancelled', 'completed'], true)) {
            throw ApiException::unprocessable('A ' . $event['status'] . ' event can no longer be changed.');
        }
    }

    /**
     * Requirements to publish (or keep publishing) an event.
     *
     * @param array<string, mixed> $event
     */
    public function assertPublishable(array $event, bool $checkSchedule = true): void
    {
        // A new publication ($checkSchedule) follows Admin -> Settings -> Event publication.
        if ($checkSchedule && ! (new PlatformSettings())->enabled('eventPublication')) {
            throw ApiException::forbidden('Publishing new events is turned off by the KITAKIT administrator. You can still save it as a draft.');
        }

        $errors = [];
        if ($checkSchedule && strtotime(kitakit_event_end($event)) <= time()) {
            $errors['end_date'] = 'You cannot publish an event that has already ended.';
        }
        if ($event['registration_type'] === 'paid' && empty($event['payment_instructions']) && empty($event['payment_qr_path'])) {
            $errors['payment_instructions'] = 'Add payment instructions or a payment QR image before publishing a paid event.';
        }
        if ($errors !== []) {
            throw ApiException::validation($errors, 'This event is not ready to publish.');
        }
    }

    /**
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed>
     */
    public function stats(array $event): array
    {
        $db      = db_connect();
        $eventId = (int) $event['id'];

        $registrations = ['pending' => 0, 'confirmed' => 0, 'cancelled' => 0];
        foreach ($db->table('registrations')->select('status, COUNT(*) AS total')->where('event_id', $eventId)->groupBy('status')->get()->getResultArray() as $row) {
            $registrations[$row['status']] = (int) $row['total'];
        }

        $payments = ['submitted' => 0, 'verified' => 0, 'rejected' => 0, 'verified_amount' => 0.0];
        $paymentRows = $db->table('payments p')
            ->select('p.status, COUNT(*) AS total, SUM(p.amount) AS amount')
            ->join('registrations r', 'r.id = p.registration_id')
            ->where('r.event_id', $eventId)
            ->groupBy('p.status')
            ->get()->getResultArray();
        foreach ($paymentRows as $row) {
            $payments[$row['status']] = (int) $row['total'];
            if ($row['status'] === 'verified') {
                $payments['verified_amount'] = round((float) $row['amount'], 2);
            }
        }

        $windows = $db->table('checkin_windows w')
            ->select('w.id, w.label, w.opens_at, w.closes_at, w.counts_for_certificate, COUNT(a.id) AS checked_in')
            ->join('attendance_records a', 'a.checkin_window_id = w.id', 'left')
            ->where('w.event_id', $eventId)
            ->groupBy('w.id, w.label, w.opens_at, w.closes_at, w.counts_for_certificate')
            ->orderBy('w.opens_at', 'ASC')
            ->get()->getResultArray();

        $uniqueAttendees = (int) ($db->table('attendance_records')
            ->select('COUNT(DISTINCT registration_id) AS total')
            ->where('event_id', $eventId)
            ->get()->getRow()->total ?? 0);

        $emails = ['queued' => 0, 'sent' => 0, 'failed' => 0];
        foreach ($db->table('email_logs')->select('status, COUNT(*) AS total')->where('event_id', $eventId)->groupBy('status')->get()->getResultArray() as $row) {
            $emails[$row['status']] = (int) $row['total'];
        }

        $evaluationResponses = (int) ($db->table('evaluation_responses er')
            ->select('COUNT(*) AS total')
            ->join('evaluation_forms ef', 'ef.id = er.evaluation_form_id')
            ->where('ef.event_id', $eventId)
            ->get()->getRow()->total ?? 0);

        $active = $registrations['pending'] + $registrations['confirmed'];

        return [
            'registrations' => $registrations + ['active' => $active, 'total' => array_sum($registrations)],
            'capacity'      => $event['capacity'] !== null ? (int) $event['capacity'] : null,
            'remaining_slots' => $event['capacity'] !== null ? max(0, (int) $event['capacity'] - $active) : null,
            'payments'      => $payments,
            'attendance'    => [
                'unique_attendees' => $uniqueAttendees,
                'windows'          => array_map(static fn (array $w): array => [
                    'id'                     => (int) $w['id'],
                    'label'                  => $w['label'],
                    'opens_at'               => $w['opens_at'],
                    'closes_at'              => $w['closes_at'],
                    'counts_for_certificate' => (bool) $w['counts_for_certificate'],
                    'checked_in'             => (int) $w['checked_in'],
                ], $windows),
            ],
            'evaluation_responses' => $evaluationResponses,
            'certificates_issued'  => $db->table('certificates')->where('event_id', $eventId)->countAllResults(),
            'emails'               => $emails,
        ];
    }

    /**
     * Full event for its organizer.
     *
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed>
     */
    public function presentForOrganizer(array $event): array
    {
        $event['public_url'] = kitakit_event_link($event);

        if (CurrentUser::isAdmin()) {
            // Administrators use the public file routes (available once the event is not a draft).
            $public = $event['status'] !== 'draft' ? 'api/public/events/' . rawurlencode($event['slug']) : null;
            $event['image_url']      = $public && $event['image'] ? site_url($public . '/image') : null;
            $event['payment_qr_url'] = $public && $event['payment_qr_path'] ? site_url($public . '/payment-qr') : null;
        } else {
            $event['image_url']      = $event['image'] ? SignedUrl::make("api/organizer/events/{$event['id']}/image") : null;
            $event['payment_qr_url'] = $event['payment_qr_path'] ? SignedUrl::make("api/organizer/events/{$event['id']}/payment-qr") : null;
        }
        $event['venue'] = kitakit_event_venue($event);
        unset($event['payment_qr_path']);

        return $event;
    }

    /**
     * Public event details (no internal fields).
     *
     * @param array<string, mixed> $event
     *
     * @return array<string, mixed>
     */
    public function presentPublic(array $event, bool $withAvailability = true): array
    {
        $slug      = $event['slug'];
        $organizer = (new OrganizerModel())->withDeleted()->find($event['organizer_id']);

        $data = [
            'id'                    => (int) $event['id'],
            'title'                 => $event['title'],
            'slug'                  => $slug,
            'description'           => $event['description'],
            'category'              => $event['category'],
            'location'              => $event['location'],
            'venue_name'            => $event['venue_name'],
            'address'               => $event['address'],
            'venue'                 => kitakit_event_venue($event),
            'event_date'            => $event['event_date'],
            'end_date'              => kitakit_event_end($event),
            'registration_opens_at' => $event['registration_opens_at'],
            'registration_deadline' => $event['registration_deadline'],
            'capacity'              => $event['capacity'] !== null ? (int) $event['capacity'] : null,
            'registration_type'     => $event['registration_type'],
            'registration_fee'      => $event['registration_fee'] !== null ? (float) $event['registration_fee'] : null,
            'payment_instructions'  => $event['registration_type'] === 'paid' ? $event['payment_instructions'] : null,
            'pass_label'            => $event['pass_label'],
            'status'                => $event['status'],
            'image_url'             => $event['image'] ? site_url('api/public/events/' . rawurlencode($slug) . '/image') : null,
            'payment_qr_url'        => $event['registration_type'] === 'paid' && $event['payment_qr_path']
                ? site_url('api/public/events/' . rawurlencode($slug) . '/payment-qr')
                : null,
            'organizer' => $organizer === null ? null : [
                'name'              => $organizer['name'],
                'organization_name' => $organizer['organization_name'],
            ],
        ];

        if ($withAvailability) {
            $registrations = new RegistrationService();
            $reason        = $registrations->closedReason($event);
            $remaining     = $registrations->remainingSlots($event);

            if ($reason === null && $remaining === 0) {
                $reason = 'This event is already full.';
            }

            $data['registration'] = [
                'open'            => $reason === null,
                'closed_reason'   => $reason,
                'remaining_slots' => $remaining,
            ];
        }

        return $data;
    }
}
