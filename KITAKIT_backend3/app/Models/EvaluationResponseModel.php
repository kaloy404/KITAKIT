<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Submitted evaluations (one per form and registration).
 * Table: evaluation_responses
 */
class EvaluationResponseModel extends Model
{
    protected $table            = 'evaluation_responses';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'evaluation_form_id',
        'registration_id',
        'submitted_at',
    ];

    protected $useTimestamps = false;
    protected $dateFormat    = 'datetime';
    protected $createdField  = '';
    protected $updatedField  = '';

    /**
     * Field casting (CodeIgniter 4.5+). Ignored on older versions.
     *
     * @var array<string, string>
     */
    protected array $casts = [
        'id'                 => 'int',
        'evaluation_form_id' => 'int',
        'registration_id'    => 'int',
    ];
}
