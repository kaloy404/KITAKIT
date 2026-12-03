
import { useState, useEffect, useRef } from "react";

import { useNavigate } from "react-router-dom";
import { getSession, signOut } from "../../../lib/api";

import {
  Menu,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  UserRound,
  Settings,
  ArrowUpRight,
  Inbox,
  LogOut,
} from "lucide-react";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "framer-motion";

import "./Topbar.css";

// ============================================================
// THEME CONFIGURATION
// ============================================================

const THEME_KEY = "kitakit-organizer-theme";

function getInitialTheme() {
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);

    if (savedTheme === "light" || savedTheme === "dark") {
      return savedTheme;
    }
  } catch {
    // Continue with system preference.
  }

  return window.matchMedia("(prefers-color-scheme: dark)")
    .matches
    ? "dark"
    : "light";
}

// ============================================================
// TOPBAR COMPONENT
// ============================================================

export default function Topbar({
  organizerName,
  onMobileMenu,
  onFeature,
}) {
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const displayName = organizerName?.trim() || getSession()?.user?.name?.trim() || "Organizer";
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setOpenMenu(null);
    try {
      await signOut();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const [theme, setTheme] = useState(getInitialTheme);

  const menuRef = useRef(null);

  const reduceMotion = useReducedMotion();

  const isDark = theme === "dark";

  // ==========================================================
  // APPLY AND SAVE THEME
  // ==========================================================

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-organizer-theme",
      theme
    );

    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Theme still works if storage is unavailable.
    }

    return () => {
      document.documentElement.removeAttribute(
        "data-organizer-theme"
      );
    };
  }, [theme]);

  const toggleTheme = () => {
    setTheme((current) =>
      current === "light" ? "dark" : "light"
    );
  };

  // ==========================================================
  // DROPDOWN HANDLING
  // ==========================================================

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target)
      ) {
        setOpenMenu(null);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    };

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  const toggleMenu = (name) => {
    setOpenMenu((current) =>
      current === name ? null : name
    );
  };

  const handleFeature = (name) => {
    setOpenMenu(null);
    onFeature?.(name);
  };

  // ==========================================================
  // TOPBAR LAYOUT
  // ==========================================================

  return (
    <header className="org-topbar">

      {/* ===================================================
          LEFT SECTION
      =================================================== */}

      <div className="org-breadcrumb">

        <button
          type="button"
          className="org-icon-button org-mobile-menu"
          aria-label="Open sidebar"
          onClick={onMobileMenu}
        >
          <Menu size={22} strokeWidth={1.7} />
        </button>

        <span className="org-breadcrumb-root">
          Workspace
        </span>

        <ChevronRight
          size={14}
          className="org-breadcrumb-divider"
        />

        <strong>Dashboard</strong>

      </div>

      {/* ===================================================
          RIGHT SECTION
      =================================================== */}

      <div className="org-topbar-actions">

        <div
          className="org-topbar-menu-area"
          ref={menuRef}
        >

          {/* LIGHT / DARK MODE TOGGLE */}

<button
  type="button"
  className={`org-icon-button org-theme-toggle ${
    isDark ? "is-dark" : "is-light"
  }`}
  onClick={toggleTheme}
  title={isDark ? "Switch to light mode" : "Switch to dark mode"}
  aria-label={
    isDark ? "Switch to light mode" : "Switch to dark mode"
  }
>
  <AnimatePresence mode="wait" initial={false}>
    <motion.span
      key={theme}
      className="org-theme-icon"
      initial={
        reduceMotion
          ? false
          : {
              opacity: 0,
              rotate: -90,
              scale: 0.6,
            }
      }
      animate={{
        opacity: 1,
        rotate: 0,
        scale: 1,
      }}
      exit={
        reduceMotion
          ? { opacity: 0 }
          : {
              opacity: 0,
              rotate: 90,
              scale: 0.6,
            }
      }
      transition={{
        duration: reduceMotion ? 0 : 0.2,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {isDark ? (
        <Sun size={20} strokeWidth={1.8} />
      ) : (
        <Moon size={20} strokeWidth={1.8} />
      )}
    </motion.span>
  </AnimatePresence>
</button>
          {/* ===============================================
              NOTIFICATIONS
          =============================================== */}

          <div className="org-dropdown-anchor">

            <button
              type="button"
              className={`org-icon-button org-notification-button ${
                openMenu === "notifications"
                  ? "is-open"
                  : ""
              }`}
              aria-label="Notifications"
              aria-expanded={
                openMenu === "notifications"
              }
              onClick={() =>
                toggleMenu("notifications")
              }
            >
              <Bell size={20} strokeWidth={1.7} />
            </button>

            <AnimatePresence>

              {openMenu === "notifications" && (

                <motion.div
                  className="org-dropdown org-notification-dropdown"
                  initial={
                    reduceMotion
                      ? false
                      : {
                          opacity: 0,
                          y: 6,
                          scale: 0.98,
                        }
                  }
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                  }}
                  exit={{
                    opacity: 0,
                    y: 5,
                  }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.18,
                  }}
                >

                  <div className="org-dropdown-header">
                    <strong>Notifications</strong>
                    <span>Workspace updates</span>
                  </div>

                  <div className="org-notification-empty">

                    <div className="org-notification-icon">
                      <Inbox
                        size={23}
                        strokeWidth={1.5}
                      />
                    </div>

                    <strong>
                      You're all caught up
                    </strong>

                    <p>
                      New event updates will appear here.
                    </p>

                  </div>

                  <button
                    type="button"
                    className="org-dropdown-footer"
                    onClick={() =>
                      handleFeature("Notification center")
                    }
                  >
                    View notification center
                    <ArrowUpRight size={14} />
                  </button>

                </motion.div>

              )}

            </AnimatePresence>

          </div>

          <span className="org-topbar-divider" />

          {/* ===============================================
              ORGANIZER PROFILE
          =============================================== */}

          <div className="org-dropdown-anchor">

            <button
              type="button"
              className="org-profile"
              aria-label="Organizer account"
              aria-expanded={openMenu === "profile"}
              onClick={() => toggleMenu("profile")}
            >

              <div className="org-profile-avatar">
                {initials}
              </div>

              <div className="org-profile-text">
                <strong title={displayName}>{displayName}</strong>
                <small>Event manager</small>
              </div>

              <ChevronDown
                size={15}
                className={`org-profile-chevron ${
                  openMenu === "profile"
                    ? "is-open"
                    : ""
                }`}
              />

            </button>

            <AnimatePresence>

              {openMenu === "profile" && (

                <motion.div
                  className="org-dropdown org-profile-dropdown"
                  initial={
                    reduceMotion
                      ? false
                      : {
                          opacity: 0,
                          y: 6,
                        }
                  }
                  animate={{
                    opacity: 1,
                    y: 0,
                  }}
                  exit={{
                    opacity: 0,
                    y: 5,
                  }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.18,
                  }}
                >

                  <div className="org-dropdown-header">
                    <strong>{displayName}</strong>
                    <span>Organizer account</span>
                  </div>

                  <button
                    type="button"
                    className="org-dropdown-item"
                    onClick={() =>
                      (setOpenMenu(null), navigate("/organizer/profile"))
                    }
                  >
                    <UserRound size={17} />
                    My profile
                  </button>

                  <button
                    type="button"
                    className="org-dropdown-item"
                    onClick={() =>
                      handleFeature("Account settings")
                    }
                  >
                    <Settings size={17} />
                    Account settings
                  </button>

                  <button
                    type="button"
                    className="org-dropdown-item org-logout-item"
                    onClick={handleLogout}
                    disabled={loggingOut}
                  >
                    <LogOut size={17} />
                    {loggingOut ? "Logging out..." : "Logout"}
                  </button>

                </motion.div>

              )}

            </AnimatePresence>

          </div>

        </div>

      </div>

    </header>
  );
}
