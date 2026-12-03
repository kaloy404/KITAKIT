<?php
/**
 * @var string $title
 * @var string $content Rendered inner template (already escaped)
 */
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= esc($title) ?></title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;padding:24px 12px;">
    <tr>
        <td align="center">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;">
                <tr>
                    <td style="background:#1f3a5f;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:0.5px;">
                        KITAKIT
                    </td>
                </tr>
                <tr>
                    <td style="padding:28px;font-size:15px;line-height:1.6;">
                        <?= $content ?>
                    </td>
                </tr>
                <tr>
                    <td style="padding:16px 28px;background:#f9fafb;color:#6b7280;font-size:12px;line-height:1.5;">
                        You received this email because you registered for an event on KITAKIT.
                        Please do not reply to this automated message.
                    </td>
                </tr>
            </table>
        </td>
    </tr>
</table>
</body>
</html>
