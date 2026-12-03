import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";


// ============================================================
// PUBLIC PAGES
// ============================================================

import LandingPage from "./pages/LandingPage/LandingPage";

import {
  LoginPage,
  RegisterPage,
} from "./pages/Auth/AuthPages";

import { signIn, signUp } from "./lib/api";


// ============================================================
// ATTENDANCE AND REGISTRATION
// ============================================================

import {
  AttendancePage,
  EventRegistrationPage,
  KioskPage,
} from "./features/attendance/AttendanceFeature";


// ============================================================
// POST-EVENT FEATURES
// ============================================================

import {
  EvaluationsPage,
  CertificatesPage,
  PublicEvaluationPage,
  GmailCallback,
} from "./features/post-event/PostEvent";


// ============================================================
// FACEBOOK INTEGRATION
// ============================================================

import FacebookConnection from "./features/facebook/FacebookConnection";


// ============================================================
// ORGANIZER WORKSPACE
// ============================================================

import OrganizerLayout from "./pages/Organizer/OrganizerLayout";

import OrganizerProfile from "./pages/Organizer/OrganizerProfile";

import Dashboard from "./pages/Organizer/Dashboard/Dashboard";

import Events from "./pages/Organizer/Events/Events";

import CreateEvent from "./pages/Organizer/Events/CreateEvent/CreateEvent";

import Attendees from "./pages/Organizer/Attendees/Attendees";

import Schedules from "./pages/Organizer/Schedules/Schedules";

import EventPromotion from "./pages/Organizer/EventPromotion/EventPromotion";


// ============================================================
// ADMIN WORKSPACE
// ============================================================

import AdminRoute from "./pages/Admin/AdminRoute";


// ============================================================
// APPLICATION ROUTES
// ============================================================

export default function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* ===================================================
            PUBLIC LANDING PAGE
        =================================================== */}

        <Route
          path="/"
          element={<LandingPage />}
        />


        {/* ===================================================
            AUTHENTICATION
        =================================================== */}

        <Route
          path="/login"
          element={
            <LoginPage onSignIn={signIn} />
          }
        />

        <Route
          path="/register"
          element={
            <RegisterPage onSignUp={signUp} />
          }
        />


        {/* ===================================================
            PUBLIC EVENT REGISTRATION
        =================================================== */}

        <Route
          path="/events/:eventId/register"
          element={<EventRegistrationPage />}
        />


        {/* ===================================================
            PUBLIC EVALUATION
        =================================================== */}

        <Route
          path="/evaluate/:token"
          element={<PublicEvaluationPage />}
        />


        {/* ===================================================
            EXTERNAL ACCOUNT CONNECTIONS
        =================================================== */}

        <Route
          path="/organizer/gmail/callback"
          element={<GmailCallback />}
        />

        <Route
          path="/organizer/facebook"
          element={<FacebookConnection />}
        />

        <Route
          path="/organizer/facebook/callback"
          element={<FacebookConnection />}
        />


        {/* ===================================================
            ADMIN WORKSPACE
        =================================================== */}

        <Route
          path="/admin"
          element={<AdminRoute />}
        />


        {/* ===================================================
            ORGANIZER WORKSPACE

            Shared layout:
            - Sidebar
            - Topbar
            - Theme
            - Organizer account
            - Event data
            - Attendance records
            - Notifications
        =================================================== */}

        <Route
          path="/organizer"
          element={<OrganizerLayout />}
        >

          {/* DASHBOARD */}

          <Route
            index
            element={<Dashboard />}
          />


          {/* EVENT MANAGEMENT */}

          <Route
            path="events"
            element={<Events />}
          />

          <Route
            path="events/create"
            element={<CreateEvent />}
          />


          {/* ATTENDEE MANAGEMENT */}

          <Route
            path="attendees"
            element={<Attendees />}
          />


          {/* EVENT SCHEDULES */}

          <Route
            path="schedules"
            element={<Schedules />}
          />


          {/* ATTENDANCE MANAGEMENT */}

          <Route
            path="attendance"
            element={<AttendancePage />}
          />


          {/* KIOSK MODE */}

          <Route
            path="kiosk"
            element={<KioskPage />}
          />


          {/* AI-ASSISTED EVENT PROMOTION */}

          <Route
            path="promotion"
            element={<EventPromotion />}
          />


          {/* EVENT EVALUATIONS */}

          <Route
            path="evaluations"
            element={<EvaluationsPage />}
          />


          {/* EVENT CERTIFICATES */}

          <Route
            path="certificates"
            element={<CertificatesPage />}
          />


          {/* ORGANIZER PROFILE */}

          <Route
            path="profile"
            element={<OrganizerProfile />}
          />


          {/* ORGANIZER FALLBACK */}

          <Route
            path="*"
            element={
              <Navigate
                to="/organizer"
                replace
              />
            }
          />

        </Route>


        {/* ===================================================
            PUBLIC FALLBACK
        =================================================== */}

        <Route
          path="*"
          element={
            <Navigate
              to="/"
              replace
            />
          }
        />

      </Routes>
    </BrowserRouter>
  );
}