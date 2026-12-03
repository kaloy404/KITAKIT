import { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { UsersRound, UserCheck, Clock3, UserX, Search, Download, ChevronLeft, ChevronRight, ArrowUpRight, X, SlidersHorizontal, Ticket } from 'lucide-react';
import { toAttendeeEvent, loadAttendees, loadAttendeeDetail, performAttendeeAction, dateLabel } from './AttendeeData';
import { refreshWorkspace } from '../../../features/attendance/attendanceStore';
import AttendeeDetails from '../Components/AttendeeDetails';
import '../Attendees/Attendees.css';

const PAGE_SIZE = 6;
const tone = (value) => ({ Confirmed: 'success', Verified: 'success', Issued: 'success', Pending: 'warning', Submitted: 'warning', Cancelled: 'danger', Rejected: 'danger', Revoked: 'danger' }[value] || 'neutral');
function Status({ value }) { return <span className={`att-status att-status--${tone(value)}`}><i/>{value}</span>; }
const EMPTY_EVENTS = [];

export default function Attendees() {
  const { events: sharedEvents = EMPTY_EVENTS, eventsLoading, storageError } = useOutletContext() || {};
  const events = useMemo(() => sharedEvents.filter(e => String(e.status).toLowerCase() !== 'draft').map(toAttendeeEvent), [sharedEvents]);
  const eventFor = id => events.find(event => event.id === String(id)) || { id, name: 'Event unavailable', type: 'Free', fee: 0, passLabel: 'Event Pass' };
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [busy, setBusy] = useState(false);
  const eventKey = JSON.stringify(events);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    loadAttendees(JSON.parse(eventKey), controller.signal).then(rows => {
      if (!controller.signal.aborted) setRecords(rows);
    }).catch(err => {
      if (!controller.signal.aborted) { setRecords([]); setError(err.message); }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [eventKey, revision]);
  const [eventId, setEventId] = useState('all');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [payment, setPayment] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);
  const scoped = useMemo(() => records.filter(r => eventId === 'all' || r.eventId === eventId), [records, eventId]);
  const filtered = useMemo(() => scoped.filter(r => (status === 'all' || r.status === status) && (payment === 'all' || r.payment === payment) && `${r.name} ${r.email} ${r.code}`.toLowerCase().includes(query.trim().toLowerCase())), [scoped, status, payment, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selected = records.find(r => r.id === selectedId);
  const selectedEventId = selected?.eventId;
  useEffect(() => {
    setDetail(null);
    setDetailError('');
    if (!selectedId || !selectedEventId) return;
    const controller = new AbortController();
    const event = JSON.parse(eventKey).find(e => e.id === selectedEventId);
    if (!event) return;
    loadAttendeeDetail({ id: selectedId, eventId: selectedEventId }, event, controller.signal)
      .then(row => { if (!controller.signal.aborted) setDetail(row); })
      .catch(err => { if (!controller.signal.aborted) setDetailError(err.message); });
    return () => controller.abort();
  }, [selectedId, selectedEventId, eventKey, revision]);
  useEffect(() => {
    if (eventId !== 'all' && !events.some(e => e.id === eventId)) setEventId('all');
  }, [events, eventId]);
  const metrics = [
    { label: 'Total registrations', value: scoped.length, icon: UsersRound, tone: 'neutral' },
    { label: 'Confirmed', value: scoped.filter(r => r.status === 'Confirmed').length, icon: UserCheck, tone: 'success' },
    { label: 'Pending', value: scoped.filter(r => r.status === 'Pending').length, icon: Clock3, tone: 'warning' },
    { label: 'Cancelled', value: scoped.filter(r => r.status === 'Cancelled').length, icon: UserX, tone: 'danger' },
  ];
  function filter(setter, value) { setter(value); setPage(1); }
  function clearFilters() { setQuery(''); setStatus('all'); setPayment('all'); setEventId('all'); setPage(1); }
  async function handleAction(action, id, reason = '') {
    if (busy || !detail || detail.id !== id) return false;
    setBusy(true);
    try {
      await performAttendeeAction(action, detail, reason);
      setNotice({ approve: 'Payment verified.', reject: 'Payment rejected.', cancel: 'Registration cancelled.', resend: 'Email sent.' }[action]);
      setRevision(v => v + 1);
      await refreshWorkspace();
      return true;
    } catch (err) {
      setNotice(err.message);
      throw err;
    } finally { setBusy(false); }
  }
  async function exportRecords() {
    setExporting(true);
    try {
      // Creates a real Excel workbook; no anchor navigation in this component.
      const [{ Workbook }, { saveAs }] = await Promise.all([import('exceljs'), import('file-saver')]);
      const workbook = new Workbook();
      const sheet = workbook.addWorksheet('Attendees');
      sheet.columns = ['Registration ID', 'Name', 'Email', 'Event', 'Registration', 'Payment', 'Pass', 'Registered', 'Reason'].map((header, i) => ({ header, key: String(i), width: [19, 25, 35, 32, 18, 18, 18, 18, 40][i] }));
      filtered.forEach(r => sheet.addRow([r.code, r.name, r.email, eventFor(r.eventId).name, r.status, r.payment, r.passStatus, dateLabel(r.registeredAt), r.reason]));
      sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF28231F' } };
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      const data = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'kitakit-attendees.xlsx');
      setNotice('Excel export prepared.');
    } catch { setNotice('Unable to export records. Please try again.'); }
    finally { setExporting(false); }
  }
  return (
    <main className="att-page">
      <header className="att-header"><div><div className="att-eyebrow">EVENT OPERATIONS</div><h1>Attendees<span>.</span></h1><p>Review registrations, confirm payments and manage event passes.</p></div><div className="att-actions"><button type="button" className="att-button" disabled={loading || busy} onClick={async () => { await refreshWorkspace(); setRevision(v => v + 1); }}>Refresh</button><Link className="att-button" to="/organizer/events">View events <ArrowUpRight size={16}/></Link><button className="att-primary" onClick={exportRecords} disabled={exporting || loading || !!error || !filtered.length}><Download size={17}/>{exporting ? 'Exporting…' : 'Export Excel'}</button></div></header>
      {(storageError || error) && <p role="alert" className="att-demo">{storageError || error}</p>}
      {(eventsLoading || loading) && <p role="status" className="att-demo">Loading registrations…</p>}
      <section className="att-overview" aria-label="Registration overview">
        <div className="att-overview-main">
          <div className="att-card att-breakdown">
            <div className="att-overview-heading"><div><p className="att-eyebrow">REGISTRATION HEALTH</p><h2>Guest readiness</h2></div><span className="att-count">{eventId === 'all' ? 'All events' : eventFor(eventId).name}</span></div>
            <div className="att-readiness"><strong>{scoped.length ? Math.round(metrics[1].value / scoped.length * 100) : 0}<span>%</span></strong><div><b>Confirmed registrations</b><small>{metrics[1].value} of {scoped.length} guests confirmed</small></div></div>
            <div className="att-distribution" aria-hidden="true">{metrics.slice(1).map(m => <span key={m.label} className={`att-segment att-segment--${m.tone}`} style={{flexGrow:m.value, display:m.value ? undefined : 'none'}} />)}</div>
            <div className="att-legend">{metrics.slice(1).map(m => <button type="button" key={m.label} onClick={()=>{filter(setStatus,m.label);setPayment('all')}}><i className={`att-segment--${m.tone}`}/>{m.label}<b>{m.value}</b></button>)}</div>
            <div className="att-event-breakdown"><h3>Registrations by event</h3>{events.filter(e=>eventId==='all'||e.id===eventId).map(e=>{const list=scoped.filter(r=>r.eventId===e.id);return <div className="att-event-row" key={e.id}><span>{e.name}</span><div className="att-event-track" aria-hidden="true"><i style={{width:`${scoped.length ? list.length/scoped.length*100 : 0}%`}}/></div><strong>{list.length}</strong></div>})}</div>
          </div>
          <div className="att-card att-review">
            <div className="att-overview-heading"><div><p className="att-eyebrow">NEEDS ATTENTION</p><h2>Payment review</h2></div><Clock3 size={20}/></div>
            <div className="att-review-total"><strong>{scoped.filter(r=>r.payment==='Submitted'&&r.status!=='Cancelled').length}</strong><span>Awaiting verification</span></div>
            <div className="att-review-list">{scoped.filter(r=>r.payment==='Submitted'&&r.status!=='Cancelled').slice(0,3).map(r=><button type="button" className="att-review-row" key={r.id} onClick={()=>setSelectedId(r.id)}><span className="att-avatar">{r.name.split(' ').map(n=>n[0]).slice(0,2).join('')}</span><span><b>{r.name}</b><small>{eventFor(r.eventId).name}</small></span><ArrowUpRight size={16}/></button>)}{!scoped.some(r=>r.payment==='Submitted'&&r.status!=='Cancelled')&&<p className="att-review-empty">No payments awaiting review.</p>}</div>
            <button type="button" className="att-button att-review-all" onClick={()=>{filter(setPayment,'Submitted');setStatus('Pending');setQuery('')}}>View review queue <ArrowUpRight size={15}/></button>
          </div>
        </div>
        <div className="att-metrics">{metrics.map(({label,value,icon:Icon,tone}) => <button type="button" className="att-metric" key={label} aria-pressed={status===(tone==='neutral'?'all':label)} onClick={()=>{filter(setStatus,tone==='neutral'?'all':label);setPayment('all');setQuery('')}}><div><span>{label}</span><strong>{value.toLocaleString()}</strong></div><div className={`att-metric-icon att-status--${tone}`}><Icon size={20}/></div></button>)}</div>
      </section>
      <section className="att-card att-directory" aria-labelledby="att-table-title">
        <div className="att-card-head"><div><h2 id="att-table-title">Participant directory</h2><p>Review and manage event registrations.</p></div><span className="att-count">{filtered.length} records</span></div>
        <div className="att-filters"><label className="att-search"><Search size={18}/><input aria-label="Search attendees" placeholder="Search name, email or ID…" value={query} onChange={e => filter(setQuery,e.target.value)}/>{query && <button className="att-icon" aria-label="Clear search" onClick={() => filter(setQuery,'')}><X size={16}/></button>}</label><select aria-label="Filter by event" value={eventId} onChange={e => filter(setEventId,e.target.value)}><option value="all">All events</option>{events.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select><select aria-label="Registration status" value={status} onChange={e => filter(setStatus,e.target.value)}><option value="all">All registrations</option>{['Confirmed','Pending','Cancelled'].map(s => <option key={s}>{s}</option>)}</select><select aria-label="Payment status" value={payment} onChange={e => filter(setPayment,e.target.value)}><option value="all">All payments</option>{['Verified','Submitted','Unpaid','Rejected','Not required'].map(s => <option key={s}>{s}</option>)}</select><button className="att-button" onClick={clearFilters}><SlidersHorizontal size={16}/> Reset</button></div>
        <div className="att-table-wrap"><table className="att-table"><thead><tr><th>Participant</th><th>Event</th><th>Registration</th><th>Payment</th><th>Digital pass</th><th>Registered</th><th><span className="att-sr">Actions</span></th></tr></thead><tbody>{visible.map(r => <tr key={r.id}><td><div className="att-person"><span className="att-avatar">{r.name.split(' ').map(n=>n[0]).slice(0,2).join('')}</span><div><strong>{r.name}</strong><small>{r.email}</small></div></div></td><td>{eventFor(r.eventId).name}<small>{r.code}</small></td><td><Status value={r.status}/></td><td><Status value={r.payment}/></td><td><Status value={r.passStatus}/></td><td>{dateLabel(r.registeredAt)}</td><td><button className="att-icon" aria-label={`View ${r.name}`} onClick={() => setSelectedId(r.id)}><ArrowUpRight size={18}/></button></td></tr>)}</tbody></table>{!loading && !error && !visible.length && <div className="att-empty"><Ticket size={30}/><h3>No matching attendees</h3><p>Try another search or reset your filters.</p><button className="att-button" onClick={clearFilters}>Reset filters</button></div>}</div>
        <footer className="att-pagination"><span>{filtered.length ? `${(currentPage-1)*PAGE_SIZE+1}–${Math.min(currentPage*PAGE_SIZE,filtered.length)} of ${filtered.length}` : '0 records'}</span><div><button className="att-icon" aria-label="Previous page" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={18}/></button><span>Page {currentPage} of {pages}</span><button className="att-icon" aria-label="Next page" disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}><ChevronRight size={18}/></button></div></footer>
      </section>
      <p className="att-demo">Registration records are loaded from your KitaKit database. Open a record to check its generated pass and payment details.</p>
      {notice && <div className="att-toast" role="status">{notice}<button className="att-icon" aria-label="Dismiss message" onClick={()=>setNotice('')}><X size={16}/></button></div>}
      {selected && detailError && <div className="att-toast" role="alert">{detailError}<button className="att-icon" onClick={() => setSelectedId(null)} aria-label="Dismiss"><X size={16}/></button></div>}
      {selected && !detail && !detailError && <p role="status">Loading participant details…</p>}
      {selected && detail?.id === selected.id && <AttendeeDetails key={selected.id} attendee={detail} event={eventFor(selected.eventId)} onClose={()=>setSelectedId(null)} onAction={handleAction} busy={busy}/>}
    </main>
  );
}
