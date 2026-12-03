<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddOrganizerGmail extends Migration
{
    public function up()
    {
        $this->forge->addField([
            'organizer_id' => [
                'type' => 'INT',
                'unsigned' => true,
            ],
            'email' => [
                'type' => 'VARCHAR',
                'constraint' => 254,
                'null' => true,
            ],
            'refresh_token' => [
                'type' => 'TEXT',
                'null' => true,
            ],
            'state_hash' => [
                'type' => 'VARCHAR',
                'constraint' => 64,
                'null' => true,
            ],
            'verifier' => [
                'type' => 'TEXT',
                'null' => true,
            ],
            'expires_at' => [
                'type' => 'INT',
                'null' => true,
            ],
        ]);

        $this->forge->addKey('organizer_id', true);

        $this->forge->createTable(
            'organizer_gmail',
            true
        );
    }

    public function down()
    {
        $this->forge->dropTable(
            'organizer_gmail',
            true
        );
    }
}