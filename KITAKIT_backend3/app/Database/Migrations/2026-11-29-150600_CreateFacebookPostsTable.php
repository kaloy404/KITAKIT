<?php

namespace App\Database\Migrations;

use App\Database\KitakitMigration;

/**
 * Facebook post drafts and their n8n publishing status.
 */
class CreateFacebookPostsTable extends KitakitMigration
{
    public function up(): void
    {
        $this->forge->addField([
            'id'                => $this->id(),
            'event_id'          => $this->foreignId(),
            'generated_caption' => $this->text(),
            'caption'           => $this->text(),
            'llm_model'         => $this->string(100, true),
            'generation_count'  => $this->smallint(false, 0),
            'poster_path'       => $this->string(255, true),
            'status'            => $this->enum(['draft', 'publishing', 'published', 'failed'], 'draft'),
            'n8n_execution_id'  => $this->string(100, true),
            'facebook_post_id'  => $this->string(100, true),
            'post_url'          => $this->string(255, true),
            'error_message'     => $this->text(),
            'published_at'      => $this->datetime(),
            'created_by'        => $this->foreignId(),
        ] + $this->timestamps());
        $this->forge->addPrimaryKey('id');
        $this->forge->addKey('event_id', false, false, 'idx_facebook_posts_event');
        $this->foreignKey('event_id', 'events', 'id', 'CASCADE', 'CASCADE', 'fk_facebook_posts_event');
        $this->foreignKey('created_by', 'organizers', 'id', 'CASCADE', 'RESTRICT', 'fk_facebook_posts_created_by');
        $this->forge->createTable('facebook_posts', true);
    }

    public function down(): void
    {
        $this->forge->dropTable('facebook_posts', true);
    }
}
