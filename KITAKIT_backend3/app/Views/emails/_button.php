<?php
/**
 * @var string $url
 * @var string $label
 */
if (trim((string) $url) === '') {
    return;
}
?>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0;">
    <tr>
        <td style="background:#1f3a5f;border-radius:6px;">
            <a href="<?= esc($url, 'attr') ?>" style="display:inline-block;padding:12px 22px;color:#ffffff;text-decoration:none;font-weight:bold;"><?= esc($label) ?></a>
        </td>
    </tr>
</table>
