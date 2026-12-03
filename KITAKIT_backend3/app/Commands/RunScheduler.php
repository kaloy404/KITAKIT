<?php

namespace App\Commands;

use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;

/**
 * php spark kitakit:cron
 * One entry point for the scheduler: run it every minute.
 *   Windows Task Scheduler: php C:\laragon\www\kitakit\spark kitakit:cron
 *   Linux cron:             * * * * * cd /path/to/kitakit && php spark kitakit:cron >> /dev/null 2>&1
 */
class RunScheduler extends BaseCommand
{
    protected $group       = 'KITAKIT';
    protected $name        = 'kitakit:cron';
    protected $description = 'Runs announcements:dispatch every call, plus emails:retry and events:complete every 15 minutes.';

    public function run(array $params)
    {
        $this->call('announcements:dispatch');

        if ((int) date('i') % 15 === 0) {
            if (config('Kitakit')->emailEnabled) {
                $this->call('emails:retry');
            }
            $this->call('events:complete');
        }

        return EXIT_SUCCESS;
    }
}
