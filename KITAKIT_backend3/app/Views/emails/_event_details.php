<?php
/**
 * Shared event summary block.
 *
 * @var array  $event
 * @var string $schedule
 * @var array  $registration
 */
?>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;border:1px solid #e5e7eb;border-radius:8px;">
    <tr>
        <td style="padding:14px 16px;">
            <div style="font-size:17px;font-weight:bold;color:#1f3a5f;"><?= esc($event['title']) ?></div>
            <div style="margin-top:6px;color:#374151;">&#128197; <?= esc($schedule) ?></div>
            <?php if (kitakit_event_venue($event) !== ''): ?>
                <div style="color:#374151;">&#128205; <?= esc(kitakit_event_venue($event)) ?></div>
            <?php endif; ?>
            <div style="margin-top:6px;color:#6b7280;font-size:13px;">Registration code: <strong><?= esc($registration['registration_code']) ?></strong></div>
        </td>
    </tr>
</table>
