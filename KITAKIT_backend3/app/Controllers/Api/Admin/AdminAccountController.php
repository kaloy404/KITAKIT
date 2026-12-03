<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\BaseApiController;
use App\Exceptions\ApiException;
use App\Libraries\CurrentUser;
use App\Models\AdminModel;
use App\Services\TokenService;

/**
 * Manage administrator accounts.
 */
class AdminAccountController extends BaseApiController
{
    /**
     * GET /api/admin/admins
     */
    public function index()
    {
        $rows = (new AdminModel())->orderBy('username', 'ASC')->findAll();

        return $this->success(array_map([AdminModel::class, 'present'], $rows));
    }

    /**
     * POST /api/admin/admins {username, email, password}
     */
    public function create()
    {
        $input = $this->payload();
        if (isset($input['email'])) {
            $input['email'] = strtolower(trim((string) $input['email']));
        }

        $data = $this->validateOrFail($input, [
            'username' => 'required|alpha_dash|min_length[3]|max_length[100]|is_unique[admins.username]',
            'email'    => 'required|valid_email|max_length[150]|is_unique[admins.email]',
            'password' => 'required|string|min_length[8]|max_length[72]',
        ]);

        $model = new AdminModel();
        $id    = $model->insert([
            'username'  => $data['username'],
            'email'     => $data['email'],
            'password'  => password_hash($data['password'], PASSWORD_DEFAULT),
            'is_active' => 1,
        ], true);

        return $this->created(AdminModel::present($model->find($id)), 'Administrator created.');
    }

    /**
     * PUT /api/admin/admins/{id} {username?, email?, password?}
     */
    public function update(int $id)
    {
        $model = new AdminModel();
        $this->find($model, $id);

        $input = $this->payload();
        if (isset($input['email'])) {
            $input['email'] = strtolower(trim((string) $input['email']));
        }

        $data = $this->validateOrFail($input, [
            'username' => "if_exist|required|alpha_dash|min_length[3]|max_length[100]|is_unique[admins.username,id,{$id}]",
            'email'    => "if_exist|required|valid_email|max_length[150]|is_unique[admins.email,id,{$id}]",
            'password' => 'permit_empty|string|min_length[8]|max_length[72]',
        ]);

        if (! empty($data['password'])) {
            $data['password'] = password_hash($data['password'], PASSWORD_DEFAULT);
            if ($id !== CurrentUser::id()) {
                (new TokenService())->revokeAll('admin', $id);
            }
        } else {
            unset($data['password']);
        }

        if ($data !== []) {
            $model->update($id, $data);
        }

        return $this->success(AdminModel::present($model->find($id)), 'Administrator updated.');
    }

    /**
     * POST /api/admin/admins/{id}/activate
     */
    public function activate(int $id)
    {
        $model = new AdminModel();
        $this->find($model, $id);
        $model->update($id, ['is_active' => 1]);

        return $this->success(AdminModel::present($model->find($id)), 'Administrator activated.');
    }

    /**
     * POST /api/admin/admins/{id}/deactivate
     */
    public function deactivate(int $id)
    {
        if ($id === CurrentUser::id()) {
            throw ApiException::unprocessable('You cannot deactivate your own account.');
        }

        $model = new AdminModel();
        $this->find($model, $id);

        if ($model->where('is_active', 1)->where('id !=', $id)->countAllResults() === 0) {
            throw ApiException::unprocessable('At least one active administrator is required.');
        }

        $model->update($id, ['is_active' => 0]);
        (new TokenService())->revokeAll('admin', $id);

        return $this->success(AdminModel::present($model->find($id)), 'Administrator deactivated.');
    }

    /**
     * @return array<string, mixed>
     */
    private function find(AdminModel $model, int $id): array
    {
        $admin = $model->find($id);
        if ($admin === null) {
            throw ApiException::notFound('Administrator');
        }

        return $admin;
    }
}
