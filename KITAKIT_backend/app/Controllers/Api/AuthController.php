<?php

namespace App\Controllers\Api;

use App\Exceptions\ApiException;
use App\Libraries\CurrentUser;
use App\Models\AdminModel;
use App\Models\OrganizerModel;
use App\Services\TokenService;

/**
 * Login, signup and profile endpoints for administrators and organizers.
 */
class AuthController extends BaseApiController
{
    /**
     * POST /api/auth/admin/login  {login (username or email), password}
     */
    public function adminLogin()
    {
        $input = $this->payload();
        $input['login'] ??= $input['email'] ?? $input['username'] ?? null;

        $data = $this->validateOrFail($input, [
            'login'    => 'required|string|max_length[150]',
            'password' => 'required|string|max_length[255]',
        ]);

        $admin = (new AdminModel())
            ->groupStart()->where('username', $data['login'])->orWhere('email', $data['login'])->groupEnd()
            ->first();

        $this->assertPassword($admin, $data['password']);
        if (! (bool) $admin['is_active']) {
            throw ApiException::forbidden('This administrator account is deactivated.');
        }

        $this->rehashIfNeeded(new AdminModel(), $admin, $data['password']);

        return $this->success(
            $this->sessionPayload('admin', AdminModel::present($admin)),
            'Logged in.'
        );
    }

    /**
     * POST /api/auth/organizer/login  {email, password}
     */
    public function organizerLogin()
    {
        $data = $this->validateOrFail($this->payload(), [
            'email'    => 'required|valid_email|max_length[150]',
            'password' => 'required|string|max_length[255]',
        ]);

        $organizer = (new OrganizerModel())->where('email', strtolower(trim($data['email'])))->first();

        $this->assertPassword($organizer, $data['password']);
        if (! (bool) $organizer['is_active']) {
            throw ApiException::forbidden('Your organizer account is not active yet. Please contact the administrator.');
        }

        $this->rehashIfNeeded(new OrganizerModel(), $organizer, $data['password']);

        return $this->success(
            $this->sessionPayload('organizer', OrganizerModel::present($organizer)),
            'Logged in.'
        );
    }

    /**
     * POST /api/auth/organizer/register
     * {name, email, password, password_confirmation?, organization_name?, contact_number?}
     */
    public function organizerRegister()
    {
        /** @var \Config\Kitakit $config */
        $config = config('Kitakit');
        if (! $config->allowOrganizerSignup) {
            throw ApiException::forbidden('Organizer sign-up is disabled. Please ask an administrator for an account.');
        }

        $input = $this->payload();
        if (isset($input['email'])) {
            $input['email'] = strtolower(trim((string) $input['email']));
        }

        $data = $this->validateOrFail($input, [
            'name'                  => 'required|string|max_length[150]',
            'email'                 => 'required|valid_email|max_length[150]|is_unique[organizers.email]',
            'password'              => 'required|string|min_length[8]|max_length[72]',
            'password_confirmation' => 'permit_empty|matches[password]',
            'organization_name'     => 'permit_empty|string|max_length[200]',
            'contact_number'        => 'permit_empty|string|max_length[30]',
        ], [
            'email' => ['is_unique' => 'An organizer account with this email already exists.'],
        ]);

        $model = new OrganizerModel();
        $id    = $model->insert([
            'name'              => trim($data['name']),
            'email'             => $data['email'],
            'password'          => password_hash($data['password'], PASSWORD_DEFAULT),
            'organization_name' => ($data['organization_name'] ?? '') ?: null,
            'contact_number'    => ($data['contact_number'] ?? '') ?: null,
            'is_active'         => $config->organizerSignupAutoActivate ? 1 : 0,
        ], true);

        $organizer = OrganizerModel::present($model->find($id));

        if (! $config->organizerSignupAutoActivate) {
            return $this->created(['user_type' => 'organizer', 'user' => $organizer, 'token' => null],
                'Account created. An administrator must activate it before you can log in.');
        }

        return $this->created($this->sessionPayload('organizer', $organizer), 'Account created.');
    }

    /**
     * GET /api/auth/me
     */
    public function me()
    {
        return $this->success(['user_type' => CurrentUser::type(), 'user' => CurrentUser::account()]);
    }

    /**
     * PUT /api/auth/me
     * admin: {username?, email?}   organizer: {name?, email?, organization_name?, contact_number?}
     */
    public function updateProfile()
    {
        $id    = CurrentUser::id();
        $input = $this->payload();
        if (isset($input['email'])) {
            $input['email'] = strtolower(trim((string) $input['email']));
        }

        if (CurrentUser::isAdmin()) {
            $model = new AdminModel();
            $data  = $this->validateOrFail($input, [
                'username' => "if_exist|required|alpha_dash|min_length[3]|max_length[100]|is_unique[admins.username,id,{$id}]",
                'email'    => "if_exist|required|valid_email|max_length[150]|is_unique[admins.email,id,{$id}]",
            ]);
        } else {
            $model = new OrganizerModel();
            $data  = $this->validateOrFail($input, [
                'name'              => 'if_exist|required|string|max_length[150]',
                'email'             => "if_exist|required|valid_email|max_length[150]|is_unique[organizers.email,id,{$id}]",
                'organization_name' => 'permit_empty|string|max_length[200]',
                'contact_number'    => 'permit_empty|string|max_length[30]',
            ]);
            foreach (['organization_name', 'contact_number'] as $field) {
                if (array_key_exists($field, $data) && $data[$field] === '') {
                    $data[$field] = null;
                }
            }
        }

        if ($data !== []) {
            $model->update($id, $data);
        }

        $account = $model->find($id);

        return $this->success(
            ['user_type' => CurrentUser::type(), 'user' => CurrentUser::isAdmin() ? AdminModel::present($account) : OrganizerModel::present($account)],
            'Profile updated.'
        );
    }

    /**
     * PUT /api/auth/password  {current_password, new_password, new_password_confirmation?}
     * Signs out every other session of the account.
     */
    public function changePassword()
    {
        $data = $this->validateOrFail($this->payload(), [
            'current_password'          => 'required|string',
            'new_password'              => 'required|string|min_length[8]|max_length[72]',
            'new_password_confirmation' => 'permit_empty|matches[new_password]',
        ]);

        $model   = CurrentUser::isAdmin() ? new AdminModel() : new OrganizerModel();
        $account = $model->find(CurrentUser::id());

        if (! password_verify($data['current_password'], (string) $account['password'])) {
            throw ApiException::validation(['current_password' => 'Your current password is incorrect.']);
        }

        $model->update($account['id'], ['password' => password_hash($data['new_password'], PASSWORD_DEFAULT)]);
        (new TokenService())->revokeAll((string) CurrentUser::type(), (int) $account['id'], CurrentUser::tokenId());

        return $this->success(null, 'Password changed. Other sessions were signed out.');
    }

    /**
     * POST /api/auth/logout
     */
    public function logout()
    {
        (new TokenService())->revoke((int) CurrentUser::tokenId());

        return $this->success(null, 'Logged out.');
    }

    // ------------------------------------------------------------------

    /**
     * @param array<string, mixed>|null $account
     */
    private function assertPassword(?array $account, string $password): void
    {
        // Verify against a dummy hash when the account does not exist to keep timing uniform.
        $hash = $account['password'] ?? '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';

        if (! password_verify($password, (string) $hash) || $account === null) {
            throw ApiException::unauthorized('Invalid login credentials.');
        }
    }

    /**
     * @param array<string, mixed> $account
     */
    private function rehashIfNeeded(AdminModel|OrganizerModel $model, array $account, string $password): void
    {
        if (password_needs_rehash((string) $account['password'], PASSWORD_DEFAULT)) {
            $model->update($account['id'], ['password' => password_hash($password, PASSWORD_DEFAULT)]);
        }
    }

    /**
     * @param array<string, mixed> $account
     *
     * @return array<string, mixed>
     */
    private function sessionPayload(string $type, array $account): array
    {
        $token = (new TokenService())->issue($type, (int) $account['id']);

        return $token + ['user_type' => $type, 'user' => $account];
    }
}
