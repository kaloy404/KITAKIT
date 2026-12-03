<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddOrganizerFacebook extends Migration
{
    public function up()
    {
        $this->forge->addField([
            'organizer_id' => [
                'type' => 'INT',
                'unsigned' => true,
            ],
            'page_id' => [
                'type' => 'VARCHAR',
                'constraint' => 100,
                'null' => true,
            ],
            'page_name' => [
                'type' => 'VARCHAR',
                'constraint' => 255,
                'null' => true,
            ],
            'page_token' => [
                'type' => 'TEXT',
                'null' => true,
            ],
            'state_hash' => [
                'type' => 'VARCHAR',
                'constraint' => 64,
                'null' => true,
            ],
            'state_expires_at' => [
                'type' => 'INT',
                'null' => true,
            ],
            'pending_pages' => [
                'type' => 'MEDIUMTEXT',
                'null' => true,
            ],
            'pending_expires_at' => [
                'type' => 'INT',
                'null' => true,
            ],
        ]);

        $this->forge->addKey('organizer_id', true);

        // Reference organizers, not users.
        // (SQLite, used for tests, does not accept named foreign keys.)
        $this->forge->addForeignKey(
            'organizer_id',
            'organizers',
            'id',
            'CASCADE',
            'CASCADE',
            $this->db->DBDriver === 'SQLite3' ? '' : 'fk_organizer_facebook_owner'
        );

        $this->forge->createTable('organizer_facebook', true);
    }

    public function down()
    {
        $this->forge->dropTable('organizer_facebook', true);
    }
}