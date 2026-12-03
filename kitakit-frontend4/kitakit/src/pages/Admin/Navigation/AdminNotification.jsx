
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Bell,
  BellOff,
  CheckCheck,
  UserRoundPlus,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Activity,
  X,
} from "lucide-react";


const STORAGE_KEY =
  "kitakit-admin-read-notifications";

const NOTIFICATION_TYPES = {
  registration: {
    icon: UserRoundPlus,
    title: "New organizer registered",
    tone: "success",
  },

  reactivated: {
    icon: ShieldCheck,
    title: "Account reactivated",
    tone: "success",
  },

  deactivated: {
    icon: ShieldOff,
    title: "Account deactivated",
    tone: "warning",
  },

  deleted: {
    icon: Trash2,
    title: "Account deleted",
    tone: "danger",
  },
};


/* =========================================================
   STORAGE
========================================================= */

function getReadNotifications() {
  try {
    const stored = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    return Array.isArray(stored)
      ? stored.filter(
          (item) => typeof item === "string"
        )
      : [];
  } catch {
    return [];
  }
}


/* =========================================================
   DATE FORMATTER
========================================================= */

const DATE_FORMATTER = new Intl.DateTimeFormat(
  "en-US",
  {
    month: "short",
    day: "numeric",
    year: "numeric",
  }
);

function formatNotificationTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  const seconds = Math.max(
    0,
    Math.floor(
      (Date.now() - date.getTime()) / 1000
    )
  );

  if (seconds < 60) {
    return "Just now";
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes} ${
      minutes === 1 ? "minute" : "minutes"
    } ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} ${
      hours === 1 ? "hour" : "hours"
    } ago`;
  }

  const days = Math.floor(hours / 24);

  if (days < 7) {
    return `${days} ${
      days === 1 ? "day" : "days"
    } ago`;
  }

  return DATE_FORMATTER.format(date);
}


/* =========================================================
   NOTIFICATION DATA
========================================================= */

function buildNotifications(
  organizers,
  accountActivities
) {
  const registrations = organizers
    .filter((user) => user.joined)
    .map((user) => ({
      id: `registration-${user.id}`,

      organizerId: user.id,

      organizerName: user.name,

      type: "registration",

      createdAt: user.joined,
    }));

  const records = new Map();

  [
    ...registrations,
    ...accountActivities,
  ].forEach((item) => {
    if (!item.id || !item.createdAt) {
      return;
    }

    const timestamp = new Date(
      item.createdAt
    ).getTime();

    if (Number.isNaN(timestamp)) {
      return;
    }

    records.set(String(item.id), {
      ...item,
      id: String(item.id),
    });
  });

  return Array.from(records.values())
    .sort(
      (first, second) =>
        new Date(second.createdAt) -
        new Date(first.createdAt)
    )
    .slice(0, 100);
}


/* =========================================================
   NOTIFICATION DESCRIPTION
========================================================= */

function getDescription(notification) {
  const name =
    notification.organizerName ||
    "An organizer";

  switch (notification.type) {
    case "registration":
      return `${name} joined KitaKit.`;

    case "deactivated":
      return `${name}'s account was deactivated.`;

    case "reactivated":
      return `${name}'s platform access was restored.`;

    case "deleted":
      return `${name}'s account was removed.`;

    default:
      return `${name}'s account was updated.`;
  }
}


/* =========================================================
   ADMIN NOTIFICATION
========================================================= */

export default function AdminNotification({
  organizers = [],
  registrationRecords = organizers,
  accountActivities = [],
  navigateTo,
  setSection,
  setSelection,
}) {
  const [open, setOpen] = useState(false);

  const [filter, setFilter] = useState("all");

  const [readIds, setReadIds] = useState(
    getReadNotifications
  );

  const [, refreshTime] = useState(0);

  const panelId = useId();

  const containerRef = useRef(null);

  const triggerRef = useRef(null);

  const closeRef = useRef(null);


  /* Notification records */

  const notifications = useMemo(
    () =>
      buildNotifications(
        registrationRecords,
        accountActivities
      ),
    [registrationRecords, accountActivities]
  );

  const readSet = useMemo(
    () => new Set(readIds),
    [readIds]
  );

  const unreadCount = notifications.filter(
    (item) => !readSet.has(item.id)
  ).length;

  const visibleNotifications =
    filter === "unread"
      ? notifications.filter(
          (item) => !readSet.has(item.id)
        )
      : notifications;


  /* Persist read status */

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(readIds)
      );
    } catch {
      // Read state remains available
      // for the current session.
    }
  }, [readIds]);


  /* Update relative timestamps */

  useEffect(() => {
    if (!open) return;

    const timer = window.setInterval(() => {
      refreshTime((previous) => previous + 1);
    }, 60000);

    return () => {
      window.clearInterval(timer);
    };
  }, [open]);


  /* Close outside or on Escape */

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event) {
      if (
        !containerRef.current?.contains(
          event.target
        )
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);

        triggerRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handlePointerDown
    );

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handlePointerDown
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [open]);


  /* Keyboard focus */

  useEffect(() => {
    if (open) {
      closeRef.current?.focus();
    }
  }, [open]);


  /* Mark one notification as read */

  function markAsRead(id) {
    setReadIds((previous) => [
      ...new Set([...previous, id]),
    ]);
  }


  /* Mark all notifications as read */

  function markAllAsRead() {
    setReadIds((previous) => [
      ...new Set([
        ...previous,
        ...notifications.map(
          (item) => item.id
        ),
      ]),
    ]);
  }


  /* Close notification panel */

  function closeNotifications() {
    setOpen(false);

    triggerRef.current?.focus();
  }


  /* Navigate to organizer profile */

  function openNotification(notification) {
    markAsRead(notification.id);

    if (notification.type === "deleted") {
      return;
    }

    const user = organizers.find(
      (organizer) =>
        organizer.id === notification.organizerId
    );

    if (
      !user ||
      typeof setSelection !== "function"
    ) {
      return;
    }

    if (typeof navigateTo === "function") {
      navigateTo("organizers");
    } else if (
      typeof setSection === "function"
    ) {
      setSection("organizers");
    }

    setOpen(false);

    setSelection({
      type: "view",
      user,
    });
  }


  return (
    <div
      className="adm-notification"
      ref={containerRef}
    >

      {/* Notification trigger */}

      <button
        ref={triggerRef}
        type="button"
        className={`adm-notification-trigger ${
          open ? "is-open" : ""
        }`}
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
        aria-controls={
          open ? panelId : undefined
        }
        title="Notifications"
        onClick={() =>
          setOpen((previous) => !previous)
        }
      >

        <Bell
          size={19}
          strokeWidth={1.7}
          aria-hidden="true"
        />

        {unreadCount > 0 && (
          <span className="adm-notification-badge">
            {unreadCount > 99
              ? "99+"
              : unreadCount}
          </span>
        )}

      </button>


      {/* Notification dropdown */}

      {open && (
        <section
          id={panelId}
          className="adm-notification-panel"
          aria-label="Administrator notifications"
        >

          {/* Header */}

          <header className="adm-notification-header">

            <div>

              <h2>Notifications</h2>

              <p aria-live="polite">
                {unreadCount
                  ? `${unreadCount} unread ${
                      unreadCount === 1
                        ? "update"
                        : "updates"
                    }`
                  : "You're all caught up"}
              </p>

            </div>

            <button
              ref={closeRef}
              type="button"
              className="adm-notification-close"
              aria-label="Close notifications"
              onClick={closeNotifications}
            >
              <X
                size={18}
                strokeWidth={1.7}
              />
            </button>

          </header>


          {/* Filters */}

          <div className="adm-notification-toolbar">

            <div
              className="adm-notification-tabs"
              aria-label="Notification filters"
            >

              {["all", "unread"].map((item) => (
                <button
                  key={item}
                  type="button"
                  className={
                    filter === item
                      ? "is-active"
                      : ""
                  }
                  aria-pressed={filter === item}
                  onClick={() => setFilter(item)}
                >
                  {item === "all"
                    ? "All"
                    : "Unread"}

                  {item === "unread" &&
                    unreadCount > 0 && (
                      <span>
                        {unreadCount}
                      </span>
                    )}
                </button>
              ))}

            </div>


            <button
              type="button"
              className="adm-notification-mark-all"
              disabled={unreadCount === 0}
              onClick={markAllAsRead}
            >
              <CheckCheck
                size={15}
                strokeWidth={1.8}
              />

              Mark all read

            </button>

          </div>


          {/* Notification records */}

          <div className="adm-notification-list">

            {visibleNotifications.map((item) => {
              const config =
                NOTIFICATION_TYPES[item.type] || {
                  icon: Activity,
                  title: "Account updated",
                  tone: "neutral",
                };

              const Icon = config.icon;

              const unread =
                !readSet.has(item.id);

              return (
                <button
                  key={item.id}
                  type="button"
                  className={`adm-notification-item ${
                    unread ? "is-unread" : ""
                  }`}
                  aria-label={`${config.title}: ${
                    item.organizerName
                  }${unread ? ", unread" : ""}`}
                  onClick={() =>
                    openNotification(item)
                  }
                >

                  <span
                    className={`adm-notification-icon tone-${config.tone}`}
                  >
                    <Icon
                      size={18}
                      strokeWidth={1.7}
                      aria-hidden="true"
                    />
                  </span>


                  <div className="adm-notification-info">

                    <strong>
                      {config.title}
                    </strong>

                    <p>
                      {getDescription(item)}
                    </p>

                    <time dateTime={item.createdAt}>
                      {formatNotificationTime(
                        item.createdAt
                      )}
                    </time>

                  </div>


                  {unread && (
                    <span
                      className="adm-notification-unread-dot"
                      aria-label="Unread"
                    />
                  )}

                </button>
              );
            })}


            {/* Empty state */}

            {!visibleNotifications.length && (
              <div className="adm-notification-empty">

                <span className="adm-notification-empty-icon">
                  <BellOff
                    size={28}
                    strokeWidth={1.5}
                  />
                </span>

                <h3>
                  {filter === "unread"
                    ? "You're all caught up"
                    : "No notifications yet"}
                </h3>

                <p>
                  {filter === "unread"
                    ? "You have no unread notifications."
                    : "New account updates will appear here."}
                </p>

              </div>
            )}

          </div>


          {/* Footer */}

          <footer className="adm-notification-footer">

            <span className="adm-notification-footer-dot" />

            Organizer account updates

          </footer>

        </section>
      )}

    </div>
  );
}