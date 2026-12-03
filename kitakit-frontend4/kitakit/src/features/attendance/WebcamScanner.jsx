import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { Html5Qrcode } from "html5-qrcode";

async function release(session) {
  if (!session.scanner) return;

  if (session.scanner.isScanning) {
    await session.scanner.stop();
  }

  session.scanner.clear();
  session.scanner = null;
}

export default function WebcamScanner({ onScan }) {
  const readerId = `webcam-${useId().replace(
    /[^a-zA-Z0-9_-]/g,
    ""
  )}`;

  const sessionRef = useRef(null);
  const callbackRef = useRef(onScan);

  const [cameras, setCameras] = useState([]);
  const [cameraId, setCameraId] = useState("");
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    callbackRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    const session = {
      active: true,
      busy: false,
      accepting: true,
      scanner: null,
      task: Promise.resolve(),
    };

    sessionRef.current = session;

    return () => {
      session.active = false;

      // Release the webcam when leaving the kiosk,
      // even if camera startup is still pending.
      void session.task
        .then(() => release(session))
        .catch(console.error);
    };
  }, []);

  function run(operation) {
    const session = sessionRef.current;

    if (!session?.active || session.busy) return;

    session.busy = true;
    setBusy(true);
    setError("");

    session.task = Promise.resolve()
      .then(() => session.active && operation(session))
      .catch((caught) => {
        if (session.active) {
          setError(caught?.message || String(caught));
        }
      })
      .finally(() => {
        session.busy = false;

        if (session.active) {
          setBusy(false);
        }
      });
  }

  function findCameras() {
    run(async (session) => {
      if (
        !window.isSecureContext ||
        !navigator.mediaDevices
      ) {
        throw new Error(
          "Open the kiosk on localhost or HTTPS to use the camera."
        );
      }

      const devices = await Html5Qrcode.getCameras();

      if (!session.active) return;

      if (!devices.length) {
        throw new Error(
          "No webcam found. Check its connection."
        );
      }

      setCameras(devices);
      setCameraId(devices[0].id);
    });
  }

  function startCamera() {
    run(async (session) => {
      if (!cameraId) return;

      const scanner = new Html5Qrcode(readerId);

      session.scanner = scanner;
      session.accepting = true;

      try {
        await scanner.start(
          cameraId,
          {
            fps: 10,

            qrbox: (width, height) => {
              const size = Math.floor(
                Math.min(width, height) * 0.7
              );

              return {
                width: size,
                height: size,
              };
            },
          },

          // Successfully decoded a QR.
          (text) => {
            if (
              !session.active ||
              !session.accepting
            ) {
              return;
            }

            // Accept one scan until the operator
            // presses "Scan next participant".
            session.accepting = false;
            setScanned(true);

            callbackRef.current(text);
          },

          // Frames without a readable QR are normal.
          () => {}
        );

        if (session.active) {
          setRunning(true);
          setScanned(!session.accepting);
        }
      } catch (caught) {
        await release(session);
        throw caught;
      }
    });
  }

  function stopCamera() {
    run(async (session) => {
      session.accepting = false;

      await release(session);

      if (session.active) {
        setRunning(false);
        setScanned(false);
      }
    });
  }

  return (
    <section
      className="ka-form"
      aria-label="Webcam QR scanner"
    >
      <button
        type="button"
        className="ka-button"
        disabled={busy || running}
        onClick={findCameras}
      >
        Find webcams
      </button>

      {cameras.length > 0 && (
        <label className="ka-field">
          Webcam

          <select
            value={cameraId}
            disabled={busy || running}
            onChange={(event) =>
              setCameraId(event.target.value)
            }
          >
            {cameras.map((camera, index) => (
              <option key={camera.id} value={camera.id}>
                {camera.label || `Camera ${index + 1}`}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="ka-actions">
        <button
          type="button"
          className="ka-button ka-button--primary"
          disabled={busy || running || !cameraId}
          onClick={startCamera}
        >
          Start webcam
        </button>

        <button
          type="button"
          className="ka-button"
          disabled={busy || !running}
          onClick={stopCamera}
        >
          Stop webcam
        </button>
      </div>

      {/* The library places the webcam preview here. */}
      <div
        id={readerId}
        style={{
          width: "100%",
          minHeight: 220,
        }}
      />

      {busy && (
        <p className="ka-muted" role="status">
          Connecting to webcam…
        </p>
      )}

      {error && (
        <p className="ka-alert" role="alert">
          {error}
        </p>
      )}

      {running && scanned && (
        <div className="ka-form">
          <p className="ka-muted">
            Remove the current QR before scanning the
            next participant.
          </p>

          <button
            type="button"
            className="ka-button"
            disabled={busy}
            onClick={() => {
              sessionRef.current.accepting = true;
              setScanned(false);
            }}
          >
            Scan next participant
          </button>
        </div>
      )}
    </section>
  );
}