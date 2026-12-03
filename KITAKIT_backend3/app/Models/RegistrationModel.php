<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Participant registrations to events.
 * Table: registrations
 */
class RegistrationModel extends Model
{
    protected $table            = 'registrations';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'participant_id',
        'registration_code',
        'qr_token',
        'access_token',
        'source',
        'status',
        'confirmed_at',
        'cancelled_at',
        'cancelled_by',
        'cancellation_reason',
        'answers',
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
        'id'             => 'int',
        'event_id'       => 'int',
        'participant_id' => 'int',
        'cancelled_by'   => '?int',
    ];
}
