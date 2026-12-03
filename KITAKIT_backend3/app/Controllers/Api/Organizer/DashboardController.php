<?php

namespace App\Controllers\Api\Organizer;

/**
 * GET /api/organizer/dashboard - overview of the organizer's own events.
 */
class DashboardController extends OrganizerBaseController
{
    public function index()
    {
        $db  = db_connect();
        $oid = $this->organizerId();
        $now = kitakit_now();

        $events = ['draft' => 0, 'published' => 0, 'cancelled' => 0, 'completed' => 0];
        foreach ($db->table('events')->select('status, COUNT(*) AS total')->where('organizer_id', $oid)->where('deleted_at', null)->groupBy('status')->get()->getResultArray() as $row) {
            $events[$row['status']] = (int) $row['total'];
        }

        $registrations = ['pending' => 0, 'confirmed' => 0, 'cancelled' => 0];
        $rows = $db->table('registrations r')
            ->select('r.status, COUNT(*) AS total')
            ->join('events e', 'e.id = r.event_id')
            ->where('e.organizer_id', $oid)->where('e.deleted_at', null)
            ->groupBy('r.status')
            ->get()->getResultArray();
        foreach ($rows as $row) {
            $registrations[$row['status']] = (int) $row['total'];
        }

        $awaitingPayments = $db->table('payments p')
            ->join('registrations r', 'r.id = p.registration_id')
            ->join('events e', 'e.id = r.event_id')
            ->where('e.organizer_id', $oid)->where('e.deleted_at', null)
            ->where('p.status', 'submitted')
            ->countAllResults();

        $upcoming = $db->table('events e')
            ->select("e.id, e.title, e.slug, e.status, e.category, e.location, e.venue_name, e.event_date, e.end_date, e.capacity,
                      (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status IN ('pending','confirmed')) AS active_registrations", false)
            ->where('e.organizer_id', $oid)->where('e.deleted_at', null)
            ->whereIn('e.status', ['draft', 'published'])
            ->where('e.end_date >=', $now)
            ->orderBy('e.event_date', 'ASC')
            ->limit(5)
            ->get()->getResultArray();

        $recentRegistrations = $db->table('registrations r')
            ->select('r.id, r.registration_code, r.status, r.created_at, e.id AS event_id, e.title AS event_title,
                      p.first_name, p.last_name, p.email')
            ->join('events e', 'e.id = r.event_id')
            ->join('participants p', 'p.id = r.participant_id')
            ->where('e.organizer_id', $oid)->where('e.deleted_at', null)
            ->orderBy('r.created_at', 'DESC')
            ->limit(10)
            ->get()->getResultArray();

        return $this->success([
            'events'                   => $events + ['total' => array_sum($events)],
            'registrations'            => $registrations + ['total' => array_sum($registrations)],
            'payments_awaiting_review' => $awaitingPayments,
            'upcoming_events'          => $upcoming,
            'recent_registrations'     => $recentRegistrations,
        ]);
    }
}
