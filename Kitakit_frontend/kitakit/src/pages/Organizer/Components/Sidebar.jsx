
import { NavLink, Link } from "react-router-dom";

import {
  LayoutDashboard,
  CalendarDays,
  UsersRound,
  CalendarClock,
  Ticket,
  ScanLine,
  Bell,
  ClipboardCheck,
  Award,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowUpRight,
  X,
} from "lucide-react";

import "./Sidebar.css";

// ============================================================
// ORGANIZER NAVIGATION
// ============================================================

const navigation = [
  {
    title: "Workspace",
    items: [
      {
        name: "Dashboard",
        icon: LayoutDashboard,
        path: "/organizer",
        available: true,
        end: true,
      },
      {
        name: "Events",
        icon: CalendarDays,
        path: "/organizer/events",
        available: false,
      },
      {
        name: "Attendees",
        icon: UsersRound,
        path: "/organizer/attendees",
        available: false,
      },
      {
        name: "Schedules",
        icon: CalendarClock,
        path: "/organizer/schedules",
        available: false,
      },
    ],
  },

  {
    title: "Event Operations",
    items: [
      {
        name: "Attendance",
        icon: ScanLine,
        path: "/organizer/attendance",
        available: false,
      },
      {
        name: "Notifications",
        icon: Bell,
        path: "/organizer/notifications",
        available: false,
      },
    ],
  },

  {
    title: "Post-Event",
    items: [
      {
        name: "Evaluations",
        icon: ClipboardCheck,
        path: "/organizer/evaluations",
        available: false,
      },
      {
        name: "Certificates",
        icon: Award,
        path: "/organizer/certificates",
        available: false,
      },
    ],
  },
];

// ============================================================
// SETTINGS NAVIGATION
// ============================================================

const settingsItem = {
  name: "Settings",
  icon: Settings,
  path: "/organizer/settings",
  available: false,
};

// ============================================================
// SIDEBAR COMPONENT
// ============================================================

export default function Sidebar({
  collapsed,
  mobileOpen,
  onToggle,
  onClose,
  onFeature,
}) {
  // ==========================================================
  // RENDER NAVIGATION ITEM
  // ==========================================================

  const renderItem = (item) => {
    const Icon = item.icon;

    const content = (
      <>
        <Icon
          size={19}
          strokeWidth={1.65}
          aria-hidden="true"
        />

        <span className="org-nav-label">
          {item.name}
        </span>
      </>
    );

    // Available navigation pages

    if (item.available) {
      return (
        <NavLink
          key={item.name}
          to={item.path}
          end={item.end ?? false}
          title={item.name}
          aria-label={item.name}
          onClick={onClose}
          className={({ isActive }) =>
            `org-nav-item ${
              isActive ? "is-active" : ""
            }`
          }
        >
          {content}
        </NavLink>
      );
    }

    // Pages currently under development

    return (
      <button
        type="button"
        key={item.name}
        className="org-nav-item"
        title={`${item.name} — coming soon`}
        aria-label={`${item.name}, coming soon`}
        onClick={() => onFeature?.(item.name)}
      >
        {content}
      </button>
    );
  };

  // ==========================================================
  // SIDEBAR LAYOUT
  // ==========================================================

  return (
    <aside
      id="organizer-sidebar"
      className={`org-sidebar ${
        collapsed ? "is-collapsed" : ""
      } ${mobileOpen ? "mobile-open" : ""}`}
    >

      {/* ===================================================
          BRAND AND SIDEBAR CONTROLS
      =================================================== */}

      <div className="org-sidebar-header">

        <Link
          to="/organizer"
          className="org-brand"
          aria-label="KITAKIT dashboard"
          onClick={onClose}
        >
          <div className="org-brand-icon">

            <Ticket
              size={27}
              strokeWidth={1.6}
              className="org-ticket-back"
              aria-hidden="true"
            />

            <Ticket
              size={27}
              strokeWidth={1.8}
              className="org-ticket-front"
              aria-hidden="true"
            />

          </div>

          <span className="org-brand-text">
            KITAKIT
          </span>
        </Link>

        {/* DESKTOP SIDEBAR TOGGLE */}

        <button
          type="button"
          className="org-icon-button org-collapse"
          onClick={onToggle}
          title={
            collapsed
              ? "Expand sidebar"
              : "Collapse sidebar"
          }
          aria-label={
            collapsed
              ? "Expand sidebar"
              : "Collapse sidebar"
          }
          aria-expanded={!collapsed}
          aria-controls="organizer-sidebar"
        >
          {collapsed ? (
            <PanelLeftOpen size={18} />
          ) : (
            <PanelLeftClose size={18} />
          )}
        </button>

        {/* MOBILE SIDEBAR CLOSE */}

        <button
          type="button"
          className="org-icon-button org-mobile-close"
          aria-label="Close sidebar"
          onClick={onClose}
        >
          <X size={21} />
        </button>

      </div>

      {/* ===================================================
          MAIN NAVIGATION
      =================================================== */}

      <nav
        className="org-navigation"
        aria-label="Organizer navigation"
      >

        {navigation.map((group) => (
          <div
            key={group.title}
            className="org-nav-group"
          >

            <p className="org-nav-heading">
              {group.title}
            </p>

            {group.items.map(renderItem)}

          </div>
        ))}

      </nav>

      {/* ===================================================
          BOTTOM NAVIGATION
      =================================================== */}

      <div className="org-sidebar-bottom">

        {/* SETTINGS */}

        {renderItem(settingsItem)}

        {/* BACK TO PUBLIC HOMEPAGE */}

       

        {/* SIDEBAR FOOTER */}

        <div className="org-sidebar-footer">
          <span>KITAKIT</span>
          <small>Workspace · v1.0</small>
        </div>

      </div>

    </aside>
  );
}
