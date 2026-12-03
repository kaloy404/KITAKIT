
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { PAGE_SIZE } from "../Data/adminData";

import { usePlatform } from "./usePlatform";
import { getInitialTheme } from "../Utils/adminUtils";
import {
  fetchAdminWorkspace,
  setOrganizerStatus,
  accountActivitiesFrom,
} from "./adminApi";

const DEFAULT_COUNTRY = "All countries";
const DEFAULT_STATUS = "All statuses";
const THEME_ATTRIBUTE = "data-organizer-theme";
const THEME_STORAGE_KEY = "kitakit-organizer-theme";
const CONTENT_ID = "adm-main-content";
const NOTIFICATION_DURATION = 4000;

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

function getContentContainer() {
  return document.getElementById(CONTENT_ID);
}

function prefersReducedMotion() {
  return window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
}

export default function useAdmin(actor = "Administrator") {
  // Server errors are shown in the workspace toast (declared further below).
  const notifyRef = useRef(null);
  const refreshRef = useRef(null);

  const showError = useCallback((message) => {
    notifyRef.current?.(message);
  }, []);

  const requestRefresh = useCallback(() => {
    refreshRef.current?.();
  }, []);

  const platform = usePlatform(actor, {
    onChange: requestRefresh,
    onError: showError,
  });
  const { load: loadPlatform, auditLogs } = platform;

  /* Workspace (loaded from the KITAKIT server) */

  const [organizers, setOrganizers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Organizer sign-ups feed the analytics and notifications.
  const registrationRecords = organizers;

  // Organizer (re)activations recorded in the audit log.
  const accountActivities = useMemo(
    () => accountActivitiesFrom(auditLogs),
    [auditLogs]
  );

  const refresh = useCallback(async ({ signal } = {}) => {
    try {
      const data = await fetchAdminWorkspace({ signal });

      if (signal?.aborted) return;
      if (!Array.isArray(data?.organizers)) throw new Error("Invalid admin workspace response.");
      setOrganizers(data.organizers);
      loadPlatform(data);
      setLoadError("");
    } catch (error) {
      if (error?.name === "AbortError") return;

      setLoadError(error?.message || "Could not load the admin workspace.");
      notifyRef.current?.(error?.message || "Could not load the admin workspace.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [loadPlatform]);

  refreshRef.current = refresh;

  useEffect(() => {
    const controller = new AbortController();

    refresh({ signal: controller.signal });

    // Pick up changes made elsewhere (new sign-ups, events) when returning to the tab.
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);

    return () => {
      controller.abort();
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  const [section, setSection] = useState("overview");
  const [theme, setTheme] = useState(getInitialTheme);
  const [sidebarCollapsed, setSidebarCollapsed] =
    useState(false);


  /* Search and filters */

  const [search, updateSearch] = useState("");
  const [country, updateCountry] = useState(DEFAULT_COUNTRY);
  const [status, updateStatus] = useState(DEFAULT_STATUS);
  const [page, setPage] = useState(1);


  /* Dialogs and notifications */

  const [selection, setSelection] = useState(null);
  const [notification, setNotification] = useState("");

  notifyRef.current = setNotification;

  const dialogRef = useRef(null);
  const geographyRef = useRef(null);


  /* Theme management */

  useEffect(() => {
    const root = document.documentElement;
    const previousTheme = root.getAttribute(THEME_ATTRIBUTE);

    return () => {
      if (previousTheme === null) {
        root.removeAttribute(THEME_ATTRIBUTE);
      } else {
        root.setAttribute(THEME_ATTRIBUTE, previousTheme);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute(
      THEME_ATTRIBUTE,
      theme
    );

    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // The current theme remains available for this session.
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((previous) =>
      previous === "dark" ? "light" : "dark"
    );
  }, []);


  /* Workspace navigation */

  const scrollToTop = useCallback(() => {
    const content = getContentContainer();

    if (!content) return;

    content.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });
  }, []);

  useEffect(() => {
    scrollToTop();
  }, [section, scrollToTop]);

  const navigateTo = useCallback(
    (nextSection) => {
      if (nextSection === section) {
        scrollToTop();
        return;
      }

      setSection(nextSection);
    },
    [section, scrollToTop]
  );

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((previous) => !previous);
  }, []);


  /* Search and filter management */

  const setSearch = useCallback((value) => {
    updateSearch(value);
    setPage(1);
  }, []);

  const setCountry = useCallback((value) => {
    updateCountry(value);
    setPage(1);
  }, []);

  const setStatus = useCallback((value) => {
    updateStatus(value);
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    updateSearch("");
    updateCountry(DEFAULT_COUNTRY);
    updateStatus(DEFAULT_STATUS);
    setPage(1);
  }, []);

  const normalizedSearch = useMemo(
    () => search.trim().toLowerCase(),
    [search]
  );

  const hasActiveFilters =
    normalizedSearch.length > 0 ||
    country !== DEFAULT_COUNTRY ||
    status !== DEFAULT_STATUS;


  /* Platform statistics */

  const statistics = useMemo(() => {
    const countries = new Map();

    let activeCount = 0;
    let deactivatedCount = 0;
    let totalEvents = 0;

    for (const organizer of organizers) {
      if (organizer.status === "Active") {
        activeCount += 1;
      }

      if (organizer.status === "Deactivated") {
        deactivatedCount += 1;
      }

      totalEvents += Number(organizer.events) || 0;

      if (organizer.country) {
        countries.set(
          organizer.country,
          (countries.get(organizer.country) || 0) + 1
        );
      }
    }

    const countryCounts = [...countries.entries()].sort(
      ([countryA, countA], [countryB, countB]) =>
        countB - countA || countryA.localeCompare(countryB)
    );

    const totalOrganizers = organizers.length;

    const activePercentage = totalOrganizers
      ? Math.round((activeCount / totalOrganizers) * 100)
      : 0;

    return {
      totalOrganizers,
      activeCount,
      deactivatedCount,
      totalEvents,
      totalCountries: countryCounts.length,
      activePercentage,
      countryCounts,
    };
  }, [organizers]);

  const {
    totalOrganizers,
    activeCount,
    deactivatedCount,
    totalEvents,
    totalCountries,
    activePercentage,
    countryCounts,
  } = statistics;


  /* Organizer filtering */

  const filteredOrganizers = useMemo(() => {
    return organizers.filter((organizer) => {
      const searchableText = [
        organizer.name,
        organizer.email,
        organizer.organization,
        organizer.country,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !normalizedSearch ||
        searchableText.includes(normalizedSearch);

      const matchesCountry =
        country === DEFAULT_COUNTRY ||
        organizer.country === country;

      const matchesStatus =
        status === DEFAULT_STATUS ||
        organizer.status === status;

      return (
        matchesSearch &&
        matchesCountry &&
        matchesStatus
      );
    });
  }, [
    organizers,
    normalizedSearch,
    country,
    status,
  ]);


  /* Pagination */

  const totalPages = Math.max(
    1,
    Math.ceil(filteredOrganizers.length / PAGE_SIZE)
  );

  const currentPage = Math.min(
    Math.max(1, page),
    totalPages
  );

  const start = (currentPage - 1) * PAGE_SIZE;

  const visibleOrganizers = useMemo(
    () =>
      filteredOrganizers.slice(
        start,
        start + PAGE_SIZE
      ),
    [filteredOrganizers, start]
  );

  const previousPage = useCallback(() => {
    setPage(Math.max(1, currentPage - 1));
  }, [currentPage]);

  const nextPage = useCallback(() => {
    setPage(Math.min(totalPages, currentPage + 1));
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);


  const openCountryOrganizers = useCallback((name) => {
    clearFilters();
    setCountry(name);
    navigateTo("organizers");
  }, [clearFilters, setCountry, navigateTo]);

  /* Geography navigation */

  const showCommunity = useCallback(() => {
    const content = getContentContainer();
    const geography = geographyRef.current;

    if (!content || !geography) return;

    const contentBounds = content.getBoundingClientRect();
    const geographyBounds = geography.getBoundingClientRect();

    const offset =
      geographyBounds.top -
      contentBounds.top +
      content.scrollTop -
      24;

    content.scrollTo({
      top: Math.max(0, offset),
      behavior: prefersReducedMotion()
        ? "instant"
        : "smooth",
    });
  }, []);


  /* Organizer selection */

  const selectedUser = useMemo(() => {
    if (!selection?.user) return null;

    return (
      organizers.find(
        (user) => user.id === selection.user.id
      ) || null
    );
  }, [organizers, selection]);

  const isProfile = selection?.type === "view";

  const statusAction =
    selectedUser?.status === "Active"
      ? "Deactivate"
      : "Reactivate";

  const viewOrganizer = useCallback((user) => {
    setSelection({
      type: "view",
      user,
    });
  }, []);

  const changeOrganizerStatus = useCallback((user) => {
    setSelection({
      type: "status",
      user,
    });
  }, []);



  /* Dialog lifecycle */

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    if (selection && selectedUser) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [selection, selectedUser]);

  const closeDialog = useCallback(() => {
    dialogRef.current?.close();
    setSelection(null);
  }, []);


  /* Toast notifications */

  useEffect(() => {
    if (!notification) return;

    const timer = window.setTimeout(() => {
      setNotification("");
    }, NOTIFICATION_DURATION);

    return () => window.clearTimeout(timer);
  }, [notification]);

  const dismissNotification = useCallback(() => {
    setNotification("");
  }, []);


  /* Organizer account actions */

  // Saved on the server, which signs a deactivated organizer out, records the
  // decision in the audit log and e-mails the organizer a notice.
  const applyOrganizerStatus = useCallback(async (id, nextStatus, reason, notes = "", reportId = "") => {
    const user = organizers.find(item => item.id === id);
    if (!user || !["Active", "Deactivated"].includes(nextStatus) || user.status === nextStatus || !reason?.trim() || (reason === "Other" && !notes.trim())) return false;
    const action = nextStatus === "Active" ? "reactivated" : "deactivated";
    try {
      const updated = await setOrganizerStatus(id, { status: nextStatus, reason: reason.trim(), notes: notes.trim(), reportId });
      setOrganizers(previous => previous.map(item => item.id === id ? { ...item, ...updated } : item));
      setNotification(`${user.name}'s account was ${action}.`);
      refresh();
      return true;
    } catch (error) {
      setNotification(error?.message || `The account could not be ${action}.`);
      return false;
    }
  }, [organizers, refresh]);

  const confirmAction = useCallback(async (reason, notes = "") => {
    if (!selectedUser || !selection) return false;
    if (selection.type === "view") { closeDialog(); return true; }
    if (selection.type !== "status") return false;
    const success = await applyOrganizerStatus(selectedUser.id, selectedUser.status === "Active" ? "Deactivated" : "Active", reason, notes);
    if (success) closeDialog();
    return success;
  }, [selectedUser, selection, closeDialog, applyOrganizerStatus]);


  /* Recent registrations */

  const recentOrganizers = useMemo(
    () =>
      [...organizers]
        .filter((user) => user.joined)
        .sort((a, b) =>
          String(b.joined).localeCompare(String(a.joined))
        )
        .slice(0, 5),
    [organizers]
  );

  const todayLabel = dateFormatter.format(new Date());


  /* Public interface */

  return {

    ...platform,
    accountActivities,
    registrationRecords,
    loading,
    loadError,
    refresh,
    openCountryOrganizers,
    // Workspace
    organizers,
    section,
    setSection,
    navigateTo,
    scrollToTop,

    // Appearance
    theme,
    setTheme,
    toggleTheme,
    sidebarCollapsed,
    setSidebarCollapsed,
    toggleSidebar,

    // Search and filters
    search,
    setSearch,
    country,
    setCountry,
    status,
    setStatus,
    hasActiveFilters,
    clearFilters,

    // Statistics
    statistics,
    totalOrganizers,
    activeCount,
    deactivatedCount,
    totalEvents,
    totalCountries,
    activePercentage,
    countryCounts,

    // Organizer records
    filteredOrganizers,
    visibleOrganizers,
    recentOrganizers,

    // Pagination
    page,
    setPage,
    totalPages,
    currentPage,
    start,
    previousPage,
    nextPage,

    // Geography
    geographyRef,
    showCommunity,

    // Dialogs
    dialogRef,
    selection,
    setSelection,
    selectedUser,
    isProfile,
    statusAction,
    viewOrganizer,
    changeOrganizerStatus,
    applyOrganizerStatus,
    closeDialog,
    confirmAction,

    // Notifications
    notification,
    setNotification,
    dismissNotification,

    // Date
    todayLabel,
  };
}
