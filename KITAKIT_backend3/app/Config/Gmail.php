<?php

namespace Config;

use CodeIgniter\Config\BaseConfig;

class Gmail extends BaseConfig
{
    public string $clientId = '';

    public string $clientSecret = '';

    public string $redirectUri =
        'http://localhost:5173/organizer/gmail/callback';
}