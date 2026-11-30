<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddEventDetailsToEvents extends Migration
{
    public function up()
    {
        $fields = [
            'venue_name' => [
                'type'       => 'VARCHAR',
                'constraint' => 200,
                'null'       => true,
                'after'      => 'location',
            ],
            'address' => [
                'type'       => 'VARCHAR',
                'constraint' => 500,
                'null'       => true,
                'after'      => 'venue_name',
            ],
            'end_date' => [
                'type' => 'DATETIME',
                'null' => true,
                'after' => 'event_date',
            ],
            'registration_deadline' => [
                'type' => 'DATETIME',
                'null' => true,
                'after' => 'end_date',
            ],
            'capacity' => [
                'type' => 'INT',
                'unsigned' => true,
                'null' => true,
                'after' => 'registration_deadline',
            ],
        ];

        $this->forge->addColumn('events', $fields);
    }

    public function down()
    {
        $this->forge->dropColumn('events', [
            'venue_name',
            'address',
            'end_date',
            'registration_deadline',
            'capacity',
        ]);
    }
}
