<?php

namespace App\Database\Seeds;

use App\Models\CheckinWindowModel;
use App\Models\EvaluationFormModel;
use App\Models\EvaluationQuestionModel;
use App\Models\EventModel;
use App\Models\EventSessionModel;
use App\Models\KioskSessionModel;
use App\Models\OrganizerModel;
use App\Models\ParticipantModel;
use App\Models\PaymentModel;
use App\Models\RegistrationModel;
use CodeIgniter\CLI\CLI;
use CodeIgniter\Database\Seeder;

/**
 * Demo data for frontend development:  php spark db:seed DemoSeeder
 *
 * Creates (for the first organizer, or demo@kitakit.local / password123):
 *   - a free event happening today with an open check-in window, 5 confirmed participants and an active kiosk
 *   - a paid workshop next week with 2 pending registrations (one has a payment awaiting review)
 *   - an upcoming draft event
 * Prints the kiosk token and participant access tokens so you can try every flow.
 */
class DemoSeeder extends Seeder
{
    public function run()
    {
        helper('kitakit');

        $organizers = new OrganizerModel();
        $organizer  = $organizers->orderBy('id', 'ASC')->first();

        if ($organizer === null) {
            $id = $organizers->insert([
                'name'              => 'Demo Organizer',
                'email'             => 'demo@kitakit.local',
                'password'          => password_hash('password123', PASSWORD_DEFAULT),
                'organization_name' => 'KITAKIT Demo Org',
                'contact_number'    => '09170000000',
                'is_active'         => 1,
            ], true);
            $organizer = $organizers->find($id);
            CLI::write('Organizer created: demo@kitakit.local / password123', 'yellow');
        }

        $oid    = (int) $organizer['id'];
        $events = new EventModel();
        $now    = time();
        $fmt    = static fn (int $timestamp): string => date('Y-m-d H:i:s', $timestamp);
        $suffix = strtolower(kitakit_random_code(4));

        // 1. Free event happening today
        $todayId = $events->insert([
            'organizer_id'          => $oid,
            'title'                 => 'KITAKIT Community Tech Day',
            'slug'                  => 'kitakit-community-tech-day-' . $suffix,
            'description'           => 'A full day of talks and workshops for student developers.',
            'category'              => 'Technology',
            'location'              => 'Quezon City',
            'venue_name'            => 'University Function Hall',
            'address'               => 'University Avenue, Diliman, Quezon City',
            'event_date'            => $fmt($now - 3600),
            'end_date'              => $fmt($now + 8 * 3600),
            'registration_opens_at' => $fmt($now - 14 * 86400),
            'registration_deadline' => $fmt($now + 4 * 3600),
            'capacity'              => 150,
            'registration_type'     => 'free',
            'pass_label'            => 'Event Pass',
            'status'                => 'published',
            'published_at'          => $fmt($now - 14 * 86400),
        ], true);

        $sessions = new EventSessionModel();
        $morning  = $sessions->insert([
            'event_id' => $todayId, 'title' => 'Opening Keynote', 'speaker' => 'Dr. Maria Santos',
            'location' => 'Main Hall', 'starts_at' => $fmt($now - 3600), 'ends_at' => $fmt($now + 2 * 3600), 'sort_order' => 1,
        ], true);
        $sessions->insert([
            'event_id' => $todayId, 'title' => 'Hands-on: Building APIs with CodeIgniter 4', 'speaker' => 'Juan Dela Cruz',
            'location' => 'Lab 2', 'starts_at' => $fmt($now + 3 * 3600), 'ends_at' => $fmt($now + 7 * 3600), 'sort_order' => 2,
        ]);

        $windows = new CheckinWindowModel();
        $windows->insert([
            'event_id' => $todayId, 'event_session_id' => $morning, 'label' => 'Morning check-in',
            'opens_at' => $fmt($now - 2 * 3600), 'closes_at' => $fmt($now + 3 * 3600), 'counts_for_certificate' => 1,
        ]);
        $windows->insert([
            'event_id' => $todayId, 'event_session_id' => null, 'label' => 'Afternoon check-in',
            'opens_at' => $fmt($now + 3 * 3600), 'closes_at' => $fmt($now + 8 * 3600), 'counts_for_certificate' => 1,
        ]);

        $formId = (new EvaluationFormModel())->insert([
            'event_id' => $todayId, 'title' => 'Tech Day Evaluation', 'instructions' => 'Tell us how we did!',
            'is_active' => 1,
        ], true);
        $questions = new EvaluationQuestionModel();
        $questions->insert(['evaluation_form_id' => $formId, 'question_text' => 'How would you rate the event overall?', 'type' => 'rating', 'rating_scale' => 5, 'is_required' => 1, 'sort_order' => 0]);
        $questions->insert(['evaluation_form_id' => $formId, 'question_text' => 'How useful were the sessions?', 'type' => 'rating', 'rating_scale' => 5, 'is_required' => 1, 'sort_order' => 1]);
        $questions->insert(['evaluation_form_id' => $formId, 'question_text' => 'What should we improve?', 'type' => 'text', 'rating_scale' => 5, 'is_required' => 0, 'sort_order' => 2]);

        // 2. Paid workshop next week
        $paidId = $events->insert([
            'organizer_id'          => $oid,
            'title'                 => 'UI/UX Design Workshop',
            'slug'                  => 'ui-ux-design-workshop-' . $suffix,
            'description'           => 'A practical workshop on designing friendly interfaces.',
            'category'              => 'Workshop',
            'location'              => 'Makati City',
            'venue_name'            => 'Innovation Hub, Room 301',
            'event_date'            => $fmt($now + 7 * 86400),
            'end_date'              => $fmt($now + 7 * 86400 + 6 * 3600),
            'registration_deadline' => $fmt($now + 5 * 86400),
            'capacity'              => 40,
            'registration_type'     => 'paid',
            'registration_fee'      => 500,
            'payment_instructions'  => "Send PHP 500 via GCash to 0917 000 0000 (KITAKIT Demo Org).\nUpload a screenshot of your receipt.",
            'pass_label'            => 'Workshop Pass',
            'status'                => 'published',
            'published_at'          => $fmt($now - 86400),
        ], true);

        // 3. Draft
        $events->insert([
            'organizer_id'      => $oid,
            'title'             => 'Year-End Hackathon',
            'slug'              => 'year-end-hackathon-' . $suffix,
            'description'       => 'Draft event - not visible publicly yet.',
            'category'          => 'Competition',
            'location'          => 'To be announced',
            'event_date'        => $fmt($now + 30 * 86400),
            'end_date'          => $fmt($now + 31 * 86400),
            'registration_type' => 'free',
            'pass_label'        => 'Hacker Pass',
            'status'            => 'draft',
        ]);

        // Participants
        $people = [
            ['Ana', 'Reyes', 'Bautista', 'University of the Philippines', 'Student'],
            ['Carlo', null, 'Mendoza', 'Ateneo de Manila University', 'Student'],
            ['Bea', 'Lim', 'Garcia', 'Acme Software Inc.', 'Developer'],
            ['Diego', 'Cruz', 'Ramos', 'Mapúa University', 'Student'],
            ['Elena', null, 'Torres', 'City IT Office', 'Analyst'],
            ['Franco', 'Villanueva', 'Aquino', 'Freelance', 'Designer'],
            ['Gia', null, 'Navarro', 'De La Salle University', 'Student'],
        ];

        $participantModel  = new ParticipantModel();
        $registrationModel = new RegistrationModel();
        $tokens            = [];

        foreach ($people as $i => [$first, $middle, $last, $org, $position]) {
            $email = strtolower($first . '.' . $last) . '.' . $suffix . '@example.com';
            $pid   = $participantModel->insert([
                'first_name' => $first, 'middle_name' => $middle, 'last_name' => $last, 'email' => $email,
                'contact_number' => '0917' . str_pad((string) ($i + 1), 7, '0', STR_PAD_LEFT),
                'organization' => $org, 'position' => $position,
            ], true);

            $isPaid = $i >= 5;
            $access = kitakit_random_token();
            $rid    = $registrationModel->insert([
                'event_id'          => $isPaid ? $paidId : $todayId,
                'participant_id'    => $pid,
                'registration_code' => 'KIT-' . kitakit_random_code(8),
                'qr_token'          => kitakit_random_token(),
                'access_token'      => $access,
                'source'            => $i % 2 === 0 ? 'link' : 'qr',
                'status'            => $isPaid ? 'pending' : 'confirmed',
                'confirmed_at'      => $isPaid ? null : $fmt($now - 86400),
            ], true);

            if ($i === 5) {
                (new PaymentModel())->insert([
                    'registration_id' => $rid, 'amount' => 500, 'method' => 'gcash',
                    'reference_number' => '1234567890123', 'proof_path' => null, 'status' => 'submitted',
                ]);
            }

            $tokens[] = [$first . ' ' . $last, $isPaid ? 'paid workshop (pending)' : 'tech day (confirmed)', $access];
        }

        // Kiosk for today's event
        $kioskToken = kitakit_random_token();
        (new KioskSessionModel())->insert([
            'event_id'          => $todayId,
            'kiosk_name'        => 'Main entrance',
            'device_token_hash' => kitakit_hash_token($kioskToken),
            'activated_by'      => $oid,
            'activated_at'      => $fmt($now),
            'status'            => 'active',
        ]);

        CLI::newLine();
        CLI::write('Demo data created for organizer #' . $oid . ' (' . $organizer['email'] . ')', 'green');
        CLI::write('Kiosk token (X-Kiosk-Token): ' . $kioskToken, 'cyan');
        CLI::newLine();
        CLI::write('Participant portal tokens (GET /api/participant/{token}):');
        foreach ($tokens as [$name, $where, $token]) {
            CLI::write(sprintf('  %-18s %-26s %s', $name, $where, $token));
        }
    }
}
