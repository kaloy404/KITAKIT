import {
  Ticket,
  LayoutDashboard,
  Users,
  CalendarDays, ShieldAlert, ClipboardList, Settings,
  PanelLeftOpen,
  PanelLeftClose,
} from "lucide-react";


import { ADMIN_NAVIGATION } from "../Data/adminData";

const NAV_ICONS = { LayoutDashboard, Users, CalendarDays, ShieldAlert, ClipboardList, Settings };

export default function AdminSidebar({
  section,
  navigateTo,
  sidebarCollapsed,
  setSidebarCollapsed,
  organizers,
  reports = [],
}) {
  return (
    <aside className="adm-sidebar">

      {/* BRAND & SIDEBAR CONTROL */}

      <div className="adm-sidebar-header">

        {/* STATIC BRAND IDENTITY */}

        <div className="adm-brand">
          <span
            className="adm-brand-symbol"
            aria-hidden="true"
          >
            <Ticket
              size={27}
              strokeWidth={1.6}
              className="adm-ticket-back"
            />

            <Ticket
              size={27}
              strokeWidth={1.8}
              className="adm-ticket-front"
            />
          </span>

          <span className="adm-brand-name">
            KITAKIT
          </span>
        </div>

        {/* COLLAPSE CONTROL */}

        <button
          type="button"
          className="adm-collapse-button"
          aria-label={
            sidebarCollapsed
              ? "Expand sidebar"
              : "Collapse sidebar"
          }
          aria-expanded={!sidebarCollapsed}
          aria-controls="adm-navigation"
          title={
            sidebarCollapsed
              ? "Expand sidebar"
              : "Collapse sidebar"
          }
          onClick={() =>
            setSidebarCollapsed((previous) => !previous)
          }
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen size={18} />
          ) : (
            <PanelLeftClose size={18} />
          )}
        </button>

      </div>

      <nav id="adm-navigation" aria-label="Admin navigation">
        {ADMIN_NAVIGATION.map(group => (
          <div className="adm-nav-group" key={group.label}>
            <div className="adm-sidebar-workspace"><p>{group.label}</p></div>
            {group.items.map(({ id, label, icon }) => {
              const Icon = NAV_ICONS[icon];
              return (
              <button key={id} type="button"
                className={section === id ? "is-active" : ""}
                aria-current={section === id ? "page" : undefined}
                aria-label={label} title={label}
                onClick={() => navigateTo(id)}>
                <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
                <span>{label}</span>
                {id === "organizers" && <small>{organizers.length}</small>}
                {id === "moderation" && reports.some(r => ["Pending", "Under review"].includes(r.status)) && <small>{reports.filter(r => ["Pending", "Under review"].includes(r.status)).length}</small>}
              </button>
            );})}
          </div>
        ))}
      </nav>

      {/* SIDEBAR BOTTOM */}

      <div className="adm-sidebar-bottom">

        {/* SIDEBAR FOOTER */}

        <div className="adm-sidebar-footer">
          <strong>KITAKIT</strong>
          <span>Admin workspace</span>
        </div>

      </div>

    </aside>
  );
}