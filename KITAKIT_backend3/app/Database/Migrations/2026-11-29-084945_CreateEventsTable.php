<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class CreateEventsTable extends Migration
{
    public function up()
    {
        // The table may already exist (created by an earlier schema import).
        // ReconcileEventsTable has already brought it to this shape.
        if ($this->db->tableExists('events')) {
            return;
        }

        $this->forge->addField([
            'id' => [
                'type'           => 'INT',
                'constraint'     => 11,
                'unsigned'       => true,
                'auto_increment' => true,
            ],

            'organizer_id' => [
                'type'       => 'INT',
                'constraint' => 11,
                'unsigned'   => true,
            ],

            'title' => [
                'type'       => 'VARCHAR',
                'constraint' => 200,
            ],

            'description' => [
                'type' => 'TEXT',
                'null' => true,
            ],

            'category' => [
                'type'       => 'VARCHAR',
                'constraint' => 100,
                'null'       => true,
            ],

            'location' => [
                'type'       => 'VARCHAR',
                'constraint' => 255,
            ],

            'event_date' => [
                'type' => 'DATETIME',
            ],

            'image' => [
                'type'       => 'VARCHAR',
                'constraint' => 255,
                'null'       => true,
            ],

            'status' => [
                'type'       => 'VARCHAR',
                'constraint' => 30,
                'default'    => 'draft',
            ],

            'created_at' => [
                'type' => 'DATETIME',
                'null' => true,
            ],

            'updated_at' => [
                'type' => 'DATETIME',
                'null' => true,
            ],

            'deleted_at' => [
                'type' => 'DATETIME',
                'null' => true,
            ],
        ]);

        $this->forge->addPrimaryKey('id');

        $this->forge->addKey('organizer_id');

        $this->forge->addForeignKey(
            'organizer_id',
            'organizers',
            'id',
            'CASCADE',
            'CASCADE'
        );

        $this->forge->createTable('events');
    }

    public function down()
    {
        $this->forge->dropTable('events', true);
    }
}
