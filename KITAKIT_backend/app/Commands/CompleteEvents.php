<?php

namespace App\Commands;

use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;

/**
 * php spark events:complete [--after-hours 6]
 * Marks published events as completed once they ended, and ends their kiosk sessions.
 */
class CompleteEvents extends BaseCommand
{
    protected $group       = 'KITAKIT';
    protected $name        = 'events:complete';
    protected $description = 'Marks published events that have ended as completed.';
    protected $usage       = 'events:complete [options]';
    protected $options     = [
        '--after-hours' => 'Wait this many hours after the end time (default 6).',
    ];

    public function run(array $params)
    {
        helper('kitakit');

        $hours  = max(0, (int) (CLI::getOption('after-hours') ?? 6));
        $cutoff = date('Y-m-d H:i:s', time() - $hours * 3600);
        $db     = db_connect();

        $events = $db->table('events')->select('id, title')
            ->where('status', 'published')
            ->where('deleted_at', null)
            ->where('end_date <', $cutoff)
            ->get()->getResultArray();

        foreach ($events as $event) {
            $db->table('events')->where('id', $event['id'])->update(['status' => 'completed', 'updated_at' => kitakit_now()]);
            $db->table('kiosk_sessions')->where('event_id', $event['id'])->where('status', 'active')
                ->update(['status' => 'ended', 'ended_at' => kitakit_now(), 'updated_at' => kitakit_now()]);

            CLI::write("Completed #{$event['id']} {$event['title']}", 'green');
        }

        if ($events === []) {
            CLI::write('No events to complete.', 'dark_gray');
        }

        return EXIT_SUCCESS;
    }
}
