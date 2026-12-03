<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\BaseApiController;
use App\Exceptions\ApiException;
use App\Models\EventModel;
use App\Models\OrganizerModel;
use App\Services\AuditService;
use App\Services\TokenService;

/**
 * Administrators manage organizer accounts.
 */
class OrganizerController extends BaseApiController
{
    /**
     * GET /api/admin/organizers?q=&status=active|inactive&page=&per_page=
     */
    public function index()
    {
        $model = (new OrganizerModel())->select(
            'organizers.id, organizers.name, organizers.email, organizers.organization_name, organizers.contact_number,
             organizers.is_active, organizers.created_at, organizers.updated_at,
             (SELECT COUNT(*) FROM events e WHERE e.organizer_id = organizers.id AND e.deleted_at IS NULL) AS events_count',
            false
        );

        if (($q = trim((string) $this->request->getGet('q'))) !== '') {
            $model->groupStart()
                ->like('organizers.name', $q)->orLike('organizers.email', $q)->orLike('organizers.organization_name', $q)
                ->groupEnd();
        }

        $status = $this->request->getGet('status');
        if ($status === 'active' || $status === 'inactive') {
            $model->where('organizers.is_active', $status === 'active' ? 1 : 0);
        }

        $model->orderBy('organizers.created_at', 'DESC');
        [$rows, $meta] = $this->paginateModel($model);

        foreach ($rows as &$row) {
            $row['events_count'] = (int) $row['events_count'];
        }

        return $this->success($rows, 'OK', 200, $meta);
    }

    /**
     * POST /api/admin/organizers {name, email, password, organization_name?, contact_number?, is_active?}
     */
    public function create()
    {
        $input = $this->payload();
        if (isset($input['email'])) {
            $input['email'] = strtolower(trim((string) $input['email']));
        }

        $data = $this->validateOrFail($input, [
            'name'              => 'required|string|max_length[150]',
            'email'             => 'required|valid_email|max_length[150]|is_unique[organizers.email]',
            'password'          => 'required|string|min_length[8]|max_length[72]',
            'organization_name' => 'permit_empty|string|max_length[200]',
            'contact_number'    => 'permit_empty|string|max_length[30]',
            'is_active'         => 'permit_empty|in_list[0,1]',
        ], ['email' => ['is_unique' => 'An organizer with this email already exists.']]);

        $model = new OrganizerModel();
        $id    = $model->insert([
            'name'              => trim($data['name']),
            'email'             => $data['email'],
            'password'          => password_hash($data['password'], PASSWORD_DEFAULT),
            'organization_name' => ($data['organization_name'] ?? '') ?: null,
            'contact_number'    => ($data['contact_number'] ?? '') ?: null,
            'is_active'         => isset($data['is_active']) && $data['is_active'] !== '' ? (int) $data['is_active'] : 1,
        ], true);

        return $this->created(OrganizerModel::present($model->find($id)), 'Organizer created.');
    }

    /**
     * GET /api/admin/organizers/{id}
     */
    public function show(int $id)
    {
        $organizer = $this->find($id);
        $events    = (new EventModel())
            ->select('id, title, slug, status, category, event_date, end_date, created_at')
            ->where('organizer_id', $id)
            ->orderBy('event_date', 'DESC')
            ->findAll();

        return $this->success(OrganizerModel::present($organizer) + ['events' => $events]);
    }

    /**
     * PUT /api/admin/organizers/{id} {name?, email?, organization_name?, contact_number?, password?}
     */
    public function update(int $id)
    {
        $this->find($id);

        $input = $this->payload();
        if (isset($input['email'])) {
            $input['email'] = strtolower(trim((string) $input['email']));
        }

        $data = $this->validateOrFail($input, [
            'name'              => 'if_exist|required|string|max_length[150]',
            'email'             => "if_exist|required|valid_email|max_length[150]|is_unique[organizers.email,id,{$id}]",
            'organization_name' => 'permit_empty|string|max_length[200]',
            'contact_number'    => 'permit_empty|string|max_length[30]',
            'password'          => 'permit_empty|string|min_length[8]|max_length[72]',
        ]);

        if (! empty($data['password'])) {
            $data['password'] = password_hash($data['password'], PASSWORD_DEFAULT);
            (new TokenService())->revokeAll('organizer', $id);
        } else {
            unset($data['password']);
        }
        foreach (['organization_name', 'contact_number'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] === '') {
                $data[$field] = null;
            }
        }

        $model = new OrganizerModel();
        if ($data !== []) {
            $model->update($id, $data);
        }

        return $this->success(OrganizerModel::present($model->find($id)), 'Organizer updated.');
    }

    /**
     * DELETE /api/admin/organizers/{id} (soft delete)
     */
    public function destroy(int $id)
    {
        $this->find($id);

        $running = (new EventModel())->where('organizer_id', $id)
            ->where('status', 'published')
            ->where('end_date >=', kitakit_now())
            ->countAllResults();

        if ($running > 0) {
            throw ApiException::conflict("This organizer has {$running} published upcoming event(s). Cancel or complete them first, or deactivate the account instead.");
        }

        (new OrganizerModel())->delete($id);
        (new TokenService())->revokeAll('organizer', $id);

        return $this->success(null, 'Organizer removed.');
    }

    /**
     * POST /api/admin/organizers/{id}/activate
     */
    public function activate(int $id)
    {
        $organizer = $this->find($id);
        $model     = new OrganizerModel();
        $model->update($id, ['is_active' => 1]);
        (new AuditService())->record('Organizer reactivated', (string) $organizer['name'], 'Organizers', [
            'target_type' => 'organizer', 'target_id' => $id,
            'reason'      => trim((string) ($this->payload()['reason'] ?? '')) ?: 'Not recorded',
        ]);

        return $this->success(OrganizerModel::present($model->find($id)), 'Organizer activated.');
    }

    /**
     * POST /api/admin/organizers/{id}/deactivate
     */
    public function deactivate(int $id)
    {
        $organizer = $this->find($id);
        $model     = new OrganizerModel();
        $model->update($id, ['is_active' => 0]);
        (new TokenService())->revokeAll('organizer', $id);
        (new AuditService())->record('Organizer deactivated', (string) $organizer['name'], 'Organizers', [
            'target_type' => 'organizer', 'target_id' => $id,
            'reason'      => trim((string) ($this->payload()['reason'] ?? '')) ?: 'Not recorded',
        ]);

        return $this->success(OrganizerModel::present($model->find($id)), 'Organizer deactivated and signed out.');
    }

    /**
     * POST /api/admin/organizers/{id}/reset-password {password?}
     * Without a password, a random temporary password is generated and returned once.
     */
    public function resetPassword(int $id)
    {
        $this->find($id);

        $data = $this->validateOrFail($this->payload(), [
            'password' => 'permit_empty|string|min_length[8]|max_length[72]',
        ]);

        $password = ($data['password'] ?? '') !== '' ? $data['password'] : $this->temporaryPassword();

        (new OrganizerModel())->update($id, ['password' => password_hash($password, PASSWORD_DEFAULT)]);
        (new TokenService())->revokeAll('organizer', $id);

        return $this->success(
            ['temporary_password' => $password],
            'Password reset. Share the new password with the organizer securely; it is shown only once.'
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function find(int $id): array
    {
        $organizer = (new OrganizerModel())->find($id);
        if ($organizer === null) {
            throw ApiException::notFound('Organizer');
        }

        return $organizer;
    }

    private function temporaryPassword(): string
    {
        return kitakit_random_code(4) . '-' . kitakit_random_code(4) . '-' . kitakit_random_code(4);
    }
}
