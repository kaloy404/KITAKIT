import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import {
  apiRequest,
  hasSession,
  AUTH_REQUIRED_EVENT,
  SESSION_CHANGED_EVENT,
} from "../../lib/api";

/*
 * Organizer workspace data from the KITAKIT backend (GET /api/app/workspace):
 * events, registered participants and their check-in status.
 *
 * Pages read it through useAttendanceData(), exactly as they did when the
 * data lived in localStorage. The last copy is kept in sessionStorage so a
 * page reload shows data immediately while the fresh copy loads.
 */

const CACHE_KEY = "kitakit.workspace.v1";
const REFRESH_INTERVAL = 30000;

const EMPTY_STATE = {
  events: [],
  participants: [],
  organizer: null,
  features: {},
  loaded: false,
  error: "",
};

function readCache() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");

    if (
      cached &&
      Array.isArray(cached.events) &&
      Array.isArray(cached.participants)
    ) {
      return { ...EMPTY_STATE, ...cached, error: "" };
    }
  } catch {
    // Ignore a damaged cache; fresh data is loaded from the server.
  }

  return EMPTY_STATE;
}

function writeCache(next) {
  try {
    sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        events: next.events,
        participants: next.participants,
        organizer: next.organizer,
        features: next.features,
        loaded: next.loaded,
      })
    );
  } catch {
    // The cache is optional.
  }
}

let state = hasSession() ? readCache() : EMPTY_STATE;
const listeners = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  writeCache(state);
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return state;
}

export function resetWorkspace() {
  state = EMPTY_STATE;

  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // Nothing to remove.
  }

  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  window.addEventListener(AUTH_REQUIRED_EVENT, resetWorkspace);
  window.addEventListener(SESSION_CHANGED_EVENT, resetWorkspace);
}

// ============================================================
// LOADING AND REFRESHING
// ============================================================

let pending = null;

export function refreshWorkspace() {
  if (!hasSession()) return Promise.resolve(state);
  if (pending) return pending;

  pending = apiRequest("/app/workspace", { auth: true })
    .then((data) => {
      setState({
        events: Array.isArray(data?.events) ? data.events : [],
        participants: Array.isArray(data?.participants)
          ? data.participants
          : [],
        organizer: data?.organizer || null,
        features: data?.features || {},
        loaded: true,
        error: "",
      });

      return state;
    })
    .catch((caught) => {
      if (caught?.status !== 401) {
        setState({ error: caught.message });
      }

      return state;
    })
    .finally(() => {
      pending = null;
    });

  return pending;
}

// One shared refresh timer while any organizer page is open.
let activeViews = 0;
let timer = null;

function onFocus() {
  refreshWorkspace();
}

function startSync() {
  activeViews += 1;

  if (activeViews > 1) return;

  refreshWorkspace();
  timer = window.setInterval(refreshWorkspace, REFRESH_INTERVAL);
  window.addEventListener("focus", onFocus);
}

function stopSync() {
  activeViews = Math.max(0, activeViews - 1);

  if (activeViews > 0) return;

  window.clearInterval(timer);
  timer = null;
  window.removeEventListener("focus", onFocus);
}

export function useWorkspace() {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot
  );

  useEffect(() => {
    startSync();
    return stopSync;
  }, []);

  return snapshot;
}

export function upsertEvent(event) {
  if (!event || event.id == null) return;

  const events = state.events.some((item) => item.id === event.id)
    ? state.events.map((item) => (item.id === event.id ? event : item))
    : [event, ...state.events];

  setState({ events });
}

function upsertParticipant(participant) {
  if (!participant || participant.id == null) return;

  const participants = state.participants.some(
    (item) => item.id === participant.id
  )
    ? state.participants.map((item) =>
        item.id === participant.id ? participant : item
      )
    : [participant, ...state.participants];

  setState({ participants });
}

// ============================================================
// ORGANIZER PAGES (Attendance, Kiosk)
// ============================================================

export function useAttendanceData() {
  const snapshot = useWorkspace();

  return useMemo(
    () => ({
      events: snapshot.events,
      participants: snapshot.participants,
      storageError: snapshot.error,
    }),
    [snapshot]
  );
}

// ============================================================
// PUBLIC REGISTRATION PAGE
// ============================================================

/**
 * Loads one published event for /events/:eventId/register.
 * Returns the same shape as useAttendanceData() plus `loading`.
 */
export function usePublicRegistrationEvent(eventId) {
  const [result, setResult] = useState({
    key: null,
    event: null,
    error: "",
  });

  useEffect(() => {
    const controller = new AbortController();

    apiRequest(
      `/app/public/events/${encodeURIComponent(eventId || "")}`,
      { signal: controller.signal }
    )
      .then((event) =>
        setResult({ key: eventId, event, error: "" })
      )
      .catch((caught) => {
        if (caught?.name === "AbortError") return;

        setResult({ key: eventId, event: null, error: caught.message });
      });

    return () => controller.abort();
  }, [eventId]);

  const loading = result.key !== eventId;

  return {
    events: !loading && result.event ? [result.event] : [],
    participants: [],
    storageError: loading ? "" : result.error,
    loading,
  };
}

export function registrationPath(eventId) {
  return `/events/${encodeURIComponent(eventId)}/register`;
}

export function registrationUrl(eventId) {
  return new URL(
    registrationPath(eventId),
    window.location.origin
  ).href;
}

export function getRegistrationIssue(event) {
  if (!event) return "This event could not be found.";

  if (event.type === "Paid") {
    return "Online registration for paid events is not available yet. Please contact the organizer.";
  }

  if (event.registrationIssue) return event.registrationIssue;

  if (!event.registrationOpen) {
    return "Registration is currently closed.";
  }

  return "";
}

/**
 * Registers a participant (POST /api/app/public/events/{id}/register).
 * Resolves with the participant, including the attendance QR token.
 */
export async function registerParticipant(eventId, values) {
  const fullName = String(values.fullName || "").trim();
  const email = String(values.email || "").trim().toLowerCase();
  const organization = String(values.organization || "").trim();

  if (fullName.length < 2 || fullName.length > 100) {
    throw new Error("Enter a name between 2 and 100 characters.");
  }

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error("Enter a valid email address.");
  }

  return apiRequest(
    `/app/public/events/${encodeURIComponent(eventId)}/register`,
    {
      method: "POST",
      body: {
        fullName,
        email,
        organization,
        answers: values.answers || {},
      },
    }
  );
}

export function attendanceStatus(person) {
  if (person.checkedOutAt) return "out";
  if (person.checkedInAt) return "in";
  return "pending";
}

export const STATUS_LABELS = {
  pending: "Not checked in",
  in: "Checked in",
  out: "Checked out",
};

export function participantQrValue(person) {
  // No participant name or email is embedded in the QR.
  return `KITAKIT:PASS:${person.attendanceToken}`;
}

/**
 * Records a kiosk scan (POST /api/app/events/{id}/scan).
 * Accepts the pass QR ("KITAKIT:PASS:...") or a typed registration code.
 * action must be "in" or "out".
 */
export async function recordKioskScan(eventId, scannedValue, action) {
  if (!["in", "out"].includes(action)) {
    throw new Error("Select check-in or check-out.");
  }

  const code = String(scannedValue || "").trim();

  if (!code) {
    throw new Error("Scan a participant attendance QR or enter a registration code.");
  }

  if (!eventId) {
    throw new Error("Select a valid event.");
  }

  const result = await apiRequest(
    `/app/events/${encodeURIComponent(eventId)}/scan`,
    {
      method: "POST",
      auth: true,
      body: { code, action },
    }
  );

  upsertParticipant(result.participant);
  refreshWorkspace();

  return result;
}

export function formatEventTime(value, timeZone = "Asia/Manila") {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  try {
    return new Intl.DateTimeFormat("en-PH", {
      timeZone,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}
