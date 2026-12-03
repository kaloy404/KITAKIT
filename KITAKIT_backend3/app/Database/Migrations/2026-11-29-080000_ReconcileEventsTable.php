<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

/**
 * Brings an `events` table that was created from the stand-alone KITAKIT schema
 * (venue, starts_at, ends_at, poster_path) to the project's column names
 * (location, event_date, end_date, image) before the other event migrations run.
 *
 * Does nothing when the table does not exist yet or already uses event_date.
 * Existing rows are kept: their values are copied into the new columns.
 */
class ReconcileEventsTable extends Migration
{
    private const RENAMES = [
        'starts_at'   => 'event_date',
        'ends_at'     => 'end_date',
        'venue'       => 'location',
        'poster_path' => 'image',
    ];

    public function up(): void
    {
        if (! $this->db->tableExists('events')
            || ! $this->db->fieldExists('starts_at', 'events')
            || $this->db->fieldExists('event_date', 'events')) {
            return;
        }

        $add = [
            'event_date' => ['type' => 'DATETIME', 'null' => true],
            'end_date'   => ['type' => 'DATETIME', 'null' => true],
            'location'   => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            'image'      => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            'venue_name' => ['type' => 'VARCHAR', 'constraint' => 200, 'null' => true],
            'address'    => ['type' => 'VARCHAR', 'constraint' => 500, 'null' => true],
            'category'   => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
        ];
        $add = array_filter($add, fn (string $column): bool => ! $this->db->fieldExists($column, 'events'), ARRAY_FILTER_USE_KEY);
        if ($add !== []) {
            $this->forge->addColumn('events', $add);
        }

        $events = $this->db->table('events');
        $events->set('event_date', 'starts_at', false)
            ->set('end_date', 'ends_at', false)
            ->set('location', "COALESCE(NULLIF(venue, ''), 'To be announced')", false)
            ->set('image', 'poster_path', false)
            ->update();

        $this->dropIndexesOn(array_keys(self::RENAMES));
        $this->forge->dropColumn('events', array_keys(self::RENAMES));
    }

    public function down(): void
    {
        // Intentionally empty: the original project schema is the target shape.
    }

    /**
     * MySQL refuses to drop a column that is the only column of a named index
     * in some versions; remove such single-column indexes first.
     *
     * @param list<string> $columns
     */
    private function dropIndexesOn(array $columns): void
    {
        foreach ($this->db->getIndexData('events') as $name => $index) {
            if ($index->type === 'PRIMARY') {
                continue;
            }
            if (array_intersect($index->fields, $columns) !== []) {
                $this->db->query($this->db->DBDriver === 'MySQLi'
                    ? 'DROP INDEX ' . $this->db->escapeIdentifiers($name) . ' ON ' . $this->db->prefixTable('events')
                    : 'DROP INDEX IF EXISTS ' . $this->db->escapeIdentifiers($name));
            }
        }
    }
}
