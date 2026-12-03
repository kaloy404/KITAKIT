import { useCallback, useState } from 'react';
import { INITIAL_SETTINGS } from '../Data/adminData';
import {
  setEventStatus as apiSetEventStatus,
  reviewReport as apiReviewReport,
  saveAdminSettings,
} from './adminApi';

// Platform records of the admin workspace (events, reports, audit logs, settings).
// They come from the KITAKIT server (GET /api/admin/workspace); every change is sent
// to the server, which also writes the audit log. State lives at workspace level so
// switching pages does not discard it.
//
// Actions resolve to true when the server accepted the change, false otherwise
// (the reason is shown through onError).
export function usePlatform(actor, { onChange, onError } = {}) {
  const [events, setEvents] = useState([]);
  const [reports, setReports] = useState([]);
  const [settings, setSettings] = useState(() => ({ ...INITIAL_SETTINGS }));
  const [auditLogs, setAuditLogs] = useState([]);

  // Replaces the records with a fresh copy from the server.
  const load = useCallback((data) => {
    if (!data) return;
    if (Array.isArray(data.events)) setEvents(data.events);
    if (Array.isArray(data.reports)) setReports(data.reports);
    if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
    if (data.settings) setSettings({ ...INITIAL_SETTINGS, ...data.settings });
  }, []);

  // The server records every action; kept for callers of the earlier local version.
  const recordAudit = useCallback(() => {}, []);

  const fail = useCallback((error) => {
    onError?.(error?.message || 'The change could not be saved.');
    return false;
  }, [onError]);

  async function changeEventStatus(id, status, reason = '') {
    const row = events.find(item => item.id === id);
    if (!row || !((row.status === 'Published' && status === 'Suspended') || (row.status === 'Suspended' && status === 'Published'))) return false;
    try {
      const updated = await apiSetEventStatus(id, { status, reason });
      setEvents(previous => previous.map(item => item.id === id ? { ...item, ...updated } : item));
      onChange?.();
      return true;
    } catch (error) {
      return fail(error);
    }
  }

  async function reviewReport(id, status, notes = "", resolution = "") {
    const row = reports.find(item => item.id === id);
    if (!row || !['Pending', 'Under review'].includes(row.status) || !['Under review', 'Resolved', 'Dismissed'].includes(status)) return false;
    if (status === 'Under review' && row.status !== 'Pending') return false;
    if (status !== 'Under review' && (row.status !== 'Under review' || !notes.trim())) return false;
    try {
      const updated = await apiReviewReport(row.recordId ?? id, { status, notes: notes.trim(), resolution });
      setReports(previous => previous.map(item => item.id === id ? { ...item, ...updated } : item));
      onChange?.();
      return true;
    } catch (error) {
      return fail(error);
    }
  }

  async function saveSettings(next) {
    if (!next || typeof next !== "object" || !Object.keys(next).some(key => next[key] !== settings[key])) return false;
    try {
      const saved = await saveAdminSettings({ ...settings, ...next });
      setSettings({ ...INITIAL_SETTINGS, ...saved });
      onChange?.();
      return true;
    } catch (error) {
      return fail(error);
    }
  }

  return { events, reports, settings, auditLogs, load, recordAudit, changeEventStatus, reviewReport, saveSettings };
}
