import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, X } from 'lucide-react';
import {
  COUNTRIES,
  LAND_OUTLINE_PATH,
  MAP_VIEWBOX,
  type CountryDatum,
} from '../data/countries.generated';
import { getCapitalsLabel, getFlagUrl } from '../data/countryMeta';
import { isIn197Pool } from '../data/gameConfig';
import { wrappedDx } from '../utils/scoring';
import type {
  DifficultyMode,
  GameMode,
  PastelSwatch,
  PlacementResult,
} from '../types/game';

interface MagnifierLensProps {
  center: { x: number; y: number };
  screenPos: { left: number; top: number };
  label: string;
  pinned: boolean;
  mode: GameMode;
  difficulty: DifficultyMode;
  currentCountry: CountryDatum | null;
  currentSwatch: PastelSwatch;
  placedMap: Map<string, PlacementResult>;
  activeReveal: PlacementResult | null;
  isSlidingHome: boolean;
  hoveredCountryId: string | null;
  isDraggingFromCard: boolean;
  externalPointer: { clientX: number; clientY: number } | null;
  onHoverCountry: (id: string | null) => void;
  onPlace: (
    x: number,
    y: number,
    screenPercent: { x: number; y: number },
    hitCountryId: string | null
  ) => void;
  onPan: (dx: number, dy: number) => void;
  onClose: () => void;
  onMouseLeaveLens: () => void;
  lensSize?: number;
  zoomWidth?: number; // SVG units visible across the lens diameter (smaller = stronger zoom)
}

function getCountryIdAtPoint(clientX: number, clientY: number): string | null {
  const els = document.elementsFromPoint(clientX, clientY);
  for (const el of els) {
    const id = el.getAttribute('data-country-id');
    if (id) return id;
  }
  return null;
}

export function MagnifierLens({
  center,
  screenPos,
  label,
  pinned,
  mode,
  difficulty,
  currentCountry,
  currentSwatch,
  placedMap,
  activeReveal,
  isSlidingHome,
  hoveredCountryId,
  isDraggingFromCard,
  externalPointer,
  onHoverCountry,
  onPlace,
  onPan,
  onClose,
  onMouseLeaveLens,
  lensSize = 370,
  zoomWidth = 86,
}: MagnifierLensProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [lensHoverPoint, setLensHoverPoint] = useState<{ x: number; y: number } | null>(null);
  const panDirRef = useRef<{ dx: number; dy: number } | null>(null);
  const panRafRef = useRef<number | null>(null);
  const onPanRef = useRef(onPan);
  onPanRef.current = onPan;

  // Compute screen-space scale so pin markers stay a constant, crisp pixel size inside the lens!
  // svgUnitsPerPx = zoomWidth / lensSize
  const svgUnitsPerPx = zoomWidth / lensSize;
  const markerRadiusSvg = 5.0 * svgUnitsPerPx; // Always ~5px radius on screen!
  const markerHoverRadiusSvg = 6.8 * svgUnitsPerPx; // Always ~6.8px radius on screen!

  const showBorders =
    mode === 'flag' || mode === 'capital' || difficulty === 'easy';
  const showCountryLabelsOnHover = mode === 'flag' || mode === 'capital';

  const vbX = center.x - zoomWidth / 2;
  const vbY = center.y - zoomWidth / 2;

  const clientToSvg = (
    clientX: number,
    clientY: number
  ): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(ctm.inverse());
    return { x: svgPt.x, y: svgPt.y };
  };

  // Smooth continuous panning when hovering or holding any of the 4 edge arrows
  const startPan = (dx: number, dy: number) => {
    panDirRef.current = { dx, dy };
    if (panRafRef.current !== null) return;
    let lastTime = performance.now();
    const speed = 58; // SVG units per second — smooth & easy to control!
    const step = (now: number) => {
      const dir = panDirRef.current;
      if (!dir) {
        panRafRef.current = null;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      onPanRef.current(dir.dx * speed * dt, dir.dy * speed * dt);
      panRafRef.current = window.requestAnimationFrame(step);
    };
    panRafRef.current = window.requestAnimationFrame(step);
  };

  const stopPan = () => {
    panDirRef.current = null;
    if (panRafRef.current !== null) {
      window.cancelAnimationFrame(panRafRef.current);
      panRafRef.current = null;
    }
  };

  useEffect(() => () => stopPan(), []);

  // Track external drag-from-card drop inside the lens
  useEffect(() => {
    const handler = (e: CustomEvent<{ clientX: number; clientY: number }>) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const { clientX, clientY } = e.detail;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dist = Math.hypot(clientX - cx, clientY - cy);
      if (dist > rect.width / 2) return;

      e.stopPropagation();
      const pt = clientToSvg(clientX, clientY);
      if (!pt) return;
      const hitId = getCountryIdAtPoint(clientX, clientY);
      onPlace(
        pt.x,
        pt.y,
        {
          x: (clientX / window.innerWidth) * 100,
          y: (clientY / window.innerHeight) * 100,
        },
        hitId
      );
    };
    window.addEventListener('atlas-lens-drop', handler as EventListener);
    return () =>
      window.removeEventListener('atlas-lens-drop', handler as EventListener);
  });

  // Update hovered country inside lens while dragging from card
  useEffect(() => {
    if (!isDraggingFromCard || !externalPointer || !showCountryLabelsOnHover) {
      return;
    }
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    if (
      Math.hypot(externalPointer.clientX - cx, externalPointer.clientY - cy) <=
      rect.width / 2
    ) {
      onHoverCountry(
        getCountryIdAtPoint(externalPointer.clientX, externalPointer.clientY)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPointer, isDraggingFromCard, showCountryLabelsOnHover]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isDraggingFromCard) return;
    if (mode === 'outline') {
      setLensHoverPoint(clientToSvg(e.clientX, e.clientY));
    }
    if (showCountryLabelsOnHover) {
      onHoverCountry(getCountryIdAtPoint(e.clientX, e.clientY));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isDraggingFromCard || e.button !== 0) return;
    e.stopPropagation();
    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pt) return;
    const hitId = getCountryIdAtPoint(e.clientX, e.clientY);
    onPlace(
      pt.x,
      pt.y,
      {
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100,
      },
      hitId
    );
  };

  const ghostSvgPoint =
    mode === 'outline'
      ? isDraggingFromCard && externalPointer
        ? clientToSvg(externalPointer.clientX, externalPointer.clientY)
        : lensHoverPoint
      : null;

  const revealCountry = activeReveal
    ? COUNTRIES.find((c) => c.id === activeReveal.countryId) || null
    : null;
  const revealWrappedDx = activeReveal
    ? wrappedDx(activeReveal.guess.x, activeReveal.actual.x)
    : 0;
  const revealLineEndX = activeReveal
    ? activeReveal.guess.x - revealWrappedDx
    : 0;
  const revealOffset = activeReveal
    ? isSlidingHome
      ? { x: 0, y: 0 }
      : {
          x: revealWrappedDx,
          y: activeReveal.guess.y - activeReveal.actual.y,
        }
    : null;
  const revealMode = activeReveal?.mode ?? mode;

  const arrowBtnClass =
    'pointer-events-auto absolute flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#C8D9E8] bg-white/94 text-[#435B73] shadow-md backdrop-blur-md transition hover:scale-110 hover:bg-[#EDF5FC] hover:text-[#1F3A56] active:scale-95';

  // Clamp lens size nicely on small mobile viewports
  const actualSize = Math.min(
    lensSize,
    typeof window !== 'undefined' ? window.innerWidth - 52 : lensSize,
    typeof window !== 'undefined' ? window.innerHeight - 170 : lensSize
  );

  // Clamp lens center cleanly inside viewport so the entire circle stays visible
  const half = actualSize / 2;
  const clampedLeft =
    typeof window !== 'undefined'
      ? Math.min(window.innerWidth - half - 14, Math.max(half + 14, screenPos.left))
      : screenPos.left;
  const clampedTop =
    typeof window !== 'undefined'
      ? Math.min(window.innerHeight - half - 18, Math.max(half + 64, screenPos.top))
      : screenPos.top;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20"
      aria-label={`Magnifying lens over ${label}`}
    >
      <div
        className="animate-lens-in pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          width: actualSize,
          height: actualSize,
          left: clampedLeft,
          top: clampedTop,
        }}
        onPointerLeave={() => {
          stopPan();
          setLensHoverPoint(null);
          if (!pinned) onMouseLeaveLens();
        }}
      >
        {/* Outer frosted magnifying rim & shadow */}
        <div
          className="h-full w-full overflow-hidden rounded-full border-[5px] border-white/95 bg-[#E6F0F8] shadow-[0_24px_64px_-12px_rgba(38,62,88,0.38),0_0_0_1.5px_rgba(162,188,212,0.75),inset_0_0_24px_rgba(255,255,255,0.55)]"
        >
          <svg
            ref={svgRef}
            viewBox={`${vbX} ${vbY} ${zoomWidth} ${zoomWidth}`}
            preserveAspectRatio="xMidYMid slice"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="h-full w-full cursor-crosshair touch-none"
          >
            {/* Soft lens ocean background */}
            <rect
              x={-200}
              y={-200}
              width={MAP_VIEWBOX.width + 400}
              height={MAP_VIEWBOX.height + 400}
              fill="#E6F0F8"
            />

            {!showBorders ? (
              <g>
                <path
                  d={LAND_OUTLINE_PATH}
                  fill="#F7F4EE"
                  stroke="#9AB3C9"
                  strokeWidth={1.1}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
                {Array.from(placedMap.values()).map((placed) => {
                  const isActiveReveal = activeReveal?.countryId === placed.countryId;
                  const country = COUNTRIES.find((c) => c.id === placed.countryId);
                  if (!country || isActiveReveal) return null;
                  return (
                    <path
                      key={`lens-placed-${country.id}`}
                      d={country.d}
                      fill={placed.swatch.fill}
                      stroke={placed.swatch.stroke}
                      strokeWidth={1.0}
                      vectorEffect="non-scaling-stroke"
                      strokeLinejoin="round"
                    />
                  );
                })}
                {activeReveal && revealCountry && (
                  <path
                    d={revealCountry.d}
                    fill={`${activeReveal.swatch.fill}55`}
                    stroke={activeReveal.swatch.accent}
                    strokeWidth={1.2}
                    strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                  />
                )}
              </g>
            ) : (
              <g>
                {COUNTRIES.map((country) => {
                  const in197 = isIn197Pool(country.name);
                  const placed = placedMap.get(country.id);
                  const isActiveReveal = activeReveal?.countryId === country.id;
                  const isHovered =
                    showCountryLabelsOnHover &&
                    in197 &&
                    hoveredCountryId === country.id;

                  let fill = in197 ? '#F7F4EE' : '#F1EEE7';
                  let stroke = in197 ? '#849FB8' : '#CBD6E0';
                  let sw = in197 ? 1.05 : 0.7;

                  if (placed && !isActiveReveal) {
                    fill = placed.swatch.fill;
                    stroke = placed.swatch.stroke;
                    sw = 1.1;
                  } else if (isActiveReveal) {
                    fill = '#EEF5F0';
                    stroke = activeReveal.swatch.accent;
                    sw = 1.3;
                  }

                  if (isHovered && !placed) {
                    fill = '#DCECF9';
                    stroke = '#42739C';
                    sw = 1.6;
                  }

                  return (
                    <path
                      key={`lens-${country.id}`}
                      data-country-id={in197 ? country.id : undefined}
                      d={country.d}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={sw}
                      vectorEffect="non-scaling-stroke"
                      strokeLinejoin="round"
                    />
                  );
                })}
              </g>
            )}

            {/* Constant screen-space dot markers for tiny 197 countries (ALL modes!) */}
            {COUNTRIES.filter((c) => isIn197Pool(c.name) && c.area < 30).map(
              (country) => {
                const placed = placedMap.get(country.id);
                const isActiveReveal = activeReveal?.countryId === country.id;
                const isHovered =
                  showCountryLabelsOnHover && hoveredCountryId === country.id;

                let fill = '#FFFFFF';
                let stroke = '#5A7894';
                if (placed && !isActiveReveal) {
                  fill = placed.swatch.fill;
                  stroke = placed.swatch.accent;
                } else if (isActiveReveal) {
                  fill = activeReveal.swatch.fill;
                  stroke = activeReveal.swatch.accent;
                } else if (isHovered) {
                  fill = '#D7EBF9';
                  stroke = '#31628B';
                }

                return (
                  <circle
                    key={`lens-marker-${country.id}`}
                    data-country-id={showCountryLabelsOnHover ? country.id : undefined}
                    cx={country.anchor.x}
                    cy={country.anchor.y}
                    r={isHovered ? markerHoverRadiusSvg : markerRadiusSvg}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              }
            )}

            {/* In-lens slide-home reveal animation + connector line when target is inside lens! */}
            {activeReveal && revealCountry && revealOffset && (
              <g pointerEvents="none">
                {activeReveal.svgDistance > 0.6 && (
                  <line
                    x1={activeReveal.guess.x}
                    y1={activeReveal.guess.y}
                    x2={revealLineEndX}
                    y2={activeReveal.actual.y}
                    stroke={activeReveal.swatch.accent}
                    strokeWidth={1.8}
                    strokeDasharray="4 4"
                    vectorEffect="non-scaling-stroke"
                    opacity={0.85}
                  />
                )}
                <circle
                  cx={activeReveal.guess.x}
                  cy={activeReveal.guess.y}
                  r={4.2 * svgUnitsPerPx}
                  fill="#FFFFFF"
                  stroke={activeReveal.swatch.accent}
                  strokeWidth={1.6}
                  vectorEffect="non-scaling-stroke"
                />
                <g
                  style={{
                    transform: `translate(${revealOffset.x}px, ${revealOffset.y}px)`,
                    transition: isSlidingHome
                      ? 'transform 750ms cubic-bezier(0.22, 1, 0.36, 1)'
                      : 'none',
                  }}
                >
                  <path
                    d={revealCountry.d}
                    fill={activeReveal.swatch.fill}
                    stroke={activeReveal.swatch.accent}
                    strokeWidth={1.6}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Name + flag/capital callout inside lens on misses */}
                {activeReveal.score < 1000 &&
                  (revealMode === 'flag' || revealMode === 'capital') && (
                    <g>
                      <circle
                        cx={activeReveal.actual.x}
                        cy={activeReveal.actual.y}
                        r={9.5 * svgUnitsPerPx}
                        fill="none"
                        stroke={activeReveal.swatch.accent}
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                      />
                      <text
                        x={activeReveal.actual.x}
                        y={activeReveal.actual.y - 13 * svgUnitsPerPx}
                        textAnchor="middle"
                        fontSize={13.5 * svgUnitsPerPx}
                        fontWeight={800}
                        fill="#2B3544"
                        stroke="#FFFFFF"
                        strokeWidth={3.8 * svgUnitsPerPx}
                        strokeLinejoin="round"
                        style={{ paintOrder: 'stroke fill' }}
                      >
                        {activeReveal.countryName}
                      </text>
                      {revealMode === 'flag' && getFlagUrl(activeReveal.countryId) && (
                        <g>
                          <rect
                            x={activeReveal.actual.x - 13 * svgUnitsPerPx}
                            y={activeReveal.actual.y + 5 * svgUnitsPerPx}
                            width={26 * svgUnitsPerPx}
                            height={17 * svgUnitsPerPx}
                            rx={2 * svgUnitsPerPx}
                            fill="#FFFFFF"
                            stroke={activeReveal.swatch.accent}
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                          />
                          <image
                            href={getFlagUrl(activeReveal.countryId)!}
                            x={activeReveal.actual.x - 12 * svgUnitsPerPx}
                            y={activeReveal.actual.y + 6 * svgUnitsPerPx}
                            width={24 * svgUnitsPerPx}
                            height={15 * svgUnitsPerPx}
                            preserveAspectRatio="xMidYMid slice"
                          />
                        </g>
                      )}
                      {revealMode === 'capital' && getCapitalsLabel(activeReveal.countryId) && (
                        <text
                          x={activeReveal.actual.x}
                          y={activeReveal.actual.y + 18 * svgUnitsPerPx}
                          textAnchor="middle"
                          fontSize={10.5 * svgUnitsPerPx}
                          fontWeight={700}
                          fill="#4A5F75"
                          stroke="#FFFFFF"
                          strokeWidth={3 * svgUnitsPerPx}
                          strokeLinejoin="round"
                          style={{ paintOrder: 'stroke fill' }}
                        >
                          {getCapitalsLabel(activeReveal.countryId)}
                        </text>
                      )}
                    </g>
                  )}
              </g>
            )}

            {/* Translucent outline ghost inside lens (automatically clipped to circle!) */}
            {mode === 'outline' && currentCountry && ghostSvgPoint && (
              <g
                transform={`translate(${ghostSvgPoint.x - currentCountry.anchor.x}, ${
                  ghostSvgPoint.y - currentCountry.anchor.y
                })`}
                pointerEvents="none"
              >
                <path
                  d={currentCountry.d}
                  fill={currentSwatch.fill}
                  fillOpacity={0.5}
                  stroke={currentSwatch.accent}
                  strokeWidth={1.6}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
                <circle
                  cx={currentCountry.anchor.x}
                  cy={currentCountry.anchor.y}
                  r={3.2 * svgUnitsPerPx}
                  fill="#FFFFFF"
                  stroke={currentSwatch.accent}
                  strokeWidth={1.4}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )}
          </svg>
        </div>

        {/* Region label pill on rim top-left */}
        <div className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 rounded-full border border-[#D4E2EE] bg-white/95 px-3 py-0.5 text-[10px] font-bold tracking-wider whitespace-nowrap text-[#4B6178] uppercase shadow-sm">
          {label}
        </div>

        {/* Close button when pinned (touch screens) */}
        {pinned && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close magnifier"
            className="pointer-events-auto absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#D4E2EE] bg-white/95 text-[#4B6178] shadow-md transition hover:bg-white hover:text-[#2B3544]"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {/* 4 Directional Pan Arrows — hover or hold to glide smoothly! */}
        <button
          type="button"
          aria-label="Pan north"
          onPointerEnter={() => startPan(0, -1)}
          onPointerLeave={stopPan}
          onPointerDown={() => startPan(0, -1)}
          onPointerUp={stopPan}
          onPointerCancel={stopPan}
          className={`${arrowBtnClass} top-2 left-1/2 -translate-x-1/2`}
        >
          <ChevronUp className="h-5 w-5" />
        </button>

        <button
          type="button"
          aria-label="Pan south"
          onPointerEnter={() => startPan(0, 1)}
          onPointerLeave={stopPan}
          onPointerDown={() => startPan(0, 1)}
          onPointerUp={stopPan}
          onPointerCancel={stopPan}
          className={`${arrowBtnClass} bottom-2 left-1/2 -translate-x-1/2`}
        >
          <ChevronDown className="h-5 w-5" />
        </button>

        <button
          type="button"
          aria-label="Pan west"
          onPointerEnter={() => startPan(-1, 0)}
          onPointerLeave={stopPan}
          onPointerDown={() => startPan(-1, 0)}
          onPointerUp={stopPan}
          onPointerCancel={stopPan}
          className={`${arrowBtnClass} top-1/2 left-2 -translate-y-1/2`}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          aria-label="Pan east"
          onPointerEnter={() => startPan(1, 0)}
          onPointerLeave={stopPan}
          onPointerDown={() => startPan(1, 0)}
          onPointerUp={stopPan}
          onPointerCancel={stopPan}
          className={`${arrowBtnClass} top-1/2 right-2 -translate-y-1/2`}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
