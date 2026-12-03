import {
  NavLink,
  Link,
} from "react-router-dom";

import {
  LayoutDashboard,
  CalendarDays,
  UsersRound,
  CalendarClock,
  Ticket,
  ScanLine,
  Megaphone,
  ClipboardCheck,
  Award,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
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
        available: true,
        end: false,
      },
      {
        name: "Attendees",
        icon: UsersRound,
        path: "/organizer/attendees",
        available: true,
        end: false,
      },
      {
        name: "Schedules",
        icon: CalendarClock,
        path: "/organizer/schedules",
        available: true,
        end: false,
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
        available: true,
      },
      
      {
        name: "Event Promotion",
        icon: Megaphone,
        path: "/organizer/promotion",

        available: true,

        end: false,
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
        available: true,
      },
      {
        name: "Certificates",
        icon: Award,
        path: "/organizer/certificates",
        available: true,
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
// REUSABLE NAVIGATION ITEM
// ============================================================

function NavigationItem({
  item,
  onClose,
  onFeature,
}) {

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


  // ==========================================================
  // AVAILABLE NAVIGATION ROUTES
  //
  // NavLink automatically handles active states
  // based on the current application route.
  // ==========================================================

  if (item.available) {

    return (

      <NavLink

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


  // ==========================================================
  // FEATURES CURRENTLY UNDER DEVELOPMENT
  // ==========================================================

  return (

    <button

      type="button"

      className="org-nav-item"

      title={`${item.name} — coming soon`}

      aria-label={`${item.name}, coming soon`}

      onClick={() => {

        onFeature?.(item.name);

      }}

    >

      {content}

    </button>

  );

}


// ============================================================
// SIDEBAR BRAND
// ============================================================

function SidebarBrand({ onClose }) {

  return (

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

  );

}


// ============================================================
// SIDEBAR HEADER
// ============================================================

function SidebarHeader({
  collapsed,
  onToggle,
  onClose,
}) {

  const toggleLabel = collapsed
    ? "Expand sidebar"
    : "Collapse sidebar";

  return (

    <div className="org-sidebar-header">


      {/* KITAKIT BRAND */}

      <SidebarBrand onClose={onClose} />


      {/* DESKTOP SIDEBAR TOGGLE */}

      <button

        type="button"

        className="org-icon-button org-collapse"

        onClick={onToggle}

        title={toggleLabel}

        aria-label={toggleLabel}

        aria-expanded={!collapsed}

        aria-controls="organizer-sidebar"

      >

        {collapsed ? (

          <PanelLeftOpen
            size={18}
            strokeWidth={1.7}
            aria-hidden="true"
          />

        ) : (

          <PanelLeftClose
            size={18}
            strokeWidth={1.7}
            aria-hidden="true"
          />

        )}

      </button>


      {/* MOBILE SIDEBAR CLOSE */}

      <button

        type="button"

        className="org-icon-button org-mobile-close"

        aria-label="Close sidebar"

        onClick={onClose}

      >

        <X
          size={21}
          strokeWidth={1.8}
          aria-hidden="true"
        />

      </button>

    </div>

  );

}


// ============================================================
// MAIN SIDEBAR NAVIGATION
// ============================================================

function SidebarNavigation({
  onClose,
  onFeature,
}) {

  return (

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


          {group.items.map((item) => (

            <NavigationItem

              key={item.path}

              item={item}

              onClose={onClose}

              onFeature={onFeature}

            />

          ))}

        </div>

      ))}

    </nav>

  );

}


// ============================================================
// SIDEBAR BOTTOM NAVIGATION
// ============================================================

function SidebarBottom({
  onClose,
  onFeature,
}) {

  return (

    <div className="org-sidebar-bottom">


      {/* SETTINGS */}

      <NavigationItem

        item={settingsItem}

        onClose={onClose}

        onFeature={onFeature}

      />


      {/* WORKSPACE FOOTER */}

      <div className="org-sidebar-footer">

        <span>

          KITAKIT

        </span>

        <small>

          Workspace · v1.0

        </small>

      </div>

    </div>

  );

}


// ============================================================
// MAIN ORGANIZER SIDEBAR
// ============================================================

export default function Sidebar({

  collapsed = false,

  mobileOpen = false,

  onToggle,

  onClose,

  onFeature,

}) {

  const sidebarClassName = [

    "org-sidebar",

    collapsed && "is-collapsed",

    mobileOpen && "mobile-open",

  ]
    .filter(Boolean)
    .join(" ");


  // ==========================================================
  // COMPONENT RENDER
  // ==========================================================

  return (

    <aside

      id="organizer-sidebar"

      className={sidebarClassName}

      aria-label="Organizer workspace sidebar"

    >


      {/* ===================================================
          01 — BRAND AND NAVIGATION CONTROLS
      =================================================== */}

      <SidebarHeader

        collapsed={collapsed}

        onToggle={onToggle}

        onClose={onClose}

      />


      {/* ===================================================
          02 — PRIMARY NAVIGATION
      =================================================== */}

      <SidebarNavigation

        onClose={onClose}

        onFeature={onFeature}

      />


      {/* ===================================================
          03 — SETTINGS AND WORKSPACE FOOTER
      =================================================== */}

      <SidebarBottom

        onClose={onClose}

        onFeature={onFeature}

      />

    </aside>

  );

}