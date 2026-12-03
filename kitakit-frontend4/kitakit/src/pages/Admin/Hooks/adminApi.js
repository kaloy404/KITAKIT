// ============================================================
// KITAKIT ADMIN API
//
// Requests of the admin workspace. The server answers in the
// shapes the admin pages already use (see AdminWorkspaceService
// in the backend), so the pages need no mapping.
// ============================================================

import { apiRequest } from "../../../lib/api";

/** Organizers, events, reports, audit logs, settings and the admin account. */
export function fetchAdminWorkspace({ signal } = {}) {
  return apiRequest("/admin/workspace", { auth: true, signal });
}

export function fetchAdminAccount() {
  return apiRequest("/admin/account", { auth: true });
}

/** { name, email, avatar } — avatar: data URL = new picture, null = remove. */
export function saveAdminAccount(changes) {
  return apiRequest("/admin/account", {
    method: "PUT",
    auth: true,
    body: changes,
  });
}

/** status: "Active" | "Deactivated". The organizer is e-mailed a notice. */
export function setOrganizerStatus(id, { status, reason, notes = "", reportId = "" }) {
  return apiRequest(`/admin/organizers/${encodeURIComponent(id)}/status`, {
    method: "POST",
    auth: true,
    body: { status, reason, notes, report_id: reportId || null },
  });
}

/** status: "Suspended" | "Published" (restore). */
export function setEventStatus(id, { status, reason = "" }) {
  return apiRequest(`/admin/events/${encodeURIComponent(id)}/status`, {
    method: "POST",
    auth: true,
    body: { status, reason },
  });
}

/** status: "Under review" | "Resolved" | "Dismissed". */
export function reviewReport(recordId, { status, notes = "", resolution = "" }) {
  return apiRequest(`/admin/reports/${encodeURIComponent(recordId)}/review`, {
    method: "POST",
    auth: true,
    body: { status, notes, resolution },
  });
}

export function saveAdminSettings(settings) {
  return apiRequest("/admin/settings", {
    method: "PUT",
    auth: true,
    body: settings,
  });
}

/**
 * Organizer (re)activations as the account activity feed of the
 * dashboard and the notification panel.
 */
export function accountActivitiesFrom(auditLogs) {
  return auditLogs
    .filter((log) => log.type === "deactivated" || log.type === "reactivated")
    .map((log) => ({
      id: log.id,
      organizerId: log.organizerId,
      organizerName: log.target,
      type: log.type,
      createdAt: log.date,
      reason: log.decisionReason || log.reason,
      notes: log.notes,
    }));
}
