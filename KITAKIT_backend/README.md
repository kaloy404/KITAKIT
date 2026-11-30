# KITAKIT Backend: Event Management System (CodeIgniter 4.7)

JSON REST API for the KITAKIT React + Vite frontend. This is the original `KITAKIT_backend` project with the full
event-management backend merged in. Your existing admins, organizers, events, API tokens and registrations
are kept. Your old URLs (`/api/organizer/login`, `/api/events`, …) keep working.

| Module | What it does |
| --- | --- |
| Authentication | Admin/organizer login with hashed bearer tokens (`api_tokens`), organizer sign-up, profile, password change, logout, rate limiting |
| Administration | Dashboard, admin accounts, organizer accounts (activate, deactivate, reset password), all events, participants |
| Events | Your fields (`event_date`, `end_date`, `location`, `venue_name`, `address`, `category`, `image`) plus slug, free/paid registration, payment details, publish → complete/cancel, statistics |
| Sessions | Agenda items inside the event schedule, optional automatic check-in window |
| Registration | Public sign-up with capacity locking and duplicate protection, free = confirmed instantly, organizer manual add, CSV export |
| Payments | Proof upload, organizer verify/reject (reviewer + time recorded), on-site cash payments |
| Attendance | Check-in windows, kiosk QR check-in, manual check-in, audited corrections |
| Kiosks | One-time device token (stored hashed), heartbeat, revoke |
| Event passes | PNG pass with name + QR from an uploaded template or a built-in design. QR codes come from a built-in encoder, so no extra package is needed |
| Announcements | Draft, schedule or send now to confirmed or all active registrants |
| Email | Every email logged in `email_logs` (queued/sent/failed, attempts, error), retry from the API or CLI |
| Evaluation | Form builder, rating/text questions, one response per registration, summary |
| Certificates | Eligibility (minimum check-ins, evaluation required), template or built-in design, unique numbers, email |
| Facebook | Caption generation (template or OpenAI-compatible API) and publishing through an n8n webhook |

Endpoint reference: [`docs/API.md`](docs/API.md) (includes the old → new URL table).

---

## 1. Requirements

- Laragon with PHP **8.2+** and MySQL 8 (the project already contains CodeIgniter 4.7.6 and Shield in `vendor/`)
- PHP extensions: `intl`, `mbstring`, `gd`, `fileinfo`, `curl`, `mysqli`. In Laragon, open *Menu → PHP → Extensions*
  and tick any that are missing.
- Nothing to `composer require`: no new packages were added.

## 2. Update your database

### You already have the `kitakit` database (from `db/kitakit.sql`)

```bash
php spark migrate
```

This runs 7 new migrations (`2026-11-29-150000` … `150600`):

| Migration | Effect |
| --- | --- |
| UpgradeAccountsAndEvents | Adds the new event columns. Fills `slug` and any empty `end_date` for existing events. Adds `organizers.deleted_at` if missing and removes the unused `organizers.password_hash` (the hash lives in `password`) |
| CreateParticipantsAndRegistrations | Creates `participants` + `registrations`, **copies every `event_registrations` row** (with new codes and tokens), then drops `event_registrations` |
| CreateEventOperationsTables | `event_sessions`, `payments`, `checkin_windows`, `kiosk_sessions`, `attendance_records`, `attendance_corrections` |
| CreateCommunicationTables | `announcements`, `email_logs` |
| CreateEvaluationTables | `evaluation_forms`, `evaluation_questions`, `evaluation_responses`, `evaluation_answers` |
| CreatePassAndCertificateTables | `pass_templates`, `event_passes`, `certificate_templates`, `certificates` |
| CreateFacebookPostsTable | `facebook_posts` |

Everything can be undone with `php spark migrate:rollback`, which restores `event_registrations` with its data.
Export a backup from phpMyAdmin first anyway.

### Brand-new database

```bash
php spark migrate --all            # App + Shield + Settings tables
php spark db:seed AdminSeeder      # admin from KITAKITS_ADMIN_* in .env
php spark db:seed DemoSeeder       # optional demo events, participants and an active kiosk
```

`--all` matters on a new database because the Shield login pages (`/login`, `/register`) need their tables.
Two of the original migrations used to add a column that already existed, so a fresh `migrate` failed. They now
check first.

## 3. Configuration (`.env`)

The `.env` in this project already has these values. Change the MySQL password if yours is not empty.

```ini
CI_ENVIRONMENT = development
app.baseURL = 'http://localhost:8080/'
app.indexPage = ''
app.appTimezone = 'Asia/Manila'          ; registration deadlines and check-in windows use this clock

database.default.database = kitakit
database.default.numberNative = true     ; ids and counts come back as numbers in JSON

kitakit.frontendUrl = 'http://localhost:5173'
kitakit.corsAllowedOrigins = 'http://localhost:5173,http://127.0.0.1:5173'
kitakit.emailEnabled = false             ; true once SMTP works
```

**Email** (Mailtrap for testing, or a Gmail App Password):

```ini
email.fromEmail = 'your.address@gmail.com'
email.protocol = smtp
email.SMTPHost = smtp.gmail.com
email.SMTPUser = 'your.address@gmail.com'
email.SMTPPass = 'your-16-char-app-password'
email.SMTPPort = 587
email.SMTPCrypto = tls
kitakit.emailEnabled = true
```

While email is disabled, messages are logged as `queued`. Once SMTP works, send them with `php spark emails:retry`.

## 4. Run

```bash
php spark serve
```

Open `http://localhost:8080/api/health`; it reports the database, timezone, GD and fileinfo.

Logins that work on the existing database:

| Account | Login |
| --- | --- |
| Admin | `admin@kitakits.local` (or `systemadmin`) / the `KITAKITS_ADMIN_PASSWORD` in `.env` |
| Organizer | `juan@example.com` / his existing password. An admin can set a new one with `POST /api/admin/organizers/1/reset-password` |

## 5. React frontend

```js
import axios from 'axios';

export const api = axios.create({ baseURL: 'http://localhost:8080/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('kitakit_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const { data } = await api.post('/auth/organizer/login', { email, password });
localStorage.setItem('kitakit_token', data.data.token);   // every response: { status, message, data, meta? }
```

**What changed for existing screens:**
- Responses now always wrap results in `data`. Login returns `data.token` instead of `token`, and lists put pagination
  in `meta` (`page`, `per_page`, `total`, `last_page`).
- Event fields keep their names. New optional fields: `registration_type`, `registration_fee`, `payment_instructions`,
  `registration_opens_at`, `pass_label`, `slug`. Events have `image_url` (a signed link that works directly in `<img src>`).
- Registrations have `first_name`/`last_name` instead of `full_name`. The public form may still send `full_name`.
  Statuses are `pending`, `confirmed` and `cancelled`.

Email links point to these frontend routes; change them in `.env` if yours differ:
`/events/{slug}`, `/registration/{token}` and `/registration/{token}/evaluation`.

**Kiosk page:** the organizer activates a kiosk (`POST /api/organizer/events/{id}/kiosks`) and gets a `device_token`
once. The kiosk sends it as `X-Kiosk-Token` and posts each scanned QR text to `/api/kiosk/check-in` as `{ "code": "…" }`.

## 6. Scheduler

Scheduled announcements, email retries and auto-completing finished events run from one command:

```bash
php spark kitakit:cron
```

On Windows, use Task Scheduler: repeat every 1 minute, program `C:\laragon\bin\php\php-8.x\php.exe`,
arguments `spark kitakit:cron`, start in your project folder.
Other commands: `announcements:dispatch`, `emails:retry`, `events:complete`, `kitakit:create-admin`.

## 7. What changed in this merge

| Area | Change |
| --- | --- |
| Controllers | `Api\AdminController`, `EventController`, `EventImageController` and `EventRegistrationController` were replaced by the `Api\Admin\*`, `Api\Organizer\*`, `Api\PublicEventController` and `Api\ParticipantController` controllers. `Api\AuthController` was rewritten with the same login/register behaviour. `Api\LegacyController` keeps the shared old URLs |
| Filters | `AuthFilter`/`AdminAuthFilter` → `ApiAuthFilter` (`apiauth:admin`, `apiauth:organizer`), plus `KioskAuthFilter`, `CorsFilter`, `ThrottleFilter` |
| Models | `EventRegistrationModel` removed. `AdminModel`, `OrganizerModel`, `EventModel`, `ApiTokenModel` extended. 19 new models |
| Config | `Routes.php` (new API + old URLs + Shield routes kept), `Filters.php` (new aliases), `Kitakit.php` (new settings). `Toolbar.php` no longer loads Shield's debug-toolbar collector, which opened a session and failed without the Shield tables on every API call |
| Bug fixes from the original | The image upload route required an admin token although organizers own events. Organizer sign-up could fail under MySQL strict mode because `password_hash` had no default value |

## 8. Decisions and assumptions

- Admins oversee accounts and events and can cancel any event. Organizers create and run their own events.
  There is no committee table, so committee members can share an organizer login or use kiosks.
- Capacity counts pending + confirmed registrations. Paid events stay `pending` until an organizer verifies a payment,
  and the amount is always the event fee.
- An event without `end_date` runs until the end of its start day. Certificates without a template need **1** check-in.
- Participants are unique by email. A public form never overwrites an existing profile.
- Uploaded files live in `writable/uploads/` (event images stay in `uploads/events` as before) and are served
  through permission-checked endpoints.

## 9. Testing done

Tested on this project (CodeIgniter 4.7.6, PHP 8.3) with SQLite in place of MySQL:

- Your `db/kitakit.sql` data upgraded with `php spark migrate`, rolled back, and migrated again. A brand-new database
  migrated with `migrate --all` and seeded with `AdminSeeder` and `DemoSeeder`.
- A 224-request script covering every endpoint group, including the old URLs, validation errors, ownership checks,
  capacity limits, payments, kiosk and manual check-in, corrections, passes, announcements, evaluations,
  certificates and webhooks. It finished with 0 failures and no PHP errors or warnings in the logs.
- The same script with real SMTP delivery to a local mail server: 28 emails sent, passes and certificates attached.
- QR codes from the built-in encoder were decoded successfully with OpenCV (versions 1–21, all error-correction levels),
  including the codes printed on generated passes.

MySQL-specific parts (`SELECT … FOR UPDATE`, foreign-key names, ENUM columns) follow standard MySQL syntax but were not
run against MySQL here. Run `php spark migrate` on a backup first.

## 10. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Cannot add or update a child row` / unknown column | Run `php spark migrate` |
| Every protected call returns 401 under Apache | Keep `public/.htaccess`; it forwards the `Authorization` header |
| Browser CORS error | Add the frontend origin to `kitakit.corsAllowedOrigins` |
| Pass or certificate endpoints return 500 | Enable the `gd` extension |
| Uploads rejected | Enable the `fileinfo` extension |
| Deadlines or check-ins off by 8 hours | Set `app.appTimezone` |
| Emails stay "queued" | Set `kitakit.emailEnabled = true`, configure SMTP, run `php spark emails:retry` |
