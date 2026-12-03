import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, X, Eye, Ban, RotateCcw, ChevronLeft, ChevronRight, ChevronDown, Users, CalendarDays, ShieldCheck, Globe2, Flag, ClipboardList, Settings, SlidersHorizontal, Download, LockKeyhole } from 'lucide-react';
import { formatDate } from '../Utils/adminUtils';
import { ACCOUNT_REASONS, PAGE_SIZE } from '../Data/adminData';

// Shared UI for the remaining platform sections. Uses the original Organizer table,
// panel, buttons and dashboard metric styles rather than a second design system.
function Page({ title, description, metrics, children, variant, headerAction }) {
  return <section className={`adm-platform-page ${variant ? `adm-platform-${variant}` : ""}`}>
    <header className="adm-page-heading">
      <div><h1>{title}</h1>
      <p>{description}</p></div>{headerAction}
    </header>
    {metrics && <section className="adm-metrics" aria-label={`${title} statistics`}>
      {metrics.map(([label, value, Icon]) => <article className="adm-metric" key={label}>
        <div className="adm-metric-heading">
          <span>{label}</span>
          <span className="adm-metric-icon">
            <Icon size={19} strokeWidth={1.7} />
          </span>
        </div>
        <strong>{value}</strong>
        {!variant && <p>Demo platform records</p>}
      </article>)}
    </section>}
    {children}
  </section>;
}

function Status({ value }) {
  const tone = ['Active', 'Published', 'Completed', 'Resolved', 'Success'].includes(value) ? 'is-active' : ['Pending', 'Under review', 'Medium'].includes(value) ? 'is-warning' : ['Suspended', 'Cancelled', 'High', 'Failed'].includes(value) ? 'is-danger' : 'is-inactive';
  return <span className={`adm-status ${tone}`}>
    <span className="adm-status-dot" aria-hidden="true" />{value}</span>;
}
function Identity({ name, subtitle }) {
  return <div className="adm-person">
    <div className="adm-person-details">
      <strong className="adm-platform-name">{name}</strong>
      <span className="adm-person-email">{subtitle}</span>
    </div>
  </div>;
}
function Action({ label, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      className="adm-row-action"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
    </button>
  );
}

// ============================================================
// SHARED SEARCHABLE / FILTERABLE / PAGINATED TABLE
// ============================================================
function Records({ title, description, rows, columns, filters = [], actions, statusTabs, exportRows }) {
  const [query, setQuery] = useState('');
  const [values, setValues] = useState({});
  const [page, setPage] = useState(1);
  const matching = useMemo(() => rows.filter(row => {
    const searchText = Object.values(row).join(' ').toLowerCase();
    return searchText.includes(query.trim().toLowerCase()) && Object.entries(values).every(([key, value]) => !value || row[key] === value);
  }), [rows, query, values]);
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const start = (current - 1) * PAGE_SIZE;
  const visible = matching.slice(start, start + PAGE_SIZE);
  const filtered = query || Object.values(values).some(Boolean);
  function reset() { setQuery(''); setValues({}); setPage(1); }
  return <section className="adm-panel adm-accounts adm-platform-records">
    <header className="adm-accounts-header">
      <div className="adm-accounts-heading">
        <div className="adm-accounts-title">
          <h2>{title}</h2>
          <span className="adm-accounts-count">{rows.length}</span>
        </div>
        <p>{description}</p>
      </div>
      {exportRows && <button type="button" className="adm-button adm-platform-export" disabled={!matching.length} onClick={() => exportRows(matching)}><Download size={16} /> Export CSV</button>}
    </header>
    {statusTabs && <div className="adm-platform-tabs" role="group" aria-label="Filter by event status">
      {['', ...statusTabs].map(status => <button key={status} type="button" aria-pressed={(values.status || '') === status} onClick={() => { setValues(previous => ({ ...previous, status })); setPage(1); }}>{status || 'All events'} <span>{status ? rows.filter(row => row.status === status).length : rows.length}</span></button>)}
    </div>}
    <div className="adm-filters">
      <div className="adm-search">
        <Search size={17} aria-hidden="true" />
        <input type="search" aria-label={`Search ${title}`} placeholder={`Search ${title.toLowerCase()}...`} value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />{query && <button type="button" className="adm-search-clear" aria-label="Clear search" onClick={() => { setQuery(''); setPage(1); }}>
          <X size={15} />
        </button>}</div>
      <div className="adm-filter-controls">{filters.map(([key, label, options]) => <div className="adm-filter-select" key={key}>
        <SlidersHorizontal size={15} aria-hidden="true" />
        <select aria-label={label} value={values[key] || ''} onChange={event => { setValues(previous => ({ ...previous, [key]: event.target.value })); setPage(1); }}>
          <option value="">{label}</option>{options.map(option => <option key={option}>{option}</option>)}</select>
        <ChevronDown className="adm-select-chevron" size={14} aria-hidden="true" />
      </div>)}{filtered && <button type="button" className="adm-clear" onClick={reset}>Reset</button>}</div>
    </div>
    <div className="adm-table-scroll" role="region" aria-label={title} tabIndex={0}>
      <table className="adm-table">
        <thead>
          <tr>{columns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}{actions && <th scope="col" className="adm-actions-heading">Actions</th>}</tr>
        </thead>
        <tbody>{visible.map(row => <tr className="adm-organizer-row" key={row.id}>{columns.map(([key, , render]) => <td key={key}>{render ? render(row) : row[key] ?? '—'}</td>)}{actions && <td>
          <div className="adm-row-actions">{actions(row)}</div>
        </td>}</tr>)}
          {!visible.length && <tr>
            <td colSpan={columns.length + Number(Boolean(actions))}>
              <div className="adm-empty">
                <Search size={28} />
                <h3>No matching records</h3>
                <p>Try a different search or reset the filters.</p>{filtered && <button type="button" className="adm-button" onClick={reset}>Clear filters</button>}</div>
            </td>
          </tr>}</tbody>
      </table>
    </div>
    <footer className="adm-table-footer">
      <div className="adm-table-results" aria-live="polite">Showing <strong>{matching.length ? start + 1 : 0}–{Math.min(start + PAGE_SIZE, matching.length)}</strong> of <strong>{matching.length}</strong> records</div>
      <nav className="adm-pagination" aria-label={`${title} pagination`}>
        <button type="button" className="adm-page-arrow" aria-label="Previous page" disabled={current === 1} onClick={() => setPage(current - 1)}>
          <ChevronLeft size={17} />
        </button>
        <span>{current} / {pages}</span>
        <button type="button" className="adm-page-arrow" aria-label="Next page" disabled={current === pages} onClick={() => setPage(current + 1)}>
          <ChevronRight size={17} />
        </button>
      </nav>
    </footer>
  </section>;
}

// ============================================================
// SHARED RECORD DETAILS / CONFIRMATION DIALOG
// ============================================================
function Details({ title, description, fields = [], children, onClose }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => { const dialog = ref.current; if (!dialog.open) dialog.showModal(); return () => { if (dialog.open) dialog.close(); }; }, []);
  return <dialog ref={ref} className="adm-dialog adm-platform-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="adm-dialog-header">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="adm-icon-button" aria-label="Close dialog" onClick={onClose}>
        <X size={19} />
      </button>
    </div>
    {description && <p>{description}</p>}
    {fields.length > 0 && <dl className="adm-profile-details">{fields.map(([label, value]) => <div key={label}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>)}</dl>}
    {children || <button type="button" className="adm-button" onClick={onClose}>Close</button>}
  </dialog>;
}
const options = (rows, key) => [...new Set(rows.map(row => row[key]).filter(Boolean))].sort();
const count = (rows, status) => rows.filter(row => row.status === status).length;
const statusColumn = ['status', 'Status', row => <Status value={row.status} />];

// ============================================================
// EVENT MONITORING
// ============================================================
function Registration({ row }) {
  const registered = Number(row.registered) || 0;
  const capacity = Number(row.capacity) || 0;
  const percent = capacity > 0 ? Math.round(registered / capacity * 100) : 0;
  return <div className="adm-platform-registration">
    <div><strong>{registered.toLocaleString()}</strong><span> / {capacity > 0 ? capacity.toLocaleString() : '—'}</span></div>
    {capacity > 0 && <progress max={capacity} value={Math.min(capacity, Math.max(0, registered))} aria-label={`${row.name}: ${percent}% of registration capacity`} />}
  </div>;
}

export function AdminEvents({ admin }) {
  const { events, changeEventStatus, setNotification } = admin;
  const [selection, setSelection] = useState(null);
  const row = events.find(item => item.id === selection?.id);
  const next = row?.status === 'Published' ? 'Suspended' : 'Published';
  const verb = next === 'Suspended' ? 'Suspend' : 'Restore';
  const close = () => setSelection(null);
  return <Page variant="events" title="Events" description="Monitor event listings and registration activity." metrics={[["Total events", events.length, CalendarDays], ["Published", count(events, 'Published'), Globe2], ["Completed", count(events, 'Completed'), ShieldCheck], ["Suspended", count(events, 'Suspended'), Ban]]}>
    <Records title="Event directory" description="All organizer listings" statusTabs={["Published", "Completed", "Draft", "Suspended", "Cancelled"]} rows={events} columns={[
      ['name', 'Event', item => <Identity name={item.name} subtitle={`${item.organizer} · ${item.category}`} />], ['date', 'Event date', item => <Identity name={formatDate(item.date)} subtitle={item.venue} />], ['registered', 'Registration', item => <Registration row={item} />], statusColumn
    ]} filters={[["category", "All categories", options(events, 'category')]]} actions={item => <>
      <Action label={`View ${item.name}`} icon={Eye} onClick={() => setSelection({ id: item.id, type: 'view' })} />{['Published', 'Suspended'].includes(item.status) && <Action label={`${item.status === 'Published' ? 'Suspend' : 'Restore'} ${item.name}`} icon={item.status === 'Published' ? Ban : RotateCcw} onClick={() => setSelection({ id: item.id, type: 'status' })} />}</>} />
    {row && <Details title={selection.type === 'view' ? row.name : `${verb} event?`} description={selection.type === 'status' ? (next === 'Suspended' ? 'Registration closes and the public page shows that the event is suspended. You can restore it at any time.' : 'The event becomes visible and open for registration again.') : 'Event details'} fields={selection.type === 'view' ? [['Event ID', row.id], ['Organizer', row.organizer], ['Category', row.category], ['Venue', row.venue], ['Event date', formatDate(row.date)], ['Registered', `${row.registered} / ${row.capacity}`], ['Status', row.status]] : [['Event', row.name], ['Current status', row.status]]} onClose={close}>
      <div className="adm-dialog-actions">
        <button type="button" className="adm-button" onClick={close}>{selection.type === 'view' ? 'Close' : 'Cancel'}</button>{selection.type === 'status' && <button type="button" className={`adm-button ${next === 'Suspended' ? 'is-danger' : 'is-primary'}`} onClick={async () => { if (await changeEventStatus(row.id, next)) { setNotification(`Event ${next === 'Suspended' ? 'suspended' : 'restored'}.`); close(); } }}>{verb}</button>}</div>
    </Details>}
  </Page>;
}

// ============================================================
// READ-ONLY AUDIT HISTORY
// ============================================================
function exportAuditCsv(rows) {
  // Protect spreadsheet consumers from formula injection in text fields.
  const cell = value => {
    let text = String(value ?? '');
    if (/^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  const fields = ['id', 'action', 'actor', 'target', 'category', 'date', 'status', 'reason', 'reportId'];
  const csv = [fields.map(cell).join(','), ...rows.map(row => fields.map(key => cell(row[key])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'kitakit-audit-logs.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AuditLogs({ admin }) {
  const { auditLogs, settings } = admin;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [result, setResult] = useState('');
  const [page, setPage] = useState(1);
  const [newest, setNewest] = useState(true);
  const [selected, setSelected] = useState(null);
  const rows = useMemo(() => [...auditLogs].sort((a,b) => (new Date(b.date)-new Date(a.date)) * (newest ? 1 : -1)), [auditLogs,newest]);
  const filtered = rows.filter(row => (!category || row.category === category) && (!result || row.status === result) && Object.values(row).join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const start = (current - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);
  const timezone = settings.timezone || 'Asia/Manila';
  const dateFormatter = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: timezone });
  const timeFormatter = new Intl.DateTimeFormat('en-PH', { timeStyle: 'short', timeZone: timezone });
  const timestamp = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? ['—',''] : [dateFormatter.format(date),timeFormatter.format(date)];
  };
  const reset = () => { setQuery(''); setCategory(''); setResult(''); setPage(1); };
  const activityIcon = row => row.category === 'Events' ? CalendarDays : row.category === 'Settings' ? Settings : row.category === 'Organizers' ? Users : ClipboardList;
  return <section className="adm-audit-page">
    <header className="adm-audit-header">
      <div><h1>Audit logs</h1><p>Track administrative actions and changes across your platform.</p></div>
      <button type="button" className="adm-audit-control" disabled={!filtered.length} onClick={() => exportAuditCsv(filtered)}><Download size={16} strokeWidth={1.7}/> Export CSV</button>
    </header>
    <div className="adm-audit-summary">
      {[['Total activities',rows.length],['Successful',count(rows,'Success')],['Failed',count(rows,'Failed')]].map(([label,value]) => <div className="adm-audit-stat" key={label}><span>{label}</span><strong>{value}</strong></div>)}
      <span className="adm-audit-readonly"><LockKeyhole size={15}/> Read-only records</span>
    </div>
    <section className="adm-audit-panel">
      <header className="adm-audit-panel-heading"><div><h2>Activity history</h2><p>Recorded by the KITAKIT server</p></div><span>{timezone}</span></header>
      <div className="adm-audit-toolbar">
        <div className="adm-audit-search"><Search size={17}/><input type="search" aria-label="Search activity" placeholder="Search activity, actor or target..." value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/>{query && <button type="button" aria-label="Clear search" onClick={()=>{setQuery('');setPage(1);}}><X size={15}/></button>}</div>
        <select className="adm-audit-control" aria-label="Filter category" value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="">All categories</option>{options(rows,'category').map(item=><option key={item}>{item}</option>)}</select>
        <select className="adm-audit-control" aria-label="Filter result" value={result} onChange={e=>{setResult(e.target.value);setPage(1);}}><option value="">All results</option>{options(rows,'status').map(item=><option key={item}>{item}</option>)}</select>
        {(query || category || result) && <button type="button" className="adm-audit-control" onClick={reset}>Reset</button>}
      </div>
      <div className="adm-audit-scroll" role="region" aria-label="Audit records" tabIndex={0}>
        <table className="adm-audit-table"><thead><tr><th scope="col">Activity</th><th scope="col">Actor</th><th scope="col">Target</th><th scope="col" aria-sort={newest?'descending':'ascending'}><button type="button" className="adm-audit-sort" onClick={()=>{setNewest(!newest);setPage(1);}}>Date &amp; time <ChevronDown size={14} className={newest?'':'is-ascending'}/></button></th><th scope="col">Result</th><th scope="col"><span className="adm-audit-sr">Details</span></th></tr></thead>
        <tbody>{visible.map(row=>{const Icon=activityIcon(row);const [date,time]=timestamp(row.date);return <tr key={row.id}><td><div className="adm-audit-identity"><Icon size={17} strokeWidth={1.6}/><div><strong>{row.action}</strong><small>{row.category}</small></div></div></td><td>{row.actor}</td><td>{row.target}</td><td><div className="adm-audit-date"><span>{date}</span><small>{time}</small></div></td><td><Status value={row.status}/></td><td><button type="button" className="adm-audit-detail" aria-label={`View activity ${row.id}`} title="View details" onClick={()=>setSelected(row)}><ChevronRight size={17}/></button></td></tr>;})}
        {!visible.length && <tr><td colSpan={6}><div className="adm-audit-empty"><Search size={24}/><strong>No activity found</strong><span>Try a different search or reset your filters.</span>{(query || category || result) && <button className="adm-audit-control" type="button" onClick={reset}>Reset filters</button>}</div></td></tr>}</tbody></table>
      </div>
      <footer className="adm-audit-footer"><span aria-live="polite">Showing {filtered.length?start+1:0}–{Math.min(start+PAGE_SIZE,filtered.length)} of {filtered.length} records</span><nav aria-label="Audit pagination"><button className="adm-audit-control" type="button" disabled={current===1} aria-label="Previous page" onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button><span>{current} / {pages}</span><button className="adm-audit-control" type="button" disabled={current===pages} aria-label="Next page" onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button></nav></footer>
    </section>
    {selected && <Details title={selected.action} description="Read-only activity record" fields={[["Record ID",selected.id],["Performed by",selected.actor],["Target",selected.target],["Category",selected.category],["Date and time",timestamp(selected.date).join(' · ')],["Timezone",timezone],["Result",selected.status],["Reason / notes",selected.reason || "—"],["Related report",selected.reportId || "—"]]} onClose={()=>setSelected(null)}/>}
  </section>;
}

const settingsGroups = [
  ['Account registration', Users, [['organizerRegistration', 'Organizer registration', 'Allow new organizer accounts.'], ['attendeeRegistration', 'Attendee registration', 'Allow participants to register for events.'], ['eventPublication', 'Event publication', 'Allow organizers to publish new events.']]],
  ['Notifications', Flag, [['accountNotifications', 'Account notifications', 'Show organizer account notifications in the topbar.']]],
];
// ============================================================
// PLATFORM SETTINGS
// ============================================================
export function AdminSettings({ admin }) {
  const { settings, saveSettings, setNotification } = admin;
  const [draft, setDraft] = useState(() => ({ ...settings }));
  // Follow the saved settings once they arrive from the server (and after each save).
  useEffect(() => { setDraft({ ...settings }); }, [settings]);
  const dirty = Object.keys(settings).some(key => settings[key] !== draft[key]);
  const change = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  return <Page title="Settings" description="Manage platform preferences. Changes apply to the whole platform right away.">
    <form className="adm-platform-settings" onSubmit={async event => { event.preventDefault(); if (dirty && await saveSettings(draft)) setNotification('Preferences saved.'); }}>
      {settingsGroups.map(([title, Icon, fields]) => <section key={title} className="adm-panel">
        <div className="adm-section-heading">
          <h2>
            <Icon size={19} />{title}</h2>
        </div>{fields.map(([key, label, description]) => <label className="adm-platform-setting" key={key}>
          <span>
            <strong>{label}</strong>
            <small>{description}</small>
          </span>
          <input type="checkbox" checked={draft[key]} onChange={event => change(key, event.target.checked)} />
        </label>)}</section>)}
      <section className="adm-panel">
        <div className="adm-section-heading">
          <h2>
            <Settings size={19} />Regional preferences</h2>
        </div>
        <label className="adm-platform-setting">
          <span>
            <strong>Audit log timezone</strong>
            <small>Timezone used to display activity timestamps.</small>
          </span>
          <select value={draft.timezone} onChange={event => change('timezone', event.target.value)}>{['Asia/Manila', 'Asia/Singapore', 'Asia/Tokyo', 'UTC'].map(zone => <option key={zone}>{zone}</option>)}</select>
        </label>
      </section>
      <div className="adm-panel adm-platform-settings-footer">
        <span aria-live="polite">{dirty ? 'Unsaved changes' : 'No unsaved changes'}</span>
        <div className="adm-dialog-actions">
          <button type="button" className="adm-button" disabled={!dirty} onClick={() => setDraft({ ...settings })}>Cancel</button>
          <button type="submit" className="adm-button is-primary" disabled={!dirty}>Save changes</button>
        </div>
      </div>
    </form>
  </Page>;
}


// Report review and linked organizer decisions.
export function Moderation({ admin }) {
  const { reports, organizers, reviewReport, applyOrganizerStatus, setNotification } = admin;
  const [selectedId, setSelectedId] = useState(null);
  const [notes, setNotes] = useState("");
  const [decision, setDecision] = useState("none");
  const [reason, setReason] = useState("");
  const row = reports.find(item => item.id === selectedId);
  const organizer = organizers.find(item => item.id === row?.organizerId);
  const closed = row && ["Resolved", "Dismissed"].includes(row.status);
  const close = () => setSelectedId(null);
  function open(item) { setSelectedId(item.id); setNotes(item.notes || ""); setDecision("none"); setReason(""); }
  async function finish(status) {
    if (!row || row.status !== "Under review" || !notes.trim()) return;
    if (status === "Resolved" && decision === "deactivate") {
      if (!organizer || organizer.status !== "Active" || !reason) return;
      if (!(await applyOrganizerStatus(organizer.id, "Deactivated", reason, notes, row.id))) return;
    }
    if (await reviewReport(row.id, status, notes, status === "Dismissed" ? "Dismissed" : decision === "deactivate" ? "Organizer deactivated" : "Resolved without account restriction")) { setNotification(`Report ${status.toLowerCase()}.`); close(); }
  }
  return <Page title="Moderation" description="Investigate reports and document organizer account decisions." variant="moderation" metrics={[["Total reports",reports.length,Flag],["Pending",count(reports,"Pending"),Flag],["Under review",count(reports,"Under review"),Eye],["Resolved",count(reports,"Resolved"),ShieldCheck]]}>
    <Records title="Report queue" description="Reports submitted from public event pages" rows={reports} columns={[["subject","Report",item=><Identity name={item.subject} subtitle={item.id}/>],["target","Reported item"],["reportedBy","Reported by"],["priority","Priority",item=><Status value={item.priority}/>],statusColumn]} filters={[["status","All statuses",["Pending","Under review","Resolved","Dismissed"]],["priority","All priorities",["High","Medium","Low"]]]} actions={item=><Action label={`Review ${item.id}`} icon={Eye} onClick={()=>open(item)}/>}/>
    {row && <Details title={row.subject} description={row.reason} fields={[["Report ID",row.id],["Reported item",row.target],["Reported by",row.reportedBy],["Organizer",organizer?.name || "Unlinked"],["Account status",organizer?.status || "Unknown"],["Priority",row.priority],["Submitted",formatDate(row.date)],["Status",row.status],["Resolution",row.resolution || "—"],["Reviewed by",row.reviewedBy || "—"]]} onClose={close}>
      <label className="adm-platform-field">Investigation notes (required to close)<textarea value={notes} onChange={e=>setNotes(e.target.value)} readOnly={closed} maxLength={1000}/></label>
      {!closed && <><label className="adm-platform-field">Resolution action<select value={decision} onChange={e=>{setDecision(e.target.value);setReason("");}}><option value="none">Resolve without account restriction</option>{organizer?.status === "Active" && <option value="deactivate">Deactivate linked organizer</option>}</select></label>{decision === "deactivate" && <label className="adm-platform-field">Deactivation reason (required)<select value={reason} onChange={e=>setReason(e.target.value)}><option value="">Select reason</option>{ACCOUNT_REASONS.map(value=><option key={value}>{value}</option>)}</select></label>}</>}
      <div className="adm-dialog-actions"><button type="button" className="adm-button" onClick={close}>Close</button>{row.status === "Pending" && <button type="button" className="adm-button" onClick={()=>reviewReport(row.id,"Under review",notes)}>Start review</button>}{!closed && <><button type="button" className="adm-button" disabled={row.status !== "Under review" || !notes.trim()} onClick={()=>finish("Dismissed")}>Dismiss</button><button type="button" className="adm-button is-primary" disabled={row.status !== "Under review" || !notes.trim() || (decision === "deactivate" && (!reason || organizer?.status !== "Active"))} onClick={()=>finish("Resolved")}>{decision === "deactivate" ? "Deactivate & resolve" : "Resolve"}</button></>}</div>
    </Details>}
  </Page>;
}
