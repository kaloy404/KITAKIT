import { Users, ArrowUpRight, CalendarDays, ShieldCheck, Globe2 } from "lucide-react";
import OrganizerGlobe from "./OrganizerGlobe";
import AdminAnalytics from "./AdminAnalytics";
import AdminRecentActivity from "./AdminRecentActivity";

function AdminWelcome({ navigateTo, showCommunity, todayLabel, account }) {
  return (
              <section
                className="adm-welcome"
                aria-labelledby="adm-welcome-title"
              >
                <div className="adm-welcome-content">
                  <h1 id="adm-welcome-title">
                    Welcome back, <em>{account?.name || "Administrator"}.</em>
                  </h1>

                  <p>
                    Manage with confidence, support your organizers,
                    and keep every account in check.
                  </p>

                  <div className="adm-welcome-actions">
                    <button
                      type="button"
                      className="adm-welcome-primary"
                      onClick={() => navigateTo("organizers")}
                    >
                      <Users size={17} strokeWidth={1.8} />
                      Manage organizers
                    </button>

                    <button
                      type="button"
                      className="adm-welcome-secondary"
                      onClick={showCommunity}
                    >
                      View community
                      <ArrowUpRight size={17} />
                    </button>
                  </div>

                  <div className="adm-welcome-date">
                    <CalendarDays size={15} strokeWidth={1.8} />
                    <span>{todayLabel}</span>
                  </div>
                </div>

                <img
                  className="adm-welcome-artwork"
                  src="/hero-artwork.png"
                  alt=""
                  draggable={false}
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              </section>
  );
}


function AdminMetrics({ organizers, activeCount, countryCounts }) {
  return (
<section className="adm-metrics-section" aria-label="Platform snapshot">
              <div className="adm-snapshot-heading">
                <h2>Platform snapshot</h2>
                <p>
                  Monitor your organizer community and account activity.
                </p>
              </div>

              <section
                className="adm-metrics"
                aria-label="Account statistics"
              >
                {[
                  {
                    label: "Total organizers",
                    value: organizers.length,
                    description: "Registered organizer accounts",
                    Icon: Users,
                  },
                  {
                    label: "Active accounts",
                    value: activeCount,
                    description: "Currently enabled accounts",
                    Icon: ShieldCheck,
                  },
                  {
                    label: "Countries",
                    value: countryCounts.length,
                    description: "Based on organizer profiles",
                    Icon: Globe2,
                  },
                ].map(({ label, value, description, Icon }) => (
                  <article className="adm-metric" key={label}>
                    <div className="adm-metric-heading">
                      <span>{label}</span>

                      <span className="adm-metric-icon">
                        <Icon size={19} strokeWidth={1.7} />
                      </span>
                    </div>

                    <strong>{value.toLocaleString()}</strong>
                    <p>{description}</p>
                  </article>
                ))}
              </section>
</section>
  );
}

function AdminGeography({ geographyRef, countryCounts, country, openCountryOrganizers, organizers }) {
  return (
              <section
                ref={geographyRef}
                className="adm-panel adm-geography"
              >
                <div className="adm-section-heading">
                  <div>
                    <h2>Organizers by profile country</h2>
                    <p>Countries and territories selected by organizers.</p>
                  </div>

                  <span className="adm-neutral-badge">
                    Country distribution
                  </span>
                </div>

                <div className="adm-geography-grid">
                  <OrganizerGlobe
                    countries={countryCounts}
                    selectedCountry={country}
                    onSelect={openCountryOrganizers}
                  />

                  <div className="adm-countries">
                    <div className="adm-country-heading">
                      <h3>Organizers by country</h3>
                      <span>{organizers.filter(person => person.country).length} provided · {organizers.filter(person => !person.country).length} not provided</span>
                    </div>

                    <p>Select a country to view its organizer accounts.</p>

                    <div className="adm-country-list">
                      {countryCounts.map(([name, count]) => {
                        const percentage = Math.round(
                          (count / organizers.length) * 100,
                        );

                        return (
                          <button
                            type="button"
                            key={name}
                            className={`adm-country ${
                              country === name ? "is-selected" : ""
                            }`}
                            aria-pressed={country === name}
                            aria-label={`Filter by ${name}: ${count} organizers`}
                            onClick={() =>
                              openCountryOrganizers(name)
                            }
                          >
                            <span className="adm-country-line">
                              <strong>{name}</strong>

                              <span>
                                {count}
                                <small>{percentage}%</small>
                              </span>
                            </span>

                            <span className="adm-country-track">
                              <span
                                style={{ width: `${percentage}%` }}
                              />
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {!countryCounts.length && (
                      <p>No confirmed profile countries yet. Organizers can add theirs under My profile.</p>
                    )}

                    <p className="adm-map-note">
                      Markers show approximate country locations, not exact addresses or live tracking. Percentages are based on all organizers; accounts without a confirmed country remain in the organizer list.
                    </p>
                  </div>
                </div>
              </section>
  );
}


export default function AdminDashboard({ admin, account }) {
  return (
    <div className="adm-dashboard">
      <AdminWelcome {...admin} account={account} />

      <AdminMetrics {...admin} />

      <AdminGeography {...admin} />

      <AdminAnalytics {...admin} />

      <AdminRecentActivity {...admin} />
    </div>
  );
}