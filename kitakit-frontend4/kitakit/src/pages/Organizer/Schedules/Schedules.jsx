
import {
  useState,
  useEffect,
  useMemo,
  useRef,
} from "react";

import {
  Link,
  useOutletContext,
} from "react-router-dom";

import {
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Save,
  Clock3,
  Settings2,
  X,
  Trash2,
  LoaderCircle,
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  Undo2,
} from "lucide-react";

import {
  windows,
  display,
  validate,
  toSchedule,
  toEventPatch,
  createId,
} from "./SchedulesData";

import "../Schedules/Schedules.css";


// ============================================================
// CALENDAR UTILITIES
// Philippine Standard Time (UTC+8)
// ============================================================

const pad = (number) =>
  String(number).padStart(2, "0");

const key = (date) =>
  `${date.getUTCFullYear()}-${pad(
    date.getUTCMonth() + 1
  )}-${pad(date.getUTCDate())}`;

const parse = (value) =>
  new Date(`${value.slice(0, 10)}T00:00:00Z`);

const add = (date, days) =>
  new Date(date.getTime() + days * 86400000);

const today = () =>
  new Date(Date.now() + 8 * 3600000)
    .toISOString()
    .slice(0, 10);

const fmt = (date, options) =>
  new Intl.DateTimeFormat("en-PH", {
    ...options,
    timeZone: "UTC",
  }).format(date);

const weekStart = (date) =>
  add(date, -((date.getUTCDay() + 6) % 7));

const monthStart = (date) =>
  new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      1
    )
  );

const monthMove = (date, amount) =>
  new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + amount,
      1
    )
  );

const daysOfMonth = (date) =>
  Array.from(
    { length: 42 },
    (_, index) =>
      add(weekStart(monthStart(date)), index)
  );

const minutes = (value) =>
  Number(value.slice(11, 13)) * 60 +
  Number(value.slice(14, 16));

function formatHour(hour, minute = 0) {
  const period = hour >= 12 ? "PM" : "AM";

  return `${hour % 12 || 12}:${pad(minute)} ${period}`;
}

function time(value) {
  if (!value) return "";

  return formatHour(
    Number(value.slice(11, 13)),
    Number(value.slice(14, 16))
  );
}

const kinds = {
  event: "Event duration",
  session: "Program session",
  registration: "Registration",
  checkin: "Check-in",
};


// ============================================================
// CALENDAR PERIOD LABEL
// ============================================================

function periodLabel(date, view) {
  if (view === "Day") {
    return fmt(date, {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  if (view === "Week") {
    const start = weekStart(date);
    const end = add(start, 6);

    if (
      start.getUTCMonth() === end.getUTCMonth() &&
      start.getUTCFullYear() === end.getUTCFullYear()
    ) {
      return `${fmt(start, {
        month: "long",
      })} ${start.getUTCDate()}–${end.getUTCDate()}, ${end.getUTCFullYear()}`;
    }

    if (
      start.getUTCFullYear() !== end.getUTCFullYear()
    ) {
      return `${fmt(start, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })} – ${fmt(end, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}`;
    }

    return `${fmt(start, {
      month: "short",
      day: "numeric",
    })} – ${fmt(end, {
      month: "short",
      day: "numeric",
      year: "numeric",
    })}`;
  }

  return fmt(date, {
    month: "long",
    year: "numeric",
  });
}


// ============================================================
// CALENDAR ENTRIES
// ============================================================

function entries(event) {
  if (!event) return [];

  return [
    {
      id: "event",
      title: event.name,
      kind: "event",
      start: event.start,
      end: event.end,
    },
    {
      id: "registration",
      title: "Registration deadline",
      kind: "registration",
      start: event.registrationClose,
      end: event.registrationClose,
    },
    {
      id: "checkin",
      title: "Attendance check-in",
      kind: "checkin",
      start: event.checkInOpen,
      end: event.checkInClose,
    },
    ...event.sessions.map((session) => ({
      ...session,
      kind: "session",
    })),
  ]
    .filter((item) => item.start && item.end)
    .sort((a, b) =>
      a.start.localeCompare(b.start)
    );
}

function onDay(item, date) {
  const dateKey = key(date);

  return (
    item.start.slice(0, 10) <= dateKey &&
    (
      item.end === item.start
        ? item.end.slice(0, 10) >= dateKey
        : item.end > `${dateKey}T00:00`
    )
  );
}


// ============================================================
// SESSION CONFLICT DETECTION
//
// Overlaps are warnings, not automatic restrictions.
// Parallel sessions may be intentional.
// ============================================================

function findConflicts(sessions = []) {
  const valid = sessions.filter(
    (session) => session.start && session.end
  );

  const conflicts = [];

  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      const first = valid[i];
      const second = valid[j];

      if (
        first.start < second.end &&
        second.start < first.end
      ) {
        conflicts.push({
          first,
          second,
        });
      }
    }
  }

  return conflicts;
}


// ============================================================
// MINI CALENDAR
// ============================================================

function MiniCalendar({
  date,
  items,
  onSelect,
}) {
  const [month, setMonth] = useState(
    monthStart(date)
  );

  useEffect(() => {
    setMonth(monthStart(date));
  }, [date]);

  return (
    <section className="kc-mini">

      <div className="kc-mini-head">

        <h2>
          {fmt(month, {
            month: "long",
            year: "numeric",
          })}
        </h2>

        <div className="kc-nav">

          <button
            type="button"
            aria-label="Previous month"
            onClick={() =>
              setMonth((previous) =>
                monthMove(previous, -1)
              )
            }
          >
            <ChevronLeft />
          </button>

          <button
            type="button"
            aria-label="Next month"
            onClick={() =>
              setMonth((previous) =>
                monthMove(previous, 1)
              )
            }
          >
            <ChevronRight />
          </button>

        </div>

      </div>

      <div className="kc-mini-grid">

        {["M", "T", "W", "T", "F", "S", "S"].map(
          (day, index) => (
            <small key={index}>{day}</small>
          )
        )}

        {daysOfMonth(month).map((day) => {

          const hasActivity = items.some(
            (item) => onDay(item, day)
          );

          const isSelected =
            key(day) === key(date);

          return (
            <button
              type="button"
              key={key(day)}
              aria-label={`${fmt(day, {
                dateStyle: "full",
              })}${hasActivity ? ", scheduled activities" : ""}`}
              aria-pressed={isSelected}
              className={[
                day.getUTCMonth() !==
                  month.getUTCMonth() && "outside",

                key(day) === today() && "today",

                hasActivity && "has-activity",

                isSelected && "is-selected",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSelect(day)}
            >

              {day.getUTCDate()}

              {hasActivity && (
                <i
                  className="kc-activity-dot"
                  aria-hidden="true"
                />
              )}

            </button>
          );
        })}

      </div>

      <div className="kc-mini-hint">
        <i />
        Scheduled activity
      </div>

    </section>
  );
}


// ============================================================
// CALENDAR ENTRY
// ============================================================

function Entry({
  item,
  onEdit,
  compact = false,
  disabled = false,
}) {
  return (
    <button
      type="button"
      className={[
        "kc-entry",
        `kc-${item.kind}`,
        item.conflict && "has-conflict",
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={disabled}
      onClick={() => onEdit(item)}
      title={[
        item.title,
        display(item.start),

        item.end !== item.start
          ? display(item.end)
          : "",

        item.speaker,

        item.conflict
          ? "Overlapping program session"
          : "",
      ]
        .filter(Boolean)
        .join(" · ")}
    >

      <span className="kc-entry-label">

        {kinds[item.kind]}

        {item.conflict && (
          <AlertTriangle
            size={11}
            aria-label="Schedule overlap"
          />
        )}

      </span>

      <strong>{item.title}</strong>

      {!compact && (
        <>
          <small>
            {time(item.start)}

            {item.end !== item.start &&
              ` – ${time(item.end)}`}
          </small>

          {item.speaker && (
            <small className="kc-entry-speaker">
              {item.speaker}
            </small>
          )}
        </>
      )}

    </button>
  );
}


// ============================================================
// DAY AND WEEK VIEW
//
// Arrange overlapping activities side by side.
// ============================================================

function positionItems(items, day) {
  const dateKey = key(day);

  const positioned = items
    .filter(
      (item) =>
        item.kind !== "event" &&
        onDay(item, day)
    )
    .map((item) => {

      const start =
        item.start.slice(0, 10) < dateKey
          ? 0
          : minutes(item.start);

      const end =
        item.end.slice(0, 10) > dateKey
          ? 1440
          : minutes(item.end);

      return {
        ...item,

        startMinute: start,

        // Minimum visible height: 36 pixels.
        visualEnd: Math.min(
          1440,
          Math.max(start + 33.75, end)
        ),

        endMinute: end,
      };
    })
    .sort(
      (a, b) =>
        a.startMinute - b.startMinute ||
        a.visualEnd - b.visualEnd
    );

  const groups = [];

  let currentGroup = [];
  let groupEnd = -1;

  positioned.forEach((item) => {

    if (
      currentGroup.length &&
      item.startMinute >= groupEnd
    ) {
      groups.push(currentGroup);

      currentGroup = [];
      groupEnd = -1;
    }

    currentGroup.push(item);

    groupEnd = Math.max(
      groupEnd,
      item.visualEnd
    );
  });

  if (currentGroup.length) {
    groups.push(currentGroup);
  }

  return groups.flatMap((group) => {

    const lanes = [];

    const assigned = group.map((item) => {

      let lane = lanes.findIndex(
        (end) => end <= item.startMinute
      );

      if (lane === -1) {
        lane = lanes.length;
      }

      lanes[lane] = item.visualEnd;

      return {
        ...item,
        lane,
      };
    });

    return assigned.map((item) => ({
      ...item,
      laneCount: lanes.length,
    }));
  });
}


// ============================================================
// MAIN CALENDAR
// ============================================================

function Calendar({
  date,
  view,
  items,
  draft,
  saving,
  onEdit,
  onSelect,
  onAdd,
}) {
  const days =
    view === "Day"
      ? [date]
      : Array.from(
          { length: 7 },
          (_, index) =>
            add(weekStart(date), index)
        );


  // MONTH VIEW

  if (view === "Month") {
    return (
      <div className="kc-month">

        {[
          "Mon",
          "Tue",
          "Wed",
          "Thu",
          "Fri",
          "Sat",
          "Sun",
        ].map((day) => (
          <b key={day}>{day}</b>
        ))}

        {daysOfMonth(date).map((day) => {

          const dailyItems = items.filter(
            (item) => onDay(item, day)
          );

          return (
            <section
              key={key(day)}
              className={[
                day.getUTCMonth() !==
                  date.getUTCMonth() && "outside",

                key(day) === today() && "is-today",

                key(day) === key(date) &&
                  "is-selected-day",
              ]
                .filter(Boolean)
                .join(" ")}
            >

              <button
                type="button"
                className="kc-date-button"
                onClick={() => onSelect(day)}
                aria-label={`Open ${key(day)}`}
              >
                {day.getUTCDate()}
              </button>

              {dailyItems
                .slice(0, 3)
                .map((item) => (
                  <Entry
                    key={`${item.kind}-${item.id}`}
                    item={item}
                    onEdit={onEdit}
                    disabled={saving}
                    compact
                  />
                ))}

              {dailyItems.length > 3 && (
                <button
                  type="button"
                  className="kc-more-events"
                  onClick={() => onSelect(day)}
                >
                  +{dailyItems.length - 3} more
                </button>
              )}

            </section>
          );
        })}

      </div>
    );
  }


  // AGENDA VIEW

  if (view === "Agenda") {

    const list = items.filter(
      (item) =>
        item.end >= `${key(date)}T00:00`
    );

    const groups = new Map();

    list.forEach((item) => {

      const dateKey = item.start.slice(0, 10);

      if (!groups.has(dateKey)) {
        groups.set(dateKey, []);
      }

      groups.get(dateKey).push(item);
    });

    return (
      <div className="kc-agenda">

        {list.length ? (
          [...groups.entries()].map(
            ([dateKey, dailyItems]) => (

              <section
                className="kc-agenda-group"
                key={dateKey}
              >

                <header className="kc-agenda-date">

                  <strong>
                    {fmt(parse(dateKey), {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </strong>

                  <small>
                    {dailyItems.length} activities
                  </small>

                </header>

                {dailyItems.map((item) => (

                  <div
                    className="kc-agenda-row"
                    key={`${item.kind}-${item.id}`}
                  >

                    <small>
                      {time(item.start)}
                    </small>

                    <Entry
                      item={item}
                      onEdit={onEdit}
                      disabled={saving}
                    />

                  </div>
                ))}

              </section>
            )
          )
        ) : (
          <div className="kc-empty">

            <CalendarDays size={32} />

            <strong>No upcoming activities</strong>

            <p>
              Select another date or go to the
              event schedule.
            </p>

          </div>
        )}

      </div>
    );
  }


  // DAY AND WEEK VIEW

  const slots = Array.from(
    { length: 24 },
    (_, hour) => hour
  );

  return (
    <div
      className="kc-calendar-scroll"
      tabIndex={0}
      aria-label="Calendar time grid"
    >

      <div
        className="kc-timegrid"
        style={{ "--days": days.length }}
      >

        <div className="kc-dayhead kc-zone">
          UTC+8
        </div>

        {days.map((day) => (
          <div
            className={[
              "kc-dayhead",
              key(day) === today() && "is-today",
            ]
              .filter(Boolean)
              .join(" ")}
            key={key(day)}
          >

            <small>
              {fmt(day, {
                weekday: "short",
              })}
            </small>

            <button
              type="button"
              aria-label={`Open ${key(day)}`}
              className={
                key(day) === key(date)
                  ? "selected"
                  : ""
              }
              onClick={() => onSelect(day)}
            >
              {day.getUTCDate()}
            </button>

          </div>
        ))}


        {/* EVENT DURATION */}

        <div className="kc-all-label">
          Event
        </div>

        {days.map((day) => (

          <div
            className="kc-all"
            key={key(day)}
          >

            {items
              .filter(
                (item) =>
                  item.kind === "event" &&
                  onDay(item, day)
              )
              .map((item) => (

                <Entry
                  key={item.id}
                  item={item}
                  onEdit={onEdit}
                  disabled={saving}
                  compact
                />

              ))}

          </div>
        ))}


        {/* HOUR LABELS */}

        <div className="kc-hours">

          {slots.map((hour) => (
            <div key={hour}>
              {formatHour(hour)}
            </div>
          ))}

        </div>


        {/* DAILY CALENDAR COLUMNS */}

        {days.map((day) => {

          const dailyItems =
            positionItems(items, day);

          return (
            <div
              className="kc-daycol"
              key={key(day)}
            >

              {slots.map((hour) => {

                const slotStart =
                  `${key(day)}T${pad(hour)}:00`;

                const slotEnd =
                  hour === 23
                    ? `${key(add(day, 1))}T00:00`
                    : `${key(day)}T${pad(hour + 1)}:00`;

                const available =
                  slotStart < draft.end &&
                  slotEnd > draft.start;

                return (
                  <button
                    type="button"
                    className="kc-slot"
                    key={hour}
                    disabled={!available || saving}
                    aria-label={`Add session ${key(day)} ${formatHour(hour)}`}
                    title={
                      available
                        ? `Add session at ${formatHour(hour)}`
                        : "Outside event duration"
                    }
                    onClick={() => onAdd(day, hour)}
                  />
                );
              })}


              {dailyItems.map((item) => (

                <div
                  className={`kc-position kc-lane-position lane-${item.kind}`}
                  key={`${item.kind}-${item.id}`}
                  style={{
                    top:
                      `${item.startMinute / 60 * 64}px`,

                    height:
                      `${Math.max(
                        1,
                        (item.visualEnd -
                          item.startMinute) / 60 * 64
                      )}px`,

                    "--lane-left":
                      `${item.lane / item.laneCount * 100}%`,

                    "--lane-width":
                      `${100 / item.laneCount}%`,
                  }}
                >

                  <Entry
                    item={item}
                    onEdit={onEdit}
                    disabled={saving}
                  />

                </div>

              ))}

            </div>
          );
        })}

      </div>

    </div>
  );
}


// ============================================================
// SESSION AND SCHEDULE EDITOR
// ============================================================

function Editor({
  editor,
  draft,
  onClose,
  onApply,
  onRemove,
}) {
  const ref = useRef(null);

  const [value, setValue] = useState(
    editor.value
  );

  const [error, setError] = useState("");

  useEffect(() => {
    const element = ref.current;

    element.showModal();

    return () => {
      if (element.open) {
        element.close();
      }
    };
  }, []);

  const windowConfig = windows.find(
    (window) =>
      window.fields[0][0] === editor.type
  );

  const isSession = !windowConfig;

  const fields = windowConfig
    ? windowConfig.fields
    : [
        ["start", "Starts"],
        ["end", "Ends"],
      ];

  const update = (field, nextValue) => {

    setValue((previous) => ({
      ...previous,
      [field]: nextValue,
    }));

    setError("");
  };


  // LIVE CONFLICT PREVIEW

  const conflicts = isSession
    ? draft.sessions.filter(
        (session) =>
          session.id !== value.id &&
          value.start &&
          value.end &&
          value.end > value.start &&
          value.start < session.end &&
          value.end > session.start
      )
    : [];


  function submit(event) {

    event.preventDefault();

    let candidate;

    if (windowConfig) {

      candidate = {
        ...draft,
        ...value,
      };

    } else {

      const session = {
        ...value,
        id: value.id ?? createId(),
        title: value.title.trim(),
        speaker: value.speaker?.trim() || "",
      };

      candidate = {
        ...draft,

        sessions: [
          ...draft.sessions.filter(
            (item) => item.id !== session.id
          ),
          session,
        ].sort((a, b) =>
          a.start.localeCompare(b.start)
        ),
      };
    }

    const message = validate(candidate);

    if (message) {
      setError(message);
      return;
    }

    onApply(candidate);
  }


  return (
    <dialog
      ref={ref}
      className="kc-dialog"
      aria-labelledby="kc-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >

      <form onSubmit={submit}>

        <header>

          <div>

            <small>EVENT SCHEDULE</small>

            <h2 id="kc-dialog-title">
              {windowConfig
                ? windowConfig.title
                : value.id != null
                  ? "Edit session"
                  : "Add session"}
            </h2>

          </div>

          <button
            type="button"
            aria-label="Close editor"
            onClick={onClose}
          >
            <X />
          </button>

        </header>

        <p className="kc-muted">
          {draft.name} · Philippine time (UTC+8)
        </p>


        {/* SESSION INFORMATION */}

        {isSession && (
          <>

            <label>

              Session title

              <input
                required
                autoFocus
                maxLength={120}
                placeholder="e.g. Opening ceremony"
                value={value.title || ""}
                onChange={(event) =>
                  update("title", event.target.value)
                }
              />

            </label>

            <label>

              Speaker / Facilitator

              <input
                maxLength={120}
                placeholder="Optional"
                value={value.speaker || ""}
                onChange={(event) =>
                  update("speaker", event.target.value)
                }
              />

            </label>

          </>
        )}


        {/* DATE AND TIME FIELDS */}

        {fields.map(([field, label]) => (

          <label key={field}>

            {label}

            <input
              required
              type="datetime-local"
              value={value[field] || ""}

              min={
                isSession
                  ? field === "end"
                    ? value.start || draft.start
                    : draft.start
                  : undefined
              }

              max={
                isSession
                  ? draft.end
                  : undefined
              }

              onChange={(event) =>
                update(field, event.target.value)
              }
            />

          </label>

        ))}


        {/* ALLOWED EVENT PERIOD */}

        {isSession && (

          <div className="kc-editor-hint">

            <Clock3 size={15} />

            <div>

              <strong>Event duration</strong>

              <small>
                {display(draft.start)}
                {" – "}
                {display(draft.end)}
              </small>

            </div>

          </div>

        )}


        {/* CONFLICT WARNING */}

        {conflicts.length > 0 && (

          <div
            className="kc-warning"
            role="status"
          >

            <AlertTriangle size={18} />

            <div>

              <strong>Overlapping schedule</strong>

              <p>
                This session overlaps with:
              </p>

              {conflicts.map((session) => (
                <small key={session.id}>
                  {session.title} ·{" "}
                  {time(session.start)}
                  {" – "}
                  {time(session.end)}
                </small>
              ))}

              <small>
                Continue if these are intentional
                parallel sessions.
              </small>

            </div>

          </div>

        )}


        {/* VALIDATION ERRORS */}

        {error && (
          <p
            className="kc-error"
            role="alert"
          >
            {error}
          </p>
        )}


        {/* EDITOR ACTIONS */}

        <footer>

          {isSession && value.id != null && (

            <button
              type="button"
              className="kc-danger"
              onClick={() => onRemove(value.id)}
            >
              <Trash2 size={16} />
              Remove
            </button>

          )}

          <button
            type="button"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="kc-primary"
          >
            Apply changes
          </button>

        </footer>

      </form>

    </dialog>
  );
}


// ============================================================
// MAIN SCHEDULES PAGE
// ============================================================

export default function Schedules() {

  // SHARED ORGANIZER DATA

  const context = useOutletContext() || {};

const {
    events: sharedEvents = [],
    onUpdateEvent,
    eventsLoading = false,
    storageError = "",
  } = context;


  // PUBLISHED EVENTS ONLY

  const events = useMemo(() => {

    if (!Array.isArray(sharedEvents)) {
      return [];
    }

    return sharedEvents
      .filter(
        (event) =>
          event.id != null &&
          String(event.status).toLowerCase() ===
            "published" &&
          event.startDate &&
          event.startTime &&
          event.endDate &&
          event.endTime
      )
      .map(toSchedule)
      .filter(
        (event) =>
          event.start &&
          event.end &&
          !Number.isNaN(parse(event.start).getTime()) &&
          event.end > event.start
      )
      .sort((a, b) =>
        a.start.localeCompare(b.start)
      );

  }, [sharedEvents]);


  // PAGE STATE

  const [selectedId, setSelectedId] =
    useState(null);

  const [localDraft, setLocalDraft] =
    useState(null);

  const [date, setDate] = useState(
    () => parse(today())
  );

  const [view, setView] = useState("Week");

  const [editor, setEditor] = useState(null);

  const [notice, setNotice] = useState(null);

  const [saving, setSaving] = useState(false);

  const scrollRef = useRef(null);

  const requestLock = useRef(false);


  // ACTIVE EVENT

  const selectedEvent =
    events.find(
      (event) =>
        String(event.id) === String(selectedId)
    ) ||
    events[0] ||
    null;

  const draft =
    localDraft &&
    selectedEvent &&
    String(localDraft.id) ===
      String(selectedEvent.id)
      ? localDraft
      : selectedEvent;

  const dirty = Boolean(
    localDraft &&
    selectedEvent &&
    JSON.stringify(draft) !==
      JSON.stringify(selectedEvent)
  );


  // SCHEDULE CONFLICTS

  const conflicts = useMemo(
    () => findConflicts(draft?.sessions),
    [draft]
  );

  const conflictIds = useMemo(
    () =>
      new Set(
        conflicts.flatMap(
          ({ first, second }) => [
            first.id,
            second.id,
          ]
        )
      ),
    [conflicts]
  );

  const items = useMemo(
    () =>
      entries(draft).map((item) => ({
        ...item,

        conflict:
          item.kind === "session" &&
          conflictIds.has(item.id),
      })),
    [draft, conflictIds]
  );


  // INITIAL EVENT DATE

  const activeId = selectedEvent?.id;
  const activeStart = selectedEvent?.start;

  useEffect(() => {

    if (activeStart) {
      setDate(parse(activeStart));
    }

  }, [activeId, activeStart]);


  // SMART CALENDAR SCROLL
  //
  // Automatically reveal the first visible activity
  // instead of always scrolling to 7:00 AM.

  useEffect(() => {

    if (view !== "Week" && view !== "Day") {
      return;
    }

    const element =
      scrollRef.current?.querySelector(
        ".kc-calendar-scroll"
      );

    if (!element) return;

    const visibleDays =
      view === "Day"
        ? [date]
        : Array.from(
            { length: 7 },
            (_, index) =>
              add(weekStart(date), index)
          );

    const activityMinutes =
      visibleDays.flatMap((day) =>
        items
          .filter(
            (item) =>
              item.kind !== "event" &&
              onDay(item, day)
          )
          .map((item) =>
            item.start.slice(0, 10) < key(day)
              ? 0
              : minutes(item.start)
          )
      );

    const firstMinute =
      activityMinutes.length
        ? Math.min(...activityMinutes)
        : 8 * 60;

    element.scrollTop = Math.max(
      0,
      (firstMinute / 60 - 1) * 64
    );

  }, [view, date, activeId, items]);


  // BROWSER REFRESH PROTECTION

  useEffect(() => {

    if (!dirty) return;

    function beforeUnload(event) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener(
      "beforeunload",
      beforeUnload
    );

    return () => {
      window.removeEventListener(
        "beforeunload",
        beforeUnload
      );
    };

  }, [dirty]);


  // NOTIFICATION HELPER

  function notify(message, type = "success") {
    setNotice({
      message,
      type,
    });
  }


  // SELECT EVENT

  function choose(id) {

    if (saving) return;

    if (
      dirty &&
      !window.confirm(
        "Discard unsaved schedule changes?"
      )
    ) {
      return;
    }

    const event = events.find(
      (item) =>
        String(item.id) === String(id)
    );

    if (!event) return;

    setSelectedId(event.id);
    setLocalDraft(null);
    setDate(parse(event.start));
    setEditor(null);
    setNotice(null);
  }


  // CALENDAR NAVIGATION

  function move(amount) {

    setDate((previous) => {

      if (view === "Month") {
        return monthMove(previous, amount);
      }

      return add(
        previous,
        amount * (view === "Week" ? 7 : 1)
      );
    });
  }


  // GO DIRECTLY TO THE EVENT

  function goToEvent() {

    if (!draft?.start) return;

    setDate(parse(draft.start));

    if (view === "Agenda") {
      setView("Week");
    }
  }


  // EDIT SCHEDULE WINDOW

  function editWindow(type) {

    if (!draft || saving) return;

    const config = windows.find(
      (window) =>
        window.fields[0][0] === type
    );

    if (!config) return;

    setEditor({
      type,

      value: Object.fromEntries(
        config.fields.map(([field]) => [
          field,
          draft[field] || "",
        ])
      ),
    });
  }


  // EDIT CALENDAR ITEM

  function editItem(item) {

    if (saving || !draft) return;

    if (item.kind === "session") {

      const session = draft.sessions.find(
        (entry) => entry.id === item.id
      );

      if (!session) return;

      setEditor({
        type: "session",
        value: { ...session },
      });

      return;
    }

    editWindow({
      event: "start",
      registration: "registrationClose",
      checkin: "checkInOpen",
    }[item.kind]);
  }


  // ADD SESSION
  //
  // Default to a useful time inside the event.
  // Calendar slots outside the event are disabled.

  function newSession(day, hour) {

    if (!draft || saving) return;

    let start;

    if (
      day instanceof Date &&
      typeof hour === "number"
    ) {

      const requested =
        `${key(day)}T${pad(hour)}:00`;

      start =
        requested < draft.start
          ? draft.start
          : requested;

    } else {

      const lastEnd = draft.sessions.reduce(
        (latest, session) =>
          session.end > latest
            ? session.end
            : latest,
        draft.start
      );

      start =
        lastEnd < draft.end
          ? lastEnd
          : draft.start;
    }

    if (start >= draft.end) {

      notify(
        "Choose a time within the event duration.",
        "error"
      );

      return;
    }

    const endDate = new Date(`${start}:00Z`);

    endDate.setUTCMinutes(
      endDate.getUTCMinutes() + 60
    );

    const suggestedEnd =
      endDate.toISOString().slice(0, 16);

    const end =
      suggestedEnd > draft.end
        ? draft.end
        : suggestedEnd;

    setEditor({
      type: "session",

      value: {
        title: "",
        speaker: "",
        start,
        end,
      },
    });
  }


  // APPLY EDITOR CHANGES

  function apply(candidate) {

    setLocalDraft(candidate);
    setEditor(null);
    setNotice(null);
  }


  // REMOVE SESSION

  function removeSession(id) {

    if (draft.sessions.length <= 1) {

      setEditor(null);

      notify(
        "Keep at least one program session.",
        "error"
      );

      return;
    }

    if (
      !window.confirm(
        "Remove this program session?"
      )
    ) {
      return;
    }

    apply({
      ...draft,

      sessions: draft.sessions.filter(
        (session) => session.id !== id
      ),
    });
  }


  // DISCARD UNSAVED CHANGES

  function discardChanges() {

    if (!dirty || saving) return;

    if (
      !window.confirm(
        "Restore the last saved schedule?"
      )
    ) {
      return;
    }

    setLocalDraft(null);

    notify(
      "Unsaved changes discarded.",
      "neutral"
    );
  }


  // SAVE EXISTING EVENT SCHEDULE

  async function save() {

    if (
      requestLock.current ||
      !dirty ||
      !draft
    ) {
      return;
    }

    const error = validate(draft);

    if (error) {
      notify(error, "error");
      return;
    }

    if (storageError) {

      notify(
        "Event storage is unavailable.",
        "error"
      );

      return;
    }

    if (typeof onUpdateEvent !== "function") {

      notify(
        "Schedule storage is not connected.",
        "error"
      );

      return;
    }

    const originalEvent = sharedEvents.find(
      (event) =>
        String(event.id) === String(draft.id)
    );

    if (!originalEvent) {

      notify(
        "This event is no longer available.",
        "error"
      );

      return;
    }

    requestLock.current = true;

    setSaving(true);
    setNotice(null);

    try {

      const patch = toEventPatch(draft);

      patch.attendance = {
        ...originalEvent.attendance,
        ...patch.attendance,
      };

      const updated = await onUpdateEvent({
        ...originalEvent,
        ...patch,
        id: originalEvent.id,
      });

      if (
        !updated ||
        String(updated.id) !== String(draft.id)
      ) {
        throw new Error(
          "Unable to confirm the schedule update."
        );
      }

      setLocalDraft(null);

      notify(
        "Event schedule updated successfully."
      );

    } catch (error) {

      notify(
        error?.message ||
          "Unable to save the schedule.",
        "error"
      );

    } finally {

      requestLock.current = false;

      setSaving(false);
    }
  }


  // LOADING STATE

  if (eventsLoading) {
    return (
      <section className="kk-calendar">

        <div className="kc-empty">

          <LoaderCircle
            size={28}
            className="kc-spinner"
          />

          <h2>Loading schedules</h2>

          <p>Retrieving your events.</p>

        </div>

      </section>
    );
  }


  // EMPTY STATE

  if (!draft) {
    return (
      <section className="kk-calendar">

        <header className="kc-header">

          <div>

            <span className="kc-eyebrow">
              EVENT PLANNING
            </span>

            <h1>
              Schedules<span>.</span>
            </h1>

            <p>
              Plan every moment, from
              registration to check-in.
            </p>

          </div>

        </header>

        <main className="kc-main">

          <div className="kc-empty">

            <CalendarDays
              size={40}
              strokeWidth={1.4}
            />

            <h2>
              {storageError
                ? "Unable to load events"
                : "No scheduled events"}
            </h2>

            <p>
              {storageError ||
                "Create and publish an event to manage its schedule here."}
            </p>

            {!storageError && (
              <Link
                to="/organizer/events/create"
                className="kc-primary kc-empty-link"
              >
                <Plus size={17} />
                Create event
              </Link>
            )}

          </div>

        </main>

      </section>
    );
  }


  // MAIN PAGE

  return (
    <section className="kk-calendar">


      {/* PAGE HEADER */}

      <header className="kc-header">

        <div>

          <span className="kc-eyebrow">
            EVENT PLANNING
          </span>

          <h1>
            Schedules<span>.</span>
          </h1>

          <p>
            Plan every moment, from
            registration to check-in.
          </p>

        </div>

        <div className="kc-actions">

          {dirty && (

            <button
              type="button"
              disabled={saving}
              aria-label="Discard unsaved changes"
              title="Discard unsaved changes"
              onClick={discardChanges}
            >
              <Undo2 size={16} />
              Discard
            </button>

          )}

          <button
            type="button"
            disabled={!dirty || saving}
            onClick={save}
          >

            {saving ? (

              <LoaderCircle
                size={16}
                className="kc-spinner"
              />

            ) : (

              <Save size={16} />

            )}

            {saving
              ? "Saving..."
              : "Save schedule"}

          </button>

          <button
            type="button"
            className="kc-primary"
            disabled={saving}
            onClick={() => newSession()}
          >
            <Plus size={17} />
            Add session
          </button>

        </div>

      </header>


      {/* STATUS MESSAGE */}

      {notice && (

        <div
          className={`kc-status kc-status-${notice.type}`}
          role={
            notice.type === "error"
              ? "alert"
              : "status"
          }
        >

          {notice.type === "error" ? (

            <AlertTriangle size={17} />

          ) : (

            <CheckCircle2 size={17} />

          )}

          <span>{notice.message}</span>

          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setNotice(null)}
          >
            <X size={15} />
          </button>

        </div>

      )}


      {/* SCHEDULE WORKSPACE */}

      <div className="kc-workspace">


        {/* LEFT SIDEBAR */}

        <aside className="kc-side">

          <label>

            Active event

            <select
              value={String(draft.id)}
              disabled={saving}
              onChange={(event) =>
                choose(event.target.value)
              }
            >

              {events.map((event) => (
                <option
                  key={event.id}
                  value={String(event.id)}
                >
                  {event.name}
                </option>
              ))}

            </select>

          </label>


          {/* QUICK EVENT INFORMATION */}

          <div className="kc-event-context">

            <CalendarDays size={16} />

            <div>

              <strong>
                {fmt(parse(draft.start), {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </strong>

              <small>
                {time(draft.start)}
                {" – "}
                {draft.start.slice(0, 10) ===
                draft.end.slice(0, 10)
                  ? time(draft.end)
                  : display(draft.end)}
              </small>

            </div>

          </div>


          {/* MINI CALENDAR */}

          <MiniCalendar
            date={date}
            items={items}
            onSelect={setDate}
          />


          {/* SCHEDULE SUMMARY */}

          <section className="kc-summary">

            <h2>Schedule summary</h2>

            <div className="kc-summary-count">

              <CalendarClock size={22} />

              <strong>
                {draft.sessions.length}
              </strong>

              <span>Program sessions</span>

            </div>

            {windows.map(
              ({
                title,
                icon: Icon,
                fields,
              }) => (

                <button
                  type="button"
                  className="kc-window"
                  disabled={saving}
                  key={title}
                  title={`Edit ${title}`}
                  onClick={() =>
                    editWindow(fields[0][0])
                  }
                >

                  <Icon size={17} />

                  <span>

                    <strong>{title}</strong>

                    {fields.map(([field, label]) => (

                      <small key={field}>

                        {label}:{" "}
                        {display(draft[field])}

                      </small>

                    ))}

                  </span>

                  <Settings2 size={14} />

                </button>
              )
            )}

          </section>


          {/* CONFLICT SUMMARY */}

          {conflicts.length > 0 && (

            <div className="kc-warning">

              <AlertTriangle size={18} />

              <div>

                <strong>
                  {conflicts.length} schedule{" "}
                  {conflicts.length === 1
                    ? "overlap"
                    : "overlaps"}
                </strong>

                <small>
                  Review the highlighted
                  program sessions.
                </small>

                {conflicts.slice(0, 3).map(
                  ({ first, second }) => (
                    <small
                      key={`${first.id}-${second.id}`}
                    >
                      {first.title} / {second.title}
                    </small>
                  )
                )}

              </div>

            </div>

          )}


          {/* CALENDAR LEGEND */}

          <div className="kc-legend">

            {Object.entries(kinds).map(
              ([value, label]) => (

                <span
                  key={value}
                  className={`kc-${value}`}
                >
                  <i />
                  {label}
                </span>

              )
            )}

          </div>

        </aside>


        {/* MAIN CALENDAR */}

        <main
          className="kc-main"
          ref={scrollRef}
        >


          {/* CALENDAR TOOLBAR */}

          <div className="kc-toolbar">

            <div className="kc-nav">

              <button
                type="button"
                onClick={() => setDate(parse(today()))}
              >
                Today
              </button>

              <button
                type="button"
                className="kc-go-event"
                onClick={goToEvent}
                title="Go to event start date"
              >
                <LocateFixed size={15} />
                <span>Event</span>
              </button>

              <button
                type="button"
                aria-label="Previous period"
                onClick={() => move(-1)}
              >
                <ChevronLeft />
              </button>

              <button
                type="button"
                aria-label="Next period"
                onClick={() => move(1)}
              >
                <ChevronRight />
              </button>

            </div>

            <h2>
              {periodLabel(date, view)}
            </h2>

            <div className="kc-views">

              {[
                "Day",
                "Week",
                "Month",
                "Agenda",
              ].map((value) => (

                <button
                  type="button"
                  key={value}
                  aria-pressed={view === value}
                  onClick={() => setView(value)}
                >
                  {value}
                </button>

              ))}

            </div>

          </div>


          {/* QUICK USAGE GUIDE */}

          <div className="kc-calendar-guide">

            <span>
              <Plus size={13} />
              Click an available time slot
              to add a session.
            </span>

            <span>
              <Settings2 size={13} />
              Click an activity to edit.
            </span>

          </div>


          {/* CALENDAR CONTENT */}

          <Calendar
            date={date}
            view={view}
            items={items}
            draft={draft}
            saving={saving}
            onEdit={editItem}
            onAdd={newSession}
            onSelect={(day) => {

              setDate(day);

              if (view === "Month") {
                setView("Day");
              }
            }}
          />


          {/* CALENDAR FOOTER */}

          <footer className="kc-foot">

            <Clock3 size={14} />

            Philippine Standard Time (UTC+8)

            <span
              className={[
                "kc-save-indicator",
                dirty && "is-dirty",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-live="polite"
            >

              {saving ? (

                <>
                  <LoaderCircle
                    size={13}
                    className="kc-spinner"
                  />
                  Saving schedule...
                </>

              ) : dirty ? (

                <>
                  <i />
                  Unsaved changes
                </>

              ) : (

                <>
                  <CheckCircle2 size={13} />
                  No unsaved changes
                </>

              )}

            </span>

          </footer>

        </main>

      </div>


      {/* SCHEDULE EDITOR */}

      {editor && (

        <Editor
          key={`${draft.id}-${editor.type}-${editor.value.id ?? "new"}`}
          editor={editor}
          draft={draft}
          onClose={() => setEditor(null)}
          onApply={apply}
          onRemove={removeSession}
        />

      )}

    </section>
  );
}
