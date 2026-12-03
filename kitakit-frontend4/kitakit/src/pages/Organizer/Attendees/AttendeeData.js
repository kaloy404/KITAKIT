import { apiRequest } from "../../../lib/api";


// ============================================================
// API ENDPOINTS
// ============================================================

const eventPath = (id) =>
  `/organizer/events/${encodeURIComponent(id)}`;

const registrationPath = (row) =>
  `${eventPath(row.eventId)}/registrations/${encodeURIComponent(row.id)}`;


// ============================================================
// HELPERS
// ============================================================

const titleCase = (value) => {
  const text = String(value || "");

  return text
    ? text[0].toUpperCase() + text.slice(1).toLowerCase()
    : "Unknown";
};


// ============================================================
// EVENT DATA MAPPING
// ============================================================

export function toAttendeeEvent(event) {
  return {
    id: String(event.id),

    name:
      event.name ||
      event.title ||
      "Untitled event",

    type: event.type || "Free",

    fee: Number(event.payment?.amount || 0),

    passLabel:
      event.digitalPass?.label || "Event Pass",

    registered: Number(event.registered || 0),

    confirmed: Number(event.confirmed || 0),
  };
}


// ============================================================
// ATTENDEE DATA MAPPING
// ============================================================

function toRecord(row, event, detail = null) {
  const latestPayment = detail?.payments?.[0];

  const status = titleCase(row.status);

  const payment =
    event.type === "Free"
      ? "Not required"
      : titleCase(
          latestPayment?.status ||
          row.payment_status ||
          "unpaid"
        );

  const passStatus =
    status === "Cancelled"
      ? "Revoked"
      : status !== "Confirmed"
        ? "Not issued"
        : detail
          ? detail.pass
            ? "Issued"
            : "Available"
          : "Available";

  const lastEmail = detail?.emails?.find(
    (email) => email.type === "virtual_id"
  );

  return {
    id: String(row.id),

    code:
      row.registration_code ||
      String(row.id),

    eventId: event.id,

    name:
      row.full_name ||
      [row.first_name, row.last_name]
        .filter(Boolean)
        .join(" ") ||
      "Unnamed participant",

    email: row.email || "",

    status,

    payment,

    passStatus,

    registeredAt: row.created_at,

    paymentId: latestPayment?.id ?? null,

    paymentReference:
      latestPayment?.reference_number || "",

    hasPaymentProof: Boolean(
      latestPayment?.proof_path
    ),

    reason:
      row.cancellation_reason ||
      latestPayment?.remarks ||
      "",

    delivery: lastEmail
      ? titleCase(lastEmail.status)
      : "Not recorded",
  };
}


// ============================================================
// FETCH ATTENDEES FROM DATABASE
// ============================================================

export async function loadAttendees(events, signal) {
  const result = [];

  // apiRequest returns the data without pagination metadata.
  // Fetch every page of registrations.

  for (const event of events) {
    for (let page = 1; ; page++) {
      const rows = await apiRequest(
        `${eventPath(event.id)}/registrations?page=${page}&per_page=100`,
        {
          auth: true,
          signal,
        }
      );

      if (!Array.isArray(rows)) {
        throw new Error(
          "Unexpected registration response."
        );
      }

      result.push(
        ...rows.map((row) => toRecord(row, event))
      );

      if (rows.length < 100) {
        break;
      }
    }
  }

  return result.sort((a, b) =>
    String(b.registeredAt || "").localeCompare(
      String(a.registeredAt || "")
    )
  );
}


// ============================================================
// FETCH INDIVIDUAL ATTENDEE DETAILS
// ============================================================

export async function loadAttendeeDetail(
  row,
  event,
  signal
) {
  const detail = await apiRequest(
    registrationPath(row),
    {
      auth: true,
      signal,
    }
  );

  if (!detail?.registration || !detail?.participant) {
    throw new Error(
      "Participant record unavailable."
    );
  }

  return toRecord(
    {
      ...detail.participant,
      ...detail.registration,

      full_name: detail.participant.full_name,
    },
    event,
    detail
  );
}


// ============================================================
// ATTENDEE ACTIONS
// ============================================================

export async function performAttendeeAction(
  action,
  row,
  reason = ""
) {
  const options = {
    method: "POST",
    auth: true,
  };


  // APPROVE OR REJECT PAYMENT

  if (
    action === "approve" ||
    action === "reject"
  ) {
    if (!row.paymentId) {
      throw new Error(
        "No payment submission was found."
      );
    }

    const endpoint =
      action === "approve"
        ? "verify"
        : "reject";

    return apiRequest(
      `${eventPath(row.eventId)}/payments/${encodeURIComponent(row.paymentId)}/${endpoint}`,
      {
        ...options,

        body: {
          remarks: reason,
        },
      }
    );
  }


  // CANCEL REGISTRATION

  if (action === "cancel") {
    return apiRequest(
      `${registrationPath(row)}/cancel`,
      {
        ...options,

        body: {
          reason,
        },
      }
    );
  }


  // RESEND EVENT PASS

  if (action === "resend") {
    const result = await apiRequest(
      `${registrationPath(row)}/resend`,
      options
    );

    if (result?.status !== "sent") {
      throw new Error(
        `Email was not sent: ${
          result?.error_message ||
          result?.status ||
          "unknown status"
        }`
      );
    }

    return result;
  }

  throw new Error("Unsupported action.");
}


// ============================================================
// LOAD PAYMENT PROOF
// ============================================================

export function loadPaymentProof(row) {
  if (!row.paymentId) {
    throw new Error(
      "No payment submission found."
    );
  }

  return apiRequest(
    `${eventPath(row.eventId)}/payments/${encodeURIComponent(row.paymentId)}/proof`,
    {
      auth: true,
      asBlob: true,
    }
  );
}


// ============================================================
// LOAD DIGITAL EVENT PASS
// ============================================================

export function loadPass(row) {
  return apiRequest(
    `${registrationPath(row)}/pass`,
    {
      auth: true,
      asBlob: true,
    }
  );
}


// ============================================================
// CURRENCY FORMATTER
// ============================================================

export const money = (amount) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
  }).format(amount);


// ============================================================
// DATE FORMATTER
// ============================================================

export function dateLabel(value) {
  if (!value) {
    return "—";
  }

  const normalized = String(value).replace(
    " ",
    "T"
  );

  const date = new Date(
    /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized)
      ? normalized
      : `${normalized}+08:00`
  );

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeZone: "Asia/Manila",
  }).format(date);
}