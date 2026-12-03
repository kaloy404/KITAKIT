<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Tables and columns for the React admin workspace:
 *  - admins.name / admins.avatar_path       (profile page)
 *  - organizers.country                      (dashboard globe, filters)
 *  - events.suspended_at / suspension_reason (admin can suspend a listing)
 *  - audit_logs, reports, platform_settings
 *  - email_logs.type += 'account_status'     (notice when an organizer is (re)activated)
 * and creates the administrator from .env (KITAKITS_ADMIN_*) when there is none yet.
 * Every step checks first, so it is safe on databases that already have part of it.
 */
class AddAdminWorkspace extends KitakitMigration
{
    public function up()
    {
        $this->addColumns('admins', [
            'name'        => $this->string(150, true),
            'avatar_path' => $this->string(255, true),
        ]);
        $this->addColumns('organizers', [
            'country' => $this->string(100, true),
        ]);
        $this->addColumns('events', [
            'suspended_at'      => $this->datetime(),
            'suspension_reason' => $this->string(500, true),
        ]);

        if (! $this->db->tableExists('audit_logs')) {
            $this->forge->addField([
                'id'          => $this->id(),
                'actor_type'  => $this->string(20, false, 'system'),
                'actor_id'    => $this->foreignId(true),
                'actor_name'  => $this->string(150, false, 'System'),
                'action'      => $this->string(150),
                'category'    => $this->string(50),
                'target_type' => $this->string(30, true),
                'target_id'   => $this->foreignId(true),
                'target'      => $this->string(255, true),
                'reason'      => $this->text(),
                'notes'       => $this->text(),
                'report_id'   => $this->foreignId(true),
                'status'      => $this->string(20, false, 'Success'),
                'created_at'  => $this->datetime(),
            ]);
            $this->forge->addPrimaryKey('id');
            $this->forge->addKey(['target_type', 'target_id']);
            $this->forge->addKey('created_at');
            $this->forge->createTable('audit_logs');
        }

        if (! $this->db->tableExists('reports')) {
            $this->forge->addField([
                'id'             => $this->id(),
                'event_id'       => $this->foreignId(true),
                'organizer_id'   => $this->foreignId(true),
                'subject'        => $this->string(200),
                'reason'         => $this->text(false),
                'reporter_name'  => $this->string(150),
                'reporter_email' => $this->string(150, true),
                'priority'       => $this->string(10, false, 'Medium'),
                'status'         => $this->string(20, false, 'Pending'),
                'notes'          => $this->text(),
                'resolution'     => $this->string(200, true),
                'reviewed_by'    => $this->string(150, true),
                'reviewed_at'    => $this->datetime(),
                'created_at'     => $this->datetime(),
                'updated_at'     => $this->datetime(),
            ]);
            $this->forge->addPrimaryKey('id');
            $this->forge->addKey('status');
            $this->forge->addKey('organizer_id');
            $this->forge->createTable('reports');
        }

        if (! $this->db->tableExists('platform_settings')) {
            $this->forge->addField([
                'name'       => $this->string(100),
                'value'      => $this->text(),
                'updated_at' => $this->datetime(),
            ]);
            $this->forge->addPrimaryKey('name');
            $this->forge->createTable('platform_settings');
        }

        $this->allowAccountStatusEmails();
        $this->createDefaultAdmin();
    }

    public function down()
    {
        foreach (['platform_settings', 'reports', 'audit_logs'] as $table) {
            $this->forge->dropTable($table, true);
        }
        foreach (['events' => ['suspended_at', 'suspension_reason'], 'organizers' => ['country'], 'admins' => ['name', 'avatar_path']] as $table => $columns) {
            foreach ($columns as $column) {
                if ($this->db->fieldExists($column, $table)) {
                    $this->forge->dropColumn($table, $column);
                }
            }
        }
    }

    /**
     * @param array<string, array<string, mixed>> $columns
     */
    private function addColumns(string $table, array $columns): void
    {
        $missing = array_filter(
            $columns,
            fn (string $column): bool => ! $this->db->fieldExists($column, $table),
            ARRAY_FILTER_USE_KEY
        );

        if ($missing !== []) {
            $this->forge->addColumn($table, $missing);
            $this->db->resetDataCache();
        }
    }

    /**
     * MySQL keeps email_logs.type as an ENUM; add the new type to the existing list.
     */
    private function allowAccountStatusEmails(): void
    {
        if (! $this->db->tableExists('email_logs')) {
            return;
        }

        // SQLite (tests) keeps the list as a CHECK constraint: rebuild the column.
        if ($this->db->DBDriver === 'SQLite3') {
            $sql = (string) ($this->db->query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'email_logs'")->getRowArray()['sql'] ?? '');
            if (str_contains($sql, 'CHECK') && ! str_contains($sql, "'account_status'")) {
                $this->forge->modifyColumn('email_logs', [
                    'type' => ['name' => 'type'] + $this->enum(['registration_confirmation', 'virtual_id', 'payment_update', 'announcement', 'evaluation_invite', 'certificate', 'account_status']),
                ]);
            }

            return;
        }

        if ($this->db->DBDriver !== 'MySQLi') {
            return;
        }

        $column = $this->db->query("SHOW COLUMNS FROM `email_logs` LIKE 'type'")->getRowArray();
        $type   = (string) ($column['Type'] ?? '');

        if (! str_starts_with(strtolower($type), 'enum(') || str_contains($type, "'account_status'")) {
            return;
        }

        $values = substr($type, 0, -1) . ",'account_status')";
        $this->db->query("ALTER TABLE `email_logs` MODIFY `type` {$values} NOT NULL");
    }

    /**
     * The administrator signs in on the normal login page with the KITAKITS_ADMIN_* credentials.
     */
    private function createDefaultAdmin(): void
    {
        if ($this->db->table('admins')->countAllResults() > 0) {
            return;
        }

        $email    = strtolower(trim((string) env('KITAKITS_ADMIN_EMAIL', 'admin@kitakits.local')));
        $username = trim((string) env('KITAKITS_ADMIN_USERNAME', 'systemadmin'));
        $password = (string) env('KITAKITS_ADMIN_PASSWORD', '');

        if ($email === '' || $username === '' || $password === '') {
            return; // created on the first admin sign-in instead (AuthController)
        }

        $now = date('Y-m-d H:i:s');
        $this->db->table('admins')->insert([
            'username'   => $username,
            'email'      => $email,
            'name'       => 'Administrator',
            'password'   => password_hash($password, PASSWORD_DEFAULT),
            'is_active'  => 1,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }
}
