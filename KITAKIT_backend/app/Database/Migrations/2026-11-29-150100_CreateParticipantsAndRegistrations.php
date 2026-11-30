<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Replaces `event_registrations` with `participants` (one profile per email) and
 * `registrations` (per event, with registration code, QR token and access token).
 * Existing rows are copied over before the old table is dropped.
 */
class CreateParticipantsAndRegistrations extends KitakitMigration
{
    public function up(): void
    {
        $this->forge->addField([
            'id'             => $this->id(),
            'first_name'     => $this->string(100),
            'middle_name'    => $this->string(100, true),
            'last_name'      => $this->string(100),
            'email'          => $this->string(255),
            'contact_number' => $this->string(20, true),
            'organization'   => $this->string(150, true),
            'position'       => $this->string(100, true),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey('email', 'uq_participants_email');
        $this->forge->createTable('participants', true);

        $this->forge->addField([
            'id'                  => $this->id(),
            'event_id'            => $this->foreignId(),
            'participant_id'      => $this->foreignId(),
            'registration_code'   => $this->string(30),
            'qr_token'            => $this->char(64),
            'access_token'        => $this->char(64),
            'source'              => $this->enum(['link', 'qr'], 'link'),
            'status'              => $this->enum(['pending', 'confirmed', 'cancelled'], 'pending'),
            'confirmed_at'        => $this->datetime(),
            'cancelled_at'        => $this->datetime(),
            'cancelled_by'        => $this->foreignId(true),
            'cancellation_reason' => $this->text(),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey(['event_id', 'participant_id'], 'uq_registrations_event_participant');
        $this->forge->addUniqueKey('registration_code', 'uq_registrations_code');
        $this->forge->addUniqueKey('qr_token', 'uq_registrations_qr_token');
        $this->forge->addUniqueKey('access_token', 'uq_registrations_access_token');
        $this->forge->addKey('status', false, false, 'idx_registrations_status');
        $this->forge->addKey('participant_id', false, false, 'idx_registrations_participant');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'RESTRICT', 'fk_registrations_event');
        $this->foreignKey('participant_id', 'participants', 'id', 'CASCADE', 'RESTRICT', 'fk_registrations_participant');
        $this->foreignKey('cancelled_by', 'organizers', 'id', 'CASCADE', 'SET NULL', 'fk_registrations_cancelled_by');
        $this->forge->createTable('registrations', true);

        if ($this->db->tableExists('event_registrations')) {
            $this->copyLegacyRegistrations();
            $this->forge->dropTable('event_registrations', true);
        }
    }

    public function down(): void
    {
        $this->forge->addField([
            'id'             => $this->id(),
            'event_id'       => $this->foreignId(),
            'full_name'      => $this->string(150),
            'email'          => $this->string(190),
            'contact_number' => $this->string(30, true),
            'status'         => $this->string(20, false, 'registered'),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey(['event_id', 'email'], 'unique_event_attendee_email');
        $this->forge->addKey('event_id');
        $this->forge->addKey('status');
        $this->forge->addForeignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE');
        $this->forge->createTable('event_registrations', true);

        $rows = $this->db->table('registrations r')
            ->select('r.event_id, r.status, r.created_at, r.updated_at, p.first_name, p.middle_name, p.last_name, p.email, p.contact_number')
            ->join('participants p', 'p.id = r.participant_id')
            ->get()->getResultArray();

        foreach ($rows as $row) {
            $this->db->table('event_registrations')->insert([
                'event_id'       => $row['event_id'],
                'full_name'      => trim(implode(' ', array_filter([$row['first_name'], $row['middle_name'], $row['last_name']]))),
                'email'          => $row['email'],
                'contact_number' => $row['contact_number'],
                'status'         => $row['status'] === 'pending' ? 'registered' : $row['status'],
                'created_at'     => $row['created_at'],
                'updated_at'     => $row['updated_at'],
            ]);
        }

        $this->forge->dropTable('registrations', true);
        $this->forge->dropTable('participants', true);
    }

    /**
     * registered/confirmed/attended -> confirmed; cancelled/rejected -> cancelled.
     */
    private function copyLegacyRegistrations(): void
    {
        $prefix = strtoupper((string) (config('Kitakit')->registrationCodePrefix ?? 'KIT'));
        $rows   = $this->db->table('event_registrations')->orderBy('id', 'ASC')->get()->getResultArray();

        foreach ($rows as $row) {
            $email       = strtolower(trim((string) $row['email']));
            $participant = $this->db->table('participants')->where('email', $email)->get()->getRowArray();

            if ($participant === null) {
                $parts = preg_split('/\s+/', trim((string) $row['full_name'])) ?: [''];
                $last  = count($parts) > 1 ? array_pop($parts) : '';

                $this->db->table('participants')->insert([
                    'first_name'     => mb_substr(implode(' ', $parts), 0, 100),
                    'last_name'      => mb_substr($last, 0, 100),
                    'email'          => $email,
                    'contact_number' => $row['contact_number'] !== null ? mb_substr((string) $row['contact_number'], 0, 20) : null,
                    'created_at'     => $row['created_at'],
                    'updated_at'     => $row['updated_at'],
                ]);
                $participantId = (int) $this->db->insertID();
            } else {
                $participantId = (int) $participant['id'];
            }

            $exists = $this->db->table('registrations')
                ->where('event_id', $row['event_id'])->where('participant_id', $participantId)
                ->countAllResults() > 0;
            if ($exists) {
                continue;
            }

            $cancelled = in_array($row['status'], ['cancelled', 'rejected'], true);

            $this->db->table('registrations')->insert([
                'event_id'            => $row['event_id'],
                'participant_id'      => $participantId,
                'registration_code'   => $prefix . '-' . strtoupper(substr(bin2hex(random_bytes(6)), 0, 8)),
                'qr_token'            => bin2hex(random_bytes(32)),
                'access_token'        => bin2hex(random_bytes(32)),
                'source'              => 'link',
                'status'              => $cancelled ? 'cancelled' : 'confirmed',
                'confirmed_at'        => $cancelled ? null : $row['created_at'],
                'cancelled_at'        => $cancelled ? $row['updated_at'] : null,
                'cancellation_reason' => $row['status'] === 'rejected' ? 'Rejected by organizer.' : null,
                'created_at'          => $row['created_at'],
                'updated_at'          => $row['updated_at'],
            ]);
        }
    }
}
