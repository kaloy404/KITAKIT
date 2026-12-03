<?php

namespace App\Commands;

use App\Services\AnnouncementService;
use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;

/**
 * php spark announcements:dispatch
 * Run every minute (Windows Task Scheduler or cron) to deliver scheduled announcements.
 */
class DispatchAnnouncements extends BaseCommand
{
    protected $group       = 'KITAKIT';
    protected $name        = 'announcements:dispatch';
    protected $description = 'Sends scheduled announcements whose time has come.';
    protected $usage       = 'announcements:dispatch';

    public function run(array $params)
    {
        helper('kitakit');
        $results = (new AnnouncementService())->dispatchDue();

        if ($results === []) {
            CLI::write('No announcements are due.', 'dark_gray');

            return EXIT_SUCCESS;
        }

        foreach ($results as $result) {
            if (isset($result['error'])) {
                CLI::error("#{$result['id']} {$result['subject']}: {$result['error']}");

                continue;
            }

            CLI::write(sprintf(
                '#%d %s -> %d recipient(s): %d sent, %d failed, %d queued',
                $result['id'],
                $result['subject'],
                $result['recipients'],
                $result['sent'],
                $result['failed'],
                $result['queued'],
            ), 'green');
        }

        return EXIT_SUCCESS;
    }
}
