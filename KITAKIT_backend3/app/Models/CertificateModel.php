<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Issued certificates (one per registration).
 * Table: certificates
 */
class CertificateModel extends Model
{
    protected $table            = 'certificates';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'registration_id',
        'certificate_number',
        'file_path',
        'issued_at',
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
        'event_id'        => 'int',
        'registration_id' => 'int',
    ];
}
