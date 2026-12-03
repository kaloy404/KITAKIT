<?php
/**
 * @var array  $event
 * @var array  $registration
 * @var array  $form
 * @var string $fullName
 * @var string $schedule
 * @var string $evaluationLink
 */
?>
<p>Hi <?= esc($fullName) ?>,</p>
<p>Thank you for joining <strong><?= esc($event['title']) ?></strong>! Please take a few minutes to answer
    <strong><?= esc($form['title']) ?></strong>. Your feedback helps us make the next event even better.</p>
<?php if (! empty($form['closes_at'])): ?>
    <p>The evaluation closes on <strong><?= esc(kitakit_format_datetime($form['closes_at'])) ?></strong>.</p>
<?php endif; ?>

<?= view('emails/_button', ['url' => $evaluationLink, 'label' => 'Answer the evaluation']) ?>
