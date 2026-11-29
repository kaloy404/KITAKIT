<?php

namespace App\Models;

use CodeIgniter\Model;

class OrganizerModel extends Model
{
    protected $table = 'organizers';
    protected $primaryKey = 'id';

    protected $allowedFields = [
        'name',
        'email',
        'password',
        'organization_name',
        'contact_number',
        'is_active'
    ];

    protected $useTimestamps = true;
    protected $createdField = 'created_at';
    protected $updatedField = 'updated_at';
}
