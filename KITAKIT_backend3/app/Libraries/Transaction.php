<?php

namespace App\Libraries;

use CodeIgniter\Database\BaseConnection;
use RuntimeException;
use Throwable;

/**
 * Runs a callback inside a database transaction.
 * Any exception (including ApiException) rolls the transaction back and is re-thrown.
 */
final class Transaction
{
    /**
     * @template T
     *
     * @param callable(BaseConnection): T $callback
     *
     * @return T
     */
    public static function run(callable $callback): mixed
    {
        $db = db_connect();
        $db->transBegin();

        try {
            $result = $callback($db);

            if ($db->transStatus() === false) {
                throw new RuntimeException('The database transaction failed and was rolled back.');
            }

            $db->transCommit();

            return $result;
        } catch (Throwable $e) {
            $db->transRollback();

            throw $e;
        }
    }

    /**
     * True when an exception or the last DB error is a duplicate-key violation (MySQL 1062).
     */
    public static function isDuplicateKey(?Throwable $e = null): bool
    {
        if ($e !== null && (str_contains($e->getMessage(), 'Duplicate entry') || $e->getCode() === 1062)) {
            return true;
        }

        $error = db_connect()->error();

        return (int) ($error['code'] ?? 0) === 1062;
    }
}
