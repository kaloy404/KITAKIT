<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Announcements and the email delivery log.
 */
class CreateCommunicationTables extends KitakitMigration
{
    public function up(): void
    {
        $this->forge->addField([
            'id'           => $this->id(),
            'event_id'     => $this->foreignId(),
            'type'         => $this->enum(['reminder', 'schedule_change', 'venue_change', 'general']),
            'subject'      => $this->string(200),
            'message'      => $this->text(false),
            'audience'     => $this->enum(['confirmed', 'all_active'], 'confirmed'),
            'scheduled_at' => $this->datetime(),
            'status'       => $this->enum(['draft', 'scheduled', 'sending', 'sent', 'failed'], 'draft'),
            'sent_at'      => $this->datetime(),
            'created_by'   => $this->foreignId(),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addKey(['status', 'scheduled_at'], false, false, 'idx_announcements_status_schedule');
        $this->forge->addKey('event_id', false, false, 'idx_announcements_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_announcements_event');
        $this->foreignKey('created_by', 'organizers', 'id', 'CASCADE', 'RESTRICT', 'fk_announcements_created_by');
        $this->forge->createTable('announcements', true);

        $this->forge->addField([
            'id'              => $this->id(),
            'event_id'        => $this->foreignId(true),
            'registration_id' => $this->foreignId(true),
            'announcement_id' => $this->foreignId(true),
            'recipient_email' => $this->string(255),
            'type'            => $this->enum(['registration_confirmation', 'virtual_id', 'payment_update', 'announcement', 'evaluation_invite', 'certificate']),
            'subject'         => $this->string(255),
            'status'          => $this->enum(['queued', 'sent', 'failed'], 'queued'),
            'attempts'        => ['type' => 'TINYINT', 'unsigned' => true, 'null' => false, 'default' => 0],
            'error_message'   => $this->text(),
            'sent_at'         => $this->datetime(),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addKey('status', false, false, 'idx_email_logs_status');
        $this->forge->addKey('event_id', false, false, 'idx_email_logs_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'SET NULL', 'fk_email_logs_event');
        $this->foreignKey('registration_id', 'registrations', 'id', 'CASCADE', 'SET NULL', 'fk_email_logs_registration');
        $this->foreignKey('announcement_id', 'announcements', 'id', 'CASCADE', 'SET NULL', 'fk_email_logs_announcement');
        $this->forge->createTable('email_logs', true);
    }

    public function down(): void
    {
        $this->forge->dropTable('email_logs', true);
        $this->forge->dropTable('announcements', true);
    }
}
