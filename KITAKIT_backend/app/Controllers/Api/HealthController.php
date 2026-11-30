<?php

namespace App\Controllers\Api;

/**
 * GET /api/health - quick check that the API and database are reachable.
 */
class HealthController extends BaseApiController
{
    public function index()
    {
        $database = 'ok';

        try {
            db_connect()->query('SELECT 1');
        } catch (\Throwable $e) {
            $database = ENVIRONMENT === 'production' ? 'unavailable' : $e->getMessage();
        }

        return $this->success([
            'name'        => 'KITAKIT API',
            'environment' => ENVIRONMENT,
            'time'        => kitakit_now(),
            'timezone'    => date_default_timezone_get(),
            'database'    => $database,
            'gd'          => extension_loaded('gd'),
            'fileinfo'    => extension_loaded('fileinfo'),
        ]);
    }
}
