<?php

namespace App\Exceptions;

use RuntimeException;
use Throwable;

/**
 * Thrown from controllers and services to end a request with a JSON error.
 * BaseApiController::_remap() converts it into a response.
 */
class ApiException extends RuntimeException
{
    /**
     * @param array<string, string> $errors Field => message
     */
    public function __construct(
        string $message,
        int $status = 400,
        protected array $errors = [],
        ?Throwable $previous = null,
    ) {
        parent::__construct($message, $status, $previous);
    }

    public function getStatus(): int
    {
        return $this->getCode() >= 400 && $this->getCode() < 600 ? $this->getCode() : 400;
    }

    /**
     * @return array<string, string>
     */
    public function getErrors(): array
    {
        return $this->errors;
    }

    public static function badRequest(string $message): static
    {
        return new static($message, 400);
    }

    public static function unauthorized(string $message = 'Authentication required.'): static
    {
        return new static($message, 401);
    }

    public static function forbidden(string $message = 'You are not allowed to perform this action.'): static
    {
        return new static($message, 403);
    }

    public static function notFound(string $what = 'Resource'): static
    {
        return new static("{$what} not found.", 404);
    }

    public static function conflict(string $message): static
    {
        return new static($message, 409);
    }

    /**
     * @param array<string, string> $errors
     */
    public static function validation(array $errors, string $message = 'Please correct the highlighted fields.'): static
    {
        return new static($message, 422, $errors);
    }

    /**
     * Business rule violation that is not tied to a single field.
     */
    public static function unprocessable(string $message): static
    {
        return new static($message, 422);
    }
}
