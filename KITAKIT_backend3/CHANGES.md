# Changes in this version (Dec 2, 2026)

Built on the team's latest backend. Run `php spark migrate` once after updating.

## Admin workspace for the React `/admin` pages

| File | Change |
| --- | --- |
| `app/Database/Migrations/2026-12-02-090000_AddAdminWorkspace.php` (new) | Tables `audit_logs`, `reports`, `platform_settings`; columns `admins.name`, `admins.avatar_path`, `organizers.country`, `events.suspended_at`, `events.suspension_reason`; `account_status` e-mail type. Creates the administrator from `KITAKITS_ADMIN_*` when there is none |
| `app/Services/AdminWorkspaceService.php` (new) | Organizers, events, reports, audit logs, settings and account in the shapes the admin pages use; deactivate/reactivate organizers (with reason, sign-out and e-mail notice), suspend/restore events, report review, profile and picture |
| `app/Services/AuditService.php` (new) | Records admin decisions (organizers, events, reports, settings, sign-ups) for Admin → Audit Logs |
| `app/Services/PlatformSettings.php` (new) | Admin → Settings switches, stored in `platform_settings` |
| `app/Controllers/Api/Admin/WorkspaceController.php` (new) | `/api/admin/workspace`, `…/organizers/{id}/status`, `…/events/{id}/status`, `…/reports/{id}/review`, `…/settings`, `…/account`, `…/account/avatar` |
| `app/Views/emails/account_status.php` (new) | Account deactivated / reactivated e-mail |
| `app/Controllers/Api/Frontend/PublicController.php` | `POST /api/app/public/events/{id}/report` (reports for Admin → Moderation) |
| `app/Controllers/Api/Admin/OrganizerController.php`, `EventController.php` | The older activate/deactivate/cancel endpoints are recorded in the audit log too |
| `app/Models/AdminModel.php`, `OrganizerModel.php` | New columns allowed |

## One sign-in page for both roles

| File | Change |
| --- | --- |
| `app/Controllers/Api/AuthController.php` | `POST /api/auth/login`: the administrator (by e-mail or username) or an organizer. On a database without an admin, the first correct sign-in with the `.env` admin values creates it. Sign-up respects Admin → Settings → Organizer registration and stores the organizer's country |

## Settings that take effect

| File | Change |
| --- | --- |
| `app/Services/RegistrationService.php` | Public registration closes when Attendee registration is off or the event is suspended |
| `app/Services/EventService.php` | New publications are refused while Event publication is off (drafts and edits of live events still work) |

## Kept from the previous connected version

| File | Change |
| --- | --- |
| `app/Services/AppEventService.php` | Published events can be edited and stay published |
| `app/Services/FacebookService.php` | Posts straight to the connected Page; your n8n flow is used when its URL **and** secret are set |
| `app/Controllers/Api/Frontend/WorkspaceController.php` | Your replacement-poster upload for Facebook publishing is kept |
| `app/Config/Kitakit.php`, `Facebook.php`, `app/Filters/CorsFilter.php`, `AddOrganizerFacebook` migration | Frontend address `http://localhost:5173`; LAN addresses accepted in development |
| `.env` | `kitakit.evaluationLinkPath = '/evaluate/{token}'`, CORS for port 5173, an `encryption.key`, comments on n8n and the admin account |

`README.md` and `docs/API.md` describe the new endpoints.

## Not done

- No "Report this event" button exists in the React app yet, so Admin → Moderation stays empty until reports arrive
  through the endpoint above.
- A suspended event still shows as Published in the organizer's own pages (its registration is closed).
- `.env` has `kitakit.emailEnabled = true` with empty Mailtrap credentials: e-mails are logged as failed until SMTP
  details are filled in (or set it to `false`).
