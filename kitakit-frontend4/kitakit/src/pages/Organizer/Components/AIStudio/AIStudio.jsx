import {
  useState,
  useEffect,
  useMemo,
  useId,
  useRef,
} from "react";

import { Link, useOutletContext } from "react-router-dom";
import { apiRequest } from "../../../../lib/api";

import {
  motion,
  AnimatePresence,
  useReducedMotion,
} from "framer-motion";

import {
  Sparkles,
  ArrowUp,
  ArrowUpRight,
  X,
  ChevronRight,
  Heart,
  Plus,
  CalendarDays,
  Megaphone,
  Ticket,
  Clock3,
  Copy,
  RefreshCw,
  Pencil,
  ImagePlus,
  Image as ImageIcon,
  Save,
  UsersRound,
  ThumbsUp,
  MessageCircle,
  Share2,
  ChevronDown,
  LoaderCircle,
  ShieldCheck,
  CircleAlert,
} from "lucide-react";

import Facebook from "../FacebookIcon";

import "./AIStudio.css";

/* ==========================================================
   KITAKIT — SHARED AI PROMOTION WORKSPACE
========================================================== */

const EASE = [0.22, 1, 0.36, 1];

const EMPTY_EVENTS = [];

export const EMPTY_PROMOTION = {
  eventId: "",
  prompt: "",
  purpose: "custom",
  lastPrompt: "",
  caption: "",
  poster: "",
  saved: false,
};

const SUGGESTIONS = [
  {
    id: "announcement",
    label: "Announce an event",
    icon: Megaphone,
    prompt: "Create an engaging announcement for my event.",
  },
  {
    id: "registration",
    label: "Boost registrations",
    icon: Ticket,
    prompt: "Encourage participants to register for my event.",
  },
  {
    id: "countdown",
    label: "Event countdown",
    icon: Clock3,
    prompt: "Create an exciting event countdown caption.",
  },
];

const APPRECIATION = {
  id: "appreciation",
  label: "Post-event appreciation",
  icon: Heart,
  prompt:
    "Write a thank-you caption for participants and organizers.",
};

const REVISIONS = [
  "Make it shorter",
  "More professional",
  "Translate to Bisaya",
];

const PUBLISHABLE_STATUSES = [
  "published",
  "upcoming",
  "ongoing",
  "completed",
];

/* ==========================================================
   SHARED UTILITY FUNCTIONS
========================================================== */

function normalizeStatus(status) {
  return String(status || "")
    .trim()
    .toLowerCase();
}

function getPromotionEvents(events) {
  return Array.isArray(events)
    ? events.filter((event) => {
        return (
          event?.id != null &&
          !["cancelled", "canceled"].includes(
            normalizeStatus(event.status)
          ) &&
          event.promotionEnabled !== false
        );
      })
    : EMPTY_EVENTS;
}

function getSuggestions(event) {
  const status = normalizeStatus(event?.status);

  if (status === "completed") {
    return [APPRECIATION];
  }

  return SUGGESTIONS;
}

function canPublishEvent(event) {
  return (
    Boolean(event) &&
    PUBLISHABLE_STATUSES.includes(
      normalizeStatus(event.status)
    )
  );
}

/* ==========================================================
   ORIGINAL ANIMATED NEURAL ORB

   Preserved geometry:
   - Five outer orbital rings
   - Twenty-two wireframe ellipses
   - Original copper and violet gradient
   - Glowing four-point core
========================================================== */

function NeuralOrb() {
  const gradientId = useId();
  const glowId = useId();

  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className="ais-orb"
      aria-hidden="true"
      animate={
        reduceMotion
          ? undefined
          : { y: [0, -3, 0] }
      }
      transition={{
        duration: 5,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    >
      <svg
        viewBox="0 0 120 120"
        fill="none"
        focusable="false"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={glowId}>
            <stop
              stopColor="#ff6023"
              stopOpacity=".32"
            />

            <stop
              offset="100%"
              stopColor="#ff6023"
              stopOpacity="0"
            />
          </radialGradient>

          <linearGradient
            id={gradientId}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop stopColor="#ffe4cc" />

            <stop
              offset="50%"
              stopColor="#ff6023"
            />

            <stop
              offset="100%"
              stopColor="#cb9bf7"
            />
          </linearGradient>
        </defs>

        <circle
          cx="60"
          cy="60"
          r="60"
          fill={`url(#${glowId})`}
        />

        {/* OUTER ORBITAL RINGS */}

        <g className="ais-orbit">
          {Array.from({ length: 5 }, (_, i) => (
            <ellipse
              key={i}
              cx="60"
              cy="60"
              rx={52 - i * 3}
              ry={16 + i * 5}
              transform={`rotate(${i * 36} 60 60)`}
              stroke={`url(#${gradientId})`}
              strokeWidth=".6"
              opacity=".4"
            />
          ))}
        </g>

        {/* INNER NEURAL WIREFRAME */}

        <g className="ais-wireframe">
          {Array.from({ length: 22 }, (_, i) => (
            <ellipse
              key={i}
              cx="60"
              cy="60"
              rx="33"
              ry={6 + i * 1.2}
              transform={`rotate(${i * 16.4} 60 60)`}
              stroke={`url(#${gradientId})`}
              strokeWidth=".8"
              opacity={i % 3 === 0 ? ".9" : ".5"}
            />
          ))}
        </g>

        {/* GLOWING NEURAL CORE */}

        <path
          className="ais-orb-core"
          d="
            M60 40
            Q64 56 80 60
            Q64 64 60 80
            Q56 64 40 60
            Q56 56 60 40
          "
        />
      </svg>
    </motion.div>
  );
}

/* ==========================================================
   FRONTEND TEMPLATE PREVIEW

   This is not an actual LLM.
   Actual AI generation requires onGeneratePromotion.
========================================================== */

function createPreviewCaption(event, purpose) {
  const name = event.name || "Upcoming event";

  const completed =
    normalizeStatus(event.status) === "completed";

  const details = [
    event.date && `Date: ${event.date}`,
    event.venue && `Venue: ${event.venue}`,
  ].filter(Boolean);

  if (completed) {
    return [
      `Celebrating ${name}!`,
      "",
      `Thank you to everyone who took part in ${name}. Your participation made this event possible.`,
      "",
      ...details,
    ].join("\n");
  }

  let introduction;

  switch (purpose) {
    case "registration":
      introduction =
        `Be part of ${name}! Discover what the event has to offer and prepare to join us.`;
      break;

    case "countdown":
      introduction =
        `Get ready for ${name}! Mark your calendar and stay tuned for event updates.`;
      break;

    default:
      introduction =
        `Something exciting is coming! Discover ${name} and be part of an engaging event experience.`;
  }

  const additionalDetails = [
    ...details,

    event.type === "Free"
      ? "Registration type: Free"
      : null,

    event.registrationUrl || null,
  ].filter(Boolean);

  return [
    introduction,
    "",
    ...additionalDetails,
  ]
    .join("\n")
    .trim();
}

/* ==========================================================
   REUSABLE PROMPT COMPOSER
========================================================== */

function PromptComposer({
  promotion,
  events,
  selectedEvent,
  loading,
  onChange,
  onSelectEvent,
  onSubmit,
}) {
  const canSubmit =
    Boolean(selectedEvent) &&
    Boolean(promotion.prompt.trim()) &&
    !loading;

  return (
    <form
      className="ais-composer"
      onSubmit={(event) => {
        event.preventDefault();

        if (canSubmit) {
          onSubmit();
        }
      }}
    >
      <textarea
        aria-label="Promotion instructions"
        placeholder={
          promotion.caption
            ? "Describe how you want to refine your caption..."
            : "Describe what you want to create for your event..."
        }
        value={promotion.prompt}
        maxLength={1500}
        rows={2}
        disabled={loading}
        onChange={(event) =>
          onChange({
            prompt: event.target.value,
            purpose: "custom",
          })
        }
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();

            if (canSubmit) {
              onSubmit();
            }
          }
        }}
      />

      <div className="ais-composer-toolbar">
        {/* EVENT SELECTOR */}

        <div className="ais-select">
          <CalendarDays
            size={14}
            aria-hidden="true"
          />

          <select
            aria-label="Select event"
            value={
              selectedEvent
                ? promotion.eventId
                : ""
            }
            disabled={loading}
            onChange={(event) =>
              onSelectEvent(event.target.value)
            }
          >
            <option value="">
              Select event
            </option>

            {events.map((event) => (
              <option
                key={event.id}
                value={String(event.id)}
              >
                {event.name || "Untitled event"}
              </option>
            ))}
          </select>

          <ChevronDown
            size={12}
            aria-hidden="true"
          />
        </div>

        {/* PLATFORM INDICATOR */}

       <Link
  to="/organizer/facebook"
  className="ais-platform"
  aria-label="Connect or manage your Facebook Page"
  title="Connect or manage your Facebook Page"
>
  <Facebook size={15} />

  Facebook
</Link>

        {/* GENERATE BUTTON */}

        <button
          type="submit"
          className="ais-send"
          aria-label="Generate promotional caption"
          disabled={!canSubmit}
        >
          {loading ? (
            <LoaderCircle
              size={19}
              className="ais-spinner"
            />
          ) : (
            <ArrowUp size={19} />
          )}
        </button>
      </div>
    </form>
  );
}

/* ==========================================================
   FACEBOOK POST PREVIEW
========================================================== */

function FacebookPreview({
  caption,
  poster,
  event,
  saved,
  loading,
  onPosterChange,
  onSave,
  onReview,
}) {
  const fileRef = useRef(null);

  const [facebookPage, setFacebookPage] = useState(null);
const [pageLoading, setPageLoading] = useState(true);
const [pageError, setPageError] = useState("");

useEffect(() => {
  let controller;

  async function loadFacebookPage() {
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;

    setPageLoading(true);
    setPageError("");

    try {
      const data = await apiRequest("/organizer/facebook", {
        auth: true,
        signal,
      });

      if (signal.aborted) return;

      setFacebookPage(
        data?.connected ? data.page : null
      );
    } catch (error) {
      if (signal.aborted) return;

      setFacebookPage(null);
      setPageError("Could not load your Facebook Page.");
    } finally {
      if (!signal.aborted) setPageLoading(false);
    }
  }

  loadFacebookPage();

  // Refresh when returning from connecting Facebook in another tab.
  window.addEventListener("focus", loadFacebookPage);

  return () => {
    controller?.abort();
    window.removeEventListener("focus", loadFacebookPage);
  };
}, []);

  const isDraft =
    normalizeStatus(event?.status) === "draft";

  const publishEligible =
    canPublishEvent(event);

  const hasCaption =
    Boolean(caption.trim());

  return (
    <aside
      className="ais-preview"
      aria-label="Facebook post preview"
    >
      {/* PREVIEW HEADER */}

      <div className="ais-preview-header">
        <div>
          <Facebook size={19} />

          <h3>Post preview</h3>
        </div>

        <span className="ais-draft-label">
          {saved ? "Saved draft" : "Draft"}
        </span>
      </div>

      {/* FACEBOOK POST */}

      <div className="ais-facebook-post">
        <div className="ais-facebook-profile">
         <div className="ais-page-avatar">
  <UsersRound size={18} />

  {facebookPage?.picture_url && (
    <img
      key={facebookPage.picture_url}
      src={facebookPage.picture_url}
      alt={`${facebookPage.name} profile`}
      referrerPolicy="no-referrer"
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
    />
  )}
</div>

          <div>
            <strong>
  {pageLoading
    ? "Loading Facebook Page…"
    : pageError
      ? "Facebook Page unavailable"
      : facebookPage?.name || "No Facebook Page connected"}
</strong>

<small>
  {pageLoading
    ? "Checking connection…"
    : pageError
      ? pageError
      : facebookPage
        ? "Connected Page · Post preview"
        : "Connect a Facebook Page to publish"}
</small>
          </div>
        </div>

        {/* GENERATED CAPTION */}

        <div className="ais-facebook-caption">
          {caption ||
            "Your promotional caption will appear here."}
        </div>

        {/* EVENT POSTER */}

        {poster ? (
          <img
            src={poster}
            className="ais-poster"
            alt="Selected event poster"
          />
        ) : (
          <button
            type="button"
            className="ais-poster-empty"
            disabled={loading || !event}
            onClick={() => fileRef.current?.click()}
          >
            <ImageIcon size={30} />

            <strong>
              {event?.name || "Event poster"}
            </strong>

            <small>
              Upload your event artwork
            </small>
          </button>
        )}

        {/* DECORATIVE SOCIAL ACTIONS */}

        <div
          className="ais-social-actions"
          aria-hidden="true"
        >
          <ThumbsUp size={15} />

          <MessageCircle size={15} />

          <Share2 size={15} />
        </div>
      </div>

      {/* HIDDEN POSTER INPUT */}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(event) => {
          const file =
            event.target.files?.[0];

          if (file) {
            onPosterChange(file);
          }

          event.target.value = "";
        }}
      />

      {/* PUBLISHING ACTIONS */}

      <div className="ais-publishing-actions">
        <button
          type="button"
          className="ais-secondary-action"
          disabled={loading || !event}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus size={16} />

          {poster
            ? "Replace poster"
            : "Upload poster"}
        </button>

        <button
          type="button"
          className="ais-secondary-action"
          disabled={!hasCaption || loading}
          onClick={onSave}
        >
          <Save size={16} />

          Save draft
        </button>

        <button
          type="button"
          className="ais-publish"
          disabled={
            !hasCaption ||
            loading ||
            !publishEligible
          }
          onClick={onReview}
        >
          <Facebook size={16} />

          Review &amp; publish
        </button>
      </div>

      <div className="ais-approval-note">
        <ShieldCheck size={13} />

        {isDraft
          ? "Publish the event before promoting it publicly."
          : "Organizer approval required."}
      </div>
    </aside>
  );
}

/* ==========================================================
   MAIN AI PROMOTION WORKSPACE

   Used exclusively by the Event Promotion page.
========================================================== */

export default function AIStudio({
  events: suppliedEvents,
}) {
  const context = useOutletContext() || {};

  const {
    events: contextEvents = EMPTY_EVENTS,

    promotion,
    setPromotion,

    onGeneratePromotion,
    onPublishPromotion,

    promotionBusy = false,
    setPromotionBusy,
    promotionRequestRef,

    setToast,
  } = context;

  const reduceMotion = useReducedMotion();

  const workspaceId = useId();

  const localRequestLock = useRef(false);

  const requestLock =
    promotionRequestRef ?? localRequestLock;

  const posterRequest = useRef(0);

  const captionRef = useRef(null);

  const conversationRef = useRef(null);

  /* ========================================================
     LOCAL WORKSPACE STATE
  ======================================================== */

  const [localLoading, setLoading] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [editing, setEditing] =
    useState(false);

  const [reviewing, setReviewing] =
    useState(false);

  const [previewOnly, setPreviewOnly] =
    useState(false);

  const [localPromotion, setLocalPromotion] =
    useState({
      ...EMPTY_PROMOTION,
    });

  const loading =
    localLoading || promotionBusy;

  const busy =
    loading || requestLock.current;

  /* ========================================================
     SHARED EVENT COLLECTION
  ======================================================== */

  const events =
    suppliedEvents ?? contextEvents;

  const availableEvents = useMemo(
    () => getPromotionEvents(events),
    [events]
  );

  const draft =
    promotion ?? localPromotion;

  const updatePromotion =
    setPromotion ?? setLocalPromotion;

  const selectedEvent = availableEvents.find(
    (event) =>
      String(event.id) ===
      String(draft.eventId)
  );

  const suggestions =
    getSuggestions(selectedEvent);

  const hasAIService =
    typeof onGeneratePromotion === "function";

  /* ========================================================
     WORKSPACE EFFECTS
  ======================================================== */

  useEffect(() => {
    return () => {
      posterRequest.current += 1;
    };
  }, []);

  useEffect(() => {
    if (editing) {
      captionRef.current?.focus();
    }
  }, [editing]);

  useEffect(() => {
    const container =
      conversationRef.current;

    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,

      behavior: reduceMotion
        ? "auto"
        : "smooth",
    });
  }, [
    draft.lastPrompt,
    draft.caption,
    loading,
    reduceMotion,
  ]);

  /* ========================================================
     UPDATE SHARED PROMOTIONAL DRAFT
  ======================================================== */

  const updateDraft = (changes) => {
    if (requestLock.current) return;

    updatePromotion((previous) => ({
      ...previous,
      ...changes,
      saved: false,
    }));

    setReviewing(false);
    setMessage("");
  };

  /* ========================================================
     SELECT EVENT
  ======================================================== */

  const handleSelectEvent = (eventId) => {
    if (
      busy ||
      eventId === draft.eventId
    ) {
      return;
    }

    const hasExistingContent = Boolean(
      draft.caption || draft.poster
    );

    if (
      hasExistingContent &&
      !window.confirm(
        "Switching events will replace the current caption and poster. Continue?"
      )
    ) {
      return;
    }

    posterRequest.current += 1;

    const event = availableEvents.find(
      (item) =>
        String(item.id) === eventId
    );

    updatePromotion((previous) => ({
      ...EMPTY_PROMOTION,

      eventId,

      prompt: previous.prompt,
      purpose: previous.purpose,

      poster: event?.posterUrl || "",
    }));

    setEditing(false);
    setReviewing(false);
    setPreviewOnly(false);
    setMessage("");
  };

  /* ========================================================
     GENERATE OR REVISE PROMOTIONAL CAPTION
  ======================================================== */

  const generateCaption = async (
    instruction = draft.prompt
  ) => {
    const instructions =
      String(instruction || "").trim();

    if (
      !selectedEvent ||
      !instructions ||
      requestLock.current ||
      promotionBusy
    ) {
      return;
    }

    const requestedEventId =
      String(selectedEvent.id);

    setReviewing(false);
    setEditing(false);
    setMessage("");

    requestLock.current = true;

    setLoading(true);
    setPromotionBusy?.(true);

    try {
      let caption;

      /* ACTUAL AI SERVICE INTEGRATION */

      if (hasAIService) {
        const result =
          await onGeneratePromotion({
            eventId: selectedEvent.id,

            platform: "facebook",

            purpose: draft.purpose,

            instructions,

            currentCaption: draft.caption,
          });

        caption =
          typeof result === "string"
            ? result
            : result?.caption;

        if (
          typeof caption !== "string" ||
          !caption.trim()
        ) {
          throw new Error(
            "No caption was returned by the AI service."
          );
        }

        setPreviewOnly(false);
      } else {
        /* FRONTEND TEMPLATE PREVIEW */

        if (draft.caption) {
          throw new Error(
            "Connect the AI service to regenerate or revise captions."
          );
        }

        caption = createPreviewCaption(
          selectedEvent,
          draft.purpose
        );

        setPreviewOnly(true);
      }

      /* PROTECT AGAINST STALE EVENT RESPONSES */

      updatePromotion((previous) => {
        if (
          String(previous.eventId) !==
          requestedEventId
        ) {
          return previous;
        }

        return {
          ...previous,

          lastPrompt: instructions,

          prompt: "",

          purpose: "custom",

          caption: caption.trim(),

          saved: false,
        };
      });
    } catch (error) {
      setMessage(
        error?.message ||
          "Unable to prepare the promotional caption."
      );
    } finally {
      requestLock.current = false;

      setLoading(false);

      setPromotionBusy?.(false);
    }
  };

  /* ========================================================
     PROMOTIONAL TASK SUGGESTIONS
  ======================================================== */

  const handleSuggestion = (suggestion) => {
    if (busy) return;

    updateDraft({
      prompt: suggestion.prompt,
      purpose: suggestion.id,
    });
  };

  /* ========================================================
     POSTER UPLOAD

     Frontend validation and preview only.
  ======================================================== */

  const handlePosterChange = (file) => {
    if (
      busy ||
      !selectedEvent ||
      !file
    ) {
      return;
    }

    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/webp",
    ];

    if (
      !allowedTypes.includes(file.type)
    ) {
      setMessage(
        "Please select a PNG, JPEG, or WebP image."
      );

      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage(
        "Poster size must not exceed 5 MB."
      );

      return;
    }

    const requestId =
      ++posterRequest.current;

    const eventId =
      String(draft.eventId);

    const reader =
      new FileReader();

    reader.onload = () => {
      if (
        requestId !==
          posterRequest.current ||
        requestLock.current
      ) {
        return;
      }

      updatePromotion((previous) => {
        if (
          String(previous.eventId) !==
          eventId
        ) {
          return previous;
        }

        return {
          ...previous,

          poster: String(reader.result),

          saved: false,
        };
      });

      setReviewing(false);
      setMessage("");
    };

    reader.onerror = () => {
      if (
        requestId ===
        posterRequest.current
      ) {
        setMessage(
          "Unable to read the selected image."
        );
      }
    };

    reader.readAsDataURL(file);
  };

  /* ========================================================
     COPY PROMOTIONAL CAPTION
  ======================================================== */

  const handleCopy = async () => {
    if (!draft.caption.trim()) return;

    try {
      await navigator.clipboard.writeText(
        draft.caption
      );

      setToast?.(
        "Caption copied successfully."
      );
    } catch {
      setMessage(
        "Unable to copy. You may select the caption manually."
      );
    }
  };

  /* ========================================================
     SAVE SESSION DRAFT
  ======================================================== */

  const handleSave = () => {
    if (
      requestLock.current ||
      !draft.caption.trim()
    ) {
      return;
    }

    updatePromotion((previous) => ({
      ...previous,
      saved: true,
    }));

    setToast?.(
      "Draft saved for this workspace session."
    );
  };

  /* ========================================================
     REVIEW PUBLICATION
  ======================================================== */

  const handleReview = () => {
    if (
      busy ||
      !draft.caption.trim() ||
      !canPublishEvent(selectedEvent)
    ) {
      return;
    }

    setMessage("");
    setEditing(false);
    setReviewing(true);
  };

  /* ========================================================
     APPROVED FACEBOOK PUBLICATION

     Actual publication requires a connected backend.
  ======================================================== */

  const handlePublish = async () => {
    if (
      requestLock.current ||
      promotionBusy ||
      !selectedEvent ||
      !draft.caption.trim() ||
      !reviewing
    ) {
      return;
    }

    if (!canPublishEvent(selectedEvent)) {
      setMessage(
        "This event is not eligible for public promotion."
      );

      return;
    }

    if (
      typeof onPublishPromotion !== "function"
    ) {
      setMessage(
        "Facebook publishing is not connected yet."
      );

      setReviewing(false);

      return;
    }

    requestLock.current = true;

    setLoading(true);
    setPromotionBusy?.(true);

    setMessage("");

    try {
      const result =
        await onPublishPromotion({
          eventId: selectedEvent.id,

          caption: draft.caption,

          poster: draft.poster,

          platform: "facebook",

          approved: true,
        });

      if (result?.status !== "published") {
        throw new Error(
          "Publication has not been confirmed."
        );
      }

      setReviewing(false);

      setToast?.(
        "Facebook post published successfully."
      );
    } catch (error) {
      setMessage(
        error?.message ||
          "Unable to publish the promotional post."
      );
    } finally {
      requestLock.current = false;

      setLoading(false);

      setPromotionBusy?.(false);
    }
  };

  /* ========================================================
     START A NEW CAPTION
  ======================================================== */

  const handleReset = () => {
    if (busy) return;

    const hasDraft = Boolean(
      draft.caption ||
      draft.prompt ||
      draft.poster
    );

    if (
      hasDraft &&
      !window.confirm(
        "Start a new promotional draft?"
      )
    ) {
      return;
    }

    posterRequest.current += 1;

    updatePromotion({
      ...EMPTY_PROMOTION,

      eventId: draft.eventId,

      poster:
        selectedEvent?.posterUrl || "",
    });

    setReviewing(false);
    setEditing(false);
    setPreviewOnly(false);
    setMessage("");
  };

  /* ========================================================
     FULL WORKSPACE RENDER
  ======================================================== */

  return (
    <motion.section
      className="org-ai-studio is-expanded"
      layout={!reduceMotion}
      transition={{
        duration: reduceMotion ? 0 : 0.4,
        ease: EASE,
      }}
    >
      {/* ====================================================
          01. AI WORKSPACE HEADER
      ==================================================== */}

      <header className="ais-header">
        <div className="ais-identity">
          <NeuralOrb />

          <div>
            <h2>
              KITAKIT AI Assistant
            </h2>

            <p>
              {selectedEvent?.name ||
                "Your intelligent event promotion assistant"}
            </p>
          </div>
        </div>

        <div className="ais-header-actions">
          <button
            type="button"
            className="ais-icon-action"
            disabled={loading}
            onClick={handleReset}
            title="New caption"
            aria-label="New caption"
          >
            <Plus size={16} />

            <span>
              New caption
            </span>
          </button>
        </div>
      </header>

      {/* ====================================================
          02. SHARED AI WORKSPACE
      ==================================================== */}

      <motion.div
        id={workspaceId}
        className="ais-workspace"
        initial={
          reduceMotion
            ? false
            : {
                opacity: 0,
                y: 8,
              }
        }
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          duration: reduceMotion ? 0 : 0.3,
          ease: EASE,
        }}
      >
        {/* ==================================================
            LEFT — CONTENT CREATION
        ================================================== */}

        <div className="ais-conversation">
          <div
            ref={conversationRef}
            className="ais-conversation-body"
            aria-busy={loading}
          >
            {/* EMPTY WORKSPACE */}

            {!draft.caption && !loading && (
              <div className="ais-welcome">
                <NeuralOrb />

                <h3>
                  Your ideas. Amplified by AI.
                </h3>

                <p>
                  Select an event and describe the
                  promotional content you want to create.
                </p>
              </div>
            )}

            {/* MOST RECENT PROMOTIONAL REQUEST */}

            {draft.lastPrompt && (
              <div className="ais-user-message">
                {draft.lastPrompt}
              </div>
            )}

            {/* GENERATION STATUS */}

            {loading && (
              <div
                className="ais-loading"
                role="status"
              >
                <LoaderCircle
                  size={18}
                  className="ais-spinner"
                />

                Preparing your request...
              </div>
            )}

            {/* GENERATED CAPTION */}

            {draft.caption && (
              <div className="ais-ai-message">
                <div className="ais-message-avatar">
                  <Sparkles size={17} />
                </div>

                <div className="ais-message-content">
                  <span className="ais-assistant-name">
                    KitaKit AI
                  </span>

                  <p className="ais-response-intro">
                    {previewOnly || !hasAIService
                      ? "Here is a template-based preview of your promotional caption."
                      : "Here's your promotional caption."}
                  </p>

                  <div className="ais-caption-card">
                    {/* CAPTION EDITOR */}

                    {editing ? (
                      <textarea
                        ref={captionRef}
                        className="ais-caption-editor"
                        value={draft.caption}
                        rows={7}
                        disabled={loading}
                        aria-label="Edit promotional caption"
                        onChange={(event) =>
                          updateDraft({
                            caption: event.target.value,
                          })
                        }
                      />
                    ) : (
                      <div className="ais-caption-text">
                        {draft.caption}
                      </div>
                    )}

                    {/* CAPTION ACTIONS */}

                    <div className="ais-caption-actions">
                      <button
                        type="button"
                        title="Copy caption"
                        aria-label="Copy caption"
                        onClick={handleCopy}
                      >
                        <Copy size={15} />
                      </button>

                      <button
                        type="button"
                        title="Regenerate caption"
                        aria-label="Regenerate caption"
                        disabled={loading}
                        onClick={() =>
                          generateCaption(
                            draft.lastPrompt ||
                              "Regenerate this caption."
                          )
                        }
                      >
                        <RefreshCw size={15} />
                      </button>

                      <button
                        type="button"
                        disabled={loading}
                        title={
                          editing
                            ? "Finish editing"
                            : "Edit caption"
                        }
                        aria-label={
                          editing
                            ? "Finish editing"
                            : "Edit caption"
                        }
                        onClick={() =>
                          setEditing(
                            (previous) => !previous
                          )
                        }
                      >
                        {editing ? (
                          <Save size={15} />
                        ) : (
                          <Pencil size={15} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* =================================================
              PROMOTIONAL SUGGESTIONS
          ================================================= */}

          <div className="ais-suggestions">
            {draft.caption
              ? REVISIONS.map((revision) => (
                  <button
                    type="button"
                    key={revision}
                    disabled={loading}
                    onClick={() =>
                      updateDraft({
                        prompt: revision,
                        purpose: "custom",
                      })
                    }
                  >
                    {revision}
                  </button>
                ))
              : suggestions.map((suggestion) => {
                  const Icon =
                    suggestion.icon;

                  return (
                    <button
                      type="button"
                      key={suggestion.id}
                      disabled={loading}
                      onClick={() =>
                        handleSuggestion(suggestion)
                      }
                    >
                      <Icon size={13} />

                      {suggestion.label}
                    </button>
                  );
                })}
          </div>

          {/* PROMOTIONAL INSTRUCTIONS */}

          <PromptComposer
            promotion={draft}
            events={availableEvents}
            selectedEvent={selectedEvent}
            loading={loading}
            onChange={updateDraft}
            onSelectEvent={handleSelectEvent}
            onSubmit={() => generateCaption()}
          />
        </div>

        {/* ==================================================
            RIGHT — FACEBOOK POST PREVIEW
        ================================================== */}

        <FacebookPreview
          caption={draft.caption}
          poster={draft.poster}
          event={selectedEvent}
          saved={draft.saved}
          loading={loading}
          onPosterChange={handlePosterChange}
          onSave={handleSave}
          onReview={handleReview}
        />
      </motion.div>

      {/* ====================================================
          03. PUBLICATION CONFIRMATION
      ==================================================== */}

      <AnimatePresence initial={false}>
        {reviewing && (
          <motion.div
            className="ais-review-panel"
            role="group"
            aria-label="Confirm Facebook publication"
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    y: 6,
                  }
            }
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
            }}
            transition={{
              duration:
                reduceMotion ? 0 : 0.22,
            }}
          >
            <ShieldCheck size={22} />

            <div className="ais-review-description">
              <strong>
                Approve Facebook publication?
              </strong>

              <p>
                Confirm that the event details, caption,
                and selected poster are accurate.
              </p>
            </div>

            <button
              type="button"
              className="ais-secondary-action"
              disabled={loading}
              onClick={() => setReviewing(false)}
            >
              Cancel
            </button>

            <button
              type="button"
              className="ais-publish"
              disabled={loading}
              onClick={handlePublish}
            >
              {loading ? (
                <>
                  <LoaderCircle
                    size={15}
                    className="ais-spinner"
                  />

                  Publishing...
                </>
              ) : (
                "Confirm & publish"
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ====================================================
          04. STATUS AND VALIDATION FEEDBACK
      ==================================================== */}

      <AnimatePresence initial={false}>
        {message && (
          <motion.div
            className="ais-message"
            role="status"
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    y: 4,
                  }
            }
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
            }}
          >
            <CircleAlert size={15} />

            <span>
              {message}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

/* ==========================================================
   FLOATING AI ASSISTANT

   Global organizer shortcut.

   Uses:
   - Original neural orb
   - Existing event collection
   - Existing promotional state
   - Existing navigation callback

   Does not create another AI generation workflow.
========================================================== */

export function FloatingAIAssistant({
  events = EMPTY_EVENTS,

  promotion = EMPTY_PROMOTION,

  setPromotion,

  onOpenPromotion,

  promotionBusy = false,

  promotionRequestRef,
}) {
  const reduceMotion =
    useReducedMotion();

  const panelId =
    useId();

  const titleId =
    useId();

  const rootRef =
    useRef(null);

  const triggerRef =
    useRef(null);

  const selectRef =
    useRef(null);

  /* ========================================================
     FLOATING PANEL STATE
  ======================================================== */

  const [open, setOpen] =
    useState(false);

  const [eventId, setEventId] =
    useState("");

  const [taskId, setTaskId] =
    useState("");

  /* ========================================================
     SHARED EVENT DATA
  ======================================================== */

  const availableEvents = useMemo(
    () => getPromotionEvents(events),
    [events]
  );

  const selectedEvent =
    availableEvents.find(
      (event) =>
        String(event.id) === eventId
    );

  const tasks =
    getSuggestions(selectedEvent);

  const selectedTask =
    tasks.find(
      (task) =>
        task.id === taskId
    );

  const hasDraft = Boolean(
    promotion.caption?.trim() ||
    promotion.prompt?.trim() ||
    promotion.poster
  );

  const canPrepare =
    Boolean(selectedEvent) &&
    Boolean(selectedTask) &&
    Boolean(setPromotion) &&
    Boolean(onOpenPromotion) &&
    !promotionBusy;

  /* ========================================================
     CLOSE FLOATING PANEL
  ======================================================== */

  function closePanel(
    restoreFocus = true
  ) {
    setOpen(false);

    if (restoreFocus) {
      triggerRef.current?.focus({
        preventScroll: true,
      });
    }
  }

  /* ========================================================
     OPEN OR CLOSE ASSISTANT
  ======================================================== */

  function togglePanel() {
    if (open) {
      closePanel();

      return;
    }

    setEventId(
      String(promotion.eventId ?? "")
    );

    setTaskId("");

    setOpen(true);
  }

  /* ========================================================
     KEYBOARD & OUTSIDE CLICK SUPPORT
  ======================================================== */

  useEffect(() => {
    if (!open) return;

    selectRef.current?.focus({
      preventScroll: true,
    });

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") {
        return;
      }

      setOpen(false);

      triggerRef.current?.focus({
        preventScroll: true,
      });
    };

    const handleOutside = (event) => {
      if (
        !rootRef.current?.contains(
          event.target
        )
      ) {
        setOpen(false);
      }
    };

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    document.addEventListener(
      "pointerdown",
      handleOutside
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleKeyDown
      );

      document.removeEventListener(
        "pointerdown",
        handleOutside
      );
    };
  }, [open]);

  /* ========================================================
     OPEN FULL EVENT PROMOTION WORKSPACE

     Navigation is handled by OrganizerLayout.
     No anchor-tag navigation.
  ======================================================== */

  function openWorkspace() {
    if (
      typeof onOpenPromotion !== "function"
    ) {
      return;
    }

    closePanel(false);

    onOpenPromotion();
  }

  /* ========================================================
     PREPARE PROMOTIONAL TASK

     Transfers the selected event and instructions
     into the existing Event Promotion workspace.
  ======================================================== */

  function prepareTask() {
    if (
      !canPrepare ||
      promotionRequestRef?.current
    ) {
      return;
    }

    if (
      hasDraft &&
      !window.confirm(
        "Start a new caption? Your current promotional draft will be replaced."
      )
    ) {
      return;
    }

    const sameEvent =
      String(promotion.eventId) ===
      eventId;

    const poster = sameEvent
      ? (
          promotion.poster ||
          selectedEvent.posterUrl ||
          ""
        )
      : (
          selectedEvent.posterUrl ||
          ""
        );

    setPromotion({
      ...EMPTY_PROMOTION,

      eventId,

      purpose: selectedTask.id,

      prompt: selectedTask.prompt,

      poster,
    });

    openWorkspace();
  }

  /* ========================================================
     FLOATING ASSISTANT RENDER
  ======================================================== */

  return (
    <div
      ref={rootRef}
      className="ais-floating"
    >
      {/* ====================================================
          01. EXPANDABLE ASSISTANT PANEL
      ==================================================== */}

      <AnimatePresence initial={false}>
        {open && (
          <motion.section
            id={panelId}
            className="ais-floating-panel"
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    y: 12,
                    scale: 0.97,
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
                    y: 8,
                    scale: 0.98,
                  }
            }
            transition={{
              duration:
                reduceMotion ? 0 : 0.28,

              ease: EASE,
            }}
          >
            {/* =================================================
                ASSISTANT HEADER
            ================================================= */}

            <header className="ais-floating-header">
              <NeuralOrb />

              <div className="ais-floating-title">
                <h2 id={titleId}>
                  KITAKIT AI Assistant
                </h2>

                <p>
                  Event promotion copilot
                </p>
              </div>

              <button
                type="button"
                className="ais-floating-close"
                aria-label="Close assistant"
                title="Close assistant"
                onClick={() => closePanel()}
              >
                <X size={18} />
              </button>
            </header>

            {/* =================================================
                SCROLLABLE ASSISTANT CONTENT
            ================================================= */}

            <div className="ais-floating-body">
              {/* INTRODUCTION */}

              <div className="ais-floating-intro">
                <h3>
                  Bring your events to life.
                </h3>

                <p>
                  Choose an event and a promotional
                  task to get started.
                </p>
              </div>

              {/* EVENT SELECTOR */}

              <label
                className="ais-floating-label"
                htmlFor={`${panelId}-event`}
              >
                Event
              </label>

              <div className="ais-floating-select">
                <CalendarDays
                  size={17}
                  aria-hidden="true"
                />

                <select
                  ref={selectRef}
                  id={`${panelId}-event`}
                  value={
                    selectedEvent
                      ? eventId
                      : ""
                  }
                  onChange={(event) => {
                    setEventId(
                      event.target.value
                    );

                    setTaskId("");
                  }}
                >
                  <option value="">
                    Select an event
                  </option>

                  {availableEvents.map((event) => (
                    <option
                      key={event.id}
                      value={String(event.id)}
                    >
                      {event.name ||
                        "Untitled event"}
                    </option>
                  ))}
                </select>

                <ChevronDown
                  size={14}
                  aria-hidden="true"
                />
              </div>

              {/* EMPTY EVENT COLLECTION */}

              {!availableEvents.length && (
                <p className="ais-floating-note">
                  Create an event before preparing
                  promotional content.
                </p>
              )}

              {/* =============================================
                  PROMOTIONAL TASK CARDS
              ============================================= */}

              <div
                className="ais-floating-tasks"
                role="group"
                aria-label="Promotional tasks"
              >
                {tasks.map((task) => {
                  const Icon =
                    task.icon;

                  const active =
                    selectedTask?.id ===
                    task.id;

                  return (
                    <button
                      key={task.id}
                      type="button"
                      className={
                        `ais-floating-task ${
                          active
                            ? "is-selected"
                            : ""
                        }`
                      }
                      aria-pressed={active}
                      disabled={
                        !selectedEvent ||
                        promotionBusy
                      }
                      onClick={() =>
                        setTaskId(task.id)
                      }
                    >
                      <span className="ais-floating-task-icon">
                        <Icon
                          size={17}
                          aria-hidden="true"
                        />
                      </span>

                      <span>
                        {task.label}
                      </span>

                      <ChevronRight
                        size={15}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              {/* SHARED REQUEST STATUS */}

              {promotionBusy && (
                <p
                  className="ais-floating-note"
                  role="status"
                >
                  <LoaderCircle
                    size={14}
                    className="ais-spinner"
                  />

                  A promotional request
                  is in progress.
                </p>
              )}

              {/* =============================================
                  PREPARE PROMOTIONAL CAPTION
              ============================================= */}

              <button
                type="button"
                className="ais-floating-primary"
                disabled={!canPrepare}
                onClick={prepareTask}
              >
                Prepare caption

                <ArrowUpRight
                  size={17}
                  aria-hidden="true"
                />
              </button>

              {/* CONTINUE EXISTING DRAFT */}

              <button
                type="button"
                className="ais-floating-secondary"
                disabled={
                  typeof onOpenPromotion !==
                  "function"
                }
                onClick={openWorkspace}
              >
                {hasDraft
                  ? "Continue current draft"
                  : "Open full workspace"}

                <ArrowUpRight
                  size={15}
                  aria-hidden="true"
                />
              </button>

              {/* RESPONSIBLE PUBLISHING */}

              <p className="ais-floating-note">
                <ShieldCheck
                  size={14}
                  aria-hidden="true"
                />

                Organizer approval required
                for publishing.
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ====================================================
          02. ORIGINAL FLOATING NEURAL ORB
      ==================================================== */}

      <motion.button
        ref={triggerRef}
        type="button"
        className={
          `ais-floating-trigger ${
            open ? "is-open" : ""
          }`
        }
        aria-label={
          open
            ? "Close KitaKit AI Assistant"
            : "Open KitaKit AI Assistant"
        }
        aria-expanded={open}
        aria-controls={
          open ? panelId : undefined
        }
        onClick={togglePanel}
        whileHover={
          reduceMotion
            ? undefined
            : {
                y: -3,
              }
        }
        whileTap={
          reduceMotion
            ? undefined
            : {
                scale: 0.95,
              }
        }
        transition={{
          type: "spring",
          stiffness: 420,
          damping: 28,
        }}
      >
        {/* FLOATING TOOLTIP */}

        <span
          className="ais-floating-tooltip"
          aria-hidden="true"
        >
          {open
            ? "Close assistant"
            : "AI Assistant"}
        </span>

        {/* PRESERVED NEURAL ORB */}

        <NeuralOrb />
      </motion.button>
    </div>
  );
}