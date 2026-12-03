import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import AdminLayout from "./AdminLayout";
import { fetchAdminAccount, saveAdminAccount } from "./Hooks/adminApi";

import {
  AUTH_REQUIRED_EVENT,
  getSession,
  getSessionType,
  signOut,
  updateSessionUser,
} from "../../lib/api";

// ============================================================
// ADMIN ROUTE
//
// /admin is open to the administrator's session only. The
// administrator signs in on the normal login page; the server
// recognises the admin e-mail and the login page sends them here.
// ============================================================

export default function AdminRoute() {
  const navigate = useNavigate();
  const sessionType = getSessionType();
  const isAdmin = sessionType === "admin";

  const [account, setAccount] = useState(() => {
    const user = getSession()?.user;

    return user
      ? { ...user, name: user.name || "Administrator", role: "admin", avatar: null }
      : null;
  });

  // Fresh account details (and a signed link to the profile picture).
  useEffect(() => {
    if (!isAdmin) return undefined;

    let active = true;

    fetchAdminAccount()
      .then((data) => {
        if (active && data) setAccount(data);
      })
      .catch(() => {
        // An expired session is handled by the auth-required listener below.
      });

    const handleAuthRequired = () => navigate("/login", { replace: true });
    window.addEventListener(AUTH_REQUIRED_EVENT, handleAuthRequired);

    return () => {
      active = false;
      window.removeEventListener(AUTH_REQUIRED_EVENT, handleAuthRequired);
    };
  }, [isAdmin, navigate]);

  // Profile page: name, e-mail and picture
  // (data URL = new picture, null = removed, anything else = unchanged).
  const handleUpdateProfile = useCallback(async (changes) => {
    const body = { name: changes.name, email: changes.email };

    if (
      changes.avatar === null ||
      (typeof changes.avatar === "string" && changes.avatar.startsWith("data:"))
    ) {
      body.avatar = changes.avatar;
    }

    const saved = await saveAdminAccount(body);

    updateSessionUser({ name: saved.name, email: saved.email });
    setAccount(saved);

    return saved;
  }, []);

  const handleLogout = useCallback(() => signOut(), []);

  if (!isAdmin) {
    return (
      <Navigate
        to={sessionType === "organizer" ? "/organizer" : "/login"}
        replace
      />
    );
  }

  return (
    <AdminLayout
      authenticatedUser={account}
      onUpdateProfile={handleUpdateProfile}
      onLogout={handleLogout}
      allowDemo={false}
    />
  );
}
