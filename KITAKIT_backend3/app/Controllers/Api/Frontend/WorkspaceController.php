<?php

namespace App\Controllers\Api\Frontend;

use App\Controllers\Api\Organizer\OrganizerBaseController;
use App\Exceptions\ApiException;
use App\Libraries\CurrentUser;
use App\Models\AttendanceRecordModel;
use App\Models\CheckinWindowModel;
use App\Models\EventModel;
use App\Models\FacebookPostModel;
use App\Models\OrganizerModel;
use App\Models\PassTemplateModel;
use App\Services\AppEventService;
use App\Services\AttendanceService;
use App\Services\FacebookService;
use App\Services\FileStorage;

/**
 * Organizer endpoints shaped for the React frontend (/api/app/...).
 * Every route is behind apiauth:organizer and limited to the organizer's own events.
 */
class WorkspaceController extends OrganizerBaseController
{
    private AppEventService $app;

    public function __construct()
    {
        helper('kitakit');
        $this->app = new AppEventService();
    }

    /**
     * GET /api/app/workspace
     * Everything the organizer pages show: account, events (with counts and chart data),
     * registered participants with their check-in status, and which integrations are configured.
     */
    public function index()
    {
        $events = (new EventModel())->where('organizer_id', $this->organizerId())
            ->orderBy('created_at', 'DESC')->findAll();

        $account = OrganizerModel::present(CurrentUser::account()) ?? [];

        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');

        return $this->success([
            'organizer' => [
                'id'           => (int) ($account['id'] ?? 0),
                'name'         => (string) ($account['name'] ?? 'Organizer'),
                'email'        => (string) ($account['email'] ?? ''),
                'organization' => (string) ($account['organization_name'] ?? ''),
            ],
            'events'       => array_map(fn (array $event): array => $this->app->presentForOrganizer($event), $events),
            'participants' => $this->app->participantsFor(array_map(static fn (array $e): int => (int) $e['id'], $events)),
            'features'     => [
                'ai'       => $config->llmApiUrl !== '' && $config->llmApiKey !== '',
                'facebook' => $config->n8nFacebookWebhookUrl !== ''
                    || (new FacebookService())->hasConnectedPage($this->organizerId()),
                'email'    => $config->emailEnabled,
            ],
            'serverTime' => date('c'),
        ]);
    }

    /**
     * POST /api/app/events {event: <CreateEvent payload>, status: "Draft"|"Published"}
     */
    public function create()
    {
        [$payload, $status] = $this->input();
        $event = $this->app->save($payload, $status, $this->organizerId(), null);

        return $this->created(
            $this->app->presentForOrganizer($event),
            $status === 'published' ? 'Event published. Registration is now open.' : 'Event saved as a draft.'
        );
    }

    /**
     * PUT /api/app/events/{id} {event: <CreateEvent payload>, status: "Draft"|"Published"}
     */
    public function update(int $id)
    {
        $existing           = $this->ownedEvent($id);
        [$payload, $status] = $this->input();
        $event              = $this->app->save($payload, $status, $this->organizerId(), $existing);

        $message = match (true) {
            $existing !== null && $existing['status'] === 'published' => 'Event updated. The changes are live.',
            $event['status'] === 'published'                          => 'Event published. Registration is now open.',
            default                                                   => 'Draft saved.',
        };

        return $this->success($this->app->presentForOrganizer($event), $message);
    }

    /**
     * POST /api/app/events/{id}/scan {code, action: "in"|"out"}
     * The organizer kiosk page: check a participant in or out by QR code or registration code.
     */
    public function scan(int $id)
    {
        $event  = $this->ownedEvent($id);
        $input  = $this->payload();
        $action = strtolower((string) ($input['action'] ?? 'in'));
        $code   = trim((string) ($input['code'] ?? $input['qr'] ?? ''));

        if (! in_array($action, ['in', 'out'], true)) {
            throw ApiException::validation(['action' => 'Select check-in or check-out.']);
        }
        if ($code === '') {
            throw ApiException::validation(['code' => 'Scan a participant QR code or enter a registration code.']);
        }
        if ($event['status'] !== 'published') {
            throw ApiException::unprocessable('Attendance scanning is not available for this event.');
        }

        $attendance = new AttendanceService();
        try {
            $registration = $attendance->findRegistration($id, null, $code);
        } catch (ApiException $e) {
            if ($e->getCode() === 404) {
                throw new ApiException('This pass is not registered for this event.', 404);
            }

            throw $e;
        }

        $row  = $this->app->registrationRow((int) $registration['id']);
        $name = kitakit_full_name($row, false);

        if ($registration['status'] === 'cancelled') {
            throw ApiException::unprocessable("{$name}'s registration was cancelled.");
        }
        if ($registration['status'] === 'pending') {
            throw ApiException::unprocessable("{$name}'s registration is still pending (payment not yet verified).");
        }

        $records = new AttendanceRecordModel();
        $latest  = $this->app->latestAttendance([(int) $registration['id']])[(int) $registration['id']] ?? null;
        $now     = kitakit_now();

        if ($action === 'out') {
            if ($latest === null) {
                throw ApiException::unprocessable('This participant must check in first.');
            }
            if (! empty($latest['checked_out_at'])) {
                $message = "{$name} is already checked out.";
            } else {
                $records->update($latest['id'], ['checked_out_at' => $now]);
                $message = "{$name} checked out successfully.";
            }
        } else {
            $open = $this->openWindows($event, $attendance);
            $openIds = array_map(static fn (array $w): int => (int) $w['id'], $open);

            if ($latest !== null && empty($latest['checked_out_at']) && in_array((int) $latest['checkin_window_id'], $openIds, true)) {
                $message = "{$name} is already checked in.";
            } else {
                $done = array_map(
                    static fn (array $r): int => (int) $r['checkin_window_id'],
                    $records->where('registration_id', $registration['id'])->whereIn('checkin_window_id', $openIds)->findAll()
                );
                $new = array_values(array_filter($open, static fn (array $w): bool => ! in_array((int) $w['id'], $done, true)));

                if ($new === []) {
                    throw ApiException::unprocessable('This participant has already checked out. Re-entry is not enabled.');
                }

                foreach ($new as $window) {
                    $records->insert([
                        'event_id'          => $id,
                        'registration_id'   => $registration['id'],
                        'checkin_window_id' => $window['id'],
                        'kiosk_session_id'  => null,
                        'method'            => 'kiosk',
                        'checked_in_at'     => $now,
                        'recorded_by'       => $this->organizerId(),
                    ]);
                }
                $message = "{$name} checked in successfully.";
            }
        }

        $latest = $this->app->latestAttendance([(int) $registration['id']])[(int) $registration['id']] ?? null;

        return $this->success([
            'message'     => $message,
            'participant' => $this->app->presentParticipant($row, $latest),
        ], $message);
    }

    /**
     * GET /api/app/events/{id}/poster (bearer token or signed URL)
     */
    public function poster(int $id)
    {
        $event = $this->ownedEvent($id);

        return $this->sendFile((string) (new FileStorage())->absolute($event['image'] ?? null));
    }

    /**
     * GET /api/app/events/{id}/pass-template (bearer token or signed URL)
     */
    public function passTemplate(int $id)
    {
        $this->ownedEvent($id);
        $template = (new PassTemplateModel())->where('event_id', $id)->first();

        return $this->sendFile((string) (new FileStorage())->absolute($template['image_path'] ?? null));
    }

    /**
     * POST /api/app/events/{id}/promotion/generate {purpose, instructions, currentCaption}
     */
    public function generatePromotion(int $id)
    {
        $event = $this->ownedEvent($id);
        $input = $this->payload();

        $result = (new FacebookService())->promotionCaption(
            $event,
            mb_substr((string) ($input['instructions'] ?? ''), 0, 2000),
            mb_substr((string) ($input['purpose'] ?? ''), 0, 60),
            mb_substr((string) ($input['currentCaption'] ?? ''), 0, 10000),
        );

        return $this->success($result, 'Caption generated.');
    }

    /**
     * POST /api/app/events/{id}/promotion/publish {caption, poster?, approved: true}
     * Posts the approved caption to the organizer's connected Facebook Page (directly, or through
     * the n8n workflow when kitakit.n8nFacebookWebhookUrl and kitakit.n8nWebhookSecret are set).
     */
    public function publishPromotion(int $id)
    {
        $event = $this->ownedEvent($id);
        $input = $this->payload();

        if (! in_array($event['status'], ['published', 'completed'], true)) {
            throw ApiException::unprocessable('Publish the event before promoting it on Facebook.');
        }
        if (($input['approved'] ?? false) !== true) {
            throw ApiException::validation(['approved' => 'Review and approve the post before publishing.']);
        }
        $caption = trim((string) ($input['caption'] ?? ''));
        if ($caption === '') {
            throw ApiException::validation(['caption' => 'Write or generate a caption before publishing.']);
        }

        $storage = new FileStorage();
$poster = null;
$maxBytes = 8 * 1024 * 1024;

if (array_key_exists('poster', $input)) {
    // Use the replacement explicitly selected in the preview.
    $dataUrl = $input['poster'];

    if (
        !is_string($dataUrl)
        || strlen($dataUrl) > 4 * (int) ceil($maxBytes / 3) + 100
    ) {
        throw ApiException::unprocessable(
            'Use a JPG or PNG poster no larger than 8 MB.'
        );
    }

    if (!preg_match(
        '#\Adata:image/(png|jpeg);base64,([A-Za-z0-9+/=\r\n]+)\z#',
        $dataUrl,
        $matches
    )) {
        throw ApiException::unprocessable(
            'The replacement poster must be a JPG or PNG image.'
        );
    }

    $bytes = base64_decode($matches[2], true);

    if (
        $bytes === false
        || $bytes === ''
        || strlen($bytes) > $maxBytes
    ) {
        throw ApiException::unprocessable(
            'The replacement poster is invalid or exceeds 8 MB.'
        );
    }

    // Validate the actual image, not just its data-URL label.
    $imageInfo = @getimagesizefromstring($bytes);

    $extensions = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
    ];

    $mime = $imageInfo['mime'] ?? '';
    $declaredMime = 'image/' . $matches[1];

    if (
        !isset($extensions[$mime])
        || $mime !== $declaredMime
    ) {
        throw ApiException::unprocessable(
            'The replacement file is not a valid JPG or PNG image.'
        );
    }

    $poster = $storage->put(
        'facebook/' . $id,
        bin2hex(random_bytes(16)) . '.' . $extensions[$mime],
        $bytes
    );
} else {
    // No replacement: use the original event poster.
    $source = $storage->absolute($event['image'] ?? null);

    if ($source !== null) {
        $size = filesize($source);

        if ($size === false || $size > $maxBytes) {
            throw ApiException::unprocessable(
                'The event poster exceeds 8 MB. Select a smaller replacement.'
            );
        }

        $bytes = file_get_contents($source);

        if ($bytes === false) {
            throw ApiException::unprocessable(
                'Could not read the event poster.'
            );
        }

        $poster = $storage->put(
            'facebook/' . $id,
            bin2hex(random_bytes(16)) . '.'
                . pathinfo($source, PATHINFO_EXTENSION),
            $bytes
        );
    }
}

        $posts  = new FacebookPostModel();
        $postId = $posts->insert([
            'event_id'         => $id,
            'caption'          => mb_substr($caption, 0, 10000),
            'poster_path'      => $poster,
            'status'           => 'draft',
            'generation_count' => 0,
            'created_by'       => $this->organizerId(),
        ], true);

        $post = (new FacebookService())->publish($posts->find($postId), $event);

        if ($post['status'] === 'failed') {
            throw new ApiException('Facebook publishing failed: ' . ($post['error_message'] ?: 'the post was not accepted.'), 502);
        }

        return $this->success([
            'status'   => $post['status'],
            'postId'   => (int) $post['id'],
            'postUrl'  => $post['post_url'],
        ], $post['status'] === 'published' ? 'Facebook post published.' : 'Sent to n8n. The post appears once Facebook confirms it.');
    }

    // ------------------------------------------------------------------

    /**
     * @return array{0: array<string, mixed>, 1: string}
     */
    private function input(): array
    {
        $body    = $this->payload();
        $payload = is_array($body['event'] ?? null) ? $body['event'] : $body;
        $status  = strtolower((string) ($body['status'] ?? 'draft'));

        if (! in_array($status, ['draft', 'published'], true)) {
            throw ApiException::validation(['status' => 'Status must be Draft or Published.']);
        }

        return [$payload, $status];
    }

    /**
     * Windows open now. Events without any window get one covering the event day
     * (two hours before the start until the end), so older events can be scanned too.
     *
     * @param array<string, mixed> $event
     *
     * @return list<array<string, mixed>>
     */
    private function openWindows(array $event, AttendanceService $attendance): array
    {
        $windows = new CheckinWindowModel();
        $id      = (int) $event['id'];

        if ($windows->where('event_id', $id)->countAllResults() === 0) {
            $windows->insert([
                'event_id'               => $id,
                'label'                  => AppEventService::CHECKIN_LABEL,
                'opens_at'               => date('Y-m-d H:i:s', strtotime((string) $event['event_date']) - 7200),
                'closes_at'              => kitakit_event_end($event),
                'counts_for_certificate' => 1,
            ]);
        }

        $open = $attendance->openWindows($id);
        if ($open !== []) {
            return $open;
        }

        $next = $windows->where('event_id', $id)->where('opens_at >', kitakit_now())->orderBy('opens_at', 'ASC')->first();
        if ($next !== null) {
            throw ApiException::unprocessable('Check-in is not open yet. It opens on ' . kitakit_format_datetime($next['opens_at']) . '.');
        }

        throw ApiException::unprocessable('Check-in for this event has closed.');
    }
}
