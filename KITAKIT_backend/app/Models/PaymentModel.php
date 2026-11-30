<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Payment submissions and reviews.
 * Table: payments
 */
class PaymentModel extends Model
{
    protected $table            = 'payments';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'registration_id',
        'amount',
        'method',
        'reference_number',
        'proof_path',
        'status',
        'reviewed_by',
        'reviewed_at',
        'remarks',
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
        'reviewed_by'     => '?int',
    ];
}
