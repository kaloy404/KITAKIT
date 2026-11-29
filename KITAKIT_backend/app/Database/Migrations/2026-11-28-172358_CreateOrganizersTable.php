<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class CreateOrganizersTable extends Migration
{
    public function up()
    {
        $this->forge->addField([
            'id'                => ['type' => 'INT', 'constraint' => 11, 'unsigned' => true, 'auto_increment' => true],
            'name'              => ['type' => 'VARCHAR', 'constraint' => 150],
            'email'             => ['type' => 'VARCHAR', 'constraint' => 150],
            'password'          => ['type' => 'VARCHAR', 'constraint' => 255],
            'organization_name' => ['type' => 'VARCHAR', 'constraint' => 200, 'null' => true],
            'contact_number'    => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
            'is_active'         => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 1],
            'created_at'        => ['type' => 'DATETIME', 'null' => true],
            'updated_at'        => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey('email');
        $this->forge->createTable('organizers', true);
    }

    public function down()
    {
        $this->forge->dropTable('organizers', true);
    }
}
