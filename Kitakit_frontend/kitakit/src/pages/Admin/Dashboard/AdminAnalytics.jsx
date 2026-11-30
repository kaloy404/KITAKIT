
import {
  useMemo,
  useState,
} from "react";

import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const PERIOD_OPTIONS = [
  { value: 3, label: "Last 3 months" },
  { value: 6, label: "Last 6 months" },
  { value: 12, label: "Last 12 months" },
];

const MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "2-digit",
});


/* =========================================================
   REGISTRATION DATA
========================================================= */

function getMonthKey(date) {
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}`;
}

function buildRegistrationData(organizers, period) {
  const today = new Date();

  const months = Array.from(
    { length: period },
    (_, index) => {
      const date = new Date(
        today.getFullYear(),
        today.getMonth() - period + index + 1,
        1
      );

      return {
        key: getMonthKey(date),
        month: MONTH_FORMATTER.format(date),
        registrations: 0,
      };
    }
  );

  const monthMap = new Map(
    months.map((month) => [month.key, month])
  );

  organizers.forEach((organizer) => {
    if (!organizer.joined) return;

    const joined = new Date(/^\d{4}-\d{2}-\d{2}$/.test(organizer.joined) ? `${organizer.joined}T12:00:00` : organizer.joined);

    if (Number.isNaN(joined.getTime())) return;
    if (joined > today) return;

    const month = monthMap.get(
      getMonthKey(joined)
    );

    if (month) {
      month.registrations += 1;
    }
  });

  return months;
}


/* =========================================================
   CHART TOOLTIP
========================================================= */

function RegistrationTooltip({
  active,
  payload,
  label,
}) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="adm-analytics-tooltip">

      <strong>{label}</strong>

      <div className="adm-analytics-tooltip-row">

        <span className="adm-analytics-tooltip-dot" />

        <span>Registrations</span>

        <strong>
          {payload[0].value}
        </strong>

      </div>

    </div>
  );
}


/* =========================================================
   ADMIN ANALYTICS
========================================================= */

export default function AdminAnalytics({
  organizers = [],
  registrationRecords = organizers,
  theme = "light",
}) {
  const [period, setPeriod] = useState(6);

  const registrationData = useMemo(
    () => buildRegistrationData(
      registrationRecords,
      period
    ),
    [registrationRecords, period]
  );

  const totalRegistrations = registrationData.reduce(
    (total, item) =>
      total + item.registrations,
    0
  );

  const accountStats = useMemo(() => {
    const total = organizers.length;

    const active = organizers.filter(
      (user) => user.status === "Active"
    ).length;

    const deactivated = organizers.filter(
      (user) => user.status === "Deactivated"
    ).length;

    return {
      total,
      active,
      deactivated,
      other: total - active - deactivated,
    };
  }, [organizers]);

  const colors = {
    registration: "#FF7B00",

    active:
      theme === "dark"
        ? "#00970F"
        : "#03A31B",

    deactivated:
      theme === "dark"
        ? "#DE2C00"
        : "#9F1801",

    empty:
      theme === "dark"
        ? "#382e24"
        : "#e5dfd7",
  };

  const accountData = [
    {
      name: "Active",
      value: accountStats.active,
      color: colors.active,
    },
    {
      name: "Deactivated",
      value: accountStats.deactivated,
      color: colors.deactivated,
    },
    ...(accountStats.other > 0
      ? [{
          name: "Other",
          value: accountStats.other,
          color: "#999999",
        }]
      : []),
  ];

  const donutData = accountStats.total
    ? accountData.filter(
        (item) => item.value > 0
      )
    : [
        {
          name: "No accounts",
          value: 1,
          color: colors.empty,
        },
      ];


  return (
    <section
      className="adm-analytics"
      aria-label="Organizer analytics"
    >

      {/* ORGANIZER GROWTH */}

      <article className="adm-panel adm-growth-card">

        <header className="adm-analytics-heading">

          <div>
            <h2>Organizer growth</h2>

            <p>
              Monthly organizer registrations
            </p>
          </div>

          <select
            className="adm-analytics-period"
            aria-label="Registration date range"
            value={period}
            onChange={(event) =>
              setPeriod(Number(event.target.value))
            }
          >
            {PERIOD_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>

        </header>


        {/* Total registrations in selected period */}

        <div className="adm-growth-summary">

          <strong>
            {totalRegistrations.toLocaleString()}
          </strong>

          <span>
            Registrations in selected period
          </span>

        </div>


        {/* BAR CHART */}

        <div className="adm-registration-chart">

          <ResponsiveContainer
            width="100%"
            height="100%"
          >
            <BarChart
              data={registrationData}
              margin={{
                top: 15,
                right: 8,
                bottom: 5,
                left: -22,
              }}
              barCategoryGap="30%"
            >

              <CartesianGrid
                vertical={false}
                stroke="var(--kit-border, var(--adm-border))"
                strokeDasharray="4 4"
              />

              <XAxis
                dataKey="month"
                axisLine={false}
                tickLine={false}
                tickMargin={12}
                minTickGap={15}
                tick={{
                  fontSize: 10,
                  fill: "var(--kit-text-muted, var(--adm-muted))",
                }}
              />

              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                domain={[0, (maximum) =>
                  Math.max(4, maximum)
                ]}
                tick={{
                  fontSize: 10,
                  fill: "var(--kit-text-muted, var(--adm-muted))",
                }}
              />

              <Tooltip
                content={<RegistrationTooltip />}
                cursor={{
                  fill: "var(--kit-hover, var(--adm-subtle))",
                  opacity: 0.6,
                }}
              />

              <Bar
                dataKey="registrations"
                name="Registrations"
                fill={colors.registration}
                radius={[5, 5, 0, 0]}
                maxBarSize={38}
                isAnimationActive={false}
              />

            </BarChart>

          </ResponsiveContainer>

        </div>


        <footer className="adm-registration-legend">

          <span />

          Organizer registrations

        </footer>

      </article>


      {/* ACCOUNT STATUS */}

      <article className="adm-panel adm-account-chart-card">

        <header className="adm-analytics-heading">

          <div>
            <h2>Account status</h2>

            <p>
              Organizer account distribution
            </p>
          </div>

        </header>


        {/* DONUT CHART */}

        <div className="adm-account-donut">

          <ResponsiveContainer
            width="100%"
            height="100%"
          >

            <PieChart>

              <Pie
                data={donutData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius="72%"
                outerRadius="90%"
                startAngle={90}
                endAngle={-270}
                paddingAngle={
                  donutData.length > 1 ? 3 : 0
                }
                cornerRadius={4}
                stroke="none"
                isAnimationActive={false}
              >

                {donutData.map((item) => (
                  <Cell
                    key={item.name}
                    fill={item.color}
                  />
                ))}

              </Pie>

            </PieChart>

          </ResponsiveContainer>


          {/* DONUT CENTER */}

          <div className="adm-account-donut-center">

            <strong>
              {accountStats.total}
            </strong>

            <span>Total accounts</span>

          </div>

        </div>


        {/* ACCOUNT LEGEND */}

        <div className="adm-account-legend">

          {accountData.map((item) => {
            const percentage = accountStats.total
              ? Math.round(
                  (item.value / accountStats.total) * 100
                )
              : 0;

            return (
              <div
                key={item.name}
                className="adm-account-legend-row"
              >

                <span
                  className="adm-account-legend-dot"
                  style={{
                    backgroundColor: item.color,
                  }}
                />

                <span className="adm-account-label">
                  {item.name}
                </span>

                <strong>
                  {item.value}
                </strong>

                <span className="adm-account-percentage">
                  {percentage}%
                </span>

              </div>
            );
          })}

        </div>

      </article>

    </section>
  );
}