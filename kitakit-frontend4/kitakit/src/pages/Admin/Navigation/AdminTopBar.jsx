import {
  ChevronRight,
  Search,
  Sun,
  Moon,
  X,
} from "lucide-react";

import AdminNotification from "./AdminNotification";
import AdminProfile from "./AdminProfile";

// ============================================================
// PAGE LABELS
// ============================================================

import { ADMIN_PAGE_LABELS } from "../Data/adminData";

// ============================================================
// ADMIN TOPBAR
// ============================================================

export default function AdminTopbar({
  section,
  search = "",
  setSearch,
  clearFilters,
  setSection,
  theme,
  setTheme,
  organizers = [],
  registrationRecords = organizers,
  accountActivities = [],
  settings,
  navigateTo,
  setSelection,
  admin,
  onSignOut,
  onOpenAccountSettings,
}) {
  const pageTitle =
    ADMIN_PAGE_LABELS[section] || "Dashboard";

  const nextTheme =
    theme === "dark" ? "light" : "dark";

  // ==========================================================
  // NAVIGATION
  // ==========================================================

  function openOrganizers() {
    if (typeof navigateTo === "function") {
      navigateTo("organizers");
    } else {
      setSection?.("organizers");
    }
  }

  // ==========================================================
  // LIVE ORGANIZER SEARCH
  // ==========================================================

  function handleSearch(event) {
    const value = event.target.value;

    if (
      section !== "organizers" &&
      value.trim()
    ) {
      clearFilters?.();
    }

    setSearch?.(value);

    if (
      value.trim() &&
      section !== "organizers"
    ) {
      openOrganizers();
    }
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <header className="adm-topbar">

      {/* BREADCRUMB */}

      <nav
        className="adm-breadcrumb"
        aria-label="Breadcrumb"
      >
        <span>Workspace</span>

        <ChevronRight
          size={14}
          strokeWidth={1.7}
          aria-hidden="true"
        />

        <strong aria-current="page">
          {pageTitle}
        </strong>
      </nav>

      {/* TOPBAR ACTIONS */}

      <div className="adm-topbar-actions">

        {/* LIVE SEARCH */}

        <div className="adm-topbar-search">

          <Search
            size={17}
            strokeWidth={1.7}
            aria-hidden="true"
          />

          <input
            type="search"
            aria-label="Search organizer accounts"
            placeholder="Search organizers..."
            autoComplete="off"
            value={search}
            onChange={handleSearch}
          />

          {search && (
            <button
              type="button"
              className="adm-topbar-search-clear"
              aria-label="Clear search"
              onClick={() => setSearch?.("")}
            >
              <X
                size={15}
                strokeWidth={1.7}
              />
            </button>
          )}

        </div>

        {/* THEME SWITCH */}

        <button
          type="button"
          className="adm-theme-button"
          aria-label={`Switch to ${nextTheme} mode`}
          title={`Switch to ${nextTheme} mode`}
          onClick={() => setTheme?.(nextTheme)}
        >
          {theme === "dark" ? (
            <Sun
              size={19}
              strokeWidth={1.7}
            />
          ) : (
            <Moon
              size={19}
              strokeWidth={1.7}
            />
          )}
        </button>

        {/* NOTIFICATIONS */}

        <AdminNotification
          organizers={organizers}
          registrationRecords={settings?.accountNotifications === false ? [] : registrationRecords}
          accountActivities={settings?.accountNotifications === false ? [] : accountActivities}
          navigateTo={navigateTo}
          setSection={setSection}
          setSelection={setSelection}
        />

        {/* VISUAL SEPARATOR */}

        <span
          className="adm-topbar-divider"
          aria-hidden="true"
        />

        {/* ADMINISTRATOR PROFILE */}

        <AdminProfile
          admin={admin}
          onSignOut={onSignOut}
          onOpenAccountSettings={
            onOpenAccountSettings
          }
        />

      </div>

    </header>
  );
}