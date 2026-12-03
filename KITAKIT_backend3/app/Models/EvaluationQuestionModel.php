<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Questions of an evaluation form.
 * Table: evaluation_questions
 */
class EvaluationQuestionModel extends Model
{
    protected $table            = 'evaluation_questions';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'evaluation_form_id',
        'question_text',
        'type',
        'rating_scale',
        'is_required',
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
        'id'                 => 'int',
        'evaluation_form_id' => 'int',
        'rating_scale'       => 'int',
        'is_required'        => 'bool',
        'sort_order'         => 'int',
    ];
}
