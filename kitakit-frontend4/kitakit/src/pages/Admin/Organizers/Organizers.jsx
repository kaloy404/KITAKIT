import { useMemo, useState, useEffect } from "react";

import {
  Search,
  ArrowUpRight,
  Flag,
  Ban,
  RotateCcw,
  Users,
  ChevronLeft,
  ChevronRight,
  Globe2,
  X,
} from "lucide-react";

import {
  ACCOUNT_REASONS,
} from "../Data/adminData";

import {
  getInitials,
  formatDate,
} from "../Utils/adminUtils";



// ============================================================
// COUNTRY FLAG MAPPING
// ============================================================

const COUNTRY_CODES = {
  // Southeast Asia
  philippines: "ph",
  singapore: "sg",
  malaysia: "my",
  indonesia: "id",
  thailand: "th",
  vietnam: "vn",
  "viet nam": "vn",
  cambodia: "kh",
  laos: "la",
  myanmar: "mm",
  brunei: "bn",
  "timor-leste": "tl",

  // East Asia
  japan: "jp",
  "south korea": "kr",
  "republic of korea": "kr",
  "north korea": "kp",
  china: "cn",
  taiwan: "tw",
  "hong kong": "hk",
  mongolia: "mn",
  macau: "mo",

  // South Asia
  india: "in",
  pakistan: "pk",
  bangladesh: "bd",
  nepal: "np",
  "sri lanka": "lk",
  bhutan: "bt",
  maldives: "mv",
  afghanistan: "af",

  // North America
  "united states": "us",
  "united states of america": "us",
  usa: "us",
  canada: "ca",
  mexico: "mx",

  // South America
  brazil: "br",
  argentina: "ar",
  colombia: "co",
  chile: "cl",
  peru: "pe",
  ecuador: "ec",
  venezuela: "ve",
  uruguay: "uy",
  paraguay: "py",
  bolivia: "bo",

  // Europe
  "united kingdom": "gb",
  uk: "gb",
  germany: "de",
  france: "fr",
  italy: "it",
  spain: "es",
  portugal: "pt",
  netherlands: "nl",
  switzerland: "ch",
  sweden: "se",
  norway: "no",
  denmark: "dk",
  finland: "fi",
  belgium: "be",
  ireland: "ie",
  austria: "at",
  poland: "pl",
  greece: "gr",
  russia: "ru",
  ukraine: "ua",
  romania: "ro",
  hungary: "hu",
  "czech republic": "cz",
  czechia: "cz",
  slovakia: "sk",
  croatia: "hr",
  iceland: "is",
  luxembourg: "lu",
  malta: "mt",
  estonia: "ee",
  latvia: "lv",
  lithuania: "lt",

  // Oceania
  australia: "au",
  "new zealand": "nz",
  fiji: "fj",
  samoa: "ws",
  tonga: "to",
  "papua new guinea": "pg",

  // Middle East
  "united arab emirates": "ae",
  uae: "ae",
  "saudi arabia": "sa",
  qatar: "qa",
  kuwait: "kw",
  bahrain: "bh",
  oman: "om",
  israel: "il",
  turkey: "tr",
  türkiye: "tr",
  jordan: "jo",
  iraq: "iq",
  iran: "ir",
  lebanon: "lb",
  palestine: "ps",

  // Africa
  "south africa": "za",
  egypt: "eg",
  kenya: "ke",
  nigeria: "ng",
  morocco: "ma",
  ethiopia: "et",
  ghana: "gh",
  tanzania: "tz",
  uganda: "ug",
  algeria: "dz",
  tunisia: "tn",
  senegal: "sn",
  rwanda: "rw",
  zimbabwe: "zw",
  zambia: "zm",
};

// ============================================================
// COUNTRY CODE RESOLVER
// ============================================================

function getCountryCode(country) {
  if (typeof country !== "string") {
    return null;
  }

  const normalized = country
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  if (!normalized) return null;

  return Object.prototype.hasOwnProperty.call(
    COUNTRY_CODES,
    normalized
  )
    ? COUNTRY_CODES[normalized]
    : null;
}

// ============================================================
// COUNTRY FLAG COMPONENT
// ============================================================

function CountryFlag({ country }) {
  const countryCode = getCountryCode(country);

  const countryName =
    country?.trim() || "Country not provided";

  return (
    <div className="adm-country-cell">

      {countryCode ? (
        <span
          className={`fi fi-${countryCode} adm-country-flag`}
          aria-hidden="true"
        />
      ) : (
        <Globe2
          size={17}
          strokeWidth={1.6}
          className="adm-country-fallback"
          aria-hidden="true"
        />
      )}

      <span
        className="adm-country-name"
        title={countryName}
      >
        {countryName}
      </span>

    </div>
  );
}

// ============================================================
// ORGANIZER PROFILE AND ACCOUNT DECISION DIALOG
// ============================================================

export function OrganizerDialog({ dialogRef, closeDialog, selectedUser, isProfile, statusAction, confirmAction, reports = [] }) {
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  useEffect(() => { setReason(""); setNotes(""); }, [selectedUser?.id, isProfile, statusAction]);
  const complaints = reports.filter(report => String(report.organizerId) === String(selectedUser?.id));
  const reasons = statusAction === "Reactivate" ? ["Issue resolved", "Security verification completed", "Organizer request", "Other"] : ACCOUNT_REASONS;
  return (
      <dialog
        ref={dialogRef}
        className="adm-dialog"
        aria-labelledby="adm-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
      >
        {selectedUser && (
          <>
            <div className="adm-dialog-header">
              <span className="adm-avatar">
                {getInitials(selectedUser.name)}
              </span>

              <button
                type="button"
                className="adm-icon-button"
                aria-label="Close dialog"
                onClick={closeDialog}
              >
                <X size={19} />
              </button>
            </div>

            <h2 id="adm-dialog-title">
              {isProfile
                ? selectedUser.name
                : `${statusAction} organizer?`}
            </h2>

            {isProfile ? (
              <>
                <p>{selectedUser.organization}</p>

                <dl className="adm-profile-details">
                  {[
                    ["Email", selectedUser.email],
                    ["Complaints received", complaints.length],
                    ["Unresolved complaints", complaints.filter(report => ["Pending", "Under review"].includes(report.status)).length],
                    ["Country", selectedUser.country || "Country not provided"],
                    ["Status", selectedUser.status],
                    ["Joined", formatDate(selectedUser.joined)],
                    ["Last decision reason", selectedUser.lastDecision?.reason || "Not recorded"],
                    ["Decision notes", selectedUser.lastDecision?.notes || "—"],
                    ["Reviewed by", selectedUser.lastDecision?.actor || "—"],
                    ["Related report", selectedUser.lastDecision?.reportId || "—"],
                    ["Decision date", selectedUser.lastDecision?.date ? new Date(selectedUser.lastDecision.date).toLocaleString() : "—"],
                    ["Organizer notice", selectedUser.statusNotice?.message || "—"],
                    ["Notice delivery", selectedUser.statusNotice?.delivery || "—"],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>

                {complaints.length > 0 && <section className="adm-crm-history"><h3>Complaint history</h3>{complaints.map(report => <div key={report.id}><span><strong>{report.subject}</strong><small>{report.id} · {formatDate(report.date)}</small></span><span>{report.status}</span></div>)}</section>}
                <button
                  type="button"
                  className="adm-button"
                  onClick={closeDialog}
                >
                  Close profile
                </button>
              </>
            ) : (
              <>
                <p>
                  {`${statusAction} ${selectedUser.name}'s account? Their profile information will be retained.`}
                </p>

                <p className="adm-dialog-note">
                  {statusAction === "Deactivate" ? "They are signed out at once and cannot sign in until reactivated. They receive an e-mail notice." : "They can sign in again right away and receive an e-mail notice."}
                </p>

                <label className="adm-platform-field">Reason (required)
                  <select value={reason} onChange={e => setReason(e.target.value)}><option value="">Select a reason</option>{reasons.map(value => <option key={value}>{value}</option>)}</select>
                </label>
                <label className="adm-platform-field">Additional notes {reason === "Other" ? "(required)" : "(optional)"}<textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} /></label>
                <div className="adm-dialog-actions">
                  <button
                    type="button"
                    className="adm-button"
                    autoFocus
                    onClick={closeDialog}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className={`adm-button ${
                      statusAction === "Deactivate" ? "is-danger" : "is-primary"
                    }`}
                    disabled={!reason || (reason === "Other" && !notes.trim())}
                    onClick={() => confirmAction(reason, notes)}
                  >
                    {statusAction}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </dialog>
  );
}



// Reference-inspired directory. Uses the existing workspace state and dialogs.
const isOpenReport = report => ["Pending", "Under review"].includes(report.status);
const CARD_PAGE_SIZE = 8;

function OrganizerCard({ user, complaints, onView, onStatus }) {
  const active = user.status === "Active";
  const unresolved = complaints.filter(isOpenReport).length;
  const action = active ? "Deactivate" : "Reactivate";
  return (
    <article className={`adm-crm-card ${unresolved ? "has-complaints" : ""}`}>
      <div className="adm-crm-card-cap">
        <span className="adm-crm-avatar" aria-hidden="true">{getInitials(user.name)}</span>
      </div>
      <button type="button" className="adm-crm-open" title="View profile" aria-label={`View ${user.name}`} onClick={() => onView(user)}><ArrowUpRight size={20} strokeWidth={1.7}/></button>
      <div className="adm-crm-card-body">
        <button type="button" className="adm-crm-name" onClick={() => onView(user)}>{user.name}</button>
        <p className="adm-crm-org">{user.organization}</p>
        <div className="adm-crm-country"><CountryFlag country={user.country}/></div>
        <div className="adm-crm-card-meta">
          <div><small>Events</small><strong>{user.events ?? 0}</strong></div>
          <div><small>Complaints</small><button type="button" className={`adm-crm-complaint ${unresolved ? "is-open" : ""}`} onClick={() => onView(user)} aria-label={`View ${complaints.length} complaints for ${user.name}`}><Flag size={13}/>{complaints.length}{unresolved > 0 && <span> · {unresolved} open</span>}</button></div>
        </div>
        <div className="adm-crm-card-footer">
          <span className={`adm-crm-status ${active ? "is-active" : ""}`}><i aria-hidden="true"/>{user.status}</span>
          <button type="button" className="adm-crm-status-action" title={action} aria-label={`${action} ${user.name}`} onClick={() => onStatus(user)}>{active ? <Ban size={16}/> : <RotateCcw size={16}/>}</button>
        </div>
      </div>
    </article>
  );
}

export default function Organizers({ admin }) {
  const { organizers, reports = [], search, setSearch, country, setCountry, status, setStatus, clearFilters, viewOrganizer, changeOrganizerStatus, filteredOrganizers } = admin;
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const reportMap = useMemo(() => {
    const map = new Map();
    for (const report of reports) {
      if (report.organizerId == null) continue;
      const key = String(report.organizerId);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(report);
    }
    return map;
  }, [reports]);
  const complaintsFor = user => reportMap.get(String(user.id)) || [];
  const needsAttention = user => user.status === "Deactivated" || complaintsFor(user).some(isOpenReport);
  const sorted = [...filteredOrganizers].filter(user => !attentionOnly || needsAttention(user)).sort((a,b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "complaints") return complaintsFor(b).filter(isOpenReport).length - complaintsFor(a).filter(isOpenReport).length || a.name.localeCompare(b.name);
    return String(b.joined).localeCompare(String(a.joined));
  });
  useEffect(() => setPage(1), [search, country, status, attentionOnly, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / CARD_PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = sorted.slice((current-1)*CARD_PAGE_SIZE, current*CARD_PAGE_SIZE);
  const sections = [["Organizer directory", visible.filter(user => !needsAttention(user))], ["Needs attention", visible.filter(needsAttention)]];
  const populatedSections = sections.filter(([, users]) => users.length > 0);
  const totalAttention = organizers.filter(needsAttention).length;
  const active = organizers.filter(user => user.status === "Active").length;
  const countries = [...new Set(organizers.map(user => user.country).filter(Boolean))].sort();
  function reset() { clearFilters(); setAttentionOnly(false); setSort("newest"); setPage(1); }
  return (
    <section className="adm-organizers-page adm-crm" aria-label="Organizer directory">
      <div className="adm-crm-fixed">
      <header className="adm-crm-header">
       <h1 className="adm-crm-heading">
  Organizers
</h1>
        <div className="adm-crm-metrics" aria-label="Account statistics">
          {[["Organizers",organizers.length,"total"],["Active",active,"active"],["Needs attention",totalAttention,"attention"]].map(([label,value,tone]) => <div className="adm-crm-metric" key={label}><strong>{value}</strong><span><i className={tone} aria-hidden="true"/>{label}</span></div>)}
        </div>
      </header>
      <div className="adm-crm-toolbar">
        <div className="adm-crm-filters">
          <div className="adm-crm-tabs" role="group" aria-label="Filter organizers">
            {[["All","All statuses",false],["Active","Active",false],["Deactivated","Deactivated",false],["Needs attention","All statuses",true]].map(([label,value,attention]) => <button type="button" key={label} aria-pressed={status===value && attentionOnly===attention} onClick={() => {setStatus(value);setAttentionOnly(attention);}}>{label}</button>)}
          </div>
          <select aria-label="Filter country" value={country} onChange={e => setCountry(e.target.value)}><option>All countries</option>{countries.map(value => <option key={value}>{value}</option>)}</select>
          <select aria-label="Sort organizers" value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest</option><option value="name">Name A–Z</option><option value="complaints">Open complaints</option></select>
          {(search || country !== "All countries" || status !== "All statuses" || attentionOnly || sort !== "newest") && <button className="adm-crm-reset" type="button" onClick={reset}>Reset</button>}
        </div>
      </div>
        {populatedSections.length > 0 && (
          <div className="adm-crm-section adm-crm-fixed-title">
            <h2>{populatedSections[0][0]} <span>{populatedSections[0][1].length}</span></h2>
          </div>
        )}
      </div>
      <div className="adm-crm-scroll" role="region" aria-label="Organizer cards" tabIndex={0}>
      {!visible.length && <div className="adm-crm-empty" role="status"><Users size={28}/><h2>No organizers found</h2><p>Try another search or reset your filters.</p><button type="button" onClick={reset}>Reset filters</button></div>}
      {populatedSections.map(([label,users], index) => <section className="adm-crm-section" aria-label={label} key={label}>{index > 0 && <h2>{label} <span>{users.length}</span></h2>}<div className="adm-crm-grid">{users.map(user => <OrganizerCard key={user.id} user={user} complaints={complaintsFor(user)} onView={viewOrganizer} onStatus={changeOrganizerStatus}/>)}</div></section>)}
      </div>
      <footer className="adm-crm-footer"><span aria-live="polite">Showing {sorted.length ? (current-1)*CARD_PAGE_SIZE+1 : 0}–{Math.min(current*CARD_PAGE_SIZE,sorted.length)} of {sorted.length} organizers</span><nav aria-label="Organizer pagination"><button type="button" aria-label="Previous page" disabled={current===1} onClick={() => setPage(current-1)}><ChevronLeft size={18}/></button><span>{current} / {pages}</span><button type="button" aria-label="Next page" disabled={current===pages} onClick={() => setPage(current+1)}><ChevronRight size={18}/></button></nav></footer>
    </section>
  );
}
