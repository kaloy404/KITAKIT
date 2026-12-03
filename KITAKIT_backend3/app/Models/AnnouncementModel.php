<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Event announcements sent by email.
 * Table: announcements
 */
class AnnouncementModel extends Model
{
    protected $table            = 'announcements';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'type',
        'subject',
        'message',
        'audience',
        'scheduled_at',
        'status',
        'sent_at',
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
        'id'         => 'int',
        'event_id'   => 'int',
        'created_by' => 'int',
    ];
}
