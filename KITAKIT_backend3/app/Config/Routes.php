<?php

use CodeIgniter\Router\RouteCollection;

/**
 * KITAKIT REST API routes.
 *
 * @var RouteCollection $routes
 */
$routes->addPlaceholder('token', '[a-fA-F0-9]{64}');

$routes->get('/', 'Home::index');

// CORS pre-flight requests.
$routes->options(
    'api',
    static fn () => service('response')->setStatusCode(204)
);

$routes->options(
    'api/(:any)',
    static fn () => service('response')->setStatusCode(204)
);

$routes->group('api', static function (RouteCollection $routes): void {
    $routes->get('health', 'Api\HealthController::index');

    // ------------------------------------------------------------------
    // Authentication (admins and organizers)
    // ------------------------------------------------------------------
    // One sign-in for both: the React login page (admins are recognised by their e-mail/username).
    $routes->post('auth/login', 'Api\AuthController::login', ['filter' => 'throttle']);
    $routes->post('auth/admin/login', 'Api\AuthController::adminLogin', ['filter' => 'throttle']);
    $routes->post('auth/organizer/login', 'Api\AuthController::organizerLogin', ['filter' => 'throttle']);
    $routes->post('auth/organizer/register', 'Api\AuthController::organizerRegister', ['filter' => 'throttle']);
    $routes->get('auth/me', 'Api\AuthController::me', ['filter' => 'apiauth:admin,organizer']);
    $routes->put('auth/me', 'Api\AuthController::updateProfile', ['filter' => 'apiauth:admin,organizer']);
    $routes->put('auth/password', 'Api\AuthController::changePassword', ['filter' => 'apiauth:admin,organizer']);
    $routes->post('auth/logout', 'Api\AuthController::logout', ['filter' => 'apiauth:admin,organizer']);

    // ------------------------------------------------------------------
    // Public event pages and registration
    // ------------------------------------------------------------------
    $routes->get('public/events', 'Api\PublicEventController::index');
    $routes->get('public/events/(:segment)', 'Api\PublicEventController::show/$1');
    $routes->get('public/events/(:segment)/image', 'Api\PublicEventController::image/$1');
    $routes->get('public/events/(:segment)/payment-qr', 'Api\PublicEventController::paymentQr/$1');
    $routes->post('public/events/(:segment)/register', 'Api\PublicEventController::register/$1', ['filter' => 'throttle:60']);

    // ------------------------------------------------------------------
    // Participant self-service (access token from the registration email)
    // ------------------------------------------------------------------
    $routes->get('participant/(:token)', 'Api\ParticipantController::show/$1');
    $routes->put('participant/(:token)/profile', 'Api\ParticipantController::updateProfile/$1');
    $routes->post('participant/(:token)/cancel', 'Api\ParticipantController::cancel/$1');
    $routes->post('participant/(:token)/payments', 'Api\ParticipantController::submitPayment/$1');
    $routes->get('participant/(:token)/qr', 'Api\ParticipantController::qr/$1');
    $routes->get('participant/(:token)/pass', 'Api\ParticipantController::pass/$1');
    $routes->get('participant/(:token)/evaluation', 'Api\ParticipantController::evaluation/$1');
    $routes->post('participant/(:token)/evaluation', 'Api\ParticipantController::submitEvaluation/$1');
    $routes->get('participant/(:token)/certificate', 'Api\ParticipantController::certificate/$1');

    // ------------------------------------------------------------------
    // Kiosk devices (X-Kiosk-Token header)
    // ------------------------------------------------------------------
    $routes->group('kiosk', ['filter' => 'kioskauth'], static function (RouteCollection $routes): void {
        $routes->get('session', 'Api\KioskController::session');
        $routes->post('heartbeat', 'Api\KioskController::heartbeat');
        $routes->post('check-in', 'Api\KioskController::checkIn');
    });

    // ------------------------------------------------------------------
    // Webhooks (n8n callbacks, X-Webhook-Secret header)
    // ------------------------------------------------------------------
    $routes->post('webhooks/n8n/facebook-posts/(:num)', 'Api\WebhookController::facebookPostResult/$1');
    $routes->get('webhooks/n8n/facebook-posts/(:num)/poster', 'Api\WebhookController::facebookPostPoster/$1');

    // ------------------------------------------------------------------
    // Administrator
    // ------------------------------------------------------------------
    $routes->group('admin', ['filter' => 'apiauth:admin'], static function (RouteCollection $routes): void {
        $routes->get('dashboard', 'Api\Admin\DashboardController::index');

        $routes->get('admins', 'Api\Admin\AdminAccountController::index');
        $routes->post('admins', 'Api\Admin\AdminAccountController::create');
        $routes->put('admins/(:num)', 'Api\Admin\AdminAccountController::update/$1');
        $routes->post('admins/(:num)/activate', 'Api\Admin\AdminAccountController::activate/$1');
        $routes->post('admins/(:num)/deactivate', 'Api\Admin\AdminAccountController::deactivate/$1');

        $routes->get('organizers', 'Api\Admin\OrganizerController::index');
        $routes->post('organizers', 'Api\Admin\OrganizerController::create');
        $routes->get('organizers/(:num)', 'Api\Admin\OrganizerController::show/$1');
        $routes->put('organizers/(:num)', 'Api\Admin\OrganizerController::update/$1');
        $routes->delete('organizers/(:num)', 'Api\Admin\OrganizerController::destroy/$1');
        $routes->post('organizers/(:num)/activate', 'Api\Admin\OrganizerController::activate/$1');
        $routes->post('organizers/(:num)/deactivate', 'Api\Admin\OrganizerController::deactivate/$1');
        $routes->post('organizers/(:num)/reset-password', 'Api\Admin\OrganizerController::resetPassword/$1');

        $routes->get('events', 'Api\Admin\EventController::index');
        $routes->get('events/(:num)', 'Api\Admin\EventController::show/$1');
        $routes->post('events/(:num)/cancel', 'Api\Admin\EventController::cancel/$1');

        $routes->get('participants', 'Api\Admin\ParticipantController::index');
        $routes->get('participants/(:num)', 'Api\Admin\ParticipantController::show/$1');

        // React admin workspace (src/pages/Admin)
        $routes->get('workspace', 'Api\Admin\WorkspaceController::index');
        $routes->post('organizers/(:num)/status', 'Api\Admin\WorkspaceController::organizerStatus/$1');
        $routes->post('events/(:num)/status', 'Api\Admin\WorkspaceController::eventStatus/$1');
        $routes->post('reports/(:num)/review', 'Api\Admin\WorkspaceController::reviewReport/$1');
        $routes->get('settings', 'Api\Admin\WorkspaceController::settings');
        $routes->put('settings', 'Api\Admin\WorkspaceController::saveSettings');
        $routes->get('account', 'Api\Admin\WorkspaceController::account');
        $routes->put('account', 'Api\Admin\WorkspaceController::updateAccount');
        $routes->get('account/avatar', 'Api\Admin\WorkspaceController::avatar');
    });

    // ------------------------------------------------------------------
    // Organizer (every route below is scoped to events the organizer owns)
    // ------------------------------------------------------------------
    $routes->group('organizer', ['filter' => 'apiauth:organizer'], static function (RouteCollection $routes): void {
        $routes->get('dashboard', 'Api\Organizer\DashboardController::index');

        // Gmail integration
        $routes->get('gmail','Api\Organizer\GmailController::status');
        $routes->post('gmail/connect','Api\Organizer\GmailController::connect');
        $routes->post('gmail/exchange','Api\Organizer\GmailController::exchange');
        $routes->delete('gmail', 'Api\Organizer\GmailController::disconnect');

        //Facebook integration
        $routes->get('facebook','Api\Organizer\FacebookConnectionController::status');
        $routes->post('facebook/connect','Api\Organizer\FacebookConnectionController::connect');
        $routes->post('facebook/exchange','Api\Organizer\FacebookConnectionController::exchange');
        $routes->post('facebook/page','Api\Organizer\FacebookConnectionController::selectPage');
        $routes->delete('facebook','Api\Organizer\FacebookConnectionController::disconnect');

        // Events
        $routes->get('events', 'Api\Organizer\EventController::index');
        $routes->post('events', 'Api\Organizer\EventController::create');
        $routes->get('events/(:num)', 'Api\Organizer\EventController::show/$1');
        $routes->put('events/(:num)', 'Api\Organizer\EventController::update/$1');
        $routes->patch('events/(:num)', 'Api\Organizer\EventController::update/$1');
        $routes->delete('events/(:num)', 'Api\Organizer\EventController::destroy/$1');
        $routes->post('events/(:num)/publish', 'Api\Organizer\EventController::publish/$1');
        $routes->post('events/(:num)/unpublish', 'Api\Organizer\EventController::unpublish/$1');
        $routes->post('events/(:num)/cancel', 'Api\Organizer\EventController::cancel/$1');
        $routes->post('events/(:num)/complete', 'Api\Organizer\EventController::complete/$1');
        $routes->get('events/(:num)/stats', 'Api\Organizer\EventController::stats/$1');
        $routes->get('events/(:num)/image', 'Api\Organizer\EventController::image/$1');
        $routes->post('events/(:num)/image', 'Api\Organizer\EventController::uploadImage/$1');
        $routes->delete('events/(:num)/image', 'Api\Organizer\EventController::deleteImage/$1');
        $routes->get('events/(:num)/payment-qr', 'Api\Organizer\EventController::paymentQr/$1');
        $routes->post('events/(:num)/payment-qr', 'Api\Organizer\EventController::uploadPaymentQr/$1');
        $routes->delete('events/(:num)/payment-qr', 'Api\Organizer\EventController::deletePaymentQr/$1');

        // Sessions (agenda)
        $routes->get('events/(:num)/sessions', 'Api\Organizer\EventSessionController::index/$1');
        $routes->post('events/(:num)/sessions', 'Api\Organizer\EventSessionController::create/$1');
        $routes->put('events/(:num)/sessions/(:num)', 'Api\Organizer\EventSessionController::update/$1/$2');
        $routes->delete('events/(:num)/sessions/(:num)', 'Api\Organizer\EventSessionController::destroy/$1/$2');

        // Registrations
        $routes->get('events/(:num)/registrations', 'Api\Organizer\RegistrationController::index/$1');
        $routes->get('events/(:num)/registrations/export', 'Api\Organizer\RegistrationController::export/$1');
        $routes->post('events/(:num)/registrations', 'Api\Organizer\RegistrationController::create/$1');
        $routes->get('events/(:num)/registrations/(:num)', 'Api\Organizer\RegistrationController::show/$1/$2');
        $routes->post('events/(:num)/registrations/(:num)/confirm', 'Api\Organizer\RegistrationController::confirm/$1/$2');
        $routes->post('events/(:num)/registrations/(:num)/cancel', 'Api\Organizer\RegistrationController::cancel/$1/$2');
        $routes->post('events/(:num)/registrations/(:num)/resend', 'Api\Organizer\RegistrationController::resend/$1/$2');
        $routes->get('events/(:num)/registrations/(:num)/pass', 'Api\Organizer\RegistrationController::pass/$1/$2');
        $routes->post('events/(:num)/registrations/(:num)/payments', 'Api\Organizer\PaymentController::recordOnsite/$1/$2');

        // Payments
        $routes->get('events/(:num)/payments', 'Api\Organizer\PaymentController::index/$1');
        $routes->get('events/(:num)/payments/(:num)', 'Api\Organizer\PaymentController::show/$1/$2');
        $routes->get('events/(:num)/payments/(:num)/proof', 'Api\Organizer\PaymentController::proof/$1/$2');
        $routes->post('events/(:num)/payments/(:num)/verify', 'Api\Organizer\PaymentController::verify/$1/$2');
        $routes->post('events/(:num)/payments/(:num)/reject', 'Api\Organizer\PaymentController::reject/$1/$2');

        // Check-in windows
        $routes->get('events/(:num)/checkin-windows', 'Api\Organizer\CheckinWindowController::index/$1');
        $routes->post('events/(:num)/checkin-windows', 'Api\Organizer\CheckinWindowController::create/$1');
        $routes->put('events/(:num)/checkin-windows/(:num)', 'Api\Organizer\CheckinWindowController::update/$1/$2');
        $routes->delete('events/(:num)/checkin-windows/(:num)', 'Api\Organizer\CheckinWindowController::destroy/$1/$2');

        // Attendance
        $routes->get('events/(:num)/attendance', 'Api\Organizer\AttendanceController::index/$1');
        $routes->get('events/(:num)/attendance/summary', 'Api\Organizer\AttendanceController::summary/$1');
        $routes->post('events/(:num)/attendance/check-in', 'Api\Organizer\AttendanceController::manualCheckIn/$1');
        $routes->get('events/(:num)/attendance/corrections', 'Api\Organizer\AttendanceController::corrections/$1');
        $routes->post('events/(:num)/attendance/corrections', 'Api\Organizer\AttendanceController::correct/$1');

        // Kiosk sessions
        $routes->get('events/(:num)/kiosks', 'Api\Organizer\KioskSessionController::index/$1');
        $routes->post('events/(:num)/kiosks', 'Api\Organizer\KioskSessionController::create/$1');
        $routes->post('events/(:num)/kiosks/(:num)/end', 'Api\Organizer\KioskSessionController::end/$1/$2');

        // Event pass template and bulk generation
        $routes->get('events/(:num)/pass-template', 'Api\Organizer\PassTemplateController::show/$1');
        $routes->post('events/(:num)/pass-template', 'Api\Organizer\PassTemplateController::save/$1');
        $routes->delete('events/(:num)/pass-template', 'Api\Organizer\PassTemplateController::destroy/$1');
        $routes->get('events/(:num)/pass-template/image', 'Api\Organizer\PassTemplateController::image/$1');
        $routes->get('events/(:num)/pass-template/preview', 'Api\Organizer\PassTemplateController::preview/$1');
        $routes->post('events/(:num)/passes/generate', 'Api\Organizer\PassTemplateController::generateAll/$1');

        // Announcements and email logs
        $routes->get('events/(:num)/announcements', 'Api\Organizer\AnnouncementController::index/$1');
        $routes->post('events/(:num)/announcements', 'Api\Organizer\AnnouncementController::create/$1');
        $routes->get('events/(:num)/announcements/(:num)', 'Api\Organizer\AnnouncementController::show/$1/$2');
        $routes->put('events/(:num)/announcements/(:num)', 'Api\Organizer\AnnouncementController::update/$1/$2');
        $routes->delete('events/(:num)/announcements/(:num)', 'Api\Organizer\AnnouncementController::destroy/$1/$2');
        $routes->post('events/(:num)/announcements/(:num)/send', 'Api\Organizer\AnnouncementController::send/$1/$2');
        $routes->get('events/(:num)/email-logs', 'Api\Organizer\EmailLogController::index/$1');
        $routes->post('events/(:num)/email-logs/(:num)/retry', 'Api\Organizer\EmailLogController::retry/$1/$2');

        // Evaluation
        $routes->get('events/(:num)/evaluation', 'Api\Organizer\EvaluationController::show/$1');
        $routes->put('events/(:num)/evaluation', 'Api\Organizer\EvaluationController::save/$1');
        $routes->post('events/(:num)/evaluation/questions', 'Api\Organizer\EvaluationController::addQuestion/$1');
        $routes->put('events/(:num)/evaluation/questions/(:num)', 'Api\Organizer\EvaluationController::updateQuestion/$1/$2');
        $routes->delete('events/(:num)/evaluation/questions/(:num)', 'Api\Organizer\EvaluationController::deleteQuestion/$1/$2');
        $routes->get('events/(:num)/evaluation/responses', 'Api\Organizer\EvaluationController::responses/$1');
        $routes->get('events/(:num)/evaluation/summary', 'Api\Organizer\EvaluationController::summary/$1');
        $routes->post('events/(:num)/evaluation/invite', 'Api\Organizer\EvaluationController::invite/$1');

        // Certificates
        $routes->get('events/(:num)/certificate-template', 'Api\Organizer\CertificateController::template/$1');
        $routes->post('events/(:num)/certificate-template', 'Api\Organizer\CertificateController::saveTemplate/$1');
        $routes->delete('events/(:num)/certificate-template', 'Api\Organizer\CertificateController::deleteTemplate/$1');
        $routes->get('events/(:num)/certificate-template/image', 'Api\Organizer\CertificateController::templateImage/$1');
        $routes->get('events/(:num)/certificate-template/preview', 'Api\Organizer\CertificateController::preview/$1');
        $routes->get('events/(:num)/certificates', 'Api\Organizer\CertificateController::index/$1');
        $routes->get('events/(:num)/certificates/eligibility', 'Api\Organizer\CertificateController::eligibility/$1');
        $routes->post('events/(:num)/certificates/issue', 'Api\Organizer\CertificateController::issue/$1');
        $routes->get('events/(:num)/certificates/(:num)/download', 'Api\Organizer\CertificateController::download/$1/$2');
        $routes->post('events/(:num)/certificates/(:num)/email', 'Api\Organizer\CertificateController::email/$1/$2');
        $routes->delete('events/(:num)/certificates/(:num)', 'Api\Organizer\CertificateController::revoke/$1/$2');

        // Facebook posts (caption generation + n8n publishing)
        $routes->get('events/(:num)/facebook-posts', 'Api\Organizer\FacebookPostController::index/$1');
        $routes->post('events/(:num)/facebook-posts', 'Api\Organizer\FacebookPostController::create/$1');
        $routes->put('events/(:num)/facebook-posts/(:num)', 'Api\Organizer\FacebookPostController::update/$1/$2');
        $routes->delete('events/(:num)/facebook-posts/(:num)', 'Api\Organizer\FacebookPostController::destroy/$1/$2');
        $routes->post('events/(:num)/facebook-posts/(:num)/generate', 'Api\Organizer\FacebookPostController::generate/$1/$2');
        $routes->get('events/(:num)/facebook-posts/(:num)/poster', 'Api\Organizer\FacebookPostController::poster/$1/$2');
        $routes->post('events/(:num)/facebook-posts/(:num)/poster', 'Api\Organizer\FacebookPostController::uploadPoster/$1/$2');
        $routes->post('events/(:num)/facebook-posts/(:num)/publish', 'Api\Organizer\FacebookPostController::publish/$1/$2');
    });

    // ------------------------------------------------------------------
    // React frontend (kitakit) - requests and responses use the pages' own field names
    // ------------------------------------------------------------------
    $routes->get('app/public/events/(:segment)', 'Api\Frontend\PublicController::show/$1');
    $routes->get('app/public/events/(:segment)/poster', 'Api\Frontend\PublicController::poster/$1');
    $routes->get('app/public/events/(:segment)/pass-template', 'Api\Frontend\PublicController::passTemplate/$1');
    $routes->post('app/public/events/(:segment)/register', 'Api\Frontend\PublicController::register/$1', ['filter' => 'throttle:60']);
    $routes->post('app/public/events/(:segment)/report', 'Api\Frontend\PublicController::report/$1', ['filter' => 'throttle:10']);

    $routes->group('app', ['filter' => 'apiauth:organizer'], static function (RouteCollection $routes): void {
        $routes->get('workspace', 'Api\Frontend\WorkspaceController::index');
        $routes->post('events', 'Api\Frontend\WorkspaceController::create');
        $routes->put('events/(:num)', 'Api\Frontend\WorkspaceController::update/$1');
        $routes->post('events/(:num)/scan', 'Api\Frontend\WorkspaceController::scan/$1');
        $routes->get('events/(:num)/poster', 'Api\Frontend\WorkspaceController::poster/$1');
        $routes->get('events/(:num)/pass-template', 'Api\Frontend\WorkspaceController::passTemplate/$1');
        $routes->post('events/(:num)/promotion/generate', 'Api\Frontend\WorkspaceController::generatePromotion/$1');
        $routes->post('events/(:num)/promotion/publish', 'Api\Frontend\WorkspaceController::publishPromotion/$1');
    });

    // ------------------------------------------------------------------
    // Original project URLs (kept so the existing frontend keeps working).
    // New code should use the /api/auth, /api/admin, /api/organizer and /api/public routes above.
    // ------------------------------------------------------------------
    $routes->post('organizer/register', 'Api\AuthController::organizerRegister', ['filter' => 'throttle']);
    $routes->post('organizer/login', 'Api\AuthController::organizerLogin', ['filter' => 'throttle']);
    $routes->post('admin/login', 'Api\AuthController::adminLogin', ['filter' => 'throttle']);
    $routes->post('events/(:num)/registrations', 'Api\PublicEventController::registerById/$1', ['filter' => 'throttle:60']);
    $routes->get('me', 'Api\AuthController::me', ['filter' => 'apiauth:admin,organizer']);
    $routes->post('logout', 'Api\AuthController::logout', ['filter' => 'apiauth:admin,organizer']);
    $routes->get('events', 'Api\LegacyController::events', ['filter' => 'apiauth:admin,organizer']);
    $routes->get('events/(:num)', 'Api\LegacyController::event/$1', ['filter' => 'apiauth:admin,organizer']);
    $routes->post('events', 'Api\Organizer\EventController::create', ['filter' => 'apiauth:organizer']);
    $routes->put('events/(:num)', 'Api\Organizer\EventController::update/$1', ['filter' => 'apiauth:organizer']);
    $routes->delete('events/(:num)', 'Api\Organizer\EventController::destroy/$1', ['filter' => 'apiauth:organizer']);
    $routes->get('events/(:num)/registrations', 'Api\Organizer\RegistrationController::index/$1', ['filter' => 'apiauth:organizer']);
    $routes->patch('registrations/(:num)/status', 'Api\LegacyController::registrationStatus/$1', ['filter' => 'apiauth:organizer']);
    $routes->get('events/(:num)/image', 'Api\Organizer\EventController::image/$1', ['filter' => 'apiauth:organizer']);
    $routes->post('events/(:num)/image', 'Api\Organizer\EventController::uploadImage/$1', ['filter' => 'apiauth:organizer']);
    $routes->delete('events/(:num)/image', 'Api\Organizer\EventController::deleteImage/$1', ['filter' => 'apiauth:organizer']);
});

