# KITAKIT Backend: Event Management System (CodeIgniter 4.7)

JSON REST API for the KITAKIT React + Vite frontend. This is the original `KITAKIT_backend` project with the full
event-management backend merged in. Your existing admins, organizers, events, API tokens and registrations
are kept. Your old URLs (`/api/organizer/login`, `/api/events`, …) keep working.

| Module | What it does |
| --- | --- |
| Authentication | One sign-in for both roles (`POST /api/auth/login`), hashed bearer tokens (`api_tokens`), organizer sign-up, profile, password change, logout, rate limiting |
| Administration | The React admin workspace (`/admin`): organizers with deactivate/reactivate decisions and e-mail notices, events with suspend/restore, moderation reports, audit log, platform settings, admin profile. Also admin accounts, password resets and participants |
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
| Facebook | Caption generation (template or OpenAI-compatible API); publishing to the organizer's connected Facebook Page (or through an n8n webhook) |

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

This brings any of your earlier database states up to date: your original project tables, or the stand-alone
KITAKIT schema (events with `venue`, `starts_at`, `ends_at`, `poster_path`) that your current `kitakit` database and
`db/kitakit.sql` use. Before this release, `php spark migrate` stopped on that database with
*"table `events` already exists"*; it now converts the table instead.

| Migration | Effect |
| --- | --- |
| ReconcileEventsTable (`2026-11-29-080000`) | Only when `events` uses `starts_at`: copies `starts_at → event_date`, `ends_at → end_date`, `venue → location`, `poster_path → image`, adds `venue_name`, `address`, `category`, then drops the old columns. Rows are kept |
| CreateEventsTable / AddEventDetailsToEvents | Skip the table or columns that already exist |
| UpgradeAccountsAndEvents | Adds the new event columns. Fills `slug` and any empty `end_date` for existing events. Adds `organizers.deleted_at` if missing and removes the unused `organizers.password_hash` (the hash lives in `password`) |
| CreateParticipantsAndRegistrations | Creates `participants` + `registrations`, **copies every `event_registrations` row** (with new codes and tokens), then drops `event_registrations` |
| CreateEventOperationsTables | `event_sessions`, `payments`, `checkin_windows`, `kiosk_sessions`, `attendance_records`, `attendance_corrections` |
| CreateCommunicationTables | `announcements`, `email_logs` |
| CreateEvaluationTables | `evaluation_forms`, `evaluation_questions`, `evaluation_responses`, `evaluation_answers` |
| CreatePassAndCertificateTables | `pass_templates`, `event_passes`, `certificate_templates`, `certificates` |
| CreateFacebookPostsTable | `facebook_posts` |
| AddFrontendIntegrationFields (`2026-11-30-090000`) | `events.app_settings` (the Create Event wizard's extra settings as JSON), `registrations.answers`, `attendance_records.checked_out_at` (kiosk check-out) |
| AddOrganizerGmail / AddOrganizerFacebook | The organizer's connected Gmail and Facebook Page (tokens stored encrypted) |
| AddAdminWorkspace (`2026-12-02-090000`) | `audit_logs`, `reports`, `platform_settings`; `admins.name`, `admins.avatar_path`, `organizers.country`, `events.suspended_at`, `events.suspension_reason`; allows the `account_status` e-mail type. **Creates the administrator from `KITAKITS_ADMIN_*` in `.env` when the `admins` table is empty** |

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

encryption.key = hex2bin:...             ; protects stored Gmail / Facebook tokens (php spark key:generate --show)

KITAKITS_ADMIN_USERNAME = 'systemadmin'          ; the administrator account (see section 4)
KITAKITS_ADMIN_EMAIL = 'admin@kitakits.local'
KITAKITS_ADMIN_PASSWORD = 'MySecretPassword123!'

kitakit.frontendUrl = 'http://localhost:5173'
kitakit.corsAllowedOrigins = 'http://localhost:5173,http://127.0.0.1:5173'
kitakit.corsAllowPrivateNetwork = true   ; also accept http://192.168.x.x:<port> etc. (turn off in production)
kitakit.evaluationLinkPath = '/evaluate/{token}'
kitakit.emailEnabled = false             ; true once SMTP works (see Email below)
```

Your `.env` currently has `kitakit.emailEnabled = true` with empty Mailtrap credentials, so every e-mail is logged as
`failed`. Fill in the SMTP settings below, or set it to `false` until you do (messages are then kept as `queued`).

**Gmail and Facebook (optional)** — organizers connect their own Gmail (sends evaluation invitations and certificates)
and their Facebook Page (Event Promotion posts to it). Fill `gmail.clientId/clientSecret` and
`facebook.appId/appSecret/configId` in `.env`; the redirect URIs to register with Google and Meta are
`http://localhost:5173/organizer/gmail/callback` and `http://localhost:5173/organizer/facebook/callback`.
Event Promotion posts straight to the connected Page. If `kitakit.n8nFacebookWebhookUrl` **and**
`kitakit.n8nWebhookSecret` are both set, the post goes through your n8n workflow instead (it receives the Page token
and the poster as base64).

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

Both roles use the **same sign-in page** of the React app (`/login`); the administrator is taken to `/admin`,
organizers to `/organizer`.

| Account | Login |
| --- | --- |
| Admin | `admin@kitakits.local` (or `systemadmin`) / `MySecretPassword123!` (the `KITAKITS_ADMIN_*` values in `.env`). `php spark migrate` creates this account when there is no admin yet; change the password after the first sign-in |
| Organizer | `juan@example.com` / his existing password. An admin can set a new one with `POST /api/admin/organizers/1/reset-password` |

## 5. React frontend (`kitakit`)

The React app talks to the endpoints under **`/api/app`**. They take and return the field names the pages already use
(`name`, `startDate`, `venue`, `registrationFields`, `digitalPass`, `fullName`, `attendanceToken`, `checkedInAt`, …),
so no page had to change shape. Full list: [`docs/API.md`](docs/API.md#react-frontend-apiapp).

| Screen | Endpoint |
| --- | --- |
| Sign in (organizer **and** administrator) | `POST /api/auth/login` `{email, password}`. The administrator is recognised by e-mail or username; the response says where to go (`/admin` or `/organizer`) |
| Sign up | `POST /api/auth/organizer/register` (accepts `fullName`, `organization`, `timeZone`; the country shown in Admin → Organizers comes from the browser's time zone) |
| Dashboard, Events, Attendance, Kiosk (data) | `GET /api/app/workspace` (account, events with counts and chart data, participants with check-in status) |
| Create Event wizard: Save draft / Publish / Save changes | `POST /api/app/events`, `PUT /api/app/events/{id}` with `{event: <wizard payload>, status: "Draft"\|"Published"}`. Published events can be edited too and stay published |
| Events: Cancel event | `POST /api/organizer/events/{id}/cancel` |
| Public page `/events/:eventId/register` | `GET /api/app/public/events/{id}`, `POST /api/app/public/events/{id}/register` |
| Kiosk: check in / check out | `POST /api/app/events/{id}/scan` `{code, action: "in"\|"out"}` |
| Event Promotion (AI caption, Facebook) | `POST /api/app/events/{id}/promotion/generate`, `…/promotion/publish` |
| Connect Facebook Page / Gmail | `GET/POST/DELETE /api/organizer/facebook…`, `/api/organizer/gmail…` |
| Evaluations, Certificates | `/api/organizer/events/{id}/evaluation…`, `…/certificate-template`, `…/certificates…`, `…/email-logs` |
| Public evaluation `/evaluate/:token` | `GET/POST /api/participant/{token}/evaluation` |
| Admin workspace `/admin` (Dashboard, Organizers, Events, Moderation, Audit Logs, Settings, My profile) | `GET /api/admin/workspace`, plus the actions listed below |

How the wizard's data is stored:

- Event name, description, category, venue, dates, capacity, deadline, type and fee go to the `events` columns
  (`venue` → `location`). Everything else the wizard edits (registration fields, payment details, pass layout) is kept in
  `events.app_settings`, so a draft reopens exactly as it was saved.
- The poster and pass template arrive as images inside the request and are saved under `writable/uploads/`.
  The pass layout (percent positions from the editor) is converted to pixels, so the PNG pass attached to confirmation
  e-mails matches the pass the participant downloads.
- Sessions become `event_sessions`; "Check-in opens/closes" becomes the event's check-in window.
- Pass QR codes contain `KITAKIT:PASS:<token>`; both the React kiosk and `/api/kiosk/check-in` accept that format or
  the registration code.

Editing a published event (`PUT /api/app/events/{id}` on an upcoming or ongoing event) keeps it published, its link
(slug), `published_at` and its registrations; sessions are updated in place. The usual checks still apply: capacity
cannot drop below the active registrations, the registration type and fee cannot change once people registered, and a
moved start must lie in the future. Cancelled and completed events are read-only.

### Admin workspace

| Admin page action | Endpoint | Effect |
| --- | --- | --- |
| Organizers → Deactivate / Reactivate | `POST /api/admin/organizers/{id}/status` `{status: "Deactivated"\|"Active", reason, notes?, reportId?}` | Reason required. Deactivation signs the organizer out and blocks sign-in; the decision goes to the audit log and an account notice is e-mailed to the organizer |
| Events → Suspend / Restore | `POST /api/admin/events/{id}/status` `{status: "Suspended"\|"Published", reason?}` | A suspended event stays visible but public registration closes ("This event has been suspended by the KITAKIT administrator.") |
| Moderation → Start review / Resolve / Dismiss | `POST /api/admin/reports/{id}/review` `{status, notes?, resolution?}` | Pending → Under review → Resolved or Dismissed; notes are required to close a report |
| Settings | `GET/PUT /api/admin/settings` | Organizer registration (sign-up), Attendee registration (all public sign-ups), Event publication (new publications; drafts and edits of live events still work), Account notifications (the notices in the admin top bar), time zone |
| My profile | `PUT /api/admin/account` `{name, email, avatar}` | Picture: data URL up to 2 MB, `null` removes it |

Reports come from `POST /api/app/public/events/{id}/report` `{name, email, subject?, reason}` (reason 10–2000 characters). The React app has no
"Report this event" button yet, so the Moderation page stays empty until something calls that endpoint (Postman folder 18 does).

### Frontend setup

The React app calls `/api` on its own address and Vite forwards it to the backend (`VITE_BACKEND_URL` in the React
`.env`, default `http://localhost:8080`). Run `npm install`, then `npm run dev`, and open **http://localhost:5173**.
Other devices on the same Wi-Fi can open `http://<your-LAN-IP>:5173`; their API calls go through the same proxy, so no
CORS or LAN-IP setting is needed.

Not in the React app yet (the API exists, the screens do not): paid-event payment proof and verification, the
participant portal page, announcements, and a "Report this event" button. Paid events can be saved as drafts but not
published from the React app. A suspended event still shows as Published in the organizer's own pages (its
registration is closed). The participant-portal e-mail link is switched
off in `.env` (`kitakit.participantLinkPath = ''`), and the event pass is attached to the confirmation e-mail instead.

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
| Admin workspace (Dec 2) | `POST /api/auth/login` for both roles, `Api\Admin\WorkspaceController` + `AdminWorkspaceService`, `AuditService` (organizer, event, report and settings decisions), `PlatformSettings` (switches enforced in sign-up, registration and publishing), public event reports, `account_status` e-mail. See `CHANGES.md` |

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

Admin workspace and shared sign-in (Dec 2 release):

- 54-request admin API script: shared sign-in for both roles, first-sign-in admin creation, workspace shapes, organizer
  deactivate/reactivate with sign-in block and e-mail notice, event suspend/restore with registration closing, report
  workflow, every settings switch and its effect, profile and picture, permission checks.
- Admin pages driven in Chromium: sign in on `/login` as the administrator, every admin page, deactivate and reactivate
  an organizer, suspend and restore an event, change settings, edit the profile, sign out; an organizer is sent away from
  `/admin`. No console errors.
- The organizer browser test, the 225-request backend script (on your `db/kitakit.sql` upgraded with `php spark migrate`)
  and the Postman collection (270 requests, 621 tests) all pass with 0 failures.

React connection (earlier release), with the React app built and opened in Chromium against this backend:

- 29 browser checks: sign-up and sign-in, sign-in required for organizer pages, draft save and reopen, the full Create Event
  wizard with poster and pass template, publishing, public registration (duplicate, required organization, full event,
  unknown link), downloading the pass, kiosk check-in, repeat scan, check-out, unknown pass, attendance counts, dashboard,
  cancelling an event, and an expired token. No browser console errors.
- With a mock AI service and a mock n8n webhook: AI caption generation and Facebook publishing from the Event Promotion page.
- Your current `db/kitakit.sql` (the database that made `php spark migrate` stop) migrates cleanly, and the 245-request
  Postman collection passes on it.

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
| `table events already exists` during `php spark migrate` | Use this release; `ReconcileEventsTable` converts that table instead of creating it |
| React: "Could not reach the KITAKIT server" | Start `php spark serve`. If the backend runs elsewhere (Laragon Apache), set `VITE_BACKEND_URL` in the React `.env` and restart `npm run dev`. Keep `VITE_API_URL=/api` |
| Admin sign-in says the e-mail or password is wrong | Run `php spark migrate` (it creates the admin from `KITAKITS_ADMIN_*`), or `php spark kitakit:create-admin`. An existing admin keeps its own password |
| Publishing says "Publishing new events is turned off" | Admin → Settings → Event publication |
| React: saving an event with a poster fails | Images travel inside the request: set `post_max_size = 32M` in `php.ini` (Laragon: Menu → PHP → php.ini) |
| Kiosk: "Check-in is not open yet" | Check-in follows the event's "Check-in opens / closes" times from the wizard |
| Every protected call returns 401 under Apache | Keep `public/.htaccess`; it forwards the `Authorization` header |
| Browser CORS error | Add the frontend origin to `kitakit.corsAllowedOrigins` (LAN addresses are accepted while `kitakit.corsAllowPrivateNetwork = true`) |
| Pass or certificate endpoints return 500 | Enable the `gd` extension |
| Uploads rejected | Enable the `fileinfo` extension |
| Deadlines or check-ins off by 8 hours | Set `app.appTimezone` |
| Emails stay "queued" | Set `kitakit.emailEnabled = true`, configure SMTP, run `php spark emails:retry` |
