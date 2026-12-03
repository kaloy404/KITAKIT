<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Hashed bearer tokens for admins and organizers.
 * Table: api_tokens
 */
class ApiTokenModel extends Model
{
    protected $table            = 'api_tokens';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'user_type',
        'user_id',
        'token_hash',
        'expires_at',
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
        'id'      => 'int',
        'user_id' => 'int',
    ];
}
