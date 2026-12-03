<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Audit trail of manual attendance corrections.
 * Table: attendance_corrections
 */
class AttendanceCorrectionModel extends Model
{
    protected $table            = 'attendance_corrections';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'attendance_record_id',
        'registration_id',
        'checkin_window_id',
        'action',
        'previous_checked_in_at',
        'new_checked_in_at',
        'reason',
        'corrected_by',
    ];

    protected $useTimestamps = true;
    protected $dateFormat    = 'datetime';
    protected $createdField  = 'created_at';
    protected $updatedField  = '';

    /**
     * Field casting (CodeIgniter 4.5+). Ignored on older versions.
     *
     * @var array<string, string>
     */
    protected array $casts = [
        'id'                   => 'int',
        'attendance_record_id' => '?int',
        'registration_id'      => 'int',
        'checkin_window_id'    => 'int',
        'corrected_by'         => 'int',
    ];
}
