<?php

namespace App\Controllers\Api\Organizer;

use App\Exceptions\ApiException;
use App\Libraries\SignedUrl;
use App\Models\PaymentModel;
use App\Services\FileStorage;
use App\Services\PaymentService;

/**
 * Payment review for an organizer's paid events.
 */
class PaymentController extends OrganizerBaseController
{
    /**
     * GET /api/organizer/events/{eventId}/payments?status=submitted|verified|rejected&q=
     */
    public function index(int $eventId)
    {
        $this->ownedEvent($eventId);

        $model = (new PaymentModel())
            ->select('payments.*, registrations.registration_code, registrations.status AS registration_status,
                      participants.first_name, participants.middle_name, participants.last_name, participants.email')
            ->join('registrations', 'registrations.id = payments.registration_id')
            ->join('participants', 'participants.id = registrations.participant_id')
            ->where('registrations.event_id', $eventId);

        $status = $this->request->getGet('status');
        if (in_array($status, ['submitted', 'verified', 'rejected'], true)) {
            $model->where('payments.status', $status);
        }
        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()
                ->like('participants.first_name', $q)->orLike('participants.last_name', $q)
                ->orLike('participants.email', $q)->orLike('registrations.registration_code', $q)
                ->orLike('payments.reference_number', $q)
                ->groupEnd();
        }

        // Oldest submissions first so they are reviewed in order.
        $model->orderBy('payments.status = \'submitted\'', 'DESC', false)->orderBy('payments.created_at', 'ASC');
        [$rows, $meta] = $this->paginateModel($model, 25);

        return $this->success(array_map(fn (array $row): array => $this->present($eventId, $row), $rows), 'OK', 200, $meta);
    }

    /**
     * GET /api/organizer/events/{eventId}/payments/{id}
     */
    public function show(int $eventId, int $id)
    {
        $event   = $this->ownedEvent($eventId);
        $payment = $this->findPayment($eventId, $id);
        $bundle  = $this->registrationBundle($event, $payment['registration_id']);

        return $this->success($this->present($eventId, $payment) + [
            'registration' => array_diff_key($bundle['registration'], ['qr_token' => 1, 'access_token' => 1]),
            'participant'  => $bundle['participant'],
        ]);
    }

    /**
     * GET /api/organizer/events/{eventId}/payments/{id}/proof
     */
    public function proof(int $eventId, int $id)
    {
        $this->ownedEvent($eventId);
        $payment = $this->findPayment($eventId, $id);

        return $this->sendFile((string) (new FileStorage())->absolute($payment['proof_path']));
    }

    /**
     * POST /api/organizer/events/{eventId}/payments/{id}/verify {remarks?}
     */
    public function verify(int $eventId, int $id)
    {
        $event   = $this->ownedEvent($eventId);
        $payment = $this->findPayment($eventId, $id);
        $data    = $this->validateOrFail($this->payload(), ['remarks' => 'permit_empty|string|max_length[2000]']);

        $result = (new PaymentService())->verify($payment, $this->registrationBundle($event, $payment['registration_id']), $this->organizerId(), $data['remarks'] ?? null);

        return $this->success($this->present($eventId, $result['payment']), 'Payment verified. The registration is now confirmed and the pass was emailed.');
    }

    /**
     * POST /api/organizer/events/{eventId}/payments/{id}/reject {remarks}
     */
    public function reject(int $eventId, int $id)
    {
        $event   = $this->ownedEvent($eventId);
        $payment = $this->findPayment($eventId, $id);
        $data    = $this->validateOrFail($this->payload(), ['remarks' => 'required|string|min_length[3]|max_length[2000]'], [
            'remarks' => ['required' => 'Tell the participant why the payment was rejected.'],
        ]);

        $result = (new PaymentService())->reject($payment, $this->registrationBundle($event, $payment['registration_id']), $this->organizerId(), $data['remarks']);

        return $this->success($this->present($eventId, $result['payment']), 'Payment rejected. The participant was notified.');
    }

    /**
     * POST /api/organizer/events/{eventId}/registrations/{registrationId}/payments
     * {method?: "cash", reference_number?, amount?, remarks?} - records an on-site payment as verified.
     */
    public function recordOnsite(int $eventId, int $registrationId)
    {
        $event  = $this->ownedEvent($eventId);
        $bundle = $this->registrationBundle($event, $registrationId);
        $data   = $this->validateOrFail($this->payload(), [
            'method'           => 'permit_empty|string|max_length[50]',
            'reference_number' => 'permit_empty|string|max_length[100]',
            'amount'           => 'permit_empty|decimal|greater_than[0]',
            'remarks'          => 'permit_empty|string|max_length[2000]',
        ]);

        $data = array_filter($data, static fn ($value): bool => $value !== '' && $value !== null);
        $result = (new PaymentService())->recordOnsite($bundle, $data, $this->organizerId());

        return $this->created($this->present($eventId, $result['payment']), 'Payment recorded and registration confirmed.');
    }

    // ------------------------------------------------------------------

    /**
     * @return array<string, mixed>
     */
    private function findPayment(int $eventId, int $id): array
    {
        $payment = (new PaymentModel())
            ->select('payments.*')
            ->join('registrations', 'registrations.id = payments.registration_id')
            ->where('registrations.event_id', $eventId)
            ->where('payments.id', $id)
            ->first();

        if ($payment === null) {
            throw ApiException::notFound('Payment');
        }

        return $payment;
    }

    /**
     * @param array<string, mixed> $payment
     *
     * @return array<string, mixed>
     */
    private function present(int $eventId, array $payment): array
    {
        $payment['proof_url'] = $payment['proof_path']
            ? SignedUrl::make("api/organizer/events/{$eventId}/payments/{$payment['id']}/proof")
            : null;
        unset($payment['proof_path']);

        if (isset($payment['first_name'])) {
            $payment['full_name'] = kitakit_full_name($payment, false);
        }

        return $payment;
    }
}
