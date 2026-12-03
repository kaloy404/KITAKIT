<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Agenda sessions, payments, check-in windows, kiosks, attendance and its audit trail.
 */
class CreateEventOperationsTables extends KitakitMigration
{
    public function up(): void
    {
        $this->forge->addField([
            'id'          => $this->id(),
            'event_id'    => $this->foreignId(),
            'title'       => $this->string(200),
            'description' => $this->text(),
            'speaker'     => $this->string(150, true),
            'location'    => $this->string(150, true),
            'starts_at'   => $this->datetime(false),
            'ends_at'     => $this->datetime(false),
            'sort_order'  => $this->smallint(false, 0),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addKey('event_id', false, false, 'idx_event_sessions_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_event_sessions_event');
        $this->forge->createTable('event_sessions', true);

        $this->forge->addField([
            'id'               => $this->id(),
            'registration_id'  => $this->foreignId(),
            'amount'           => $this->decimal(),
            'method'           => $this->string(50),
            'reference_number' => $this->string(100, true),
            'proof_path'       => $this->string(255, true),
            'status'           => $this->enum(['submitted', 'verified', 'rejected'], 'submitted'),
            'reviewed_by'      => $this->foreignId(true),
            'reviewed_at'      => $this->datetime(),
            'remarks'          => $this->text(),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addKey('status', false, false, 'idx_payments_status');
        $this->forge->addKey('registration_id', false, false, 'idx_payments_registration');
        $this->foreignKey('registration_id', 'registrations', 'id', 'CASCADE', 'CASCADE', 'fk_payments_registration');
        $this->foreignKey('reviewed_by', 'organizers', 'id', 'CASCADE', 'SET NULL', 'fk_payments_reviewed_by');
        $this->forge->createTable('payments', true);

        $this->forge->addField([
            'id'                     => $this->id(),
            'event_id'               => $this->foreignId(),
            'event_session_id'       => $this->foreignId(true),
            'label'                  => $this->string(100),
            'opens_at'               => $this->datetime(false),
            'closes_at'              => $this->datetime(false),
            'counts_for_certificate' => $this->boolean(1),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addKey('event_id', false, false, 'idx_checkin_windows_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_checkin_windows_event');
        $this->foreignKey('event_session_id', 'event_sessions', 'id', 'CASCADE', 'SET NULL', 'fk_checkin_windows_session');
        $this->forge->createTable('checkin_windows', true);

        $this->forge->addField([
            'id'                => $this->id(),
            'event_id'          => $this->foreignId(),
            'kiosk_name'        => $this->string(100),
            'device_token_hash' => $this->char(64),
            'activated_by'      => $this->foreignId(),
            'activated_at'      => $this->datetime(false),
            'last_seen_at'      => $this->datetime(),
            'status'            => $this->enum(['active', 'ended'], 'active'),
            'ended_at'          => $this->datetime(),
            'ended_by'          => $this->foreignId(true),
            'ip_address'        => $this->string(45, true),
            'user_agent'        => $this->string(255, true),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey('device_token_hash', 'uq_kiosk_sessions_device_token');
        $this->forge->addKey('status', false, false, 'idx_kiosk_sessions_status');
        $this->forge->addKey('event_id', false, false, 'idx_kiosk_sessions_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_kiosk_sessions_event');
        $this->foreignKey('activated_by', 'organizers', 'id', 'CASCADE', 'RESTRICT', 'fk_kiosk_sessions_activated_by');
        $this->foreignKey('ended_by', 'organizers', 'id', 'CASCADE', 'SET NULL', 'fk_kiosk_sessions_ended_by');
        $this->forge->createTable('kiosk_sessions', true);

        $this->forge->addField([
            'id'                => $this->id(),
            'event_id'          => $this->foreignId(),
            'registration_id'   => $this->foreignId(),
            'checkin_window_id' => $this->foreignId(),
            'kiosk_session_id'  => $this->foreignId(true),
            'method'            => $this->enum(['kiosk', 'manual'], 'kiosk'),
            'checked_in_at'     => $this->datetime(false),
            'recorded_by'       => $this->foreignId(true),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey(['registration_id', 'checkin_window_id'], 'uq_attendance_registration_window');
        $this->forge->addKey(['event_id', 'checked_in_at'], false, false, 'idx_attendance_event_time');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_attendance_event');
        $this->foreignKey('registration_id', 'registrations', 'id', 'CASCADE', 'CASCADE', 'fk_attendance_registration');
        $this->foreignKey('checkin_window_id', 'checkin_windows', 'id', 'CASCADE', 'RESTRICT', 'fk_attendance_window');
        $this->foreignKey('kiosk_session_id', 'kiosk_sessions', 'id', 'CASCADE', 'SET NULL', 'fk_attendance_kiosk');
        $this->foreignKey('recorded_by', 'organizers', 'id', 'CASCADE', 'SET NULL', 'fk_attendance_recorded_by');
        $this->forge->createTable('attendance_records', true);

        $this->forge->addField([
            'id'                     => $this->id(),
            'attendance_record_id'   => $this->foreignId(true),
            'registration_id'        => $this->foreignId(),
            'checkin_window_id'      => $this->foreignId(),
            'action'                 => $this->enum(['add', 'remove', 'change_time']),
            'previous_checked_in_at' => $this->datetime(),
            'new_checked_in_at'      => $this->datetime(),
            'reason'                 => $this->text(false),
            'corrected_by'           => $this->foreignId(),
        ] + $this->timestamps(false));
        $this->forge->addPrimaryKey('id');
        $this->forge->addKey('registration_id', false, false, 'idx_corrections_registration');
        $this->foreignKey('attendance_record_id', 'attendance_records', 'id', 'CASCADE', 'SET NULL', 'fk_corrections_attendance');
        $this->foreignKey('registration_id', 'registrations', 'id', 'CASCADE', 'CASCADE', 'fk_corrections_registration');
        $this->foreignKey('checkin_window_id', 'checkin_windows', 'id', 'CASCADE', 'RESTRICT', 'fk_corrections_window');
        $this->foreignKey('corrected_by', 'organizers', 'id', 'CASCADE', 'RESTRICT', 'fk_corrections_corrected_by');
        $this->forge->createTable('attendance_corrections', true);
    }

    public function down(): void
    {
        foreach (['attendance_corrections', 'attendance_records', 'kiosk_sessions', 'checkin_windows', 'payments', 'event_sessions'] as $table) {
            $this->forge->dropTable($table, true);
        }
    }
}
