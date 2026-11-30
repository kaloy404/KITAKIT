<?php
/**
 * @var array  $event
 * @var array  $registration
 * @var string $fullName
 * @var string $schedule
 * @var string $portalLink
 * @var bool   $confirmed
 * @var bool   $hasPass
 * @var bool   $hasQrImage
 */
?>
<p>Hi <?= esc($fullName) ?>,</p>

<?php if ($confirmed): ?>
    <p>You're registered! We can't wait to see you.</p>
<?php else: ?>
    <p>Thank you for registering. Your slot is <strong>reserved but not yet confirmed</strong>. Please pay the registration fee
        of <strong><?= esc(kitakit_money($event['registration_fee'])) ?></strong> and upload your proof of payment.</p>
<?php endif; ?>

<?= view('emails/_event_details', ['event' => $event, 'schedule' => $schedule, 'registration' => $registration]) ?>

<?php if (! $confirmed): ?>
    <?php if (! empty($event['payment_instructions'])): ?>
        <p style="margin-bottom:4px;"><strong>How to pay</strong></p>
        <p style="margin-top:0;white-space:pre-line;"><?= esc($event['payment_instructions']) ?></p>
    <?php endif; ?>
    <?php if ($hasQrImage): ?>
        <p>A payment QR code is available on your registration page.</p>
    <?php endif; ?>
    <?= view('emails/_button', ['url' => $portalLink, 'label' => 'Submit proof of payment']) ?>
<?php else: ?>
    <?php if ($hasPass): ?>
        <p>Your <?= esc($event['pass_label']) ?> is attached. Show its QR code at the check-in kiosk.</p>
    <?php endif; ?>
    <?= view('emails/_button', ['url' => $portalLink, 'label' => 'View my registration']) ?>
<?php endif; ?>

<p style="color:#6b7280;font-size:13px;">Keep this email: the button above is your personal link to your registration, event pass, evaluation and certificate.</p>
