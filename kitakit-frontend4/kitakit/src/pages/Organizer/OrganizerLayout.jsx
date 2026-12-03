import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";

import {
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";

import {
  motion,
  AnimatePresence,
  useReducedMotion,
} from "framer-motion";

import {
  CheckCircle2,
  X,
} from "lucide-react";


// ============================================================
// SHARED COMPONENTS
// ============================================================

import Sidebar from "./Components/Sidebar";
import Topbar from "./Components/Topbar";

import {
  EMPTY_PROMOTION,
  FloatingAIAssistant,
} from "./Components/AIStudio/AIStudio";


import {
  useOrganizerEvents,
  saveOrganizerDraft,
  publishOrganizerEvent,
  updatePublishedEvent,
  cancelOrganizerEvent,
  generatePromotion,
  publishPromotion,
} from "../../features/attendance/useOrganizerEvents";

import {
  hasSession,
  getSessionType,
  AUTH_REQUIRED_EVENT,
} from "../../lib/api";

// ============================================================
// TYPOGRAPHY & STYLESHEETS
// ============================================================

import "@fontsource-variable/inter";
import "@fontsource/playfair-display/700-italic.css";

import "./OrganizerLayout.css";
import "./OrganizerTheme.css";


// ============================================================
// CONFIGURATION
// ============================================================

const EASE = [0.22, 1, 0.36, 1];

const TOAST_DURATION = 3500;

const MOBILE_BREAKPOINT = 900;

const ORGANIZER_ROUTES = {
  dashboard: "/organizer",
  events: "/organizer/events",
  createEvent: "/organizer/events/create",
  promotion: "/organizer/promotion",
};


// ============================================================
// UTILITIES
// ============================================================

function normalizePath(pathname) {
  return String(pathname || "")
    .replace(/\/+$/, "")
    .toLowerCase();
}

function matchesRoute(pathname, route) {
  return (
    pathname === route ||
    pathname.startsWith(`${route}/`)
  );
}

function createEventId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `event-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 9)}`
  );
}


// ============================================================
// MAIN ORGANIZER WORKSPACE
// ============================================================

export default function OrganizerLayout() {

  const navigate = useNavigate();

  const location = useLocation();

  const reduceMotion = useReducedMotion();


  // ==========================================================
  // SIDEBAR & MOBILE NAVIGATION
  // ==========================================================

  const [collapsed, setCollapsed] = useState(false);

  const [mobileOpen, setMobileOpen] = useState(false);


  // ==========================================================
  // GLOBAL SEARCH
  // ==========================================================

  const [search, setSearch] = useState("");


  // ==========================================================
  // TOAST NOTIFICATIONS
  // ==========================================================

  const [toast, setToast] = useState(null);



 const {
  events,
  attendanceRecords,
  eventsLoading,
  storageError,
  organizer,
  features,
} = useOrganizerEvents();

const attendanceConnected = !storageError;


  // ==========================================================
  // ORGANIZER INFORMATION
  // ==========================================================

  const organizerName = organizer?.name || "Organizer";


  // ==========================================================
  // SIGN-IN REQUIRED
  //
  // Organizer pages need a backend session; send the user to
  // the login page when there is none or it has expired.
  // ==========================================================

  useEffect(() => {

    if (!hasSession()) {
      navigate("/login", { replace: true });
    } else if (getSessionType() === "admin") {
      // The administrator works in the admin workspace.
      navigate("/admin", { replace: true });
    }

    function handleAuthRequired() {
      navigate("/login", { replace: true });
    }

    window.addEventListener(
      AUTH_REQUIRED_EVENT,
      handleAuthRequired
    );

    return () => {
      window.removeEventListener(
        AUTH_REQUIRED_EVENT,
        handleAuthRequired
      );
    };

  }, [navigate]);



  // ==========================================================
  // SHARED PROMOTIONAL DRAFT
  // ==========================================================

  const [promotion, setPromotion] = useState(() => ({
    ...EMPTY_PROMOTION,
  }));

  const [
    promotionBusy,
    setPromotionBusy,
  ] = useState(false);

  const promotionRequestRef = useRef(false);


  // ==========================================================
  // ROUTE DETECTION
  // ==========================================================

  const pathname = normalizePath(location.pathname);

  const isPromotionPage = matchesRoute(
    pathname,
    ORGANIZER_ROUTES.promotion
  );

  const isCreateEventPage = matchesRoute(
    pathname,
    ORGANIZER_ROUTES.createEvent
  );

  const isKioskPage = matchesRoute(
    pathname,
    "/organizer/kiosk"
  );

  const isAttendanceKioskPage = matchesRoute(
    pathname,
    "/organizer/attendance/kiosk"
  );


  // Hide the floating assistant during focused workflows.

  const showAssistant =
    !isPromotionPage &&
    !isCreateEventPage &&
    !isKioskPage &&
    !isAttendanceKioskPage &&
    !mobileOpen;


  // ==========================================================
  // SHARED NOTIFICATIONS
  // ==========================================================

  const notify = useCallback((message) => {

    if (!message) return;

    setToast({
      id: createEventId(),
      message: String(message),
    });

  }, []);


  // Show a server or connection problem in the workspace toast.
  useEffect(() => {
    if (storageError) notify(storageError);
  }, [storageError, notify]);


  // ==========================================================
  // AUTOMATIC TOAST DISMISSAL
  // ==========================================================

  useEffect(() => {

    if (!toast) return;

    const timer = window.setTimeout(() => {
      setToast(null);
    }, TOAST_DURATION);

    return () => {
      window.clearTimeout(timer);
    };

  }, [toast]);


  // ==========================================================
  // SIDEBAR CONTROLS
  // ==========================================================

  const toggleSidebar = useCallback(() => {

    setCollapsed((previous) => !previous);

  }, []);

  const openMobileSidebar = useCallback(() => {

    setMobileOpen(true);

  }, []);

  const closeMobileSidebar = useCallback(() => {

    setMobileOpen(false);

  }, []);


  // ==========================================================
  // MOBILE KEYBOARD & RESIZE SUPPORT
  // ==========================================================

  useEffect(() => {

    if (!mobileOpen) return;

    function handleEscape(event) {

      if (event.key === "Escape") {
        setMobileOpen(false);
      }

    }

    function handleResize() {

      if (window.innerWidth > MOBILE_BREAKPOINT) {
        setMobileOpen(false);
      }

    }

    window.addEventListener(
      "keydown",
      handleEscape
    );

    window.addEventListener(
      "resize",
      handleResize
    );

    return () => {

      window.removeEventListener(
        "keydown",
        handleEscape
      );

      window.removeEventListener(
        "resize",
        handleResize
      );

    };

  }, [mobileOpen]);


  // ==========================================================
  // ROUTE CHANGE HANDLING
  //
  // Shared event records and promotional drafts
  // remain available when navigating.
  // ==========================================================

  useEffect(() => {

    setMobileOpen(false);

    setSearch("");

    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "auto",
    });

  }, [location.pathname]);


  // ==========================================================
  // OPEN DASHBOARD
  // ==========================================================

  const handleOpenDashboard = useCallback(() => {

    setMobileOpen(false);

    navigate(ORGANIZER_ROUTES.dashboard);

  }, [navigate]);


  // ==========================================================
  // OPEN EVENTS COLLECTION
  // ==========================================================

  const handleOpenEvents = useCallback(() => {

    setMobileOpen(false);

    navigate(ORGANIZER_ROUTES.events);

  }, [navigate]);


  // ==========================================================
  // CREATE EVENT
  //
  // Accessible from both Dashboard and Events.
  // ==========================================================

  const handleCreateEvent = useCallback(() => {

    setMobileOpen(false);

    navigate(ORGANIZER_ROUTES.createEvent);

  }, [navigate]);


  // ==========================================================
  // OPEN EVENT PROMOTION
  // ==========================================================

  const handleOpenPromotion = useCallback(() => {

    setMobileOpen(false);

    navigate(ORGANIZER_ROUTES.promotion);

  }, [navigate]);


  // ==========================================================
  // SAVE EVENT DRAFT
  //
  // FRONTEND IMPLEMENTATION
  //
  // Creates a new draft in the shared events state.
  // Dashboard and Events automatically receive the
  // updated collection.
  //
  // No database or public event is created here.
  // ==========================================================

  const handleSaveEventDraft = useCallback(
  async (payload) => {
    const saved = await saveOrganizerDraft(payload);

    notify(`"${saved.name}" saved as a draft.`);

    return saved;
  },
  [notify]
);

const handlePublishEvent = useCallback(
  async (payload) => {
    const saved = await publishOrganizerEvent(payload);

    notify(
      `"${saved.name}" published. Registration is now open.`
    );

    return saved;
  },
  [notify]
);

const handleUpdateEvent = useCallback(
  async (payload) => {
    const saved = await updatePublishedEvent(payload);

    notify(`"${saved.name}" updated. The changes are live.`);

    return saved;
  },
  [notify]
);

const handleCancelEvent = useCallback(
  async (event) => {
    try {
      await cancelOrganizerEvent(event);

      notify(`"${event.name}" was cancelled.`);
    } catch (caught) {
      notify(caught.message);
    }
  },
  [notify]
);

const handleEventAttendance = useCallback(
  (event) => {
    navigate(
      `/organizer/attendance?event=${encodeURIComponent(
        event.id
      )}`
    );
  },
  [navigate]
);

// Drafts reopen in the wizard; published (upcoming or ongoing)
// events open in the same wizard in edit mode.
const handleReviewEvent = useCallback(
  (event) => {
    if (event.status === "Draft") {
      navigate(
        `/organizer/events/create?draft=${encodeURIComponent(
          event.id
        )}`
      );
      return;
    }

    if (["Published", "Ongoing"].includes(event.status)) {
      navigate(
        `/organizer/events/create?edit=${encodeURIComponent(
          event.id
        )}`
      );
      return;
    }

    notify(
      `"${event.name}" is ${String(event.status).toLowerCase()} and can no longer be edited.`
    );
  },
  [navigate, notify]
);

  // ==========================================================
  // FEATURE NAVIGATION
  //
  // Registered modules use React Router.
  // Unfinished modules display a notification.
  // ==========================================================

  const handleFeature = useCallback(
    
    (name) => {

      const feature = String(name || "")
        .trim()
        .toLowerCase();

      setMobileOpen(false);

      switch (feature) {

        case "dashboard":

          handleOpenDashboard();

          break;


        case "events":
        case "your events":
        case "view events":
        case "manage events":
        case "event management":

          handleOpenEvents();

          break;


        case "create event":
        case "new event":
        case "add event":

          handleCreateEvent();

          break;


        case "event promotion":
        case "ai studio":
        case "ai assistant":
        case "kitakit ai":
        case "kitakit ai studio":
        case "kitakit ai assistant":

          handleOpenPromotion();

          break;

        case "attendance":
  navigate("/organizer/attendance");
  break;

case "kiosk":
  navigate("/organizer/kiosk");
  break;

case "evaluations":
  navigate("/organizer/evaluations");
  break;

case "certificates":
  navigate("/organizer/certificates");
  break;

case "facebook":
  navigate("/organizer/facebook");
  break;

        default:

          notify(
            `${name || "This feature"} is coming soon.`
          );

          break;

      }

    },
    [
      handleOpenDashboard,
      handleOpenEvents,
      handleCreateEvent,
      handleOpenPromotion,
      navigate,
      notify,
    ]
  );


  // ==========================================================
  // SHARED OUTLET CONTEXT
  //
  // Single source of truth for all organizer pages.
  // ==========================================================

  const outletContext = useMemo(
    () => ({

      // ------------------------------------------------------
      // ORGANIZER INFORMATION
      // ------------------------------------------------------

      organizerName,


      // ------------------------------------------------------
      // EVENT DATA
      // ------------------------------------------------------

      events,


      // ------------------------------------------------------
      // EVENT MANAGEMENT
      // ------------------------------------------------------

      onCreateEvent: handleCreateEvent,

      onOpenEvents: handleOpenEvents,

      onSaveEventDraft: handleSaveEventDraft,
      onPublishEvent: handlePublishEvent,
      onUpdateEvent: handleUpdateEvent,

onManageEvent: handleEventAttendance,
onShowRegistrationQR: handleEventAttendance,

onReviewEvent: handleReviewEvent,
onEditEvent: handleReviewEvent,
onCancelEvent: handleCancelEvent,


      // ------------------------------------------------------
      // ATTENDANCE
      // ------------------------------------------------------

      attendanceRecords,


      attendanceConnected,


      // ------------------------------------------------------
      // GLOBAL SEARCH
      // ------------------------------------------------------

      search,

      setSearch,


      // ------------------------------------------------------
      // NOTIFICATIONS
      // ------------------------------------------------------

      setToast: notify,


      // ------------------------------------------------------
      // GENERAL NAVIGATION
      // ------------------------------------------------------

      onFeature: handleFeature,

      onOpenDashboard: handleOpenDashboard,

      onOpenPromotion: handleOpenPromotion,


      // ------------------------------------------------------
      // EVENT PROMOTION
      // ------------------------------------------------------

      promotion,

      setPromotion,

      promotionBusy,

      setPromotionBusy,

      promotionRequestRef,

      // Connected only when the backend has the service configured:
      // AI = kitakit.llmApiUrl; Facebook = a connected Page or n8n.
      onGeneratePromotion: features?.ai
        ? generatePromotion
        : undefined,

      onPublishPromotion: features?.facebook
        ? publishPromotion
        : undefined,


      /*
        FUTURE BACKEND INTEGRATION

        Event management:
        - onPublishEvent
        - onManageEvent
        - onEditEvent
        - onReviewEvent
        - onCancelEvent
        - onShowRegistrationQR

        Event promotion:
        - onGeneratePromotion
        - onPublishPromotion

        These callbacks will be connected when their
        corresponding modules and API endpoints
        are available.
      */

    }),
    [
      organizerName,

      events,
      eventsLoading,
      storageError,

      attendanceRecords,
      attendanceConnected,

      search,

      notify,

      handleFeature,
      handleOpenDashboard,
      handleOpenEvents,
      handleCreateEvent,
      handleSaveEventDraft,
      handleOpenPromotion,

      handlePublishEvent,
      handleUpdateEvent,
handleEventAttendance,
handleReviewEvent,
handleCancelEvent,
      features,

      promotion,
      promotionBusy,
    ]
  );


  // ==========================================================
  // ORGANIZER LAYOUT CLASSES
  // ==========================================================

  const layoutClassName = [

    "org-dashboard",

    collapsed && "sidebar-collapsed",

    showAssistant && "has-ai-assistant",

    mobileOpen && "is-mobile-navigation-open",

    isCreateEventPage && "is-event-configuration",

  ]
    .filter(Boolean)
    .join(" ");


  // ==========================================================
  // MAIN ORGANIZER RENDER
  // ==========================================================

  return (
    <div className={layoutClassName}>


      {/* =====================================================
          01 — GLOBAL SIDEBAR
      ===================================================== */}

      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggle={toggleSidebar}
        onClose={closeMobileSidebar}
        onFeature={handleFeature}
      />


      {/* =====================================================
          02 — MOBILE NAVIGATION OVERLAY
      ===================================================== */}

      <AnimatePresence initial={false}>

        {mobileOpen && (

          <motion.button
            type="button"
            className="org-mobile-overlay"
            aria-label="Close navigation"
            initial={
              reduceMotion
                ? false
                : { opacity: 0 }
            }
            animate={{
              opacity: 1,
            }}
            exit={{
              opacity: 0,
            }}
            transition={{
              duration: reduceMotion ? 0 : 0.2,
            }}
            onClick={closeMobileSidebar}
          />

        )}

      </AnimatePresence>


      {/* =====================================================
          03 — MAIN ORGANIZER WORKSPACE
      ===================================================== */}

      <div className="org-main">


        {/* GLOBAL TOPBAR */}

        <Topbar
          
         organizerName={organizer?.name}
  onMobileMenu={openMobileSidebar}
  onFeature={handleFeature}
        />


        {/* ROUTED PAGE CONTENT */}

        <motion.main
          className="org-content"
          initial={false}
          animate={{
            opacity: 1,
            y: 0,
          }}
          transition={{
            duration: reduceMotion ? 0 : 0.35,
            ease: EASE,
          }}
        >

          <Outlet context={outletContext} />

        </motion.main>

      </div>


      {/* =====================================================
          04 — GLOBAL FLOATING AI ASSISTANT

          Hidden during event configuration,
          event promotion, kiosk mode, and mobile navigation.
      ===================================================== */}

      {showAssistant && (

        <FloatingAIAssistant
          key={location.pathname}
          events={events}
          promotion={promotion}
          setPromotion={setPromotion}
          promotionBusy={promotionBusy}
          promotionRequestRef={promotionRequestRef}
          onOpenPromotion={handleOpenPromotion}
        />

      )}


      {/* =====================================================
          05 — SHARED TOAST NOTIFICATIONS
      ===================================================== */}

      <AnimatePresence initial={false}>

        {toast && (

          <motion.div
            key={toast.id}
            className="org-toast"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    y: 20,
                    scale: 0.96,
                  }
            }
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            exit={
              reduceMotion
                ? {
                    opacity: 0,
                  }
                : {
                    opacity: 0,
                    y: 10,
                    scale: 0.98,
                  }
            }
            transition={{
              duration: reduceMotion ? 0 : 0.25,
              ease: EASE,
            }}
          >


            {/* NOTIFICATION ICON */}

            <div className="org-toast-icon">

              <CheckCircle2
                size={19}
                strokeWidth={1.7}
                aria-hidden="true"
              />

            </div>


            {/* NOTIFICATION CONTENT */}

            <div className="org-toast-content">

              <strong>KITAKIT</strong>

              <span>{toast.message}</span>

            </div>


            {/* DISMISS NOTIFICATION */}

            <button
              type="button"
              className="org-icon-button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
            >

              <X
                size={16}
                aria-hidden="true"
              />

            </button>

          </motion.div>

        )}

      </AnimatePresence>

    </div>
  );
}