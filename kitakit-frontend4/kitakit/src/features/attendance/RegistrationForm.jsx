import { useState } from "react";
import { ArrowUpRight, CalendarDays, CheckCircle2, Clock3, MapPin, ScanLine, Ticket, Users } from "lucide-react";
import EventPass from "./EventPass";
import { formatEventTime, getRegistrationIssue, participantQrValue, registerParticipant } from "./attendanceStore";
import "./RegistrationForm.css";

const CORE_FIELDS = [
  { id: "full_name", label: "Full name", type: "text", required: true },
  { id: "email", label: "Email address", type: "email", required: true },
];
const FIELD_CONFIG = {
  full_name: { autoComplete: "name", placeholder: "Your full name", minLength: 2, maxLength: 100 },
  email: { autoComplete: "email", placeholder: "you@example.com", maxLength: 254 },
  contact_number: { autoComplete: "tel", placeholder: "+63 ...", maxLength: 20 },
  organization: { autoComplete: "organization", placeholder: "Organization or school", maxLength: 150 },
  position: { autoComplete: "organization-title", placeholder: "Position or designation", maxLength: 100 },
};
const TYPES = new Set(["text", "email", "tel", "number"]);

// The server returns only fields enabled in the Create Event wizard.
export function registrationFieldsFor(event) {
  const configured = Array.isArray(event.registrationFields)
    ? event.registrationFields
    : [...CORE_FIELDS, { id: "organization", label: "Organization / School", type: "text", required: false }];
  const fields = new Map();
  for (const field of configured) {
    if (!field || typeof field.id !== "string" || !field.id.trim() || field.enabled === false) continue;
    const id = field.id === "fullName" ? "full_name" : field.id;
    const core = CORE_FIELDS.find((item) => item.id === id);
    fields.set(id, {
      id,
      label: String(field.label || core?.label || id),
      type: core?.type || (TYPES.has(field.type) ? field.type : "text"),
      required: Boolean(core || field.required),
    });
  }
  for (const core of CORE_FIELDS) {
    if (!fields.has(core.id)) fields.set(core.id, core);
  }
  return [...CORE_FIELDS.map((core) => fields.get(core.id)), ...[...fields.values()].filter((field) => !CORE_FIELDS.some((core) => core.id === field.id))];
}

// The wizard saves session dates as Manila-local datetime strings.
function eventTime(value, zone) {
  if (!value) return "To be announced";
  const normalized = String(value).replace(" ", "T");
  const timestamp = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)
    ? normalized : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(normalized) ? `${normalized}+08:00` : normalized;
  return formatEventTime(timestamp, zone || "Asia/Manila");
}

function DynamicField({ field, disabled, error }) {
  const config = FIELD_CONFIG[field.id] || { maxLength: field.type === "email" ? 254 : 500 };
  const { maxLength, minLength, ...other } = config;
  const inputId = `registration-${field.id}`;
  return (
    <label className="ka-field ka-registration-field" htmlFor={inputId}>
      <span className="ka-field-caption">
        {field.label}
        {field.required ? <span className="ka-required" aria-hidden="true"> *</span> : <small>Optional</small>}
      </span>
      <input {...other} id={inputId} name={field.id} type={field.type}
        required={field.required} disabled={disabled} aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-error` : undefined}
        {...(field.type === "number" ? { step: "any" } : { maxLength, minLength })} />
      {error && <small className="ka-field-error" id={`${inputId}-error`}>{error}</small>}
    </label>
  );
}

function Agenda({ event }) {
  const sessions = (Array.isArray(event.sessions) ? event.sessions : [])
    .filter((s) => s && String(s.name || s.title || "").trim())
    .slice().sort((a,b) => String(a.start || "").localeCompare(String(b.start || "")));
  if (!sessions.length) return null;
  return (
    <section className="ka-public-agenda" aria-label="Event program">
      <div className="ka-agenda-heading"><span className="ka-section-label"><Clock3 size={16}/> EVENT PROGRAM</span><h2>What's on the agenda</h2><p className="ka-muted">Your event registration covers the overall event. Times are shown in {event.timeZone || "Asia/Manila"}.</p></div>
      <ol className="ka-agenda-list">
        {sessions.map((s, i) => <li key={s.id ?? i} className="ka-agenda-item">
          <span className="ka-agenda-number" aria-hidden="true">{String(i+1).padStart(2,"0")}</span>
          <div><small>{eventTime(s.start, event.timeZone)}{s.end && ` – ${eventTime(s.end, event.timeZone)}`}</small><strong>{s.name || s.title}</strong>{s.speaker && <p>Speaker: {s.speaker}</p>}</div>
        </li>)}
      </ol>
    </section>
  );
}

export default function RegistrationForm({ event, participants }) {
  const [pass, setPass] = useState(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const fields = registrationFieldsFor(event);
  const issue = getRegistrationIssue(event, participants);
  const disabled = Boolean(issue) || submitting;
  const spotsLeft = event.spotsLeft == null ? null : Number(event.spotsLeft);
  const confirmed = String(pass?.status || "").toLowerCase() === "confirmed";

  async function submit(e) {
    e.preventDefault();
    if (disabled) return;
    const data = new FormData(e.currentTarget);
    const answers = Object.fromEntries(fields.map((f) => [f.id, String(data.get(f.id) ?? "").trim()]));
    const invalid = {};
    for (const f of fields) {
      const value = answers[f.id];
      if (f.required && !value) invalid[f.id] = `${f.label} is required.`;
      else if (f.type === "number" && value && !Number.isFinite(Number(value))) invalid[f.id] = "Enter a valid number.";
      else if (f.id === "contact_number" && value && !/^[0-9+()\s-]{1,20}$/.test(value)) invalid[f.id] = "Enter a valid contact number.";
      else if (f.id === "full_name" && value.length < 2) invalid[f.id] = "Enter at least two characters.";
    }
    setFieldErrors(invalid);
    setError("");
    if (Object.keys(invalid).length) return;
    // Identity fields use the existing API's top-level names; custom values use stable field IDs.
    const { full_name, email, ...customAnswers } = answers;
    setSubmitting(true);
    try {
      const result = await registerParticipant(event.id, {
        fullName: full_name, email, organization: customAnswers.organization || "", answers: customAnswers,
      });
      setPass(result);
    } catch (caught) {
      const errors = caught?.errors;
      if (errors && typeof errors === "object") {
        setFieldErrors(Object.fromEntries(Object.entries(errors).map(([key,value]) => [key === "fullName" ? "full_name" : key, Array.isArray(value) ? value.join(" ") : String(value)])));
      }
      setError(caught.message || "Unable to complete registration.");
    } finally { setSubmitting(false); }
  }

  return (
    <div className="ka-registration-grid ka-dynamic-registration">
      <section className="ka-event-info">
        <span className="ka-section-label"><Ticket size={17}/> Event registration</span>
        <div className="ka-public-event-tags">
          {event.category && <span>{event.category}</span>}
          <span>{event.type || "Event"} registration</span>
        </div>
        <h1>{event.title || event.name}</h1>
        <p className="ka-event-description">{event.description || "Register for this event and receive your personal attendance QR."}</p>
        {event.posterUrl && <img className="ka-public-poster" src={event.posterUrl} alt={`Event poster for ${event.title || event.name}`} onError={(e) => { e.currentTarget.hidden = true; }} />}
        <div className="ka-event-detail"><CalendarDays size={21}/><div><strong>Date and time</strong><p>{eventTime(event.startsAt, event.timeZone)}</p>{event.endsAt && <p>Ends {eventTime(event.endsAt, event.timeZone)}</p>}<small>{event.timeZone || "Asia/Manila"}</small></div></div>
        <div className="ka-event-detail"><MapPin size={21}/><div><strong>Venue</strong><p>{event.venue || "To be announced"}</p>{event.address && event.address !== event.venue && <p>{event.address}</p>}</div></div>
        <div className="ka-event-detail"><Clock3 size={21}/><div><strong>Registration deadline</strong><p>{eventTime(event.registrationClosesAt || event.registrationDeadline, event.timeZone)}</p></div></div>
        {Number.isFinite(spotsLeft) && <div className="ka-event-detail"><Users size={21}/><div><strong>Availability</strong><p>{Math.max(0, spotsLeft)} remaining {spotsLeft === 1 ? "slot" : "slots"}{event.capacity != null && ` · ${event.capacity} total capacity`}</p></div></div>}
        <Agenda event={event}/>
        <div className="ka-event-detail"><ScanLine size={21}/><div><strong>Keep your attendance QR</strong><p>Present your confirmed event pass at the kiosk when you arrive and when you leave.</p></div></div>
      </section>
      <section className="ka-card ka-form-card">
        {pass ? <div className="ka-pass" role="status">
          <CheckCircle2 className="ka-success-icon" size={40}/>
          <h2>{confirmed ? "You're registered!" : "Registration received"}</h2>
          <p className="ka-muted">{confirmed ? "Download your event pass before closing this page." : "Your registration is pending confirmation. Your pass will be available once confirmed."}</p>
          <div className="ka-pass-name"><strong>{pass.fullName}</strong><span>{event.title || event.name}</span><small>{pass.registrationCode}</small></div>
          {confirmed && <><EventPass event={event} participant={pass}/><details className="ka-demo-code"><summary>Show attendance code</summary><input aria-label="Attendance code" readOnly value={participantQrValue(pass)} onFocus={(e) => e.target.select()}/></details></>}
        </div> : <>
          <span className="ka-section-label">PARTICIPANT REGISTRATION</span>
          <h2>Reserve your place</h2>
          <p className="ka-muted">Complete the information requested by your event organizer. Fields marked * are required.</p>
          {issue && <p className="ka-alert" role="status">{issue}</p>}
          <form className="ka-form" onSubmit={submit}>
            {fields.map((field) => <DynamicField key={field.id} field={field} disabled={disabled} error={fieldErrors[field.id]}/>)}
            <p className="ka-muted ka-small">Your submitted information will be shared with the event organizer for registration and event operations.</p>
            {error && <p className="ka-alert" role="alert">{error}</p>}
            <button className="ka-button ka-button--primary" type="submit" disabled={disabled}>{submitting ? "Registering..." : "Register for event"}<ArrowUpRight size={18}/></button>
          </form>
        </>}
      </section>
    </div>
  );
}
