<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Evaluation form of an event (one per event).
 * Table: evaluation_forms
 */
class EvaluationFormModel extends Model
{
    protected $table            = 'evaluation_forms';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'title',
        'instructions',
        'opens_at',
        'closes_at',
        'is_active',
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
        'id'        => 'int',
        'event_id'  => 'int',
        'is_active' => 'bool',
    ];
}
