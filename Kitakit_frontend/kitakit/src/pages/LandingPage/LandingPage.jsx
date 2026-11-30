
import {
  motion,
  useReducedMotion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";

import {
  ArrowUpRight,
  Ticket,
} from "lucide-react";

import "@fontsource-variable/inter";
import "@fontsource-variable/inter/wght-italic.css";

import "@fontsource/playfair-display/700-italic.css";

import "./LandingPage.css";

// ============================================================
// ANIMATION CONFIGURATION
// ============================================================

const ease = [0.22, 1, 0.36, 1];

const containerVariants = {
  hidden: {},

  visible: {
    transition: {
      staggerChildren: 0.12,
      delayChildren: 0.15,
    },
  },
};

const itemVariants = {
  hidden: {
    opacity: 0,
    y: 28,
    filter: "blur(6px)",
  },

  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",

    transition: {
      duration: 0.85,
      ease,
    },
  },
};

// ============================================================
// LANDING PAGE
// ============================================================

export default function LandingPage() {
  const reduceMotion = useReducedMotion();

  return (
    <div className="kitakit-page">

      {/* =====================================================
          BACKGROUND LAYERS
      ===================================================== */}

      <div
        className="ambient-light"
        aria-hidden="true"
      />

      {/* =====================================================
          PREMIUM METALLIC FLOWING BACKGROUND

          Generated using SVG.
          No external background image required.
      ===================================================== */}

      <div
        className="kit-luxury-background"
        aria-hidden="true"
      >

        <div className="kit-ambient-glow" />

        <svg
          className="kit-flowing-waves"
          viewBox="0 0 1600 1000"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
          focusable="false"
        >

          <defs>

            {/* Metallic copper gradient */}

            <linearGradient
              id="kitCopperGradient"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="70%"
            >
              <stop
                offset="0%"
                stopColor="#23150e"
                stopOpacity="0.1"
              />

              <stop
                offset="25%"
                stopColor="#7c391b"
                stopOpacity="0.5"
              />

              <stop
                offset="43%"
                stopColor="#ff6023"
                stopOpacity="0.7"
              />

              <stop
                offset="53%"
                stopColor="#ffc99b"
                stopOpacity="0.95"
              />

              <stop
                offset="65%"
                stopColor="#b66b38"
                stopOpacity="0.6"
              />

              <stop
                offset="85%"
                stopColor="#50301d"
                stopOpacity="0.25"
              />

              <stop
                offset="100%"
                stopColor="#ff783d"
                stopOpacity="0.5"
              />

            </linearGradient>

            {/* Champagne edge lighting */}

            <linearGradient
              id="kitMetallicHighlight"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop
                offset="0%"
                stopColor="#ffffff"
                stopOpacity="0"
              />

              <stop
                offset="45%"
                stopColor="#ffe4c7"
                stopOpacity="0.8"
              />

              <stop
                offset="65%"
                stopColor="#ff9860"
                stopOpacity="0.4"
              />

              <stop
                offset="100%"
                stopColor="#ffffff"
                stopOpacity="0"
              />

            </linearGradient>

            {/* Soft cinematic glow */}

            <filter
              id="kitWaveGlow"
              x="-50%"
              y="-50%"
              width="200%"
              height="200%"
            >
              <feGaussianBlur stdDeviation="12" />
            </filter>

          </defs>

          {/* ===============================================
              UPPER FLOWING RIBBONS
          =============================================== */}

          <g className="kit-wave-upper">

            {/* Broad metallic lighting */}

            <path
              d="
                M -100 -200
                C 420 -100, 410 650, 1020 420
                S 1580 20, 1800 -180
              "
              stroke="url(#kitCopperGradient)"
              strokeWidth="32"
              opacity="0.35"
              filter="url(#kitWaveGlow)"
            />

            {/* Fine layered curves */}

            {Array.from(
              { length: 16 },
              (_, i) => (
                <path
                  key={`upper-${i}`}
                  d={`
                    M ${-220 + i * 28}
                      ${-220 + i * 11}

                    C ${300 + i * 18}
                      ${-100 + i * 9},

                      ${450 + i * 16}
                      ${680 - i * 13},

                      ${1000 + i * 15}
                      ${440 - i * 10}

                    S ${1570 + i * 12}
                      ${20 + i * 10},

                      1850
                      ${-200 + i * 18}
                  `}
                  stroke="url(#kitCopperGradient)"
                  strokeWidth={
                    i === 5
                      ? 2.8
                      : i % 3 === 0
                        ? 1.5
                        : 0.7
                  }
                  opacity={
                    i === 5
                      ? 0.95
                      : 0.13 + (i % 5) * 0.1
                  }
                />
              )
            )}

            {/* Fine illuminated edge */}

            <path
              d="
                M 50 -160
                C 470 20, 480 590, 1090 370
                S 1630 -30, 1800 -180
              "
              stroke="url(#kitMetallicHighlight)"
              strokeWidth="1.2"
              opacity="0.65"
            />

          </g>

          {/* ===============================================
              LOWER FLOWING RIBBONS
          =============================================== */}

          <g className="kit-wave-lower">

            {Array.from(
              { length: 10 },
              (_, i) => (
                <path
                  key={`lower-${i}`}
                  d={`
                    M -180
                      ${520 + i * 25}

                    C ${380 + i * 14}
                      ${930 + i * 10},

                      ${720 + i * 18}
                      ${940 - i * 12},

                      ${1110 + i * 15}
                      ${650 + i * 8}

                    S 1620
                      ${450 + i * 18},

                      1830
                      ${850 + i * 15}
                  `}
                  stroke="url(#kitCopperGradient)"
                  strokeWidth={
                    i === 3 ? 2.1 : 0.8
                  }
                  opacity={
                    i === 3
                      ? 0.7
                      : 0.12 + (i % 4) * 0.1
                  }
                />
              )
            )}

          </g>

        </svg>

        {/* Readability and cinematic lighting */}

        <div className="kit-background-overlay" />

        <div className="kit-background-vignette" />

        <div className="kit-background-fade" />

      </div>

      {/* Subtle background texture */}

      <div
        className="background-grain"
        aria-hidden="true"
      />

      {/* =====================================================
          MAIN PAGE CONTAINER
      ===================================================== */}

      <div className="page-container">

        {/* ===================================================
            NAVIGATION
        =================================================== */}

        <motion.header
          className="navbar"
          initial={
            reduceMotion
              ? false
              : { opacity: 0, y: -20 }
          }
          animate={{
            opacity: 1,
            y: 0,
          }}
          transition={{
            duration: reduceMotion ? 0 : 0.8,
            ease,
          }}
        >

          {/* Brand */}

          <a
            href="/"
            className="brand"
            aria-label="Kitakit home"
          >

            <div
              className="brand-symbol"
              aria-hidden="true"
            >
              <Ticket className="ticket-back" />

              <Ticket className="ticket-front" />
            </div>

            <span className="brand-name">
              KITAKIT
            </span>

          </a>

          {/* Navigation actions */}

          <nav
            className="nav-actions"
            aria-label="Main navigation"
          >

            <a
              href="/login"
              className="signin-link"
            >
              Sign In
            </a>

            <motion.a
              href="/register"
              className="signup-button"
              whileHover={
                reduceMotion ? {} : { y: -2 }
              }
              whileTap={
                reduceMotion ? {} : { scale: 0.96 }
              }
            >
              <span>Sign Up</span>

              <ArrowUpRight
                size={19}
                strokeWidth={2.2}
              />
            </motion.a>

          </nav>

        </motion.header>

        {/* ===================================================
            HERO SECTION
        =================================================== */}

        <main className="hero">

          {/* ===============================================
              LEFT HERO CONTENT
          =============================================== */}

          <motion.section
            className="hero-content"
            variants={containerVariants}
            initial={
              reduceMotion ? false : "hidden"
            }
            animate="visible"
            aria-labelledby="hero-heading"
          >

            <motion.p
              className="hero-eyebrow"
              variants={itemVariants}
            >
              Event management made simple
            </motion.p>

            <motion.h1
              className="hero-heading"
              id="hero-heading"
              variants={itemVariants}
            >

              <span className="heading-primary">
                From registration.
              </span>

              <span className="heading-accent">
                To recognition.
              </span>

            </motion.h1>

            <motion.p
              className="hero-description"
              variants={itemVariants}
            >
            <span>Manage registrations, issue digital passes,</span>
            <span>track attendance, and deliver</span>
            <span>certificates—all in one place.</span>
            </motion.p>

            {/* Primary action */}

            <motion.div
              className="hero-actions"
              variants={itemVariants}
            >

              <motion.a
                href="/register"
                className="get-started-button"
                whileHover={
                  reduceMotion ? {} : { y: -4 }
                }
                whileTap={
                  reduceMotion
                    ? {}
                    : { scale: 0.97 }
                }
              >

                <span>Get Started</span>

                <ArrowUpRight
                  size={27}
                  strokeWidth={2.2}
                />

              </motion.a>

              <p className="hero-footnote">
                One platform. Every step of your event.
              </p>

            </motion.div>

          </motion.section>

          {/* ===============================================
              RIGHT HERO ARTWORK
          =============================================== */}

          <motion.figure
            className="hero-visual"
            initial={
              reduceMotion
                ? false
                : {
                    opacity: 0,
                    scale: 0.94,
                    x: 35,
                  }
            }
            animate={{
              opacity: 1,
              scale: 1,
              x: 0,
            }}
            transition={{
              duration: reduceMotion ? 0 : 1.25,
              delay: reduceMotion ? 0 : 0.2,
              ease,
            }}
          >

            <div className="artwork-stage">

              <div
                className="artwork-glow"
                aria-hidden="true"
              />

              {/* Existing hero illustration */}

              <motion.img
                src="/hero-artwork.png"
                alt="Three-dimensional event calendar with an orange ticket ribbon, digital pass and confirmation checkmark"
                className="hero-artwork"
                draggable={false}
                fetchPriority="high"
                animate={
                  reduceMotion
                    ? { y: 0, rotate: 0 }
                    : {
                        y: [0, -10, 0],
                        rotate: [0, 0.35, 0],
                      }
                }
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : {
                        duration: 7,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }
                }
              />

              <div
                className="floor-glow"
                aria-hidden="true"
              />

            </div>

            {/* Artwork caption */}

            <motion.figcaption
              className="artwork-caption"
              initial={
                reduceMotion
                  ? false
                  : { opacity: 0, y: 10 }
              }
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                duration: reduceMotion ? 0 : 0.9,
                delay: reduceMotion ? 0 : 0.85,
              }}
            >
              Register. Check in. Get recognized.
            </motion.figcaption>

          </motion.figure>

        </main>

      </div>

    </div>
  );
}
