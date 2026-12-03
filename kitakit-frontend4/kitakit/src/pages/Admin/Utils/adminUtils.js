export function getInitials(name, fallback = "") {
  return String(name || "").trim().split(/\s+/).filter(Boolean)
    .slice(0, 2).map(part => part[0].toUpperCase()).join("") || fallback;
}

export function createActivityId() {
  return globalThis.crypto?.randomUUID?.() || `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function formatDate(value) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value || "") ? `${value}T12:00:00` : value || "");
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function getInitialTheme() {
  try {
    const saved = localStorage.getItem("kitakit-organizer-theme");

    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch {
    // Continue without saved preferences.
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}
