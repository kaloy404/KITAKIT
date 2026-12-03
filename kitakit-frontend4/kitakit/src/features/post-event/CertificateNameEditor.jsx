import { useEffect, useRef, useState } from "react";
import { Award, Move, RotateCcw, Type } from "lucide-react";
import "../post-event/CertificateNameEditor.css";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const integer = (value) => Math.round(Number(value) || 0);

export default function CertificateNameEditor({ file, templateUrl, settings, onChange, disabled = false }) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const [local, setLocal] = useState(null);
  const [loaded, setLoaded] = useState("");
  const [failed, setFailed] = useState("");

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLocal({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const source = file ? (local?.file === file ? local.url : "") : templateUrl;
  const width = Number(settings.image_width) || 0;
  const height = Number(settings.image_height) || 0;
  const x = clamp(integer(settings.name_x), 0, width);
  const y = clamp(integer(settings.name_y), 0, height);
  const size = clamp(integer(settings.name_font_size) || 64, 1, 500);
  const align = settings.name_align || "center";
  const ready = Boolean(source && width && height && loaded === source && failed !== source);
  const xPercent = width ? x / width * 100 : 50;
  const yPercent = height ? y / height * 100 : 50;

  function moveTo(nextX, nextY) {
    if (disabled || !ready) return;
    onChange({
      name_x: clamp(integer(nextX), 0, width),
      name_y: clamp(integer(nextY), 0, height),
    });
  }

  function beginDrag(event) {
    if (disabled || !ready || event.button !== 0) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect?.height) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x, y, rect };
  }

  function moveDrag(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    moveTo(drag.x + (event.clientX - drag.startX) / drag.rect.width * width,
      drag.y + (event.clientY - drag.startY) / drag.rect.height * height);
  }

  function stopDrag() { dragRef.current = null; }

  function keyboardMove(event) {
    const step = event.shiftKey ? 10 : 1;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    moveTo(x + delta[0], y + delta[1]);
  }

  return (
    <section className="pe-card pce-editor">
      <div className="pce-heading">
        <div><h2>Certificate layout</h2><p>Place the dynamic participant name on your own template.</p></div>
        <span className="pce-tag"><Move size={14} /> Drag to position</span>
      </div>
      {!source || !width || !height ? (
        <div className="pce-placeholder">
          <div className="pce-icon"><Award size={30} strokeWidth={1.5} /></div>
          <h3>{file ? "Loading template…" : "No template uploaded"}</h3>
          <p>Upload a PNG or JPG certificate to begin placing participant names.</p>
        </div>
      ) : failed === source ? (
        <div className="pce-placeholder" role="alert"><h3>Template could not load</h3><p>Refresh this page or select another image.</p></div>
      ) : (
        <>
          <div ref={canvasRef} className="pce-canvas" style={{ aspectRatio: `${width} / ${height}` }}>
            <img key={source} src={source} alt="Uploaded certificate template" draggable={false}
              onLoad={() => setLoaded(source)} onError={() => setFailed(source)} />
            {ready && <button type="button" className="pce-name" disabled={disabled}
              style={{ left: `${xPercent}%`, top: `${yPercent}%`, fontSize: `${size / width * 100}cqw`, color: settings.name_font_color || "#201d1a",
                transform: `translate(${align === "left" ? "0%" : align === "right" ? "-100%" : "-50%"}, -50%)` }}
              aria-label="Position participant name. Use arrow keys to move."
              onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag} onKeyDown={keyboardMove}>
              Juan Dela Cruz
            </button>}
          </div>
          <div className="pce-caption"><Type size={14} /> Sample name only. Actual participant names are inserted during issuance.</div>
          <fieldset disabled={disabled || !ready} className="pce-controls">
            <h3>Position and size</h3>
            <label className="pce-range"><span>Horizontal position <strong>{xPercent.toFixed(1)}%</strong></span>
              <input type="range" min="0" max="100" step="0.1" value={xPercent} onChange={(e) => moveTo(width * Number(e.target.value) / 100, y)} />
            </label>
            <label className="pce-range"><span>Vertical position <strong>{yPercent.toFixed(1)}%</strong></span>
              <input type="range" min="0" max="100" step="0.1" value={yPercent} onChange={(e) => moveTo(x, height * Number(e.target.value) / 100)} />
            </label>
            <label className="pce-range"><span>Font size <strong>{size} px</strong></span>
              <input type="range" min="1" max="500" step="1" value={size} onChange={(e) => onChange({ name_font_size: Number(e.target.value) })} />
            </label>
            <div className="pce-properties">
              <label className="pe-field">Name color<input type="color" value={settings.name_font_color || "#201d1a"} onChange={(e) => onChange({ name_font_color: e.target.value })} /></label>
              <label className="pe-field">Alignment<select value={align} onChange={(e) => onChange({ name_align: e.target.value })}><option value="center">Center</option><option value="left">Left</option><option value="right">Right</option></select></label>
            </div>
            <button type="button" className="pe-button" onClick={() => onChange({ name_x: Math.round(width / 2), name_y: Math.round(height / 2), name_font_size: clamp(Math.round(width * .045), 1, 500), name_align: "center" })}><RotateCcw size={15} /> Reset position</button>
          </fieldset>
        </>
      )}
    </section>
  );
}
