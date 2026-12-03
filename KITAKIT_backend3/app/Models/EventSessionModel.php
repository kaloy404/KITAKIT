<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Agenda sessions of an event.
 * Table: event_sessions
 */
class EventSessionModel extends Model
{
    protected $table            = 'event_sessions';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'title',
        'description',
        'speaker',
        'location',
        'starts_at',
        'ends_at',
        'sort_order',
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
        'sort_order' => 'int',
    ];
}
