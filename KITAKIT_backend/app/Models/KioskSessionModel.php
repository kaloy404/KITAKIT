<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Authorised kiosk devices for check-in.
 * Table: kiosk_sessions
 */
class KioskSessionModel extends Model
{
    protected $table            = 'kiosk_sessions';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'kiosk_name',
        'device_token_hash',
        'activated_by',
        'activated_at',
        'last_seen_at',
        'status',
        'ended_at',
        'ended_by',
        'ip_address',
        'user_agent',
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
        'id'           => 'int',
        'event_id'     => 'int',
        'activated_by' => 'int',
        'ended_by'     => '?int',
    ];
}
