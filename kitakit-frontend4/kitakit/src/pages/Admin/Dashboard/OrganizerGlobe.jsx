import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { geoOrthographic, geoPath, geoGraticule10, geoDistance } from "d3-geo";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import profileCountries from "../../../data/countries.json";
const COUNTRY_LOCATIONS = Object.fromEntries(profileCountries.map(c => [c.name, c.coordinates]));
const WORLD_FEATURES = feature(world, world.objects.countries);

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 3;
function clampZoom(value) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}
export default function OrganizerGlobe({
  countries,
  selectedCountry,
  onSelect,
}) {
  const [rotation, setRotation] = useState([-115, -12]);
  const [zoom, setZoom] = useState(1);

  const svgRef = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    function handleWheel(event) {
      // Preserve the browser's Ctrl + wheel zoom.
      if (event.ctrlKey) return;

      event.preventDefault();

      const delta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * svg.clientHeight
            : event.deltaY;

      const boundedDelta = Math.max(-100, Math.min(100, delta));

      setZoom((current) =>
        clampZoom(current * Math.exp(-boundedDelta * 0.002)),
      );
    }

    svg.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    return () => {
      svg.removeEventListener("wheel", handleWheel);
    };
  }, []);

  const projection = useMemo(
    () =>
      geoOrthographic()
        .translate([260, 230])
        .scale(200 * zoom)
        .rotate(rotation)
        .clipAngle(90),
    [rotation, zoom],
  );

  const path = geoPath(projection);
  const center = [-rotation[0], -rotation[1]];

  function startDrag(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target.closest("[data-marker]")) return;
    if (drag.current) return;

    event.currentTarget.setPointerCapture(event.pointerId);

    const bounds = event.currentTarget.getBoundingClientRect();

    const renderedScale = Math.min(
      bounds.width / 520,
      bounds.height / 460,
    );

    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      rotation: [...rotation],
      sensitivity: 0.35 / (Math.max(renderedScale, 0.01) * zoom),
    };
  }

  function moveDrag(event) {
    const start = drag.current;

    if (!start || start.pointerId !== event.pointerId) return;

    setRotation([
      start.rotation[0] +
        (event.clientX - start.x) * start.sensitivity,

      Math.max(
        -65,
        Math.min(
          65,
          start.rotation[1] -
            (event.clientY - start.y) * start.sensitivity,
        ),
      ),
    ]);
  }

  function stopDrag(event) {
    if (drag.current?.pointerId === event.pointerId) {
      drag.current = null;
    }
  }

  function resetGlobe() {
    setRotation([-115, -12]);
    setZoom(1);
  }

  return (
    <div className="adm-globe-container">
      <div className="adm-globe-viewport">
        <svg
          ref={svgRef}
          className="adm-globe"
          viewBox="0 0 520 460"
          role="img"
          aria-label="Organizer distribution globe. Drag to rotate, scroll to zoom, or use the controls below."
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          onLostPointerCapture={stopDrag}
        >
          <circle
            cx="260"
            cy="230"
            r={214 * zoom}
            className="adm-globe-orbit"
          />

          <path
            d={path({ type: "Sphere" })}
            className="adm-globe-sphere"
          />

          <path
            d={path(geoGraticule10())}
            className="adm-globe-grid"
          />

          <path
            d={path(WORLD_FEATURES)}
            className="adm-globe-land"
          />

          {countries.map(([country, count]) => {
            const coordinates = COUNTRY_LOCATIONS[country];

            if (
              !coordinates ||
              geoDistance(coordinates, center) > Math.PI / 2
            ) {
              return null;
            }

            const [x, y] = projection(coordinates);
            const selected = selectedCountry === country;

            return (
              <g
                key={country}
                data-marker
                className="adm-globe-marker"
                transform={`translate(${x}, ${y})`}
                onClick={() =>
                  onSelect(selected ? "All countries" : country)
                }
              >
                <title>
                  {country}: {count} organizers
                </title>

                <circle
                  r={selected ? 19 : 14}
                  fill="#ff6023"
                  opacity={selected ? 0.25 : 0.14}
                />

                <circle
                  r={selected ? 7 : 5}
                  fill="#ff783d"
                  stroke="#ffdcc8"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>

        <span className="adm-zoom-badge">
          {Math.round(zoom * 100)}%
        </span>
      </div>

      <div className="adm-globe-controls">
        <span>Drag to rotate · Scroll to zoom</span>

        <div>
          <button
            type="button"
            aria-label="Rotate globe left"
            title="Rotate left"
            onClick={() =>
              setRotation(([longitude, latitude]) => [
                longitude - 30,
                latitude,
              ])
            }
          >
            <ChevronLeft size={16} />
          </button>

          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom out"
            disabled={zoom <= MIN_ZOOM}
            onClick={() =>
              setZoom((current) => clampZoom(current - 0.25))
            }
          >
            <ZoomOut size={16} />
          </button>

          <button
            type="button"
            aria-label="Reset globe rotation and zoom"
            title="Reset view"
            onClick={resetGlobe}
          >
            <RotateCcw size={15} />
          </button>

          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom in"
            disabled={zoom >= MAX_ZOOM}
            onClick={() =>
              setZoom((current) => clampZoom(current + 0.25))
            }
          >
            <ZoomIn size={16} />
          </button>

          <button
            type="button"
            aria-label="Rotate globe right"
            title="Rotate right"
            onClick={() =>
              setRotation(([longitude, latitude]) => [
                longitude + 30,
                latitude,
              ])
            }
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
