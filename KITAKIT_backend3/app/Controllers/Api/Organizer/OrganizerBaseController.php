<?php

namespace App\Controllers\Api\Organizer;

use App\Controllers\Api\BaseApiController;
use App\Exceptions\ApiException;
use App\Libraries\CurrentUser;
use App\Models\EventModel;
use App\Services\RegistrationService;

/**
 * Ownership helpers shared by every organizer controller.
 * An organizer can only see and change events where events.organizer_id = their id.
 */
abstract class OrganizerBaseController extends BaseApiController
{
    protected function organizerId(): int
    {
        return (int) CurrentUser::id();
    }

    /**
     * @return array<string, mixed>
     */
    protected function ownedEvent(int|string $eventId): array
    {
        $event = (new EventModel())->where('organizer_id', $this->organizerId())->find((int) $eventId);

        if ($event === null) {
            throw ApiException::notFound('Event');
        }

        return $event;
    }

    /**
     * Owned event that can still be modified (not cancelled/completed).
     *
     * @return array<string, mixed>
     */
    protected function editableEvent(int|string $eventId): array
    {
        $event = $this->ownedEvent($eventId);

        if (in_array($event['status'], ['cancelled', 'completed'], true)) {
            throw ApiException::unprocessable('This event is ' . $event['status'] . ' and can no longer be changed.');
        }

        return $event;
    }

    /**
     * Registration bundle that belongs to the given owned event.
     *
     * @param array<string, mixed> $event
     *
     * @return array<string, array<string, mixed>>
     */
    protected function registrationBundle(array $event, int|string $registrationId): array
    {
        $bundle = (new RegistrationService())->bundle((int) $registrationId);

        if ($bundle === null || (int) $bundle['registration']['event_id'] !== (int) $event['id']) {
            throw ApiException::notFound('Registration');
        }

        return $bundle;
    }
}
