
import { useMemo } from "react";

import {
  UserRoundPlus,
  ShieldCheck,
  ShieldOff,
  Trash2,
  History,
  ArrowUpRight,
  ChevronRight,
  Activity,
} from "lucide-react";

const ACTIVITY_LIMIT = 5;

const ACTIVITY_TYPES = {
  registration: {
    icon: UserRoundPlus,
    label: "New organizer registered",
    tone: "success",
  },

  reactivated: {
    icon: ShieldCheck,
    label: "Account reactivated",
    tone: "success",
  },

  deactivated: {
    icon: ShieldOff,
    label: "Account deactivated",
    tone: "warning",
  },

  deleted: {
    icon: Trash2,
    label: "Account deleted",
    tone: "danger",
  },
};

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});


function getTimestamp(value) {
  return new Date(value).getTime();
}


function formatActivityDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return DATE_FORMATTER.format(date);
}


/* =========================================================
   ACTIVITY RECORDS
========================================================= */

function buildActivityRecords(
  organizers,
  accountActivities
) {
  const registrationActivities = organizers
    .filter((user) => user.joined)
    .map((user) => ({
      id: `registration-${user.id}`,
      organizerId: user.id,
      organizerName: user.name,
      type: "registration",
      createdAt: user.joined,
    }));

  const records = new Map();

  [
    ...registrationActivities,
    ...accountActivities,
  ].forEach((activity) => {
    if (!activity.id || !activity.createdAt) {
      return;
    }

    const timestamp = getTimestamp(
      activity.createdAt
    );

    if (Number.isNaN(timestamp)) {
      return;
    }

    records.set(activity.id, activity);
  });

  return Array.from(records.values())
    .sort(
      (first, second) =>
        getTimestamp(second.createdAt) -
        getTimestamp(first.createdAt)
    )
    .slice(0, ACTIVITY_LIMIT);
}


/* =========================================================
   RECENT ACTIVITY
========================================================= */

export default function AdminRecentActivity({
  organizers = [],
  registrationRecords = organizers,
  accountActivities = [],
  navigateTo,
  setSection,
  setSelection,
}) {
  const activities = useMemo(
    () =>
      buildActivityRecords(
        registrationRecords,
        accountActivities
      ),
    [registrationRecords, accountActivities]
  );


  function openOrganizers() {
    if (typeof navigateTo === "function") {
      navigateTo("organizers");
      return;
    }

    setSection?.("organizers");
  }


  function openOrganizer(user) {
    if (!user) return;

    openOrganizers();

    setSelection?.({
      type: "view",
      user,
    });
  }


  return (
    <section
      className="adm-panel adm-recent-activity"
      aria-labelledby="adm-recent-activity-title"
    >

      {/* Header */}

      <header className="adm-recent-activity-header">

        <div>
          <h2 id="adm-recent-activity-title">
            Recent account activity
          </h2>

          <p>
            Keep track of changes within your
            organizer community.
          </p>
        </div>

        <button
          type="button"
          className="adm-activity-view-all"
          onClick={openOrganizers}
        >
          View organizers

          <ArrowUpRight
            size={15}
            strokeWidth={1.8}
          />
        </button>

      </header>


      {/* Activity list */}

      <div className="adm-recent-activity-list">

        {activities.map((item) => {
          const activityType =
            ACTIVITY_TYPES[item.type] || {
              icon: Activity,
              label: "Account updated",
              tone: "neutral",
            };

          const Icon = activityType.icon;

          const user = organizers.find(
            (organizer) =>
              organizer.id === item.organizerId
          );

          const canOpen =
            Boolean(user) &&
            item.type !== "deleted" &&
            typeof setSelection === "function";

          const content = (
            <>

              <span
                className={`adm-recent-activity-icon tone-${activityType.tone}`}
              >
                <Icon
                  size={19}
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              </span>


              <div className="adm-recent-activity-info">

                <strong>
                  {activityType.label}
                </strong>

                <span>
                  {item.organizerName ||
                    user?.name ||
                    "Organizer account"}
                </span>

              </div>


              <time
                className="adm-recent-activity-date"
                dateTime={item.createdAt}
              >
                {formatActivityDate(item.createdAt)}
              </time>


              {canOpen && (
                <ChevronRight
                  className="adm-recent-activity-arrow"
                  size={16}
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
              )}

            </>
          );


          return canOpen ? (
            <button
              type="button"
              key={item.id}
              className="adm-recent-activity-row is-interactive"
              onClick={() => openOrganizer(user)}
              aria-label={`View ${user.name}: ${activityType.label}`}
            >
              {content}
            </button>
          ) : (
            <div
              key={item.id}
              className="adm-recent-activity-row"
            >
              {content}
            </div>
          );
        })}


        {/* Empty state */}

        {!activities.length && (
          <div className="adm-recent-activity-empty">

            <span className="adm-activity-empty-icon">
              <History
                size={29}
                strokeWidth={1.5}
              />
            </span>

            <h3>No recent activity</h3>

            <p>
              Organizer registrations and account
              changes will appear here.
            </p>

          </div>
        )}

      </div>


      {/* Footer */}

      {activities.length > 0 && (
        <footer className="adm-recent-activity-footer">

          <History
            size={14}
            strokeWidth={1.7}
            aria-hidden="true"
          />

          <span>
            Showing the {activities.length} most recent{" "}
            {activities.length === 1
              ? "activity"
              : "activities"}
          </span>

        </footer>
      )}

    </section>
  );
}