
import {
  motion,
  useReducedMotion,
} from "framer-motion";

export default function MetricCard({
  label,
  value,
  icon: Icon,
  caption,
  index = 0,
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.article
      className="org-metric"
      initial={
        reduceMotion
          ? false
          : { opacity: 0, y: 12 }
      }
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        duration: reduceMotion ? 0 : 0.45,
        delay: reduceMotion ? 0 : index * 0.07,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <div className="org-metric-top">
        <span>{label}</span>

        <div className="org-metric-icon">
          <Icon size={18} strokeWidth={1.7} />
        </div>
      </div>

      <strong className="org-metric-value">
        {value}
      </strong>

      <div className="org-metric-caption">
        <span className="org-metric-dot" />

        {caption}
      </div>
    </motion.article>
  );
}
