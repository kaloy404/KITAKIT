<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Brings `organizers` and `events` up to the KITAKIT backend design while keeping
 * every existing column (event_date, end_date, location, venue_name, address, category, image).
 *
 * organizers: adds deleted_at when missing; keeps one password column (`password`).
 * events:     adds slug, registration window/type/fee, payment details, pass label,
 *             publication and cancellation fields; backfills slug and end_date.
 */
class UpgradeAccountsAndEvents extends KitakitMigration
{
    /**
     * @return array<string, array<string, mixed>>
     */
    private function eventColumns(): array
    {
        return [
            'slug'                  => $this->string(220, true),
            'registration_opens_at' => $this->datetime(),
            'registration_type'     => $this->enum(['free', 'paid'], 'free'),
            'registration_fee'      => $this->decimal(true),
            'payment_instructions'  => $this->text(),
            'payment_qr_path'       => $this->string(255, true),
            'pass_label'            => $this->string(100, false, 'Event Pass'),
            'published_at'          => $this->datetime(),
            'cancelled_at'          => $this->datetime(),
            'cancellation_reason'   => $this->text(),
        ];
    }

    public function up(): void
    {
        helper(['url', 'text']);

        // ---- organizers -------------------------------------------------
        if (! $this->db->fieldExists('deleted_at', 'organizers')) {
            $this->forge->addColumn('organizers', ['deleted_at' => $this->datetime()]);
        }

        if ($this->db->fieldExists('password_hash', 'organizers')) {
            $this->db->table('organizers')
                ->groupStart()->where('password', null)->orWhere('password', '')->groupEnd()
                ->where('password_hash !=', '')
                ->set('password', 'password_hash', false)
                ->update();

            $this->forge->dropColumn('organizers', 'password_hash');
        }

        // ---- events -----------------------------------------------------
        $missing = array_filter(
            $this->eventColumns(),
            fn (string $column): bool => ! $this->db->fieldExists($column, 'events'),
            ARRAY_FILTER_USE_KEY
        );
        if ($missing !== []) {
            $this->forge->addColumn('events', $missing);
        }

        $taken = [];
        foreach ($this->db->table('events')->select('id, title, slug, status, event_date, end_date, updated_at')->get()->getResultArray() as $event) {
            $update = [];

            if (empty($event['slug'])) {
                $base = trim(mb_substr(url_title(convert_accented_characters((string) $event['title']), '-', true), 0, 200), '-') ?: 'event';
                $slug = $base;
                for ($i = 2; isset($taken[$slug]) || $this->slugExists($slug, (int) $event['id']); $i++) {
                    $slug = $base . '-' . $i;
                }
                $update['slug'] = $slug;
                $taken[$slug] = true;
            } else {
                $taken[$event['slug']] = true;
            }

            // Events without an end time run until the end of their start day.
            if (empty($event['end_date'])) {
                $update['end_date'] = date('Y-m-d 23:59:59', strtotime((string) $event['event_date']));
            }
            if ($event['status'] === 'published') {
                $update['published_at'] = $event['updated_at'] ?? date('Y-m-d H:i:s');
            }

            if ($update !== []) {
                $this->db->table('events')->where('id', $event['id'])->update($update);
            }
        }

        if (! $this->indexExists('events', 'events_slug_unique')) {
            $this->db->query('CREATE UNIQUE INDEX events_slug_unique ON events (slug)');
        }
        if (! $this->indexExists('events', 'events_status_index')) {
            $this->db->query('CREATE INDEX events_status_index ON events (status)');
        }
    }

    public function down(): void
    {
        foreach (['events_slug_unique', 'events_status_index'] as $index) {
            if ($this->indexExists('events', $index)) {
                $this->db->query($this->db->DBDriver === 'MySQLi'
                    ? "DROP INDEX {$index} ON events"
                    : "DROP INDEX {$index}");
            }
        }

        $existing = array_values(array_filter(
            array_keys($this->eventColumns()),
            fn (string $column): bool => $this->db->fieldExists($column, 'events')
        ));
        if ($existing !== []) {
            $this->forge->dropColumn('events', $existing);
        }

        if (! $this->db->fieldExists('password_hash', 'organizers')) {
            $this->forge->addColumn('organizers', ['password_hash' => $this->string(255, false, '')]);
        }
    }

    private function slugExists(string $slug, int $ignoreId): bool
    {
        return $this->db->table('events')->where('slug', $slug)->where('id !=', $ignoreId)->countAllResults() > 0;
    }

    private function indexExists(string $table, string $index): bool
    {
        return array_key_exists($index, $this->db->getIndexData($table));
    }
}
