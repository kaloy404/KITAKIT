<?php

namespace App\Controllers\Api;

use App\Controllers\BaseController;
use App\Models\AdminModel;
use App\Models\OrganizerModel;
use App\Models\ApiTokenModel;

class AuthController extends BaseController
{
    private function json($data, $status = 200)
    {
        return $this->response
            ->setStatusCode($status)
            ->setJSON($data);
    }

    private function createToken($userType, $userId)
    {
        $plainToken = bin2hex(random_bytes(32));

        $tokens = new ApiTokenModel();

        $tokens->insert([
            'user_type'  => $userType,
            'user_id'    => $userId,
            'token_hash' => hash('sha256', $plainToken),
            'expires_at' => date(
                'Y-m-d H:i:s',
                strtotime('+7 days')
            ),
        ]);

        return $plainToken;
    }

    // ORGANIZER REGISTRATION
    public function registerOrganizer()
    {
        $data = $this->request->getJSON(true);

        if (!is_array($data)) {
            return $this->json([
                'status' => 'error',
                'message' => 'Invalid JSON request.'
            ], 400);
        }

        $rules = [
            'name' => 'required|min_length[2]|max_length[150]',
            'email' => 'required|valid_email|max_length[150]',
            'password' => 'required|min_length[8]',
            'organization_name' => 'permit_empty|max_length[200]',
            'contact_number' => 'permit_empty|max_length[30]',
        ];

        if (!$this->validateData($data, $rules)) {
            return $this->json([
                'status' => 'error',
                'message' => 'Validation failed.',
                'errors' => $this->validator->getErrors()
            ], 422);
        }

        $organizers = new OrganizerModel();

        if ($organizers->where('email', $data['email'])->first()) {
            return $this->json([
                'status' => 'error',
                'message' => 'Email is already registered.'
            ], 409);
        }

        $organizerId = $organizers->insert([
            'name' => $data['name'],
            'email' => strtolower(trim($data['email'])),
            'password' => password_hash(
                $data['password'],
                PASSWORD_DEFAULT
            ),
            'organization_name' => $data['organization_name'] ?? null,
            'contact_number' => $data['contact_number'] ?? null,
            'is_active' => 1,
        ]);

        if (!$organizerId) {
            return $this->json([
                'status' => 'error',
                'message' => 'Unable to register organizer.'
            ], 500);
        }

        return $this->json([
            'status' => 'success',
            'message' => 'Organizer registered successfully.',
            'organizer_id' => $organizerId
        ], 201);
    }

    // ORGANIZER LOGIN
    public function organizerLogin()
    {
        return $this->loginUser('organizer');
    }

    // ADMIN LOGIN
    public function adminLogin()
    {
        return $this->loginUser('admin');
    }

    private function loginUser($userType)
    {
        $data = $this->request->getJSON(true);

        if (!is_array($data)) {
            return $this->json([
                'status' => 'error',
                'message' => 'Invalid JSON request.'
            ], 400);
        }

        $email = strtolower(trim($data['email'] ?? ''));
        $password = $data['password'] ?? '';

        if (
            !filter_var($email, FILTER_VALIDATE_EMAIL) ||
            !is_string($password) ||
            $password === ''
        ) {

            return $this->json([
                'status' => 'error',
                'message' => 'Valid email and password are required.'
            ], 422);
        }

        if ($userType === 'admin') {
            $model = new AdminModel();
        } else {
            $model = new OrganizerModel();
        }

        $user = $model->where('email', $email)->first();

        if (
            !$user ||
            !password_verify($password, $user['password']) ||
            (int) $user['is_active'] !== 1
        ) {
            return $this->json([
                'status' => 'error',
                'message' => 'Invalid credentials or inactive account.'
            ], 401);
        }

        $token = $this->createToken($userType, $user['id']);

        unset($user['password']);

        return $this->json([
            'status' => 'success',
            'message' => 'Login successful.',
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_in' => 604800,
            'user_type' => $userType,
            'user' => $user
        ]);
    }

    // LOGOUT
    public function logout()
    {
        $header = $this->request->getHeaderLine('Authorization');

        if (!preg_match('/^Bearer\s+(\S+)$/i', $header, $matches)) {
            return $this->json([
                'status' => 'error',
                'message' => 'Authentication token required.'
            ], 401);
        }

        $tokenHash = hash('sha256', $matches[1]);

        $tokens = new ApiTokenModel();

        $tokens->where('token_hash', $tokenHash)->delete();

        return $this->json([
            'status' => 'success',
            'message' => 'Logged out successfully.'
        ]);
    }

    // CURRENT USER PROFILE
    public function me()
    {
        $identity = $this->getIdentity();

        if (!$identity) {
            return $this->json([
                'status' => 'error',
                'message' => 'Unauthorized.'
            ], 401);
        }

        $model = $identity['type'] === 'admin'
            ? new AdminModel()
            : new OrganizerModel();

        $user = $model->find($identity['id']);

        if (!$user) {
            return $this->json([
                'status' => 'error',
                'message' => 'User not found.'
            ], 404);
        }

        unset($user['password']);

        return $this->json([
            'status' => 'success',
            'user_type' => $identity['type'],
            'user' => $user
        ]);
    }

    private function getIdentity()
    {
        $header = $this->request->getHeaderLine('Authorization');

        if (!preg_match('/^Bearer\s+(\S+)$/i', $header, $matches)) {
            return null;
        }

        $tokenHash = hash('sha256', $matches[1]);

        $token = (new ApiTokenModel())
            ->where('token_hash', $tokenHash)
            ->where('expires_at >', date('Y-m-d H:i:s'))
            ->first();

        if (!$token) {
            return null;
        }

        if (!in_array($token['user_type'], ['admin', 'organizer'], true)) {
            return null;
        }

        $model = $token['user_type'] === 'admin'
            ? new AdminModel()
            : new OrganizerModel();

        $user = $model->find($token['user_id']);

        if (!$user || (int) $user['is_active'] !== 1) {
            return null;
        }

        return [
            'type' => $token['user_type'],
            'id' => (int) $token['user_id']
        ];
    }
}
