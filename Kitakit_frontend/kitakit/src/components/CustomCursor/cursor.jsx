
import { useEffect, useState } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useReducedMotion,
} from "framer-motion";

import "./cursor.css";

export default function CustomCursor() {
  const reduceMotion = useReducedMotion();

  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [isClicking, setIsClicking] = useState(false);

  // Cursor position
  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);

  // Smooth trailing animation
  const ringX = useSpring(mouseX, {
    stiffness: 220,
    damping: 25,
    mass: 0.5,
  });

  const ringY = useSpring(mouseY, {
    stiffness: 220,
    damping: 25,
    mass: 0.5,
  });

  // Enable only for devices with a precise pointer
  useEffect(() => {
    const media = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    );

    const updateDevice = () => {
      setEnabled(media.matches);
    };

    updateDevice();

    media.addEventListener("change", updateDevice);

    return () => {
      media.removeEventListener("change", updateDevice);
    };
  }, []);

  useEffect(() => {
    if (!enabled || reduceMotion) return;

    const handleMouseMove = (event) => {
      mouseX.set(event.clientX);
      mouseY.set(event.clientY);

      setVisible(true);

      const target = event.target;

      if (target instanceof Element) {
        const isInteractive = target.closest(
          'a, button, [role="button"], select, label, .cursor-hover'
        );

        setIsHovering(Boolean(isInteractive));

        const isTextField = target.closest(
          'input, textarea, [contenteditable="true"]'
        );

        document.documentElement.classList.toggle(
          "custom-cursor-text",
          Boolean(isTextField)
        );

        if (isTextField) {
          setVisible(false);
        }
      }
    };

    const handleMouseDown = () => {
      setIsClicking(true);
    };

    const handleMouseUp = () => {
      setIsClicking(false);
    };

    const handleMouseLeave = () => {
      setVisible(false);
      setIsClicking(false);
    };

    document.documentElement.classList.add(
      "custom-cursor-enabled"
    );

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("blur", handleMouseLeave);

    document.documentElement.addEventListener(
      "mouseleave",
      handleMouseLeave
    );

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("blur", handleMouseLeave);

      document.documentElement.removeEventListener(
        "mouseleave",
        handleMouseLeave
      );

      document.documentElement.classList.remove(
        "custom-cursor-enabled",
        "custom-cursor-text"
      );
    };
  }, [enabled, reduceMotion, mouseX, mouseY]);

  if (!enabled || reduceMotion) return null;

  return (
    <div className="custom-cursor-layer" aria-hidden="true">

      {/* Smooth trailing ring */}
      <motion.div
        className="cursor-ring-position"
        style={{
          x: ringX,
          y: ringY,
        }}
      >
        <motion.div
          className="cursor-ring"
          animate={{
            opacity: visible ? 1 : 0,

            scale: isClicking
              ? 0.65
              : isHovering
                ? 1.65
                : 1,

            backgroundColor: isHovering
              ? "rgba(255, 96, 35, 0.09)"
              : "rgba(255, 96, 35, 0)",
          }}
          transition={{
            type: "spring",
            stiffness: 350,
            damping: 24,
          }}
        />
      </motion.div>

      {/* Main cursor dot */}
      <motion.div
        className="cursor-dot-position"
        style={{
          x: mouseX,
          y: mouseY,
        }}
      >
        <motion.div
          className="cursor-dot"
          animate={{
            opacity: visible ? 1 : 0,
            scale: isClicking
              ? 0.65
              : isHovering
                ? 0.75
                : 1,
          }}
          transition={{
            duration: 0.18,
          }}
        />
      </motion.div>

    </div>
  );
}
