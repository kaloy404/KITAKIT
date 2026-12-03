<?php

namespace App\Services;

use App\Libraries\QrEncoder;

/**
 * Renders QR codes as PNG bytes with the built-in encoder (no Composer package required).
 */
class QrCodeService
{
    public function png(string $data, int $scale = 10): string
    {
        return QrEncoder::png($data, max(1, $scale), 'M');
    }
}
