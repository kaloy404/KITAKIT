<?php

namespace App\Libraries;

use GdImage;
use RuntimeException;

/**
 * Draws event passes and certificates with GD.
 *
 * Coordinate rules for uploaded templates (all values are pixels of the template image):
 *   - name_x      : left edge (align=left), centre (align=center) or right edge (align=right) of the name
 *   - name_y      : vertical centre of the name line
 *   - name_max_width : the font shrinks until the name fits this width
 *   - qr_x, qr_y  : top-left corner of the QR code; qr_size is its width and height
 *   - number_x/y  : position of the certificate number (same rules as the name)
 *
 * This class has no framework dependencies so it can be unit-tested on its own.
 */
final class DocumentRenderer
{
    private const NAVY  = '#1f3a5f';
    private const GOLD  = '#b08d57';
    private const INK   = '#111827';
    private const MUTED = '#6b7280';

    public function __construct(
        private readonly string $fontRegular,
        private readonly string $fontBold,
        private readonly string $fontSerif,
    ) {
        if (! extension_loaded('gd')) {
            throw new RuntimeException('The PHP GD extension is required. Enable "extension=gd" in php.ini.');
        }
    }

    // ------------------------------------------------------------------
    // Event pass
    // ------------------------------------------------------------------

    /**
     * @param array<string, mixed> $layout Row from pass_templates
     */
    public function passFromTemplate(string $imagePath, array $layout, string $name, string $qrPng): string
    {
        $image = $this->load($imagePath);

        $this->drawQr($image, $qrPng, (int) $layout['qr_x'], (int) $layout['qr_y'], (int) $layout['qr_size']);
        $this->text(
            $image,
            $name,
            $this->fontBold,
            (int) ($layout['name_font_size'] ?? 48),
            (string) ($layout['name_font_color'] ?? '#000000'),
            (int) $layout['name_x'],
            (int) $layout['name_y'],
            (string) ($layout['name_align'] ?? 'center'),
            $this->maxNameWidth($image, $layout),
        );

        return $this->png($image);
    }

    /**
     * Built-in portrait pass used when the event has no pass template.
     *
     * @param array{pass_label: string, event_title: string, name: string, organization?: string|null, code: string, schedule: string, venue?: string|null} $info
     */
    public function defaultPass(array $info, string $qrPng): string
    {
        $width  = 900;
        $height = 1400;
        $image  = $this->canvas($width, $height, '#ffffff');
        $centre = intdiv($width, 2);

        // Header band
        imagefilledrectangle($image, 0, 0, $width, 300, $this->color($image, self::NAVY));
        $this->text($image, mb_strtoupper($info['pass_label']), $this->fontRegular, 30, '#c7d6ea', $centre, 70, 'center', 820);
        $this->paragraph($image, $info['event_title'], $this->fontBold, 48, '#ffffff', $centre, 190, 800, 62, 3);

        // Participant
        $this->text($image, $info['name'], $this->fontBold, 56, self::INK, $centre, 375, 'center', 820);
        if (! empty($info['organization'])) {
            $this->text($image, (string) $info['organization'], $this->fontRegular, 30, self::MUTED, $centre, 435, 'center', 820);
        }

        // QR code
        $qrSize = 560;
        $this->drawQr($image, $qrPng, intdiv($width - $qrSize, 2), 480, $qrSize);
        $this->text($image, $info['code'], $this->fontBold, 40, self::NAVY, $centre, 1085, 'center', 820);

        // Schedule and venue
        imagesetthickness($image, 2);
        imageline($image, 90, 1140, $width - 90, 1140, $this->color($image, '#e5e7eb'));
        $this->text($image, $info['schedule'], $this->fontRegular, 30, '#374151', $centre, 1200, 'center', 820);
        if (! empty($info['venue'])) {
            $this->text($image, (string) $info['venue'], $this->fontRegular, 28, self::MUTED, $centre, 1255, 'center', 820);
        }

        // Footer band
        imagefilledrectangle($image, 0, $height - 70, $width, $height, $this->color($image, self::NAVY));
        $this->text($image, 'Present this QR code at the check-in kiosk', $this->fontRegular, 24, '#ffffff', $centre, $height - 35, 'center', 820);

        return $this->png($image);
    }

    // ------------------------------------------------------------------
    // Certificate
    // ------------------------------------------------------------------

    /**
     * @param array<string, mixed> $layout Row from certificate_templates
     */
    public function certificateFromTemplate(string $imagePath, array $layout, string $name, ?string $number): string
    {
        $image = $this->load($imagePath);

        $this->text(
            $image,
            $name,
            $this->fontSerif,
            (int) ($layout['name_font_size'] ?? 64),
            (string) ($layout['name_font_color'] ?? '#000000'),
            (int) $layout['name_x'],
            (int) $layout['name_y'],
            (string) ($layout['name_align'] ?? 'center'),
            $this->maxNameWidth($image, $layout),
        );

        if ($number !== null && isset($layout['number_x'], $layout['number_y'])) {
            $this->text(
                $image,
                $number,
                $this->fontRegular,
                (int) ($layout['number_font_size'] ?? 24),
                (string) ($layout['name_font_color'] ?? '#000000'),
                (int) $layout['number_x'],
                (int) $layout['number_y'],
                'left',
            );
        }

        return $this->png($image);
    }

    /**
     * Built-in landscape certificate used when the event has no certificate template.
     *
     * @param array{name: string, event_title: string, schedule: string, venue?: string|null, number: string, organizer: string} $info
     */
    public function defaultCertificate(array $info): string
    {
        $width  = 2000;
        $height = 1414;
        $image  = $this->canvas($width, $height, '#fdfaf3');
        $centre = intdiv($width, 2);

        // Borders
        imagesetthickness($image, 14);
        imagerectangle($image, 40, 40, $width - 41, $height - 41, $this->color($image, self::NAVY));
        imagesetthickness($image, 3);
        imagerectangle($image, 72, 72, $width - 73, $height - 73, $this->color($image, self::GOLD));

        $this->text($image, 'CERTIFICATE', $this->fontSerif, 120, self::NAVY, $centre, 270, 'center');
        $this->text($image, 'O F   P A R T I C I P A T I O N', $this->fontRegular, 40, self::GOLD, $centre, 380, 'center');
        $this->text($image, 'This certificate is proudly presented to', $this->fontRegular, 38, self::MUTED, $centre, 520, 'center');

        $this->text($image, $info['name'], $this->fontSerif, 104, self::INK, $centre, 660, 'center', 1600);
        imagesetthickness($image, 3);
        imageline($image, 450, 740, $width - 450, 740, $this->color($image, self::GOLD));

        $this->text($image, 'for actively participating in', $this->fontRegular, 36, self::MUTED, $centre, 820, 'center');
        $titleBottom = $this->paragraph($image, $info['event_title'], $this->fontBold, 54, self::NAVY, $centre, 905, 1500, 70, 2, false);

        $details = trim($info['schedule'] . (empty($info['venue']) ? '' : ' • ' . $info['venue']));
        $this->text($image, $details, $this->fontRegular, 32, '#374151', $centre, $titleBottom + 85, 'center', 1500);

        // Footer: certificate number (left) and organizer signature line (right)
        $this->text($image, 'Certificate No. ' . $info['number'], $this->fontRegular, 26, self::MUTED, 150, $height - 150, 'left');
        imagesetthickness($image, 2);
        imageline($image, 1320, $height - 225, 1860, $height - 225, $this->color($image, self::INK));
        $this->text($image, $info['organizer'], $this->fontBold, 30, self::INK, 1590, $height - 190, 'center', 560);
        $this->text($image, 'Organizer', $this->fontRegular, 24, self::MUTED, 1590, $height - 148, 'center');

        return $this->png($image);
    }

    // ------------------------------------------------------------------
    // Drawing primitives
    // ------------------------------------------------------------------

    /**
     * Draws one line of text. $sizePx is the font size in image pixels; $y is the line's vertical centre.
     */
    public function text(GdImage $image, string $text, string $font, int $sizePx, string $hex, int $x, int $y, string $align = 'center', ?int $maxWidth = null): void
    {
        $text = trim($text);
        if ($text === '') {
            return;
        }

        $color = $this->color($image, $hex);

        if (! is_file($font)) {
            $this->fallbackText($image, $text, $color, $x, $y, $align);

            return;
        }

        $points = max(4.0, $sizePx * 0.75); // GD expects points at 96 DPI
        if ($maxWidth !== null && $maxWidth > 0) {
            while ($points > 6 && $this->measure($text, $font, $points) > $maxWidth) {
                $points -= 1.0;
            }
        }

        $box   = imagettfbbox($points, 0, $font, $text);
        $ref   = imagettfbbox($points, 0, $font, 'Hg');
        $left  = min($box[0], $box[6]);
        $width = max($box[2], $box[4]) - $left;
        $top   = min($ref[5], $ref[7]);
        $bottom = max($ref[1], $ref[3]);

        $drawX = match ($align) {
            'left'  => $x - $left,
            'right' => $x - $width - $left,
            default => $x - ($width / 2) - $left,
        };
        $baseline = $y - (($top + $bottom) / 2);

        imagettftext($image, $points, 0, (int) round($drawX), (int) round($baseline), $color, $font, $text);
    }

    /**
     * Draws centred, word-wrapped text and returns the y of the last line.
     */
    public function paragraph(GdImage $image, string $text, string $font, int $sizePx, string $hex, int $centreX, int $centreY, int $maxWidth, int $lineHeight, int $maxLines, bool $centreBlock = true): int
    {
        $lines = $this->wrap($text, $font, $sizePx, $maxWidth);
        if (count($lines) > $maxLines) {
            $lines = array_slice($lines, 0, $maxLines);
            $lines[$maxLines - 1] = rtrim($lines[$maxLines - 1], " .,;:") . '…';
        }

        $startY = $centreBlock
            ? (int) round($centreY - ((count($lines) - 1) * $lineHeight) / 2)
            : $centreY;

        foreach ($lines as $i => $line) {
            $this->text($image, $line, $font, $sizePx, $hex, $centreX, $startY + $i * $lineHeight, 'center', $maxWidth);
        }

        return $startY + (count($lines) - 1) * $lineHeight;
    }

    /**
     * @return list<string>
     */
    public function wrap(string $text, string $font, int $sizePx, int $maxWidth): array
    {
        $words = preg_split('/\s+/', trim($text)) ?: [];
        if (! is_file($font)) {
            return [trim($text)];
        }

        $points = max(4.0, $sizePx * 0.75);
        $lines  = [];
        $line   = '';

        foreach ($words as $word) {
            $candidate = $line === '' ? $word : $line . ' ' . $word;
            if ($line !== '' && $this->measure($candidate, $font, $points) > $maxWidth) {
                $lines[] = $line;
                $line    = $word;
            } else {
                $line = $candidate;
            }
        }

        if ($line !== '') {
            $lines[] = $line;
        }

        return $lines;
    }

    /**
     * name_max_width, or the room left inside the image (with a 5% margin) so long names never overflow.
     *
     * @param array<string, mixed> $layout
     */
    private function maxNameWidth(GdImage $image, array $layout): int
    {
        if (! empty($layout['name_max_width'])) {
            return (int) $layout['name_max_width'];
        }

        $width  = imagesx($image);
        $margin = (int) round($width * 0.05);
        $x      = (int) $layout['name_x'];

        $room = match ($layout['name_align'] ?? 'center') {
            'left'  => $width - $x - $margin,
            'right' => $x - $margin,
            default => 2 * min($x, $width - $x) - 2 * $margin,
        };

        return max(50, $room);
    }

    private function measure(string $text, string $font, float $points): int
    {
        $box = imagettfbbox($points, 0, $font, $text);

        return (int) (max($box[2], $box[4]) - min($box[0], $box[6]));
    }

    private function drawQr(GdImage $image, string $qrPng, int $x, int $y, int $size): void
    {
        $qr = @imagecreatefromstring($qrPng);
        if ($qr === false) {
            throw new RuntimeException('Unable to read the generated QR code image.');
        }

        imagefilledrectangle($image, $x, $y, $x + $size - 1, $y + $size - 1, $this->color($image, '#ffffff'));
        // Nearest-neighbour scaling keeps the QR modules sharp.
        imagecopyresized($image, $qr, $x, $y, 0, 0, $size, $size, imagesx($qr), imagesy($qr));
    }

    private function canvas(int $width, int $height, string $background): GdImage
    {
        $image = imagecreatetruecolor($width, $height);
        imagefilledrectangle($image, 0, 0, $width, $height, $this->color($image, $background));
        imagealphablending($image, true);

        return $image;
    }

    public function load(string $path): GdImage
    {
        $info = @getimagesize($path);
        if ($info === false) {
            throw new RuntimeException('Template image not found or unreadable: ' . basename($path));
        }

        $image = match ($info[2]) {
            IMAGETYPE_JPEG => @imagecreatefromjpeg($path),
            IMAGETYPE_PNG  => @imagecreatefrompng($path),
            IMAGETYPE_WEBP => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($path) : false,
            default        => false,
        };

        if ($image === false) {
            throw new RuntimeException('Unsupported template image. Use a JPEG or PNG file.');
        }

        if (! imageistruecolor($image)) {
            imagepalettetotruecolor($image);
        }
        imagealphablending($image, true);
        imagesavealpha($image, true);

        return $image;
    }

    private function color(GdImage $image, string $hex): int
    {
        $hex = ltrim(trim($hex), '#');
        if (strlen($hex) === 3) {
            $hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
        }
        if (! preg_match('/^[0-9a-fA-F]{6}$/', $hex)) {
            $hex = '000000';
        }

        return imagecolorallocate($image, hexdec(substr($hex, 0, 2)), hexdec(substr($hex, 2, 2)), hexdec(substr($hex, 4, 2)));
    }

    private function fallbackText(GdImage $image, string $text, int $color, int $x, int $y, string $align): void
    {
        $font  = 5;
        $width = imagefontwidth($font) * strlen($text);
        $drawX = match ($align) {
            'left'  => $x,
            'right' => $x - $width,
            default => $x - intdiv($width, 2),
        };

        imagestring($image, $font, $drawX, $y - intdiv(imagefontheight($font), 2), $text, $color);
    }

    private function png(GdImage $image): string
    {
        ob_start();
        imagepng($image, null, 6);

        return (string) ob_get_clean();
    }
}
