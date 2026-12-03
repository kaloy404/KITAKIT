<?php

namespace App\Controllers\Api;

use App\Exceptions\ApiException;
use CodeIgniter\API\ResponseTrait;
use CodeIgniter\Controller;
use CodeIgniter\HTTP\IncomingRequest;
use CodeIgniter\HTTP\ResponseInterface;
use CodeIgniter\Model;
use ReflectionMethod;
use Throwable;

/**
 * Base class for every API controller.
 *
 * Response envelope:
 *   success: {"status":"success","message":"...","data":...,"meta":{...}}
 *   error:   {"status":"error","message":"...","errors":{"field":"message"}}
 *
 * @property IncomingRequest $request
 */
abstract class BaseApiController extends Controller
{
    use ResponseTrait;

    protected $helpers = ['kitakit', 'url', 'text'];

    /**
     * Wraps every action so ApiException and unexpected errors become JSON.
     */
    public function _remap(string $method, ...$params)
    {
        if (! $this->isPublicAction($method)) {
            return $this->error('Endpoint not found.', 404);
        }

        try {
            return $this->{$method}(...$params);
        } catch (ApiException $e) {
            return $this->error($e->getMessage(), $e->getStatus(), $e->getErrors());
        } catch (Throwable $e) {
            log_message('error', '[KITAKIT API] {exception}', ['exception' => $e]);

            $message = ENVIRONMENT === 'production'
                ? 'An unexpected error occurred. Please try again.'
                : sprintf('%s (%s:%d)', $e->getMessage(), basename($e->getFile()), $e->getLine());

            return $this->error($message, 500);
        }
    }

    private function isPublicAction(string $method): bool
    {
        if ($method === '' || str_starts_with($method, '_') || ! method_exists($this, $method)) {
            return false;
        }

        $reflection = new ReflectionMethod($this, $method);

        return $reflection->isPublic()
            && ! $reflection->isStatic()
            && $reflection->getDeclaringClass()->getName() !== Controller::class;
    }

    // ------------------------------------------------------------------
    // Responses
    // ------------------------------------------------------------------

    /**
     * @param array<string, mixed> $meta
     */
    protected function success(mixed $data = null, string $message = 'OK', int $status = 200, array $meta = []): ResponseInterface
    {
        $body = ['status' => 'success', 'message' => $message, 'data' => $data];
        if ($meta !== []) {
            $body['meta'] = $meta;
        }

        return $this->respond($body, $status);
    }

    protected function created(mixed $data = null, string $message = 'Created.'): ResponseInterface
    {
        return $this->success($data, $message, 201);
    }

    /**
     * @param array<string, string> $errors
     */
    protected function error(string $message, int $status = 400, array $errors = []): ResponseInterface
    {
        $body = ['status' => 'error', 'message' => $message];
        if ($errors !== []) {
            $body['errors'] = $errors;
        }

        return $this->respond($body, $status);
    }

    /**
     * Streams a stored file. $inline=false forces a download dialog.
     */
    protected function sendFile(string $absolutePath, ?string $downloadName = null, bool $inline = true, int $cacheSeconds = 0): ResponseInterface
    {
        if ($absolutePath === '' || ! is_file($absolutePath)) {
            throw ApiException::notFound('File');
        }

        $mime = mime_content_type($absolutePath) ?: 'application/octet-stream';
        $name = str_replace(['"', '\\', "\r", "\n"], '', $downloadName ?? basename($absolutePath));

        return $this->response
            ->setStatusCode(200)
            ->setHeader('Content-Type', $mime)
            ->setHeader('Content-Length', (string) filesize($absolutePath))
            ->setHeader('Content-Disposition', ($inline ? 'inline' : 'attachment') . '; filename="' . $name . '"')
            ->setHeader('Cache-Control', $cacheSeconds > 0 ? "public, max-age={$cacheSeconds}" : 'private, no-cache')
            ->setHeader('X-Content-Type-Options', 'nosniff')
            ->setBody((string) file_get_contents($absolutePath));
    }

    /**
     * Raw binary response (e.g. a rendered PNG preview).
     */
    protected function sendBinary(string $bytes, string $mime, string $filename, bool $inline = true): ResponseInterface
    {
        return $this->response
            ->setStatusCode(200)
            ->setHeader('Content-Type', $mime)
            ->setHeader('Content-Disposition', ($inline ? 'inline' : 'attachment') . '; filename="' . $filename . '"')
            ->setHeader('Cache-Control', 'private, no-cache')
            ->setBody($bytes);
    }

    // ------------------------------------------------------------------
    // Input
    // ------------------------------------------------------------------

    /**
     * Request body as an array, from JSON, multipart/form-data or url-encoded input.
     *
     * @return array<string, mixed>
     */
    protected function payload(): array
    {
        $contentType = strtolower($this->request->getHeaderLine('Content-Type'));

        if (str_contains($contentType, 'application/json')) {
            $body = trim((string) $this->request->getBody());
            if ($body === '') {
                return [];
            }

            $data = json_decode($body, true);
            if (! is_array($data)) {
                throw ApiException::badRequest('The request body is not valid JSON.');
            }

            return $data;
        }

        $post = $this->request->getPost();
        if (is_array($post) && $post !== []) {
            return $post;
        }

        $raw = $this->request->getRawInput();

        return is_array($raw) ? $raw : [];
    }

    /**
     * Runs CodeIgniter validation and returns only the validated fields.
     *
     * @param array<string, mixed>  $data
     * @param array<string, string|array<int|string, mixed>> $rules
     * @param array<string, array<string, string>> $messages
     *
     * @return array<string, mixed>
     */
    protected function validateOrFail(array $data, array $rules, array $messages = []): array
    {
        // JSON numbers and booleans become strings so the (strict) validation rules treat
        // them exactly like form-data input.
        array_walk_recursive($data, static function (mixed &$value): void {
            if (is_bool($value)) {
                $value = $value ? '1' : '0';
            } elseif (is_int($value) || is_float($value)) {
                $value = (string) $value;
            }
        });

        // The validation service is shared; clear errors left by an earlier run in this request.
        service('validation')->reset();

        if (! $this->validateData($data, $rules, $messages)) {
            throw ApiException::validation($this->validator->getErrors());
        }

        return $this->validator->getValidated();
    }

    /**
     * Picks keys from the payload that were actually sent (for partial updates).
     *
     * @param array<string, mixed> $data
     * @param list<string>         $keys
     *
     * @return array<string, mixed>
     */
    protected function only(array $data, array $keys): array
    {
        return array_intersect_key($data, array_flip($keys));
    }

    /**
     * Converts the listed date fields to "Y-m-d H:i:s" or throws a validation error.
     *
     * @param array<string, mixed> $data
     * @param list<string>         $fields
     *
     * @return array<string, mixed>
     */
    protected function normalizeDates(array $data, array $fields): array
    {
        $errors = [];

        foreach ($fields as $field) {
            if (! array_key_exists($field, $data)) {
                continue;
            }

            $value = kitakit_datetime($data[$field]);
            if ($value === false) {
                $errors[$field] = 'Use a valid date and time, e.g. 2026-12-01 09:00.';

                continue;
            }

            $data[$field] = $value;
        }

        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        return $data;
    }

    // ------------------------------------------------------------------
    // Pagination
    // ------------------------------------------------------------------

    protected function perPage(int $default = 20, int $max = 100): int
    {
        $value = (int) ($this->request->getGet('per_page') ?? $default);

        return min($max, max(1, $value));
    }

    protected function page(): int
    {
        return max(1, (int) ($this->request->getGet('page') ?? 1));
    }

    /**
     * Paginates a (pre-filtered) model query.
     *
     * @return array{0: list<array<string, mixed>>, 1: array<string, int>}
     */
    protected function paginateModel(Model $model, int $defaultPerPage = 20): array
    {
        $perPage = $this->perPage($defaultPerPage);
        $page    = $this->page();
        $rows    = $model->paginate($perPage, 'default', $page);
        $pager   = $model->pager;

        return [$rows, [
            'page'      => $page,
            'per_page'  => $perPage,
            'total'     => $pager->getTotal(),
            'last_page' => max(1, $pager->getPageCount()),
        ]];
    }
}
