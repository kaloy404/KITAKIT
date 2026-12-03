<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Organizer accounts (event owners).
 * Table: organizers
 */
class OrganizerModel extends Model
{
    protected $table            = 'organizers';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = true;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'name',
        'email',
        'password',
        'organization_name',
        'contact_number',
        'country',
        'country_confirmed_at',
        'is_active',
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
        'id'        => 'int',
        'is_active' => 'bool',
    ];

    /**
     * Removes the password hash before a row is returned to a client.
     *
     * @param array<string, mixed>|null $row
     *
     * @return array<string, mixed>|null
     */
    public static function present(?array $row): ?array
    {
        if ($row === null) {
            return null;
        }

        unset($row['password'], $row['password_hash']);

        return $row;
    }
}
