<?php

namespace Config;

use CodeIgniter\Config\BaseConfig;

/**
 * KITAKIT application settings.
 *
 * Every property can be overridden from .env using the "kitakit." prefix,
 * e.g.  kitakit.frontendUrl = 'http://localhost:5173'
 */
class Kitakit extends BaseConfig
{
    /**
     * Public URL of the React frontend. Used to build links inside emails.
     */
    public string $frontendUrl = 'http://localhost:5173';

    /**
     * Frontend route where a participant views their registration.
     * {token} is replaced with the registration access token.
     */
    public string $participantLinkPath = '/registration/{token}';

    /**
     * Frontend route where a participant answers the evaluation form.
     */
    public string $evaluationLinkPath = '/registration/{token}/evaluation';

    /**
     * Frontend route of a public event page. {slug} is replaced with the event slug.
     */
    public string $eventLinkPath = '/events/{slug}';

    /**
     * Comma-separated list of origins allowed to call the API from a browser.
     * Use "*" to allow every origin (not recommended outside development).
     */
    public string $corsAllowedOrigins = 'http://localhost:5173,http://127.0.0.1:5173';

    /**
     * Lifetime of admin/organizer API tokens, in hours (default 7 days).
     */
    public int $tokenTtlHours = 168;

    /**
     * Allow organizers to create their own account via POST /api/auth/organizer/register.
     * When false, only administrators can create organizer accounts.
     */
    public bool $allowOrganizerSignup = true;

    /**
     * Newly self-registered organizers start active (true) or must be
     * activated by an administrator first (false).
     */
    public bool $organizerSignupAutoActivate = true;

    /**
     * Master switch for outgoing email. When false, emails are logged as
     * "queued" and can be sent later with: php spark emails:retry
     */
    public bool $emailEnabled = true;

    /**
     * TrueType fonts used to render passes and certificates.
     */
    public string $fontRegular = APPPATH . 'ThirdParty/fonts/DejaVuSans.ttf';
    public string $fontBold    = APPPATH . 'ThirdParty/fonts/DejaVuSans-Bold.ttf';
    public string $fontSerif   = APPPATH . 'ThirdParty/fonts/DejaVuSerif-Bold.ttf';

    /**
     * Maximum upload size in kilobytes for posters, QR images, proofs and templates.
     */
    public int $maxUploadKb = 5120;

    /**
     * Currency code shown in emails and documents.
     */
    public string $currency = 'PHP';

    /**
     * Prefixes for generated identifiers.
     */
    public string $registrationCodePrefix = 'KIT';
    public string $certificatePrefix      = 'KITA';

    /**
     * Requests per minute allowed per IP address on login/signup endpoints.
     * Public event registration uses its own limit (see Routes.php).
     */
    public int $loginAttemptsPerMinute = 10;

    /**
     * Participants may cancel their own registration until this many hours
     * before the event starts.
     */
    public int $selfCancelCutoffHours = 0;

    /**
     * n8n integration for Facebook publishing.
     * The webhook receives the post payload; n8n reports the result back to
     * POST /api/webhooks/n8n/facebook-posts/{id} with header X-Webhook-Secret.
     */
    public string $n8nFacebookWebhookUrl = '';
    public string $n8nWebhookSecret      = '';

    /**
     * Optional OpenAI-compatible chat-completions endpoint for Facebook captions,
     * e.g. https://api.openai.com/v1/chat/completions
     * Leave blank to use the built-in caption template.
     */
    public string $llmApiUrl = '';
    public string $llmApiKey = '';
    public string $llmModel  = 'gpt-4o-mini';

    /**
     * Returns the allowed CORS origins as an array.
     *
     * @return list<string>
     */
    public function allowedOrigins(): array
    {
        return array_values(array_filter(array_map(
            static fn (string $origin): string => rtrim(trim($origin), '/'),
            explode(',', $this->corsAllowedOrigins)
        )));
    }
}
