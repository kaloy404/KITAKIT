<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Models\CheckinWindowModel;
use App\Models\EventSessionModel;

/**
 * Agenda sessions of an event.
 */
class EventSessionController extends OrganizerBaseController
{
    private const FIELDS = ['title', 'description', 'speaker', 'location', 'starts_at', 'ends_at', 'sort_order'];

    /**
     * GET /api/organizer/events/{eventId}/sessions
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $sessions = (new EventSessionModel())->where('event_id', $eventId)
            ->orderBy('sort_order', 'ASC')->orderBy('starts_at', 'ASC')
            ->findAll();

        return $this->success($sessions);
    }

    /**
     * POST /api/organizer/events/{eventId}/sessions
     * {title, description?, speaker?, location?, starts_at, ends_at, sort_order?, create_checkin_window?: bool}
     * create_checkin_window adds a window opening 30 minutes before the session until it ends.
     */
    public function create(int $eventId)
    {
        $event = $this->editableEvent($eventId);
        $input = $this->payload();
        $data  = $this->validateSession($event, $this->only($input, self::FIELDS), null);

        $data['event_id']   = $eventId;
        $data['sort_order'] = (int) ($data['sort_order'] ?? 0);

        $model = new EventSessionModel();
        $id    = $model->insert($data, true);
        $session = $model->find($id);

        $window = null;
        if (kitakit_bool($input['create_checkin_window'] ?? false)) {
            $windows = new CheckinWindowModel();
            $windowId = $windows->insert([
                'event_id'               => $eventId,
                'event_session_id'       => $id,
                'label'                  => mb_substr($session['title'], 0, 100),
                'opens_at'               => date('Y-m-d H:i:s', strtotime($session['starts_at']) - 1800),
                'closes_at'              => $session['ends_at'],
                'counts_for_certificate' => 1,
            ], true);
            $window = $windows->find($windowId);
        }

        return $this->created($session + ['checkin_window' => $window], 'Session added.');
    }

    /**
     * PUT /api/organizer/events/{eventId}/sessions/{id}
     */
    public function update(int $eventId, int $id)
    {
        $event   = $this->editableEvent($eventId);
        $model   = new EventSessionModel();
        $session = $model->where('event_id', $eventId)->find($id);

        if ($session === null) {
            throw ApiException::notFound('Session');
        }

        $data = $this->validateSession($event, $this->only($this->payload(), self::FIELDS), $session);
        if ($data !== []) {
            $model->update($id, $data);
        }

        return $this->success($model->find($id), 'Session updated.');
    }

    /**
     * DELETE /api/organizer/events/{eventId}/sessions/{id}
     * Linked check-in windows are kept and become event-level windows.
     */
    public function destroy(int $eventId, int $id)
    {
        $this->editableEvent($eventId);
        $model = new EventSessionModel();

        if ($model->where('event_id', $eventId)->find($id) === null) {
            throw ApiException::notFound('Session');
        }

        $model->delete($id);

        return $this->success(null, 'Session deleted.');
    }

    /**
     * @param array<string, mixed>      $event
     * @param array<string, mixed>      $input
     * @param array<string, mixed>|null $existing
     *
     * @return array<string, mixed>
     */
    private function validateSession(array $event, array $input, ?array $existing): array
    {
        $required = $existing === null ? 'required' : 'if_exist|required';
        $input    = $this->normalizeDates($input, ['starts_at', 'ends_at']);

        $data = $this->validateOrFail($input, [
            'title'       => "{$required}|string|max_length[200]",
            'description' => 'permit_empty|string|max_length[5000]',
            'speaker'     => 'permit_empty|string|max_length[150]',
            'location'    => 'permit_empty|string|max_length[150]',
            'starts_at'   => "{$required}|valid_date[Y-m-d H:i:s]",
            'ends_at'     => "{$required}|valid_date[Y-m-d H:i:s]",
            'sort_order'  => 'permit_empty|is_natural',
        ]);

        foreach (['description', 'speaker', 'location'] as $field) {
            if (array_key_exists($field, $data) && trim((string) $data[$field]) === '') {
                $data[$field] = null;
            }
        }

        $merged = array_merge($existing ?? [], $data);
        $errors = [];

        if ($merged['ends_at'] <= $merged['starts_at']) {
            $errors['ends_at'] = 'The session must end after it starts.';
        }
        if ($merged['starts_at'] < $event['event_date'] || $merged['ends_at'] > kitakit_event_end($event)) {
            $errors['starts_at'] = sprintf(
                'Sessions must fall within the event schedule (%s to %s).',
                kitakit_format_datetime($event['event_date']),
                kitakit_format_datetime(kitakit_event_end($event))
            );
        }

        if ($errors !== []) {
            throw \App\Exceptions\ApiException::validation($errors);
        }

        return $data;
    }
}
