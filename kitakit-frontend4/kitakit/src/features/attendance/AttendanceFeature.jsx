import { useRef, useState } from "react";
import {
  Link,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";

import RegistrationForm from "../attendance/RegistrationForm";

import EventPass from "./EventPass";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Copy,
  Download,
  LogIn,
  LogOut,
  MapPin,
  QrCode,
  ScanLine,
  Search,
  Ticket,
  Users,
} from "lucide-react";

import {
  attendanceStatus,
  formatEventTime,
  getRegistrationIssue,
  participantQrValue,
  recordKioskScan,
  registerParticipant,
  registrationPath,
  registrationUrl,
  STATUS_LABELS,
  useAttendanceData,
  usePublicRegistrationEvent,
} from "./attendanceStore";

import "./AttendanceFeature.css";
import WebcamScanner from "./WebcamScanner";

function downloadQr(container, filename) {
  const svg = container?.querySelector("svg");
  if (!svg) return;

  const source = new XMLSerializer().serializeToString(svg);

  const url = URL.createObjectURL(
    new Blob([source], {
      type: "image/svg+xml;charset=utf-8",
    })
  );

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function StatusBadge({ participant }) {
  const status = attendanceStatus(participant);

  return (
    <span className={`ka-status ka-status--${status}`}>
      <span aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function EventRegistrationShare({ event }) {
  const qrRef = useRef(null);
  const [message, setMessage] = useState("");
  const url = registrationUrl(event.id);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Registration link copied.");
    } catch {
      setMessage("Select the link below and copy it manually.");
    }
  }

  return (
    <section className="ka-card ka-share">
      <div className="ka-qr" ref={qrRef}>
        <QRCodeSVG
          value={url}
          size={140}
          level="M"
          marginSize={4}
          title={`Registration QR for ${event.title}`}
        />
      </div>

      <div className="ka-share-content">
        <div className="ka-inline">
          <QrCode size={19} />
          <h2>Invite participants</h2>
        </div>

        <p className="ka-muted">
          Share this QR or link to open the registration form for{" "}
          <strong>{event.title}</strong>.
        </p>

        <label className="ka-field">
          Registration link
          <input
            readOnly
            value={url}
            onFocus={(event) => event.target.select()}
          />
        </label>

        <div className="ka-actions">
          <button
            type="button"
            className="ka-button ka-button--primary"
            onClick={copyLink}
          >
            <Copy size={16} />
            Copy link
          </button>

          <button
            type="button"
            className="ka-button"
            onClick={() =>
              downloadQr(
                qrRef.current,
                "kitakit-event-registration.svg"
              )
            }
          >
            <Download size={16} />
            Download QR
          </button>

          <Link
            className="ka-text-link"
            to={registrationPath(event.id)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open form <ArrowUpRight size={16} />
          </Link>
        </div>

        <p className="ka-feedback" role="status">
          {message}
        </p>
      </div>
    </section>
  );
}

export function AttendancePage() {
  const { events, participants, storageError } = useAttendanceData();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const eventId = params.get("event") || "all";
  const selectedEvent = events.find((event) => event.id === eventId);

  const eventParticipants = participants.filter(
    (person) => eventId === "all" || person.eventId === eventId
  );

  const query = search.trim().toLowerCase();

  const rows = eventParticipants
    .filter((person) => {
      const matchesStatus =
        status === "all" || attendanceStatus(person) === status;

      const matchesSearch =
        !query ||
        `${person.fullName} ${person.email} ${person.organization}`
          .toLowerCase()
          .includes(query);

      return matchesStatus && matchesSearch;
    })
    .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));

  const counts = {
    all: eventParticipants.length,
    pending: eventParticipants.filter(
      (person) => attendanceStatus(person) === "pending"
    ).length,
    in: eventParticipants.filter(
      (person) => attendanceStatus(person) === "in"
    ).length,
    out: eventParticipants.filter(
      (person) => attendanceStatus(person) === "out"
    ).length,
  };

  function selectEvent(value) {
    const next = new URLSearchParams(params);

    if (value === "all") next.delete("event");
    else next.set("event", value);

    setParams(next);
  }

  return (
    <div className="ka ka-attendance">
      <header className="ka-heading">
        <div>
          <span className="ka-section-label">
            <ScanLine size={16} /> Event operations
          </span>
          <h1>Attendance</h1>
          <p className="ka-muted">
            See who has arrived, who is still inside, and who has left.
          </p>
        </div>

        <div className="ka-actions">
          <label className="ka-field">
            Event
            <select
              value={eventId}
              onChange={(event) => selectEvent(event.target.value)}
            >
              <option value="all">All events</option>

              {!selectedEvent && eventId !== "all" && (
                <option value={eventId}>Event unavailable</option>
              )}

              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          </label>

          <Link
            to={
              selectedEvent
                ? `/organizer/kiosk?event=${encodeURIComponent(eventId)}`
                : "/organizer/kiosk"
            }
            className="ka-button ka-button--primary"
          >
            <ScanLine size={18} />
            Open kiosk
          </Link>
        </div>
      </header>

      {storageError && (
        <p className="ka-alert" role="alert">{storageError}</p>
      )}

      <div className="ka-stats">
        {[
          ["all", "Registered", Users],
          ["pending", "Not checked in", QrCode],
          ["in", "Currently checked in", LogIn],
          ["out", "Checked out", LogOut],
        ].map(([key, label, Icon]) => (
          <article className="ka-card ka-stat" key={key}>
            <div className="ka-stat-label">
              <span>{label}</span>
              <Icon size={19} />
            </div>
            <strong>{counts[key]}</strong>
          </article>
        ))}
      </div>

      {selectedEvent && (
        <EventRegistrationShare
          key={selectedEvent.id}
          event={selectedEvent}
        />
      )}

      <section className="ka-card ka-roster">
        <div className="ka-roster-heading">
          <div>
            <h2>Registered participants</h2>
            <p className="ka-muted">
              Times are shown in each event’s timezone
              {selectedEvent ? ` (${selectedEvent.timeZone})` : ""}.
            </p>
          </div>

          <label className="ka-search">
            <Search size={18} aria-hidden="true" />
            <input
              aria-label="Search participants"
              placeholder="Search name or email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="ka-filters" aria-label="Attendance status">
          {[
            ["all", "All participants"],
            ["pending", "Not checked in"],
            ["in", "Checked in"],
            ["out", "Checked out"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              className={status === value ? "is-active" : ""}
              onClick={() => setStatus(value)}
            >
              {label}
              <span>{counts[value]}</span>
            </button>
          ))}
        </div>

        <div
          className="ka-table-scroll"
          role="region"
          aria-label="Attendance records"
          tabIndex={0}
        >
          <table className="ka-table">
            <thead>
              <tr>
                <th scope="col">Participant</th>
                <th scope="col">Event</th>
                <th scope="col">Status</th>
                <th scope="col">Time in</th>
                <th scope="col">Time out</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((person) => {
                const event = events.find(
                  (item) => item.id === person.eventId
                );

                return (
                  <tr key={person.id}>
                    <td>
                      <div className="ka-person">
                        <span className="ka-avatar" aria-hidden="true">
                          {person.fullName
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join("")
                            .toUpperCase()}
                        </span>

                        <div>
                          <strong>{person.fullName}</strong>
                          <small>{person.email}</small>
                        </div>
                      </div>
                    </td>

                    <td>{event?.title || "Event unavailable"}</td>

                    <td>
                      <StatusBadge participant={person} />
                    </td>

                    <td>
                      {formatEventTime(
                        person.checkedInAt,
                        event?.timeZone
                      )}
                    </td>

                    <td>
                      {formatEventTime(
                        person.checkedOutAt,
                        event?.timeZone
                      )}
                    </td>
                  </tr>
                );
              })}

              {rows.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="ka-empty">
                      <Users size={30} />
                      <strong>
                        {events.length === 0
                          ? "No events connected yet"
                          : "No participants found"}
                      </strong>
                      <p>
                        {events.length === 0
                          ? "Connect your event creation handler using the integration below."
                          : "Share an event registration link or adjust your filters."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="ka-table-footer">
          Showing {rows.length} of {eventParticipants.length} participants
        </footer>
      </section>
    </div>
  );
}

export function EventRegistrationPage() {
  const { eventId } = useParams();
  const { events, participants, storageError, loading } =
    usePublicRegistrationEvent(eventId);
  const event = events[0];

  if (loading) {
    return (
      <main className="ka ka-public" aria-busy="true">
        <Link to="/" className="ka-brand">
          <Ticket size={30} /> KITAKIT
        </Link>
      </main>
    );
  }

  return (
    <main className="ka ka-public">
      <Link to="/" className="ka-brand">
        <Ticket size={30} /> KITAKIT
      </Link>

      {storageError || !event ? (
        <section className="ka-card ka-empty">
          <h1>Event unavailable</h1>
          <p>
            {storageError ||
              "This registration link does not match an event saved in this browser."}
          </p>
          <Link to="/" className="ka-button">Back to home</Link>
        </section>
      ) : (
        <RegistrationForm
          key={event.id}
          event={event}
          participants={participants}
        />
      )}
    </main>
  );
}


export function KioskPage() {
  const { events, participants, storageError } = useAttendanceData();
  const [params, setParams] = useSearchParams();
  const eventId = params.get("event") || "";

  const [action, setAction] = useState("in");
  const [value, setValue] = useState("");
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  const event = events.find((item) => item.id === eventId);

  // Read the latest participant so the displayed status stays current.
  const lastParticipant = participants.find(
    (person) => person.id === result?.participantId
  );

  // Shared by the webcam and the manual/USB scanner input.
async function processScan(scannedText) {
  try {
    const response = await recordKioskScan(
      eventId,
      scannedText,
      action
    );

    setResult({
      success: true,
      message: response.message,
      participantId: response.participant.id,
    });
  } catch (caught) {
    setResult({
      success: false,
      message: caught.message,
    });
  }
}

// Existing manual / USB scanner form.
function scan(eventObject) {
  eventObject.preventDefault();

  processScan(value);

  setValue("");
  inputRef.current?.focus();
}

  function changeEvent(value) {
    const next = new URLSearchParams(params);
    next.set("event", value);
    setParams(next);
    setValue("");
    setResult(null);
  }

  return (
    <div className="ka">
      <Link to="/organizer/attendance" className="ka-text-link">
        <ArrowLeft size={17} /> Back to attendance
      </Link>

      <header className="ka-heading">
        <div>
          <span className="ka-section-label">
            <ScanLine size={17} /> Attendance station
          </span>
          <h1>Event kiosk</h1>
          <p className="ka-muted">
            Select an event and scan a participant’s attendance QR.
          </p>
        </div>
      </header>

      {storageError && (
        <p className="ka-alert" role="alert">{storageError}</p>
      )}

      <section className="ka-card ka-kiosk">
        <label className="ka-field">
          Event
          <select
            value={eventId}
            onChange={(event) => changeEvent(event.target.value)}
          >
            <option value="">Select an event</option>
            {events.map((item) => (
              <option value={item.id} key={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>

        <div className="ka-mode" aria-label="Kiosk mode">
          {[
            ["in", "Check in", LogIn],
            ["out", "Check out", LogOut],
          ].map(([mode, label, Icon]) => (
            <button
              type="button"
              key={mode}
              aria-pressed={action === mode}
              className={action === mode ? "is-active" : ""}
              onClick={() => {
                setAction(mode);
                setResult(null);
                inputRef.current?.focus();
              }}
            >
              <Icon size={19} /> {label}
            </button>
          ))}
        </div>

        <div className="ka-scan-illustration">
          <ScanLine size={66} strokeWidth={1.2} />
          <h2>
            {action === "in" ? "Ready for arrival" : "Ready for departure"}
          </h2>
          <p className="ka-muted">
            Use a USB QR scanner, or paste a participant code below.
          </p>
        </div>

          {event && (
  <WebcamScanner
    key={`${eventId}:${action}`}
    onScan={processScan}
  />
)}
        <form onSubmit={scan} className="ka-form">
          <label className="ka-field">
            Participant QR code
            <input
              ref={inputRef}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="KITAKIT:PASS:..."
              autoComplete="off"
              spellCheck={false}
              required
              disabled={!event}
            />
          </label>

          <button
            className="ka-button ka-button--primary"
            type="submit"
            disabled={!event || !value.trim()}
          >
            {action === "in" ? <LogIn size={18} /> : <LogOut size={18} />}
            {action === "in" ? "Record check-in" : "Record check-out"}
          </button>
        </form>

        {result && (
          <div
            className={
              result.success
                ? "ka-scan-result ka-scan-result--success"
                : "ka-alert"
            }
            role={result.success ? "status" : "alert"}
          >
            <strong>{result.message}</strong>

            {result.success && lastParticipant && (
              <>
                <StatusBadge participant={lastParticipant} />
                <p>
                  Time in:{" "}
                  {formatEventTime(
                    lastParticipant.checkedInAt,
                    event?.timeZone
                  )}
                </p>
                <p>
                  Time out:{" "}
                  {formatEventTime(
                    lastParticipant.checkedOutAt,
                    event?.timeZone
                  )}
                </p>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}