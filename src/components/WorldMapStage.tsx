import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Hand,
  Landmark,
  MapPin,
  Minus,
  MousePointerClick,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  COUNTRIES,
  LAND_OUTLINE_PATH,
  MAP_VIEWBOX,
  type CountryDatum,
} from '../data/countries.generated';
import { getCapitalsLabel, getFlagUrl } from '../data/countryMeta';
import {
  CONTINENT_ZOOM_PRESETS,
  MENU_PREVIEW_COUNTRIES,
  PASTEL_PALETTE,
  getRegionViewBox,
  isIn197Pool,
} from '../data/gameConfig';
import { wrappedDx } from '../utils/scoring';
import type {
  DifficultyMode,
  GameMode,
  GamePhase,
  PastelSwatch,
  PlacementResult,
  RegionFilter,
} from '../types/game';

interface ViewBoxState {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface WorldMapStageProps {
  phase: GamePhase;
  mode: GameMode;
  difficulty: DifficultyMode;
  region: RegionFilter;
  currentCountry: CountryDatum | null;
  currentSwatch: PastelSwatch;
  placedMap: Map<string, PlacementResult>;
  activeReveal: PlacementResult | null;
  isSlidingHome: boolean;
  isRevealing: boolean;
  isDraggingFromCard: boolean;
  externalPointer: { clientX: number; clientY: number } | null;
  onPlace: (
    x: number,
    y: number,
    screenPercent: { x: number; y: number },
    hitCountryId: string | null
  ) => void;
}

const MIN_VB_WIDTH = 72;
const MAX_VB_WIDTH = 1130;

function getCountryIdAtPoint(clientX: number, clientY: number): string | null {
  const els = document.elementsFromPoint(clientX, clientY);
  for (const el of els) {
    const id = el.getAttribute('data-country-id');
    if (id) return id;
  }
  return null;
}

function clampViewBox(vb: ViewBoxState): ViewBoxState {
  const aspect = 505 / 1130;
  const width = Math.min(MAX_VB_WIDTH, Math.max(MIN_VB_WIDTH, vb.width));
  const height = width * aspect;
  const minX = -140;
  const maxX = Math.max(minX, MAP_VIEWBOX.x + MAP_VIEWBOX.width + 18 - width);
  const minY = -12;
  const maxY = Math.max(minY, MAP_VIEWBOX.y + MAP_VIEWBOX.height + 12 - height);
  return {
    x: Math.min(maxX, Math.max(minX, vb.x)),
    y: Math.min(maxY, Math.max(minY, vb.y)),
    width,
    height,
  };
}

function useIsCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches
      : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const handler = (e: MediaQueryListEvent) => setCoarse(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return coarse;
}

export function WorldMapStage({
  phase,
  mode,
  difficulty,
  region,
  currentCountry,
  currentSwatch,
  placedMap,
  activeReveal,
  isSlidingHome,
  isRevealing,
  isDraggingFromCard,
  externalPointer,
  onPlace,
}: WorldMapStageProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const isTouchDevice = useIsCoarsePointer();

  const isWorldPool = region === 'classic' || region === 'world';
  const baseVb = useMemo<ViewBoxState>(() => {
    if (phase === 'menu') {
      return {
        x: MAP_VIEWBOX.x,
        y: MAP_VIEWBOX.y,
        width: MAP_VIEWBOX.width,
        height: MAP_VIEWBOX.height,
      };
    }
    return clampViewBox(getRegionViewBox(region));
  }, [phase, region]);

  // Unified camera state (smoothly animated via rAF!)
  const [targetVb, setTargetVb] = useState<ViewBoxState>(baseVb);
  const [vb, setVb] = useState<ViewBoxState>(baseVb);
  const vbRef = useRef<ViewBoxState>(baseVb);
  const targetVbRef = useRef<ViewBoxState>(baseVb);
  vbRef.current = vb;
  targetVbRef.current = targetVb;

  // Reset camera when changing pool or returning to menu
  useEffect(() => {
    setTargetVb(baseVb);
    setSelectedTouchCountry(null);
  }, [baseVb]);

  // Smooth rAF camera glide whenever targetVb changes
  useEffect(() => {
    let rafId = 0;
    const startVb = { ...vbRef.current };
    const endVb = targetVb;
    const dist =
      Math.abs(endVb.x - startVb.x) +
      Math.abs(endVb.y - startVb.y) +
      Math.abs(endVb.width - startVb.width);
    if (dist < 0.2) {
      setVb(endVb);
      return;
    }

    const duration = 260;
    const startTime = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setVb({
        x: startVb.x + (endVb.x - startVb.x) * ease,
        y: startVb.y + (endVb.y - startVb.y) * ease,
        width: startVb.width + (endVb.width - startVb.width) * ease,
        height: startVb.height + (endVb.height - startVb.height) * ease,
      });
      if (t < 1) rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetVb]);

  // Continuous D-pad panning loop (works flawlessly on BOTH touch & mouse!)
  const panDirRef = useRef<{ dx: number; dy: number } | null>(null);
  const panRafRef = useRef<number | null>(null);

  const startPan = (dx: number, dy: number) => {
    panDirRef.current = { dx, dy };
    if (panRafRef.current !== null) return;
    let last = performance.now();
    const step = (now: number) => {
      const dir = panDirRef.current;
      if (!dir) {
        panRafRef.current = null;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setTargetVb((prev) => {
        const speed = prev.width * 0.75; // proportional to current zoom level
        const next = clampViewBox({
          ...prev,
          x: prev.x + dir.dx * speed * dt,
          y: prev.y + dir.dy * speed * dt,
        });
        setVb(next); // instant 1:1 response while holding D-pad
        return next;
      });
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

  const zoomBy = (factor: number, focus?: { x: number; y: number }) => {
    setTargetVb((prev) => {
      const nextWidth = Math.min(MAX_VB_WIDTH, Math.max(MIN_VB_WIDTH, prev.width * factor));
      const scale = nextWidth / prev.width;
      const fx = focus ? focus.x : prev.x + prev.width / 2;
      const fy = focus ? focus.y : prev.y + prev.height / 2;
      const nextHeight = prev.height * scale;
      return clampViewBox({
        x: fx - (fx - prev.x) * scale,
        y: fy - (fy - prev.y) * scale,
        width: nextWidth,
        height: nextHeight,
      });
    });
  };

  const jumpToPreset = (presetVb: ViewBoxState) => {
    setTargetVb(clampViewBox(presetVb));
  };

  // Hover & touch-aim state
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);
  const [hoverClient, setHoverClient] = useState<{ clientX: number; clientY: number } | null>(null);
  const [hoveredCountryId, setHoveredCountryId] = useState<string | null>(null);
  const [selectedTouchCountry, setSelectedTouchCountry] = useState<{
    id: string;
    name: string;
    x: number;
    y: number;
    screenPercent: { x: number; y: number };
  } | null>(null);
  const [touchOutlineAim, setTouchOutlineAim] = useState<{
    x: number;
    y: number;
    screenPercent: { x: number; y: number };
  } | null>(null);

  useEffect(() => {
    setSelectedTouchCountry(null);
    setTouchOutlineAim(null);
    if (phase !== 'playing') {
      setHoverPoint(null);
      setHoverClient(null);
      setHoveredCountryId(null);
    }
  }, [phase, currentCountry?.id]);

  // Freeze borders & mode during the slide-home reveal so borders never flicker prematurely!
  const effectiveDisplayMode: GameMode =
    isRevealing && activeReveal?.mode ? activeReveal.mode : mode;

  const showBorders =
    phase === 'menu' ||
    effectiveDisplayMode === 'flag' ||
    effectiveDisplayMode === 'capital' ||
    difficulty === 'easy';

  const showCountryLabelsOnHover =
    phase === 'playing' &&
    !isRevealing &&
    (mode === 'flag' || mode === 'capital');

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

  // Track active pointers for Google-Maps-style 1-finger pan + 2-finger pinch-to-zoom!
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; vb: ViewBoxState; midSvg: { x: number; y: number } } | null>(null);
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    vb: ViewBoxState;
    moved: boolean;
  } | null>(null);
  const gestureBlockDropRef = useRef(false);

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (phase === 'menu') return;
    e.preventDefault();
    const pt = clientToSvg(e.clientX, e.clientY);
    zoomBy(e.deltaY > 0 ? 1.2 : 0.82, pt ?? undefined);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phase === 'menu') return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2-finger pinch start — block dropping until all fingers lift!
    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const mid = clientToSvg((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
      if (mid && dist > 10) {
        pinchRef.current = { dist, vb: { ...vbRef.current }, midSvg: mid };
      }
      gestureBlockDropRef.current = true;
      panDragRef.current = null;
      return;
    }

    // 1-finger touch OR desktop mouse drag (pan if moved > 8px, tap/click otherwise!)
    if (pointersRef.current.size === 1) {
      gestureBlockDropRef.current = false;
      panDragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        vb: { ...vbRef.current },
        moved: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // 2-finger pinch-to-zoom
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (dist > 10) {
        const scale = pinchRef.current.dist / dist;
        const startVb = pinchRef.current.vb;
        const mid = pinchRef.current.midSvg;
        const nextWidth = Math.min(MAX_VB_WIDTH, Math.max(MIN_VB_WIDTH, startVb.width * scale));
        const realScale = nextWidth / startVb.width;
        const next = clampViewBox({
          x: mid.x - (mid.x - startVb.x) * realScale,
          y: mid.y - (mid.y - startVb.y) * realScale,
          width: nextWidth,
          height: startVb.height * realScale,
        });
        setTargetVb(next);
        setVb(next);
      }
      return;
    }

    // 1-finger pan (touch) OR mouse drag pan (only activates after moving > 8px!)
    if (panDragRef.current && panDragRef.current.pointerId === e.pointerId && svgRef.current) {
      const dxPx = e.clientX - panDragRef.current.startX;
      const dyPx = e.clientY - panDragRef.current.startY;
      if (Math.hypot(dxPx, dyPx) > 8) {
        panDragRef.current.moved = true;
      }
      if (panDragRef.current.moved) {
        const rect = svgRef.current.getBoundingClientRect();
        const scaleX = panDragRef.current.vb.width / rect.width;
        const scaleY = panDragRef.current.vb.height / rect.height;
        const next = clampViewBox({
          ...panDragRef.current.vb,
          x: panDragRef.current.vb.x - dxPx * scaleX,
          y: panDragRef.current.vb.y - dyPx * scaleY,
        });
        setTargetVb(next);
        setVb(next);
        return;
      }
    }

    if (phase !== 'playing' || isDraggingFromCard) return;
    if (e.pointerType === 'touch') return;

    const pt = clientToSvg(e.clientX, e.clientY);
    setHoverPoint(pt);
    setHoverClient({ clientX: e.clientX, clientY: e.clientY });
    if (showCountryLabelsOnHover) {
      setHoveredCountryId(getCountryIdAtPoint(e.clientX, e.clientY));
    }
  };

  const commitPlace = (
    x: number,
    y: number,
    screenPercent: { x: number; y: number },
    hitCountryId: string | null
  ) => {
    setSelectedTouchCountry(null);
    setTouchOutlineAim(null);

    // If zoomed in and the true country is OUTSIDE the current viewport, smoothly zoom out so player sees the slide!
    if (currentCountry && !isRevealing) {
      const cur = targetVbRef.current;
      const inView =
        currentCountry.anchor.x >= cur.x - 10 &&
        currentCountry.anchor.x <= cur.x + cur.width + 10 &&
        currentCountry.anchor.y >= cur.y - 10 &&
        currentCountry.anchor.y <= cur.y + cur.height + 10;
      if (!inView && cur.width < baseVb.width * 0.95) {
        setTargetVb(baseVb);
      }
    }

    onPlace(x, y, screenPercent, hitCountryId);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const wasPinch = pinchRef.current !== null || gestureBlockDropRef.current;
    const wasPan = panDragRef.current?.moved === true;
    pointersRef.current.delete(e.pointerId);

    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      panDragRef.current = null;
      gestureBlockDropRef.current = false;
    }

    // NEVER drop when ending a pinch, a pan drag, or a right/middle mouse drag!
    if (wasPinch || wasPan || phase !== 'playing' || isDraggingFromCard) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pt) return;
    const hitId = getCountryIdAtPoint(e.clientX, e.clientY);
    const screenPercent = {
      x: (e.clientX / window.innerWidth) * 100,
      y: (e.clientY / window.innerHeight) * 100,
    };

    // Clicking during the reveal animation cleanly skips to the next turn
    if (isRevealing) {
      onPlace(pt.x, pt.y, screenPercent, hitId);
      return;
    }

    // Touch screen: tap aims cleanly first (zero accidental drops!)
    if (e.pointerType === 'touch') {
      if (showCountryLabelsOnHover) {
        if (hitId && selectedTouchCountry?.id !== hitId) {
          const hitCountry = COUNTRIES.find((c) => c.id === hitId);
          if (hitCountry) {
            setSelectedTouchCountry({
              id: hitId,
              name: hitCountry.name,
              x: pt.x,
              y: pt.y,
              screenPercent,
            });
            setHoveredCountryId(hitId);
            return;
          }
        }
      } else if (mode === 'outline') {
        setTouchOutlineAim({ x: pt.x, y: pt.y, screenPercent });
        return;
      }
    }

    commitPlace(pt.x, pt.y, screenPercent, hitId);
  };

  const handlePointerLeave = () => {
    if (!isTouchDevice) {
      setHoverPoint(null);
      setHoverClient(null);
      setHoveredCountryId(null);
    }
  };

  // Track drag-from-card hover & drop
  useEffect(() => {
    if (isDraggingFromCard && externalPointer && showCountryLabelsOnHover) {
      setHoveredCountryId(
        getCountryIdAtPoint(externalPointer.clientX, externalPointer.clientY)
      );
    }
  }, [isDraggingFromCard, externalPointer, showCountryLabelsOnHover]);

  useEffect(() => {
    const handler = (e: CustomEvent<{ clientX: number; clientY: number }>) => {
      if (phase !== 'playing') return;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const { clientX, clientY } = e.detail;
      const inside =
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom;
      if (!inside) return;
      const pt = clientToSvg(clientX, clientY);
      if (!pt) return;
      const hitId = getCountryIdAtPoint(clientX, clientY);
      commitPlace(
        pt.x,
        pt.y,
        {
          x: (clientX / window.innerWidth) * 100,
          y: (clientY / window.innerHeight) * 100,
        },
        hitId
      );
    };
    window.addEventListener('atlas-drop-release', handler as EventListener);
    return () =>
      window.removeEventListener('atlas-drop-release', handler as EventListener);
  });

  const hoveredCountry = useMemo(() => {
    if (!hoveredCountryId) return null;
    return COUNTRIES.find((c) => c.id === hoveredCountryId) || null;
  }, [hoveredCountryId]);

  // Compute exact screen-space scaling so pin markers stay a constant crisp size at ANY zoom!
  const svgRectWidth = svgRef.current?.getBoundingClientRect().width || 1000;
  const svgUnitsPerPx = vb.width / Math.max(1, svgRectWidth);
  const markerRadiusSvg = Math.max(0.55, Math.min(3.4, 4.4 * svgUnitsPerPx));
  const markerHoverRadiusSvg = Math.max(0.8, Math.min(4.6, 6.2 * svgUnitsPerPx));

  const dragSvgPoint = useMemo(() => {
    if (!isDraggingFromCard || !externalPointer) return null;
    return clientToSvg(externalPointer.clientX, externalPointer.clientY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDraggingFromCard, externalPointer, vb]);

  const activeGhostPoint = isDraggingFromCard
    ? dragSvgPoint
    : touchOutlineAim
      ? { x: touchOutlineAim.x, y: touchOutlineAim.y }
      : hoverPoint;
  const activeGhostTranslate =
    !isRevealing && mode === 'outline' && activeGhostPoint && currentCountry
      ? `translate(${activeGhostPoint.x - currentCountry.anchor.x}, ${
          activeGhostPoint.y - currentCountry.anchor.y
        })`
      : null;

  const revealCountry = useMemo(() => {
    if (!activeReveal) return null;
    return COUNTRIES.find((c) => c.id === activeReveal.countryId) || null;
  }, [activeReveal]);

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

  const isZoomed = vb.width < baseVb.width * 0.96;
  const flagUrl =
    currentCountry && mode === 'flag' ? getFlagUrl(currentCountry.id) : null;

  const panBtnClass =
    'flex h-7 w-7 cursor-pointer touch-none items-center justify-center rounded-lg border border-[#D4E2EE] bg-white/90 text-[#435B73] shadow-xs backdrop-blur-md transition active:scale-90 active:bg-[#E7F1FA]';

  const latLines = [90, 170, 250, 330, 410];
  const lonLines = [120, 240, 360, 480, 600, 720, 840];

  return (
    <div
      className="relative h-full w-full select-none overflow-hidden"
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg
        ref={svgRef}
        viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`}
        preserveAspectRatio="xMidYMid meet"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className={`h-full w-full touch-none ${
          phase === 'playing'
            ? isDraggingFromCard
              ? 'cursor-grabbing'
              : 'cursor-crosshair'
            : 'cursor-default'
        }`}
        aria-label="Interactive world map"
      >
        <defs>
          <filter id="soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation={Math.max(0.8, 2.5 * svgUnitsPerPx)}
              floodColor="#3F5670"
              floodOpacity="0.22"
            />
          </filter>
        </defs>

        {/* Subtle pastel graticule lines */}
        <g
          stroke="#D4E2EE"
          strokeWidth={0.7}
          vectorEffect="non-scaling-stroke"
          strokeDasharray="3 5"
          opacity="0.55"
        >
          {latLines.map((y) => (
            <line key={`lat-${y}`} x1={-120} y1={y} x2={MAP_VIEWBOX.width + 120} y2={y} />
          ))}
          {lonLines.map((x) => (
            <line key={`lon-${x}`} x1={x} y1={-120} x2={x} y2={MAP_VIEWBOX.height + 120} />
          ))}
        </g>

        {/* BASE LAYER: Dissolved coastlines (Normal Outline) OR country borders */}
        {!showBorders ? (
          <g>
            <path
              d={LAND_OUTLINE_PATH}
              fill="#F7F4EE"
              stroke="#A7BDD0"
              strokeWidth={1.0}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />

            {Array.from(placedMap.values()).map((placed) => {
              const isActiveReveal = activeReveal?.countryId === placed.countryId;
              const country = COUNTRIES.find((c) => c.id === placed.countryId);
              if (!country || isActiveReveal) return null;
              return (
                <path
                  key={`placed-${country.id}`}
                  d={country.d}
                  fill={placed.swatch.fill}
                  stroke={placed.swatch.stroke}
                  strokeWidth={0.95}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
              );
            })}

            {activeReveal && revealCountry && (
              <path
                d={revealCountry.d}
                fill={`${activeReveal.swatch.fill}55`}
                stroke={activeReveal.swatch.stroke}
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
                (hoveredCountryId === country.id ||
                  selectedTouchCountry?.id === country.id);
              const menuIdx =
                phase === 'menu' ? MENU_PREVIEW_COUNTRIES[country.id] : undefined;
              const menuSwatch =
                menuIdx !== undefined ? PASTEL_PALETTE[menuIdx] : null;

              let fill = in197 ? '#F7F4EE' : '#F1EEE7';
              let stroke =
                in197
                  ? mode === 'flag' || mode === 'capital'
                    ? '#849FB8'
                    : '#B8C9D8'
                  : '#D5DFE8';
              let sw =
                in197 ? (mode === 'flag' || mode === 'capital' ? 0.95 : 0.75) : 0.55;

              if (menuSwatch) {
                fill = menuSwatch.fill;
                stroke = menuSwatch.stroke;
                sw = 0.85;
              } else if (placed && !isActiveReveal) {
                fill = placed.swatch.fill;
                stroke = placed.swatch.stroke;
                sw = 0.95;
              } else if (isActiveReveal) {
                fill = '#EEF5F0';
                stroke = activeReveal.swatch.accent;
                sw = 1.25;
              }

              if (isHovered && !placed) {
                fill = '#DCECF9';
                stroke = '#42739C';
                sw = 1.45;
              }

              return (
                <path
                  key={country.id}
                  data-country-id={in197 ? country.id : undefined}
                  d={country.d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={sw}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                  strokeDasharray={isActiveReveal ? '3 3' : undefined}
                />
              );
            })}
          </g>
        )}

        {/* Constant screen-space pin markers for tiny 197 countries (ALL playing modes!) */}
        {phase !== 'menu' &&
          COUNTRIES.filter((c) => isIn197Pool(c.name) && c.area < 30).map(
            (country) => {
              const placed = placedMap.get(country.id);
              const isActiveReveal = activeReveal?.countryId === country.id;
              const isHovered =
                showCountryLabelsOnHover &&
                (hoveredCountryId === country.id ||
                  selectedTouchCountry?.id === country.id);

              let fill = '#FFFFFF';
              let stroke = '#627E99';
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
                  key={`marker-${country.id}`}
                  data-country-id={showCountryLabelsOnHover ? country.id : undefined}
                  cx={country.anchor.x}
                  cy={country.anchor.y}
                  r={isHovered ? markerHoverRadiusSvg : markerRadiusSvg}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={1.35}
                  vectorEffect="non-scaling-stroke"
                />
              );
            }
          )}

        {/* Background reveal connector line */}
        {activeReveal && (
          <g pointerEvents="none">
            {activeReveal.svgDistance > 1 && (
              <line
                x1={activeReveal.guess.x}
                y1={activeReveal.guess.y}
                x2={revealLineEndX}
                y2={activeReveal.actual.y}
                stroke={activeReveal.swatch.accent}
                strokeWidth={1.8}
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
                opacity={0.82}
              />
            )}
            <circle
              cx={activeReveal.guess.x}
              cy={activeReveal.guess.y}
              r={4.0 * svgUnitsPerPx}
              fill="#FFFFFF"
              stroke={activeReveal.swatch.accent}
              strokeWidth={1.6}
              vectorEffect="non-scaling-stroke"
            />
            <circle
              cx={activeReveal.actual.x}
              cy={activeReveal.actual.y}
              r={3.2 * svgUnitsPerPx}
              fill={activeReveal.swatch.accent}
            />
          </g>
        )}

        {/* Sliding reveal country */}
        {activeReveal && revealCountry && revealOffset && (
          <g
            pointerEvents="none"
            style={{
              transform: `translate(${revealOffset.x}px, ${revealOffset.y}px)`,
              transition: isSlidingHome
                ? 'transform 750ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'none',
            }}
            filter="url(#soft-shadow)"
          >
            <path
              d={revealCountry.d}
              fill={activeReveal.swatch.fill}
              stroke={activeReveal.swatch.accent}
              strokeWidth={1.4}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Name + flag/capital callout on misses in Flag / Capital modes */}
        {activeReveal &&
          (revealMode === 'flag' || revealMode === 'capital') &&
          activeReveal.score < 1000 && (() => {
            const labelX = Math.min(
              vb.x + vb.width - 14 * svgUnitsPerPx,
              Math.max(vb.x + 14 * svgUnitsPerPx, activeReveal.actual.x)
            );
            const labelY = Math.max(
              vb.y + 22 * svgUnitsPerPx,
              activeReveal.actual.y - 14 * svgUnitsPerPx
            );
            const anchor =
              activeReveal.actual.x > vb.x + vb.width - 90 * svgUnitsPerPx
                ? 'end'
                : activeReveal.actual.x < vb.x + 90 * svgUnitsPerPx
                  ? 'start'
                  : 'middle';
            const revealFlagUrl =
              revealMode === 'flag' ? getFlagUrl(activeReveal.countryId) : null;
            const revealCapital =
              revealMode === 'capital'
                ? getCapitalsLabel(activeReveal.countryId)
                : '';
            const flagW = 28 * svgUnitsPerPx;
            const flagH = 18 * svgUnitsPerPx;
            const flagX =
              anchor === 'end'
                ? labelX - flagW
                : anchor === 'start'
                  ? labelX
                  : labelX - flagW / 2;

            return (
              <g pointerEvents="none">
                <circle
                  cx={activeReveal.actual.x}
                  cy={activeReveal.actual.y}
                  r={9 * svgUnitsPerPx}
                  fill="none"
                  stroke={activeReveal.swatch.accent}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  fontSize={14 * svgUnitsPerPx}
                  fontWeight={800}
                  fill="#2B3544"
                  stroke="#FFFFFF"
                  strokeWidth={4 * svgUnitsPerPx}
                  strokeLinejoin="round"
                  style={{ paintOrder: 'stroke fill' }}
                >
                  {activeReveal.countryName}
                </text>
                {revealMode === 'flag' && revealFlagUrl && (
                  <g>
                    <rect
                      x={flagX - 1.5 * svgUnitsPerPx}
                      y={labelY + 4.5 * svgUnitsPerPx}
                      width={flagW + 3 * svgUnitsPerPx}
                      height={flagH + 3 * svgUnitsPerPx}
                      rx={2.5 * svgUnitsPerPx}
                      fill="#FFFFFF"
                      stroke={activeReveal.swatch.accent}
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                    <image
                      href={revealFlagUrl}
                      x={flagX}
                      y={labelY + 6 * svgUnitsPerPx}
                      width={flagW}
                      height={flagH}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </g>
                )}
                {revealMode === 'capital' && revealCapital && (
                  <text
                    x={labelX}
                    y={labelY + 15 * svgUnitsPerPx}
                    textAnchor={anchor}
                    fontSize={11 * svgUnitsPerPx}
                    fontWeight={700}
                    fill="#4A5F75"
                    stroke="#FFFFFF"
                    strokeWidth={3.2 * svgUnitsPerPx}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke fill' }}
                  >
                    {revealCapital}
                  </text>
                )}
              </g>
            );
          })()}

        {/* Interactive translucent ghost country outline (Outline mode) */}
        {phase === 'playing' &&
          mode === 'outline' &&
          currentCountry &&
          activeGhostTranslate && (
            <g
              transform={activeGhostTranslate}
              pointerEvents="none"
              filter="url(#soft-shadow)"
            >
              <path
                d={currentCountry.d}
                fill={currentSwatch.fill}
                fillOpacity={0.5}
                stroke={currentSwatch.accent}
                strokeWidth={1.45}
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
              <circle
                cx={currentCountry.anchor.x}
                cy={currentCountry.anchor.y}
                r={3.0 * svgUnitsPerPx}
                fill="#FFFFFF"
                stroke={currentSwatch.accent}
                strokeWidth={1.3}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}
      </svg>

      {/* Desktop cursor-attached flag / capital badge + hovered country name (hidden during reveal!) */}
      {phase === 'playing' &&
        !isRevealing &&
        !isTouchDevice &&
        currentCountry &&
        mode !== 'outline' &&
        (externalPointer ?? hoverClient) && (() => {
          const ptr = (externalPointer ?? hoverClient)!;
          return (
            <div
              className="pointer-events-none fixed z-30"
              style={{ left: ptr.clientX, top: ptr.clientY }}
            >
              <div className="absolute bottom-3.5 left-0 w-max -translate-x-1/2">
                {mode === 'flag' && flagUrl ? (
                  <img
                    src={flagUrl}
                    alt="Flag cursor"
                    className="block h-9 w-14 max-w-none shrink-0 rounded-lg border-2 border-white object-cover opacity-95 shadow-lg"
                  />
                ) : (
                  <div className="flex w-max items-center gap-1.5 rounded-full border border-[#DCE6F0] bg-white/95 px-3 py-1 text-xs font-bold whitespace-nowrap text-[#2B3544] shadow-lg">
                    <Landmark className="h-3.5 w-3.5 text-[#689EC4]" />
                    {getCapitalsLabel(currentCountry.id) || 'Capital'}
                  </div>
                )}
              </div>
              {hoveredCountry && (
                <div className="absolute top-4 left-0 w-max -translate-x-1/2 rounded-full border border-[#B8CEE0] bg-white/96 px-3 py-0.5 text-xs font-extrabold whitespace-nowrap text-[#2B3544] shadow-md">
                  {hoveredCountry.name}
                </div>
              )}
            </div>
          );
        })()}

      {/* Touch-screen Tap-to-Confirm pill for Outline mode (zero accidental drops!) */}
      {phase === 'playing' && !isRevealing && touchOutlineAim && mode === 'outline' && currentCountry && (
        <div className="pointer-events-auto absolute top-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#A6C4DD] bg-white/96 py-1 pr-1.5 pl-3.5 shadow-lg backdrop-blur-md">
          <span className="text-xs font-extrabold text-[#2B3544]">
            Place {currentCountry.name}?
          </span>
          <button
            type="button"
            onClick={() =>
              commitPlace(
                touchOutlineAim.x,
                touchOutlineAim.y,
                touchOutlineAim.screenPercent,
                null
              )
            }
            className="flex cursor-pointer items-center gap-1 rounded-full bg-[#3D5268] px-3 py-1 text-[11px] font-bold text-white active:scale-95"
          >
            <Check className="h-3.5 w-3.5" />
            Drop here
          </button>
        </div>
      )}

      {/* Touch-screen Tap-to-Confirm pill (never obscured by your fingertip!) */}
      {phase === 'playing' && selectedTouchCountry && showCountryLabelsOnHover && (
        <div className="pointer-events-auto absolute top-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#A6C4DD] bg-white/96 py-1 pr-1.5 pl-3.5 shadow-lg backdrop-blur-md">
          <span className="text-xs font-extrabold text-[#2B3544]">
            {selectedTouchCountry.name}
          </span>
          <button
            type="button"
            onClick={() =>
              commitPlace(
                selectedTouchCountry.x,
                selectedTouchCountry.y,
                selectedTouchCountry.screenPercent,
                selectedTouchCountry.id
              )
            }
            className="flex cursor-pointer items-center gap-1 rounded-full bg-[#3D5268] px-3 py-1 text-[11px] font-bold text-white active:scale-95"
          >
            <Check className="h-3.5 w-3.5" />
            Drop here
          </button>
        </div>
      )}

      {/* Unified Camera Controls: Zoom + Working 4-Way D-Pad + Continent Quick-Jump Bar */}
      {phase === 'playing' && (
        <div className="pointer-events-none absolute right-2.5 bottom-2.5 z-10 flex flex-col items-end gap-1.5 sm:right-4 sm:bottom-4">
          {/* D-Pad + Zoom cluster */}
          <div className="pointer-events-auto flex items-end gap-1.5">
            {/* Compact 4-way pan pad (only when zoomed in, works on touch hold & mouse hold!) */}
            {isZoomed && (
              <div className="grid grid-cols-3 gap-0.5 rounded-2xl border border-[#DCE6F0] bg-white/82 p-1 shadow-sm backdrop-blur-md">
                <span />
                <button
                  type="button"
                  aria-label="Pan up"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startPan(0, -1);
                  }}
                  onPointerUp={stopPan}
                  onPointerCancel={stopPan}
                  onPointerLeave={stopPan}
                  className={panBtnClass}
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <span />
                <button
                  type="button"
                  aria-label="Pan left"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startPan(-1, 0);
                  }}
                  onPointerUp={stopPan}
                  onPointerCancel={stopPan}
                  onPointerLeave={stopPan}
                  className={panBtnClass}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Reset view"
                  onClick={() => setTargetVb(baseVb)}
                  className={panBtnClass}
                  title="Reset view"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Pan right"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startPan(1, 0);
                  }}
                  onPointerUp={stopPan}
                  onPointerCancel={stopPan}
                  onPointerLeave={stopPan}
                  className={panBtnClass}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span />
                <button
                  type="button"
                  aria-label="Pan down"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    startPan(0, 1);
                  }}
                  onPointerUp={stopPan}
                  onPointerCancel={stopPan}
                  onPointerLeave={stopPan}
                  className={panBtnClass}
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
                <span />
              </div>
            )}

            {/* + / - zoom buttons */}
            <div className="flex flex-col gap-1 rounded-2xl border border-[#DCE6F0] bg-white/82 p-1 shadow-sm backdrop-blur-md">
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => zoomBy(0.62)}
                className={panBtnClass}
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => zoomBy(1.6)}
                className={panBtnClass}
              >
                <Minus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Continent quick-jump bar (world pool) */}
          {isWorldPool && (
            <div className="pointer-events-auto flex max-w-[60vw] flex-wrap justify-end gap-1">
              {CONTINENT_ZOOM_PRESETS.map((preset) => {
                const isActive =
                  Math.abs(targetVb.width - preset.viewBox.width) < 12 &&
                  Math.abs(targetVb.x - preset.viewBox.x) < 18;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => jumpToPreset(preset.viewBox)}
                    className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-xs backdrop-blur-md transition active:scale-95 ${
                      isActive
                        ? 'border-[#A6C9B6] bg-[#EDF7F1]/95 text-[#2F5E45]'
                        : 'border-[#DCE6F0] bg-white/88 text-[#53687E] hover:bg-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface CountryPromptCardProps {
  mode: GameMode;
  country: CountryDatum;
  swatch: PastelSwatch;
  showHint: boolean;
  onToggleHint: () => void;
  lastResult: PlacementResult | null;
  onDragStart: (e: React.PointerEvent) => void;
  isDragging: boolean;
}

export function CountryPromptCard({
  mode,
  country,
  swatch,
  showHint,
  onToggleHint,
  lastResult,
  onDragStart,
  isDragging,
}: CountryPromptCardProps) {
  const maxDim = Math.max(country.bbox.width, country.bbox.height);
  const padding = maxDim * 0.16;
  const previewVb = `${country.bbox.x - padding} ${country.bbox.y - padding} ${
    country.bbox.width + padding * 2
  } ${country.bbox.height + padding * 2}`;

  const flagUrl = getFlagUrl(country.id);
  const capitals = getCapitalsLabel(country.id);

  const formatKm = (km: number) => {
    if (km < 30) return 'Spot on!';
    if (km >= 1000) return `${(km / 1000).toFixed(1)}k km away`;
    return `${Math.round(km / 10) * 10} km away`;
  };

  return (
    <div className="pointer-events-auto flex w-[min(48vw,285px)] flex-col gap-1.5 sm:w-[305px] sm:gap-2">
      {/* Compact Last-Drop feedback pill (flag + capital + score in ALL modes!) */}
      {lastResult && (
        <div
          key={lastResult.placedAt}
          className="animate-pop-badge flex items-center justify-between gap-2 rounded-2xl border border-[#DCE6F0] bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-md"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {getFlagUrl(lastResult.countryId) ? (
              <img
                src={getFlagUrl(lastResult.countryId)!}
                alt={`${lastResult.countryName} flag`}
                className="h-4.5 w-6.5 shrink-0 rounded-[3px] border border-[#DCE5EE] object-cover"
              />
            ) : (
              <span
                className="h-3 w-3 shrink-0 rounded-full border"
                style={{
                  backgroundColor: lastResult.swatch.fill,
                  borderColor: lastResult.swatch.accent,
                }}
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold text-[#2B3544]">
                {lastResult.score < 1000 && (lastResult.mode === 'flag' || lastResult.mode === 'capital')
                  ? `Was ${lastResult.countryName}`
                  : lastResult.countryName}
              </p>
              <p className="truncate text-[9px] font-medium text-[#72859A]">
                {getCapitalsLabel(lastResult.countryId)
                  ? `${getCapitalsLabel(lastResult.countryId)} · `
                  : ''}
                {formatKm(lastResult.kmDistance)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {lastResult.timeDelta !== undefined && lastResult.timeDelta !== 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                  lastResult.timeDelta > 0
                    ? 'bg-[#E5F6EC] text-[#2F7A52]'
                    : 'bg-[#FDECEA] text-[#B04B43]'
                }`}
              >
                {lastResult.timeDelta > 0
                  ? `+${lastResult.timeDelta}s`
                  : `${lastResult.timeDelta}s`}
              </span>
            )}
            <span
              className="flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-extrabold"
              style={{
                backgroundColor: `${lastResult.swatch.fill}77`,
                color: lastResult.swatch.accent,
              }}
            >
              {lastResult.score === 1000 ? (
                <Sparkles className="h-2.5 w-2.5" />
              ) : (
                <MapPin className="h-2.5 w-2.5" />
              )}
              +{lastResult.score}
            </span>
          </div>
        </div>
      )}

      {/* Active Country Card */}
      <div className="hud-compact-card flex flex-col gap-2.5 rounded-3xl border border-[#DCE6F0] bg-white/92 p-3.5 shadow-[0_14px_40px_-14px_rgba(52,78,107,0.22)] backdrop-blur-md sm:p-4">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {mode === 'outline' && flagUrl && (
              <img
                src={flagUrl}
                alt={`${country.name} flag`}
                className="h-6 w-9 shrink-0 rounded-md border border-[#E2EAF2] object-cover shadow-xs"
              />
            )}
            <div className="min-w-0">
              <p className="text-[9px] font-bold tracking-[0.12em] text-[#7D8FA3] uppercase sm:text-[10px]">
                {mode === 'flag'
                  ? 'Match flag'
                  : mode === 'capital'
                    ? 'Find capital'
                    : 'Place country'}
              </p>
              {mode === 'outline' ? (
                <>
                  <h2 className="font-display truncate text-base leading-tight font-semibold text-[#2B3544] sm:text-xl">
                    {country.name}
                  </h2>
                  {capitals && (
                    <p className="flex items-center gap-1 truncate text-[10px] font-medium text-[#6B7E93]">
                      <Landmark className="h-2.5 w-2.5 shrink-0 text-[#91A4B8]" />
                      {capitals}
                    </p>
                  )}
                </>
              ) : mode === 'capital' ? (
                <h2 className="font-display truncate text-base leading-tight font-semibold text-[#2B3544] sm:text-xl">
                  {capitals || country.name}
                </h2>
              ) : (
                <h2 className="font-display text-sm leading-tight font-semibold text-[#2B3544] sm:text-lg">
                  Flag Drop
                </h2>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleHint}
            className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
              showHint
                ? 'border-[#C8DFD1] bg-[#EDF7F1] text-[#3F7659]'
                : 'border-[#E0E8F0] bg-[#F7FAFC] text-[#66798E] hover:bg-[#EFF4F8]'
            }`}
            title="Show continent hint (H)"
          >
            <Compass className="h-3 w-3" />
            {showHint ? country.region : 'Hint'}
          </button>
        </div>

        {/* Draggable Target Well */}
        <div
          onPointerDown={onDragStart}
          className={`hud-compact-well group relative flex h-24 items-center justify-center rounded-2xl border transition sm:h-28 ${
            isDragging
              ? 'cursor-grabbing border-dashed border-[#9DB6CD] bg-[#F1F6FB] opacity-55'
              : 'cursor-grab border-[#E2EAF2] bg-[#F6FAFD] hover:border-[#C5D8E8] hover:bg-[#F0F7FC]'
          }`}
          role="button"
          aria-label="Drag onto the map"
        >
          {mode === 'outline' ? (
            <svg viewBox={previewVb} className="h-[82%] w-[82%] overflow-visible">
              <path
                d={country.previewD}
                fill={swatch.fill}
                stroke={swatch.accent}
                strokeWidth={maxDim * 0.018}
                strokeLinejoin="round"
              />
            </svg>
          ) : mode === 'flag' && flagUrl ? (
            <img
              src={flagUrl}
              alt="Mystery country flag"
              draggable={false}
              className="h-[74%] max-w-[82%] rounded-xl border border-[#DCE5EE] object-contain shadow-sm"
            />
          ) : (
            <div className="flex flex-col items-center gap-1 px-3 text-center">
              <Landmark className="h-6 w-6 text-[#689EC4]" />
              <span className="font-display text-sm font-semibold text-[#2B3544] sm:text-lg">
                {capitals}
              </span>
            </div>
          )}

          {!isDragging && (
            <div className="pointer-events-none absolute right-2 bottom-1.5 hidden items-center gap-1 rounded-full bg-white/85 px-1.5 py-0.5 text-[9px] font-semibold text-[#66798E] shadow-xs sm:flex">
              <Hand className="h-2.5 w-2.5" />
              Drag
            </div>
          )}
        </div>

        {/* Instruction hint (desktop only to save mobile vertical space) */}
        <div className="hidden items-center justify-center gap-1.5 text-[10px] font-medium text-[#6B7E93] sm:flex">
          <MousePointerClick className="h-3 w-3 text-[#8BA2B8]" />
          <span>
            {mode === 'outline'
              ? 'Click on the map or drag the shape'
              : 'Hover or tap a country, then drop'}
          </span>
        </div>
      </div>
    </div>
  );
}
