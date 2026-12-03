# Changes in this version (Dec 2, 2026)

Built on the team's latest frontend. The look of every page is unchanged; these are the only edits.

## Admin workspace connected

| File | Change |
| --- | --- |
| `src/pages/Admin/AdminRoute.jsx` (new) | `/admin` route: needs the administrator's session (an organizer is sent to `/organizer`, nobody signed in to `/login`), loads the admin account, saves "My profile", signs out |
| `src/pages/Admin/Hooks/adminApi.js` (new) | Calls to `/api/admin/workspace`, organizer status, event status, report review, settings and account |
| `src/pages/Admin/Hooks/useAdmin.js` | Organizers and their decisions, notices and the activity list come from the backend instead of `adminData.js`; refreshes when the window gets focus |
| `src/pages/Admin/Hooks/usePlatform.js` | Events, reports, audit logs and settings come from the backend; suspend/restore, report review and settings are saved there |
| `src/pages/Admin/Platform/Platform.jsx` | Waits for each save to finish; the settings form follows the saved settings |
| `src/pages/Admin/Organizers/Organizers.jsx` | Confirmation text describes what really happens (sign-out, e-mail notice) |
| `src/pages/Admin/Data/adminData.js` | More countries on the dashboard globe (organizers' countries come from their time zone at sign-up) |
| `src/App.jsx` | `/admin` uses `AdminRoute` |

## Sign-in

| File | Change |
| --- | --- |
| `src/lib/api.js` | Sign-in uses `POST /api/auth/login` for both roles and remembers which role signed in; sign-up sends the browser time zone |
| `src/pages/Auth/AuthPages.jsx` | After sign-in the administrator goes to `/admin`, organizers to `/organizer` |
| `src/pages/Organizer/OrganizerLayout.jsx` | An administrator who opens `/organizer` is sent to `/admin` |

## Organizer side (kept from the previous connected version)

| File | Change |
| --- | --- |
| `src/pages/Organizer/Events/CreateEvent/CreateEvent.jsx` | Opens published (upcoming or ongoing) events for editing (`?edit=<id>`), not only drafts |
| `src/features/attendance/useOrganizerEvents.js` | Saves edits of a live event with the live-event checks; keeps the team's poster parameter for Facebook publishing |
| `src/pages/Organizer/Components/Sidebar.jsx` | Attendance link enabled |
| `src/features/post-event/PostEvent.css` | Post-event banner heading readable in the light theme |

## Setup

| File | Change |
| --- | --- |
| `vite.config.js` | `/api` is forwarded to the backend (`VITE_BACKEND_URL`); reachable from the LAN |
| `.env`, `.env.example` | `VITE_API_URL=/api`, `VITE_BACKEND_URL=http://localhost:8080` |
| `package.json`, `package-lock.json` | Added the packages the admin dashboard imports but were missing: `recharts`, `flag-icons`, `d3-geo`, `topojson-client`, `world-atlas`. Run `npm install` |
| `BACKEND_CONNECTION.md` | How to run, sign in and what each screen uses |
