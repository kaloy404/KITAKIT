<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Event pass and certificate templates, generated passes and issued certificates.
 */
class CreatePassAndCertificateTables extends KitakitMigration
{
    /**
     * Layout columns shared by both template tables.
     *
     * @return array<string, array<string, mixed>>
     */
    private function layout(int $defaultFontSize): array
    {
        return [
            'image_path'      => $this->string(255),
            'image_width'     => $this->smallint(),
            'image_height'    => $this->smallint(),
            'name_x'          => $this->smallint(),
            'name_y'          => $this->smallint(),
            'name_max_width'  => $this->smallint(true),
            'name_font_size'  => $this->smallint(false, $defaultFontSize),
            'name_font_color' => ['type' => 'CHAR', 'constraint' => 7, 'null' => false, 'default' => '#000000'],
            'name_align'      => $this->enum(['left', 'center', 'right'], 'center'),
        ];
    }

    public function up(): void
    {
        $this->forge->addField(['id' => $this->id(), 'event_id' => $this->foreignId()] + $this->layout(48) + [
            'qr_x'    => $this->smallint(),
            'qr_y'    => $this->smallint(),
            'qr_size' => $this->smallint(),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey('event_id', 'uq_pass_templates_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_pass_templates_event');
        $this->forge->createTable('pass_templates', true);

        $this->forge->addField([
            'id'              => $this->id(),
            'registration_id' => $this->foreignId(),
            'file_path'       => $this->string(255),
            'generated_at'    => $this->datetime(false),
            'downloaded_at'   => $this->datetime(),
            'last_emailed_at' => $this->datetime(),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey('registration_id', 'uq_event_passes_registration');
        $this->foreignKey('registration_id', 'registrations', 'id', 'CASCADE', 'CASCADE', 'fk_event_passes_registration');
        $this->forge->createTable('event_passes', true);

        $this->forge->addField(['id' => $this->id(), 'event_id' => $this->foreignId()] + $this->layout(64) + [
            'number_x'            => $this->smallint(true),
            'number_y'            => $this->smallint(true),
            'number_font_size'    => $this->smallint(true),
            'min_checkins'        => $this->smallint(true),
            'requires_evaluation' => $this->boolean(0),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey('event_id', 'uq_certificate_templates_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_certificate_templates_event');
        $this->forge->createTable('certificate_templates', true);

        $this->forge->addField([
            'id'                 => $this->id(),
            'event_id'           => $this->foreignId(),
            'registration_id'    => $this->foreignId(),
            'certificate_number' => $this->string(40),
            'file_path'          => $this->string(255),
            'issued_at'          => $this->datetime(false),
            'downloaded_at'      => $this->datetime(),
            'last_emailed_at'    => $this->datetime(),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey('registration_id', 'uq_certificates_registration');
        $this->forge->addUniqueKey('certificate_number', 'uq_certificates_number');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_certificates_event');
        $this->foreignKey('registration_id', 'registrations', 'id', 'CASCADE', 'CASCADE', 'fk_certificates_registration');
        $this->forge->createTable('certificates', true);
    }

    public function down(): void
    {
        foreach (['certificates', 'certificate_templates', 'event_passes', 'pass_templates'] as $table) {
            $this->forge->dropTable($table, true);
        }
    }
}
