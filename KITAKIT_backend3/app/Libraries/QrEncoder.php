<?php

namespace App\Libraries;

use InvalidArgumentException;

/**
 * Self-contained QR Code (Model 2) encoder: byte mode, versions 1-40, ECC levels L/M/Q/H,
 * automatic mask selection. No Composer package needed.
 *
 * Usage: $matrix = QrEncoder::encode('text', 'M'); // list<list<bool>>, true = dark module
 *        $png    = QrEncoder::png('text', 10);     // PNG bytes (needs GD)
 *
 * Follows ISO/IEC 18004; the algorithm structure mirrors Project Nayuki's reference implementation.
 */
final class QrEncoder
{
    private const ECC_FORMAT_BITS = ['L' => 1, 'M' => 0, 'Q' => 3, 'H' => 2];

    /** Error-correction codewords per block, indexed [level][version]. */
    private const ECC_CODEWORDS_PER_BLOCK = [
        'L' => [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
        'M' => [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
        'Q' => [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
        'H' => [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    ];

    /** Number of error-correction blocks, indexed [level][version]. */
    private const NUM_ERROR_CORRECTION_BLOCKS = [
        'L' => [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
        'M' => [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
        'Q' => [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
        'H' => [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
    ];

    private int $size;

    /** @var list<list<bool>> */
    private array $modules = [];

    /** @var list<list<bool>> */
    private array $isFunction = [];

    private function __construct(private readonly int $version, private readonly string $ecl)
    {
        $this->size       = $version * 4 + 17;
        $row              = array_fill(0, $this->size, false);
        $this->modules    = array_fill(0, $this->size, $row);
        $this->isFunction = array_fill(0, $this->size, $row);
    }

    /**
     * @return list<list<bool>> rows of modules, true = dark
     */
    public static function encode(string $data, string $ecl = 'M'): array
    {
        $ecl = strtoupper($ecl);
        if (! isset(self::ECC_FORMAT_BITS[$ecl])) {
            throw new InvalidArgumentException('ECC level must be L, M, Q or H.');
        }

        $bytes = array_values(unpack('C*', $data) ?: []);
        $count = count($bytes);

        // Smallest version that fits: 4 mode bits + count bits + 8 bits per byte.
        $version = 0;
        for ($v = 1; $v <= 40; $v++) {
            $needed = 4 + ($v <= 9 ? 8 : 16) + 8 * $count;
            if ($needed <= self::dataCodewords($v, $ecl) * 8) {
                $version = $v;
                break;
            }
        }
        if ($version === 0) {
            throw new InvalidArgumentException('Data is too long for a QR code.');
        }

        // Bit stream: mode 0100 (byte), character count, data, terminator, padding.
        $bits = [];
        self::appendBits($bits, 0b0100, 4);
        self::appendBits($bits, $count, $version <= 9 ? 8 : 16);
        foreach ($bytes as $byte) {
            self::appendBits($bits, $byte, 8);
        }

        $capacityBits = self::dataCodewords($version, $ecl) * 8;
        self::appendBits($bits, 0, min(4, $capacityBits - count($bits)));
        self::appendBits($bits, 0, (8 - count($bits) % 8) % 8);
        for ($pad = 0xEC; count($bits) < $capacityBits; $pad ^= 0xEC ^ 0x11) {
            self::appendBits($bits, $pad, 8);
        }

        $codewords = array_fill(0, intdiv(count($bits), 8), 0);
        foreach ($bits as $i => $bit) {
            $codewords[$i >> 3] |= $bit << (7 - ($i & 7));
        }

        $qr = new self($version, $ecl);
        $qr->drawFunctionPatterns();
        $qr->drawCodewords($qr->addEccAndInterleave($codewords));

        // Pick the mask with the lowest penalty.
        $bestMask    = 0;
        $bestPenalty = PHP_INT_MAX;
        for ($mask = 0; $mask < 8; $mask++) {
            $qr->applyMask($mask);
            $qr->drawFormatBits($mask);
            $penalty = $qr->penaltyScore();
            if ($penalty < $bestPenalty) {
                $bestMask    = $mask;
                $bestPenalty = $penalty;
            }
            $qr->applyMask($mask); // XOR again to undo
        }
        $qr->applyMask($bestMask);
        $qr->drawFormatBits($bestMask);

        return $qr->modules;
    }

    /**
     * PNG image with a 4-module quiet zone.
     */
    public static function png(string $data, int $scale = 10, string $ecl = 'M'): string
    {
        $matrix = self::encode($data, $ecl);
        $border = 4;
        $count  = count($matrix);
        $pixels = ($count + 2 * $border) * $scale;

        $image = imagecreatetruecolor($pixels, $pixels);
        $white = imagecolorallocate($image, 255, 255, 255);
        $black = imagecolorallocate($image, 0, 0, 0);
        imagefilledrectangle($image, 0, 0, $pixels - 1, $pixels - 1, $white);

        foreach ($matrix as $y => $row) {
            foreach ($row as $x => $dark) {
                if ($dark) {
                    $px = ($x + $border) * $scale;
                    $py = ($y + $border) * $scale;
                    imagefilledrectangle($image, $px, $py, $px + $scale - 1, $py + $scale - 1, $black);
                }
            }
        }

        ob_start();
        imagepng($image, null, 6);

        return (string) ob_get_clean();
    }

    // ------------------------------------------------------------------
    // Capacity
    // ------------------------------------------------------------------

    private static function rawDataModules(int $version): int
    {
        $result = (16 * $version + 128) * $version + 64;
        if ($version >= 2) {
            $numAlign = intdiv($version, 7) + 2;
            $result -= (25 * $numAlign - 10) * $numAlign - 55;
            if ($version >= 7) {
                $result -= 36;
            }
        }

        return $result;
    }

    private static function dataCodewords(int $version, string $ecl): int
    {
        return intdiv(self::rawDataModules($version), 8)
            - self::ECC_CODEWORDS_PER_BLOCK[$ecl][$version] * self::NUM_ERROR_CORRECTION_BLOCKS[$ecl][$version];
    }

    /**
     * @param list<int> $bits
     */
    private static function appendBits(array &$bits, int $value, int $length): void
    {
        for ($i = $length - 1; $i >= 0; $i--) {
            $bits[] = ($value >> $i) & 1;
        }
    }

    // ------------------------------------------------------------------
    // Reed-Solomon error correction
    // ------------------------------------------------------------------

    /**
     * @param list<int> $data
     *
     * @return list<int>
     */
    private function addEccAndInterleave(array $data): array
    {
        $numBlocks      = self::NUM_ERROR_CORRECTION_BLOCKS[$this->ecl][$this->version];
        $blockEccLen    = self::ECC_CODEWORDS_PER_BLOCK[$this->ecl][$this->version];
        $rawCodewords   = intdiv(self::rawDataModules($this->version), 8);
        $numShortBlocks = $numBlocks - $rawCodewords % $numBlocks;
        $shortBlockLen  = intdiv($rawCodewords, $numBlocks);
        $divisor        = self::rsDivisor($blockEccLen);

        $blocks = [];
        $offset = 0;
        for ($i = 0; $i < $numBlocks; $i++) {
            $length = $shortBlockLen - $blockEccLen + ($i < $numShortBlocks ? 0 : 1);
            $chunk  = array_slice($data, $offset, $length);
            $offset += $length;
            $ecc = self::rsRemainder($chunk, $divisor);
            if ($i < $numShortBlocks) {
                $chunk[] = 0; // placeholder so all blocks have equal length
            }
            $blocks[] = array_merge($chunk, $ecc);
        }

        $result = [];
        $blockLength = count($blocks[0]);
        for ($i = 0; $i < $blockLength; $i++) {
            foreach ($blocks as $j => $block) {
                if ($i !== $shortBlockLen - $blockEccLen || $j >= $numShortBlocks) {
                    $result[] = $block[$i];
                }
            }
        }

        return $result;
    }

    /**
     * @return list<int>
     */
    private static function rsDivisor(int $degree): array
    {
        $result   = array_fill(0, $degree, 0);
        $result[$degree - 1] = 1;
        $root = 1;

        for ($i = 0; $i < $degree; $i++) {
            for ($j = 0; $j < $degree; $j++) {
                $result[$j] = self::gfMultiply($result[$j], $root);
                if ($j + 1 < $degree) {
                    $result[$j] ^= $result[$j + 1];
                }
            }
            $root = self::gfMultiply($root, 0x02);
        }

        return $result;
    }

    /**
     * @param list<int> $data
     * @param list<int> $divisor
     *
     * @return list<int>
     */
    private static function rsRemainder(array $data, array $divisor): array
    {
        $result = array_fill(0, count($divisor), 0);

        foreach ($data as $byte) {
            $factor = $byte ^ array_shift($result);
            $result[] = 0;
            foreach ($divisor as $i => $coefficient) {
                $result[$i] ^= self::gfMultiply($coefficient, $factor);
            }
        }

        return $result;
    }

    private static function gfMultiply(int $x, int $y): int
    {
        $z = 0;
        for ($i = 7; $i >= 0; $i--) {
            $z = ($z << 1) ^ (($z >> 7) * 0x11D);
            $z ^= (($y >> $i) & 1) * $x;
        }

        return $z & 0xFF;
    }

    // ------------------------------------------------------------------
    // Module placement
    // ------------------------------------------------------------------

    private function setFunction(int $x, int $y, bool $dark): void
    {
        $this->modules[$y][$x]    = $dark;
        $this->isFunction[$y][$x] = true;
    }

    private function drawFunctionPatterns(): void
    {
        for ($i = 0; $i < $this->size; $i++) {
            $this->setFunction(6, $i, $i % 2 === 0);
            $this->setFunction($i, 6, $i % 2 === 0);
        }

        $this->drawFinder(3, 3);
        $this->drawFinder($this->size - 4, 3);
        $this->drawFinder(3, $this->size - 4);

        $positions = $this->alignmentPositions();
        $count     = count($positions);
        for ($i = 0; $i < $count; $i++) {
            for ($j = 0; $j < $count; $j++) {
                if (! (($i === 0 && $j === 0) || ($i === 0 && $j === $count - 1) || ($i === $count - 1 && $j === 0))) {
                    $this->drawAlignment($positions[$i], $positions[$j]);
                }
            }
        }

        $this->drawFormatBits(0); // placeholder, overwritten after masking
        $this->drawVersion();
    }

    private function drawFinder(int $x, int $y): void
    {
        for ($dy = -4; $dy <= 4; $dy++) {
            for ($dx = -4; $dx <= 4; $dx++) {
                $distance = max(abs($dx), abs($dy));
                $xx = $x + $dx;
                $yy = $y + $dy;
                if ($xx >= 0 && $xx < $this->size && $yy >= 0 && $yy < $this->size) {
                    $this->setFunction($xx, $yy, $distance !== 2 && $distance !== 4);
                }
            }
        }
    }

    private function drawAlignment(int $x, int $y): void
    {
        for ($dy = -2; $dy <= 2; $dy++) {
            for ($dx = -2; $dx <= 2; $dx++) {
                $this->setFunction($x + $dx, $y + $dy, max(abs($dx), abs($dy)) !== 1);
            }
        }
    }

    /**
     * @return list<int>
     */
    private function alignmentPositions(): array
    {
        if ($this->version === 1) {
            return [];
        }

        $numAlign = intdiv($this->version, 7) + 2;
        $step     = intdiv($this->version * 8 + $numAlign * 3 + 5, $numAlign * 4 - 4) * 2;
        $result   = [6];
        for ($i = $numAlign - 1, $pos = $this->size - 7; $i >= 1; $i--, $pos -= $step) {
            $result[$i] = $pos;
        }
        ksort($result);

        return array_values($result);
    }

    private function drawFormatBits(int $mask): void
    {
        $data = (self::ECC_FORMAT_BITS[$this->ecl] << 3) | $mask;
        $rem  = $data;
        for ($i = 0; $i < 10; $i++) {
            $rem = ($rem << 1) ^ (($rem >> 9) * 0x537);
        }
        $bits = (($data << 10) | $rem) ^ 0x5412;

        // First copy, around the top-left finder.
        for ($i = 0; $i <= 5; $i++) {
            $this->setFunction(8, $i, self::bit($bits, $i));
        }
        $this->setFunction(8, 7, self::bit($bits, 6));
        $this->setFunction(8, 8, self::bit($bits, 7));
        $this->setFunction(7, 8, self::bit($bits, 8));
        for ($i = 9; $i < 15; $i++) {
            $this->setFunction(14 - $i, 8, self::bit($bits, $i));
        }

        // Second copy, split between the other two finders.
        for ($i = 0; $i < 8; $i++) {
            $this->setFunction($this->size - 1 - $i, 8, self::bit($bits, $i));
        }
        for ($i = 8; $i < 15; $i++) {
            $this->setFunction(8, $this->size - 15 + $i, self::bit($bits, $i));
        }
        $this->setFunction(8, $this->size - 8, true); // dark module
    }

    private function drawVersion(): void
    {
        if ($this->version < 7) {
            return;
        }

        $rem = $this->version;
        for ($i = 0; $i < 12; $i++) {
            $rem = ($rem << 1) ^ (($rem >> 11) * 0x1F25);
        }
        $bits = ($this->version << 12) | $rem;

        for ($i = 0; $i < 18; $i++) {
            $dark = self::bit($bits, $i);
            $a    = $this->size - 11 + $i % 3;
            $b    = intdiv($i, 3);
            $this->setFunction($a, $b, $dark);
            $this->setFunction($b, $a, $dark);
        }
    }

    /**
     * @param list<int> $data
     */
    private function drawCodewords(array $data): void
    {
        $i     = 0;
        $total = count($data) * 8;

        for ($right = $this->size - 1; $right >= 1; $right -= 2) {
            if ($right === 6) {
                $right = 5;
            }
            for ($vert = 0; $vert < $this->size; $vert++) {
                for ($j = 0; $j < 2; $j++) {
                    $x      = $right - $j;
                    $upward = (($right + 1) & 2) === 0;
                    $y      = $upward ? $this->size - 1 - $vert : $vert;
                    if (! $this->isFunction[$y][$x] && $i < $total) {
                        $this->modules[$y][$x] = self::bit($data[$i >> 3], 7 - ($i & 7));
                        $i++;
                    }
                }
            }
        }
    }

    private function applyMask(int $mask): void
    {
        for ($y = 0; $y < $this->size; $y++) {
            for ($x = 0; $x < $this->size; $x++) {
                $invert = match ($mask) {
                    0 => ($x + $y) % 2 === 0,
                    1 => $y % 2 === 0,
                    2 => $x % 3 === 0,
                    3 => ($x + $y) % 3 === 0,
                    4 => (intdiv($x, 3) + intdiv($y, 2)) % 2 === 0,
                    5 => $x * $y % 2 + $x * $y % 3 === 0,
                    6 => ($x * $y % 2 + $x * $y % 3) % 2 === 0,
                    default => (($x + $y) % 2 + $x * $y % 3) % 2 === 0,
                };
                if ($invert && ! $this->isFunction[$y][$x]) {
                    $this->modules[$y][$x] = ! $this->modules[$y][$x];
                }
            }
        }
    }

    // ------------------------------------------------------------------
    // Mask penalty (ISO/IEC 18004 section 8.8.2)
    // ------------------------------------------------------------------

    private function penaltyScore(): int
    {
        $result = 0;
        $size   = $this->size;

        for ($pass = 0; $pass < 2; $pass++) {
            for ($a = 0; $a < $size; $a++) {
                $runColor   = false;
                $runLength  = 0;
                $runHistory = [0, 0, 0, 0, 0, 0, 0];
                for ($b = 0; $b < $size; $b++) {
                    $dark = $pass === 0 ? $this->modules[$a][$b] : $this->modules[$b][$a];
                    if ($dark === $runColor) {
                        $runLength++;
                        if ($runLength === 5) {
                            $result += 3;
                        } elseif ($runLength > 5) {
                            $result++;
                        }
                    } else {
                        $this->finderPenaltyAddHistory($runLength, $runHistory);
                        if (! $runColor) {
                            $result += $this->finderPenaltyCountPatterns($runHistory) * 40;
                        }
                        $runColor  = $dark;
                        $runLength = 1;
                    }
                }
                $result += $this->finderPenaltyTerminateAndCount($runColor, $runLength, $runHistory) * 40;
            }
        }

        for ($y = 0; $y < $size - 1; $y++) {
            for ($x = 0; $x < $size - 1; $x++) {
                $color = $this->modules[$y][$x];
                if ($color === $this->modules[$y][$x + 1] && $color === $this->modules[$y + 1][$x] && $color === $this->modules[$y + 1][$x + 1]) {
                    $result += 3;
                }
            }
        }

        $dark = 0;
        foreach ($this->modules as $row) {
            foreach ($row as $module) {
                $dark += $module ? 1 : 0;
            }
        }
        $total = $size * $size;
        $k     = (int) ceil(abs($dark * 20 - $total * 10) / $total) - 1;

        return $result + $k * 10;
    }

    /**
     * @param list<int> $runHistory
     */
    private function finderPenaltyCountPatterns(array $runHistory): int
    {
        $n    = $runHistory[1];
        $core = $n > 0 && $runHistory[2] === $n && $runHistory[3] === $n * 3 && $runHistory[4] === $n && $runHistory[5] === $n;

        return ($core && $runHistory[0] >= $n * 4 && $runHistory[6] >= $n ? 1 : 0)
            + ($core && $runHistory[6] >= $n * 4 && $runHistory[0] >= $n ? 1 : 0);
    }

    /**
     * @param list<int> $runHistory
     */
    private function finderPenaltyTerminateAndCount(bool $runColor, int $runLength, array &$runHistory): int
    {
        if ($runColor) {
            $this->finderPenaltyAddHistory($runLength, $runHistory);
            $runLength = 0;
        }
        $runLength += $this->size;
        $this->finderPenaltyAddHistory($runLength, $runHistory);

        return $this->finderPenaltyCountPatterns($runHistory);
    }

    /**
     * @param list<int> $runHistory
     */
    private function finderPenaltyAddHistory(int $runLength, array &$runHistory): void
    {
        if ($runHistory[0] === 0) {
            $runLength += $this->size; // light border before the first run
        }
        array_pop($runHistory);
        array_unshift($runHistory, $runLength);
    }

    private static function bit(int $value, int $index): bool
    {
        return (($value >> $index) & 1) !== 0;
    }
}
