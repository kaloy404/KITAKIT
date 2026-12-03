<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class CreateEventRegistrations extends Migration
{
    public function up()
    {
        $this->forge->addField([
            'id' => [
                'type'           => 'INT',
                'unsigned'       => true,
                'auto_increment' => true,
            ],
            'event_id' => [
                'type'     => 'INT',
                'unsigned' => true,
            ],
            'full_name' => [
                'type'       => 'VARCHAR',
                'constraint' => 150,
            ],
            'email' => [
                'type'       => 'VARCHAR',
                'constraint' => 190,
            ],
            'contact_number' => [
                'type'       => 'VARCHAR',
                'constraint' => 30,
                'null'       => true,
            ],
            'status' => [
                'type'       => 'VARCHAR',
                'constraint' => 20,
                'default'    => 'registered',
            ],
            'created_at' => [
                'type' => 'DATETIME',
                'null' => true,
            ],
            'updated_at' => [
                'type' => 'DATETIME',
                'null' => true,
            ],
        ]);

        $this->forge->addKey('id', true);

        // Prevent the same email from registering twice
        // for the same event.
        $this->forge->addUniqueKey(
            ['event_id', 'email'],
            'unique_event_attendee_email'
        );

        $this->forge->addKey('event_id');
        $this->forge->addKey('status');

        $this->forge->addForeignKey(
            'event_id',
            'events',
            'id',
            'CASCADE',
            'CASCADE'
        );

        $this->forge->createTable('event_registrations', true);
    }

    public function down()
    {
        $this->forge->dropTable('event_registrations', true);
    }
}
