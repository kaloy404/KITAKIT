import { useState, useEffect } from "react";
import { DEMO_ACCOUNT } from "./Data/adminData";

import "@fontsource-variable/inter";
import "@fontsource/playfair-display/700-italic.css";
import "flag-icons/css/flag-icons.min.css";

// ============================================================
// THEME
// ============================================================

import "../Organizer/OrganizerTheme.css";

// ============================================================
// FOUNDATION
// ============================================================

import "./AdminFoundation.css";
import "./Navigation/AdminNavigation.css";
import "./Dashboard/AdminDashboard.css";
import "./Organizers/Organizers.css";
import "./Platform/Platform.css";

// ============================================================
// HOOKS
// ============================================================

import useAdmin from "./Hooks/useAdmin";

// ============================================================
// COMPONENTS
// ============================================================

import AdminSidebar from "./Navigation/AdminSideBar";
import AdminTopbar from "./Navigation/AdminTopBar";
import { ShieldCheck, X } from "lucide-react";

// ============================================================
// PAGES
// ============================================================

import AdminDashboard from "./Dashboard/AdminDashboard";
import Organizers, { OrganizerDialog } from "./Organizers/Organizers";
import AdminAccount from "./Account/AdminAccount";

// ============================================================
// ADMIN PAGE REGISTRY
// ============================================================

import { AdminEvents, Moderation, AuditLogs, AdminSettings } from "./Platform/Platform";

const ADMIN_PAGES = {
  events: AdminEvents,
  moderation: Moderation,
  auditLogs: AuditLogs,
  settings: AdminSettings,
  overview: AdminDashboard,
  organizers: Organizers,
  profile: AdminAccount,
};

// ============================================================
// DEMO ACCOUNT
//
// Temporary frontend development account.
// Remove when authentication is fully integrated.
// ============================================================


// ============================================================
// NORMALIZE AUTHENTICATED ACCOUNT
//
// Converts backend user information into the format
// expected by the admin profile components.
// ============================================================

function normalizeAccount(user) {
  if (!user) {
    return null;
  }

  const fullName = [
    user.first_name || user.firstName,
    user.last_name || user.lastName,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    id: user.id ?? null,

    name:
      user.name ||
      user.full_name ||
      user.fullName ||
      fullName ||
      "Administrator",

    email: user.email || "",

    role: user.role || "admin",

    avatar:
      user.avatar ??
      user.profile_picture ??
      user.profile_image ??
      user.avatar_url ??
      null,
  };
}

// ============================================================
// ADMIN LAYOUT
// ============================================================

function AdminToast({ notification, setNotification }) {
 if (!notification) return null;
 return (
        <div className="adm-toast" role="status">
          <ShieldCheck size={18} />
          <span>{notification}</span>

          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setNotification("")}
          >
            <X size={16} />
          </button>
        </div>
 );
}

export default function AdminLayout({
  authenticatedUser = null,
  onUpdateProfile,
  onLogout,

  // Temporary development mode.
  allowDemo = import.meta.env.DEV,
}) {
  // ==========================================================
  // ACCOUNT STATE
  // ==========================================================

  const [account, setAccount] = useState(() =>
    normalizeAccount(
      authenticatedUser ||
        (allowDemo ? DEMO_ACCOUNT : null)
    )
  );

  // ==========================================================
  // SYNCHRONIZE AUTHENTICATED USER
  //
  // Automatically updates the profile whenever the
  // authenticated user information changes.
  // ==========================================================

  useEffect(() => {
    const nextAccount = normalizeAccount(
      authenticatedUser ||
        (allowDemo ? DEMO_ACCOUNT : null)
    );

    setAccount(nextAccount);
  }, [authenticatedUser, allowDemo]);

  // ==========================================================
  // DISPLAY ACCOUNT
  //
  // Keeps the actual authentication role separate
  // from the readable role label shown in the UI.
  // ==========================================================

  const displayAccount = account
    ? {
        ...account,

        role:
          account.role === "admin"
            ? "Platform manager"
            : account.role,
      }
    : null;

  const admin = useAdmin(account?.name || "Administrator");
  const { section, sidebarCollapsed, navigateTo } = admin;

  // ==========================================================
  // ACTIVE PAGE
  // ==========================================================

  const ActivePage =
    ADMIN_PAGES[section] || AdminDashboard;

  const isOrganizers =
    section === "organizers";

  // ==========================================================
  // PROFILE NAVIGATION
  // ==========================================================

  function handleOpenProfile() {
    navigateTo("profile");
  }

  // ==========================================================
  // UPDATE PROFILE
  // ==========================================================

  async function handleUpdateAccount(updatedAccount) {
    if (!account) {
      throw new Error("No authenticated account.");
    }

    // Only allow editable profile fields.

    const profileChanges = {
      name: updatedAccount.name ?? account.name,

      email: updatedAccount.email ?? account.email,

      avatar:
        updatedAccount.avatar !== undefined
          ? updatedAccount.avatar
          : account.avatar,
    };

    // ========================================================
    // BACKEND INTEGRATION
    // ========================================================

    if (typeof onUpdateProfile === "function") {
      const result = await onUpdateProfile(
        profileChanges
      );

      const returnedUser = result?.user ?? result;

      setAccount((previous) =>
        normalizeAccount({
          ...previous,
          ...profileChanges,
          ...returnedUser,
        })
      );

      return;
    }

    // ========================================================
    // TEMPORARY FRONTEND DEVELOPMENT
    // ========================================================

    if (allowDemo && !authenticatedUser) {
      setAccount((previous) => ({
        ...previous,
        ...profileChanges,
      }));

      return;
    }

    throw new Error(
      "Profile update service is not connected."
    );
  }

  // ==========================================================
  // SIGN OUT
  // ==========================================================

  async function handleSignOut() {
    if (typeof onLogout === "function") {
      await onLogout();

      setAccount(null);

      return;
    }

    // Temporary demo sign-out.

    if (allowDemo && !authenticatedUser) {
      setAccount(null);

      return;
    }

    throw new Error(
      "Authentication logout service is not connected."
    );
  }

  // ==========================================================
  // LAYOUT CLASSES
  // ==========================================================

  const layoutClassName = [
    "adm-layout",

    sidebarCollapsed &&
      "adm-sidebar-collapsed",
  ]
    .filter(Boolean)
    .join(" ");

  const contentClassName = [
    "adm-content",

    isOrganizers &&
      "adm-content-locked",
  ]
    .filter(Boolean)
    .join(" ");

  // ==========================================================
  // ACCOUNT AVAILABILITY
  // ==========================================================

  if (!displayAccount) {
    return null;
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className={layoutClassName}>

      {/* ACCESSIBILITY */}

      <a
        href="#adm-main-content"
        className="adm-skip-link"
      >
        Skip to content
      </a>

      {/* SIDEBAR */}

      <AdminSidebar
        {...admin}
        account={displayAccount}
      />

      {/* MAIN WORKSPACE */}

      <div className="adm-main">

        {/* TOPBAR */}

        <AdminTopbar
          {...admin}
          admin={displayAccount}
          onSignOut={handleSignOut}
          onOpenAccountSettings={handleOpenProfile}
        />

        {/* PAGE CONTENT */}

        <main
          id="adm-main-content"
          className={contentClassName}
          aria-label="Admin workspace"
          tabIndex={-1}
        >

          <div
            key={section}
            className="adm-page-transition"
          >

            {admin.loading ? <p role="status">Loading admin workspace…</p> :
              admin.loadError ? <section className="adm-panel" style={{padding: 24}}>
                <h2>Could not load the admin workspace</h2><p role="alert">{admin.loadError}</p>
                <button className="adm-button" onClick={() => admin.refresh()}>Retry</button>
              </section> : <ActivePage admin={admin} account={displayAccount} onUpdateAccount={handleUpdateAccount} />}


          </div>

        </main>

      </div>

      {/* ORGANIZER MANAGEMENT DIALOG */}

      <OrganizerDialog {...admin} />

      {/* SYSTEM FEEDBACK */}

      <AdminToast {...admin} />

    </div>
  );
}