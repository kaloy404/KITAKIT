
import {
  motion,
  useReducedMotion,
} from "framer-motion";

import {
  ArrowUpRight,
  Sparkles,
} from "lucide-react";

export default function WelcomeBanner({
  onCreateEvent,
}) {
  const reduceMotion = useReducedMotion();

  return (
    <section className="org-welcome">

      <div
        className="org-welcome-decoration"
        aria-hidden="true"
      />

      <div className="org-welcome-content">

        <div className="org-welcome-tag">
          <Sparkles size={13} strokeWidth={1.7} />
          Your event workspace
        </div>

        <h2>
          Every event.
          <br />
          <em>Every milestone.</em>
        </h2>

        <p>
          From the first registration to the final
          recognition. Make every moment count.
        </p>

        <button
          type="button"
          className="org-cream-button"
          onClick={onCreateEvent}
        >
          Start planning
          <ArrowUpRight size={16} />
        </button>
      </div>

      <motion.img
        src="/hero-artwork.png"
        alt=""
        className="org-welcome-artwork"
        draggable={false}
        animate={
          reduceMotion
            ? {}
            : { y: [0, -7, 0] }
        }
        transition={{
          duration: 6,
          repeat: reduceMotion ? 0 : Infinity,
          ease: "easeInOut",
        }}
        onError={(event) => {
          event.currentTarget.hidden = true;
        }}
      />

      <span className="org-welcome-index">
        01 / EVENT MANAGEMENT
      </span>
    </section>
  );
}
