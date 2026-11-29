
import {
  useState,
  useEffect,
  useCallback,
} from "react";

import { Outlet } from "react-router-dom";

import {
  motion,
  AnimatePresence,
  useReducedMotion,
} from "framer-motion";

import { CheckCircle2, X } from "lucide-react";

import Sidebar from "./Components/Sidebar";
import Topbar from "./Components/Topbar";
import "./OrganizerTheme.css";

import { initialEvents } from "./Data/mockEvents";

import "@fontsource-variable/inter";
import "@fontsource/playfair-display/700-italic.css";

import "./OrganizerLayout.css";

export default function OrganizerLayout() {
  const reduceMotion = useReducedMotion();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState(null);

  const notify = useCallback((message) => {
    setToast({
      message,
      id: Date.now(),
    });
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => {
      setToast(null);
    }, 3500);

    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!mobileOpen) return;

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };

    const handleResize = () => {
      if (window.innerWidth > 900) {
        setMobileOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleResize);
    };
  }, [mobileOpen]);

  const handleFeature = (name) => {
    notify(`${name} is coming soon.`);
    setMobileOpen(false);
  };

  const handleCreateEvent = () => {
    notify("Event creation is coming soon.");
  };

  return (
    <div
      className={`org-dashboard ${
        collapsed ? "sidebar-collapsed" : ""
      }`}
    >
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggle={() => setCollapsed((value) => !value)}
        onClose={() => setMobileOpen(false)}
        onFeature={handleFeature}
      />

      <AnimatePresence>
        {mobileOpen && (
          <motion.button
            className="org-mobile-overlay"
            aria-label="Close navigation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      <div className="org-main">
        <Topbar
          search={search}
          onSearch={setSearch}
          onMobileMenu={() => setMobileOpen(true)}
          onFeature={handleFeature}
        />

        <motion.main
          className="org-content"
          initial={
            reduceMotion
              ? false
              : { opacity: 0, y: 10 }
          }
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reduceMotion ? 0 : 0.45,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <Outlet
            context={{
              events: initialEvents,
              search,
              setSearch,
              setToast: notify,
              onFeature: handleFeature,
              onCreateEvent: handleCreateEvent,
            }}
          />
        </motion.main>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="org-toast"
            role="status"
            initial={
              reduceMotion
                ? false
                : { opacity: 0, y: 20, scale: 0.96 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.25 }}
          >
            <div className="org-toast-icon">
              <CheckCircle2 size={19} />
            </div>

            <div className="org-toast-content">
              <strong>KITAKIT</strong>
              <span>{toast.message}</span>
            </div>

            <button
              type="button"
              className="org-icon-button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
            >
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
