<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Libraries\Transaction;
use App\Models\PaymentModel;
use App\Models\RegistrationModel;
use CodeIgniter\HTTP\Files\UploadedFile;
use Throwable;

/**
 * Payment submission (participant) and review (organizer).
 * An uploaded proof never confirms a registration on its own; an organizer must verify it.
 */
class PaymentService
{
    private PaymentModel $payments;

    public function __construct()
    {
        helper('kitakit');
        $this->payments = new PaymentModel();
    }

    /**
     * Participant submits proof of payment for a pending registration.
     *
     * @param array<string, array<string, mixed>> $b
     * @param array<string, mixed>                $data method, reference_number
     *
     * @return array<string, mixed>
     */
    public function submit(array $b, array $data, ?UploadedFile $proof): array
    {
        $event        = $b['event'];
        $registration = $b['registration'];

        if ($event['registration_type'] !== 'paid') {
            throw ApiException::unprocessable('This event is free; no payment is needed.');
        }
        if (in_array($event['status'], ['cancelled', 'completed'], true)) {
            throw ApiException::unprocessable('Payments are closed for this event.');
        }
        if ($registration['status'] === 'confirmed') {
            throw ApiException::conflict('Your registration is already confirmed.');
        }
        if ($registration['status'] === 'cancelled') {
            throw ApiException::conflict('This registration was cancelled.');
        }

        $awaiting = $this->payments->where('registration_id', $registration['id'])->where('status', 'submitted')->first();
        if ($awaiting !== null) {
            throw ApiException::conflict('A payment is already awaiting review. Please wait for the organizer.');
        }

        $file = (new FileStorage())->store($proof, 'payments/' . $event['id'], FileStorage::PROOFS, 'proof');

        $id = $this->payments->insert([
            'registration_id'  => $registration['id'],
            'amount'           => $event['registration_fee'],
            'method'           => $data['method'],
            'reference_number' => $data['reference_number'] ?? null ?: null,
            'proof_path'       => $file['path'],
            'status'           => 'submitted',
        ], true);

        return $this->payments->find($id);
    }

    /**
     * Organizer verifies a submitted payment; the registration becomes confirmed.
     *
     * @param array<string, mixed>                $payment
     * @param array<string, array<string, mixed>> $b
     *
     * @return array{payment: array<string, mixed>, bundle: array<string, array<string, mixed>>}
     */
    public function verify(array $payment, array $b, int $organizerId, ?string $remarks = null): array
    {
        if ($payment['status'] !== 'submitted') {
            throw ApiException::conflict('Only payments awaiting review can be verified (current status: ' . $payment['status'] . ').');
        }
        if ($b['registration']['status'] === 'cancelled') {
            throw ApiException::conflict('This registration was cancelled. Confirm the registration again before verifying the payment.');
        }

        Transaction::run(function () use ($payment, $b, $organizerId, $remarks): void {
            $now = kitakit_now();
            $this->payments->update($payment['id'], [
                'status'      => 'verified',
                'reviewed_by' => $organizerId,
                'reviewed_at' => $now,
                'remarks'     => $remarks ?: null,
            ]);

            if ($b['registration']['status'] === 'pending') {
                (new RegistrationModel())->update($b['registration']['id'], ['status' => 'confirmed', 'confirmed_at' => $now]);
            }
        });

        return $this->afterReview((int) $payment['id'], (int) $b['registration']['id']);
    }

    /**
     * @param array<string, mixed>                $payment
     * @param array<string, array<string, mixed>> $b
     *
     * @return array{payment: array<string, mixed>, bundle: array<string, array<string, mixed>>}
     */
    public function reject(array $payment, array $b, int $organizerId, string $remarks): array
    {
        if ($payment['status'] !== 'submitted') {
            throw ApiException::conflict('Only payments awaiting review can be rejected (current status: ' . $payment['status'] . ').');
        }

        $this->payments->update($payment['id'], [
            'status'      => 'rejected',
            'reviewed_by' => $organizerId,
            'reviewed_at' => kitakit_now(),
            'remarks'     => $remarks,
        ]);

        return $this->afterReview((int) $payment['id'], (int) $b['registration']['id']);
    }

    /**
     * Organizer records an on-site (cash) payment that is verified immediately.
     *
     * @param array<string, array<string, mixed>> $b
     * @param array<string, mixed>                $data method, reference_number, amount, remarks
     *
     * @return array{payment: array<string, mixed>, bundle: array<string, array<string, mixed>>}
     */
    public function recordOnsite(array $b, array $data, int $organizerId): array
    {
        if ($b['event']['registration_type'] !== 'paid') {
            throw ApiException::unprocessable('This event is free; no payment is needed.');
        }
        if ($b['registration']['status'] === 'cancelled') {
            throw ApiException::conflict('This registration was cancelled.');
        }

        $verified = $this->payments->where('registration_id', $b['registration']['id'])->where('status', 'verified')->first();
        if ($verified !== null) {
            throw ApiException::conflict('A verified payment already exists for this registration.');
        }

        $paymentId = Transaction::run(function () use ($b, $data, $organizerId): int {
            $now = kitakit_now();
            $id  = (int) $this->payments->insert([
                'registration_id'  => $b['registration']['id'],
                'amount'           => $data['amount'] ?? $b['event']['registration_fee'],
                'method'           => $data['method'] ?? 'cash',
                'reference_number' => $data['reference_number'] ?? null ?: null,
                'proof_path'       => null,
                'status'           => 'verified',
                'reviewed_by'      => $organizerId,
                'reviewed_at'      => $now,
                'remarks'          => $data['remarks'] ?? null ?: 'Recorded on-site by organizer.',
            ], true);

            // Any submission still waiting for review is superseded.
            $this->payments->where('registration_id', $b['registration']['id'])
                ->where('status', 'submitted')
                ->set(['status' => 'rejected', 'reviewed_by' => $organizerId, 'reviewed_at' => $now, 'remarks' => 'Superseded by an on-site payment.'])
                ->update();

            if ($b['registration']['status'] === 'pending') {
                (new RegistrationModel())->update($b['registration']['id'], ['status' => 'confirmed', 'confirmed_at' => $now]);
            }

            return $id;
        });

        return $this->afterReview($paymentId, (int) $b['registration']['id']);
    }

    /**
     * @return array{payment: array<string, mixed>, bundle: array<string, array<string, mixed>>}
     */
    private function afterReview(int $paymentId, int $registrationId): array
    {
        $payment = $this->payments->find($paymentId);
        $bundle  = (new RegistrationService())->bundle($registrationId);

        try {
            if ($bundle['registration']['status'] === 'confirmed') {
                (new EventPassService())->generate($bundle);
            }
            (new NotificationService())->paymentUpdate($bundle, $payment);
        } catch (Throwable $e) {
            log_message('error', 'Payment follow-up failed: {message}', ['message' => $e->getMessage()]);
        }

        return ['payment' => $payment, 'bundle' => $bundle];
    }
}
