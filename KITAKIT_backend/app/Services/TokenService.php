<?php

namespace App\Services;

use App\Models\AdminModel;
use App\Models\ApiTokenModel;
use App\Models\OrganizerModel;

/**
 * Issues and validates bearer tokens stored as SHA-256 hashes in api_tokens.
 */
class TokenService
{
    private ApiTokenModel $tokens;

    public function __construct()
    {
        helper('kitakit');
        $this->tokens = new ApiTokenModel();
    }

    /**
     * @param 'admin'|'organizer' $type
     *
     * @return array{token: string, token_type: string, expires_at: string}
     */
    public function issue(string $type, int $userId): array
    {
        /** @var \Config\Kitakit $config */
        $config  = config('Kitakit');
        $raw     = kitakit_random_token(32);
        $expires = date('Y-m-d H:i:s', time() + max(1, $config->tokenTtlHours) * 3600);

        // Housekeeping: drop this account's expired tokens.
        $this->tokens->where('user_type', $type)
            ->where('user_id', $userId)
            ->where('expires_at <', kitakit_now())
            ->delete();

        $this->tokens->insert([
            'user_type'  => $type,
            'user_id'    => $userId,
            'token_hash' => kitakit_hash_token($raw),
            'expires_at' => $expires,
        ]);

        return ['token' => $raw, 'token_type' => 'Bearer', 'expires_at' => $expires];
    }

    /**
     * Resolves a raw token to its active account, or null when invalid/expired/inactive.
     *
     * @return array{type: string, token: array<string, mixed>, account: array<string, mixed>}|null
     */
    public function resolve(string $raw): ?array
    {
        $token = $this->tokens->where('token_hash', kitakit_hash_token($raw))->first();

        if ($token === null || strtotime((string) $token['expires_at']) <= time()) {
            return null;
        }

        $account = match ($token['user_type']) {
            'admin'     => AdminModel::present((new AdminModel())->find($token['user_id'])),
            'organizer' => OrganizerModel::present((new OrganizerModel())->find($token['user_id'])),
            default     => null,
        };

        if ($account === null || ! (bool) $account['is_active']) {
            return null;
        }

        return ['type' => $token['user_type'], 'token' => $token, 'account' => $account];
    }

    public function revoke(int $tokenId): void
    {
        $this->tokens->delete($tokenId);
    }

    /**
     * Revokes every token of an account (e.g. after a password change or deactivation).
     */
    public function revokeAll(string $type, int $userId, ?int $exceptTokenId = null): void
    {
        $query = $this->tokens->where('user_type', $type)->where('user_id', $userId);

        if ($exceptTokenId !== null) {
            $query->where('id !=', $exceptTokenId);
        }

        $query->delete();
    }
}
