<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Columns used by the React frontend connection (/api/app):
 *   events.app_settings               the event wizard's extra settings as JSON
 *                                     (registration fields, payment details, pass layout, ...)
 *   registrations.answers             answers to the event's registration fields as JSON
 *   attendance_records.checked_out_at kiosk check-out time
 */
class AddFrontendIntegrationFields extends KitakitMigration
{
    private const COLUMNS = [
        'events'             => 'app_settings',
        'registrations'      => 'answers',
        'attendance_records' => 'checked_out_at',
    ];

    public function up(): void
    {
        foreach (self::COLUMNS as $table => $column) {
            if ($this->db->fieldExists($column, $table)) {
                continue;
            }
            $definition = $column === 'checked_out_at' ? $this->datetime() : $this->text();
            $this->forge->addColumn($table, [$column => $definition]);
        }
    }

    public function down(): void
    {
        foreach (self::COLUMNS as $table => $column) {
            if ($this->db->fieldExists($column, $table)) {
                $this->forge->dropColumn($table, $column);
            }
        }
    }
}
