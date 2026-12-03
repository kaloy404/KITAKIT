import {
  Link,
  useOutletContext,
} from "react-router-dom";

import {
  motion,
  useReducedMotion,
} from "framer-motion";

import {
  ChevronRight,
  LayoutDashboard,
  FilePenLine,
  Sparkles,
} from "lucide-react";

import AIStudio from "../Components/AIStudio/AIStudio";

import "./EventPromotion.css";

/* ==========================================================
   KITAKIT — EVENT PROMOTION

   Dedicated AI promotional workspace.
   Shared organizer event data.
   Centralized promotional draft.
========================================================== */

const EASE = [0.22, 1, 0.36, 1];

const EMPTY_EVENTS = [];

const TASK_LABELS = {
  announcement: "Event announcement",
  registration: "Registration promotion",
  countdown: "Event countdown",
  appreciation: "Post-event appreciation",
};

/* ==========================================================
   PAGE BREADCRUMB
========================================================== */

function PromotionBreadcrumb() {
  return (
    <nav
      className="ep-breadcrumb"
      aria-label="Breadcrumb"
    >
      <Link
        to="/organizer"
        className="ep-breadcrumb-link"
      >
        <LayoutDashboard
          size={13}
          strokeWidth={1.7}
          aria-hidden="true"
        />

        <span>Workspace</span>
      </Link>

      <ChevronRight
        size={12}
        aria-hidden="true"
      />

      <span aria-current="page">
        Event Promotion
      </span>
    </nav>
  );
}

/* ==========================================================
   PROMOTIONAL DRAFT CONFIGURATION
========================================================== */

function getDraftStatus({
  promotion,
  selectedEvent,
  busy,
}) {
  const hasCaption = Boolean(
    promotion?.caption?.trim()
  );

  const hasPrompt = Boolean(
    promotion?.prompt?.trim()
  );

  const saved =
    hasCaption &&
    Boolean(promotion?.saved);

  const preparedTask =
    TASK_LABELS[promotion?.purpose] ||
    null;

  /* PROCESSING REQUEST */

  if (busy) {
    return {
      className: "is-processing",

      label: "Processing request",

      description:
        "Your promotional request is being processed.",

      hasCaption,
      hasPrompt,
    };
  }

  /* SAVED DRAFT */

  if (saved) {
    return {
      className: "is-saved",

      label: "Session draft saved",

      description:
        "Your promotional caption is saved for this session.",

      hasCaption,
      hasPrompt,
    };
  }

  /* EXISTING CAPTION */

  if (hasCaption) {
    return {
      className: "is-editing",

      label: "Draft in progress",

      description:
        "Continue refining your promotional caption.",

      hasCaption,
      hasPrompt,
    };
  }

  /* PREPARED PROMOTIONAL TASK */

  if (selectedEvent && hasPrompt) {
    return {
      className: "is-prepared",

      label: "Task prepared",

      description: preparedTask
        ? `${preparedTask} — ready to generate.`
        : "Your promotional instructions are ready.",

      hasCaption,
      hasPrompt,
    };
  }

  /* EVENT SELECTED */

  if (selectedEvent) {
    return {
      className: "is-empty",

      label: "Ready to create",

      description:
        "Describe the promotional content you want to create.",

      hasCaption,
      hasPrompt,
    };
  }

  /* EMPTY WORKSPACE */

  return {
    className: "is-empty",

    label: "Ready to create",

    description:
      "Select an event to prepare promotional content.",

    hasCaption,
    hasPrompt,
  };
}

/* ==========================================================
   PROMOTIONAL DRAFT STATUS

   Positioned below the AI Studio.
   Uses shared promotional state.
========================================================== */

function DraftStatus({
  promotion,
  events,
  busy = false,
}) {
  const selectedEvent = events.find(
    (event) =>
      String(event.id) ===
      String(promotion?.eventId)
  );

  const status = getDraftStatus({
    promotion,
    selectedEvent,
    busy,
  });

  const isPrepared =
    Boolean(selectedEvent) &&
    status.hasPrompt &&
    !status.hasCaption;

  const DraftIcon = isPrepared
    ? Sparkles
    : FilePenLine;

  return (
    <section
      className="ep-draft-status"
      aria-label="Current promotional draft"
    >
      {/* DRAFT INFORMATION */}

      <div className="ep-draft-information">

        <div className="ep-draft-icon">
          <DraftIcon
            size={16}
            strokeWidth={1.7}
            aria-hidden="true"
          />
        </div>

        <div className="ep-draft-details">

          <strong>
            {selectedEvent?.name ||
              "No event selected"}
          </strong>

          <small>
            {status.description}
          </small>

        </div>

      </div>

      {/* CURRENT DRAFT STATUS */}

      <span
        className={
          `ep-draft-indicator ${status.className}`
        }
        role="status"
        aria-live="polite"
      >
        <i aria-hidden="true" />

        {status.label}
      </span>
    </section>
  );
}

/* ==========================================================
   MAIN EVENT PROMOTION PAGE
========================================================== */

export default function EventPromotion() {
  const reduceMotion =
    useReducedMotion();

  /* ========================================================
     SHARED ORGANIZER CONTEXT
  ======================================================== */

  const {
    events: rawEvents = EMPTY_EVENTS,

    promotion,

    promotionBusy = false,
  } = useOutletContext() || {};

  /* ========================================================
     VALID EVENT COLLECTION
  ======================================================== */

  const events = Array.isArray(rawEvents)
    ? rawEvents.filter(
        (event) =>
          event &&
          event.id != null
      )
    : EMPTY_EVENTS;

  /* ========================================================
     SMOOTH PAGE TRANSITIONS
  ======================================================== */

  const pageVariants = {
    hidden: {
      opacity: 0,
    },

    visible: {
      opacity: 1,

      transition: {
        duration:
          reduceMotion ? 0 : 0.25,

        staggerChildren:
          reduceMotion ? 0 : 0.045,
      },
    },
  };

  const sectionVariants = {
    hidden: {
      opacity: 0,

      y: reduceMotion ? 0 : 6,
    },

    visible: {
      opacity: 1,

      y: 0,

      transition: {
        duration:
          reduceMotion ? 0 : 0.35,

        ease: EASE,
      },
    },
  };

  /* ========================================================
     PAGE RENDER
  ======================================================== */

  return (
    <motion.div
      className="org-event-promotion"
      variants={pageVariants}
      initial={
        reduceMotion
          ? false
          : "hidden"
      }
      animate="visible"
    >

      {/* ====================================================
          01. PAGE BREADCRUMB
      ==================================================== */}

      <motion.div
        variants={sectionVariants}
      >
        <PromotionBreadcrumb />
      </motion.div>


      {/* ====================================================
          02. KITAKIT AI STUDIO

          Primary workspace.
          No redundant promotional header.
      ==================================================== */}

      <motion.div
        className="ep-studio-wrapper"
        variants={sectionVariants}
      >
        <AIStudio
          events={events}
        />
      </motion.div>


      {/* ====================================================
          03. CURRENT PROMOTIONAL DRAFT
      ==================================================== */}

      <motion.div
        variants={sectionVariants}
      >
        <DraftStatus
          promotion={promotion}
          events={events}
          busy={promotionBusy}
        />
      </motion.div>

    </motion.div>
  );
}