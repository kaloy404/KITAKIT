<?php

namespace App\Controllers\Api;

use App\Controllers\BaseController;
use App\Models\EventModel;
use App\Models\OrganizerModel;

class EventController extends BaseController
{
    private function json($data, $status = 200)
    {
        return $this->response
            ->setStatusCode($status)
            ->setJSON($data);
    }

    private function identity()
    {
        return [
            'type' => $this->request->getHeaderLine(
                'X-Kitakits-User-Type'
            ),
            'id' => (int) $this->request->getHeaderLine(
                'X-Kitakits-User-Id'
            )
        ];
    }

    // GET ALL EVENTS
    public function index()
    {
        $user = $this->identity();
        $events = new EventModel();

        if ($user['type'] === 'admin') {
            $records = $events
                ->orderBy('event_date', 'DESC')
                ->findAll();
        } else {
            $records = $events
                ->where('organizer_id', $user['id'])
                ->orderBy('event_date', 'DESC')
                ->findAll();
        }

        return $this->json([
            'status' => 'success',
            'count' => count($records),
            'events' => $records
        ]);
    }

    // GET ONE EVENT
    public function show($id = null)
    {
        $user = $this->identity();

        $events = new EventModel();
        $event = $events->find($id);

        if (!$event) {
            return $this->json([
                'status' => 'error',
                'message' => 'Event not found.'
            ], 404);
        }

        if (
            $user['type'] === 'organizer' &&
            (int) $event['organizer_id'] !== $user['id']
        ) {
            return $this->json([
                'status' => 'error',
                'message' => 'You cannot access this event.'
            ], 403);
        }

        return $this->json([
            'status' => 'success',
            'event' => $event
        ]);
    }

    // CREATE EVENT
    public function create()
    {
        $user = $this->identity();

        $data = $this->request->getJSON(true);

        if (!is_array($data)) {
            return $this->json([
                'status' => 'error',
                'message' => 'Invalid JSON request.'
            ], 400);
        }

        $rules = [
            'title' => 'required|min_length[3]|max_length[200]',
            'description' => 'permit_empty',
            'category' => 'permit_empty|max_length[100]',
            'location' => 'required|max_length[255]',
            'event_date' => 'required|valid_date[Y-m-d H:i:s]',
            'status' => 'permit_empty|in_list[draft,published,cancelled,completed]',
        ];

        if ($user['type'] === 'admin') {
            $rules['organizer_id'] = 'required|integer';
        }

        if (!$this->validateData($data, $rules)) {
            return $this->json([
                'status' => 'error',
                'message' => 'Validation failed.',
                'errors' => $this->validator->getErrors()
            ], 422);
        }

        $organizerId = $user['type'] === 'admin'
            ? (int) $data['organizer_id']
            : $user['id'];

        $organizer = (new OrganizerModel())->find($organizerId);

        if (!$organizer || (int) $organizer['is_active'] !== 1) {
            return $this->json([
                'status' => 'error',
                'message' => 'Organizer does not exist or is inactive.'
            ], 422);
        }

        $events = new EventModel();

        $eventId = $events->insert([
            'organizer_id' => $organizerId,
            'title' => trim($data['title']),
            'description' => $data['description'] ?? null,
            'category' => $data['category'] ?? null,
            'location' => trim($data['location']),
            'event_date' => $data['event_date'],
            'status' => $data['status'] ?? 'draft',
        ]);

        if (!$eventId) {
            return $this->json([
                'status' => 'error',
                'message' => 'Unable to create event.'
            ], 500);
        }

        return $this->json([
            'status' => 'success',
            'message' => 'Event created successfully.',
            'event_id' => $eventId
        ], 201);
    }

    // UPDATE EVENT
    public function update($id = null)
    {
        $user = $this->identity();

        $events = new EventModel();
        $event = $events->find($id);

        if (!$event) {
            return $this->json([
                'status' => 'error',
                'message' => 'Event not found.'
            ], 404);
        }

        if (
            $user['type'] === 'organizer' &&
            (int) $event['organizer_id'] !== $user['id']
        ) {
            return $this->json([
                'status' => 'error',
                'message' => 'You cannot update this event.'
            ], 403);
        }

        $data = $this->request->getJSON(true);

        if (!is_array($data)) {
            return $this->json([
                'status' => 'error',
                'message' => 'Invalid JSON request.'
            ], 400);
        }

        $rules = [
            'title' => 'required|min_length[3]|max_length[200]',
            'description' => 'permit_empty',
            'category' => 'permit_empty|max_length[100]',
            'location' => 'required|max_length[255]',
            'event_date' => 'required|valid_date[Y-m-d H:i:s]',
            'status' => 'required|in_list[draft,published,cancelled,completed]',
        ];

        if (!$this->validateData($data, $rules)) {
            return $this->json([
                'status' => 'error',
                'message' => 'Validation failed.',
                'errors' => $this->validator->getErrors()
            ], 422);
        }

        $events->update($id, [
            'title' => trim($data['title']),
            'description' => $data['description'] ?? null,
            'category' => $data['category'] ?? null,
            'location' => trim($data['location']),
            'event_date' => $data['event_date'],
            'status' => $data['status'],
        ]);

        return $this->json([
            'status' => 'success',
            'message' => 'Event updated successfully.'
        ]);
    }

    // DELETE EVENT
    public function delete($id = null)
    {
        $user = $this->identity();

        $events = new EventModel();
        $event = $events->find($id);

        if (!$event) {
            return $this->json([
                'status' => 'error',
                'message' => 'Event not found.'
            ], 404);
        }

        if (
            $user['type'] === 'organizer' &&
            (int) $event['organizer_id'] !== $user['id']
        ) {
            return $this->json([
                'status' => 'error',
                'message' => 'You cannot delete this event.'
            ], 403);
        }

        $events->delete($id);

        return $this->json([
            'status' => 'success',
            'message' => 'Event deleted successfully.'
        ]);
    }
}
