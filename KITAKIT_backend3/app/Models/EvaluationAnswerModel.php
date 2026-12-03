<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Answers within an evaluation response.
 * Table: evaluation_answers
 */
class EvaluationAnswerModel extends Model
{
    protected $table            = 'evaluation_answers';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'evaluation_response_id',
        'evaluation_question_id',
        'rating_value',
        'text_value',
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
        'id'                     => 'int',
        'evaluation_response_id' => 'int',
        'evaluation_question_id' => 'int',
        'rating_value'           => '?int',
    ];
}
