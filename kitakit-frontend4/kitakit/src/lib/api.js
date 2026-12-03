/**
 * KITAKIT backend connection.
 *
 * The API address comes from VITE_API_URL (see .env). Default "/api": the app calls its
 * own address and the Vite dev server forwards /api to the backend (VITE_BACKEND_URL).
 *
 * Every response from the backend looks like { status, message, data, errors? }.
 * apiRequest() returns `data` and throws an Error whose message is ready to show
 * on screen (the first field error, or the backend's message).
 */

const API_URL = String(
  import.meta.env.VITE_API_URL || "/api"
).replace(/\/+$/, "");

// Through the dev-server proxy, image and download links the backend returns
// (http://localhost:8080/api/...) are served from the app's own address instead,
// so they also load on phones opening the app via the LAN address.
const SAME_ORIGIN_API = API_URL.startsWith("/");

const LOCAL_BACKEND_URL =
  /^https?:\/\/(?:localhost|127(?:\.\d{1,3}){3}|\[::1\]|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(?::\d+)?(\/api\/.*)$/i;

function localizeUrls(value) {
  if (!SAME_ORIGIN_API || value == null) return value;

  if (typeof value === "string") {
    const match = LOCAL_BACKEND_URL.exec(value);
    return match ? match[1] : value;
  }

  if (Array.isArray(value)) return value.map(localizeUrls);

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, localizeUrls(item)])
    );
  }

  return value;
}

const SESSION_KEY = "kitakit.session";

export const AUTH_REQUIRED_EVENT = "kitakit:auth-required";
export const SESSION_CHANGED_EVENT = "kitakit:session-changed";

// ============================================================
// SESSION (bearer token of an organizer or the administrator)
// ============================================================

export function getSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    return session && typeof session.token === "string" ? session : null;
  } catch {
    return null;
  }
}

export function hasSession() {
  return Boolean(getSession()?.token);
}

/** "admin" or "organizer" (sessions saved before admins could sign in are organizers). */
export function getSessionType() {
  const session = getSession();

  if (!session) return null;

  return session.type === "admin" ? "admin" : "organizer";
}

/** Keeps the stored account in step after a profile change. */
export function updateSessionUser(user) {
  const session = getSession();

  if (!session || !user) return;

  saveSession({ ...session, user: { ...session.user, ...user } });
}

function saveSession(data) {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      token: data.token,
      type: data.user_type || data.type || "organizer",
      user: data.user || null,
      savedAt: new Date().toISOString(),
    })
  );

  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage may be unavailable; nothing else to clear.
  }
}

// ============================================================
// REQUESTS
// ============================================================

export async function apiRequest(
  path,
  { method = "GET", body, auth = false, signal, asBlob = false } = {}
) {
  const headers = { Accept: "application/json" };

  if (body !== undefined && !(body instanceof FormData)) {
  headers["Content-Type"] = "application/json";
}
  if (auth) {
    const token = getSession()?.token;
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body:
      body === undefined
    ? undefined
    : body instanceof FormData
      ? body
      : JSON.stringify(body),
      signal,
    });
  } catch (caught) {
    if (caught?.name === "AbortError") throw caught;

    throw new Error(
      "Could not reach the KITAKIT server. Check that the backend is running."
    );
  }

  if (response.ok && asBlob) {
  return response.blob();
}

  let json = null;

  try {
    json = await response.json();
  } catch {
    json = null;
  }

  // The dev-server proxy answers 5xx without a JSON body when the backend is down.
  if (!response.ok && json === null && response.status >= 500) {
    const error = new Error(
      "Could not reach the KITAKIT server. Check that the backend is running (php spark serve)."
    );

    error.status = response.status;
    error.errors = {};

    throw error;
  }

  if (!response.ok) {
    if (response.status === 401 && auth) {
      clearSession();
      window.dispatchEvent(new Event(AUTH_REQUIRED_EVENT));
    }

    const fieldError =
      json?.errors && typeof json.errors === "object"
        ? Object.values(json.errors).find(Boolean)
        : "";

    const error = new Error(
      String(
        fieldError ||
          json?.message ||
          `The server could not complete the request (${response.status}).`
      )
    );

    error.status = response.status;
    error.errors = json?.errors || {};

    throw error;
  }

  return localizeUrls(json?.data ?? null);
}

// ============================================================
// SIGN-IN / SIGN-UP (used by the Login and Register pages)
// They return { success, message } as the pages expect.
// ============================================================

// One sign-in for organizers and the administrator: the server recognises the
// administrator's e-mail and the page then opens the admin workspace.
export async function signIn({ email, password }) {
  try {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: { email, password },
    });

    saveSession(data);

    return {
      success: true,
      redirectTo: data?.user_type === "admin" ? "/admin" : "/organizer",
    };
  } catch (caught) {
    return { success: false, message: caught.message };
  }
}

export async function signOut() {
  try {
    if (hasSession()) {
      await apiRequest("/auth/logout", { method: "POST", auth: true });
    }
  } catch {
    // The token may already be expired; the local session is cleared anyway.
  } finally {
    clearSession();
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  }
}

export async function signUp({ fullName, organization, country, email, password }) {
  try {
    const data = await apiRequest("/auth/organizer/register", {
      method: "POST",
      body: {
        fullName,
        organization,
        email,
        password,
        password_confirmation: password,
        // Explicit profile country; never infer location from device settings.
        country,
      },
    });

    return {
      success: true,
      message: data?.token
        ? "Your account is ready. Sign in to continue."
        : "Account created. An administrator must activate it before you can sign in.",
    };
  } catch (caught) {
    return { success: false, message: caught.message };
  }
}
