
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import LandingPage from "./pages/LandingPage/LandingPage";

import OrganizerLayout from "./pages/Organizer/OrganizerLayout";

import Dashboard from "./pages/Organizer/Dashboard/Dashboard";

import CustomCursor from "./components/CustomCursor/cursor";

import AdminDashboard from "./pages/Admin/AdminDashboard";

export default function App() {
  return (
    <BrowserRouter>

      <CustomCursor />

      <Routes>

        {/* PUBLIC LANDING PAGE */}

        <Route
          path="/"
          element={<LandingPage />}
        />

        {/* ORGANIZER WORKSPACE */}

        <Route
          path="/organizer"
          element={<OrganizerLayout />}
        >

          <Route
            index
            element={<Dashboard />}
          />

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

        <Route path="/admin" element={<AdminDashboard />} />

        {/* TEMPORARY PUBLIC FALLBACK */}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>

    </BrowserRouter>
  );
}
