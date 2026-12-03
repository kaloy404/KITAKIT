import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Download } from "lucide-react";

import { participantQrValue } from "./attendanceStore";
import "./EventPass.css";

const clamp = (value, min, max) =>
  Math.min(max, Math.max(min, value));

function number(value, fallback) {
  const result = Number(value ?? fallback);
  return Number.isFinite(result) ? result : fallback;
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();

    if (/^https?:/i.test(source)) {
      image.crossOrigin = "anonymous";
    }

    image.onload = () => resolve(image);

    image.onerror = () =>
      reject(
        new Error("The pass template could not be loaded.")
      );

    image.src = source;
  });
}

function qrBlob(element) {
  const svg = element?.querySelector("svg");

  if (!svg) {
    throw new Error("The attendance QR is not ready.");
  }

  return new Blob(
    [new XMLSerializer().serializeToString(svg)],
    { type: "image/svg+xml;charset=utf-8" }
  );
}

export default function EventPass({ event, participant }) {
  const canvasRef = useRef(null);
  const qrRef = useRef(null);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [downloading, setDownloading] = useState(false);

  const template = event.digitalPass?.template || "";
  const label = event.digitalPass?.label || "Event pass";

  const name = participant.fullName;
  const qrValue = participantQrValue(participant);

  const namePosition = event.digitalPass?.namePosition;
  const qrPosition = event.digitalPass?.qrPosition;

  const nx = number(namePosition?.x, 50);
  const ny = number(namePosition?.y, 42);
  const ns = clamp(number(namePosition?.size, 5), 3, 10);

  const qx = number(qrPosition?.x, 50);
  const qy = number(qrPosition?.y, 72);
  const qs = clamp(number(qrPosition?.size, 27), 15, 50);

  useEffect(() => {
    let cancelled = false;

    setReady(false);
    setError("");

    if (!template) return;

    async function draw() {
      let qrUrl;

      try {
        qrUrl = URL.createObjectURL(qrBlob(qrRef.current));

        const [background, qrImage] = await Promise.all([
          loadImage(template),
          loadImage(qrUrl),
          document.fonts?.ready || Promise.resolve(),
        ]);

        if (cancelled) return;

        const canvas = canvasRef.current;

        // Preserve the template's original aspect ratio.
        const scale =
          1600 /
          Math.max(
            background.naturalWidth,
            background.naturalHeight
          );

        const width = Math.max(
          1,
          Math.round(background.naturalWidth * scale)
        );

        const height = Math.max(
          1,
          Math.round(background.naturalHeight * scale)
        );

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");

        if (!ctx) {
          throw new Error(
            "Your browser could not render the event pass."
          );
        }

        // Uploaded template.
        ctx.drawImage(background, 0, 0, width, height);

        // Participant name.
        // The editor stores font size as a percentage of width.
        let fontSize = (width * ns) / 100;

        const font = (size) =>
          `700 ${size}px "Inter Variable", Inter, Arial, sans-serif`;

        ctx.font = font(fontSize);

        // Reduce very long names so they remain inside the pass.
        const measured = ctx.measureText(name).width;

        if (measured > width * 0.9) {
          fontSize *= (width * 0.9) / measured;
        }

        ctx.font = font(fontSize);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#171717";
        ctx.shadowColor = "rgba(255,255,255,0.8)";
        ctx.shadowBlur = width * 0.01;

        const halfName =
          ctx.measureText(name).width / 2 + width * 0.02;

        ctx.fillText(
          name,
          clamp(
            (width * nx) / 100,
            halfName,
            width - halfName
          ),
          clamp(
            (height * ny) / 100,
            fontSize,
            height - fontSize
          )
        );

        ctx.shadowBlur = 0;

        // Actual scannable attendance QR.
        const qrSize = Math.min(
          (width * qs) / 100,
          height
        );

        const left = clamp(
          (width * qx) / 100 - qrSize / 2,
          0,
          width - qrSize
        );

        const top = clamp(
          (height * qy) / 100 - qrSize / 2,
          0,
          height - qrSize
        );

        ctx.drawImage(
          qrImage,
          left,
          top,
          qrSize,
          qrSize
        );

        setReady(true);
      } catch (caught) {
        if (!cancelled) {
          setError(
            caught.message || "Unable to render the event pass."
          );
        }
      } finally {
        if (qrUrl) URL.revokeObjectURL(qrUrl);
      }
    }

    void draw();

    return () => {
      cancelled = true;
    };
  }, [template, name, qrValue, nx, ny, ns, qx, qy, qs]);

  async function download() {
    setDownloading(true);
    setDownloadError("");

    try {
      const blob = ready
        ? await new Promise((resolve, reject) => {
            canvasRef.current.toBlob((result) => {
              if (result) {
                resolve(result);
              } else {
                reject(
                  new Error("Could not export the event pass.")
                );
              }
            }, "image/png");
          })
        : qrBlob(qrRef.current);

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        `kitakit-pass-${participant.id.slice(0, 8)}.` +
        (ready ? "png" : "svg");

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (caught) {
      setDownloadError(
        caught.message || "Unable to download the pass."
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="kit-event-pass">
      <canvas
        ref={canvasRef}
        hidden={!ready}
        role="img"
        aria-label={`${label} for ${name}, ${event.title}. Includes an attendance QR.`}
      />

      {/* Used to draw the QR, and as a fallback. */}
      <div
        ref={qrRef}
        hidden={Boolean(template) && !error}
      >
        <div className="ka-qr">
          <QRCodeSVG
            value={qrValue}
            size={240}
            level="M"
            marginSize={4}
            title={`Attendance QR for ${name}`}
          />
        </div>
      </div>

      {!template && (
        <p className="ka-muted">
          No pass template was saved for this event.
          You can download your attendance QR.
        </p>
      )}

      {template && !ready && !error && (
        <p className="ka-muted" role="status">
          Preparing your event pass…
        </p>
      )}

      {error && (
        <p className="ka-alert" role="alert">
          {error} You can still download your attendance QR.
        </p>
      )}

      {downloadError && (
        <p className="ka-alert" role="alert">
          {downloadError}
        </p>
      )}

      <button
        type="button"
        className="ka-button ka-button--primary"
        disabled={
          downloading ||
          Boolean(template && !ready && !error)
        }
        onClick={download}
      >
        <Download size={17} />

        {downloading
          ? "Downloading…"
          : ready
            ? "Download event pass"
            : "Download attendance QR"}
      </button>
    </div>
  );
}