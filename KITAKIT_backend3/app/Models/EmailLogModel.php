<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Delivery log of every outgoing email.
 * Table: email_logs
 */
class EmailLogModel extends Model
{
    protected $table            = 'email_logs';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'registration_id',
        'announcement_id',
        'recipient_email',
        'type',
        'subject',
        'status',
        'attempts',
        'error_message',
        'sent_at',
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
        'event_id'        => '?int',
        'registration_id' => '?int',
        'announcement_id' => '?int',
        'attempts'        => 'int',
    ];
}
