<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Libraries\DocumentRenderer;
use App\Models\EventPassModel;
use App\Models\PassTemplateModel;

/**
 * Generates participant event passes (PNG with name and QR code).
 * Uses the event's pass template when one exists, otherwise a built-in design.
 */
class EventPassService
{
    private FileStorage $storage;
    private EventPassModel $passes;

    public function __construct()
    {
        helper('kitakit');
        $this->storage = new FileStorage();
        $this->passes  = new EventPassModel();
    }

    /**
     * Text inside a pass QR code. The React kiosk and the backend kiosk both read this format.
     */
    public static function qrValue(string $qrToken): string
    {
        return 'KITAKIT:PASS:' . $qrToken;
    }

    public static function renderer(): DocumentRenderer
    {
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');

        return new DocumentRenderer($config->fontRegular, $config->fontBold, $config->fontSerif);
    }

    /**
     * Returns the pass row, generating the file if it is missing.
     *
     * @param array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>} $bundle
     *
     * @return array<string, mixed>
     */
    public function ensure(array $bundle): array
    {
        $existing = $this->passes->where('registration_id', $bundle['registration']['id'])->first();

        if ($existing !== null && $this->storage->absolute($existing['file_path']) !== null) {
            return $existing;
        }

        return $this->generate($bundle);
    }

    /**
     * (Re)generates the pass file and upserts the event_passes row.
     *
     * @param array{registration: array<string, mixed>, participant: array<string, mixed>, event: array<string, mixed>} $bundle
     *
     * @return array<string, mixed>
     */
    public function generate(array $bundle): array
    {
        $registration = $bundle['registration'];
        if ($registration['status'] !== 'confirmed') {
            throw ApiException::unprocessable('Event passes are available only for confirmed registrations.');
        }

        $template = (new PassTemplateModel())->where('event_id', $bundle['event']['id'])->first();
        $png      = $this->render($bundle['event'], $bundle['participant'], $registration, $template);
        $path     = $this->storage->put('passes/' . $bundle['event']['id'], 'pass-' . $registration['id'] . '.png', $png);
        $now      = kitakit_now();

        $existing = $this->passes->where('registration_id', $registration['id'])->first();
        if ($existing === null) {
            $id = $this->passes->insert([
                'registration_id' => $registration['id'],
                'file_path'       => $path,
                'generated_at'    => $now,
            ], true);
        } else {
            $id = $existing['id'];
            $this->passes->update($id, ['file_path' => $path, 'generated_at' => $now]);
        }

        return $this->passes->find($id);
    }

    /**
     * @param array<string, mixed>      $event
     * @param array<string, mixed>      $participant
     * @param array<string, mixed>      $registration
     * @param array<string, mixed>|null $template
     */
    public function render(array $event, array $participant, array $registration, ?array $template): string
    {
        $qr       = (new QrCodeService())->png(self::qrValue($registration['qr_token']));
        $renderer = self::renderer();
        $name     = kitakit_full_name($participant);

        if ($template !== null) {
            $image = $this->storage->absolute($template['image_path']);
            if ($image !== null) {
                return $renderer->passFromTemplate($image, $template, $name, $qr);
            }
            log_message('warning', 'Pass template image missing for event {id}; using the default design.', ['id' => $event['id']]);
        }

        return $renderer->defaultPass([
            'pass_label'   => (string) ($event['pass_label'] ?: 'Event Pass'),
            'event_title'  => (string) $event['title'],
            'name'         => $name,
            'organization' => $participant['organization'] ?? null,
            'code'         => (string) $registration['registration_code'],
            'schedule'     => self::scheduleText($event),
            'venue'        => kitakit_event_venue($event),
        ], $qr);
    }

    /**
     * Sample pass for the template designer.
     *
     * @param array<string, mixed>      $event
     * @param array<string, mixed>|null $template
     */
    public function preview(array $event, ?array $template): string
    {
        return $this->render(
            $event,
            ['first_name' => 'Juan', 'middle_name' => 'Protacio', 'last_name' => 'Dela Cruz', 'organization' => 'Sample Organization'],
            ['id' => 0, 'qr_token' => str_repeat('0', 64), 'registration_code' => config('Kitakit')->registrationCodePrefix . '-SAMPLE01'],
            $template,
        );
    }

    /**
     * "Dec 10, 2026 9:00 AM – 5:00 PM" or a range across days.
     *
     * @param array<string, mixed> $event
     */
    public static function scheduleText(array $event): string
    {
        $start = strtotime((string) $event['event_date']);
        $end   = strtotime(kitakit_event_end($event));

        if ($start === false || $end === false) {
            return '';
        }

        if (date('Y-m-d', $start) === date('Y-m-d', $end)) {
            return date('M j, Y g:i A', $start) . ' – ' . date('g:i A', $end);
        }

        return date('M j, Y g:i A', $start) . ' – ' . date('M j, Y g:i A', $end);
    }
}
