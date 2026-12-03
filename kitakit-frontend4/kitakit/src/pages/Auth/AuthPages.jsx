import CountrySelect from "../../components/CountrySelect";
import { useId, useRef, useState } from "react";

import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Ticket,
  UserRound,
} from "lucide-react";

import "@fontsource-variable/inter";
import "@fontsource/playfair-display/700-italic.css";

import "./Auth.css";
import TicketLogo from "../../components/TicketLogo/TicketLogo";

/* Shared input component */

function Field({
  label,
  icon: Icon,
  password = false,
  hint,
  ...props
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="kit-auth-field">
      <label htmlFor={id}>{label}</label>

      <div className="kit-auth-input">
        <Icon size={18} aria-hidden="true" />

        <input
          {...props}
          id={id}
          type={
            password
              ? visible
                ? "text"
                : "password"
              : props.type || "text"
          }
          aria-describedby={
            hint ? `${id}-hint` : undefined
          }
        />

        {password && (
          <button
            type="button"
            className="kit-auth-reveal"
            aria-label={`${
              visible ? "Hide" : "Show"
            } ${label.toLowerCase()}`}
            aria-pressed={visible}
            disabled={props.disabled}
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? (
              <EyeOff size={18} />
            ) : (
              <Eye size={18} />
            )}
          </button>
        )}
      </div>

      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

/* Shared page layout and form */

function AuthPage({ mode, onAuthenticate }) {
  const signup = mode === "signup";

  const navigate = useNavigate();
  const location = useLocation();

  const lock = useRef(false);
  const errorRef = useRef(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();

    if (lock.current) return;

    setError("");

    const data = new FormData(event.currentTarget);

    const email = String(
      data.get("email") || ""
    ).trim();

    const password = String(data.get("password") || "");

    const fullName = String(
      data.get("fullName") || ""
    ).trim();

    const country = String(data.get("country") || "").trim();
    console.log("Selected country:", country);
    const organization = String(
      data.get("organization") || ""
    ).trim();

    lock.current = true;
    setBusy(true);

    try {
      if (!email || !password) {
        throw new Error("Enter your email and password.");
      }

      if (signup && !country) throw new Error("Select your country / territory.");

      if (signup && fullName.length < 2) {
        throw new Error("Enter your full name.");
      }

      if (signup && !organization) {
    throw new Error("Enter your organization or school.");
  }

      if (signup && password.length < 8) {
        throw new Error(
          "Use at least 8 characters for your password."
        );
      }

      if (
        signup &&
        password !== data.get("confirmPassword")
      ) {
        throw new Error("Your passwords do not match.");
      }

      if (typeof onAuthenticate !== "function") {
        throw new Error(
          signup
            ? "Account creation is not connected yet."
            : "Sign-in is not connected yet."
        );
      }

      const result = await onAuthenticate(
        signup
          ? { fullName, organization, country, email, password }
          : { email, password }
      );

      if (result?.success !== true) {
        throw new Error(
          result?.message ||
            "Unable to complete your request. Please try again."
        );
      }

      if (signup) {
        navigate("/login", {
          replace: true,
          state: {
            email,
            notice:
              result.message ||
              "Registration completed. Sign in when your account is ready.",
          },
        });
      } else {
        // The administrator's account opens the admin workspace.
        navigate(result.redirectTo || "/organizer", { replace: true });
      }
    } catch (caught) {
      setError(
        caught.message ||
          "Something went wrong. Please try again."
      );

      requestAnimationFrame(() => {
        errorRef.current?.focus();
      });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="kit-auth-page">
      <header className="kit-auth-header">
        <Link
          to="/"
          className="kit-auth-brand"
          aria-label="KITAKIT home"
        >
          <TicketLogo size={40} />
          <span>KITAKIT</span>
        </Link>

        <Link to="/" className="kit-auth-back">
          <ArrowLeft size={16} />
          Back to home
        </Link>
      </header>

      <main className="kit-auth-layout">
        {/* Branding and existing artwork */}

        <aside
          className="kit-auth-story"
          aria-label="About KITAKIT"
        >
          <h2>
            Every detail.
            <br />
            <em>Every guest.</em>
          </h2>

          <p>
            One place to plan your events, welcome
            participants, and recognize every moment.
          </p>

          <img
            src="/hero-artwork.png"
            alt=""
            className="kit-auth-art"
          />

          <div className="kit-auth-caption">
            <span>Register.</span>
            <span>Check in.</span>
            <span>Get recognized.</span>
          </div>
        </aside>

        {/* Authentication form */}

        <section
          className="kit-auth-panel"
          aria-labelledby="auth-title"
        >
          <div className="kit-auth-panel-heading">
            <div className="kit-auth-symbol">
              <Ticket size={24} />
            </div>

            <h1 id="auth-title">
              {signup
                ? "Create your account."
                : "Welcome back."}
            </h1>

            <p>
              {signup
                ? "Your next event starts with an organizer account."
                : "Sign in to your organizer workspace."}
            </p>
          </div>

          {!signup && location.state?.notice && (
            <p className="kit-auth-notice" role="status">
              {location.state.notice}
            </p>
          )}

          <form
            className="kit-auth-form"
            onSubmit={submit}
            aria-busy={busy}
          >
            {signup && (
              <>
                <Field
                  label="Full name"
                  icon={UserRound}
                  name="fullName"
                  autoComplete="name"
                  placeholder="Your full name"
                  required
                  minLength={2}
                  maxLength={100}
                  disabled={busy}
                />

                <Field
  label="Organization / school"
  icon={Building2}
  name="organization"
  autoComplete="organization"
  placeholder="Organization or school"
  required
  maxLength={120}
  disabled={busy}
/>
                <CountrySelect disabled={busy} />
              </>
            )}

            <Field
              label="Email address"
              icon={Mail}
              name="email"
              type="email"
              autoComplete={signup ? "email" : "username"}
              defaultValue={
                !signup ? location.state?.email || "" : ""
              }
              placeholder="you@example.com"
              required
              maxLength={254}
              spellCheck={false}
              autoCapitalize="none"
              disabled={busy}
            />

            <Field
              label="Password"
              icon={LockKeyhole}
              name="password"
              password
              autoComplete={
                signup ? "new-password" : "current-password"
              }
              placeholder={
                signup
                  ? "Create a password"
                  : "Enter your password"
              }
              hint={
                signup
                  ? "Use at least 8 characters."
                  : undefined
              }
              required
              minLength={signup ? 8 : undefined}
              disabled={busy}
            />

            {signup && (
              <Field
                label="Confirm password"
                icon={LockKeyhole}
                name="confirmPassword"
                password
                autoComplete="new-password"
                placeholder="Re-enter your password"
                required
                minLength={8}
                disabled={busy}
              />
            )}

            {error && (
              <p
                ref={errorRef}
                tabIndex={-1}
                className="kit-auth-error"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              className="kit-auth-submit"
              type="submit"
              disabled={busy}
            >
              {busy ? (
                <>
                  <LoaderCircle
                    size={19}
                    className="kit-auth-spinner"
                  />
                  Please wait…
                </>
              ) : (
                <>
                  {signup ? "Create account" : "Sign in"}
                  <ArrowUpRight size={19} />
                </>
              )}
            </button>
          </form>

          <p className="kit-auth-switch">
            {signup
              ? "Already have an account?"
              : "New to KITAKIT?"}{" "}
            <Link to={signup ? "/login" : "/register"}>
              {signup ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </section>
      </main>

      <footer className="kit-auth-footer">
        KITAKIT · From registration to recognition.
      </footer>
    </div>
  );
}

export function LoginPage({ onSignIn }) {
  return (
    <AuthPage
      mode="login"
      onAuthenticate={onSignIn}
    />
  );
}

export function RegisterPage({ onSignUp }) {
  return (
    <AuthPage
      mode="signup"
      onAuthenticate={onSignUp}
    />
  );
}