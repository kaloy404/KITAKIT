<?php
/**
 * @var array  $event
 * @var array  $registration
 * @var array  $payment
 * @var string $fullName
 * @var string $schedule
 * @var string $portalLink
 * @var bool   $verified
 * @var bool   $hasPass
 */
?>
<p>Hi <?= esc($fullName) ?>,</p>

<?php if ($verified): ?>
    <p>Good news! Your payment of <strong><?= esc(kitakit_money($payment['amount'])) ?></strong> has been
        <strong style="color:#047857;">verified</strong> and your registration is confirmed.</p>
    <?php if ($hasPass): ?>
        <p>Your <?= esc($event['pass_label']) ?> is attached. Show its QR code at the check-in kiosk.</p>
    <?php endif; ?>
<?php else: ?>
    <p>We could not verify your payment<?= $payment['reference_number'] ? ' (reference ' . esc($payment['reference_number']) . ')' : '' ?>.</p>
    <?php if (! empty($payment['remarks'])): ?>
        <p style="padding:12px 14px;background:#fef2f2;border-left:4px solid #dc2626;"><strong>Organizer's note:</strong><br><?= nl2br(esc($payment['remarks'])) ?></p>
    <?php endif; ?>
    <p>Please submit a new proof of payment so we can confirm your slot.</p>
<?php endif; ?>

<?= view('emails/_event_details', ['event' => $event, 'schedule' => $schedule, 'registration' => $registration]) ?>
<?= view('emails/_button', ['url' => $portalLink, 'label' => $verified ? 'View my registration' : 'Submit a new proof of payment']) ?>
