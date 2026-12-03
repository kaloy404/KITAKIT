import { useEffect, useId, useRef, useState } from 'react';
import { X, Check, Ban, Mail, Ticket, CreditCard, CalendarDays, Eye, ArrowLeft } from 'lucide-react';
import { money, dateLabel, loadPass, loadPaymentProof } from '../Attendees/AttendeeData';
import '../Components/AttendeeDetails.css';

const tones = {
  Confirmed: 'success', Verified: 'success', Issued: 'success',
  Pending: 'warning', Submitted: 'warning', Unpaid: 'warning',
  Cancelled: 'danger', Rejected: 'danger', Revoked: 'danger',
};

function RecordStatus({ value }) {
  return <span className={`kr-status kr-status--${tones[value] || 'neutral'}`}><span aria-hidden="true" />{value}</span>;
}

export default function AttendeeDetails({ attendee, event, onClose, onAction, busy }) {
  const dialog = useRef(null);
  const reasonInput = useRef(null);
  const titleId = useId();
  const reasonId = useId();
  const [reason, setReason] = useState('');
  const [action, setAction] = useState('');
  const [preview, setPreview] = useState(false);
  const [passUrl, setPassUrl] = useState('');
  const [passLoading, setPassLoading] = useState(false);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofUrl, setProofUrl] = useState('');
  const proofRef = useRef('');
  useEffect(() => () => { if (proofRef.current) URL.revokeObjectURL(proofRef.current); proofRef.current = ''; }, []);
  const passRequest = useRef(0);
  const urlRef = useRef('');
  useEffect(() => () => { passRequest.current++; if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);
  const [notice, setNotice] = useState('');
  const active = attendee.status !== 'Cancelled';
  const reviewable = active && event.type !== 'Free' && attendee.payment === 'Submitted';
  const issued = active && attendee.status === 'Confirmed' && (attendee.passStatus === 'Issued' || Boolean(passUrl));
  const canPreview = active && attendee.status === 'Confirmed';
  const initials = attendee.name.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join('').toUpperCase();
  const fee = event.type === 'Free' ? 'Free' : money(event.fee);

  useEffect(() => {
    const el = dialog.current;
    const previousFocus = document.activeElement;
    el.showModal();
    return () => {
      if (el.open) el.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    if (action) reasonInput.current?.focus();
  }, [action]);

  function beginAction(next) {
    setReason('');
    setAction(next);
    setNotice('');
  }

  async function runAction(next, message, value = '') {
    setNotice('');
    try {
      if (await onAction(next, attendee.id, value)) {
        setNotice(message);
        setAction('');
        setReason('');
        setPreview(false);
      }
    } catch (error) { setNotice(error.message); }
  }

  function submitReason(e) {
    e.preventDefault();
    if (busy || !reason.trim() || !active || (action === 'reject' && !reviewable)) return;
    runAction(action, action === 'cancel' ? 'Registration cancelled.' : 'Payment rejected.', reason.trim());
  }

  async function showProof() {
    setProofLoading(true);
    setNotice('');
    try {
      const blob = await loadPaymentProof(attendee);
      if (!dialog.current?.isConnected) return;
      if (proofRef.current) URL.revokeObjectURL(proofRef.current);
      proofRef.current = URL.createObjectURL(blob);
      setProofUrl(proofRef.current);
    } catch (error) { setNotice(error.message); }
    finally { setProofLoading(false); }
  }

  async function togglePreview() {
    if (preview) { setPreview(false); return; }
    setPassLoading(true);
    setNotice('');
    const request = ++passRequest.current;
    try {
      const blob = await loadPass(attendee);
      if (request !== passRequest.current) return;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(blob);
      setPassUrl(urlRef.current);
      setPreview(true);
    } catch (error) {
      if (request === passRequest.current) setNotice(error.message);
    } finally {
      if (request === passRequest.current) setPassLoading(false);
    }
  }

  return (
    <dialog ref={dialog} className="kr-dialog" aria-labelledby={titleId}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="kr-shell">
        <header className="kr-header">
          <span className="kr-kicker">Participant record <span> / {attendee.code}</span></span>
          <button type="button" className="kr-close" aria-label="Close participant details" onClick={onClose}><X size={20} strokeWidth={1.8} /></button>
        </header>
        <div className="kr-body">
          <div className="kr-identity">
            <div className="kr-avatar" aria-hidden="true">{initials}</div>
            <div className="kr-person">
              <h2 id={titleId}>{attendee.name}</h2>
              <p>{attendee.email}</p>
              <RecordStatus value={attendee.status} />
            </div>
          </div>

          <dl className="kr-overview">
            <div className="kr-event"><CalendarDays size={20} strokeWidth={1.7} /><div><dt>Registered event</dt><dd>{event.name}</dd></div></div>
            <div><dt>Registered on</dt><dd>{dateLabel(attendee.registeredAt)}</dd></div>
            <div><dt>Event fee</dt><dd>{fee}</dd></div>
          </dl>

          {attendee.registrationAnswers?.length > 0 && (
            <section className="kr-section" aria-label="Registration information" style={{ marginBottom: 16 }}>
              <h3>Registration information</h3>
              {attendee.registrationAnswers.map(answer => (
                <div className="kr-meta" key={answer.id}>
                  <span>{answer.label}</span>
                  <strong>{answer.value}</strong>
                </div>
              ))}
            </section>
          )}

          <div className="kr-columns">
            <section className="kr-section" aria-label="Payment submission">
              <div className="kr-section-head"><span className="kr-section-icon"><CreditCard size={19} strokeWidth={1.7}/></span><h3>Payment</h3></div>
              <div className="kr-amount">{fee}</div>
              <RecordStatus value={attendee.payment} />
              {event.type !== 'Free' && <><div className="kr-meta"><span>Reference number</span><strong>{attendee.paymentReference || 'Not submitted'}</strong></div>{attendee.hasPaymentProof ? <><button type="button" className="kr-button" disabled={proofLoading || busy} onClick={showProof}>{proofLoading ? 'Loading…' : 'View payment proof'}</button>{proofUrl && <a href={proofUrl} target="_blank" rel="noreferrer">Open submitted evidence</a>}</> : <p className="kr-muted">No uploaded payment evidence is recorded.</p>}</>}
              {event.type === 'Free' && <p className="kr-muted">No payment is required for this event.</p>}
              {reviewable && <div className="kr-actions"><button type="button" className="kr-button kr-primary" disabled={busy} onClick={() => runAction('approve', 'Payment verified.')}><Check size={16}/> Verify payment</button><button type="button" className="kr-button" disabled={busy} onClick={() => beginAction('reject')}>Reject payment</button></div>}
            </section>

            <section className="kr-section kr-pass-section" aria-label="Digital event pass">
              <div className="kr-section-head"><span className="kr-section-icon"><Ticket size={19} strokeWidth={1.7}/></span><h3>Event pass</h3></div>
              <strong className="kr-pass-name">{event.passLabel}</strong>
              <RecordStatus value={issued ? "Issued" : attendee.passStatus} />
              <div className="kr-meta"><span>Delivery status</span><strong>{canPreview ? attendee.delivery : 'Unavailable'}</strong></div>
              {!issued && <p className="kr-muted">{canPreview ? 'Preview generates the real pass if it is not already issued.' : active ? 'Available after registration confirmation.' : 'This registration has been cancelled.'}</p>}
              {canPreview && <p className="kr-muted">Send the existing personalized pass to the registered email address using your connected Gmail. No new registration is needed.</p>}
              {canPreview && <div className="kr-actions"><button type="button" className="kr-button" aria-expanded={preview} disabled={passLoading || busy} onClick={togglePreview}><Eye size={16}/>{passLoading ? 'Loading…' : preview ? 'Hide preview' : 'Preview pass'}</button><button type="button" className="kr-button kr-primary" disabled={busy} onClick={() => { if (window.confirm(`Send this personalized event pass from your connected Gmail to ${attendee.email}?`)) runAction('resend', 'Pass submitted to Gmail successfully.'); }}><Mail size={16}/>{busy ? 'Please wait…' : 'Resend via Gmail'}</button></div>}
            </section>
          </div>

          {canPreview && preview && passUrl && <div className="kr-ticket"><img src={passUrl} alt="Generated event pass" style={{ width: '100%', height: 'auto', display: 'block' }}/></div>}
          {attendee.reason && <p className="kr-note"><strong>Recorded reason:</strong> {attendee.reason}</p>}
          {action && <form className="kr-reason" onSubmit={submitReason}>
            <h3>{action === 'cancel' ? 'Cancel registration' : 'Reject payment'}</h3>
            <p>{action === 'cancel' ? 'Cancellation revokes the participant’s event pass.' : 'The registration will remain pending.'}</p>
            <label htmlFor={reasonId}>Reason (required)</label>
            <textarea ref={reasonInput} id={reasonId} value={reason} onChange={e => setReason(e.target.value)} required maxLength={500} rows={3}/>
            <div className="kr-confirm"><button type="button" className="kr-button" onClick={() => setAction('')}><ArrowLeft size={15}/> Back</button><button type="submit" className="kr-button kr-danger" disabled={busy || !reason.trim()}>Confirm {action === 'cancel' ? 'cancellation' : 'rejection'}</button></div>
          </form>}
          {notice && <p className="kr-note" role="status">{notice}</p>}
        </div>
        <footer className="kr-footer">
          {active && !action && <button type="button" className="kr-cancel" disabled={busy} onClick={() => beginAction('cancel')}><Ban size={16}/> Cancel registration</button>}
          <button type="button" className="kr-button kr-done" onClick={onClose}>Done</button>
        </footer>
      </div>
    </dialog>
  );
}
