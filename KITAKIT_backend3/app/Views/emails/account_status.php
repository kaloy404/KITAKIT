<?php
/**
 * Organizer account activated or deactivated by an administrator.
 *
 * @var string $name
 * @var bool   $active
 * @var string $reason
 * @var string $notes
 * @var string $loginLink
 */
?>
<p>Hi <?= esc($name) ?>,</p>

<?php if ($active): ?>
    <p>Your KITAKIT organizer account has been <strong style="color:#047857;">reactivated</strong>. You can sign in and manage your events again.</p>
<?php else: ?>
    <p>Your KITAKIT organizer account has been <strong style="color:#b91c1c;">deactivated</strong> by the platform administrator. You can no longer sign in to the organizer workspace.</p>
<?php endif; ?>

<p style="padding:12px 14px;background:#f8f5f1;border-left:4px solid #c2410c;"><strong>Reason:</strong> <?= esc($reason) ?>
<?php if ($notes !== ''): ?><br><?= nl2br(esc($notes)) ?><?php endif; ?></p>

<p>If you have questions about this decision, reply to this e-mail or contact platform support.</p>

<?php if ($active): ?>
    <?= view('emails/_button', ['url' => $loginLink, 'label' => 'Sign in to KITAKIT']) ?>
<?php endif; ?>
