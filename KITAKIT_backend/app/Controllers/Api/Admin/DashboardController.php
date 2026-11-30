<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\BaseApiController;

/**
 * GET /api/admin/dashboard - system-wide totals for administrators.
 */
class DashboardController extends BaseApiController
{
    public function index()
    {
        $db = db_connect();

        $organizers = $db->table('organizers')
            ->select('SUM(is_active = 1) AS active, SUM(is_active = 0) AS inactive, COUNT(*) AS total')
            ->where('deleted_at', null)
            ->get()->getRowArray();

        $events = ['draft' => 0, 'published' => 0, 'cancelled' => 0, 'completed' => 0];
        foreach ($db->table('events')->select('status, COUNT(*) AS total')->where('deleted_at', null)->groupBy('status')->get()->getResultArray() as $row) {
            $events[$row['status']] = (int) $row['total'];
        }

        $registrations = ['pending' => 0, 'confirmed' => 0, 'cancelled' => 0];
        foreach ($db->table('registrations')->select('status, COUNT(*) AS total')->groupBy('status')->get()->getResultArray() as $row) {
            $registrations[$row['status']] = (int) $row['total'];
        }

        $verifiedAmount = (float) ($db->table('payments')->selectSum('amount', 'total')->where('status', 'verified')->get()->getRow()->total ?? 0);

        $recent = $db->table('events e')
            ->select('e.id, e.title, e.slug, e.status, e.category, e.starts_at AS event_date, e.ends_at AS end_date, e.created_at, o.name AS organizer_name, o.organization_name')
            ->join('organizers o', 'o.id = e.organizer_id', 'left')
            ->where('e.deleted_at', null)
            ->orderBy('e.created_at', 'DESC')
            ->limit(5)
            ->get()->getResultArray();

        $upcoming = $db->table('events e')
            ->select('e.id, e.title, e.slug, e.status, e.category, e.starts_at AS event_date, e.ends_at AS end_date, e.venue AS location, e.venue AS venue_name, o.name AS organizer_name')
            ->join('organizers o', 'o.id = e.organizer_id', 'left')
            ->where('e.deleted_at', null)
            ->where('e.status', 'published')
            ->where('e.starts_at >=', kitakit_now())
            ->orderBy('e.starts_at', 'ASC')
            ->limit(5)
            ->get()->getResultArray();
        return $this->success([
            'organizers' => [
                'total'    => (int) ($organizers['total'] ?? 0),
                'active'   => (int) ($organizers['active'] ?? 0),
                'inactive' => (int) ($organizers['inactive'] ?? 0),
            ],
            'events'        => $events + ['total' => array_sum($events)],
            'registrations' => $registrations + ['total' => array_sum($registrations)],
            'participants'  => $db->table('participants')->countAllResults(),
            'payments'      => [
                'awaiting_review' => $db->table('payments')->where('status', 'submitted')->countAllResults(),
                'verified_amount' => round($verifiedAmount, 2),
            ],
            'recent_events'   => $recent,
            'upcoming_events' => $upcoming,
        ]);
    }
}
