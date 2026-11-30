import {
  useId,
  useMemo,
  useState,
  useEffect,
} from "react";

import { useOutletContext } from "react-router-dom";

import {
  motion,
  useReducedMotion,
} from "framer-motion";

import {
  UsersRound,
  UserCheck,
  Ticket,
  ClipboardCheck,
  Wallet,
  Download,
  ArrowUpRight,
  ArrowRight,
  Plus,
  CalendarDays,
  CalendarClock,
  ScanLine,
  Award,
  Megaphone,
  MessageSquare,
  Search,
  ChartNoAxesCombined,
  FilePenLine,
  CircleCheck,
  CircleX,
  Radio,
  Clock3,
  MapPin,
  ChevronRight,
  ListChecks,
  Sparkles,
  Inbox,
} from "lucide-react";

import MetricCard from "./Components/MetricCard";

import {
  activityDays,
  formatNumber,
  formatMoney,
  formatDate,
} from "../Data/mockEvents";

import "./Dashboard.css";


/* ==========================================================
   KITAKIT — ORGANIZER DASHBOARD
   Configuration
========================================================== */

const EASE = [0.22, 1, 0.36, 1];

const EMPTY_EVENTS = [];

const EVENT_STATUSES = [
  {
    key: "draft",
    label: "Draft",
    icon: FilePenLine,
    tone: "neutral",
  },
  {
    key: "upcoming",
    label: "Upcoming",
    icon: CalendarClock,
    tone: "orange",
  },
  {
    key: "ongoing",
    label: "Ongoing",
    icon: Radio,
    tone: "blue",
  },
  {
    key: "completed",
    label: "Completed",
    icon: CircleCheck,
    tone: "green",
  },
  {
    key: "cancelled",
    label: "Cancelled",
    icon: CircleX,
    tone: "red",
  },
];

const QUICK_ACTIONS = [
  {
    title: "Activate kiosk",
    description: "Launch QR attendance",
    icon: ScanLine,
    feature: "Kiosk Mode",
  },
  {
    title: "Digital passes",
    description: "Manage participant IDs",
    icon: Ticket,
    feature: "Digital Passes",
  },
  {
    title: "Certificates",
    description: "Issue event recognition",
    icon: Award,
    feature: "Certificates",
  },
  {
    title: "Social publishing",
    description: "Prepare event announcements",
    icon: Megaphone,
    feature: "Social Publishing",
  },
  {
    title: "Evaluations",
    description: "Manage participant feedback",
    icon: MessageSquare,
    feature: "Evaluations",
  },
  {
    title: "Participants",
    description: "Review event registrations",
    icon: UsersRound,
    feature: "Participants",
  },
];


/* ==========================================================
   UTILITY FUNCTIONS
========================================================== */

function safeNumber(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? Math.max(0, number)
    : 0;
}

function normalizeText(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function normalizeStatus(status) {
  const value = normalizeText(status);

  const aliases = {
    canceled: "cancelled",
    active: "ongoing",
    live: "ongoing",
    "in progress": "ongoing",
    in_progress: "ongoing",
  };

  return aliases[value] || value || "unknown";
}

function calculatePercentage(value, total) {
  const amount = safeNumber(value);
  const maximum = safeNumber(total);

  if (!maximum) return 0;

  return Math.min(
    100,
    Math.max(0, (amount / maximum) * 100)
  );
}

function safeDate(value) {
  if (!value) return "Date not set";

  try {
    if (Number.isNaN(new Date(value).getTime())) {
      return "Invalid date";
    }

    return formatDate(value);
  } catch {
    return "Date not set";
  }
}

function getLocalDateKey(value = new Date()) {
  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return value;
  }

  if (value == null || value === "") {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getDateParts(value) {
  if (!value) {
    return {
      day: "—",
      month: "TBD",
    };
  }

  const date = new Date(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00`
      : value
  );

  if (Number.isNaN(date.getTime())) {
    return {
      day: "—",
      month: "TBD",
    };
  }

  return {
    day: String(date.getDate()).padStart(2, "0"),

    month: date
      .toLocaleDateString("en-US", {
        month: "short",
      })
      .toUpperCase(),
  };
}

function getInitials(name) {
  return (
    String(name || "Participant")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) =>
        word.charAt(0).toUpperCase()
      )
      .join("") || "P"
  );
}

function formatCheckInTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleTimeString("en-PH", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatRelativeTime(value, now) {
  if (!value) return "Time unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Time unavailable";
  }

  const elapsed =
    now.getTime() - date.getTime();

  if (elapsed < 0) {
    return "Check timestamp";
  }

  const minutes = Math.floor(
    elapsed / 60000
  );

  if (minutes < 1) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  }

  return date.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}


/* ==========================================================
   CSV REPORT EXPORT
========================================================== */

function escapeCSV(value) {
  let text = String(value ?? "");

  // Protect against spreadsheet formula injection.
  if (/^[\s]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replaceAll('"', '""')}"`;
}

function downloadCSV(filename, rows) {
  const csv = rows
    .map((row) =>
      row.map(escapeCSV).join(",")
    )
    .join("\r\n");

  const blob = new Blob(
    ["\uFEFF", csv],
    {
      type: "text/csv;charset=utf-8;",
    }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}


/* ==========================================================
   REUSABLE SECTION HEADING
========================================================== */

function SectionHeading({
  title,
  description,
  children,
}) {
  return (
    <div className="org-section-heading">

      <div>

        <h2>{title}</h2>

        {description && (
          <p>{description}</p>
        )}

      </div>

      {children}

    </div>
  );
}


/* ==========================================================
   REUSABLE EMPTY STATE
========================================================== */

function EmptyState({
  title = "Nothing to display",
  description = "New information will appear here.",
  icon: Icon = Inbox,
}) {
  return (
    <div className="org-empty org-empty-compact">

      <div className="org-empty-icon">

        <Icon
          size={24}
          strokeWidth={1.5}
          aria-hidden="true"
        />

      </div>

      <h3>{title}</h3>

      <p>{description}</p>

    </div>
  );
}


/* ==========================================================
   REUSABLE TEXT ACTION
========================================================== */

function TextAction({
  children,
  onClick,
}) {
  return (
    <button
      type="button"
      className="org-text-button"
      onClick={onClick}
    >

      {children}

      <ArrowUpRight
        size={15}
        strokeWidth={1.8}
        aria-hidden="true"
      />

    </button>
  );
}


/* ==========================================================
   COMPACT ORGANIZER WELCOME BANNER
========================================================== */

function OrganizerWelcome({
  organizerName,
  onCreateEvent,
  onFeature,
}) {
  const reduceMotion = useReducedMotion();

  const dateLabel = new Date().toLocaleDateString(
    "en-PH",
    {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }
  );

  return (
    <section className="org-command-banner">

      <div
        className="org-command-decoration"
        aria-hidden="true"
      />

      <div className="org-command-content">

        <div className="org-command-eyebrow">

          <Sparkles
            size={15}
            aria-hidden="true"
          />

          Your event workspace

        </div>

        <h1>

          Welcome back,

          <span>
            {" "}
            {organizerName || "Organizer"}.
          </span>

        </h1>

        <p>
          Plan with confidence, manage with ease,
          and make every event count.
        </p>

        <div className="org-command-actions">

          <button
            type="button"
            className="org-command-primary"
            onClick={onCreateEvent}
          >

            <Plus
              size={17}
              aria-hidden="true"
            />

            Create event

          </button>

          <button
            type="button"
            className="org-command-secondary"
            onClick={() =>
              onFeature?.("My Events")
            }
          >

            View events

            <ArrowUpRight
              size={15}
              aria-hidden="true"
            />

          </button>

        </div>

        <span className="org-command-date">

          <CalendarDays
            size={14}
            aria-hidden="true"
          />

          {dateLabel}

        </span>

      </div>

      <div className="org-command-visual">

        <div
          className="org-command-glow"
          aria-hidden="true"
        />

        <motion.img
          src="/hero-artwork.png"
          alt=""
          className="org-command-artwork"
          draggable={false}
          animate={
            reduceMotion
              ? undefined
              : {
                  y: [0, -5, 0],
                }
          }
          transition={{
            duration: 7,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />

      </div>

    </section>
  );
}


/* ==========================================================
   DASHBOARD TOOLBAR
========================================================== */

function DashboardToolbar({
  events,
  eventFilter,
  onFilterChange,
  onExport,
  canExport,
}) {
  return (
    <div className="org-overview-toolbar">

      <div className="org-toolbar-heading">

        <h2>Performance snapshot</h2>

        <p>
          Monitor your events and participant activity.
        </p>

      </div>

      <div className="org-toolbar-actions">

        <select
          className="org-select"
          aria-label="Filter dashboard by event"
          value={eventFilter}
          onChange={(event) =>
            onFilterChange(event.target.value)
          }
        >

          <option value="all">
            All events
          </option>

          {events.map((event) => (

            <option
              key={event.id}
              value={String(event.id)}
            >

              {event.name || "Untitled event"}

            </option>

          ))}

        </select>

        <button
          type="button"
          className="org-secondary-button"
          disabled={!canExport}
          onClick={onExport}
        >

          <Download
            size={16}
            aria-hidden="true"
          />

          Export report

        </button>

      </div>

    </div>
  );
}


/* ==========================================================
   COMPACT EVENT STATUS OVERVIEW
========================================================== */

function EventOverview({
  events,
  onFeature,
}) {
  const reduceMotion = useReducedMotion();

  const statuses = useMemo(() => {

    const counts = new Map();

    events.forEach((event) => {

      const status = normalizeStatus(
        event.status
      );

      counts.set(
        status,
        (counts.get(status) || 0) + 1
      );

    });

    const result = EVENT_STATUSES.map(
      (status) => ({
        ...status,
        count: counts.get(status.key) || 0,
      })
    );

    const classified = result.reduce(
      (total, status) =>
        total + status.count,
      0
    );

    const unclassified =
      events.length - classified;

    if (unclassified > 0) {

      result.push({
        key: "unclassified",
        label: "Unclassified",
        tone: "neutral",
        count: unclassified,
      });

    }

    return result;

  }, [events]);

  const totalEvents = events.length;

  return (
    <section
      className="org-panel org-compact-event-status"
      aria-label="Event status overview"
    >

      <SectionHeading
        title="Event status overview"
        description="Monitor your event lifecycle."
      >

        <TextAction
          onClick={() =>
            onFeature?.("My Events")
          }
        >

          Manage events

        </TextAction>

      </SectionHeading>

      <div className="org-status-content">

        {/* TOTAL EVENTS */}

        <div className="org-status-total">

          <span className="org-status-total-label">

            Total events

          </span>

          <strong className="org-status-total-value">

            {formatNumber(totalEvents)}

          </strong>

        </div>

        <div
          className="org-status-divider"
          aria-hidden="true"
        />

        {/* STATUS DISTRIBUTION */}

        <div className="org-status-distribution">

          <div
            className="org-status-distribution-track"
            role="img"
            aria-label={
              statuses
                .map(
                  (status) =>
                    `${status.label}: ${status.count}`
                )
                .join(", ")
            }
          >

            {totalEvents > 0 &&
              statuses
                .filter(
                  (status) => status.count > 0
                )
                .map((status) => {

                  const percentage =
                    (status.count / totalEvents) *
                    100;

                  return (
                    <motion.div
                      key={status.key}
                      className={
                        `org-status-distribution-segment ` +
                        `tone-${status.tone}`
                      }
                      initial={
                        reduceMotion
                          ? false
                          : { width: 0 }
                      }
                      animate={{
                        width: `${percentage}%`,
                      }}
                      transition={{
                        duration:
                          reduceMotion ? 0 : 0.65,
                        ease: EASE,
                      }}
                      title={
                        `${status.label}: ` +
                        `${status.count} ` +
                        `(${Math.round(percentage)}%)`
                      }
                    />
                  );
                })}

          </div>

          {/* STATUS LEGEND */}

          <div className="org-status-distribution-legend">

            {statuses.map((status) => (

              <div
                key={status.key}
                className={
                  `org-status-legend-item ` +
                  `tone-${status.tone}`
                }
              >

                <span
                  className="org-status-legend-dot"
                  aria-hidden="true"
                />

                <span className="org-status-legend-label">

                  {status.label}

                </span>

                <strong className="org-status-legend-count">

                  {formatNumber(status.count)}

                </strong>

              </div>

            ))}

          </div>

          {totalEvents === 0 && (

            <p className="org-status-empty-note">

              Event statistics will appear when
              events are created.

            </p>

          )}

        </div>

      </div>

    </section>
  );
}


/* ==========================================================
   ACTION REQUIRED

   Only meaningful tasks requiring organizer intervention.
========================================================== */

function ActionRequired({
  events,
  onFeature,
}) {
  const tasks = useMemo(() => {

    if (events.length === 0) {
      return [];
    }

    const drafts = events.filter(
      (event) =>
        normalizeStatus(event.status) === "draft"
    ).length;

    const getTaskCount = (
      field,
      relevantEvents = events
    ) => {

      if (!relevantEvents.length) {
        return 0;
      }

      const hasCompleteData =
        relevantEvents.every(
          (event) =>
            event[field] != null &&
            Number.isFinite(
              Number(event[field])
            )
        );

      if (!hasCompleteData) {
        return null;
      }

      return relevantEvents.reduce(
        (total, event) =>
          total + safeNumber(event[field]),
        0
      );
    };

    const paidEvents = events.filter(
      (event) =>
        normalizeText(event.type) === "paid" &&
        normalizeStatus(event.status) !==
          "cancelled"
    );

    const completedEvents = events.filter(
      (event) =>
        normalizeStatus(event.status) ===
        "completed"
    );

    const activeEvents = events.filter(
      (event) =>
        !["draft", "cancelled"].includes(
          normalizeStatus(event.status)
        )
    );

    return [
      {
        key: "payments",
        title: "Payment verification",
        description: "Review submitted payments",
        count: getTaskCount(
          "pendingPayments",
          paidEvents
        ),
        icon: Wallet,
        feature: "Payment Verification",
      },
      {
        key: "passes",
        title: "Unissued digital passes",
        description:
          "Review incomplete digital pass issuance",
        count: getTaskCount(
          "pendingDigitalPasses",
          activeEvents
        ),
        icon: Ticket,
        feature: "Digital Passes",
      },
      {
        key: "certificates",
        title: "Certificates to issue",
        description:
          "Review eligible participants",
        count: getTaskCount(
          "pendingCertificates",
          completedEvents
        ),
        icon: Award,
        feature: "Certificates",
      },
      {
        key: "drafts",
        title: "Unpublished drafts",
        description:
          "Continue preparing your events",
        count: drafts,
        icon: FilePenLine,
        feature: "My Events",
      },
    ];

  }, [events]);

  const activeTasks = tasks.filter(
    (task) =>
      task.count !== null &&
      task.count > 0
  );

  const unavailableTasks = tasks.filter(
    (task) => task.count === null
  );

  return (
    <section className="org-panel org-action-panel">

      <SectionHeading
        title="Action required"
        description="Items awaiting your attention."
      >

        <span className="org-panel-icon">

          <ListChecks
            size={19}
            aria-hidden="true"
          />

        </span>

      </SectionHeading>

      <div className="org-action-list">

        {activeTasks.length === 0 ? (

          <EmptyState
            title={
              unavailableTasks.length
                ? "No confirmed pending tasks"
                : "You're all caught up"
            }
            description={
              unavailableTasks.length
                ? "Some operational records are not yet available."
                : "No pending items in the selected events."
            }
            icon={CircleCheck}
          />

        ) : (

          activeTasks.map((task) => {

            const Icon = task.icon;

            return (
              <button
                type="button"
                key={task.key}
                className="org-action-item"
                onClick={() =>
                  onFeature?.(task.feature)
                }
              >

                <div className="org-operation-icon">

                  <Icon
                    size={19}
                    strokeWidth={1.7}
                    aria-hidden="true"
                  />

                </div>

                <div className="org-operation-text">

                  <strong>
                    {task.title}
                  </strong>

                  <small>
                    {task.description}
                  </small>

                </div>

                <span className="org-action-count">

                  {formatNumber(task.count)}

                </span>

                <ChevronRight
                  size={16}
                  className="org-operation-arrow"
                  aria-hidden="true"
                />

              </button>
            );

          })

        )}

      </div>

      {unavailableTasks.length > 0 && (

        <p className="org-data-note">

          Some task counts will appear once
          the relevant records are connected.

        </p>

      )}

    </section>
  );
}


/* ==========================================================
   REGISTRATION ACTIVITY CHART
========================================================== */

function RegistrationChart({ events }) {
  const reduceMotion = useReducedMotion();

  const activity = useMemo(() => {

    return activityDays.map(
      (day, index) => {

        return events.reduce(
          (result, event) => {

            result.registered += safeNumber(
              event.activity?.[index]
            );

            result.confirmed += safeNumber(
              event.confirmedActivity?.[index]
            );

            return result;

          },
          {
            day,
            registered: 0,
            confirmed: 0,
          }
        );

      }
    );

  }, [events]);

  const highest = Math.max(
    0,
    ...activity.flatMap((item) => [
      item.registered,
      item.confirmed,
    ])
  );

  const maxValue = Math.max(
    20,
    Math.ceil(highest / 20) * 20
  );

  const ticks = Array.from(
    { length: 5 },
    (_, index) =>
      maxValue * (1 - index / 4)
  );

  return (
    <section
      className="org-panel org-registration-panel"
      aria-label="Registration activity"
    >

      <SectionHeading
        title="Registration activity"
        description="Registration and confirmation trends"
      >

        <span className="org-period-label">

          <CalendarDays
            size={14}
            aria-hidden="true"
          />

          {activityDays.length} days

        </span>

      </SectionHeading>

      {/* CHART LEGEND */}

      <div className="org-chart-legend">

        <span>

          <i
            className="org-legend-dot orange"
            aria-hidden="true"
          />

          Registered

        </span>

        <span>

          <i
            className="org-legend-dot brown"
            aria-hidden="true"
          />

          Confirmed

        </span>

      </div>

      {/* CHART BODY */}

      <div className="org-chart-layout">

        <div
          className="org-chart-axis"
          aria-hidden="true"
        >

          {ticks.map((tick) => (

            <span key={tick}>

              {formatNumber(tick)}

            </span>

          ))}

        </div>

        <div className="org-chart-main">

          <div className="org-chart-bars">

            <div
              className="org-chart-gridlines"
              aria-hidden="true"
            >

              {ticks.map((tick) => (
                <span key={tick} />
              ))}

            </div>

            {activity.map((item, index) => {

              const transition = {
                duration:
                  reduceMotion ? 0 : 0.75,

                delay:
                  reduceMotion ? 0 : index * 0.045,

                ease: EASE,
              };

              return (
                <div
                  key={`${item.day}-${index}`}
                  className="org-bar-group"
                  tabIndex={0}
                  aria-label={
                    `${item.day}: ` +
                    `${item.registered} registered, ` +
                    `${item.confirmed} confirmed`
                  }
                >

                  <motion.div
                    className="org-bar org-bar-primary"
                    initial={
                      reduceMotion
                        ? false
                        : { height: 0 }
                    }
                    animate={{
                      height:
                        `${calculatePercentage(
                          item.registered,
                          maxValue
                        )}%`,
                    }}
                    transition={transition}
                    aria-hidden="true"
                  />

                  <motion.div
                    className="org-bar org-bar-secondary"
                    initial={
                      reduceMotion
                        ? false
                        : { height: 0 }
                    }
                    animate={{
                      height:
                        `${calculatePercentage(
                          item.confirmed,
                          maxValue
                        )}%`,
                    }}
                    transition={transition}
                    aria-hidden="true"
                  />

                  {/* CHART TOOLTIP */}

                  <div
                    className="org-chart-tooltip"
                    aria-hidden="true"
                  >

                    <strong>
                      {item.day}
                    </strong>

                    <span>

                      Registered:{" "}

                      {formatNumber(
                        item.registered
                      )}

                    </span>

                    <span>

                      Confirmed:{" "}

                      {formatNumber(
                        item.confirmed
                      )}

                    </span>

                  </div>

                </div>
              );
            })}

          </div>

          {/* CHART DAY LABELS */}

          <div
            className="org-chart-days"
            aria-hidden="true"
          >

            {activity.map((item, index) => (

              <span key={`${item.day}-${index}`}>

                {item.day}

              </span>

            ))}

          </div>

        </div>

      </div>

    </section>
  );
}


/* ==========================================================
   PARTICIPANT ATTENDANCE DONUT CHART
========================================================== */

function AttendanceChart({
  confirmed = 0,
  checkedIn = 0,
}) {
  const reduceMotion = useReducedMotion();

  const gradientId = useId();

  const totalConfirmed = safeNumber(confirmed);

  const totalAttended = safeNumber(checkedIn);

  const validData =
    totalAttended <= totalConfirmed;

  const hasData =
    totalConfirmed > 0 && validData;

  const rate = hasData
    ? calculatePercentage(
        totalAttended,
        totalConfirmed
      )
    : 0;

  const noAttendance = Math.max(
    0,
    totalConfirmed - totalAttended
  );

  const radius = 67;

  const circumference =
    2 * Math.PI * radius;

  return (
    <section
      className="org-panel org-attendance-panel"
      aria-label="Participant attendance"
    >

      <SectionHeading
        title="Participant attendance"
        description="Attendance across completed events"
      >

        <span className="org-panel-icon">

          <ChartNoAxesCombined
            size={19}
            aria-hidden="true"
          />

        </span>

      </SectionHeading>

      {/* DONUT CHART */}

      <div className="org-donut-container">

        <svg
          viewBox="0 0 160 160"
          className="org-donut"
          role="img"
          aria-label={
            hasData
              ? `${Math.round(rate)}% attendance rate`
              : "No valid attendance rate available"
          }
        >

          <defs>

            <linearGradient
              id={gradientId}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >

              <stop
                offset="0%"
                stopColor="#ff9b62"
              />

              <stop
                offset="100%"
                stopColor="#ff6023"
              />

            </linearGradient>

          </defs>

          {/* BACKGROUND RING */}

          <circle
            className="org-donut-track"
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="var(--org-chart-track, #e9e4de)"
            strokeWidth="13"
          />

          {/* PROGRESS RING */}

          <motion.circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth="13"
            strokeLinecap="round"
            strokeDasharray={circumference}
            transform="rotate(-90 80 80)"
            initial={
              reduceMotion
                ? false
                : {
                    strokeDashoffset:
                      circumference,
                  }
            }
            animate={{
              strokeDashoffset:
                circumference *
                (1 - rate / 100),

              opacity:
                hasData && rate > 0 ? 1 : 0,
            }}
            transition={{
              duration:
                reduceMotion ? 0 : 0.9,

              ease: EASE,
            }}
          />

        </svg>

        {/* CENTER LABEL */}

        <div
          className="org-donut-center"
          aria-hidden="true"
        >

          <strong>

            {hasData
              ? `${Math.round(rate)}%`
              : "—"}

          </strong>

          <span>
            Attendance rate
          </span>

        </div>

      </div>

      {/* DONUT LEGEND */}

      <div className="org-donut-legend">

        <div>

          <span>

            <i
              className="org-legend-dot orange"
              aria-hidden="true"
            />

            Attended

          </span>

          <strong>

            {formatNumber(totalAttended)}

          </strong>

        </div>

        <div>

          <span>

            <i
              className="org-legend-dot brown"
              aria-hidden="true"
            />

            No recorded attendance

          </span>

          <strong>

            {validData
              ? formatNumber(noAttendance)
              : "—"}

          </strong>

        </div>

        <div className="org-attendance-total">

          <span>
            Confirmed participants
          </span>

          <strong>

            {formatNumber(totalConfirmed)}

          </strong>

        </div>

      </div>

      {!validData && (

        <p className="org-data-note">

          Attendance exceeds confirmed registrations.
          Please review the event records.

        </p>

      )}

    </section>
  );
}


/* ==========================================================
   EVENT STATUS BADGE
========================================================== */

function EventStatus({ status }) {
  const normalized = normalizeStatus(status);

  const label =
    normalized === "unknown"
      ? "Unknown"
      : normalized.charAt(0).toUpperCase() +
        normalized.slice(1);

  return (
    <span
      className={
        `org-status org-status-${
          normalized.replace(
            /[^a-z0-9-]/g,
            "-"
          )
        }`
      }
    >

      <i aria-hidden="true" />

      {label}

    </span>
  );
}


/* ==========================================================
   UPCOMING EVENTS
========================================================== */

function UpcomingEvents({
  events,
  onFeature,
}) {
  const today = getLocalDateKey();

  const upcoming = events
    .filter((event) => {

      const date = getLocalDateKey(
        event.date
      );

      return (
        normalizeStatus(event.status) ===
          "upcoming" &&
        date &&
        date >= today
      );

    })
    .sort((a, b) =>

      getLocalDateKey(a.date).localeCompare(
        getLocalDateKey(b.date)
      )

    )
    .slice(0, 4);

  return (
    <section className="org-panel org-upcoming-panel">

      <SectionHeading
        title="Upcoming events"
        description="Prepare for your next events."
      >

        <TextAction
          onClick={() =>
            onFeature?.("My Events")
          }
        >

          View all

        </TextAction>

      </SectionHeading>

      {upcoming.length === 0 ? (

        <EmptyState
          title="No upcoming events"
          description="Scheduled upcoming events will appear here."
          icon={CalendarDays}
        />

      ) : (

        <div className="org-upcoming-list">

          {upcoming.map((event) => {

            const date = getDateParts(
              event.date
            );

            return (
              <div
                key={event.id}
                className="org-upcoming-item"
              >

                <div className="org-event-date-tile">

                  <strong>
                    {date.day}
                  </strong>

                  <small>
                    {date.month}
                  </small>

                </div>

                <div className="org-upcoming-details">

                  <strong
                    title={event.name}
                  >

                    {event.name ||
                      "Untitled event"}

                  </strong>

                  <span>

                    <MapPin
                      size={12}
                      aria-hidden="true"
                    />

                    {event.venue ||
                      "Venue not set"}

                  </span>

                  <span>

                    <UsersRound
                      size={12}
                      aria-hidden="true"
                    />

                    {formatNumber(
                      safeNumber(
                        event.registered
                      )
                    )}

                    {" registered"}

                  </span>

                </div>

                <button
                  type="button"
                  className="org-operation-link"
                  aria-label="Open event management"
                  onClick={() =>
                    onFeature?.("My Events")
                  }
                >

                  <ChevronRight size={18} />

                </button>

              </div>
            );

          })}

        </div>

      )}

    </section>
  );
}


/* ==========================================================
   LIVE ATTENDANCE ACTIVITY

   Displays actual attendance records supplied
   by OrganizerLayout.
========================================================== */

function LiveAttendanceActivity({
  events = EMPTY_EVENTS,
  attendanceRecords = null,
  isLive = false,
  onFeature,
}) {
  const reduceMotion = useReducedMotion();

  const [now, setNow] = useState(
    () => new Date()
  );


  /* ========================================================
     KEEP RELATIVE TIMESTAMPS UPDATED
  ======================================================== */

  useEffect(() => {

    const timer = window.setInterval(() => {

      setNow(new Date());

    }, 30000);

    return () => {
      window.clearInterval(timer);
    };

  }, []);


  /* ========================================================
     ATTENDANCE DATA AVAILABILITY
  ======================================================== */

  const hasAttendanceData =
    Array.isArray(attendanceRecords);


  /* ========================================================
     VALIDATE AND FILTER RECORDS
  ======================================================== */

  const records = useMemo(() => {

    if (!Array.isArray(attendanceRecords)) {
      return [];
    }

    const eventMap = new Map(
      events.map((event) => [
        String(event.id),
        event,
      ])
    );

    const uniqueRecords = new Map();

    const validStatuses = new Set([
      "checked_in",
      "checked-in",
      "checked in",
      "present",
      "attended",
    ]);

    attendanceRecords.forEach((record) => {

      if (
        !record ||
        record.id == null
      ) {
        return;
      }

      const event = eventMap.get(
        String(record.eventId)
      );

      if (!event) {
        return;
      }

      const status = normalizeText(
        record.status
      );

      if (!validStatuses.has(status)) {
        return;
      }

      if (!record.checkedInAt) {
        return;
      }

      const checkedInDate = new Date(
        record.checkedInAt
      );

      const timestamp =
        checkedInDate.getTime();

      if (Number.isNaN(timestamp)) {
        return;
      }

      const uniqueKey =
        `${record.eventId}:${record.id}`;

      uniqueRecords.set(
        uniqueKey,
        {
          key: uniqueKey,

          id: record.id,

          eventId:
            record.eventId,

          participantId:
            record.participantId ?? null,

          participantName:
            record.participantName ||
            "Unnamed participant",

          eventName:
            event.name ||
            "Untitled event",

          checkedInAt:
            record.checkedInAt,

          kioskName:
            record.kioskName ||
            record.kioskId ||
            record.source ||
            "Check-in source unavailable",

          timestamp,
        }
      );

    });

    return Array.from(
      uniqueRecords.values()
    ).sort(
      (a, b) => b.timestamp - a.timestamp
    );

  }, [attendanceRecords, events]);


  /* ========================================================
     TODAY'S ATTENDANCE SUMMARY
  ======================================================== */

  const todayKey = getLocalDateKey(now);

  const todaysRecords = records.filter(
    (record) =>

      getLocalDateKey(
        record.checkedInAt
      ) === todayKey &&

      record.timestamp <= now.getTime()
  );

  const todayAttendance = new Set(
    todaysRecords.map((record) =>

      `${record.eventId}:${
        record.participantId ??
        record.id
      }`

    )
  ).size;


  /* ========================================================
     RECENT ATTENDANCE RECORDS
  ======================================================== */

  const recentRecords = records
    .filter(
      (record) =>
        record.timestamp <= now.getTime()
    )
    .slice(0, 5);

  const latestCheckIn =
    recentRecords[0]?.checkedInAt || null;


  /* ========================================================
     LIVE CONNECTION STATUS

     Never show "Live" unless the connection
     is actually active.
  ======================================================== */

  const connectionActive =
    hasAttendanceData && isLive;

  const connectionLabel =
    connectionActive
      ? "Live"
      : hasAttendanceData
        ? "Records available"
        : "Not connected";


  /* ========================================================
     COMPONENT RENDER
  ======================================================== */

  return (
    <section
      className="org-panel org-live-attendance-panel"
      aria-label="Live attendance activity"
    >

      {/* SECTION HEADING */}

      <SectionHeading
        title="Live attendance activity"
        description="Monitor recent participant arrivals."
      >

        <span
          className={
            `org-live-indicator ${
              connectionActive
                ? "is-live"
                : "is-offline"
            }`
          }
          role="status"
        >

          <span
            className="org-live-indicator-dot"
            aria-hidden="true"
          />

          {connectionLabel}

        </span>

      </SectionHeading>




      {/* ===================================================
          RECENT ARRIVALS HEADING
      =================================================== */}

      <div className="org-live-list-heading">

        <span>
          Recent arrivals
        </span>

        <Radio
          size={16}
          strokeWidth={1.7}
          aria-hidden="true"
        />

      </div>


      {/* ===================================================
          ATTENDANCE RECORDS
      =================================================== */}

      {!hasAttendanceData ? (

        <EmptyState
          title="Attendance feed unavailable"
          description="Connect your attendance records to monitor participant arrivals."
          icon={ScanLine}
        />

      ) : recentRecords.length === 0 ? (

        <EmptyState
          title="No check-ins yet"
          description="Participant arrivals will appear here once their attendance is recorded."
          icon={ScanLine}
        />

      ) : (

        <div
          className="org-live-attendance-list"
          aria-live="polite"
          aria-relevant="additions"
        >

          {recentRecords.map((record) => (

            <motion.div
              key={record.key}
              className="org-live-attendance-item"
              layout={!reduceMotion}
              initial={
                reduceMotion
                  ? false
                  : {
                      opacity: 0,
                      y: -6,
                    }
              }
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                duration:
                  reduceMotion ? 0 : 0.3,
                ease: EASE,
              }}
            >

              {/* PARTICIPANT AVATAR */}

              <div
                className="org-live-avatar"
                aria-hidden="true"
              >

                {getInitials(
                  record.participantName
                )}

              </div>


              {/* PARTICIPANT DETAILS */}

              <div className="org-live-participant">

                <strong
                  title={record.participantName}
                >

                  {record.participantName}

                </strong>

                <span
                  title={record.eventName}
                >

                  {record.eventName}

                </span>

                <small>

                  <ScanLine
                    size={11}
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />

                  {record.kioskName}

                </small>

              </div>


              {/* CHECK-IN TIME AND STATUS */}

              <div className="org-live-record-status">

                <strong>

                  {formatCheckInTime(
                    record.checkedInAt
                  )}

                </strong>

                <span>

                  {formatRelativeTime(
                    record.checkedInAt,
                    now
                  )}

                </span>

                <small>

                  <CircleCheck
                    size={12}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />

                  Checked in

                </small>

              </div>

            </motion.div>

          ))}

        </div>

      )}


      {/* ===================================================
          ATTENDANCE FOOTER
      =================================================== */}

      <div className="org-live-footer">

        <button
          type="button"
          className="org-live-view-button"
          onClick={() =>
            onFeature?.("Attendance")
          }
        >

          View attendance records

          <ArrowUpRight
            size={15}
            strokeWidth={1.8}
            aria-hidden="true"
          />

        </button>

      </div>

    </section>
  );
}


/* ==========================================================
   TODAY'S SCHEDULE
========================================================== */

function TodaySchedule({
  events,
  onFeature,
}) {
  const today = getLocalDateKey();

  const sessions = events
    .filter((event) => {

      const status = normalizeStatus(
        event.status
      );

      return (
        status !== "cancelled" &&
        status !== "draft"
      );

    })
    .flatMap((event) => {

      const eventDate = getLocalDateKey(
        event.date
      );

      if (
        Array.isArray(event.sessions) &&
        event.sessions.length > 0
      ) {

        return event.sessions
          .filter((session) => {

            if (!session) return false;

            const sessionDate =
              getLocalDateKey(
                session.date || event.date
              );

            const sessionStatus =
              normalizeStatus(
                session.status
              );

            return (
              sessionDate === today &&
              sessionStatus !== "cancelled"
            );

          })
          .map((session, index) => ({

            id:
              `${event.id}-${
                session.id ?? index
              }`,

            title:
              session.title ||
              session.name ||
              "Untitled session",

            event:
              event.name,

            time:
              session.startTime || "",

            venue:
              session.venue ||
              event.venue,

            status:
              session.status || "Unknown",

          }));

      }

      if (eventDate !== today) {
        return [];
      }

      return [
        {
          id: `event-${event.id}`,

          title:
            event.name ||
            "Untitled event",

          event:
            event.category || "Event",

          time:
            event.startTime || "",

          venue:
            event.venue,

          status:
            event.status,
        },
      ];

    })
    .sort((a, b) => {

      // Assumes startTime follows HH:mm format.
      if (!a.time) return b.time ? 1 : 0;

      if (!b.time) return -1;

      return String(a.time).localeCompare(
        String(b.time)
      );

    });

  return (
    <section className="org-panel org-schedule-panel">

      <SectionHeading
        title="Today's schedule"
        description="Your scheduled events and sessions."
      >

        <TextAction
          onClick={() =>
            onFeature?.("Schedules")
          }
        >

          Calendar

        </TextAction>

      </SectionHeading>

      {sessions.length === 0 ? (

        <EmptyState
          title="Your schedule is clear"
          description="There are no scheduled events for today."
          icon={CalendarClock}
        />

      ) : (

        <div className="org-schedule-list">

          {sessions
            .slice(0, 5)
            .map((session) => (

              <div
                key={session.id}
                className="org-schedule-item"
              >

                <div
                  className="org-schedule-timeline"
                  aria-hidden="true"
                >

                  <i />

                </div>

                <div className="org-schedule-details">

                  <span className="org-schedule-time">

                    <Clock3
                      size={12}
                      aria-hidden="true"
                    />

                    {session.time ||
                      "Time not set"}

                  </span>

                  <strong>

                    {session.title}

                  </strong>

                  <small>

                    {session.venue ||
                      "Venue not set"}

                  </small>

                  {session.event && (

                    <small>

                      {session.event}

                    </small>

                  )}

                </div>

                <EventStatus
                  status={session.status}
                />

              </div>

            ))}

          {sessions.length > 5 && (

            <TextAction
              onClick={() =>
                onFeature?.("Schedules")
              }
            >

              View full schedule

            </TextAction>

          )}

        </div>

      )}

    </section>
  );
}


/* ==========================================================
   REGISTRATION CAPACITY
========================================================== */

function RegistrationProgress({
  registered,
  capacity,
  name,
}) {
  const reduceMotion = useReducedMotion();

  const count = safeNumber(registered);

  const limit = safeNumber(capacity);

  const progress = calculatePercentage(
    count,
    limit
  );

  return (
    <>

      <div className="org-registration-count">

        {formatNumber(count)}

        <span>

          {" / "}

          {limit > 0
            ? formatNumber(limit)
            : "—"}

        </span>

      </div>

      <div
        className="org-progress-track"
        role={
          limit > 0
            ? "progressbar"
            : undefined
        }
        aria-label={
          `${name} registration capacity`
        }
        aria-valuenow={
          limit > 0
            ? Math.round(progress)
            : undefined
        }
        aria-valuemin={
          limit > 0 ? 0 : undefined
        }
        aria-valuemax={
          limit > 0 ? 100 : undefined
        }
      >

        <motion.div
          initial={
            reduceMotion
              ? false
              : { width: 0 }
          }
          animate={{
            width: `${progress}%`,
          }}
          transition={{
            duration:
              reduceMotion ? 0 : 0.65,
            ease: EASE,
          }}
        />

      </div>

    </>
  );
}


/* ==========================================================
   EVENTS MANAGEMENT TABLE
========================================================== */

function EventsTable({
  events,
  onFeature,
}) {
  if (!events.length) {

    return (
      <EmptyState
        title="No matching events"
        description="Create an event or change your filters."
        icon={Search}
      />
    );

  }

  return (
    <div
      className="org-table-wrapper"
      tabIndex={0}
      role="region"
      aria-label="Event management table"
    >

      <table className="org-table">

        <thead>

          <tr>

            <th scope="col">
              Event name
            </th>

            <th scope="col">
              Event date
            </th>

            <th scope="col">
              Registrations
            </th>

            <th scope="col">
              Type
            </th>

            <th scope="col">
              Status
            </th>

            <th scope="col">
              Action
            </th>

          </tr>

        </thead>

        <tbody>

          {events.map((event) => (

            <tr key={event.id}>

              {/* EVENT INFORMATION */}

              <td>

                <div className="org-event-info">

                  <div className="org-event-thumbnail">

                    <CalendarDays
                      size={20}
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />

                  </div>

                  <div className="org-event-name">

                    <strong
                      title={event.name}
                    >

                      {event.name ||
                        "Untitled event"}

                    </strong>

                    <small>

                      {event.category ||
                        "Uncategorized"}

                    </small>

                  </div>

                </div>

              </td>


              {/* EVENT DATE */}

              <td>

                {safeDate(event.date)}

              </td>


              {/* REGISTRATION CAPACITY */}

              <td>

                <RegistrationProgress
                  name={
                    event.name || "Event"
                  }
                  registered={event.registered}
                  capacity={event.capacity}
                />

              </td>


              {/* EVENT TYPE */}

              <td>

                {event.type || "—"}

              </td>


              {/* EVENT STATUS */}

              <td>

                <EventStatus
                  status={event.status}
                />

              </td>


              {/* EVENT ACTION */}

              <td>

                <button
                  type="button"
                  className="org-table-action"
                  aria-label="Open event management"
                  onClick={() =>
                    onFeature?.("My Events")
                  }
                >

                  <ArrowUpRight
                    size={17}
                  />

                </button>

              </td>

            </tr>

          ))}

        </tbody>

      </table>

    </div>
  );
}


/* ==========================================================
   QUICK ACTIONS
========================================================== */

function QuickActions({ onFeature }) {
  const reduceMotion = useReducedMotion();

  return (
    <section className="org-quick-section">

      <SectionHeading
        title="Quick actions"
        description="Access essential event management tools."
      />

      <div className="org-quick-grid">

        {QUICK_ACTIONS.map((item) => {

          const Icon = item.icon;

          return (
            <motion.button
              type="button"
              key={item.feature}
              className="org-quick-action"
              onClick={() =>
                onFeature?.(item.feature)
              }
              whileHover={
                reduceMotion
                  ? undefined
                  : { y: -2 }
              }
              whileTap={
                reduceMotion
                  ? undefined
                  : { scale: 0.985 }
              }
              transition={{
                duration:
                  reduceMotion ? 0 : 0.2,
                ease: EASE,
              }}
            >

              <div className="org-quick-icon">

                <Icon
                  size={21}
                  strokeWidth={1.65}
                  aria-hidden="true"
                />

              </div>

              <div className="org-quick-text">

                <strong>

                  {item.title}

                </strong>

                <small>

                  {item.description}

                </small>

              </div>

              <ArrowRight
                size={16}
                className="org-quick-arrow"
                aria-hidden="true"
              />

            </motion.button>
          );

        })}

      </div>

    </section>
  );
}


/* ==========================================================
   MAIN ORGANIZER DASHBOARD
========================================================== */

export default function Dashboard() {

  const {
    events: rawEvents = EMPTY_EVENTS,

    attendanceRecords = null,
    attendanceConnected = false,

    search = "",
    organizerName = "Organizer",

    setToast,
    onFeature,
    onCreateEvent,

  } = useOutletContext();

  const reduceMotion = useReducedMotion();

  const [eventFilter, setEventFilter] =
    useState("all");


  /* ========================================================
     VALIDATE EVENT COLLECTION
  ======================================================== */

  const events = useMemo(() => {

    if (!Array.isArray(rawEvents)) {

      return EMPTY_EVENTS;

    }

    return rawEvents.filter(
      (event) =>
        event &&
        typeof event === "object" &&
        event.id != null
    );

  }, [rawEvents]);


  /* ========================================================
     VALIDATE ACTIVE EVENT FILTER
  ======================================================== */

  const activeFilter =
    eventFilter === "all" ||
    events.some(
      (event) =>
        String(event.id) === eventFilter
    )
      ? eventFilter
      : "all";


  /* ========================================================
     FILTER DASHBOARD DATA
  ======================================================== */

  const filteredEvents = useMemo(() => {

    const query = normalizeText(search);

    return events.filter((event) => {

      const matchesEvent =
        activeFilter === "all" ||
        String(event.id) === activeFilter;

      const searchableText = normalizeText(
        [
          event.name,
          event.category,
          event.venue,
          event.status,
          event.type,
        ]
          .filter(Boolean)
          .join(" ")
      );

      return (
        matchesEvent &&
        searchableText.includes(query)
      );

    });

  }, [
    events,
    activeFilter,
    search,
  ]);


  /* ========================================================
     DASHBOARD ANALYTICS

     Calculates analytics from filtered event records.
  ======================================================== */

  const analytics = useMemo(() => {

    return filteredEvents.reduce(
      (result, event) => {

        const registered = safeNumber(
          event.registered
        );

        const confirmed = safeNumber(
          event.confirmed
        );

        const checkedIn = safeNumber(
          event.checkedIn
        );

        const revenue = safeNumber(
          event.revenue
        );

        const status = normalizeStatus(
          event.status
        );

        result.totalEvents += 1;

        result.registered += registered;

        result.confirmed += confirmed;

        result.checkedIn += checkedIn;

        result.revenue += revenue;

        if (status === "draft") {

          result.draft += 1;

        }

        if (status === "upcoming") {

          result.upcoming += 1;

        }

        if (status === "ongoing") {

          result.ongoing += 1;

        }

        if (status === "cancelled") {

          result.cancelled += 1;

        }

        if (status === "completed") {

          result.completed += 1;

          result.attendance.confirmed +=
            confirmed;

          result.attendance.checkedIn +=
            checkedIn;

        }

        return result;

      },
      {
        totalEvents: 0,

        registered: 0,
        confirmed: 0,
        checkedIn: 0,
        revenue: 0,

        draft: 0,
        upcoming: 0,
        ongoing: 0,
        completed: 0,
        cancelled: 0,

        attendance: {
          confirmed: 0,
          checkedIn: 0,
        },
      }
    );

  }, [filteredEvents]);


  /* ========================================================
     COMPLETED EVENT ATTENDANCE RATE
  ======================================================== */

  const attendanceRate =
    analytics.attendance.confirmed > 0 &&
    analytics.attendance.checkedIn <=
      analytics.attendance.confirmed

      ? Math.round(
          calculatePercentage(
            analytics.attendance.checkedIn,
            analytics.attendance.confirmed
          )
        )

      : null;


  /* ========================================================
     PRIMARY PERFORMANCE METRICS

     Aligned with the project scope:
     Registrations, Confirmed, Attendance, Payments.
  ======================================================== */

  const metrics = [
    {
      key: "registrations",

      label: "Total registrations",

      value: formatNumber(
        analytics.registered
      ),

      caption:
        "All participant registrations",

      icon: UsersRound,
    },
    {
      key: "confirmed",

      label: "Confirmed participants",

      value: formatNumber(
        analytics.confirmed
      ),

      caption:
        "Successfully confirmed registrations",

      icon: UserCheck,
    },
    {
      key: "attendance",

      label: "Total attendance",

      value: formatNumber(
        analytics.checkedIn
      ),

      caption:
        attendanceRate !== null

          ? `${attendanceRate}% rate in completed events`

          : "Recorded participant attendance",

      icon: ClipboardCheck,
    },
    {
      key: "payments",

      label: "Total payments",

      value: formatMoney(
        analytics.revenue
      ),

      caption:
        "Recorded event payments",

      icon: Wallet,
    },
  ];


  /* ========================================================
     EXPORT EVENT REPORT
  ======================================================== */

  const exportReport = () => {

    if (filteredEvents.length === 0) {

      setToast?.(
        "No matching events to export."
      );

      return;

    }

    const headers = [
      "Event",
      "Date",
      "Venue",
      "Status",
      "Type",
      "Capacity",
      "Registrations",
      "Confirmed",
      "Attended",
      "Payments PHP",
    ];

    const rows = filteredEvents.map(
      (event) => [

        event.name ||
          "Untitled event",

        event.date || "",

        event.venue || "",

        event.status ||
          "Unknown",

        event.type || "",

        safeNumber(event.capacity),

        safeNumber(event.registered),

        safeNumber(event.confirmed),

        safeNumber(event.checkedIn),

        safeNumber(event.revenue),

      ]
    );

    try {

      downloadCSV(
        `kitakit-event-report-${
          getLocalDateKey()
        }.csv`,

        [headers, ...rows]
      );

      setToast?.(
        "Event report exported successfully."
      );

    } catch {

      setToast?.(
        "Unable to export report. Please try again."
      );

    }
  };


  /* ========================================================
     SMOOTH PAGE TRANSITIONS
  ======================================================== */

  const pageVariants = {
    hidden: {
      opacity: 0,
    },

    visible: {
      opacity: 1,

      transition: {
        duration:
          reduceMotion ? 0 : 0.3,

        staggerChildren:
          reduceMotion ? 0 : 0.045,
      },
    },
  };

  const sectionVariants = {
    hidden: {
      opacity: 0,

      y: reduceMotion ? 0 : 8,
    },

    visible: {
      opacity: 1,

      y: 0,

      transition: {
        duration:
          reduceMotion ? 0 : 0.4,

        ease: EASE,
      },
    },
  };


  /* ========================================================
     MAIN DASHBOARD LAYOUT
  ======================================================== */

  return (
    <motion.div
      className="organizer-overview org-command-dashboard"
      variants={pageVariants}
      initial={
        reduceMotion ? false : "hidden"
      }
      animate="visible"
    >


      {/* ===================================================
          01 — WELCOME BANNER
      =================================================== */}

      <motion.div variants={sectionVariants}>

        <OrganizerWelcome
          organizerName={organizerName}
          onCreateEvent={onCreateEvent}
          onFeature={onFeature}
        />

      </motion.div>


      {/* ===================================================
          02 — PERFORMANCE TOOLBAR
      =================================================== */}

      <motion.div variants={sectionVariants}>

        <DashboardToolbar
          events={events}
          eventFilter={activeFilter}
          onFilterChange={setEventFilter}
          onExport={exportReport}
          canExport={
            filteredEvents.length > 0
          }
        />

      </motion.div>


      {/* ===================================================
          03 — PRIMARY METRICS
      =================================================== */}

      <motion.div
        className="org-metrics-grid"
        variants={sectionVariants}
      >

        {metrics.map((metric, index) => (

          <MetricCard
            key={metric.key}
            label={metric.label}
            value={metric.value}
            caption={metric.caption}
            icon={metric.icon}
            index={index}
          />

        ))}

      </motion.div>


      {/* ===================================================
          04 — COMPACT EVENT STATUS OVERVIEW
      =================================================== */}

      <motion.div variants={sectionVariants}>

        <EventOverview
          events={filteredEvents}
          onFeature={onFeature}
        />

      </motion.div>


      {/* ===================================================
          05 — ORGANIZER OPERATIONS
      =================================================== */}

      <motion.div
        className="org-operations-grid"
        variants={sectionVariants}
      >

        <UpcomingEvents
          events={filteredEvents}
          onFeature={onFeature}
        />

        <ActionRequired
          events={filteredEvents}
          onFeature={onFeature}
        />

      </motion.div>


      {/* ===================================================
          06 — REPORTS AND ANALYTICS
      =================================================== */}

      <motion.div
        className="org-analytics-grid"
        variants={sectionVariants}
      >

        <RegistrationChart
          events={filteredEvents}
        />

        <AttendanceChart
          confirmed={
            analytics.attendance.confirmed
          }
          checkedIn={
            analytics.attendance.checkedIn
          }
        />

      </motion.div>


      {/* ===================================================
          07 — EVENT OPERATIONS MONITORING

          Today's Schedule + Live Attendance Activity
      =================================================== */}

      <motion.div
        className="org-monitoring-grid"
        variants={sectionVariants}
      >

        <TodaySchedule
          events={filteredEvents}
          onFeature={onFeature}
        />

        <LiveAttendanceActivity
          events={filteredEvents}
          attendanceRecords={attendanceRecords}
          isLive={attendanceConnected}
          onFeature={onFeature}
        />

      </motion.div>


      {/* ===================================================
          08 — EVENT MANAGEMENT TABLE
      =================================================== */}

      <motion.section
        className="org-panel org-events-panel"
        variants={sectionVariants}
      >

        <SectionHeading
          title="Your events"
          description={
            `${filteredEvents.length} matching ` +
            `${
              filteredEvents.length === 1
                ? "event"
                : "events"
            } in your workspace.`
          }
        >

          <TextAction
            onClick={() =>
              onFeature?.("My Events")
            }
          >

            Manage events

          </TextAction>

        </SectionHeading>

        <EventsTable
          events={filteredEvents.slice(0, 5)}
          onFeature={onFeature}
        />

        {filteredEvents.length > 5 && (

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              marginTop: "16px",
            }}
          >

            <TextAction
              onClick={() =>
                onFeature?.("My Events")
              }
            >

              View all {filteredEvents.length} events

            </TextAction>

          </div>

        )}

      </motion.section>


      {/* ===================================================
          09 — QUICK ACTIONS
      =================================================== */}

      <motion.div variants={sectionVariants}>

        <QuickActions
          onFeature={onFeature}
        />

      </motion.div>


      {/* ===================================================
          10 — WORKSPACE FOOTER
      =================================================== */}

      <motion.footer
        className="org-footer"
        variants={sectionVariants}
      >

        <span>

          KITAKIT · From registration to recognition.

        </span>

        <span>

          Organizer workspace

        </span>

      </motion.footer>

    </motion.div>
  );
}