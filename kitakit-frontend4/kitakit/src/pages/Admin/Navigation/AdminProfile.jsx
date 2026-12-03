import {
  useState,
  useRef,
  useEffect,
  useId,
} from "react";

import { useNavigate } from "react-router-dom";

import {
  UserRound,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  LogOut,
  X,
} from "lucide-react";


// ============================================================
// DEFAULT ADMIN PROFILE — FRONTEND DEMO
// ============================================================

import { DEFAULT_PROFILE } from "../Data/adminData";
import { getInitials } from "../Utils/adminUtils";

// ============================================================
// ADMIN PROFILE
// ============================================================

export default function AdminProfile({
  admin,
  onSignOut,
  onOpenAccountSettings,
}) {
  const navigate = useNavigate();

  const profile = {
    ...DEFAULT_PROFILE,
    ...admin,
  };

  const [isOpen, setIsOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const dialogRef = useRef(null);

  const menuId = useId();
  const dialogTitleId = useId();

  const initials = getInitials(profile.name, "AD");

  // ==========================================================
  // CLOSE DROPDOWN ON OUTSIDE CLICK
  // ==========================================================

  useEffect(() => {
    if (!isOpen) return;

    function handleOutsideClick(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [isOpen]);

  // ==========================================================
  // OPEN MY PROFILE
  // ==========================================================

  function handleOpenProfile() {
    setIsOpen(false);

    if (typeof onOpenAccountSettings === "function") {
      onOpenAccountSettings("profile");
    } else {
      console.warn(
        "Admin profile navigation is not connected."
      );

      triggerRef.current?.focus();
    }
  }

  // ==========================================================
  // SIGN OUT CONFIRMATION
  // ==========================================================

  function openSignOutDialog() {
    setIsOpen(false);
    setSignOutError("");

    dialogRef.current?.showModal();
  }

  function closeSignOutDialog() {
    if (isSigningOut) return;

    dialogRef.current?.close();
  }

  // ==========================================================
  // SIGN OUT HANDLER
  // ==========================================================

  async function handleSignOut() {
    if (isSigningOut) return;

    try {
      setIsSigningOut(true);
      setSignOutError("");

      /*
       * BACKEND INTEGRATION POINT
       *
       * Revoke the administrator's authenticated session
       * and clear the application's authentication state.
       */

      if (typeof onSignOut === "function") {
        await onSignOut();
      }

      dialogRef.current?.close();

      // Return to the public landing page.

      navigate("/", {
        replace: true,
      });

    } catch (error) {
      console.error("Sign out failed:", error);

      setSignOutError(
        "Unable to sign out. Please try again."
      );

    } finally {
      setIsSigningOut(false);
    }
  }

  // ==========================================================
  // PROFILE AVATAR
  // ==========================================================

  function renderAvatar(className = "") {
    return (
      <span
        className={`adm-profile-avatar ${className}`}
        aria-hidden="true"
      >
        {profile.avatar ? (
          <img
            src={profile.avatar}
            alt=""
          />
        ) : (
          initials || "AD"
        )}
      </span>
    );
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div
      ref={containerRef}
      className="adm-profile"
    >

      {/* ====================================================
          PROFILE TRIGGER
      ==================================================== */}

      <button
        ref={triggerRef}
        type="button"
        className={`adm-profile-trigger ${
          isOpen ? "is-open" : ""
        }`}
        aria-label="Administrator account options"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        onClick={() =>
          setIsOpen((previous) => !previous)
        }
      >
        {renderAvatar()}

        <span className="adm-profile-identity">
          <strong>{profile.name}</strong>
          <span>{profile.role}</span>
        </span>

        <ChevronDown
          size={15}
          strokeWidth={1.7}
          className="adm-profile-chevron"
          aria-hidden="true"
        />
      </button>

      {/* ====================================================
          PROFILE DROPDOWN
      ==================================================== */}

      {isOpen && (
        <div
          id={menuId}
          className="adm-profile-dropdown"
          aria-label="Account options"
        >

          {/* ACCOUNT SUMMARY */}

          <div className="adm-profile-summary">

            {renderAvatar("is-large")}

            <div className="adm-profile-summary-info">
              <strong>{profile.name}</strong>

              <span title={profile.email}>
                {profile.email}
              </span>
            </div>

          </div>

          {/* ACCOUNT ROLE */}

          <div className="adm-profile-role">
            <ShieldCheck
              size={14}
              strokeWidth={1.8}
              aria-hidden="true"
            />

            <span>Platform administrator</span>
          </div>

          <div className="adm-profile-divider" />

          {/* MY PROFILE */}

          <div className="adm-profile-menu">

            <button
              type="button"
              className="adm-profile-menu-item"
              onClick={handleOpenProfile}
            >
              <UserRound
                size={17}
                strokeWidth={1.7}
                aria-hidden="true"
              />

              <span>My profile</span>

              <ChevronRight
                size={13}
                strokeWidth={1.6}
                className="adm-profile-menu-arrow"
                aria-hidden="true"
              />
            </button>

          </div>

          <div className="adm-profile-divider" />

          {/* SIGN OUT */}

          <div className="adm-profile-menu">

            <button
              type="button"
              className="adm-profile-menu-item adm-profile-signout"
              onClick={openSignOutDialog}
            >
              <LogOut
                size={17}
                strokeWidth={1.8}
                aria-hidden="true"
              />

              <span>Sign out</span>
            </button>

          </div>

        </div>
      )}

      {/* ====================================================
          SIGN OUT CONFIRMATION
      ==================================================== */}

      <dialog
        ref={dialogRef}
        className="adm-profile-dialog"
        aria-labelledby={dialogTitleId}
        onClose={() => triggerRef.current?.focus()}
        onCancel={(event) => {
          if (isSigningOut) {
            event.preventDefault();
          }
        }}
      >

        <div className="adm-profile-dialog-content">

          {/* CLOSE BUTTON */}

          <button
            type="button"
            className="adm-profile-dialog-close"
            aria-label="Close confirmation"
            disabled={isSigningOut}
            onClick={closeSignOutDialog}
          >
            <X
              size={19}
              strokeWidth={1.7}
            />
          </button>

          {/* DIALOG ICON */}

          <div className="adm-profile-dialog-icon">
            <LogOut
              size={25}
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </div>

          {/* DIALOG CONTENT */}

          <h2 id={dialogTitleId}>
            Sign out of KitaKit?
          </h2>

          <p>
            You will be returned to the landing page.
          </p>

          {/* ERROR MESSAGE */}

          {signOutError && (
            <p
              className="adm-profile-error"
              role="alert"
            >
              {signOutError}
            </p>
          )}

          {/* DIALOG ACTIONS */}

          <div className="adm-profile-dialog-actions">

            <button
              type="button"
              className="adm-profile-cancel"
              disabled={isSigningOut}
              onClick={closeSignOutDialog}
              autoFocus
            >
              Cancel
            </button>

            <button
              type="button"
              className="adm-profile-confirm"
              disabled={isSigningOut}
              onClick={handleSignOut}
            >
              {isSigningOut
                ? "Signing out..."
                : "Sign out"}
            </button>

          </div>

        </div>

      </dialog>

    </div>
  );
}