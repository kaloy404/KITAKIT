<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Generated event pass files (one per registration).
 * Table: event_passes
 */
class EventPassModel extends Model
{
    protected $table            = 'event_passes';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'registration_id',
        'file_path',
        'generated_at',
        'downloaded_at',
        'last_emailed_at',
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
        'id'              => 'int',
        'registration_id' => 'int',
    ];
}
