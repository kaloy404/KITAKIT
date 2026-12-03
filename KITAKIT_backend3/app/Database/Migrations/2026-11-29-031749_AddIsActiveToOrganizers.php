<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddIsActiveToOrganizers extends Migration
{
    public function up()
    {
        // CreateOrganizersTable already creates this column on fresh installs.
        if ($this->db->fieldExists('is_active', 'organizers')) {
            return;
        }

        $this->forge->addColumn('organizers', [
            'is_active' => [
                'type'       => 'TINYINT',
                'constraint' => 1,
                'default'    => 1,
                'null'       => false,
            ],
        ]);
    }

    public function down()
    {
        // Kept: the column belongs to CreateOrganizersTable on fresh installs.
    }
}
