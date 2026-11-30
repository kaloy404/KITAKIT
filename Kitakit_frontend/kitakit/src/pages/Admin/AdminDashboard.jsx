import { useEffect, useMemo, useRef, useState } from "react";

import {
  Ticket,
  LayoutDashboard,
  Users,
  ShieldCheck,
  Globe2,
  Search,
  Sun,
  Moon,
  Eye,
  Ban,
  RotateCcw,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowUpRight,
  CalendarDays,
} from "lucide-react";

import {
  geoOrthographic,
  geoPath,
  geoGraticule10,
  geoDistance,
} from "d3-geo";

import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";

import "@fontsource-variable/inter";
import "@fontsource/playfair-display/700-italic.css";

import "../Organizer/OrganizerTheme.css";
import "./adminDashboard.css";

/* =========================================================
   SAMPLE DATA
========================================================= */

const COUNTRY_LOCATIONS = {
  Philippines: [122, 12],
  Singapore: [104, 1],
  Australia: [134, -25],
  "United States": [-98, 38],
};

const INITIAL_ORGANIZERS = [
  {
    id: 1,
    name: "Alex Reyes",
    email: "alex@example.com",
    organization: "Reyes Events",
    country: "Philippines",
    events: 12,
    status: "Active",
    joined: "2026-11-24",
  },
  {
    id: 2,
    name: "Maya Santos",
    email: "maya@example.com",
    organization: "Maya Creative Studio",
    country: "Philippines",
    events: 8,
    status: "Active",
    joined: "2026-11-22",
  },
  {
    id: 3,
    name: "Jamie Lee",
    email: "jamie@example.com",
    organization: "Gather Studio",
    country: "Singapore",
    events: 5,
    status: "Deactivated",
    joined: "2026-11-19",
  },
  {
    id: 4,
    name: "Sam Morgan",
    email: "sam@example.com",
    organization: "Morgan Experiences",
    country: "Australia",
    events: 3,
    status: "Active",
    joined: "2026-11-18",
  },
  {
    id: 5,
    name: "Isabel Cruz",
    email: "isabel@example.com",
    organization: "Cruz Productions",
    country: "Philippines",
    events: 6,
    status: "Active",
    joined: "2026-11-16",
  },
  {
    id: 6,
    name: "Noah Wilson",
    email: "noah@example.com",
    organization: "Open House Events",
    country: "United States",
    events: 9,
    status: "Active",
    joined: "2026-11-14",
  },
];

const WORLD_FEATURES = feature(world, world.objects.countries);

const PAGE_SIZE = 5;
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 3;

/* =========================================================
   HELPERS
========================================================= */

function clampZoom(value) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function getInitials(name) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00`));
}

function getInitialTheme() {
  try {
    const saved = localStorage.getItem("kitakit-organizer-theme");

    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch {
    // Continue without saved preferences.
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/* =========================================================
   ROTATABLE AND ZOOMABLE GLOBE
========================================================= */

function OrganizerGlobe({
  countries,
  selectedCountry,
  onSelect,
}) {
  const [rotation, setRotation] = useState([-115, -12]);
  const [zoom, setZoom] = useState(1);

  const svgRef = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    function handleWheel(event) {
      // Preserve the browser's Ctrl + wheel zoom.
      if (event.ctrlKey) return;

      event.preventDefault();

      const delta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * svg.clientHeight
            : event.deltaY;

      const boundedDelta = Math.max(-100, Math.min(100, delta));

      setZoom((current) =>
        clampZoom(current * Math.exp(-boundedDelta * 0.002)),
      );
    }

    svg.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    return () => {
      svg.removeEventListener("wheel", handleWheel);
    };
  }, []);

  const projection = useMemo(
    () =>
      geoOrthographic()
        .translate([260, 230])
        .scale(200 * zoom)
        .rotate(rotation)
        .clipAngle(90),
    [rotation, zoom],
  );

  const path = geoPath(projection);
  const center = [-rotation[0], -rotation[1]];

  function startDrag(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target.closest("[data-marker]")) return;
    if (drag.current) return;

    event.currentTarget.setPointerCapture(event.pointerId);

    const bounds = event.currentTarget.getBoundingClientRect();

    const renderedScale = Math.min(
      bounds.width / 520,
      bounds.height / 460,
    );

    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rotation: [...rotation],
      sensitivity: 0.35 / (Math.max(renderedScale, 0.01) * zoom),
    };
  }

  function moveDrag(event) {
    const start = drag.current;

    if (!start || start.pointerId !== event.pointerId) return;

    setRotation([
      start.rotation[0] +
        (event.clientX - start.x) * start.sensitivity,

      Math.max(
        -65,
        Math.min(
          65,
          start.rotation[1] -
            (event.clientY - start.y) * start.sensitivity,
        ),
      ),
    ]);
  }

  function stopDrag(event) {
    if (drag.current?.pointerId === event.pointerId) {
      drag.current = null;
    }
  }

  function resetGlobe() {
    setRotation([-115, -12]);
    setZoom(1);
  }

  return (
    <div className="adm-globe-container">
      <div className="adm-globe-viewport">
        <svg
          ref={svgRef}
          className="adm-globe"
          viewBox="0 0 520 460"
          role="img"
          aria-label="Organizer distribution globe. Drag to rotate, scroll to zoom, or use the controls below."
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          onLostPointerCapture={stopDrag}
        >
          <circle
            cx="260"
            cy="230"
            r={214 * zoom}
            className="adm-globe-orbit"
          />

          <path
            d={path({ type: "Sphere" })}
            className="adm-globe-sphere"
          />

          <path
            d={path(geoGraticule10())}
            className="adm-globe-grid"
          />

          <path
            d={path(WORLD_FEATURES)}
            className="adm-globe-land"
          />

          {countries.map(([country, count]) => {
            const coordinates = COUNTRY_LOCATIONS[country];

            if (
              !coordinates ||
              geoDistance(coordinates, center) > Math.PI / 2
            ) {
              return null;
            }

            const [x, y] = projection(coordinates);
            const selected = selectedCountry === country;

            return (
              <g
                key={country}
                data-marker
                className="adm-globe-marker"
                transform={`translate(${x}, ${y})`}
                onClick={() =>
                  onSelect(selected ? "All countries" : country)
                }
              >
                <title>
                  {country}: {count} organizers
                </title>

                <circle
                  r={selected ? 19 : 14}
                  fill="#ff6023"
                  opacity={selected ? 0.25 : 0.14}
                />

                <circle
                  r={selected ? 7 : 5}
                  fill="#ff783d"
                  stroke="#ffdcc8"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>

        <span className="adm-zoom-badge">
          {Math.round(zoom * 100)}%
        </span>
      </div>

      <div className="adm-globe-controls">
        <span>Drag to rotate · Scroll to zoom</span>

        <div>
          <button
            type="button"
            aria-label="Rotate globe left"
            title="Rotate left"
            onClick={() =>
              setRotation(([longitude, latitude]) => [
                longitude - 30,
                latitude,
              ])
            }
          >
            <ChevronLeft size={16} />
          </button>

          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom out"
            disabled={zoom <= MIN_ZOOM}
            onClick={() =>
              setZoom((current) => clampZoom(current - 0.25))
            }
          >
            <ZoomOut size={16} />
          </button>

          <button
            type="button"
            aria-label="Reset globe rotation and zoom"
            title="Reset view"
            onClick={resetGlobe}
          >
            <RotateCcw size={15} />
          </button>

          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom in"
            disabled={zoom >= MAX_ZOOM}
            onClick={() =>
              setZoom((current) => clampZoom(current + 0.25))
            }
          >
            <ZoomIn size={16} />
          </button>

          <button
            type="button"
            aria-label="Rotate globe right"
            title="Rotate right"
            onClick={() =>
              setRotation(([longitude, latitude]) => [
                longitude + 30,
                latitude,
              ])
            }
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   ADMIN DASHBOARD
========================================================= */

export default function AdminDashboard() {
  const [organizers, setOrganizers] = useState(INITIAL_ORGANIZERS);
  const [section, setSection] = useState("overview");
  const [theme, setTheme] = useState(getInitialTheme);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [search, setSearch] = useState("");
  const [country, setCountry] = useState("All countries");
  const [status, setStatus] = useState("All statuses");
  const [page, setPage] = useState(1);

  const [selection, setSelection] = useState(null);
  const [notification, setNotification] = useState("");

  const dialogRef = useRef(null);
  const geographyRef = useRef(null);

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-organizer-theme");

    root.setAttribute("data-organizer-theme", theme);

    try {
      localStorage.setItem("kitakit-organizer-theme", theme);
    } catch {
      // Saving the theme preference is optional.
    }

    return () => {
      if (previous) {
        root.setAttribute("data-organizer-theme", previous);
      } else {
        root.removeAttribute("data-organizer-theme");
      }
    };
  }, [theme]);

  useEffect(() => {
    if (selection && !dialogRef.current?.open) {
      dialogRef.current?.showModal();
    }
  }, [selection]);

  useEffect(() => {
    if (!notification) return;

    const timer = setTimeout(() => setNotification(""), 4000);

    return () => clearTimeout(timer);
  }, [notification]);

  useEffect(() => {
    setPage(1);
  }, [search, country, status]);

  const countryCounts = useMemo(() => {
    const counts = organizers.reduce((result, organizer) => {
      result[organizer.country] =
        (result[organizer.country] || 0) + 1;

      return result;
    }, {});

    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [organizers]);

  const activeCount = organizers.filter(
    (organizer) => organizer.status === "Active",
  ).length;

  const filteredOrganizers = organizers.filter((organizer) => {
    const text =
      `${organizer.name} ${organizer.email} ${organizer.organization}`
        .toLowerCase();

    return (
      text.includes(search.trim().toLowerCase()) &&
      (country === "All countries" || organizer.country === country) &&
      (status === "All statuses" || organizer.status === status)
    );
  });

  const totalPages = Math.max(
    1,
    Math.ceil(filteredOrganizers.length / PAGE_SIZE),
  );

  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;

  const visibleOrganizers = filteredOrganizers.slice(
    start,
    start + PAGE_SIZE,
  );

  const selectedUser = selection?.user;
  const isProfile = selection?.type === "view";
  const isDelete = selection?.type === "delete";

  const statusAction =
    selectedUser?.status === "Active" ? "Deactivate" : "Reactivate";

  function navigateTo(nextSection) {
    setSection(nextSection);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function showCommunity() {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    geographyRef.current?.scrollIntoView({
      behavior: reducedMotion ? "instant" : "smooth",
      block: "start",
    });
  }

  function clearFilters() {
    setSearch("");
    setCountry("All countries");
    setStatus("All statuses");
  }

  function closeDialog() {
    dialogRef.current?.close();
    setSelection(null);
  }

  function confirmAction() {
    if (!selectedUser) return;

    if (isDelete) {
      setOrganizers((previous) =>
        previous.filter((user) => user.id !== selectedUser.id),
      );

      setNotification(`${selectedUser.name} removed from the demo.`);
    } else {
      const nextStatus =
        selectedUser.status === "Active" ? "Deactivated" : "Active";

      setOrganizers((previous) =>
        previous.map((user) =>
          user.id === selectedUser.id
            ? { ...user, status: nextStatus }
            : user,
        ),
      );

      setNotification(
        `${selectedUser.name}: demo account ${
          nextStatus === "Active" ? "reactivated" : "deactivated"
        }.`,
      );
    }

    closeDialog();
  }

  return (
    <div
      className={`adm-layout ${
        sidebarCollapsed ? "adm-sidebar-collapsed" : ""
      }`}
    >
      <a href="#adm-main-content" className="adm-skip-link">
        Skip to content
      </a>

      {/* SIDEBAR */}

      <aside className="adm-sidebar">
        <div className="adm-sidebar-header">
          <a href="/" className="adm-brand" aria-label="KITAKIT home">
            <span className="adm-brand-symbol">
              <Ticket size={31} strokeWidth={1.8} />
            </span>

            <span className="adm-brand-name">KITAKIT</span>
          </a>

          <button
            type="button"
            className="adm-collapse-button"
            aria-label={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            aria-expanded={!sidebarCollapsed}
            aria-controls="adm-navigation"
            title={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            onClick={() => setSidebarCollapsed((previous) => !previous)}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </button>
        </div>

        <div className="adm-sidebar-workspace">
          <p>Workspace</p>
        </div>

        <nav id="adm-navigation" aria-label="Admin navigation">
          <button
            type="button"
            className={section === "overview" ? "is-active" : ""}
            aria-current={section === "overview" ? "page" : undefined}
            aria-label="Dashboard"
            title="Dashboard"
            onClick={() => navigateTo("overview")}
          >
            <LayoutDashboard size={20} strokeWidth={1.7} />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            className={section === "organizers" ? "is-active" : ""}
            aria-current={section === "organizers" ? "page" : undefined}
            aria-label="Organizers"
            title="Organizers"
            onClick={() => navigateTo("organizers")}
          >
            <Users size={20} strokeWidth={1.7} />
            <span>Organizers</span>
            <small>{organizers.length}</small>
          </button>
        </nav>

        <div className="adm-sidebar-bottom">
          <div className="adm-sidebar-account">
            <span className="adm-admin-avatar">AD</span>

            <div>
              <strong>Administrator</strong>
              <span>Platform management</span>
            </div>
          </div>

          <div className="adm-sidebar-footer">
            <strong>KITAKIT</strong>
            <span>Admin workspace</span>
          </div>
        </div>
      </aside>

      <div className="adm-main">
        {/* TOPBAR */}

        <header className="adm-topbar">
          <div className="adm-breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>
              {section === "overview" ? "Dashboard" : "Organizers"}
            </strong>
          </div>

          <div className="adm-topbar-actions">
            <label className="adm-topbar-search">
              <Search size={17} />

              <input
                aria-label="Search organizer accounts"
                placeholder="Search organizers..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSection("organizers");
                }}
              />
            </label>

            <button
              type="button"
              className="adm-theme-button"
              aria-label={`Switch to ${
                theme === "dark" ? "light" : "dark"
              } mode`}
              title={`Switch to ${
                theme === "dark" ? "light" : "dark"
              } mode`}
              onClick={() =>
                setTheme((previous) =>
                  previous === "dark" ? "light" : "dark",
                )
              }
            >
              {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
            </button>

            <div className="adm-topbar-profile">
              <span className="adm-admin-avatar">AD</span>

              <div>
                <strong>Administrator</strong>
                <span>Platform manager</span>
              </div>
            </div>
          </div>
        </header>

        <main id="adm-main-content" className="adm-content">
          {/* HERO */}

          {section === "overview" ? (
            <>
              <section
                className="adm-welcome"
                aria-labelledby="adm-welcome-title"
              >
                <div className="adm-welcome-content">
                  <h1 id="adm-welcome-title">
                    Welcome back, <em>Administrator.</em>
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

              {/* STATISTICS */}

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

              {/* WORLD DISTRIBUTION */}

              <section
                ref={geographyRef}
                className="adm-panel adm-geography"
              >
                <div className="adm-section-heading">
                  <div>
                    <h2>Your organizer community</h2>
                    <p>A world of people bringing events to life.</p>
                  </div>

                  <span className="adm-neutral-badge">
                    Country distribution
                  </span>
                </div>

                <div className="adm-geography-grid">
                  <OrganizerGlobe
                    countries={countryCounts}
                    selectedCountry={country}
                    onSelect={setCountry}
                  />

                  <div className="adm-countries">
                    <div className="adm-country-heading">
                      <h3>Organizers by country</h3>
                      <span>{organizers.length} total</span>
                    </div>

                    <p>Select a country to filter the accounts below.</p>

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
                              setCountry(
                                country === name ? "All countries" : name,
                              )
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
                      <p>No location data yet.</p>
                    )}

                    <p className="adm-map-note">
                      Locations represent profile countries, not live tracking.
                    </p>
                  </div>
                </div>
              </section>
            </>
          ) : (
            <div className="adm-page-heading">
              <h1>
                Organizers<span>.</span>
              </h1>

              <p>
                View organizer profiles and manage account access.
              </p>
            </div>
          )}

          {/* ORGANIZER ACCOUNTS */}

          <section className="adm-panel adm-accounts">
            <div className="adm-section-heading">
              <div>
                <h2>
                  Organizer accounts
                  <span className="adm-count">{organizers.length}</span>
                </h2>

                <p>View profiles and manage account access.</p>
              </div>
            </div>

            <div className="adm-filters">
              <label className="adm-search">
                <Search size={18} />

                <input
                  aria-label="Filter organizer accounts by name or email"
                  placeholder="Search name, email or organization..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>

              <select
                aria-label="Filter by status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option>All statuses</option>
                <option>Active</option>
                <option>Deactivated</option>
              </select>

              <select
                aria-label="Filter by country"
                value={country}
                onChange={(event) => setCountry(event.target.value)}
              >
                <option>All countries</option>

                {Object.keys(COUNTRY_LOCATIONS).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>

              {(search ||
                country !== "All countries" ||
                status !== "All statuses") && (
                <button
                  type="button"
                  className="adm-clear"
                  onClick={clearFilters}
                >
                  Reset
                </button>
              )}
            </div>

            <div className="adm-table-scroll">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Organizer</th>
                    <th>Country</th>
                    <th>Events</th>
                    <th>Status</th>
                    <th>Joined</th>
                    <th className="adm-actions-heading">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {visibleOrganizers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="adm-person">
                          <span className="adm-avatar">
                            {getInitials(user.name)}
                          </span>

                          <div>
                            <button
                              type="button"
                              className="adm-person-name"
                              onClick={() =>
                                setSelection({ type: "view", user })
                              }
                            >
                              {user.name}
                            </button>

                            <span>{user.email}</span>
                          </div>
                        </div>
                      </td>

                      <td>{user.country}</td>
                      <td>{user.events}</td>

                      <td>
                        <span
                          className={`adm-status ${
                            user.status === "Active" ? "is-active" : ""
                          }`}
                        >
                          <span />
                          {user.status}
                        </span>
                      </td>

                      <td>{formatDate(user.joined)}</td>

                      <td>
                        <div className="adm-row-actions">
                          <button
                            type="button"
                            title="View profile"
                            aria-label={`View ${user.name}`}
                            onClick={() =>
                              setSelection({ type: "view", user })
                            }
                          >
                            <Eye size={17} />
                          </button>

                          <button
                            type="button"
                            title={
                              user.status === "Active"
                                ? "Deactivate"
                                : "Reactivate"
                            }
                            aria-label={`${
                              user.status === "Active"
                                ? "Deactivate"
                                : "Reactivate"
                            } ${user.name}`}
                            onClick={() =>
                              setSelection({ type: "status", user })
                            }
                          >
                            {user.status === "Active" ? (
                              <Ban size={17} />
                            ) : (
                              <RotateCcw size={17} />
                            )}
                          </button>

                          <button
                            type="button"
                            className="adm-delete"
                            title="Delete organizer"
                            aria-label={`Delete ${user.name}`}
                            onClick={() =>
                              setSelection({ type: "delete", user })
                            }
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!visibleOrganizers.length && (
              <div className="adm-empty">
                <Users size={30} />
                <h3>No organizers found</h3>
                <p>Try another search or clear your filters.</p>

                <button
                  type="button"
                  className="adm-button"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              </div>
            )}

            <footer className="adm-table-footer">
              <span>
                {filteredOrganizers.length ? start + 1 : 0}–
                {Math.min(start + PAGE_SIZE, filteredOrganizers.length)}
                {" of "}
                {filteredOrganizers.length} organizers
              </span>

              <div className="adm-pagination">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft size={17} />
                </button>

                <span>
                  {currentPage} / {totalPages}
                </span>

                <button
                  type="button"
                  aria-label="Next page"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </footer>
          </section>

          <p className="adm-demo-note">
            Sample data · Account changes reset when this component reloads.
          </p>
        </main>
      </div>

      {/* PROFILE AND CONFIRMATION DIALOG */}

      <dialog
        ref={dialogRef}
        className="adm-dialog"
        aria-labelledby="adm-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
      >
        {selectedUser && (
          <>
            <div className="adm-dialog-header">
              <span className="adm-avatar">
                {getInitials(selectedUser.name)}
              </span>

              <button
                type="button"
                className="adm-icon-button"
                aria-label="Close dialog"
                onClick={closeDialog}
              >
                <X size={19} />
              </button>
            </div>

            <h2 id="adm-dialog-title">
              {isProfile
                ? selectedUser.name
                : isDelete
                  ? "Delete organizer?"
                  : `${statusAction} organizer?`}
            </h2>

            {isProfile ? (
              <>
                <p>{selectedUser.organization}</p>

                <dl className="adm-profile-details">
                  {[
                    ["Email", selectedUser.email],
                    ["Country", selectedUser.country],
                    ["Status", selectedUser.status],
                    ["Events created", selectedUser.events],
                    ["Joined", formatDate(selectedUser.joined)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>

                <button
                  type="button"
                  className="adm-button"
                  onClick={closeDialog}
                >
                  Close profile
                </button>
              </>
            ) : (
              <>
                <p>
                  {isDelete
                    ? `${selectedUser.name} will be removed from this demo. This action cannot be undone.`
                    : `${statusAction} ${selectedUser.name}'s demo account? Their profile information will be retained.`}
                </p>

                <p className="adm-dialog-note">
                  Demo only. No real account access will change.
                </p>

                <div className="adm-dialog-actions">
                  <button
                    type="button"
                    className="adm-button"
                    autoFocus
                    onClick={closeDialog}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    className={`adm-button ${
                      isDelete ? "is-danger" : "is-primary"
                    }`}
                    onClick={confirmAction}
                  >
                    {isDelete ? "Delete organizer" : statusAction}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </dialog>

      {/* NOTIFICATION */}

      {notification && (
        <div className="adm-toast" role="status">
          <ShieldCheck size={18} />
          <span>{notification}</span>

          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setNotification("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}