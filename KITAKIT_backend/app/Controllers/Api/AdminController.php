<?php

namespace App\Controllers\Api;

use App\Controllers\BaseController;
use App\Models\OrganizerModel;

class AdminController extends BaseController
{
    public function organizers()
    {
        $organizers = (new OrganizerModel())
            ->select(
                'id, name, email, organization_name, contact_number, is_active, created_at'
            )
            ->orderBy('created_at', 'DESC')
            ->findAll();

        return $this->response->setJSON([
            'status' => 'success',
            'count' => count($organizers),
            'organizers' => $organizers
        ]);
    }
}
