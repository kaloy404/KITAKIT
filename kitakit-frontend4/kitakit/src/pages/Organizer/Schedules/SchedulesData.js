
import {
  CalendarDays,
  Ticket,
  ScanLine,
} from "lucide-react";

// ============================================================
// SCHEDULE CONFIGURATION
// ============================================================

export const windows = [
  {
    title: "Event duration",
    icon: CalendarDays,
    fields: [
      ["start", "Event starts"],
      ["end", "Event ends"],
    ],
  },
  {
    title: "Registration deadline",
    icon: Ticket,
    fields: [
      ["registrationClose", "Registration closes"],
    ],
  },
  {
    title: "Attendance check-in",
    icon: ScanLine,
    fields: [
      ["checkInOpen", "Check-in opens"],
      ["checkInClose", "Check-in closes"],
    ],
  },
];

// ============================================================
// DATE UTILITIES
// ============================================================

function normalizeDateTime(value) {
  if (!value) return "";

  return String(value)
    .replace(" ", "T")
    .slice(0, 16);
}

function combineDateTime(date, time) {
  if (!date || !time) return "";

  return `${String(date).slice(0, 10)}T${String(time).slice(0, 5)}`;
}

export function createId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function display(value) {
  if (!value) return "Not configured";

  const normalized = normalizeDateTime(value);

  const date = new Date(`${normalized}:00+08:00`);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Manila",
  }).format(date);
}

// ============================================================
// CREATE EVENT → SCHEDULE
// ============================================================

export function toSchedule(event) {
  if (!event) return null;

  return {
    id: event.id,

    name: event.name || "Untitled event",

    status: event.status,

    start: combineDateTime(
      event.startDate,
      event.startTime
    ),

    end: combineDateTime(
      event.endDate,
      event.endTime
    ),

    registrationClose: normalizeDateTime(
      event.registrationDeadline
    ),

    checkInOpen: normalizeDateTime(
      event.attendance?.checkInStart
    ),

    checkInClose: normalizeDateTime(
      event.attendance?.checkInEnd
    ),

    sessions: (event.sessions || [])
      .map((session) => ({
        ...session,

        id: session.id,

        title: session.name || "",

        speaker: session.speaker || "",

        start: normalizeDateTime(session.start),

        end: normalizeDateTime(session.end),
      }))
      .sort((a, b) =>
        a.start.localeCompare(b.start)
      ),
  };
}

// ============================================================
// SCHEDULE → CREATE EVENT STRUCTURE
// ============================================================

export function toEventPatch(schedule) {
  return {
    date: schedule.start.slice(0, 10),

    startDate: schedule.start.slice(0, 10),

    startTime: schedule.start.slice(11, 16),

    endDate: schedule.end.slice(0, 10),

    endTime: schedule.end.slice(11, 16),

    timeZone: "Asia/Manila",

    registrationDeadline:
      schedule.registrationClose,

    sessions: schedule.sessions
      .map(({ title, ...session }) => ({
        ...session,

        name: title.trim(),

        speaker: session.speaker?.trim() || "",
      }))
      .sort((a, b) =>
        a.start.localeCompare(b.start)
      ),

    attendance: {
      checkInStart: schedule.checkInOpen,

      checkInEnd: schedule.checkInClose,
    },
  };
}

// ============================================================
// SCHEDULE VALIDATION
// ============================================================

function validDateTime(value) {
  return (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || "") &&
    Number.isFinite(
      new Date(`${value}:00+08:00`).getTime()
    )
  );
}

export function validate(schedule) {
  if (!schedule) {
    return "Select an event first.";
  }

  const {
    start,
    end,
    registrationClose,
    checkInOpen,
    checkInClose,
    sessions,
  } = schedule;

  if (!validDateTime(start) || !validDateTime(end)) {
    return "Configure a valid event start and end.";
  }

  if (end <= start) {
    return "The event must end after it starts.";
  }

  if (!validDateTime(registrationClose)) {
    return "Configure the registration deadline.";
  }

  if (registrationClose > start) {
    return "Registration must close before or at the event start.";
  }

  if (
    !validDateTime(checkInOpen) ||
    !validDateTime(checkInClose)
  ) {
    return "Configure the attendance check-in window.";
  }

  if (checkInClose <= checkInOpen) {
    return "Check-in must close after it opens.";
  }

  if (checkInClose > end) {
    return "Check-in cannot close after the event ends.";
  }

  if (!sessions.length) {
    return "Add at least one program session.";
  }

  for (const session of sessions) {
    if (!session.title?.trim()) {
      return "Every session must have a title.";
    }

    if (
      !validDateTime(session.start) ||
      !validDateTime(session.end)
    ) {
      return `Configure the schedule for "${session.title}".`;
    }

    if (session.end <= session.start) {
      return `"${session.title}" must end after it starts.`;
    }

    if (
      session.start < start ||
      session.end > end
    ) {
      return `"${session.title}" must be within the event duration.`;
    }
  }

  return "";
}