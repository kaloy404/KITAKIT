<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */
$routes->get('/', 'Home::index');

service('auth')->routes($routes);

$routes->group('api', function ($routes) {

    // PUBLIC AUTHENTICATION ROUTES
    $routes->post(
        'organizer/register',
        'Api\AuthController::registerOrganizer'
    );

    $routes->post(
        'organizer/login',
        'Api\AuthController::organizerLogin'
    );

    $routes->post(
        'admin/login',
        'Api\AuthController::adminLogin'
    );

    // GENERAL AUTHENTICATED ROUTES
    $routes->group('', ['filter' => 'auth'], function ($routes) {

        // ACCOUNT
        $routes->get(
            'me',
            'Api\AuthController::me'
        );

        $routes->post(
            'logout',
            'Api\AuthController::logout'
        );

        // EVENTS
        $routes->get(
            'events',
            'Api\EventController::index'
        );

        $routes->get(
            'events/(:num)',
            'Api\EventController::show/$1'
        );

        $routes->post(
            'events',
            'Api\EventController::create'
        );

        $routes->put(
            'events/(:num)',
            'Api\EventController::update/$1'
        );

        $routes->delete(
            'events/(:num)',
            'Api\EventController::delete/$1'
        );
    });

    // ADMIN-ONLY ROUTES
    // This route uses AdminAuthFilter directly.
    $routes->group('', ['filter' => 'adminAuth'], function ($routes) {

        $routes->get(
            'admin/organizers',
            'Api\AdminController::organizers'
        );
    });
});
