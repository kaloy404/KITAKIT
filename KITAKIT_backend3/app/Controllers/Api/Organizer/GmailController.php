<?php

namespace App\Controllers\Api\Organizer;

use App\Services\OrganizerGmailService;

class GmailController extends OrganizerBaseController
{
    public function status()
    {
        return $this->success(
            (new OrganizerGmailService())->status(
                $this->organizerId()
            )
        );
    }

    public function connect()
    {
        return $this->success(
            (new OrganizerGmailService())->connect(
                $this->organizerId()
            )
        );
    }

    public function exchange()
    {
        $data = $this->validateOrFail(
            $this->payload(),
            [
                'code' =>
                    'required|string|max_length[4096]',
                'state' =>
                    'required|regex_match[/^[a-f0-9]{64}$/]',
            ]
        );

        return $this->success(
            (new OrganizerGmailService())->exchange(
                $this->organizerId(),
                $data['code'],
                $data['state']
            )
        );
    }

    public function disconnect()
    {
        (new OrganizerGmailService())->disconnect(
            $this->organizerId()
        );

        return $this->success(
            null,
            'Gmail disconnected.'
        );
    }
}