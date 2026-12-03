<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Events (keeps the project's original columns: event_date, end_date, location,
 * venue_name, address, category, image).
 * Table: events
 */
class EventModel extends Model
{
    protected $table            = 'events';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = true;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'organizer_id',
        'title',
        'slug',
        'description',
        'category',
        'location',
        'venue_name',
        'address',
        'event_date',
        'end_date',
        'registration_opens_at',
        'registration_deadline',
        'capacity',
        'registration_type',
        'registration_fee',
        'payment_instructions',
        'payment_qr_path',
        'image',
        'pass_label',
        'status',
        'published_at',
        'cancelled_at',
        'cancellation_reason',
        'app_settings',
    ];

    protected $useTimestamps = true;
    protected $dateFormat    = 'datetime';
    protected $createdField  = 'created_at';
    protected $updatedField  = 'updated_at';
    protected $deletedField  = 'deleted_at';

    /**
     * Field casting (CodeIgniter 4.5+). Ignored on older versions.
     *
     * @var array<string, string>
     */
    protected array $casts = [
        'id'               => 'int',
        'organizer_id'     => 'int',
        'capacity'         => '?int',
    ];
}
