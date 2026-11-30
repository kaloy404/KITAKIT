<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Facebook post drafts and publishing status.
 * Table: facebook_posts
 */
class FacebookPostModel extends Model
{
    protected $table            = 'facebook_posts';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'generated_caption',
        'caption',
        'llm_model',
        'generation_count',
        'poster_path',
        'status',
        'n8n_execution_id',
        'facebook_post_id',
        'post_url',
        'error_message',
        'published_at',
        'created_by',
    ];

    protected $useTimestamps = true;
    protected $dateFormat    = 'datetime';
    protected $createdField  = 'created_at';
    protected $updatedField  = 'updated_at';

    /**
     * Field casting (CodeIgniter 4.5+). Ignored on older versions.
     *
     * @var array<string, string>
     */
    protected array $casts = [
        'id'               => 'int',
        'event_id'         => 'int',
        'generation_count' => 'int',
        'created_by'       => 'int',
    ];
}
