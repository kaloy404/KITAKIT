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

        // CreateOrganizersTable already creates this column on fresh installs.
        if (! $this->db->fieldExists('password', 'organizers')) {
            $this->forge->addColumn('organizers', $fields);
        }
    }

    public function down()
    {
        // Kept: the column belongs to CreateOrganizersTable on fresh installs.
    }
}
