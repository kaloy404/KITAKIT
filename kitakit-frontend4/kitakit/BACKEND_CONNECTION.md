# Backend connection

The app saves everything in the KITAKIT CodeIgniter backend (`KITAKIT_backend`). Screens, styles and layouts are the
team's; only data loading, saving and sign-in were connected.

## Run it

1. Backend, in `KITAKIT_backend`: `php spark migrate`, then `php spark serve` (http://localhost:8080).
2. Frontend, in this folder: `npm install` (once, and after pulling new packages), then `npm run dev`.
3. Open **http://localhost:5173**.

The app calls `/api` on its own address and Vite forwards those calls to the backend (`vite.config.js`), so there is
no LAN IP or CORS to set up. Other devices on the same Wi-Fi can open `http://<your-LAN-IP>:5173` (the address
`npm run dev` prints as "Network").

`.env` (copy from `.env.example`):

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `/api` (leave as is) |
| `VITE_BACKEND_URL` | Where the backend runs: `http://localhost:8080` for `php spark serve`, or your Laragon URL such as `http://localhost/KITAKIT_backend/public` |

Restart `npm run dev` after changing `.env`.

## Signing in

`/login` is the one sign-in page for everybody:

| Account | Sign in with | Opens |
| --- | --- | --- |
| Administrator | `admin@kitakits.local` (or `systemadmin`) / `MySecretPassword123!` | `/admin` |
| Organizer | the e-mail and password from `/register` | `/organizer` |

The administrator comes from `KITAKITS_ADMIN_*` in the backend `.env`; `php spark migrate` creates it when there is
no admin yet. An organizer who opens `/admin` is sent to `/organizer`, and the administrator is sent to `/admin`.

## What each screen uses

| Screen | Backend |
| --- | --- |
| Sign in / Sign up | `POST /api/auth/login`, `POST /api/auth/organizer/register` |
| Organizer pages (Dashboard, Events, Attendance, Kiosk, Post-event) | `GET /api/app/workspace`, refreshed every 30 s and on window focus |
| Create Event: Save draft / Publish / Save changes | `POST /api/app/events`, `PUT /api/app/events/{id}`. Published events can be edited and stay published |
| Event Promotion | `…/promotion/generate`, `…/promotion/publish` (connected Facebook Page) |
| Public registration `/events/:eventId/register` | `GET/POST /api/app/public/events/{id}…` |
| Admin pages (`/admin`) | `GET /api/admin/workspace`, refreshed on window focus, plus the organizer status, event status, report review, settings and profile endpoints |

Endpoint details: `KITAKIT_backend/docs/API.md`.

## Not connected yet

The backend has these, but the app has no screen for them: paid-event payment proof and verification (paid events
can be saved as drafts only), participant portal, announcements, and a "Report this event" button for the public page
(the Admin → Moderation page lists reports that arrive through `POST /api/app/public/events/{id}/report`).
