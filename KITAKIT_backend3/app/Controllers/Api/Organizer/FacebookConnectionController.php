<?php

namespace App\Controllers\Api\Organizer;

use App\Services\OrganizerFacebookService;

class FacebookConnectionController extends OrganizerBaseController
{
    public function status()
    {
        return $this->success(
            (new OrganizerFacebookService())->status(
                $this->organizerId()
            )
        );
    }

    public function connect()
    {
        return $this->success(
            (new OrganizerFacebookService())->connect(
                $this->organizerId()
            )
        );
    }

    public function exchange()
    {
        $data = $this->validateOrFail(
            $this->payload(),
            [
                'code' => 'required|string|max_length[8192]',
                'state' => 'required|regex_match[/^[a-f0-9]{64}$/]',
            ]
        );

        return $this->success(
            (new OrganizerFacebookService())->exchange(
                $this->organizerId(),
                $data['code'],
                $data['state']
            )
        );
    }

    public function selectPage()
    {
        $data = $this->validateOrFail(
            $this->payload(),
            [
                'pageId' => 'required|regex_match[/^[0-9]{1,100}$/]',
            ]
        );

        return $this->success(
            (new OrganizerFacebookService())->selectPage(
                $this->organizerId(),
                (string) $data['pageId']
            ),
            'Facebook Page connected.'
        );
    }

    public function disconnect()
    {
        (new OrganizerFacebookService())->disconnect(
            $this->organizerId()
        );

        return $this->success(
            null,
            'Facebook Page disconnected from KITAKIT.'
        );
    }
}