import { useEffect, useRef, useState } from "react";

import EvaluationOverview from "./EvaluationOverview";
import {
  Link,
  useNavigate,
  useOutletContext,
  useParams,
  useSearchParams,
} from "react-router-dom";

import {
  Award,
  ClipboardCheck,
  Mail,
  Plus,
  Trash2,
  Download,
  ArrowUpRight,
  RefreshCw,
} from "lucide-react";

import { apiRequest } from "../../lib/api";

import CertificateNameEditor from "../post-event/CertificateNameEditor";
import "./PostEvent.css";

const endpoint = (id, tail) =>
  `/organizer/events/${encodeURIComponent(id)}/${tail}`;

const request = (path, method = "GET", body) =>
  apiRequest(path, {
    auth: true,
    method,
    body,
  });

const question = (text = "", type = "rating") => ({
  question_text: text,
  type,
  rating_scale: 5,
  is_required: 1,
});

function dateText(value) {
  if (!value) return "—";

  const normalized = value.replace(" ", "T");
  const hasZone = /Z$|[+-]\d{2}:\d{2}$/.test(normalized);

  return new Date(
    normalized + (hasZone ? "" : "+08:00")
  ).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
  });
}

// ============================================================
// SHARED DATA / UI HELPERS
// ============================================================

function useResource(path, version = 0, auth = true) {
  const [state, setState] = useState({
    data: null,
    loading: true,
    error: "",
  });

  useEffect(() => {
    const controller = new AbortController();

    setState({
      data: null,
      loading: Boolean(path),
      error: "",
    });

    if (path) {
      apiRequest(path, {
        auth,
        signal: controller.signal,
      })
        .then((data) => {
          if (!controller.signal.aborted) {
            setState({
              data,
              loading: false,
              error: "",
            });
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            setState({
              data: null,
              loading: false,
              error: error.message,
            });
          }
        });
    }

    return () => controller.abort();
  }, [path, version, auth]);

  return state;
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const lock = useRef(false);

  async function run(fn) {
    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await fn(setNotice);
    } catch (caught) {
      setError(caught.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return {
    busy,
    notice,
    error,
    run,
  };
}

function Notice({ children, error = false }) {
  if (!children) return null;

  return (
    <div
      className={`pe-notice ${error ? "pe-error" : ""}`}
      role={error ? "alert" : "status"}
    >
      {children}
    </div>
  );
}

function Button({ children, primary, ...props }) {
  return (
    <button
      type="button"
      className={`pe-button ${primary ? "pe-primary" : ""}`}
      {...props}
    >
      {children}
    </button>
  );
}

function Stats({ items }) {
  return (
    <div className="pe-stats">
      {items.map(([label, value]) => (
        <article key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </article>
      ))}
    </div>
  );
}

// ============================================================
// ORGANIZER GMAIL CONNECTION
// ============================================================

function GmailConnection() {
  const [version, reload] = useState(0);

  const account = useResource(
    "/organizer/gmail",
    version
  );

  const action = useAction();

  return (
    <section className="pe-card pe-mail">
      <Mail size={24} />

      <div>
        <h2>Your Gmail connection</h2>

        <p>
          {account.loading
            ? "Checking connection…"
            : account.data?.connected
              ? `Send as ${account.data.email}`
              : "Connect the Google account you want to send from."}
        </p>

        <small>
          Emails go to the address participants entered
          when registering.
        </small>

        <Notice error>
          {account.error || action.error}
        </Notice>
      </div>

      <div className="pe-actions">
        <Button
          disabled={action.busy || account.loading}
          onClick={() =>
            action.run(async () => {
              const result = await request(
                "/organizer/gmail/connect",
                "POST"
              );

              window.location.assign(result.url);
            })
          }
        >
          {account.data?.connected
            ? "Change account"
            : "Connect Gmail"}

          <ArrowUpRight size={16} />
        </Button>

        {account.data?.connected && (
          <Button
            disabled={action.busy}
            onClick={() =>
              action.run(async () => {
                await request(
                  "/organizer/gmail",
                  "DELETE"
                );

                reload((value) => value + 1);
              })
            }
          >
            Disconnect
          </Button>
        )}
      </div>
    </section>
  );
}

export function GmailCallback() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const started = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const code = params.get("code");
    const state = params.get("state");

    if (!code || !state || params.get("error")) {
      setError(
        "Gmail connection was not completed. You can try again."
      );
      return;
    }

    // Remove the authorization code from browser history.
    window.history.replaceState(
      {},
      "",
      window.location.pathname
    );

    request(
      "/organizer/gmail/exchange",
      "POST",
      { code, state }
    )
      .then(() =>
        navigate("/organizer/evaluations", {
          replace: true,
        })
      )
      .catch((caught) => setError(caught.message));
  }, [navigate, params]);

  return (
    <main className="pe pe-public">
      <section className="pe-card">
        <h1>Connect Gmail</h1>

        <Notice error>{error}</Notice>

        {!error && (
          <p role="status">
            Finishing your Gmail connection…
          </p>
        )}

        <Link to="/organizer/evaluations">
          Back to evaluations
        </Link>
      </section>
    </main>
  );
}

// ============================================================
// SHARED ORGANIZER PAGE
// ============================================================

function Workspace({ kind }) {
  const { events = [] } = useOutletContext();

  const [params, setParams] = useSearchParams();

  const available = events.filter(
    (event) =>
      !["draft", "cancelled"].includes(
        String(event.status).toLowerCase()
      )
  );

  const requestedId = params.get("event");

  const id = available.some(
    (event) => String(event.id) === requestedId
  )
    ? requestedId
    : String(available[0]?.id || "");

  const isEvaluation = kind === "evaluations";
  const Icon = isEvaluation ? ClipboardCheck : Award;
  const heroArtwork = isEvaluation
  ? "/evaluation-artwork.png"
  : "/certificate-artwork.png";

  return (
    <div className="pe">
      <header className="pe-hero">

  {/* BANNER CONTENT */}

  <div className="pe-hero-content">

    <span className="pe-eyebrow">
      <Icon size={17} />
      POST-EVENT WORKSPACE
    </span>

    <h1>
      {isEvaluation
        ? "Every response"
        : "Every achievement"}

      <em>
        {isEvaluation
          ? "makes a difference."
          : "deserves recognition."}
      </em>
    </h1>

    <p>
      {isEvaluation
        ? "Collect feedback, understand your participants, and improve your next event."
        : "Create personalized certificates and send them from your own Gmail."}
    </p>

  </div>

  {/* DYNAMIC BANNER ARTWORK */}

  <div
    className="pe-hero-visual"
    aria-hidden="true"
  >
    <img
      className="pe-hero-artwork"
      src={heroArtwork}
      alt=""
      draggable={false}
    />
  </div>

</header>

      <GmailConnection />

      <div className="pe-toolbar">
        <div>
          <h2>
            {isEvaluation
              ? "Event evaluations"
              : "Event certificates"}
          </h2>

          <p>Choose an event to get started.</p>
        </div>

        <label className="pe-field">
          Event

          <select
            value={id}
            onChange={(event) =>
              setParams({
                event: event.target.value,
              })
            }
          >
            {!id && (
              <option value="">
                No published events
              </option>
            )}

            {available.map((event) => (
              <option
                key={event.id}
                value={event.id}
              >
                {event.title || event.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!id ? (
        <section className="pe-card pe-empty">
          Publish an event to manage its evaluations
          and certificates.
        </section>
      ) : isEvaluation ? (
        <EvaluationEditor key={id} id={id} />
      ) : (
        <CertificateEditor key={id} id={id} />
      )}
    </div>
  );
}

export function EvaluationsPage() {
  return <Workspace kind="evaluations" />;
}

export function CertificatesPage() {
  return <Workspace kind="certificates" />;
}

// ============================================================
// EVALUATION BUILDER / RESULTS
// ============================================================
function EvaluationEditor({ id }) {
  const [version, reload] = useState(0);

  const [activeTab, setActiveTab] =
    useState("overview");

  const evaluationTabs = [
    { id: "overview", label: "Overview" },
    { id: "responses", label: "Responses" },
    { id: "builder", label: "Form builder" },
  ];

  const saved = useResource(
    endpoint(id, "evaluation"),
    version
  );

  const summary = useResource(
    saved.data
      ? endpoint(id, "evaluation/summary")
      : null,
    version
  );

  const [form, setForm] = useState(null);
  const [dirty, setDirty] = useState(false);

  const [onlyAttended, setOnlyAttended] =
    useState(true);

  const [responsePage, setResponsePage] =
    useState(1);

  const [selectedResponse, setSelectedResponse] =
    useState(null);

  const action = useAction();

  const PAGE_SIZE = 10;

  const responses = useResource(
    saved.data && activeTab === "responses"
      ? endpoint(
          id,
          `evaluation/responses?page=${responsePage}&per_page=${PAGE_SIZE}`
        )
      : null,
    version
  );

  const totalResponses = Number(
    summary.data?.responses ?? 0
  );

  const confirmedParticipants = Number(
    summary.data?.confirmed ?? 0
  );

  const totalPages = Math.max(
    1,
    Math.ceil(totalResponses / PAGE_SIZE)
  );

  const questions =
    summary.data?.questions || [];

  const ratingQuestions = questions.filter(
    (item) => item.type === "rating"
  );


  const ratedQuestions = ratingQuestions.filter(
    (item) =>
      item.average != null &&
      Number(item.responses) > 0
  );

  const overallRating = ratedQuestions.length
    ? (
        ratedQuestions.reduce(
          (sum, item) =>
            sum + Number(item.average),
          0
        ) / ratedQuestions.length
      ).toFixed(1)
    : "—";

  // ==========================================================
  // LOAD EVALUATION
  // ==========================================================

  useEffect(() => {
    if (saved.loading || saved.error) return;

    setForm(
      saved.data || {
        title: "How was your experience?",

        instructions:
          "Your feedback helps us improve future events.",

        is_active: false,

        questions: [
          question(
            "How would you rate the event overall?"
          ),

          question(
            "How well was the event organized?"
          ),

          question(
            "What could we improve?",
            "text"
          ),
        ],
      }
    );

    setDirty(false);
  }, [saved.data, saved.loading, saved.error]);

  useEffect(() => {
    setSelectedResponse(null);
  }, [responsePage, id, activeTab]);

  // ==========================================================
  // FORM ACTIONS
  // ==========================================================

  function update(patch) {
    setForm((current) => ({
      ...current,
      ...patch,
    }));

    setDirty(true);
  }

  function changeQuestion(index, patch) {
    update({
      questions: form.questions.map((item, i) =>
        i === index
          ? { ...item, ...patch }
          : item
      ),
    });
  }

  const locked =
    Number(saved.data?.responses || 0) > 0 ||
    totalResponses > 0;

  async function saveEvaluation(event) {
    event.preventDefault();

    await action.run(async (notify) => {
      if (!form.questions.length) {
        throw new Error(
          "Add at least one question."
        );
      }

      const body = {
        title: form.title.trim(),
        instructions: form.instructions,
        is_active: form.is_active ? 1 : 0,
      };

      if (!locked) {
        body.questions = form.questions.map(
          (item, sort_order) => ({
            ...item,
            sort_order,
            is_required:
              item.is_required ? 1 : 0,
          })
        );
      }

      await request(
        endpoint(id, "evaluation"),
        "PUT",
        body
      );

      reload((value) => value + 1);

      notify("Evaluation saved.");
    });
  }

  async function sendInvitations() {
    await action.run(async (notify) => {
      const result = await request(
        endpoint(id, "evaluation/invite"),
        "POST",
        {
          only_attended: onlyAttended,
        }
      );

      notify(
        `${result.sent} sent · ` +
        `${result.failed} failed · ` +
        `${result.queued} queued ` +
        `(${result.recipients} recipients). ` +
        "Check the email history below."
      );

      reload((value) => value + 1);
    });
  }

  function refreshResults() {
    if (dirty) {
      return;
    }

    reload((value) => value + 1);
  }

  if (saved.loading || !form) {
    return (
      <Notice error={Boolean(saved.error)}>
        {saved.error || "Loading evaluation…"}
      </Notice>
    );
  }

  // ==========================================================
  // EVALUATION WORKSPACE
  // ==========================================================

  return (
    <>
      {/* SUMMARY METRICS */}

      <Stats
        items={[
          [
            "Total responses",
            totalResponses,
          ],

          [
            "Response rate",
            `${summary.data?.response_rate ?? 0}%`,
          ],

          [
            "Average rating",
            overallRating === "—"
              ? "—"
              : `${overallRating} / 5`,
          ],

          [
            "Pending responses",
            Math.max(
              0,
              confirmedParticipants - totalResponses
            ),
          ],
        ]}
      />

      {/* EVALUATION NAVIGATION */}

      <div className="pe-evaluation-navigation">

        <div className="pe-evaluation-tabs">
          {evaluationTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={
                activeTab === tab.id
              }
              className={
                activeTab === tab.id
                  ? "is-active"
                  : ""
              }
              onClick={() =>
                setActiveTab(tab.id)
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Button
          disabled={
            action.busy ||
            summary.loading ||
            dirty
          }
          onClick={refreshResults}
        >
          <RefreshCw size={16} />
          Refresh
        </Button>

      </div>

      {/* NOTIFICATIONS */}

      <Notice error>
        {action.error ||
          saved.error ||
          summary.error}
      </Notice>

      <Notice>{action.notice}</Notice>

      {dirty && activeTab !== "builder" && (
        <Notice>
          You have unsaved evaluation changes.
          Return to Form builder to save them.
        </Notice>
      )}

      {/* ======================================================
          OVERVIEW TAB
      ====================================================== */}
{/* ======================================================
    OVERVIEW TAB
====================================================== */}

{activeTab === "overview" && (
  !saved.data ? (
    <section className="pe-card pe-empty">

      <ClipboardCheck
        size={32}
        className="pe-accent"
      />

      <h2>Create your evaluation</h2>

      <p>
        Set up your evaluation form to start
        collecting participant feedback.
      </p>

      <Button
        primary
        onClick={() => setActiveTab("builder")}
      >
        <Plus size={16} />
        Create evaluation
      </Button>

    </section>
  ) : (
    <EvaluationOverview
      summary={summary.data}
      loading={summary.loading}
      error={summary.error}
      onViewResponses={() =>
        setActiveTab("responses")
      }
      onManageEvaluation={() =>
        setActiveTab("builder")
      }
    />
  )
)}
     
      {/* ======================================================
          INDIVIDUAL RESPONSES TAB
      ====================================================== */}

      {activeTab === "responses" && (
        <section className="pe-card">

          <div className="pe-toolbar">

            <div>

              <h2>Individual responses</h2>

              <p>
                Review participant evaluation
                submissions.
              </p>

            </div>

            <span className="pe-badge">
              {totalResponses} responses
            </span>

          </div>

          <Notice error>
            {responses.error}
          </Notice>

          {!saved.data ? (
            <div className="pe-empty">
              <p>
                Create and save an evaluation first.
              </p>
            </div>
          ) : responses.loading ? (
            <p role="status">
              Loading responses…
            </p>
          ) : !responses.error ? (
            <>

              <div className="pe-table-scroll">

                <table>

                  <thead>
                    <tr>
                      <th>Participant</th>
                      <th>Submitted at</th>
                      <th>Answers</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>

                    {(responses.data || []).map(
                      (row) => (
                        <tr key={row.id}>

                          <td>
                            <strong>
                              {row.full_name}
                            </strong>

                            <small>
                              {row.email}
                            </small>
                          </td>

                          <td>
                            {dateText(
                              row.submitted_at
                            )}
                          </td>

                          <td>
                            {row.answers?.length || 0}
                          </td>

                          <td>
                            <Button
                              onClick={() =>
                                setSelectedResponse(row)
                              }
                            >
                              View response
                            </Button>
                          </td>

                        </tr>
                      )
                    )}

                    {!responses.data?.length && (
                      <tr>
                        <td colSpan={4}>
                          No responses on this page.
                        </td>
                      </tr>
                    )}

                  </tbody>

                </table>

              </div>

              {/* PAGINATION */}

              <div className="pe-response-pagination">

                <small>
                  {totalResponses} total responses
                </small>

                <div className="pe-actions">

                  <Button
                    disabled={
                      responsePage <= 1
                    }
                    onClick={() =>
                      setResponsePage(
                        (value) => value - 1
                      )
                    }
                  >
                    Previous
                  </Button>

                  <span>
                    Page {responsePage} of {totalPages}
                  </span>

                  <Button
                    disabled={
                      responsePage >= totalPages
                    }
                    onClick={() =>
                      setResponsePage(
                        (value) => value + 1
                      )
                    }
                  >
                    Next
                  </Button>

                </div>

              </div>

            </>
          ) : null}

          {/* SELECTED RESPONSE */}

          {selectedResponse && (
            <section className="pe-selected-response">

              <div className="pe-toolbar">

                <div>

                  <h2>
                    {selectedResponse.full_name}
                  </h2>

                  <p>
                    {selectedResponse.email}
                  </p>

                  <small>
                    Submitted{" "}
                    {dateText(
                      selectedResponse.submitted_at
                    )}
                  </small>

                </div>

                <Button
                  onClick={() =>
                    setSelectedResponse(null)
                  }
                >
                  Close
                </Button>

              </div>

              {(selectedResponse.answers || []).map(
                (answer, index) => {
                  const matchedQuestion =
                    form.questions.find(
                      (item) =>
                        Number(item.id) ===
                        Number(
                          answer.evaluation_question_id
                        )
                    );

                  return (
                    <article
                      className="pe-feedback-item"
                      key={answer.id || index}
                    >

                      <h3>
                        {matchedQuestion
                          ?.question_text ||
                          `Question ${index + 1}`}
                      </h3>

                      {answer.rating_value != null ? (
                        <strong className="pe-accent">
                          {answer.rating_value}
                          {" / "}
                          {matchedQuestion
                            ?.rating_scale || 5}
                        </strong>
                      ) : (
                        <p>
                          {answer.text_value ||
                            "No answer provided."}
                        </p>
                      )}

                    </article>
                  );
                }
              )}

            </section>
          )}

        </section>
      )}

      {/* ======================================================
          FORM BUILDER TAB
      ====================================================== */}

      {activeTab === "builder" && (
        <>

          <div className="pe-columns">

            {/* EVALUATION FORM */}

            <section className="pe-card">

              <h2>Evaluation builder</h2>

              <p>
                Rating questions use a 1–5 scale.
                Written answers support up to
                5,000 characters.
              </p>

              <form onSubmit={saveEvaluation}>

                <fieldset disabled={action.busy}>

                  <label className="pe-field">

                    Form title

                    <input
                      required
                      maxLength={200}
                      value={form.title}
                      onChange={(event) =>
                        update({
                          title:
                            event.target.value,
                        })
                      }
                    />

                  </label>

                  <label className="pe-field">

                    Instructions

                    <textarea
                      maxLength={5000}
                      value={
                        form.instructions || ""
                      }
                      onChange={(event) =>
                        update({
                          instructions:
                            event.target.value,
                        })
                      }
                    />

                  </label>

                  {locked && (
                    <Notice>
                      Questions are locked because
                      participants have already
                      submitted responses.
                    </Notice>
                  )}

                  {form.questions.map(
                    (item, index) => (
                      <div
                        className="pe-question"
                        key={item.id || index}
                      >

                        <label className="pe-field">

                          Question {index + 1}

                          <input
                            required
                            maxLength={500}
                            disabled={locked}
                            value={
                              item.question_text
                            }
                            onChange={(event) =>
                              changeQuestion(
                                index,
                                {
                                  question_text:
                                    event.target.value,
                                }
                              )
                            }
                          />

                        </label>

                        <div className="pe-actions">

                          <label className="pe-field">

                            Answer type

                            <select
                              disabled={locked}
                              value={item.type}
                              onChange={(event) =>
                                changeQuestion(
                                  index,
                                  {
                                    type:
                                      event.target.value,
                                  }
                                )
                              }
                            >
                              <option value="rating">
                                Rating · 1–5
                              </option>

                              <option value="text">
                                Written answer
                              </option>
                            </select>

                          </label>

                          <label className="pe-check">

                            <input
                              type="checkbox"
                              disabled={locked}
                              checked={Boolean(
                                item.is_required
                              )}
                              onChange={(event) =>
                                changeQuestion(
                                  index,
                                  {
                                    is_required:
                                      event.target.checked,
                                  }
                                )
                              }
                            />

                            Required

                          </label>

                          <Button
                            disabled={locked}
                            aria-label={
                              `Remove question ${index + 1}`
                            }
                            onClick={() =>
                              update({
                                questions:
                                  form.questions.filter(
                                    (_, i) =>
                                      i !== index
                                  ),
                              })
                            }
                          >
                            <Trash2 size={16} />
                          </Button>

                        </div>

                      </div>
                    )
                  )}

                  <div className="pe-actions">

                    <Button
                      disabled={
                        locked ||
                        form.questions.length >= 20
                      }
                      onClick={() =>
                        update({
                          questions: [
                            ...form.questions,
                            question(),
                          ],
                        })
                      }
                    >
                      <Plus size={16} />
                      Add question
                    </Button>

                    <label className="pe-check">

                      <input
                        type="checkbox"
                        checked={Boolean(
                          form.is_active
                        )}
                        onChange={(event) =>
                          update({
                            is_active:
                              event.target.checked,
                          })
                        }
                      />

                      Accept responses

                    </label>

                    <button
                      className="pe-button pe-primary"
                      type="submit"
                    >
                      {action.busy
                        ? "Saving…"
                        : "Save evaluation"}
                    </button>

                  </div>

                </fieldset>

              </form>

            </section>

            {/* PARTICIPANT INVITATIONS */}

            <aside className="pe-stack">

              <section className="pe-card">

                <Mail className="pe-accent" />

                <h2>Invite your participants</h2>

                <p>
                  Each email contains a personal
                  evaluation link. Participants
                  do not need an account.
                </p>

                <label className="pe-check">

                  <input
                    type="checkbox"
                    checked={onlyAttended}
                    onChange={(event) =>
                      setOnlyAttended(
                        event.target.checked
                      )
                    }
                  />

                  Only participants with attendance

                </label>

                <p>
                  <small>
                    Send up to 25 invitations per
                    batch. Sent or queued
                    invitations and completed
                    evaluations are skipped.
                  </small>
                </p>

                <Button
                  primary
                  disabled={
                    action.busy ||
                    dirty ||
                    !saved.data?.open
                  }
                  onClick={sendInvitations}
                >
                  <Mail size={16} />
                  Send next batch
                </Button>

                {dirty && (
                  <p>
                    Save your changes before
                    sending invitations.
                  </p>
                )}

                {saved.data?.closed_reason && (
                  <Notice>
                    {saved.data.closed_reason}
                  </Notice>
                )}

              </section>

              {/* EVALUATION STATUS */}

              <section className="pe-card">

                <h2>Evaluation status</h2>

                <div className="pe-participation-row">

                  <span>Availability</span>

                  <span
                    className={
                      `pe-badge ${
                        saved.data?.open
                          ? "pe-good"
                          : ""
                      }`
                    }
                  >
                    {saved.data?.open
                      ? "Accepting responses"
                      : "Closed"}
                  </span>

                </div>

                <div className="pe-participation-row">

                  <span>Total questions</span>

                  <strong>
                    {form.questions.length}
                  </strong>

                </div>

                <div className="pe-participation-row">

                  <span>Submitted responses</span>

                  <strong>
                    {totalResponses}
                  </strong>

                </div>

                <div className="pe-participation-row">

                  <span>Unsaved changes</span>

                  <strong>
                    {dirty ? "Yes" : "None"}
                  </strong>

                </div>

              </section>

            </aside>

          </div>

          {/* EMAIL HISTORY */}

          <EmailHistory
            key={`logs-${version}`}
            id={id}
            type="evaluation_invite"
          />

        </>
      )}

    </>
  );
}

// ============================================================
// CERTIFICATE TEMPLATE / ISSUANCE
// ============================================================

function CertificateEditor({ id }) {
  const [version, reload] = useState(0);

  const template = useResource(
    endpoint(id, "certificate-template"),
    version
  );

  const eligibility = useResource(
    endpoint(id, "certificates/eligibility"),
    version
  );

  const [settings, setSettings] = useState(null);
  const [file, setFile] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");

  const action = useAction();

  useEffect(() => {
    if (!template.data) return;

    const initial = {
      name_x: 0,
      name_y: 0,
      name_font_size: 64,
      name_font_color: "#201d1a",
      name_align: "center",
      ...template.data.template,
      ...template.data.rules,
    };
    const needsPosition = !template.data.uses_default_design &&
      Number(initial.image_width) > 0 && Number(initial.image_height) > 0 &&
      Number(initial.name_x) === 0 && Number(initial.name_y) === 0;
    if (needsPosition) {
      initial.name_x = Math.round(Number(initial.image_width) / 2);
      initial.name_y = Math.round(Number(initial.image_height) / 2);
    }
    setSettings(initial);

    setFile(null);
    setDirty(needsPosition);
  }, [template.data]);

  function update(patch) {
    setSettings((current) => ({
      ...current,
      ...patch,
    }));

    setDirty(true);
  }

  async function handleTemplateUpload(event) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    await action.run(async (notify) => {
      if (!['image/png', 'image/jpeg'].includes(selected.type)) {
        throw new Error('Choose a PNG or JPG certificate.');
      }
      const bitmap = await createImageBitmap(selected, { imageOrientation: 'none' });
      const width = bitmap.width;
      const height = bitmap.height;
      bitmap.close();
      setFile(selected);
      update({
        image_width: width,
        image_height: height,
        name_x: Math.round(width / 2),
        name_y: Math.round(height / 2),
        name_font_size: Math.max(1, Math.min(500, Math.round(width * .045))),
        name_align: 'center',
      });
      notify('Template loaded. Drag the name into position, then save.');
    });
  }

  const people =
    eligibility.data?.registrants || [];

  const next = people
    .filter(
      (person) =>
        person.eligible &&
        !person.certificate_id
    )
    .slice(0, 25)
    .map((person) => person.registration_id);

  async function download(person) {
    const blob = await apiRequest(
      endpoint(
        id,
        `certificates/${person.certificate_id}/download`
      ),
      {
        auth: true,
        asBlob: true,
      }
    );

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download =
      `${person.certificate_number}.png`;

    anchor.click();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  }

  async function saveTemplate(event) {
    event.preventDefault();

    await action.run(async (notify) => {
      const body = new FormData();

      if (file) body.append("image", file);

      [
        "name_x",
        "name_y",
        "name_font_size",
        "name_font_color",
        "name_align",
        "min_checkins",
      ].forEach((key) => {
        body.append(
          key,
          String(settings[key] ?? "")
        );
      });

      body.append(
        "requires_evaluation",
        settings.requires_evaluation ? "1" : "0"
      );

      await request(
        endpoint(id, "certificate-template"),
        "POST",
        body
      );

      reload((value) => value + 1);

      notify(
        "Certificate layout and rules saved."
      );
    });
  }

  if (template.loading || !settings) {
    return (
      <Notice error={Boolean(template.error)}>
        {template.error ||
          "Loading certificates…"}
      </Notice>
    );
  }

  const filteredPeople = people.filter(
    (person) =>
      `${person.name} ${person.email}`
        .toLowerCase()
        .includes(query.toLowerCase())
  );

  return (
    <>
      <Stats
        items={[
          [
            "Confirmed participants",
            eligibility.data?.confirmed ?? 0,
          ],
          [
            "Eligible for a certificate",
            eligibility.data?.eligible ?? 0,
          ],
          [
            "Certificates issued",
            eligibility.data?.issued ?? 0,
          ],
        ]}
      />

      <Notice error>
        {action.error ||
          template.error ||
          eligibility.error}
      </Notice>

      <Notice>{action.notice}</Notice>

      <div className="pe-columns">
        <section className="pe-card">
          <h2>Certificate template</h2>

          <p>
            Upload a PNG/JPG certificate and position the participant name in the layout editor.
          </p>

          <form onSubmit={saveTemplate}>
            <fieldset disabled={action.busy}>
              <label className="pe-field">
                Upload template

                <input
                  key={version}
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleTemplateUpload}
                />
              </label>

              <div className="pe-fields">
                <label className="pe-field">
                  Required check-ins

                  <input
                    type="number"
                    min="0"
                    required
                    value={settings.min_checkins}
                    onChange={(event) =>
                      update({
                        min_checkins:
                          event.target.value,
                      })
                    }
                  />
                </label>
              </div>

              <label className="pe-check">
                <input
                  type="checkbox"
                  checked={Boolean(
                    settings.requires_evaluation
                  )}
                  onChange={(event) =>
                    update({
                      requires_evaluation:
                        event.target.checked,
                    })
                  }
                />

                Require a completed evaluation
              </label>

              <div className="pe-actions">
                <button
                  type="submit"
                  className="pe-button pe-primary"
                >
                  {action.busy
                    ? "Saving…"
                    : "Save template & rules"}
                </button>

                <Button
                  disabled={
                    !template.data.template
                  }
                  onClick={() =>
                    action.run(async (notify) => {
                      await request(
                        endpoint(
                          id,
                          "certificate-template"
                        ),
                        "DELETE"
                      );

                      reload((value) => value + 1);

                      notify(
                        "Template removed. Eligibility rules reset."
                      );
                    })
                  }
                >
                  Remove template
                </Button>
              </div>
            </fieldset>
          </form>
        </section>

        <CertificateNameEditor
          file={file}
          templateUrl={template.data?.uses_default_design ? null : template.data?.template?.image_url}
          settings={settings}
          onChange={update}
          disabled={action.busy}
        />
      </div>

      <section className="pe-card">
        <div className="pe-toolbar">
          <div>
            <h2>Participant certificates</h2>

            <p>
              Eligibility comes from confirmed
              registrations and recorded attendance.
            </p>
          </div>

          <Button
            primary
            disabled={
              action.busy ||
              dirty ||
              !next.length ||
              template.data?.uses_default_design ||
              eligibility.loading
            }
            onClick={() =>
              action.run(async (notify) => {
                const result = await request(
                  endpoint(
                    id,
                    "certificates/issue"
                  ),
                  "POST",
                  {
                    registration_ids: next,
                    email: true,
                  }
                );

                const reasons = result.skipped
                  .map(
                    (item) =>
                      `Registration ${item.registration_id}: ${item.reason}`
                  )
                  .join(" ");

                notify(
                  `${result.issued} issued · ` +
                  `${result.emailed} accepted by Gmail · ` +
                  `${result.skipped.length} skipped. ` +
                  "Check email history for failed or queued sends. " +
                  reasons
                );

                reload((value) => value + 1);
              })
            }
          >
            <Award size={16} />
            Issue & email next{" "}
            {next.length || "batch"}
          </Button>
        </div>

        {template.data?.uses_default_design && (
          <Notice>Upload and save a custom template before issuing certificates.</Notice>
        )}

        <label className="pe-field pe-search">
          Search participants

          <input
            type="search"
            value={query}
            onChange={(event) =>
              setQuery(event.target.value)
            }
            placeholder="Name or email"
          />
        </label>

        <div className="pe-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Participant</th>
                <th>Eligibility</th>
                <th>Certificate</th>
                <th>Email</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredPeople.map((person) => (
                <tr key={person.registration_id}>
                  <td>
                    <strong>{person.name}</strong>
                    <small>{person.email}</small>
                  </td>

                  <td>
                    <span
                      className={`pe-badge ${
                        person.eligible
                          ? "pe-good"
                          : ""
                      }`}
                    >
                      {person.eligible
                        ? "Eligible"
                        : "Not eligible"}
                    </span>

                    {person.reasons.map(
                      (reason) => (
                        <small key={reason}>
                          {reason}
                        </small>
                      )
                    )}
                  </td>

                  <td>
                    {person.certificate_number ||
                      "Not issued"}
                  </td>

                  <td>
                    {person.last_emailed_at ? (
                      <>
                        Sent
                        <small>
                          {dateText(
                            person.last_emailed_at
                          )}
                        </small>
                      </>
                    ) : (
                      "Not sent"
                    )}
                  </td>

                  <td>
                    {person.certificate_id && (
                      <div className="pe-actions">
                        <Button
                          disabled={action.busy}
                          onClick={() =>
                            action.run(() =>
                              download(person)
                            )
                          }
                        >
                          <Download size={15} />
                          Download
                        </Button>

                        <Button
                          disabled={action.busy || dirty || !person.eligible || template.data?.uses_default_design}
                          onClick={() => action.run(async (notify) => {
                            const result = await request(endpoint(id, "certificates/issue"), "POST", {
                              registration_ids: [person.registration_id], email: false, rerender: true,
                            });
                            if (result.skipped?.length) throw new Error(result.skipped[0].reason);
                            notify("Certificate regenerated successfully.");
                            reload((value) => value + 1);
                          })}
                        >
                          <RefreshCw size={15} /> Regenerate
                        </Button>

                        <Button
                          disabled={action.busy}
                          onClick={() =>
                            action.run(
                              async (notify) => {
                                const log =
                                  await request(
                                    endpoint(
                                      id,
                                      `certificates/${person.certificate_id}/email`
                                    ),
                                    "POST"
                                  );

                                notify(
                                  log.status ===
                                    "sent"
                                    ? "Certificate accepted by Gmail."
                                    : `Email ${log.status}: ${
                                        log.error_message ||
                                        "Check email history."
                                      }`
                                );

                                reload(
                                  (value) =>
                                    value + 1
                                );
                              }
                            )
                          }
                        >
                          {person.last_emailed_at
                            ? "Resend"
                            : "Email"}
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!people.length && (
          <p className="pe-empty">
            No confirmed participants for this
            event yet.
          </p>
        )}
      </section>

      <EmailHistory
        key={`logs-${version}`}
        id={id}
        type="certificate"
      />
    </>
  );
}

// ============================================================
// EMAIL HISTORY
// ============================================================

function EmailHistory({ id, type }) {
  const [page, setPage] = useState(1);
  const [version, reload] = useState(0);

  const logs = useResource(
    endpoint(
      id,
      `email-logs?type=${type}&per_page=25&page=${page}`
    ),
    version
  );

  const action = useAction();

  return (
    <section className="pe-card">
      <div className="pe-toolbar">
        <div>
          <h2>Email history</h2>

          <p>
            “Sent” means Gmail accepted the message,
            not that it reached the inbox.
          </p>
        </div>

        <Button
          disabled={logs.loading}
          onClick={() =>
            reload((value) => value + 1)
          }
        >
          <RefreshCw size={16} />
          Refresh
        </Button>
      </div>

      <Notice error>
        {logs.error || action.error}
      </Notice>

      <Notice>{action.notice}</Notice>

      <div className="pe-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Recipient</th>
              <th>Status</th>
              <th>Sent at · Manila</th>
              <th>Details</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            {logs.data?.map((log) => (
              <tr key={log.id}>
                <td>{log.recipient_email}</td>

                <td>
                  <span
                    className={`pe-badge ${
                      log.status === "sent"
                        ? "pe-good"
                        : ""
                    }`}
                  >
                    {log.status}
                  </span>
                </td>

                <td>{dateText(log.sent_at)}</td>

                <td>
                  {log.error_message || "—"}
                </td>

                <td>
                  {log.status !== "sent" && (
                    <Button
                      disabled={action.busy}
                      onClick={() =>
                        action.run(
                          async (notify) => {
                            const result =
                              await request(
                                endpoint(
                                  id,
                                  `email-logs/${log.id}/retry`
                                ),
                                "POST"
                              );

                            notify(
                              result.status ===
                                "sent"
                                ? "Email accepted by Gmail."
                                : `Email ${result.status}: ${result.error_message}`
                            );

                            reload(
                              (value) => value + 1
                            );
                          }
                        )
                      }
                    >
                      Retry
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {logs.loading ? (
        <p role="status">Loading history…</p>
      ) : (
        !logs.data?.length && (
          <p>No emails on this page.</p>
        )
      )}

      <div className="pe-actions">
        <Button
          disabled={page === 1 || logs.loading}
          onClick={() =>
            setPage((value) => value - 1)
          }
        >
          Previous
        </Button>

        <span>Page {page}</span>

        <Button
          disabled={
            logs.loading ||
            (logs.data?.length || 0) < 25
          }
          onClick={() =>
            setPage((value) => value + 1)
          }
        >
          Next
        </Button>
      </div>
    </section>
  );
}

// ============================================================
// PUBLIC PARTICIPANT EVALUATION FORM
// ============================================================

export function PublicEvaluationPage() {
  const { token } = useParams();

  const valid = /^[a-f0-9]{64}$/i.test(
    token || ""
  );

  const form = useResource(
    valid
      ? `/participant/${token}/evaluation`
      : null,
    0,
    false
  );

  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] =
    useState(false);

  const action = useAction();
  const data = form.data;

  useEffect(() => {
    setAnswers({});
    setSubmitted(false);
  }, [token]);

  async function submitEvaluation(event) {
    event.preventDefault();

    await action.run(async () => {
      await apiRequest(
        `/participant/${token}/evaluation`,
        {
          method: "POST",
          body: {
            answers: Object.entries(answers).map(
              ([questionId, value]) => ({
                question_id: Number(questionId),
                value,
              })
            ),
          },
        }
      );

      setSubmitted(true);
    });
  }

  return (
    <main className="pe pe-public">
      <Link className="pe-brand" to="/">
        KITAKIT
        <span> / EVENT EVALUATION</span>
      </Link>

      <section className="pe-card">
        <ClipboardCheck
          className="pe-accent"
          size={32}
        />

        <p className="pe-eyebrow">
          {data?.event.title ||
            "Participant feedback"}
        </p>

        <h1>
          {data?.form.title ||
            "Event evaluation"}
        </h1>

        <Notice error>
          {!valid
            ? "This evaluation link is invalid."
            : form.error || action.error}
        </Notice>

        {form.loading && (
          <p role="status">
            Loading evaluation…
          </p>
        )}

        {submitted || data?.submitted ? (
          <Notice>
            Thank you! Your feedback has been
            recorded.
          </Notice>
        ) : data && !data.open ? (
          <Notice>{data.closed_reason}</Notice>
        ) : data ? (
          <form onSubmit={submitEvaluation}>
            <p>{data.form.instructions}</p>

            <p>
              <small>
                Your response is linked to your
                event registration.
              </small>
            </p>

            <fieldset disabled={action.busy}>
              {data.questions.map(
                (item, index) => (
                  <fieldset
                    className="pe-question"
                    key={item.id}
                  >
                    <legend>
                      {index + 1}.{" "}
                      {item.question_text}
                      {item.is_required
                        ? " *"
                        : " (optional)"}
                    </legend>

                    {item.type === "rating" ? (
                      <>
                        <div className="pe-ratings">
                          {Array.from(
                            {
                              length:
                                item.rating_scale,
                            },
                            (_, n) => n + 1
                          ).map((value) => (
                            <label
                              key={value}
                              className={
                                Number(
                                  answers[item.id]
                                ) === value
                                  ? "selected"
                                  : ""
                              }
                            >
                              <input
                                type="radio"
                                required={
                                  item.is_required
                                }
                                name={`question-${item.id}`}
                                value={value}
                                checked={
                                  Number(
                                    answers[item.id]
                                  ) === value
                                }
                                onChange={() =>
                                  setAnswers(
                                    (current) => ({
                                      ...current,
                                      [item.id]:
                                        value,
                                    })
                                  )
                                }
                              />

                              {value}
                            </label>
                          ))}
                        </div>

                        <small>
                          1 = lowest ·{" "}
                          {item.rating_scale} =
                          highest
                        </small>
                      </>
                    ) : (
                      <textarea
                        aria-label={
                          item.question_text
                        }
                        required={
                          item.is_required
                        }
                        maxLength={5000}
                        rows={4}
                        value={
                          answers[item.id] || ""
                        }
                        onChange={(event) =>
                          setAnswers((current) => ({
                            ...current,
                            [item.id]:
                              event.target.value,
                          }))
                        }
                      />
                    )}
                  </fieldset>
                )
              )}

              <button
                type="submit"
                className="pe-button pe-primary"
                disabled={
                  !data.questions.length
                }
              >
                {action.busy
                  ? "Submitting…"
                  : "Submit evaluation"}

                <ArrowUpRight size={17} />
              </button>
            </fieldset>
          </form>
        ) : null}
      </section>
    </main>
  );
}