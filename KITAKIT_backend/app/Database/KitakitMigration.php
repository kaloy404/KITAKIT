<?php

namespace App\Database;

use CodeIgniter\Database\Migration;

/**
 * Column shortcuts shared by the KITAKIT migrations.
 * Every definition works on MySQL (production) and SQLite (tests).
 */
abstract class KitakitMigration extends Migration
{
    protected function id(): array
    {
        return ['type' => 'INT', 'unsigned' => true, 'auto_increment' => true];
    }

    protected function foreignId(bool $nullable = false): array
    {
        return ['type' => 'INT', 'unsigned' => true, 'null' => $nullable];
    }

    protected function string(int $length, bool $nullable = false, ?string $default = null): array
    {
        $field = ['type' => 'VARCHAR', 'constraint' => $length, 'null' => $nullable];
        if ($default !== null) {
            $field['default'] = $default;
        }

        return $field;
    }

    protected function char(int $length): array
    {
        return ['type' => 'CHAR', 'constraint' => $length, 'null' => false];
    }

    protected function text(bool $nullable = true): array
    {
        return ['type' => 'TEXT', 'null' => $nullable];
    }

    protected function datetime(bool $nullable = true): array
    {
        return ['type' => 'DATETIME', 'null' => $nullable];
    }

    /**
     * @param list<string> $values
     */
    protected function enum(array $values, ?string $default = null): array
    {
        $field = ['type' => 'ENUM', 'constraint' => $values, 'null' => false];
        if ($default !== null) {
            $field['default'] = $default;
        }

        return $field;
    }

    protected function boolean(int $default): array
    {
        return ['type' => 'TINYINT', 'constraint' => 1, 'null' => false, 'default' => $default];
    }

    protected function smallint(bool $nullable = false, ?int $default = null): array
    {
        $field = ['type' => 'SMALLINT', 'unsigned' => true, 'null' => $nullable];
        if ($default !== null) {
            $field['default'] = $default;
        }

        return $field;
    }

    protected function decimal(bool $nullable = false): array
    {
        return ['type' => 'DECIMAL', 'constraint' => '10,2', 'null' => $nullable];
    }

    /**
     * Adds a foreign key; the constraint name is used on MySQL (SQLite names them itself).
     */
    protected function foreignKey(string $field, string $table, string $column, string $onUpdate, string $onDelete, string $name): void
    {
        $this->forge->addForeignKey($field, $table, $column, $onUpdate, $onDelete, $this->db->DBDriver === 'SQLite3' ? '' : $name);
    }

    /**
     * created_at / updated_at columns.
     */
    protected function timestamps(bool $withUpdated = true): array
    {
        $fields = ['created_at' => $this->datetime()];
        if ($withUpdated) {
            $fields['updated_at'] = $this->datetime();
        }

        return $fields;
    }
}
