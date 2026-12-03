<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Recorded check-ins.
 * Table: attendance_records
 */
class AttendanceRecordModel extends Model
{
    protected $table            = 'attendance_records';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'registration_id',
        'checkin_window_id',
        'kiosk_session_id',
        'method',
        'checked_in_at',
        'recorded_by',
        'checked_out_at',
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
        'id'                => 'int',
        'event_id'          => 'int',
        'registration_id'   => 'int',
        'checkin_window_id' => 'int',
        'kiosk_session_id'  => '?int',
        'recorded_by'       => '?int',
    ];
}
