<?php

namespace App\Commands;

use App\Models\AdminModel;
use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;

/**
 * php spark kitakit:create-admin [--username admin] [--email admin@example.com] [--password secret123]
 * Creates an administrator account (prompts for anything not given).
 */
class CreateAdmin extends BaseCommand
{
    protected $group       = 'KITAKIT';
    protected $name        = 'kitakit:create-admin';
    protected $description = 'Creates an administrator account.';
    protected $usage       = 'kitakit:create-admin [options]';
    protected $options     = [
        '--username' => 'Username (letters, numbers, dashes, underscores).',
        '--email'    => 'Email address.',
        '--password' => 'Password (min. 8 characters). Prompted securely if omitted.',
    ];

    public function run(array $params)
    {
        $username = CLI::getOption('username') ?: CLI::prompt('Username', null, 'required|alpha_dash|min_length[3]');
        $email    = CLI::getOption('email') ?: CLI::prompt('Email', null, 'required|valid_email');
        $password = CLI::getOption('password') ?: CLI::prompt('Password (min. 8 characters)', null, 'required|min_length[8]');

        $model = new AdminModel();
        if ($model->where('username', $username)->orWhere('email', strtolower($email))->countAllResults() > 0) {
            CLI::error('An administrator with this username or email already exists.');

            return EXIT_ERROR;
        }

        $id = $model->insert([
            'username'  => $username,
            'email'     => strtolower($email),
            'password'  => password_hash((string) $password, PASSWORD_DEFAULT),
            'is_active' => 1,
        ], true);

        CLI::write("Administrator #{$id} ({$username}) created.", 'green');

        return EXIT_SUCCESS;
    }
}
