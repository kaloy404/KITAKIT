<?php
/**
 * @var array  $event
 * @var array  $registration
 * @var array  $announcement
 * @var string $fullName
 * @var string $schedule
 * @var string $portalLink
 */
$labels = [
    'reminder'        => 'Reminder',
    'schedule_change' => 'Schedule change',
    'venue_change'    => 'Venue change',
    'general'         => 'Announcement',
];
?>
<p style="display:inline-block;margin:0 0 12px;padding:3px 10px;background:#e0e7ff;color:#1f3a5f;border-radius:999px;font-size:12px;font-weight:bold;">
    <?= esc($labels[$announcement['type']] ?? 'Announcement') ?>
</p>
<p>Hi <?= esc($fullName) ?>,</p>
<h2 style="margin:0 0 10px;font-size:19px;color:#111827;"><?= esc($announcement['subject']) ?></h2>
<div><?= nl2br(esc($announcement['message'])) ?></div>

<?= view('emails/_event_details', ['event' => $event, 'schedule' => $schedule, 'registration' => $registration]) ?>
<?= view('emails/_button', ['url' => $portalLink, 'label' => 'View my registration']) ?>
