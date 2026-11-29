<?php

namespace App\Database\Seeds;

use CodeIgniter\Database\Seeder;

class AdminSeeder extends Seeder
{
    public function run()
    {
        $email = strtolower(trim(
            (string) env('KITAKITS_ADMIN_EMAIL')
        ));

        $username = trim(
            (string) env('KITAKITS_ADMIN_USERNAME')
        );

        $password = (string) env('KITAKITS_ADMIN_PASSWORD');

        // Validate environment variables
        if (
            $email === '' ||
            $username === '' ||
            $password === ''
        ) {
            throw new \RuntimeException(
                'Admin credentials are missing in .env.'
            );
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new \RuntimeException(
                'Invalid admin email address.'
            );
        }

        if (strlen($password) < 12) {
            throw new \RuntimeException(
                'Admin password must contain at least 12 characters.'
            );
        }

        if (strlen($username) > 100) {
            throw new \RuntimeException(
                'Admin username must not exceed 100 characters.'
            );
        }

        $builder = $this->db->table('admins');

        // Check existing account
        $existing = $builder
            ->groupStart()
            ->where('email', $email)
            ->orWhere('username', $username)
            ->groupEnd()
            ->get()
            ->getRowArray();

        if ($existing) {
            echo "Admin account already exists. No changes made.\n";
            return;
        }

        // Create admin account
        $builder->insert([
            'username' => $username,
            'email' => $email,
            'password' => password_hash(
                $password,
                PASSWORD_DEFAULT
            ),
            'is_active' => 1,
            'created_at' => date('Y-m-d H:i:s'),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        if ($this->db->affectedRows() < 1) {
            throw new \RuntimeException(
                'Failed to create admin account.'
            );
        }

        echo "Admin account created successfully.\n";
    }
}
