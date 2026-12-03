<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\CertificateModel;
use App\Models\CertificateTemplateModel;
use App\Models\OrganizerModel;

/**
 * Certificate eligibility and issuance.
 *
 * Eligibility (from certificate_templates; defaults apply when no template exists):
 *   - registration is confirmed
 *   - check-ins in windows with counts_for_certificate = 1  >=  min_checkins (default 1)
 *   - an evaluation response exists when requires_evaluation = 1
 */
class CertificateService
{
    private CertificateModel $certificates;
    private FileStorage $storage;

    public function __construct()
    {
        helper('kitakit');
        $this->certificates = new CertificateModel();
        $this->storage      = new FileStorage();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function template(int $eventId): ?array
    {
        return (new CertificateTemplateModel())->where('event_id', $eventId)->first();
    }

    /**
     * @param array<string, mixed>|null $template
     *
     * @return array{min_checkins: int, requires_evaluation: bool}
     */
    public function rules(?array $template): array
    {
        return [
            'min_checkins'        => max(0, (int) ($template['min_checkins'] ?? 1)),
            'requires_evaluation' => (bool) ($template['requires_evaluation'] ?? false),
        ];
    }

    /**
     * Eligibility of every confirmed registration of an event.
     *
     * @return list<array<string, mixed>>
     */
    public function eligibilityList(int $eventId): array
    {
        $rules = $this->rules($this->template($eventId));
        $db    = db_connect();

        $rows = $db->query(
            'SELECT r.id AS registration_id, r.registration_code, r.status,
                    p.first_name, p.middle_name, p.last_name, p.email, p.organization,
                    (SELECT COUNT(*) FROM attendance_records ar
                       JOIN checkin_windows cw ON cw.id = ar.checkin_window_id
                      WHERE ar.registration_id = r.id AND cw.counts_for_certificate = 1) AS counted_checkins,
                    (SELECT COUNT(*) FROM evaluation_responses er
                       JOIN evaluation_forms ef ON ef.id = er.evaluation_form_id
                      WHERE er.registration_id = r.id AND ef.event_id = r.event_id) AS evaluations,
                    c.id AS certificate_id, c.certificate_number, c.issued_at, c.last_emailed_at
               FROM registrations r
               JOIN participants p ON p.id = r.participant_id
          LEFT JOIN certificates c ON c.registration_id = r.id
              WHERE r.event_id = ? AND r.status = \'confirmed\'
           ORDER BY p.last_name, p.first_name',
            [$eventId]
        )->getResultArray();

        return array_map(function (array $row) use ($rules): array {
            $checkins  = (int) $row['counted_checkins'];
            $evaluated = (int) $row['evaluations'] > 0;
            $reasons   = $this->reasons($checkins, $evaluated, $rules);

            return [
                'registration_id'    => (int) $row['registration_id'],
                'registration_code'  => $row['registration_code'],
                'name'               => kitakit_full_name($row),
                'email'              => $row['email'],
                'organization'       => $row['organization'],
                'counted_checkins'   => $checkins,
                'evaluated'          => $evaluated,
                'eligible'           => $reasons === [],
                'reasons'            => $reasons,
                'certificate_id'     => $row['certificate_id'] !== null ? (int) $row['certificate_id'] : null,
                'certificate_number' => $row['certificate_number'],
                'issued_at'          => $row['issued_at'],
                'last_emailed_at'    => $row['last_emailed_at'],
            ];
        }, $rows);
    }

    /**
     * @param array<string, array<string, mixed>> $b
     *
     * @return array{eligible: bool, counted_checkins: int, required_checkins: int, requires_evaluation: bool, evaluated: bool, reasons: list<string>}
     */
    public function check(array $b): array
    {
        $rules     = $this->rules($this->template((int) $b['event']['id']));
        $checkins  = (new AttendanceService())->countedCheckins((int) $b['registration']['id']);
        $form      = (new EvaluationService())->formForEvent((int) $b['event']['id']);
        $evaluated = $form !== null && (new EvaluationService())->hasResponded((int) $form['id'], (int) $b['registration']['id']);
        $reasons   = $b['registration']['status'] === 'confirmed'
            ? $this->reasons($checkins, $evaluated, $rules)
            : ['The registration is not confirmed.'];

        return [
            'eligible'            => $reasons === [],
            'counted_checkins'    => $checkins,
            'required_checkins'   => $rules['min_checkins'],
            'requires_evaluation' => $rules['requires_evaluation'],
            'evaluated'           => $evaluated,
            'reasons'             => $reasons,
        ];
    }

    /**
     * Issues (or re-renders) the certificate of one registration.
     *
     * @param array<string, array<string, mixed>> $b
     *
     * @return array<string, mixed> certificate row
     */
    public function issue(array $b, bool $rerender = false): array
    {
        $existing = $this->certificates->where('registration_id', $b['registration']['id'])->first();
        if ($existing !== null && ! $rerender && $this->storage->absolute($existing['file_path']) !== null) {
            return $existing;
        }

        $check = $this->check($b);
        if (! $check['eligible']) {
            throw ApiException::unprocessable('Not eligible for a certificate: ' . implode(' ', $check['reasons']));
        }

        $number = $existing['certificate_number'] ?? $this->numberFor($b);
        $png    = $this->render($b['event'], $b['participant'], $number);
        $path   = $this->storage->put('certificates/' . $b['event']['id'], 'certificate-' . $b['registration']['id'] . '.png', $png);

        if ($existing !== null) {
            $this->certificates->update($existing['id'], ['file_path' => $path]);

            return $this->certificates->find($existing['id']);
        }

        $id = $this->certificates->insert([
            'event_id'           => $b['event']['id'],
            'registration_id'    => $b['registration']['id'],
            'certificate_number' => $number,
            'file_path'          => $path,
            'issued_at'          => kitakit_now(),
        ], true);

        return $this->certificates->find($id);
    }

    /**
     * @param array<string, mixed> $event
     * @param array<string, mixed> $participant
     */
    public function render(array $event, array $participant, string $number): string
    {
        $template = $this->template((int) $event['id']);
        $renderer = EventPassService::renderer();
        $name     = kitakit_full_name($participant);

        if ($template !== null && ($image = $this->storage->absolute($template['image_path'])) !== null) {
            return $renderer->certificateFromTemplate($image, $template, $name, $number);
        }

        $organizer = (new OrganizerModel())->withDeleted()->find($event['organizer_id']);

        return $renderer->defaultCertificate([
            'name'        => $name,
            'event_title' => (string) $event['title'],
            'schedule'    => $this->dateText($event),
            'venue'       => kitakit_event_venue($event),
            'number'      => $number,
            'organizer'   => (string) ($organizer['organization_name'] ?? $organizer['name'] ?? 'Organizer'),
        ]);
    }

    /**
     * @param array<string, mixed> $event
     */
    public function preview(array $event): string
    {
        return $this->render(
            $event,
            ['first_name' => 'Juan', 'middle_name' => 'Protacio', 'last_name' => 'Dela Cruz'],
            $this->numberFor(['event' => $event, 'registration' => ['id' => 0]]),
        );
    }

    /**
     * Deterministic, unique number: PREFIX-YEAR-EVENT-REGISTRATION, e.g. KITA-2026-0001-000042.
     *
     * @param array<string, array<string, mixed>> $b
     */
    public function numberFor(array $b): string
    {
        return sprintf(
            '%s-%s-%04d-%06d',
            strtoupper(config('Kitakit')->certificatePrefix),
            date('Y', strtotime((string) $b['event']['event_date']) ?: time()),
            (int) $b['event']['id'],
            (int) $b['registration']['id'],
        );
    }

    /**
     * @param array{min_checkins: int, requires_evaluation: bool} $rules
     *
     * @return list<string>
     */
    private function reasons(int $checkins, bool $evaluated, array $rules): array
    {
        $reasons = [];
        if ($checkins < $rules['min_checkins']) {
            $reasons[] = sprintf('Needs %d check-in(s), has %d.', $rules['min_checkins'], $checkins);
        }
        if ($rules['requires_evaluation'] && ! $evaluated) {
            $reasons[] = 'The evaluation has not been answered.';
        }

        return $reasons;
    }

    /**
     * @param array<string, mixed> $event
     */
    private function dateText(array $event): string
    {
        $start = strtotime((string) $event['event_date']);
        $end   = strtotime(kitakit_event_end($event));

        if (date('Y-m-d', $start) === date('Y-m-d', $end)) {
            return date('F j, Y', $start);
        }
        if (date('Y-m', $start) === date('Y-m', $end)) {
            return date('F j', $start) . '–' . date('j, Y', $end);
        }

        return date('F j, Y', $start) . ' – ' . date('F j, Y', $end);
    }
}
