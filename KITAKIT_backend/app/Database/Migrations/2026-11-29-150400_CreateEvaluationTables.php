<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Evaluation forms, questions, responses and answers.
 */
class CreateEvaluationTables extends KitakitMigration
{
    public function up(): void
    {
        $this->forge->addField([
            'id'           => $this->id(),
            'event_id'     => $this->foreignId(),
            'title'        => $this->string(200),
            'instructions' => $this->text(),
            'opens_at'     => $this->datetime(),
            'closes_at'    => $this->datetime(),
            'is_active'    => $this->boolean(0),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey('event_id', 'uq_evaluation_forms_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_evaluation_forms_event');
        $this->forge->createTable('evaluation_forms', true);

        $this->forge->addField([
            'id'                 => $this->id(),
            'evaluation_form_id' => $this->foreignId(),
            'question_text'      => $this->string(500),
            'type'               => $this->enum(['rating', 'text']),
            'rating_scale'       => ['type' => 'TINYINT', 'unsigned' => true, 'null' => false, 'default' => 5],
            'is_required'        => $this->boolean(1),
            'sort_order'         => $this->smallint(false, 0),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addKey('evaluation_form_id', false, false, 'idx_evaluation_questions_form');
        $this->foreignKey('evaluation_form_id', 'evaluation_forms', 'id', 'CASCADE', 'CASCADE', 'fk_evaluation_questions_form');
        $this->forge->createTable('evaluation_questions', true);

        $this->forge->addField([
            'id'                 => $this->id(),
            'evaluation_form_id' => $this->foreignId(),
            'registration_id'    => $this->foreignId(),
            'submitted_at'       => $this->datetime(false),
        ]);
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey(['evaluation_form_id', 'registration_id'], 'uq_evaluation_responses_form_registration');
        $this->foreignKey('evaluation_form_id', 'evaluation_forms', 'id', 'CASCADE', 'CASCADE', 'fk_evaluation_responses_form');
        $this->foreignKey('registration_id', 'registrations', 'id', 'CASCADE', 'CASCADE', 'fk_evaluation_responses_registration');
        $this->forge->createTable('evaluation_responses', true);

        $this->forge->addField([
            'id'                     => $this->id(),
            'evaluation_response_id' => $this->foreignId(),
            'evaluation_question_id' => $this->foreignId(),
            'rating_value'           => ['type' => 'TINYINT', 'unsigned' => true, 'null' => true],
            'text_value'             => $this->text(),
        ]);
        $this->forge->addPrimaryKey('id');
        $this->forge->addUniqueKey(['evaluation_response_id', 'evaluation_question_id'], 'uq_evaluation_answers_response_question');
        $this->foreignKey('evaluation_response_id', 'evaluation_responses', 'id', 'CASCADE', 'CASCADE', 'fk_evaluation_answers_response');
        $this->foreignKey('evaluation_question_id', 'evaluation_questions', 'id', 'CASCADE', 'CASCADE', 'fk_evaluation_answers_question');
        $this->forge->createTable('evaluation_answers', true);
    }

    public function down(): void
    {
        foreach (['evaluation_answers', 'evaluation_responses', 'evaluation_questions', 'evaluation_forms'] as $table) {
            $this->forge->dropTable($table, true);
        }
    }
}
