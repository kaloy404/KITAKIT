import {
  ChartNoAxesColumnIncreasing,
  MessageSquareText,
  UsersRound,
  ClipboardCheck,
  ArrowUpRight,
} from "lucide-react";

import "./EvaluationOverview.css";


// ============================================================
// HELPERS
// ============================================================

const clamp = (value) =>
  Math.max(0, Math.min(100, Number(value) || 0));

const answerCount = (value) => {
  const count = Number(value) || 0;

  return `${count} ${count === 1 ? "answer" : "answers"}`;
};


// ============================================================
// EVALUATION OVERVIEW
// ============================================================

export default function EvaluationOverview({
  summary,
  loading,
  error,
  onViewResponses,
  onManageEvaluation,
}) {
  const questions = summary?.questions || [];

  const ratings = questions.filter(
    (item) => item.type === "rating"
  );

  const written = questions.filter(
    (item) => item.type === "text"
  );

  const totalResponses =
    Number(summary?.responses) || 0;

  const confirmedParticipants =
    Number(summary?.confirmed) || 0;

  const pendingResponses = Math.max(
    0,
    confirmedParticipants - totalResponses
  );

  const responseRate = clamp(
    summary?.response_rate
  );


  // ==========================================================
  // LOADING STATE
  // ==========================================================

  if (loading) {
    return (
      <section className="pe-card pe-empty">
        <p role="status">
          Loading evaluation results…
        </p>
      </section>
    );
  }


  // ==========================================================
  // ERROR STATE
  // ==========================================================

  if (error) {
    return (
      <section className="pe-card pe-empty">
        <p role="alert">{error}</p>
      </section>
    );
  }


  // ==========================================================
  // EMPTY STATE
  // ==========================================================

  if (!totalResponses) {
    return (
      <section className="pe-card pe-overview-empty">

        <div className="pe-overview-empty-icon">
          <ClipboardCheck size={28} />
        </div>

        <h2>No responses yet</h2>

        <p>
          Evaluation results will appear here once
          participants submit their feedback.
        </p>

        {onManageEvaluation && (
          <button
            type="button"
            className="pe-button"
            onClick={onManageEvaluation}
          >
            Manage evaluation
            <ArrowUpRight size={16} />
          </button>
        )}

      </section>
    );
  }


  // ==========================================================
  // OVERVIEW
  // ==========================================================

  return (
    <div className="pe-evaluation-overview">

      {/* ====================================================
          QUESTION PERFORMANCE
      ==================================================== */}

      <section className="pe-card pe-performance-card">

        <div className="pe-overview-card-header">

          <div>
            <h2>Question performance</h2>

            <p>
              Average ratings for each evaluation question.
            </p>
          </div>

          <div className="pe-overview-icon">
            <ChartNoAxesColumnIncreasing size={20} />
          </div>

        </div>

        <div className="pe-rating-list">

          {ratings.map((item) => {
            const scale =
              Number(item.rating_scale) || 5;

            const average =
              Number(item.average) || 0;

            const percentage = clamp(
              (average / scale) * 100
            );

            const count =
              Number(item.responses) || 0;

            return (
              <article
                className="pe-rating-item"
                key={item.question_id}
              >

                <div className="pe-rating-heading">

                  <h3>{item.question_text}</h3>

                  <strong className="pe-rating-value">
                    {item.average == null
                      ? "—"
                      : average.toFixed(1)}

                    <small> / {scale}</small>
                  </strong>

                </div>

                <div
                  className="pe-rating-track"
                  role="progressbar"
                  aria-label={item.question_text}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percentage}
                >
                  <span
                    style={{
                      width: `${percentage}%`,
                    }}
                  />
                </div>

                <div className="pe-rating-footer">

                  <small>
                    {answerCount(count)}
                  </small>

                  <small>
                    {percentage.toFixed(0)}% of maximum
                  </small>

                </div>

              </article>
            );
          })}

          {!ratings.length && (
            <p className="pe-overview-muted">
              No rating questions available.
            </p>
          )}

        </div>

      </section>


      {/* ====================================================
          PARTICIPATION SUMMARY
      ==================================================== */}

      <section className="pe-card pe-participation-card">

        <div className="pe-overview-card-header">

          <div>
            <h2>Participation summary</h2>

            <p>
              Track evaluation completion.
            </p>
          </div>

          <div className="pe-overview-icon">
            <UsersRound size={20} />
          </div>

        </div>

        <div className="pe-participation-content">

          <div
            className="pe-participation-ring"
            style={{
              "--response-progress": `${responseRate}%`,
            }}
          >

            <div className="pe-participation-center">

              <strong>
                {Number(responseRate.toFixed(1))}%
              </strong>

              <small>Response rate</small>

            </div>

          </div>

          <div className="pe-participation-list">

            <div className="pe-participation-row">

              <span>Confirmed participants</span>

              <strong>
                {confirmedParticipants.toLocaleString()}
              </strong>

            </div>

            <div className="pe-participation-row">

              <span>Completed evaluations</span>

              <strong className="pe-overview-accent">
                {totalResponses.toLocaleString()}
              </strong>

            </div>

            <div className="pe-participation-row">

              <span>Pending responses</span>

              <strong>
                {pendingResponses.toLocaleString()}
              </strong>

            </div>

          </div>

        </div>

      </section>


      {/* ====================================================
          RATING DISTRIBUTION
      ==================================================== */}

      {ratings.length > 0 && (
        <section className="pe-card pe-distribution-card">

          <div className="pe-overview-card-header">

            <div>
              <h2>Rating distribution</h2>

              <p>
                Understand how participants rated
                each evaluation question.
              </p>
            </div>

          </div>

          <div className="pe-distribution-grid">

            {ratings.map((item) => {
              const scale =
                Number(item.rating_scale) || 5;

              const count =
                Number(item.responses) || 0;

              const distribution =
                item.distribution || {};

              const hasDistribution =
                Object.keys(distribution).length > 0;

              return (
                <article
                  className="pe-distribution-item"
                  key={item.question_id}
                >

                  <h3>{item.question_text}</h3>

                  {!hasDistribution ? (
                    <p>
                      Rating breakdown is unavailable.
                    </p>
                  ) : (
                    Array.from(
                      { length: scale },
                      (_, index) => scale - index
                    ).map((rating) => {
                      const votes =
                        Number(distribution[rating]) || 0;

                      const percentage = count
                        ? clamp((votes / count) * 100)
                        : 0;

                      return (
                        <div
                          className="pe-distribution-row"
                          key={rating}
                        >

                          <span className="pe-star-label">
                            {rating} ★
                          </span>

                          <div
                            className="pe-rating-track"
                            aria-label={`${rating} stars: ${votes} answers`}
                          >
                            <span
                              style={{
                                width: `${percentage}%`,
                              }}
                            />
                          </div>

                          <span className="pe-distribution-count">
                            {votes}
                          </span>

                        </div>
                      );
                    })
                  )}

                </article>
              );
            })}

          </div>

        </section>
      )}


      {/* ====================================================
          WRITTEN FEEDBACK
      ==================================================== */}

      <section className="pe-card pe-feedback-card">

        <div className="pe-overview-card-header pe-feedback-header">

          <div>

            <h2>Written feedback</h2>

            <p>
              Suggestions and comments from your participants.
            </p>

          </div>

          {onViewResponses && (
            <button
              type="button"
              className="pe-button"
              onClick={onViewResponses}
            >
              View all responses
              <ArrowUpRight size={16} />
            </button>
          )}

        </div>

        {written.map((item) => {

          const answers = item.answers || [];

          return (
            <div
              className="pe-feedback-group"
              key={item.question_id}
            >

              <div className="pe-rating-heading">

                <h3>{item.question_text}</h3>

                <small>
                  {answerCount(item.responses)}
                </small>

              </div>

              {answers.length ? (
                <div className="pe-feedback-list">

                  {answers.slice(0, 5).map(
                    (answer, index) => (
                      <article
                        className="pe-feedback-item"
                        key={index}
                      >

                        <div className="pe-feedback-icon">
                          <MessageSquareText size={17} />
                        </div>

                        <div className="pe-feedback-content">

                          <p>{answer}</p>

                          <small>
                            Participant feedback
                          </small>

                        </div>

                      </article>
                    )
                  )}

                </div>
              ) : (
                <p>No written feedback yet.</p>
              )}

            </div>
          );
        })}

        {!written.length && (
          <p className="pe-overview-muted">
            This evaluation has no written feedback questions.
          </p>
        )}

      </section>

    </div>
  );
}