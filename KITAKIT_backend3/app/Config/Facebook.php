<?php

namespace Config;

use CodeIgniter\Config\BaseConfig;

class Facebook extends BaseConfig
{
    public string $appId = '';

    public string $appSecret = '';

    public string $configId = '';

    /**
     * Frontend page Facebook returns to after login (React route /organizer/facebook/callback).
     * Facebook accepts plain http only for localhost, so connect the Page from http://localhost:5173.
     */
    public string $redirectUri = 'http://localhost:5173/organizer/facebook/callback';

    public string $graphVersion = 'v27.0';

    /**
     * Graph API host used for publishing posts to the connected Page.
     */
    public string $graphBaseUrl = 'https://graph.facebook.com';
}