<?php
/**
 * @var array  $event
 * @var array  $registration
 * @var array  $certificate
 * @var string $fullName
 * @var string $schedule
 * @var string $portalLink
 */
?>
<p>Hi <?= esc($fullName) ?>,</p>
<p>Congratulations! Your certificate for <strong><?= esc($event['title']) ?></strong> is attached to this email.</p>
<p style="color:#6b7280;font-size:13px;">Certificate No. <strong><?= esc($certificate['certificate_number']) ?></strong></p>

<?= view('emails/_button', ['url' => $portalLink, 'label' => 'Download my certificate']) ?>
