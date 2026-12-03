<?php

namespace App\Commands;

use App\Models\EmailLogModel;
use App\Services\NotificationService;
use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;
use Throwable;

/**
 * php spark emails:retry [--limit 100] [--max-attempts 5]
 * Re-sends queued emails (e.g. sent while kitakit.emailEnabled was false) and failed ones.
 */
class RetryEmails extends BaseCommand
{
    protected $group       = 'KITAKIT';
    protected $name        = 'emails:retry';
    protected $description = 'Retries queued and failed emails from email_logs.';
    protected $usage       = 'emails:retry [options]';
    protected $options     = [
        '--limit'        => 'Maximum number of emails to process (default 100).',
        '--max-attempts' => 'Skip emails that already failed this many times (default 5).',
    ];

    public function run(array $params)
    {
        helper('kitakit');

        $limit       = max(1, (int) (CLI::getOption('limit') ?? 100));
        $maxAttempts = max(1, (int) (CLI::getOption('max-attempts') ?? 5));

        if (! config('Kitakit')->emailEnabled) {
            CLI::error('Email delivery is disabled. Set kitakit.emailEnabled = true in .env first.');

            return EXIT_ERROR;
        }

        $logs = (new EmailLogModel())
            ->whereIn('status', ['queued', 'failed'])
            ->where('attempts <', $maxAttempts)
            ->orderBy('id', 'ASC')
            ->findAll($limit);

        if ($logs === []) {
            CLI::write('Nothing to retry.', 'dark_gray');

            return EXIT_SUCCESS;
        }

        $notifier = new NotificationService();
        $sent     = 0;

        foreach ($logs as $log) {
            try {
                $result = $notifier->retry($log);
            } catch (Throwable $e) {
                CLI::error("#{$log['id']} {$log['recipient_email']}: {$e->getMessage()}");

                continue;
            }

            if ($result['status'] === 'sent') {
                $sent++;
                CLI::write("#{$log['id']} sent to {$log['recipient_email']}", 'green');
            } else {
                CLI::write("#{$log['id']} {$result['status']}: {$result['error_message']}", 'yellow');
            }
        }

        CLI::write("Done: {$sent} of " . count($logs) . ' email(s) delivered.');

        return EXIT_SUCCESS;
    }
}
