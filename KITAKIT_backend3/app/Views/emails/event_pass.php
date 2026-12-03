<?php
/**
 * @var array  $event
 * @var array  $registration
 * @var string $fullName
 * @var string $schedule
 * @var string $portalLink
 * @var bool   $hasPass
 */
?>
<p>Hi <?= esc($fullName) ?>,</p>
<p>Your registration is <strong>confirmed</strong>.
    <?php if ($hasPass): ?>Your <?= esc($event['pass_label']) ?> is attached to this email.<?php endif; ?>
    Present the QR code at the check-in kiosk on the day of the event.</p>

<?= view('emails/_event_details', ['event' => $event, 'schedule' => $schedule, 'registration' => $registration]) ?>
<?= view('emails/_button', ['url' => $portalLink, 'label' => 'Open my event pass']) ?>
