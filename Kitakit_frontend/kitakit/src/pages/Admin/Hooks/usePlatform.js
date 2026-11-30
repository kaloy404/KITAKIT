import { createActivityId } from "../Utils/adminUtils";
import { useCallback, useState } from 'react';
import { INITIAL_EVENTS, INITIAL_REPORTS, INITIAL_SETTINGS, INITIAL_ORGANIZERS } from '../Data/adminData';

// State lives at workspace level so switching pages does not discard edits.
// Replace the mutation callbacks with authorized API calls at integration.
export function usePlatform(actor) {
  const [events, setEvents] = useState(() => INITIAL_EVENTS.map(row => ({ ...row })));
  const [reports, setReports] = useState(() => INITIAL_REPORTS.map(row => ({ ...row })));
  const [settings, setSettings] = useState(() => ({ ...INITIAL_SETTINGS }));
  const [auditLogs, setAuditLogs] = useState(() => INITIAL_ORGANIZERS.map(row => ({
    id: `registration-${row.id}`, actor: 'System', action: 'Organizer registered', target: row.name,
    category: 'Organizers', date: `${row.joined}T12:00:00+08:00`, status: 'Success',
  })));

  const recordAudit = useCallback((action, target, category, reason = "", reportId = "") => {
    const entry = { id: createActivityId(), actor: actor || "Administrator", action, target, category, reason, reportId, date: new Date().toISOString(), status: 'Success' };
    setAuditLogs(previous => [entry, ...previous]);
  }, [actor]);

  function changeEventStatus(id, status) {
    const row = events.find(item => item.id === id);
    if (!row || !((row.status === 'Published' && status === 'Suspended') || (row.status === 'Suspended' && status === 'Published'))) return false;
    setEvents(previous => previous.map(item => item.id === id ? { ...item, status } : item));
    recordAudit(status === 'Suspended' ? 'Event suspended' : 'Event restored', row.name, 'Events');
    return true;
  }


  function reviewReport(id, status, notes = "", resolution = "") {
    const row = reports.find(item => item.id === id);
    if (!row || !['Pending', 'Under review'].includes(row.status) || !['Under review', 'Resolved', 'Dismissed'].includes(status)) return false;
    if (status === 'Under review' && row.status !== 'Pending') return false;
    if (status !== 'Under review' && (row.status !== 'Under review' || !notes.trim())) return false;
    setReports(previous => previous.map(item => item.id === id ? { ...item, status, notes: notes.trim(), resolution, reviewedBy: actor || "Administrator", reviewedAt: new Date().toISOString() } : item));
    recordAudit(`Report ${status.toLowerCase()}`, id, 'Moderation', notes.trim(), id);
    return true;
  }

  function saveSettings(next) {
    if (!next || typeof next !== "object" || !Object.keys(next).some(key => next[key] !== settings[key])) return false;
    setSettings({ ...settings, ...next });
    recordAudit('Platform preferences updated', 'Settings', 'Settings');
    return true;
  }

  return { events, reports, settings, auditLogs, recordAudit, changeEventStatus, reviewReport, saveSettings };
}
