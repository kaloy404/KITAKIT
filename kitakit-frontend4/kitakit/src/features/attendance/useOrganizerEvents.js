import { useMemo } from "react";

import { apiRequest } from "../../lib/api";

import {
  useWorkspace,
  upsertEvent,
  refreshWorkspace,
} from "./attendanceStore";

/*
 * Organizer events, saved in the KITAKIT backend.
 *
 * The event wizard's payload (CreateEvent buildPayload) is sent as-is;
 * the backend maps it to its tables and returns the event in the same
 * shape the Dashboard, Events and Create Event pages read.
 */

function toISO(value) {
  if (!value) return null;

  // The event wizard uses Philippine local time.
  const date = new Date(`${value}+08:00`);

  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid event date or time.");
  }

  return date.toISOString();
}

// Statuses the backend may report for an event that is live.
const LIVE_STATUSES = ["published", "ongoing"];

async function saveEvent(payload, status, { live = false } = {}) {
  const name = String(payload.name || "").trim();

  if (!name) {
    throw new Error("An event name is required.");
  }

  if (status === "Published" && live) {
    // Editing an event that is already published (it may be running):
    // the backend checks dates against the live event.
    const startsAt =
      payload.startDate && payload.startTime
        ? toISO(`${payload.startDate}T${payload.startTime}`)
        : null;

    const endsAt =
      payload.endDate && payload.endTime
        ? toISO(`${payload.endDate}T${payload.endTime}`)
        : null;

    if (!startsAt || !endsAt || Date.parse(endsAt) <= Date.parse(startsAt)) {
      throw new Error("Check the event start and end date and time.");
    }

    if (
      !Number.isInteger(Number(payload.capacity)) ||
      Number(payload.capacity) < 1
    ) {
      throw new Error("Enter a valid participant capacity.");
    }
  } else if (status === "Published") {
    if (payload.type === "Paid") {
      throw new Error(
        "Paid events can be saved as drafts. Publishing them needs payment proof and verification screens, which this app does not have yet."
      );
    }

    const startsAt =
      payload.startDate && payload.startTime
        ? toISO(`${payload.startDate}T${payload.startTime}`)
        : null;

    const endsAt =
      payload.endDate && payload.endTime
        ? toISO(`${payload.endDate}T${payload.endTime}`)
        : null;

    const deadline = toISO(payload.registrationDeadline);

    if (
      !startsAt ||
      !endsAt ||
      !deadline ||
      Date.parse(startsAt) <= Date.now() ||
      Date.parse(endsAt) <= Date.parse(startsAt) ||
      Date.parse(deadline) <= Date.now() ||
      Date.parse(deadline) > Date.parse(startsAt)
    ) {
      throw new Error(
        "Check the event dates and future registration deadline."
      );
    }

    if (
      !Number.isInteger(Number(payload.capacity)) ||
      Number(payload.capacity) < 1
    ) {
      throw new Error("Enter a valid participant capacity.");
    }
  }

  const existingId =
    payload.id != null && /^\d+$/.test(String(payload.id))
      ? String(payload.id)
      : null;

  const event = await apiRequest(
    existingId ? `/app/events/${existingId}` : "/app/events",
    {
      method: existingId ? "PUT" : "POST",
      auth: true,
      body: { event: { ...payload, name }, status },
    }
  );

  const savedStatus = String(event?.status).toLowerCase();

  if (
  !event ||
  !/^[1-9]\d*$/.test(String(event.id)) ||
  (status === "Published"
    ? !LIVE_STATUSES.includes(savedStatus)
    : savedStatus !== status.toLowerCase())
) {
  throw new Error(
    "The server did not confirm the save. Check your Events list before retrying."
  );
}

// Finish any earlier workspace request before inserting
// the newly saved event into the frontend state.
await refreshWorkspace();

upsertEvent(event);

return event;
}

export function saveOrganizerDraft(payload) {
  return saveEvent(payload, "Draft");
}

export function publishOrganizerEvent(payload) {
  return saveEvent(payload, "Published");
}

/**
 * Saves changes to an event that is already published.
 * It stays published; participants see the changes right away.
 */
export function updatePublishedEvent(payload) {
  return saveEvent(payload, "Published", { live: true });
}

/**
 * Cancels an event and e-mails everyone who registered.
 */
export async function cancelOrganizerEvent(event) {
  await apiRequest(
    `/organizer/events/${encodeURIComponent(event.id)}/cancel`,
    {
      method: "POST",
      auth: true,
      body: {
        reason: "This event has been cancelled by the organizer.",
        notify: true,
      },
    }
  );

  await refreshWorkspace();
}

/**
 * AI caption for the Event Promotion studio.
 * Resolves with { caption }.
 */
export function generatePromotion({
  eventId,
  purpose,
  instructions,
  currentCaption,
}) {
  return apiRequest(
    `/app/events/${encodeURIComponent(eventId)}/promotion/generate`,
    {
      method: "POST",
      auth: true,
      body: { purpose, instructions, currentCaption },
    }
  );
}

/**
 * Posts an approved caption to the organizer's connected Facebook Page
 * (or the backend's n8n workflow). Resolves with { status: "published" | "publishing" }.
 */
export function publishPromotion({
  eventId,
  caption,
  poster,
  approved,
}) {
  // A replacement selected in AIStudio is a Base64 data URL.
  const replacementPoster =
    typeof poster === "string" &&
    poster.startsWith("data:image/")
      ? poster
      : null;

  return apiRequest(
    `/app/events/${encodeURIComponent(eventId)}/promotion/publish`,
    {
      method: "POST",
      auth: true,
      body: {
        caption,
        approved: approved === true,

        // Omit this when using the original event poster.
        ...(replacementPoster
          ? { poster: replacementPoster }
          : {}),
      },
    }
  );
}

export function useOrganizerEvents() {
  const workspace = useWorkspace();

  const {
    events,
    participants,
    error: storageError,
    organizer,
    features,
    loaded,
  } = workspace;

  // ==========================================================
  // ATTENDANCE RECORDS
  // ==========================================================

  const attendanceRecords = useMemo(
    () =>
      participants
        .filter((person) => person.checkedInAt)
        .map((person) => ({
          ...person,

          participantId: person.id,

          participantName: person.fullName,

          status: "present",

          source: person.source || "Kiosk",
        })),
    [participants]
  );

  // ==========================================================
  // SHARED ORGANIZER DATA
  // ==========================================================

  return {
    events,

    attendanceRecords,

    eventsLoading: !loaded && !storageError,

    storageError,

    organizer,

    features: features || {},
  };
}
