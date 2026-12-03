import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, hasSession } from "../../lib/api";
import "./FacebookConnection.css";

const EMPTY = {
  connected: false,
  page: null,
  pages: [],
};

export default function FacebookConnection() {
  const [connection, setConnection] = useState(EMPTY);
  const [selectedPage, setSelectedPage] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Capture once so URL cleanup and StrictMode don't lose the callback.
  const [callback] = useState(() => {
    const params = new URLSearchParams(window.location.search);

    return {
      code: params.get("code"),
      state: params.get("state"),
      error: params.get("error"),
    };
  });

  const initialRequest = useRef(null);

  useEffect(() => {
    let active = true;

    if (!initialRequest.current) {
      initialRequest.current = (async () => {
        if (!hasSession()) {
          throw new Error(
            "Sign in to KITAKIT first, then connect Facebook again."
          );
        }

        if (callback.error) {
          throw new Error(
            "Facebook authorization was cancelled or declined."
          );
        }

        if (callback.code || callback.state) {
          if (!callback.code || !callback.state) {
            throw new Error(
              "The Facebook callback is incomplete. Connect again."
            );
          }

          return apiRequest("/organizer/facebook/exchange", {
            method: "POST",
            auth: true,
            body: {
              code: callback.code,
              state: callback.state,
            },
          });
        }

        return apiRequest("/organizer/facebook", {
          auth: true,
        });
      })();
    }

    initialRequest.current
      .then((data) => {
        if (!active) return;

        setConnection(data);
        setSelectedPage(data.pages?.[0]?.id || "");
      })
      .catch((caught) => {
        if (active) setError(caught.message);
      })
      .finally(() => {
        if (!active) return;

        if (callback.code || callback.state || callback.error) {
          window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname
          );
        }

        setBusy(false);
      });

    return () => {
      active = false;
    };
  }, [callback]);

  async function connect() {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const result = await apiRequest(
        "/organizer/facebook/connect",
        {
          method: "POST",
          auth: true,
          body: {},
        }
      );

      const destination = new URL(result.url);

      if (
        destination.protocol !== "https:" ||
        destination.hostname !== "www.facebook.com"
      ) {
        throw new Error(
          "The server returned an invalid Facebook login address."
        );
      }

      window.location.assign(destination.href);
    } catch (caught) {
      setError(caught.message);
      setBusy(false);
    }
  }

  async function savePage(event) {
    event.preventDefault();
    if (!selectedPage || busy) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const result = await apiRequest(
        "/organizer/facebook/page",
        {
          method: "POST",
          auth: true,
          body: { pageId: selectedPage },
        }
      );

      setConnection(result);
      setSelectedPage("");
      setNotice("Your Facebook Page is connected.");
    } catch (caught) {
      setError(caught.message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await apiRequest("/organizer/facebook", {
        method: "DELETE",
        auth: true,
      });

      setConnection(EMPTY);
      setSelectedPage("");
      setNotice("Facebook Page disconnected from KITAKIT.");
    } catch (caught) {
      setError(caught.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="fb-connect">
      <section
        className="fb-connect__card"
        aria-busy={busy}
      >
        <span className="fb-connect__eyebrow">
          KITAKIT · EVENT PROMOTION
        </span>

        <h1>Connect your Facebook Page</h1>

        <p className="fb-connect__description">
          Choose the Page you want to use for your event
          announcements.
        </p>

        {error && (
          <div className="fb-connect__message" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div className="fb-connect__message" role="status">
            {notice}
          </div>
        )}

        {busy && <p role="status">Please wait…</p>}

        {connection.connected && (
          <div className="fb-connect__page">
            <span>Connected Page</span>
            <strong>{connection.page.name}</strong>
            <small>Page ID: {connection.page.id}</small>
          </div>
        )}

        {connection.pages.length > 0 && (
          <form onSubmit={savePage}>
            <label htmlFor="facebook-page">
              Select your Facebook Page
            </label>

            <select
              id="facebook-page"
              value={selectedPage}
              onChange={(event) =>
                setSelectedPage(event.target.value)
              }
              disabled={busy}
              required
            >
              <option value="">Choose a Page</option>

              {connection.pages.map((page) => (
                <option key={page.id} value={page.id}>
                  {page.name}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={busy || !selectedPage}
            >
              Connect selected Page
            </button>
          </form>
        )}

        <div className="fb-connect__actions">
          <button
            type="button"
            onClick={connect}
            disabled={busy}
          >
            {connection.connected
              ? "Change Facebook Page"
              : "Continue with Facebook"}
          </button>

          {connection.connected && (
            <button
              type="button"
              className="fb-connect__secondary"
              onClick={disconnect}
              disabled={busy}
            >
              Disconnect
            </button>
          )}
        </div>

        <Link to="/organizer/promotion">
          Back to event promotion →
        </Link>

        {!hasSession() && (
          <Link to="/login">Sign in to KITAKIT</Link>
        )}
      </section>
    </main>
  );
}