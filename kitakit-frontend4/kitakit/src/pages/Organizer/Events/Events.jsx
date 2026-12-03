import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useOutletContext } from "react-router-dom";

import {
  motion,
  AnimatePresence,
  useReducedMotion,
} from "framer-motion";

import {
  Plus,
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List,
  CalendarDays,
  MapPin,
  ArrowUpRight,
  ChevronDown,
  MoreHorizontal,
  Pencil,
  Link2,
  QrCode,
  CircleX,
  CalendarPlus,
  Check,
  X,
  ArrowUpDown,
  Ticket,
} from "lucide-react";

import "./Events.css";
import "./CreateEvent/CreateEvent";


// ============================================================
// CONFIGURATION
// ============================================================

const EASE = [0.22, 1, 0.36, 1];

const EMPTY_EVENTS = [];

const STATUS_FILTERS = [
  { value: "all", label: "All events" },
  { value: "upcoming", label: "Upcoming" },
  { value: "ongoing", label: "Ongoing" },
  { value: "draft", label: "Drafts" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name-asc", label: "Name A–Z" },
  { value: "name-desc", label: "Name Z–A" },
  { value: "registrations", label: "Most registrations" },
];

const STATUS_LABELS = {
  draft: "Draft",
  upcoming: "Upcoming",
  ongoing: "Ongoing",
  completed: "Completed",
  cancelled: "Cancelled",
  unknown: "Unknown",
};

const TYPE_FILTERS = [
  { value: "all", label: "All types" },
  { value: "free", label: "Free events" },
  { value: "paid", label: "Paid events" },
];

const NUMBER_FORMATTER = new Intl.NumberFormat("en-PH");


// ============================================================
// UTILITIES
// ============================================================

function normalizeText(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function normalizeStatus(status) {
  const value = normalizeText(status);

  const aliases = {
    published: "upcoming",
    active: "ongoing",
    live: "ongoing",
    canceled: "cancelled",
    "in progress": "ongoing",
    in_progress: "ongoing",
  };

  const normalized = aliases[value] || value;

  return Object.hasOwn(STATUS_LABELS, normalized)
    ? normalized
    : "unknown";
}

function safeNumber(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? Math.max(0, number)
    : 0;
}

function formatNumber(value) {
  return NUMBER_FORMATTER.format(safeNumber(value));
}

function formatDate(value) {
  if (!value) return "Date not set";

  const date = new Date(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00`
      : value
  );

  if (Number.isNaN(date.getTime())) {
    return "Date not set";
  }

  return date.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getTimestamp(value) {
  if (!value) return 0;

  const timestamp = new Date(value).getTime();

  return Number.isFinite(timestamp)
    ? timestamp
    : 0;
}

function getProgress(registered, capacity) {
  const total = safeNumber(capacity);

  if (!total) return 0;

  return Math.min(
    100,
    (safeNumber(registered) / total) * 100
  );
}

function getPosterTone(category) {
  const value = normalizeText(category);

  if (
    value.includes("technology") ||
    value.includes("tech")
  ) {
    return "technology";
  }

  if (
    value.includes("creative") ||
    value.includes("design")
  ) {
    return "creative";
  }

  if (
    value.includes("education") ||
    value.includes("student")
  ) {
    return "education";
  }

  if (value.includes("network")) {
    return "networking";
  }

  return "default";
}


// ============================================================
// REUSABLE EVENT STATUS
// ============================================================

function EventStatus({ status }) {
  const normalized = normalizeStatus(status);

  return (
    <span className={`ev-status ev-status-${normalized}`}>
      <i aria-hidden="true" />

      {STATUS_LABELS[normalized]}
    </span>
  );
}


// ============================================================
// EVENT POSTER
// ============================================================

function EventPoster({
  event,
  compact = false,
}) {
  const [failedPoster, setFailedPoster] = useState(null);

  const poster =
    typeof event.posterUrl === "string"
      ? event.posterUrl
      : typeof event.poster === "string"
        ? event.poster
        : "";

  const tone = getPosterTone(event.category);

  const showPoster =
    Boolean(poster) && failedPoster !== poster;

  const className = [
    "ev-poster",
    `ev-poster-${tone}`,
    compact && "is-compact",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={className}>

      {showPoster ? (

        <img
          src={poster}
          alt={`${event.name || "Event"} poster`}
          loading="lazy"
          draggable={false}
          onError={() => setFailedPoster(poster)}
        />

      ) : compact ? (

        <CalendarDays
          size={21}
          strokeWidth={1.6}
          aria-hidden="true"
        />

      ) : (

        <div className="ev-poster-placeholder">

          <div className="ev-poster-top">

            <span>
              {event.category || "Event"}
            </span>

            <span>KITAKIT</span>

          </div>

          <div className="ev-poster-heading">

            <h3>
              {event.name || "Untitled event"}
            </h3>

          </div>

          <div className="ev-poster-bottom">

            <span>
              {formatDate(event.date)}
            </span>

            <ArrowUpRight
              size={20}
              strokeWidth={1.5}
              aria-hidden="true"
            />

          </div>

        </div>

      )}

    </div>
  );
}


// ============================================================
// REGISTRATION CAPACITY
// ============================================================

function RegistrationCapacity({ event }) {
  const reduceMotion = useReducedMotion();

  const registered = safeNumber(event.registered);
  const capacity = safeNumber(event.capacity);

  const progress = getProgress(
    registered,
    capacity
  );

  return (
    <div className="ev-capacity">

      <div className="ev-capacity-information">

        <span>Registrations</span>

        <strong>

          {formatNumber(registered)}

          <small>
            {" / "}

            {capacity
              ? formatNumber(capacity)
              : "—"}
          </small>

        </strong>

      </div>

      <div
        className="ev-capacity-track"
        role={capacity ? "progressbar" : undefined}
        aria-label={`${event.name || "Event"} registration capacity`}
        aria-valuenow={
          capacity
            ? Math.round(progress)
            : undefined
        }
        aria-valuemin={capacity ? 0 : undefined}
        aria-valuemax={capacity ? 100 : undefined}
      >

        <motion.div
          className="ev-capacity-fill"
          initial={false}
          animate={{
            width: `${progress}%`,
          }}
          transition={{
            duration: reduceMotion ? 0 : 0.55,
            ease: EASE,
          }}
        />

      </div>

    </div>
  );
}


// ============================================================
// REUSABLE MENU BUTTON
// ============================================================

function MenuAction({
  icon: Icon,
  children,
  onClick,
  danger = false,
}) {
  return (
    <button
      type="button"
      className={
        danger ? "ev-menu-danger" : undefined
      }
      onClick={onClick}
    >

      <Icon
        size={16}
        strokeWidth={1.7}
        aria-hidden="true"
      />

      {children}

    </button>
  );
}


// ============================================================
// EVENT CONTEXT MENU
// ============================================================

function EventMenu({
  event,
  onManage,
  onEdit,
  onCopyLink,
  onShowQR,
  onPublish,
  onCancel,
}) {
  const reduceMotion = useReducedMotion();

  const [open, setOpen] = useState(false);

  const menuRef = useRef(null);
  const triggerRef = useRef(null);

  const status = normalizeStatus(event.status);

  const isPublic = [
    "upcoming",
    "ongoing",
  ].includes(status);

  const canEdit = [
    "draft",
    "upcoming",
    "ongoing",
  ].includes(status);

  const canCancel = [
    "upcoming",
    "ongoing",
  ].includes(status);


  /* CLOSE WHEN CLICKING OUTSIDE OR PRESSING ESCAPE */

  useEffect(() => {
    if (!open) return;

    function handleOutside(pointerEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(pointerEvent.target)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(keyEvent) {
      if (keyEvent.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutside
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutside
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };

  }, [open]);


  /* EXECUTE SELECTED ACTION */

  function runAction(action) {
    setOpen(false);

    triggerRef.current?.focus();

    action?.(event);
  }


  return (
    <div
      ref={menuRef}
      className="ev-menu"
    >

      <button
        ref={triggerRef}
        type="button"
        className={`ev-menu-trigger ${
          open ? "is-active" : ""
        }`}
        aria-label={`Actions for ${event.name || "event"}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >

        <MoreHorizontal
          size={20}
          strokeWidth={1.8}
          aria-hidden="true"
        />

      </button>

      <AnimatePresence>

        {open && (

          <motion.div
            className="ev-menu-dropdown"
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    y: -5,
                    scale: 0.98,
                  }
            }
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              y: -3,
            }}
            transition={{
              duration: reduceMotion ? 0 : 0.17,
              ease: EASE,
            }}
          >

            <MenuAction
              icon={ArrowUpRight}
              onClick={() => runAction(onManage)}
            >
              Manage event
            </MenuAction>

            {canEdit && (

              <MenuAction
                icon={Pencil}
                onClick={() => runAction(onEdit)}
              >
                Edit event
              </MenuAction>

            )}

            {status === "draft" && (

              <MenuAction
                icon={ArrowUpRight}
                onClick={() => runAction(onPublish)}
              >
                Review & publish
              </MenuAction>

            )}

            {isPublic && (

              <>
                <div className="ev-menu-divider" />

                <MenuAction
                  icon={Link2}
                  onClick={() => runAction(onCopyLink)}
                >
                  Copy registration link
                </MenuAction>

                <MenuAction
                  icon={QrCode}
                  onClick={() => runAction(onShowQR)}
                >
                  Registration QR code
                </MenuAction>
              </>

            )}

            {canCancel && (

              <>
                <div className="ev-menu-divider" />

                <MenuAction
                  icon={CircleX}
                  danger
                  onClick={() => runAction(onCancel)}
                >
                  Cancel event
                </MenuAction>
              </>

            )}

          </motion.div>

        )}

      </AnimatePresence>

    </div>
  );
}


// ============================================================
// EVENT CARD
// ============================================================

function EventCard({
  event,
  actions,
}) {
  const reduceMotion = useReducedMotion();

  const isDraft =
    normalizeStatus(event.status) === "draft";

  return (
    <motion.article
      className="ev-card"
      layout={!reduceMotion}
      initial={false}
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        duration: reduceMotion ? 0 : 0.3,
        ease: EASE,
      }}
    >

      {/* EVENT POSTER */}

      <button
        type="button"
        className="ev-poster-button"
        aria-label={`Manage ${event.name || "event"}`}
        onClick={() => actions.onManage(event)}
      >
        <EventPoster event={event} />
      </button>


      {/* EVENT STATUS AND ACTIONS */}

      <div className="ev-card-top">

        <EventStatus status={event.status} />

        <EventMenu
          event={event}
          {...actions}
        />

      </div>


      {/* EVENT NAME AND CATEGORY */}

      <div className="ev-card-information">

        <button
          type="button"
          className="ev-card-title"
          onClick={() => actions.onManage(event)}
        >
          {event.name || "Untitled event"}
        </button>

        <span className="ev-card-category">
          {event.category || "Uncategorized"}
        </span>

      </div>


      {/* DATE AND VENUE */}

      <div className="ev-card-details">

        <span>

          <CalendarDays
            size={14}
            strokeWidth={1.7}
            aria-hidden="true"
          />

          {formatDate(event.date)}

        </span>

        <span>

          <MapPin
            size={14}
            strokeWidth={1.7}
            aria-hidden="true"
          />

          {event.venue || "Venue not set"}

        </span>

      </div>


      {/* REGISTRATION CAPACITY */}

      <RegistrationCapacity event={event} />


      {/* EVENT FOOTER */}

      <div className="ev-card-footer">

        <span className="ev-event-type">

          <Ticket
            size={14}
            strokeWidth={1.7}
            aria-hidden="true"
          />

          {event.type || "Not set"}

        </span>

        <button
          type="button"
          className="ev-manage-button"
          onClick={() => {
            if (isDraft) {
              actions.onEdit(event);
            } else {
              actions.onManage(event);
            }
          }}
        >

          {isDraft
            ? "Continue editing"
            : "Manage event"}

          <ArrowUpRight
            size={15}
            strokeWidth={1.8}
            aria-hidden="true"
          />

        </button>

      </div>

    </motion.article>
  );
}


// ============================================================
// EVENT LIST VIEW
// ============================================================

function EventList({
  events,
  actions,
}) {
  return (
    <div
      className="ev-table-container"
      role="region"
      aria-label="Events list"
      tabIndex={0}
    >

      <table className="ev-table">

        <thead>

          <tr>
            <th scope="col">Event</th>
            <th scope="col">Date & venue</th>
            <th scope="col">Registrations</th>
            <th scope="col">Type</th>
            <th scope="col">Status</th>
            <th scope="col">Actions</th>
          </tr>

        </thead>

        <tbody>

          {events.map((event) => (

            <tr key={event.id}>

              {/* EVENT INFORMATION */}

              <td>

                <div className="ev-table-event">

                  <EventPoster
                    event={event}
                    compact
                  />

                  <div className="ev-table-event-name">

                    <button
                      type="button"
                      onClick={() =>
                        actions.onManage(event)
                      }
                    >
                      {event.name || "Untitled event"}
                    </button>

                    <small>
                      {event.category || "Uncategorized"}
                    </small>

                  </div>

                </div>

              </td>


              {/* DATE AND VENUE */}

              <td>

                <div className="ev-table-date">

                  <strong>
                    {formatDate(event.date)}
                  </strong>

                  <small>
                    {event.venue || "Venue not set"}
                  </small>

                </div>

              </td>


              {/* REGISTRATION CAPACITY */}

              <td>

                <RegistrationCapacity event={event} />

              </td>


              {/* EVENT TYPE */}

              <td>

                {event.type || "—"}

              </td>


              {/* EVENT STATUS */}

              <td>

                <EventStatus status={event.status} />

              </td>


              {/* ACTION BUTTONS */}

              <td>

                <div className="ev-table-actions">

                  <button
                    type="button"
                    className="ev-table-open"
                    aria-label={`Manage ${event.name || "event"}`}
                    onClick={() =>
                      actions.onManage(event)
                    }
                  >

                    <ArrowUpRight
                      size={17}
                      strokeWidth={1.7}
                      aria-hidden="true"
                    />

                  </button>

                  <EventMenu
                    event={event}
                    {...actions}
                  />

                </div>

              </td>

            </tr>

          ))}

        </tbody>

      </table>

    </div>
  );
}


// ============================================================
// FILTER PANEL
// ============================================================

function FilterPanel({
  categories,
  category,
  setCategory,
  type,
  setType,
  onReset,
  onClose,
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className="ev-filter-panel"
      initial={
        reduceMotion
          ? false
          : { opacity: 0, y: -4 }
      }
      animate={{
        opacity: 1,
        y: 0,
      }}
      exit={{
        opacity: 0,
        y: -4,
      }}
      transition={{
        duration: reduceMotion ? 0 : 0.18,
        ease: EASE,
      }}
    >

      {/* HEADER */}

      <div className="ev-filter-heading">

        <div>

          <strong>Filters</strong>

          <small>
            Refine your event collection.
          </small>

        </div>

        <button
          type="button"
          className="ev-icon-button"
          aria-label="Close filters"
          onClick={onClose}
        >

          <X size={17} />

        </button>

      </div>


      {/* CATEGORY FILTER */}

      <div className="ev-filter-field">

        <label htmlFor="event-category">
          Event category
        </label>

        <div className="ev-select-wrapper">

          <select
            id="event-category"
            value={category}
            onChange={(event) =>
              setCategory(event.target.value)
            }
          >

            <option value="all">
              All categories
            </option>

            {categories.map((item) => (

              <option
                key={item}
                value={item}
              >
                {item}
              </option>

            ))}

          </select>

          <ChevronDown
            size={15}
            aria-hidden="true"
          />

        </div>

      </div>


      {/* REGISTRATION TYPE */}

      <div className="ev-filter-field">

        <label>Registration type</label>

        <div
          className="ev-filter-options"
          role="group"
          aria-label="Registration type"
        >

          {TYPE_FILTERS.map((item) => (

            <button
              key={item.value}
              type="button"
              className={`ev-filter-option ${
                type === item.value
                  ? "is-selected"
                  : ""
              }`}
              aria-pressed={type === item.value}
              onClick={() => setType(item.value)}
            >

              <span>{item.label}</span>

              {type === item.value && (

                <Check
                  size={14}
                  aria-hidden="true"
                />

              )}

            </button>

          ))}

        </div>

      </div>


      {/* FOOTER */}

      <div className="ev-filter-footer">

        <button
          type="button"
          className="ev-reset-button"
          onClick={onReset}
        >
          Reset filters
        </button>

        <button
          type="button"
          className="ev-primary-button"
          onClick={onClose}
        >
          Done
        </button>

      </div>

    </motion.div>
  );
}


// ============================================================
// EMPTY STATE
// ============================================================

function EmptyEvents({
  hasEvents,
  onReset,
  onCreate,
}) {
  const Icon = hasEvents
    ? Search
    : CalendarPlus;

  return (
    <div className="ev-empty">

      <div className="ev-empty-icon">

        <Icon
          size={27}
          strokeWidth={1.4}
          aria-hidden="true"
        />

      </div>

      <h3>

        {hasEvents
          ? "No matching events"
          : "Create your first event"}

      </h3>

      <p>

        {hasEvents
          ? "Try a different search or adjust your filters."
          : "Your created events will appear in this workspace."}

      </p>

      <button
        type="button"
        className="ev-primary-button"
        onClick={hasEvents ? onReset : onCreate}
      >

        {!hasEvents && (
          <Plus
            size={16}
            aria-hidden="true"
          />
        )}

        {hasEvents
          ? "Clear filters"
          : "Create event"}

      </button>

    </div>
  );
}


// ============================================================
// STATUS FILTER TABS
// ============================================================

function StatusTabs({
  status,
  counts,
  onChange,
}) {
  const reduceMotion = useReducedMotion();

  return (
    <nav
      className="ev-status-tabs"
      aria-label="Filter events by status"
    >

      {STATUS_FILTERS.map((item) => (

        <button
          key={item.value}
          type="button"
          className={`ev-status-tab ${
            status === item.value
              ? "is-active"
              : ""
          }`}
          aria-pressed={status === item.value}
          onClick={() => onChange(item.value)}
        >

          {item.label}

          <span>
            {counts[item.value] ?? 0}
          </span>

          {status === item.value && (

            <motion.i
              layoutId={
                reduceMotion
                  ? undefined
                  : "kitakit-event-status-tab"
              }
              transition={{
                duration: reduceMotion ? 0 : 0.25,
                ease: EASE,
              }}
              aria-hidden="true"
            />

          )}

        </button>

      ))}

    </nav>
  );
}


// ============================================================
// GRID / LIST TOGGLE
// ============================================================

function ViewSwitch({
  view,
  onChange,
}) {
  return (
    <div
      className="ev-view-switch"
      role="group"
      aria-label="Event display view"
    >

      <button
        type="button"
        className={
          view === "grid" ? "is-active" : ""
        }
        aria-label="Grid view"
        aria-pressed={view === "grid"}
        title="Grid view"
        onClick={() => onChange("grid")}
      >

        <LayoutGrid
          size={17}
          strokeWidth={1.7}
        />

      </button>

      <button
        type="button"
        className={
          view === "list" ? "is-active" : ""
        }
        aria-label="List view"
        aria-pressed={view === "list"}
        title="List view"
        onClick={() => onChange("list")}
      >

        <List
          size={19}
          strokeWidth={1.7}
        />

      </button>

    </div>
  );
}


// ============================================================
// MAIN EVENTS PAGE
// ============================================================

export default function Events() {
  const reduceMotion = useReducedMotion();

  const context = useOutletContext() || {};

  const {
    events: suppliedEvents = EMPTY_EVENTS,

    search: workspaceSearch = "",

    setSearch: setWorkspaceSearch,

    onCreateEvent,
    onManageEvent,
    onEditEvent,
    onReviewEvent,
    onShowRegistrationQR,
    onCancelEvent,

  } = context;


  // ==========================================================
  // SAFE EVENT DATA
  //
  // Uses the same event records supplied by OrganizerLayout.
  // Does not depend on a separate mockEvents import.
  // ==========================================================

  const events = useMemo(() => {

    if (!Array.isArray(suppliedEvents)) {
      return EMPTY_EVENTS;
    }

    return suppliedEvents.filter(
      (event) =>
        event &&
        typeof event === "object" &&
        event.id != null
    );

  }, [suppliedEvents]);


  // ==========================================================
  // PAGE STATE
  // ==========================================================

  const [search, setSearch] = useState("");

  const [status, setStatus] = useState("all");

  const [category, setCategory] = useState("all");

  const [type, setType] = useState("all");

  const [sort, setSort] = useState("newest");

  const [filtersOpen, setFiltersOpen] = useState(false);

  const [message, setMessage] = useState("");

  const filterRef = useRef(null);

  const filterTriggerRef = useRef(null);


  /* REMEMBER DISPLAY PREFERENCE */

  const [view, setView] = useState(() => {

    try {

      return localStorage.getItem(
        "kitakit-events-view"
      ) === "list"
        ? "list"
        : "grid";

    } catch {

      return "grid";

    }

  });


  // ==========================================================
  // PERSIST GRID / LIST PREFERENCE
  // ==========================================================

  useEffect(() => {

    try {

      localStorage.setItem(
        "kitakit-events-view",
        view
      );

    } catch {
      // Local storage is optional.
    }

  }, [view]);


  // ==========================================================
  // CLOSE FILTER PANEL
  // ==========================================================

  useEffect(() => {
    if (!filtersOpen) return;

    function handleOutside(pointerEvent) {

      if (
        filterRef.current &&
        !filterRef.current.contains(pointerEvent.target)
      ) {
        setFiltersOpen(false);
      }

    }

    function handleEscape(keyEvent) {

      if (keyEvent.key === "Escape") {

        setFiltersOpen(false);

        filterTriggerRef.current?.focus();

      }

    }

    document.addEventListener(
      "pointerdown",
      handleOutside
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {

      document.removeEventListener(
        "pointerdown",
        handleOutside
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );

    };

  }, [filtersOpen]);


  // ==========================================================
  // AVAILABLE EVENT CATEGORIES
  // ==========================================================

  const categories = useMemo(() => {

    return Array.from(

      new Set(

        events
          .map((event) =>
            String(event.category ?? "").trim()
          )
          .filter(Boolean)

      )

    ).sort((a, b) => a.localeCompare(b));

  }, [events]);


  // ==========================================================
  // EVENT STATUS COUNTS
  // ==========================================================

  const statusCounts = useMemo(() => {

    const counts = {
      all: events.length,
      draft: 0,
      upcoming: 0,
      ongoing: 0,
      completed: 0,
      cancelled: 0,
      unknown: 0,
    };

    events.forEach((event) => {

      const key = normalizeStatus(event.status);

      counts[key] = (counts[key] || 0) + 1;

    });

    return counts;

  }, [events]);


  // ==========================================================
  // SEARCH, FILTER, AND SORT
  // ==========================================================

  const filteredEvents = useMemo(() => {

    const localQuery = normalizeText(search);

    const globalQuery = normalizeText(workspaceSearch);

    return events

      .filter((event) => {

        const searchable = [

          event.name,
          event.category,
          event.venue,
          event.type,
          event.status,

          STATUS_LABELS[
            normalizeStatus(event.status)
          ],

          formatDate(event.date),

        ]
          .map((value) => normalizeText(value))
          .filter(Boolean)
          .join(" ");

        const matchesSearch =

          (
            !localQuery ||
            searchable.includes(localQuery)
          ) &&

          (
            !globalQuery ||
            searchable.includes(globalQuery)
          );

        const matchesStatus =
          status === "all" ||
          normalizeStatus(event.status) === status;

        const matchesCategory =
          category === "all" ||
          String(event.category ?? "").trim() === category;

        const matchesType =
          type === "all" ||
          normalizeText(event.type) === type;

        return (
          matchesSearch &&
          matchesStatus &&
          matchesCategory &&
          matchesType
        );

      })

      .sort((a, b) => {

        const dateA = getTimestamp(
          a.createdAt || a.date
        );

        const dateB = getTimestamp(
          b.createdAt || b.date
        );

        switch (sort) {

          case "oldest":

            return dateA - dateB;

          case "name-asc":

            return String(a.name || "")
              .localeCompare(
                String(b.name || "")
              );

          case "name-desc":

            return String(b.name || "")
              .localeCompare(
                String(a.name || "")
              );

          case "registrations":

            return (
              safeNumber(b.registered) -
              safeNumber(a.registered)
            );

          case "newest":
          default:

            return dateB - dateA;

        }

      });

  }, [
    events,
    search,
    workspaceSearch,
    status,
    category,
    type,
    sort,
  ]);


  const activeFilterCount =

    Number(category !== "all") +

    Number(type !== "all");


  // ==========================================================
  // FILTER HANDLERS
  // ==========================================================

  function resetAdvancedFilters() {

    setCategory("all");

    setType("all");

  }

  function resetFilters() {

    setSearch("");

    setStatus("all");

    setCategory("all");

    setType("all");

    setSort("newest");

    if (typeof setWorkspaceSearch === "function") {
      setWorkspaceSearch("");
    }

  }

  function closeFilters() {

    setFiltersOpen(false);

    filterTriggerRef.current?.focus();

  }


  // ==========================================================
  // CREATE EVENT
  // ==========================================================

  function handleCreate() {

    if (typeof onCreateEvent === "function") {

      onCreateEvent();

      return;

    }

    setMessage(
      "The Create Event module is not connected yet."
    );

  }


  // ==========================================================
  // MANAGE EVENT
  // ==========================================================

  function handleManage(event) {

    if (typeof onManageEvent === "function") {

      onManageEvent(event);

      return;

    }

    setMessage(
      `The management workspace for "${event.name}" is not connected yet.`
    );

  }


  // ==========================================================
  // EDIT EVENT
  // ==========================================================

  function handleEdit(event) {

    if (typeof onEditEvent === "function") {

      onEditEvent(event);

      return;

    }

    setMessage(
      `Editing for "${event.name}" is not connected yet.`
    );

  }


  // ==========================================================
  // REVIEW & PUBLISH EVENT
  // ==========================================================

  function handlePublish(event) {

    if (typeof onReviewEvent === "function") {

      onReviewEvent(event);

      return;

    }

    setMessage(
      "The event review and publishing module is not connected yet."
    );

  }


  // ==========================================================
  // COPY PUBLIC REGISTRATION LINK
  // ==========================================================

  async function handleCopyLink(event) {

    const link = event.registrationUrl;

    if (!link) {

      setMessage(
        "A public registration link has not been generated for this event."
      );

      return;

    }

    try {

      const url = new URL(
        link,
        window.location.origin
      );

      if (
        !["https:", "http:"].includes(url.protocol)
      ) {
        throw new Error("Invalid registration URL.");
      }

      await navigator.clipboard.writeText(url.href);

      setMessage("Registration link copied.");

    } catch {

      setMessage(
        "Unable to copy the registration link."
      );

    }

  }


  // ==========================================================
  // REGISTRATION QR CODE
  // ==========================================================

  function handleQR(event) {

    if (!event.registrationUrl) {

      setMessage(
        "Publish the event and generate its public registration link first."
      );

      return;

    }

    if (
      typeof onShowRegistrationQR === "function"
    ) {

      onShowRegistrationQR(event);

      return;

    }

    setMessage(
      "Registration QR code generation is not connected yet."
    );

  }


  // ==========================================================
  // CANCEL EVENT
  // ==========================================================

  function handleCancel(event) {

    if (typeof onCancelEvent === "function") {

      const confirmed = window.confirm(
        `Cancel "${event.name}"?`
      );

      if (confirmed) {
        onCancelEvent(event);
      }

      return;

    }

    setMessage(
      "Event cancellation is not connected yet. No event records were changed."
    );

  }


  const actions = {
    onManage: handleManage,
    onEdit: handleEdit,
    onCopyLink: handleCopyLink,
    onShowQR: handleQR,
    onPublish: handlePublish,
    onCancel: handleCancel,
  };


  // ==========================================================
  // AUTO-DISMISS FEEDBACK MESSAGE
  // ==========================================================

  useEffect(() => {

    if (!message) return;

    const timer = window.setTimeout(() => {

      setMessage("");

    }, 5000);

    return () => {

      window.clearTimeout(timer);

    };

  }, [message]);


  // ==========================================================
  // PAGE RENDER
  //
  // IMPORTANT:
  // No opacity-zero initial state on the main page.
  // Prevents the Events workspace from starting invisible.
  // ==========================================================

  return (
    <section className="org-events-page">


      {/* =====================================================
          01 — PAGE HEADER
      ===================================================== */}

      <header className="ev-page-header">

        <div className="ev-page-heading">

          <h1>Events</h1>

          <p>
            Create and manage your events.
          </p>

        </div>

        <button
          type="button"
          className="ev-primary-button ev-create-button"
          onClick={handleCreate}
        >

          <Plus
            size={17}
            strokeWidth={1.8}
            aria-hidden="true"
          />

          Create event

        </button>

      </header>


      {/* =====================================================
          02 — STATUS FILTERS
      ===================================================== */}

      <StatusTabs
        status={status}
        counts={statusCounts}
        onChange={setStatus}
      />


      {/* =====================================================
          03 — SEARCH AND FILTER TOOLBAR
      ===================================================== */}

      <div className="ev-toolbar">


        {/* SEARCH EVENTS */}

        <div className="ev-search">

          <Search
            size={17}
            strokeWidth={1.7}
            aria-hidden="true"
          />

          <input
            type="search"
            placeholder="Search events..."
            aria-label="Search events"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

          {search && (

            <button
              type="button"
              className="ev-search-clear"
              aria-label="Clear search"
              onClick={() => setSearch("")}
            >

              <X size={14} />

            </button>

          )}

        </div>


        <div className="ev-toolbar-actions">


          {/* SORT EVENTS */}

          <div className="ev-sort">

            <ArrowUpDown
              size={15}
              strokeWidth={1.7}
              aria-hidden="true"
            />

            <select
              value={sort}
              aria-label="Sort events"
              onChange={(event) =>
                setSort(event.target.value)
              }
            >

              {SORT_OPTIONS.map((item) => (

                <option
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </option>

              ))}

            </select>

            <ChevronDown
              size={14}
              strokeWidth={1.7}
              aria-hidden="true"
            />

          </div>


          {/* ADVANCED FILTERS */}

          <div
            ref={filterRef}
            className="ev-filter-wrapper"
          >

            <button
              ref={filterTriggerRef}
              type="button"
              className={`ev-secondary-button ${
                filtersOpen
                  ? "is-active"
                  : ""
              }`}
              aria-expanded={filtersOpen}
              onClick={() =>
                setFiltersOpen((value) => !value)
              }
            >

              <SlidersHorizontal
                size={16}
                strokeWidth={1.7}
                aria-hidden="true"
              />

              Filters

              {activeFilterCount > 0 && (

                <span className="ev-filter-count">
                  {activeFilterCount}
                </span>

              )}

            </button>

            <AnimatePresence>

              {filtersOpen && (

                <FilterPanel
                  categories={categories}
                  category={category}
                  setCategory={setCategory}
                  type={type}
                  setType={setType}
                  onReset={resetAdvancedFilters}
                  onClose={closeFilters}
                />

              )}

            </AnimatePresence>

          </div>


          {/* DISPLAY VIEW */}

          <ViewSwitch
            view={view}
            onChange={setView}
          />

        </div>

      </div>


      {/* =====================================================
          04 — ACTIVE FILTER LABELS
      ===================================================== */}

      {activeFilterCount > 0 && (

        <div className="ev-active-filters">

          {category !== "all" && (

            <button
              type="button"
              aria-label={`Remove ${category} filter`}
              onClick={() => setCategory("all")}
            >

              {category}

              <X size={13} />

            </button>

          )}

          {type !== "all" && (

            <button
              type="button"
              aria-label="Remove registration type filter"
              onClick={() => setType("all")}
            >

              {type === "free"
                ? "Free events"
                : "Paid events"}

              <X size={13} />

            </button>

          )}

          <button
            type="button"
            className="ev-clear-filters"
            onClick={resetAdvancedFilters}
          >
            Clear all
          </button>

        </div>

      )}


      {/* =====================================================
          05 — COLLECTION HEADING
      ===================================================== */}

      <div
        className="ev-collection-heading"
        aria-live="polite"
      >

        <span>

          <strong>
            {filteredEvents.length}
          </strong>

          {" "}

          {filteredEvents.length === 1
            ? "event"
            : "events"}

        </span>

        <span className="ev-collection-label">

          {status === "all"
            ? "Your event collection"
            : STATUS_LABELS[status] || "Events"}

        </span>

      </div>


      {/* =====================================================
          06 — EVENT COLLECTION
      ===================================================== */}

      {filteredEvents.length === 0 ? (

        <EmptyEvents
          hasEvents={events.length > 0}
          onReset={resetFilters}
          onCreate={handleCreate}
        />

      ) : view === "grid" ? (

        <div className="ev-grid">

          {filteredEvents.map((event) => (

            <EventCard
              key={event.id}
              event={event}
              actions={actions}
            />

          ))}

        </div>

      ) : (

        <EventList
          events={filteredEvents}
          actions={actions}
        />

      )}


      {/* =====================================================
          07 — FOOTER
      ===================================================== */}

      <footer className="ev-page-footer">

        <span>

          Showing {filteredEvents.length} of{" "}
          {events.length} events

        </span>

        <span>
          KITAKIT / Event workspace
        </span>

      </footer>


      {/* =====================================================
          08 — FEEDBACK MESSAGE
      ===================================================== */}

      <AnimatePresence>

        {message && (

          <motion.div
            className="ev-message"
            role="status"
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    y: 10,
                  }
            }
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              y: 6,
            }}
            transition={{
              duration: reduceMotion ? 0 : 0.25,
              ease: EASE,
            }}
          >

            <span>{message}</span>

            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setMessage("")}
            >

              <X size={17} />

            </button>

          </motion.div>

        )}

      </AnimatePresence>

    </section>
  );
}