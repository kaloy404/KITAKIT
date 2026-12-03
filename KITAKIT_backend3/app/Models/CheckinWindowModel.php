<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Check-in windows of an event or session.
 * Table: checkin_windows
 */
class CheckinWindowModel extends Model
{
    protected $table            = 'checkin_windows';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'event_session_id',
        'label',
        'opens_at',
        'closes_at',
        'counts_for_certificate',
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
        'id'                     => 'int',
        'event_id'               => 'int',
        'event_session_id'       => '?int',
        'counts_for_certificate' => 'bool',
    ];
}
