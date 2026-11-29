<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddPasswordToOrganizers extends Migration
{
    public function up()
    {
        $fields = [
            'password' => [
                'type'       => 'VARCHAR',
                'constraint' => 255,
                'null'       => false,
                'after'      => 'email',
            ],
        ];

        $this->forge->addColumn('organizers', $fields);
    }

    public function down()
    {
        $this->forge->dropColumn('organizers', 'password');
    }
}
