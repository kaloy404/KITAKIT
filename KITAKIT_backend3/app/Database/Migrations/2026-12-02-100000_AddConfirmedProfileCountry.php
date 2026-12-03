<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddConfirmedProfileCountry extends Migration
{
    public function up()
    {
        if (!$this->db->fieldExists('country', 'organizers')) {
            $this->forge->addColumn('organizers', [
                'country' => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
            ]);
            $this->db->resetDataCache();
        }
        if (!$this->db->fieldExists('country_confirmed_at', 'organizers')) {
            $this->forge->addColumn('organizers', [
                'country_confirmed_at' => ['type' => 'DATETIME', 'null' => true],
            ]);
        }
        // Preserve existing country values, but do not label timezone estimates as confirmed.
    }

    public function down()
    {
        if ($this->db->fieldExists('country_confirmed_at', 'organizers')) {
            $this->forge->dropColumn('organizers', 'country_confirmed_at');
        }
    }
}
