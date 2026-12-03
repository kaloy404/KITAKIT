# KITAKIT REST API Reference

Base URL (development): `http://localhost:8080/api`

## Conventions

**Response envelope**

```json
{ "status": "success", "message": "OK", "data": { }, "meta": { "page": 1, "per_page": 20, "total": 57, "last_page": 3 } }
{ "status": "error", "message": "Please correct the highlighted fields.", "errors": { "email": "The email field is required." } }
```

`meta` appears only on paginated lists (`?page=` and `?per_page=`, max 100).

**Status codes:** `200` OK, `201` created, `401` not logged in / token expired, `403` wrong account type or inactive,
`404` not found (also returned for other organizers' records), `409` conflict (duplicate, already done),
`422` validation or business rule, `429` too many attempts, `500` server error.

**Request bodies:** JSON (`Content-Type: application/json`) everywhere, except file uploads, which use
`multipart/form-data` and always use `POST`.

**Dates:** send `YYYY-MM-DD HH:mm`, `YYYY-MM-DDTHH:mm` (what `<input type="datetime-local">` gives you) or ISO-8601 with an offset.
All dates are returned as `YYYY-MM-DD HH:mm:ss` in the server timezone (`app.appTimezone`).

**Authentication**

| Who | How |
| --- | --- |
| Admin / organizer | `Authorization: Bearer <token>` from the login response (valid 7 days by default) |
| Participant | 64-character `access_token` in the URL: `/api/participant/{token}/...` (sent in every email) |
| Kiosk | `X-Kiosk-Token: <device_token>` from kiosk activation |
| n8n | `X-Webhook-Secret: <kitakit.n8nWebhookSecret>` |

**File URLs:** organizer responses include signed URLs (`image_url`, `payment_qr_url`, `proof_url`, `download_url`, `preview_url`)
valid for 1 hour, so you can use them directly in `<img src>` or `<a href>` without the Authorization header.
Refetch the record to get a fresh link.

---

## Health

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | API, database, timezone, GD and fileinfo status |

## Authentication

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/auth/login` | `email` (or `login` / `username`), `password` | **One sign-in for both roles** (the React login page). The administrator is matched first by e-mail or username, otherwise the organizer. `user_type` is `admin` or `organizer`. On a database without any admin, the first correct sign-in with the `KITAKITS_ADMIN_*` values from `.env` creates the administrator. 401 wrong credentials, 403 deactivated account |
| POST | `/auth/admin/login` | `login` (username or email), `password` | Returns `token`, `expires_at`, `user_type`, `user` |
| POST | `/auth/organizer/login` | `email`, `password` | Same response shape |
| POST | `/auth/organizer/register` | `name`, `email`, `password`, `password_confirmation?`, `organization_name?`, `contact_number?`, `timeZone?` | 403 when `kitakit.allowOrganizerSignup = false` or Admin → Settings → Organizer registration is off. `timeZone` (browser IANA zone) sets the organizer's country |
| GET | `/auth/me` | | Current account |
| PUT | `/auth/me` | admin: `username?`, `email?` · organizer: `name?`, `email?`, `organization_name?`, `contact_number?` | |
| PUT | `/auth/password` | `current_password`, `new_password`, `new_password_confirmation?` | Signs out other sessions |
| POST | `/auth/logout` | | Revokes the current token |

Login example:

```json
POST /api/auth/organizer/login
{ "email": "juan@example.com", "password": "secret123" }

200 { "status": "success", "message": "Logged in.", "data": {
  "token": "3f9c…64 hex chars", "token_type": "Bearer", "expires_at": "2026-12-06 21:40:11",
  "user_type": "organizer", "user": { "id": 1, "name": "Juan Dela Cruz", "email": "juan@example.com", … } } }
```

## Public (no authentication)

| Method | Path | Body / query | Notes |
| --- | --- | --- | --- |
| GET | `/public/events` | `q?`, `category?`, `include_past?`, `page?`, `per_page?` (12) | Published upcoming events with `registration.open`, `closed_reason`, `remaining_slots` |
| GET | `/public/events/{slug}` | | Event details + `sessions` |
| GET | `/public/events/{slug}/image` | | Event image |
| GET | `/public/events/{slug}/payment-qr` | | Image (paid events) |
| POST | `/public/events/{slug}/register` | `first_name`, `middle_name?`, `last_name` (or one `full_name`), `email`, `contact_number?`, `organization?`, `position?`, `source?` (`link`\|`qr`) | `201` with `registration_code`, `status`, `access_token`, `portal_url`, `payment_required`. `409` if the email is already registered (the link is re-sent) or the event is full |

Free events confirm immediately (pass generated and emailed). Paid events stay `pending` until the organizer verifies a payment.

## Participant portal (`/participant/{token}`)

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/participant/{token}` | | Registration, participant, event, payments, pass, attendance, evaluation and certificate status, `can_cancel` |
| PUT | `/participant/{token}/profile` | `first_name?`, `middle_name?`, `last_name?`, `contact_number?`, `organization?`, `position?` | Email cannot change |
| POST | `/participant/{token}/cancel` | `reason?` | Before the event starts; not after a verified payment |
| POST | `/participant/{token}/payments` | multipart: `method`, `reference_number?`, `proof` (JPG/PNG/WEBP/PDF ≤ 5 MB) | Amount = event fee. One submission awaiting review at a time |
| GET | `/participant/{token}/qr` | | QR PNG for the kiosk (confirmed only) |
| GET | `/participant/{token}/pass` | `?download=1` | Event pass PNG (confirmed only) |
| GET | `/participant/{token}/evaluation` | | Form, questions, `open`, `submitted`, `closed_reason` |
| POST | `/participant/{token}/evaluation` | `{"answers": [{"question_id": 1, "value": 5}, {"question_id": 3, "value": "Great!"}]}` | `422` lists missing/invalid answers as `answers.{id}` |
| GET | `/participant/{token}/certificate` | `?download=1` | Issued on first request if eligible and the event has ended |

## Kiosk (`X-Kiosk-Token`)

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/kiosk/session` | | Kiosk, event, windows with `is_open` and counts, `server_time` |
| POST | `/kiosk/heartbeat` | | Keeps the kiosk "online" in the organizer view |
| POST | `/kiosk/check-in` | `code` (scanned QR text or registration code) **or** `qr_token` / `registration_code`, `checkin_window_id?` | Records every open window. `200` with participant name; `409` already checked in; `422` pending/cancelled/no open window; `404` not registered for this event |

## Administrator (`Bearer`, admin)

| Method | Path | Body / query |
| --- | --- | --- |
| GET | `/admin/dashboard` | |
| GET / POST | `/admin/admins` | POST: `username`, `email`, `password` |
| PUT | `/admin/admins/{id}` | `username?`, `email?`, `password?` |
| POST | `/admin/admins/{id}/activate` · `/deactivate` | Cannot deactivate yourself or the last active admin |
| GET | `/admin/organizers` | `q?`, `status?` (`active`\|`inactive`) |
| POST | `/admin/organizers` | `name`, `email`, `password`, `organization_name?`, `contact_number?`, `is_active?` |
| GET / PUT / DELETE | `/admin/organizers/{id}` | PUT: `name?`, `email?`, `organization_name?`, `contact_number?`, `password?` · DELETE is a soft delete |
| POST | `/admin/organizers/{id}/activate` · `/deactivate` | Deactivation signs the organizer out |
| POST | `/admin/organizers/{id}/reset-password` | `password?` (random temporary password returned when omitted) |
| GET | `/admin/events` | `status?`, `organizer_id?`, `q?` |
| GET | `/admin/events/{id}` | Event, organizer, stats |
| POST | `/admin/events/{id}/cancel` | `reason` |
| GET | `/admin/participants` · `/admin/participants/{id}` | `q?` |

### Admin workspace (React `/admin`)

| Method | Path | Body → `data` |
| --- | --- | --- |
| GET | `/admin/workspace` | → `{account, organizers, events, reports, auditLogs, settings}` |
| POST | `/admin/organizers/{id}/status` | `{status: "Deactivated"\|"Active", reason, notes?, reportId?}` → Organizer. `reason` required (422). Deactivation revokes the organizer's tokens and e-mails an `account_status` notice; both directions are audited |
| POST | `/admin/events/{id}/status` | `{status: "Suspended"\|"Published", reason?}` → Event. Suspended events close public registration. Only published events can be suspended (409 otherwise) |
| POST | `/admin/reports/{id}/review` | `{status: "Under review"\|"Resolved"\|"Dismissed", notes?, resolution?}` → Report. `{id}` may be `12` or `RPT-012`. Start the review before closing (409); closing needs `notes` (422) |
| GET / PUT | `/admin/settings` | `{organizerRegistration, attendeeRegistration, eventPublication, accountNotifications, timezone}` (PUT accepts any subset; `timezone` ∈ Asia/Manila, Asia/Singapore, Asia/Tokyo, UTC) |
| GET / PUT | `/admin/account` | `{name?, email?, avatar?}` → Account. `avatar`: `data:` URL (PNG/JPG/WEBP ≤ 2 MB) replaces, `null` removes. The e-mail must not be used by another admin or organizer |
| GET | `/admin/account/avatar` | image (signed URL in `account.avatar`) |

Shapes:

- **Organizer**: `id`, `name`, `email`, `organization`, `contactNumber`, `country`, `events`, `status` (`Active`\|`Deactivated`),
  `joined` (Y-m-d), `joinedAt`, `lastDecision {reason, notes, actor, date, reportId}`, `statusNotice {recipient, subject, message, createdAt, delivery}`.
- **Event**: `id`, `name`, `slug`, `organizer`, `organizerName`, `organizerId`, `category`, `venue`, `date`, `startsAt`, `registered`, `capacity`,
  `status` (`Draft`\|`Published`\|`Completed`\|`Cancelled`\|`Suspended`), `suspensionReason`.
- **Report**: `id` (`RPT-001`), `recordId`, `subject`, `eventId`, `organizerId`, `target`, `reportedBy`, `reporterEmail`, `reason`, `priority`,
  `date`, `status` (`Pending`\|`Under review`\|`Resolved`\|`Dismissed`), `notes`, `resolution`, `reviewedBy`, `reviewedAt`.
- **Audit log**: `id` (`LOG-00001`), `actor`, `action`, `target`, `category`, `date`, `status`, `reason`, `decisionReason`, `notes`, `reportId`,
  `organizerId`, `type` (`deactivated`\|`reactivated`\|`registration`\|`null`).
- **Account**: `id`, `name`, `email`, `username`, `role: "admin"`, `avatar`.

Settings take effect immediately: Organizer registration off → sign-up 403; Attendee registration off → public registration
closed ("Registration is temporarily closed on KITAKIT."); Event publication off → publishing a draft or a new event 403
(saving drafts and editing events that are already published still work).

## Organizer (`Bearer`, organizer) — all paths start with `/organizer`

Every `{eventId}` must belong to the logged-in organizer, otherwise `404`.

### Dashboard and events

| Method | Path | Body / query |
| --- | --- | --- |
| GET | `/dashboard` | |
| GET | `/events` | `status?`, `category?`, `q?`, `sort?` (`oldest`) |
| POST | `/events` | `title`, `location`, `event_date`, `end_date?` (default: end of that day), `category?`, `venue_name?`, `address?`, `description?`, `registration_type?` (`free` default \| `paid`), `registration_fee` (paid), `registration_opens_at?`, `registration_deadline?`, `capacity?`, `payment_instructions?`, `pass_label?`, `slug?`, `status?` (`draft` default \| `published`) |
| GET | `/events/{id}` | Includes `sessions` |
| PUT / PATCH | `/events/{id}` | Any subset of the create fields; `status` may be `published`, `draft`, `completed` or `cancelled` (+ `cancellation_reason`). Moving `event_date` without `end_date` keeps the duration |
| DELETE | `/events/{id}` | Only without active registrations (cancel instead) |
| POST | `/events/{id}/publish` · `/unpublish` · `/complete` | |
| POST | `/events/{id}/cancel` | `reason`, `notify?` (default `true`: emails every pending/confirmed registrant) |
| GET | `/events/{id}/stats` | Registrations, payments, attendance per window, evaluations, certificates, emails |
| GET / POST / DELETE | `/events/{id}/image` | POST multipart field `image` (JPG/PNG/WEBP ≤ 5 MB), stored in `writable/uploads/events` |
| GET / POST / DELETE | `/events/{id}/payment-qr` | POST multipart field `payment_qr` |

### Sessions

| Method | Path | Body |
| --- | --- | --- |
| GET / POST | `/events/{id}/sessions` | `title`, `starts_at`, `ends_at`, `description?`, `speaker?`, `location?`, `sort_order?`, `create_checkin_window?` |
| PUT / DELETE | `/events/{id}/sessions/{sessionId}` | |

### Registrations and payments

| Method | Path | Body / query |
| --- | --- | --- |
| GET | `/events/{id}/registrations` | `status?`, `source?`, `q?` |
| GET | `/events/{id}/registrations/export` | CSV with the same filters |
| POST | `/events/{id}/registrations` | Participant fields (or `full_name`) + `confirm?`, `notify?` |
| GET | `/events/{id}/registrations/{rid}` | Payments, attendance, pass, certificate, emails, `portal_url` |
| POST | `/events/{id}/registrations/{rid}/confirm` | `notify?` |
| POST | `/events/{id}/registrations/{rid}/cancel` | `reason?` |
| POST | `/events/{id}/registrations/{rid}/resend` | Re-sends the pass or the payment instructions |
| GET | `/events/{id}/registrations/{rid}/pass` | `?regenerate=1` |
| POST | `/events/{id}/registrations/{rid}/payments` | On-site payment: `method?` (cash), `reference_number?`, `amount?`, `remarks?` |
| GET | `/events/{id}/payments` | `status?` (`submitted`\|`verified`\|`rejected`), `q?` |
| GET | `/events/{id}/payments/{pid}` · `/proof` | |
| POST | `/events/{id}/payments/{pid}/verify` | `remarks?` → registration confirmed, pass emailed |
| POST | `/events/{id}/payments/{pid}/reject` | `remarks` (required, shown to the participant) |

### Check-in windows, attendance and kiosks

| Method | Path | Body |
| --- | --- | --- |
| GET / POST | `/events/{id}/checkin-windows` | `label`, `opens_at`, `closes_at`, `event_session_id?`, `counts_for_certificate?` |
| PUT / DELETE | `/events/{id}/checkin-windows/{wid}` | Delete only without check-ins |
| GET | `/events/{id}/attendance` | `window_id?`, `method?`, `q?` |
| GET | `/events/{id}/attendance/summary` | Per-registrant matrix |
| POST | `/events/{id}/attendance/check-in` | `registration_id` \| `registration_code` \| `qr_token` \| `code`, `checkin_window_id`, `checked_in_at?` (must be inside the window) |
| GET / POST | `/events/{id}/attendance/corrections` | `action`: `add` (`registration_id`, `checkin_window_id`, `checked_in_at`), `remove` (`attendance_record_id`), `change_time` (`attendance_record_id`, `checked_in_at`); `reason` always required |
| GET / POST | `/events/{id}/kiosks` | POST `kiosk_name` → returns `device_token` **once** |
| POST | `/events/{id}/kiosks/{kid}/end` | |

### Passes

| Method | Path | Body |
| --- | --- | --- |
| GET / POST / DELETE | `/events/{id}/pass-template` | POST multipart: `image` (JPG/PNG, first time), `name_x`, `name_y`, `qr_x`, `qr_y`, `qr_size`, `name_max_width?`, `name_font_size?` (px, default 48), `name_font_color?` (`#RRGGBB`), `name_align?` |
| GET | `/events/{id}/pass-template/image` · `/preview` | Preview = sample pass PNG |
| POST | `/events/{id}/passes/generate` | `email?` — regenerates every confirmed pass |

Template coordinates are pixels of the uploaded image: `name_x` is the left edge / centre / right edge depending on
`name_align`, `name_y` is the vertical centre of the name, `qr_x`/`qr_y` is the QR code's top-left corner.
Without a template a built-in portrait pass is used.

### Announcements and email logs

| Method | Path | Body / query |
| --- | --- | --- |
| GET | `/events/{id}/announcements` | `status?` |
| POST | `/events/{id}/announcements` | `type` (`reminder`\|`schedule_change`\|`venue_change`\|`general`), `subject`, `message`, `audience?` (`confirmed`\|`all_active`), `scheduled_at?`, `send_now?` |
| GET / PUT / DELETE | `/events/{id}/announcements/{aid}` | Only draft/scheduled/failed can change |
| POST | `/events/{id}/announcements/{aid}/send` | Sends now |
| GET | `/events/{id}/email-logs` | `status?`, `type?`, `q?` |
| POST | `/events/{id}/email-logs/{lid}/retry` | Rebuilds and re-sends a failed/queued email |

### Evaluation

| Method | Path | Body |
| --- | --- | --- |
| GET | `/events/{id}/evaluation` | Form + questions + response count (or `null`) |
| PUT | `/events/{id}/evaluation` | `title`, `instructions?`, `opens_at?`, `closes_at?`, `is_active?`, `questions?` (full list `[{id?, question_text, type, rating_scale?, is_required?, sort_order?}]`, only before responses) |
| POST | `/events/{id}/evaluation/questions` | `question_text`, `type` (`rating`\|`text`), `rating_scale?` (2-10, default 5), `is_required?`, `sort_order?` |
| PUT / DELETE | `/events/{id}/evaluation/questions/{qid}` | After responses: rewording/reordering only |
| GET | `/events/{id}/evaluation/responses` | With answers |
| GET | `/events/{id}/evaluation/summary` | Averages, distributions, text answers, response rate |
| POST | `/events/{id}/evaluation/invite` | `only_attended?` (default `true`) |

### Certificates

| Method | Path | Body |
| --- | --- | --- |
| GET / POST / DELETE | `/events/{id}/certificate-template` | POST (multipart or JSON): `image?`, `name_x`, `name_y` (required with an image), `name_*`, `number_x?`, `number_y?`, `number_font_size?`, `min_checkins?` (default 1), `requires_evaluation?`. Without an image only the rules are saved and the built-in design is used |
| GET | `/events/{id}/certificate-template/image` · `/preview` | |
| GET | `/events/{id}/certificates` | Issued certificates |
| GET | `/events/{id}/certificates/eligibility` | Every confirmed registrant with check-ins, evaluation, `eligible`, `reasons` |
| POST | `/events/{id}/certificates/issue` | `registration_ids?` (default: all eligible), `email?` (default `true`), `rerender?` |
| GET | `/events/{id}/certificates/{cid}/download` | |
| POST | `/events/{id}/certificates/{cid}/email` | |
| DELETE | `/events/{id}/certificates/{cid}` | Revoke |

Eligibility: confirmed registration, at least `min_checkins` check-ins in windows with `counts_for_certificate = 1`,
and an evaluation response when `requires_evaluation = 1`.

### Facebook posts

| Method | Path | Body |
| --- | --- | --- |
| GET / POST | `/events/{id}/facebook-posts` | POST: `caption?`, `generate?`, `tone?` (copies the event image) |
| PUT / DELETE | `/events/{id}/facebook-posts/{fid}` | PUT: `caption` |
| POST | `/events/{id}/facebook-posts/{fid}/generate` | `tone?`, `apply?` |
| GET / POST | `/events/{id}/facebook-posts/{fid}/poster` | POST multipart `poster` |
| POST | `/events/{id}/facebook-posts/{fid}/publish` | Posts to the organizer's connected Facebook Page; without one, requires `kitakit.n8nFacebookWebhookUrl` |

### Gmail and Facebook Page connections

The organizer's own Gmail sends evaluation invitations and certificates; the connected Facebook Page receives
Event Promotion posts. Tokens are stored encrypted (`encryption.key`). Settings: `gmail.*` and `facebook.*` in `.env`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/gmail` | `{connected, email}` |
| POST | `/gmail/connect` | → `{url}` Google consent page (422 when `gmail.*` is not configured) |
| POST | `/gmail/exchange` | `{code, state}` from the redirect to `/organizer/gmail/callback` |
| DELETE | `/gmail` | Disconnect |
| GET | `/facebook` | `{connected, page, pages}` |
| POST | `/facebook/connect` | → `{url}` Facebook login (422 when `facebook.*` is not configured) |
| POST | `/facebook/exchange` | `{code, state}` from the redirect to `/organizer/facebook` → Pages to choose from |
| POST | `/facebook/page` | `{pageId}` select the Page to publish to |
| DELETE | `/facebook` | Disconnect |

## React frontend (`/api/app`)

Endpoints used by the React app (`kitakit`). Requests and responses use the pages' own field names.
Organizer routes need the organizer `Bearer` token; `/app/public/*` needs none.

| Method | Path | Body → `data` |
| --- | --- | --- |
| GET | `/app/workspace` | → `{organizer: {id, name, email, organization}, events: [Event], participants: [Participant], features: {ai, facebook, email}, serverTime}` |
| POST | `/app/events` | `{event: <CreateEvent buildPayload()>, status: "Draft"\|"Published"}` → `Event` (201). Drafts may be incomplete; publishing runs the same checks as the wizard plus the server's (future start, deadline before start, capacity, check-in times) |
| PUT | `/app/events/{id}` | same body → `Event`. Drafts and published events can be edited; a published event stays published (keeps its slug, `publishedAt` and registrations; sessions are updated in place; a moved start must be in the future). Cancelled/completed events → 422. Image fields: a `data:` URL replaces the image, `""` removes it, the URL sent back keeps it |
| POST | `/app/events/{id}/scan` | `{code, action: "in"\|"out"}` → `{message, participant}`. `code` = pass QR (`KITAKIT:PASS:<token>`), raw token or registration code. 404 unknown pass, 422 draft/cancelled event, window closed, check-out before check-in, re-entry after check-out |
| GET | `/app/events/{id}/poster`, `/app/events/{id}/pass-template` | image (also via the signed URLs in `Event`) |
| POST | `/app/events/{id}/promotion/generate` | `{purpose, instructions, currentCaption}` → `{caption, model}` (template caption when `kitakit.llmApiUrl` is empty) |
| POST | `/app/events/{id}/promotion/publish` | `{caption, approved: true}` → `{status: "published"\|"publishing", postId, postUrl}`; posts to the connected Facebook Page, else via n8n; 422 when neither is set up |
| GET | `/app/public/events/{id or slug}` | → public `Event` plus `registrationOpen`, `registrationIssue`, `spotsLeft`. Drafts → 404 |
| POST | `/app/public/events/{id or slug}/register` | `{fullName, email, organization?, answers?}` → `Participant` (201). 409 duplicate or full, 422 closed or missing required organization |
| POST | `/app/public/events/{id or slug}/report` | `{name, email, subject?, reason (10–2000 chars), priority?}` → Report (201), shown in Admin → Moderation. Max 10 per minute per address |
| GET | `/app/public/events/{id or slug}/poster`, `…/pass-template` | image |

**Event** (as the pages read it): `id` (string), `name`, `title`, `slug`, `category`, `description`, `venue`, `date`,
`startDate`, `startTime`, `endDate`, `endTime`, `startsAt`, `endsAt` (ISO with offset), `timeZone`, `registrationDeadline`,
`registrationClosesAt`, `registrationOpen`, `capacity`, `type` (`Free`/`Paid`), `status` (`Draft`, `Published`, `Ongoing`,
`Completed`, `Cancelled`), `posterUrl`, `registrationFields`, `payment`, `sessions`, `attendance`,
`digitalPass {label, template, namePosition, qrPosition}`, `registrationUrl` (`/events/{id}/register`), `registered`,
`confirmed`, `checkedIn`, `revenue`, `activity` and `confirmedActivity` (registrations per weekday, Monday first, last 7 days).

**Participant**: `id`, `eventId`, `fullName`, `email`, `organization`, `answers`, `attendanceToken`, `registrationCode`,
`status`, `registeredAt`, `checkedInAt`, `checkedOutAt`, `source`.

## Webhooks (n8n)

| Method | Path | Body |
| --- | --- | --- |
| POST | `/webhooks/n8n/facebook-posts/{id}` | `status` (`published`\|`failed`), `facebook_post_id?`, `post_url?`, `error_message?`, `execution_id?` |
| GET | `/webhooks/n8n/facebook-posts/{id}/poster` | Poster image for the n8n workflow |

The publish call sends n8n: `post_id`, `caption`, `poster_url`, `callback_url` and `event {id, title, event_date, end_date, venue, address, category, url}`
with the `X-Webhook-Secret` header. If n8n answers synchronously with `facebook_post_id`, the post is marked published immediately.

## Original project URLs (still supported)

These are the endpoints the project had before the merge. They still work, but they now return the
standard response envelope (`{status, message, data, meta}`), so the frontend reads `response.data.data`.

| Old URL | Who | Now handled by |
| --- | --- | --- |
| `POST /api/organizer/register` | public | same as `POST /api/auth/organizer/register` (also returns a token) |
| `POST /api/organizer/login` | public | same as `POST /api/auth/organizer/login`; the token is in `data.token` |
| `POST /api/admin/login` | public | same as `POST /api/auth/admin/login` (`email` or `login`, plus `password`) |
| `GET /api/me` · `POST /api/logout` | admin, organizer | same as `/api/auth/me` · `/api/auth/logout` |
| `GET /api/events` · `GET /api/events/{id}` | admin, organizer | admins get `/api/admin/events…`, organizers get `/api/organizer/events…` (pagination is in `meta`) |
| `POST /api/events` · `PUT/DELETE /api/events/{id}` | organizer | same as `/api/organizer/events…` (same field names as before) |
| `POST/GET/DELETE /api/events/{id}/image` | organizer | same as `/api/organizer/events/{id}/image` (the old route was admin-only by mistake) |
| `POST /api/events/{id}/registrations` | public | public registration by event id; `full_name`, `email`, `contact_number` still accepted |
| `GET /api/events/{id}/registrations` | organizer | same as `/api/organizer/events/{id}/registrations` |
| `PATCH /api/registrations/{id}/status` | organizer | `confirmed` confirms, `cancelled`/`rejected` cancel; `attended` now comes from check-ins |
| `GET /api/admin/organizers` | admin | same URL (now paginated, with `events_count`) |

Registration statuses changed from `registered/confirmed/attended/cancelled/rejected` to `pending/confirmed/cancelled`
(attendance is tracked per check-in window). The migration converted existing rows: registered/confirmed/attended
became `confirmed`, cancelled/rejected became `cancelled`.
