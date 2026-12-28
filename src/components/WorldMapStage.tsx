import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Hand,
  Landmark,
  MapPin,
  MousePointerClick,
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
  AUTO_ZOOM_ZONES,
  MENU_PREVIEW_COUNTRIES,
  PASTEL_PALETTE,
  getRegionViewBox,
  isIn197Pool,
} from '../data/gameConfig';
import { wrappedDx } from '../utils/scoring';
import { MagnifierLens } from './MagnifierLens';
import type {
  DifficultyMode,
  GameMode,
  GamePhase,
  PastelSwatch,
  PlacementResult,
  RegionFilter,
} from '../types/game';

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
  isDraggingFromCard: boolean;
  externalPointer: { clientX: number; clientY: number } | null;
  onPlace: (
    x: number,
    y: number,
    screenPercent: { x: number; y: number },
    hitCountryId: string | null
  ) => void;
}

function getCountryIdAtPoint(clientX: number, clientY: number): string | null {
  const els = document.elementsFromPoint(clientX, clientY);
  for (const el of els) {
    const id = el.getAttribute('data-country-id');
    if (id) return id;
  }
  return null;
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
  isDraggingFromCard,
  externalPointer,
  onPlace,
}: WorldMapStageProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);
  const [hoverClient, setHoverClient] = useState<{ clientX: number; clientY: number } | null>(null);
  const [hoveredCountryId, setHoveredCountryId] = useState<string | null>(null);
  const [activeLensId, setActiveLensId] = useState<string | null>(null);
  const [pinnedLensId, setPinnedLensId] = useState<string | null>(null);
  const [lensCenter, setLensCenter] = useState<{ x: number; y: number }>({
    x: 500,
    y: 250,
  });
  const [lensScreenPos, setLensScreenPos] = useState<{ left: number; top: number }>({
    left: typeof window !== 'undefined' ? window.innerWidth / 2 : 600,
    top: typeof window !== 'undefined' ? window.innerHeight / 2 : 400,
  });
  const [holdLensForReveal, setHoldLensForReveal] = useState(false);

  // Release temporary lens hold once the slide-home reveal completes
  useEffect(() => {
    if (!activeReveal && holdLensForReveal) {
      setHoldLensForReveal(false);
      if (!pinnedLensId) {
        setActiveLensId(null);
      }
    }
  }, [activeReveal, holdLensForReveal, pinnedLensId]);

  const isWorldView = region === 'classic' || region === 'world';
  const vb = useMemo(() => {
    if (phase === 'menu') {
      return {
        x: MAP_VIEWBOX.x,
        y: MAP_VIEWBOX.y,
        width: MAP_VIEWBOX.width,
        height: MAP_VIEWBOX.height,
      };
    }
    return getRegionViewBox(region);
  }, [phase, region]);

  const effectiveLensId = pinnedLensId ?? activeLensId;
  const effectiveLensZone = useMemo(() => {
    if (phase !== 'playing' || !isWorldView || !effectiveLensId) return null;
    return AUTO_ZOOM_ZONES.find((z) => z.id === effectiveLensId) || null;
  }, [effectiveLensId, isWorldView, phase]);

  useEffect(() => {
    if (phase !== 'playing') {
      setHoverPoint(null);
      setHoverClient(null);
      setHoveredCountryId(null);
      setActiveLensId(null);
      setPinnedLensId(null);
    }
  }, [phase]);

  const svgToClient = (svgX: number, svgY: number): { left: number; top: number } => {
    const svg = svgRef.current;
    if (!svg) {
      return {
        left: typeof window !== 'undefined' ? window.innerWidth / 2 : 600,
        top: typeof window !== 'undefined' ? window.innerHeight / 2 : 400,
      };
    }
    const ctm = svg.getScreenCTM();
    if (!ctm) {
      return { left: window.innerWidth / 2, top: window.innerHeight / 2 };
    }
    const pt = svg.createSVGPoint();
    pt.x = svgX;
    pt.y = svgY;
    const screenPt = pt.matrixTransform(ctm);
    return { left: screenPt.x, top: screenPt.y };
  };

  const openLens = (zoneId: string, pin = false) => {
    const zone = AUTO_ZOOM_ZONES.find((z) => z.id === zoneId);
    if (!zone) return;
    setLensCenter({ x: zone.cx, y: zone.cy });
    setLensScreenPos(svgToClient(zone.cx, zone.cy));
    if (pin) {
      setPinnedLensId(zoneId);
      setActiveLensId(null);
    } else {
      setActiveLensId(zoneId);
    }
  };

  const closeLens = () => {
    setActiveLensId(null);
    setPinnedLensId(null);
  };

  const panLens = (dx: number, dy: number) => {
    setLensCenter((prev) => ({
      x: Math.min(MAP_VIEWBOX.width - 20, Math.max(20, prev.x + dx)),
      y: Math.min(MAP_VIEWBOX.height - 20, Math.max(20, prev.y + dy)),
    }));
  };

  // Trigger opening the magnifying lens when hovering/dragging near one of the 4 dense hotspots
  const checkHotspotTrigger = (pt: { x: number; y: number } | null) => {
    if (!isWorldView || phase !== 'playing' || effectiveLensZone || !pt) return;
    for (const z of AUTO_ZOOM_ZONES) {
      if (Math.hypot(pt.x - z.cx, pt.y - z.cy) <= z.triggerRadius) {
        openLens(z.id, false);
        return;
      }
    }
  };

  const showBorders =
    phase === 'menu' ||
    mode === 'flag' ||
    mode === 'capital' ||
    difficulty === 'easy';

  const showCountryLabelsOnHover =
    phase === 'playing' && (mode === 'flag' || mode === 'capital');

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

  const dragSvgPoint = useMemo(() => {
    if (!isDraggingFromCard || !externalPointer) return null;
    const pt = clientToSvg(externalPointer.clientX, externalPointer.clientY);
    if (!pt) return null;
    if (
      pt.x < vb.x - 40 ||
      pt.x > vb.x + vb.width + 40 ||
      pt.y < vb.y - 40 ||
      pt.y > vb.y + vb.height + 40
    ) {
      return null;
    }
    return pt;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDraggingFromCard, externalPointer, vb]);

  // Also track hovered country & hotspot trigger under dragged flag/capital/outline
  useEffect(() => {
    if (isDraggingFromCard && externalPointer) {
      const pt = clientToSvg(externalPointer.clientX, externalPointer.clientY);
      checkHotspotTrigger(pt);
      if (showCountryLabelsOnHover && !effectiveLensZone) {
        const hitId = getCountryIdAtPoint(
          externalPointer.clientX,
          externalPointer.clientY
        );
        setHoveredCountryId(hitId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCountryLabelsOnHover, isDraggingFromCard, externalPointer, effectiveLensZone]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phase !== 'playing' || isDraggingFromCard) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    setHoverPoint(pt);
    setHoverClient({ clientX: e.clientX, clientY: e.clientY });
    checkHotspotTrigger(pt);
    if (showCountryLabelsOnHover && !effectiveLensZone) {
      setHoveredCountryId(getCountryIdAtPoint(e.clientX, e.clientY));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phase !== 'playing' || isDraggingFromCard) return;
    if (e.button !== 0) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pt) return;
    const hitId = getCountryIdAtPoint(e.clientX, e.clientY);
    const screenPercent = {
      x: (e.clientX / window.innerWidth) * 100,
      y: (e.clientY / window.innerHeight) * 100,
    };
    closeLens();
    onPlace(pt.x, pt.y, screenPercent, hitId);
  };

  const handlePointerLeave = () => {
    setHoverPoint(null);
    setHoverClient(null);
    setHoveredCountryId(null);
  };

  // Listen for drag-release dropped from CountryPromptCard (give MagnifierLens first chance!)
  useEffect(() => {
    const handler = (e: CustomEvent<{ clientX: number; clientY: number }>) => {
      if (phase !== 'playing') return;
      if (effectiveLensZone) {
        const lensEvent = new CustomEvent('atlas-lens-drop', {
          detail: e.detail,
          cancelable: true,
        });
        window.dispatchEvent(lensEvent);
        return;
      }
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
      const screenPercent = {
        x: (clientX / window.innerWidth) * 100,
        y: (clientY / window.innerHeight) * 100,
      };
      closeLens();
      onPlace(pt.x, pt.y, screenPercent, hitId);
    };
    window.addEventListener('atlas-drop-release', handler as EventListener);
    return () => window.removeEventListener('atlas-drop-release', handler as EventListener);
  });

  const hoveredCountry = useMemo(() => {
    if (!hoveredCountryId) return null;
    return COUNTRIES.find((c) => c.id === hoveredCountryId) || null;
  }, [hoveredCountryId]);

  const latLines = [90, 170, 250, 330, 410];
  const lonLines = [120, 240, 360, 480, 600, 720, 840];

  const strokeScale = vb.width / MAP_VIEWBOX.width;
  const coastStrokeWidth = Math.max(0.32, 0.72 * strokeScale);
  const borderStrokeWidth =
    mode === 'flag' || mode === 'capital'
      ? Math.max(0.38, 0.8 * strokeScale)
      : Math.max(0.24, 0.52 * strokeScale);
  const borderStrokeColor =
    mode === 'flag' || mode === 'capital' ? '#8CA4BA' : '#C8D6E3';

  const activeGhostPoint = isDraggingFromCard ? dragSvgPoint : hoverPoint;
  const activeGhostTranslate =
    mode === 'outline' && activeGhostPoint && currentCountry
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

  const flagUrl =
    currentCountry && mode === 'flag' ? getFlagUrl(currentCountry.id) : null;

  return (
    <div
      className="relative h-full w-full select-none overflow-hidden"
      onPointerMove={(e) => {
        if (phase === 'playing' && !isDraggingFromCard && mode !== 'outline') {
          setHoverClient({ clientX: e.clientX, clientY: e.clientY });
        }
      }}
    >
      <svg
        ref={svgRef}
        viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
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
              dy="2.5"
              stdDeviation={Math.max(1.2, 3 * strokeScale)}
              floodColor="#3F5670"
              floodOpacity="0.25"
            />
          </filter>
        </defs>

        {/* Subtle pastel graticule lines */}
        <g
          stroke="#D4E2EE"
          strokeWidth={Math.max(0.25, 0.7 * strokeScale)}
          strokeDasharray={`${3 * strokeScale} ${5 * strokeScale}`}
          opacity="0.6"
        >
          {latLines.map((y) => (
            <line key={`lat-${y}`} x1={-120} y1={y} x2={MAP_VIEWBOX.width + 120} y2={y} />
          ))}
          {lonLines.map((x) => (
            <line key={`lon-${x}`} x1={x} y1={-120} x2={x} y2={MAP_VIEWBOX.height + 120} />
          ))}
        </g>

        {/* BASE LAYER: Dissolved coastlines (Outline Normal) OR country borders */}
        {!showBorders ? (
          <g>
            <path
              d={LAND_OUTLINE_PATH}
              fill="#F7F4EE"
              stroke="#B8C9D8"
              strokeWidth={coastStrokeWidth}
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
                  strokeWidth={Math.max(0.32, 0.75 * strokeScale)}
                  strokeLinejoin="round"
                />
              );
            })}

            {activeReveal && revealCountry && (
              <path
                d={revealCountry.d}
                fill={`${activeReveal.swatch.fill}55`}
                stroke={activeReveal.swatch.stroke}
                strokeWidth={Math.max(0.4, 0.9 * strokeScale)}
                strokeDasharray={`${2.2 * strokeScale} ${2.2 * strokeScale}`}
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
                showCountryLabelsOnHover && in197 && hoveredCountryId === country.id;
              const menuIdx =
                phase === 'menu' ? MENU_PREVIEW_COUNTRIES[country.id] : undefined;
              const menuSwatch =
                menuIdx !== undefined ? PASTEL_PALETTE[menuIdx] : null;

              let fill = in197 ? '#F7F4EE' : '#F1EEE7';
              let stroke = in197 ? borderStrokeColor : '#D5DFE8';
              let sw = in197 ? borderStrokeWidth : Math.max(0.22, 0.45 * strokeScale);

              if (menuSwatch) {
                fill = menuSwatch.fill;
                stroke = menuSwatch.stroke;
                sw = Math.max(0.32, 0.65 * strokeScale);
              } else if (placed && !isActiveReveal) {
                fill = placed.swatch.fill;
                stroke = placed.swatch.stroke;
                sw = Math.max(0.35, 0.72 * strokeScale);
              } else if (isActiveReveal) {
                fill = '#EEF5F0';
                stroke = activeReveal.swatch.stroke;
                sw = Math.max(0.4, 0.85 * strokeScale);
              }

              if (isHovered && !placed) {
                fill = '#E6F1FA';
                stroke = '#5685AD';
                sw = Math.max(0.48, 1.05 * strokeScale);
              }

              return (
                <path
                  key={country.id}
                  data-country-id={in197 ? country.id : undefined}
                  d={country.d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={sw}
                  strokeLinejoin="round"
                  className={
                    showCountryLabelsOnHover && in197
                      ? 'transition-colors duration-100'
                      : undefined
                  }
                  strokeDasharray={
                    isActiveReveal
                      ? `${2.2 * strokeScale} ${2.2 * strokeScale}`
                      : undefined
                  }
                />
              );
            })}

            {/* Clickable dot markers for small / microstate countries in the 197 pool (ALL modes!) */}
            {phase !== 'menu' &&
              COUNTRIES.filter((c) => isIn197Pool(c.name) && c.area < 30).map((country) => {
                const placed = placedMap.get(country.id);
                const isActiveReveal = activeReveal?.countryId === country.id;
                const isHovered =
                  showCountryLabelsOnHover && hoveredCountryId === country.id;
                const r = isHovered
                  ? Math.max(2.3, 4.4 * strokeScale)
                  : Math.max(1.8, 3.2 * strokeScale);

                let fill = '#FFFFFF';
                let stroke = '#6E88A1';

                if (placed && !isActiveReveal) {
                  fill = placed.swatch.fill;
                  stroke = placed.swatch.accent;
                } else if (isActiveReveal) {
                  fill = activeReveal.swatch.fill;
                  stroke = activeReveal.swatch.accent;
                } else if (isHovered) {
                  fill = '#DCECF9';
                  stroke = '#42739C';
                }

                return (
                  <circle
                    key={`marker-${country.id}`}
                    data-country-id={showCountryLabelsOnHover ? country.id : undefined}
                    cx={country.anchor.x}
                    cy={country.anchor.y}
                    r={r}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={Math.max(0.45, 0.95 * strokeScale)}
                    className="transition-all duration-100"
                  />
                );
              })}
          </g>
        )}

        {/* Pin markers for tiny countries in Outline Normal mode (coastlines only) */}
        {!showBorders && (
          <g>
            {COUNTRIES.filter((c) => isIn197Pool(c.name) && c.area < 30).map((country) => {
              const placed = placedMap.get(country.id);
              const isActiveReveal = activeReveal?.countryId === country.id;
              return (
                <circle
                  key={`norm-marker-${country.id}`}
                  cx={country.anchor.x}
                  cy={country.anchor.y}
                  r={Math.max(1.7, 3.0 * strokeScale)}
                  fill={placed && !isActiveReveal ? placed.swatch.fill : isActiveReveal ? activeReveal.swatch.fill : '#FFFFFF'}
                  stroke={placed && !isActiveReveal ? placed.swatch.accent : isActiveReveal ? activeReveal.swatch.accent : '#7A93AA'}
                  strokeWidth={Math.max(0.42, 0.88 * strokeScale)}
                />
              );
            })}
          </g>
        )}

        {/* Background reveal connector line (runs smoothly even after advancing to next country!) */}
        {activeReveal && (
          <g pointerEvents="none">
            {activeReveal.svgDistance > 1 && (
              <line
                x1={activeReveal.guess.x}
                y1={activeReveal.guess.y}
                x2={revealLineEndX}
                y2={activeReveal.actual.y}
                stroke={activeReveal.swatch.accent}
                strokeWidth={Math.max(0.7, 1.8 * strokeScale)}
                strokeDasharray={`${3.5 * strokeScale} ${3.5 * strokeScale}`}
                strokeLinecap="round"
                opacity={0.78}
              />
            )}
            <circle
              cx={activeReveal.guess.x}
              cy={activeReveal.guess.y}
              r={Math.max(1.4, 3.6 * strokeScale)}
              fill="#FFFFFF"
              stroke={activeReveal.swatch.accent}
              strokeWidth={Math.max(0.65, 1.5 * strokeScale)}
            />
            <circle
              cx={activeReveal.actual.x}
              cy={activeReveal.actual.y}
              r={Math.max(1.2, 3.0 * strokeScale)}
              fill={activeReveal.swatch.accent}
              opacity={isSlidingHome ? 0.95 : 0.65}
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
            className={isSlidingHome ? 'animate-settle-pulse' : undefined}
          >
            <path
              d={revealCountry.d}
              fill={activeReveal.swatch.fill}
              stroke={activeReveal.swatch.accent}
              strokeWidth={Math.max(0.45, 1.15 * strokeScale)}
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Prominent country name callout (+ flag or capital) on misses in Flag / Capital modes */}
        {activeReveal &&
          ((activeReveal.mode ?? mode) === 'flag' ||
            (activeReveal.mode ?? mode) === 'capital') &&
          activeReveal.score < 1000 && (() => {
            const revealMode = activeReveal.mode ?? mode;
            const clampedX = Math.min(
              vb.x + vb.width - 14 * strokeScale,
              Math.max(vb.x + 14 * strokeScale, activeReveal.actual.x)
            );
            const anchor =
              activeReveal.actual.x > vb.x + vb.width - 90 * strokeScale
                ? 'end'
                : activeReveal.actual.x < vb.x + 90 * strokeScale
                  ? 'start'
                  : 'middle';
            const labelY = Math.max(
              vb.y + 18 * strokeScale,
              activeReveal.actual.y - 12 * strokeScale
            );
            const revealFlagUrl =
              revealMode === 'flag' ? getFlagUrl(activeReveal.countryId) : null;
            const revealCapital =
              revealMode === 'capital'
                ? getCapitalsLabel(activeReveal.countryId)
                : '';
            const flagW = 24 * strokeScale;
            const flagH = 16 * strokeScale;
            const flagX =
              anchor === 'end'
                ? clampedX - flagW
                : anchor === 'start'
                  ? clampedX
                  : clampedX - flagW / 2;
            const flagY = labelY + 5 * strokeScale;

            return (
              <g pointerEvents="none">
                <circle
                  cx={activeReveal.actual.x}
                  cy={activeReveal.actual.y}
                  r={Math.max(3.5, 8 * strokeScale)}
                  fill="none"
                  stroke={activeReveal.swatch.accent}
                  strokeWidth={Math.max(0.9, 2 * strokeScale)}
                  opacity={0.95}
                />
                <text
                  x={clampedX}
                  y={labelY}
                  textAnchor={anchor}
                  fontSize={Math.max(5.5, 14 * strokeScale)}
                  fontWeight={800}
                  fill="#2B3544"
                  stroke="#FFFFFF"
                  strokeWidth={Math.max(1.8, 4.2 * strokeScale)}
                  strokeLinejoin="round"
                  style={{ paintOrder: 'stroke fill' }}
                >
                  {activeReveal.countryName}
                </text>

                {revealMode === 'flag' && revealFlagUrl && (
                  <g>
                    <rect
                      x={flagX - 1.2 * strokeScale}
                      y={flagY - 1.2 * strokeScale}
                      width={flagW + 2.4 * strokeScale}
                      height={flagH + 2.4 * strokeScale}
                      rx={2.2 * strokeScale}
                      fill="#FFFFFF"
                      stroke={activeReveal.swatch.accent}
                      strokeWidth={Math.max(0.5, 1 * strokeScale)}
                    />
                    <image
                      href={revealFlagUrl}
                      x={flagX}
                      y={flagY}
                      width={flagW}
                      height={flagH}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </g>
                )}

                {revealMode === 'capital' && revealCapital && (
                  <text
                    x={clampedX}
                    y={labelY + 13 * strokeScale}
                    textAnchor={anchor}
                    fontSize={Math.max(4.2, 10.5 * strokeScale)}
                    fontWeight={700}
                    fill="#4A5F75"
                    stroke="#FFFFFF"
                    strokeWidth={Math.max(1.4, 3.4 * strokeScale)}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke fill' }}
                  >
                    {revealCapital}
                  </text>
                )}
              </g>
            );
          })()}

        {/* Interactive translucent ghost country outline (Outline mode only, hidden when lens is active) */}
        {phase === 'playing' &&
          mode === 'outline' &&
          !effectiveLensZone &&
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
                fillOpacity={0.52}
                stroke={currentSwatch.accent}
                strokeWidth={Math.max(0.45, 1.2 * strokeScale)}
                strokeLinejoin="round"
              />
              <circle
                cx={currentCountry.anchor.x}
                cy={currentCountry.anchor.y}
                r={Math.max(1.0, 2.6 * strokeScale)}
                fill="#FFFFFF"
                stroke={currentSwatch.accent}
                strokeWidth={Math.max(0.4, 1.0 * strokeScale)}
              />
            </g>
          )}
      </svg>

      {/* Floating flag / capital badge + hovered country name right around the cursor! */}
      {phase === 'playing' &&
        currentCountry &&
        mode !== 'outline' &&
        (externalPointer ?? hoverClient) && (() => {
          const ptr = (externalPointer ?? hoverClient)!;
          return (
            <div
              className="pointer-events-none fixed z-30"
              style={{ left: ptr.clientX, top: ptr.clientY }}
            >
              {/* Flag or capital floating above cursor */}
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

              {/* Hovered country name floating right below cursor (never obscured by magnifier!) */}
              {hoveredCountry && (
                <div className="absolute top-4 left-0 w-max -translate-x-1/2 rounded-full border border-[#B8CEE0] bg-white/96 px-3 py-0.5 text-xs font-extrabold whitespace-nowrap text-[#2B3544] shadow-md">
                  {hoveredCountry.name}
                </div>
              )}
            </div>
          );
        })()}
      {/* Circular Magnifying Glass Lens (super smooth, non-scaling borders & crisp constant-size pins!) */}
      {effectiveLensZone && (
        <MagnifierLens
          center={lensCenter}
          screenPos={lensScreenPos}
          label={effectiveLensZone.label}
          pinned={pinnedLensId !== null}
          mode={mode}
          difficulty={difficulty}
          currentCountry={currentCountry}
          currentSwatch={currentSwatch}
          placedMap={placedMap}
          activeReveal={activeReveal}
          isSlidingHome={isSlidingHome}
          hoveredCountryId={hoveredCountryId}
          isDraggingFromCard={isDraggingFromCard}
          externalPointer={externalPointer}
          onHoverCountry={setHoveredCountryId}
          onPlace={(x, y, sp, hitId) => {
            // Keep the lens open for the slide-home reveal if the true country is inside the zoomed view!
            const targetInLens =
              currentCountry !== null &&
              Math.hypot(
                currentCountry.anchor.x - lensCenter.x,
                currentCountry.anchor.y - lensCenter.y
              ) <= 41;
            if (targetInLens) {
              setHoldLensForReveal(true);
            } else {
              setHoldLensForReveal(false);
              closeLens();
            }
            onPlace(x, y, sp, hitId);
          }}
          onPan={panLens}
          onClose={() => {
            setHoldLensForReveal(false);
            closeLens();
          }}
          onMouseLeaveLens={() => {
            if (!holdLensForReveal) closeLens();
          }}
        />
      )}

      {/* Touch-friendly hotspot quick-zoom pills (bottom-right, world view only) */}
      {phase === 'playing' && isWorldView && (
        <div className="pointer-events-auto absolute right-3 bottom-4 z-10 flex flex-wrap justify-end gap-1">
          <button
            type="button"
            onClick={closeLens}
            className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-bold shadow-xs backdrop-blur-md transition ${
              !effectiveLensId
                ? 'border-[#B8CFEF] bg-[#EDF4FC]/95 text-[#2E5278]'
                : 'border-[#DCE6F0] bg-white/85 text-[#5D7186] hover:bg-white'
            }`}
          >
            World
          </button>
          {AUTO_ZOOM_ZONES.map((z) => {
            const active = effectiveLensId === z.id;
            return (
              <button
                key={z.id}
                type="button"
                onClick={() =>
                  active && pinnedLensId === z.id ? closeLens() : openLens(z.id, true)
                }
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-bold shadow-xs backdrop-blur-md transition ${
                  active
                    ? 'border-[#A6C9B6] bg-[#EDF7F1]/95 text-[#2F5E45]'
                    : 'border-[#DCE6F0] bg-white/85 text-[#5D7186] hover:bg-white'
                }`}
              >
                {z.label}
              </button>
            );
          })}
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
    <div className="pointer-events-auto flex w-[min(92vw,315px)] flex-col gap-2.5">
      {/* Compact Last-Drop feedback pill (shows flag + capital + score in ALL modes!) */}
      {lastResult && (
        <div
          key={lastResult.placedAt}
          className="animate-pop-badge flex items-center justify-between gap-2 rounded-2xl border border-[#DCE6F0] bg-white/92 px-3 py-2 shadow-sm backdrop-blur-md"
        >
          <div className="flex min-w-0 items-center gap-2">
            {getFlagUrl(lastResult.countryId) ? (
              <img
                src={getFlagUrl(lastResult.countryId)!}
                alt={`${lastResult.countryName} flag`}
                className="h-5 w-7.5 shrink-0 rounded-[4px] border border-[#DCE5EE] object-cover shadow-xs"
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
              <p className="truncate text-xs font-bold text-[#2B3544]">
                {lastResult.score < 1000 && (mode === 'flag' || mode === 'capital')
                  ? `It was ${lastResult.countryName}`
                  : lastResult.countryName}
              </p>
              <p className="truncate text-[10px] font-medium text-[#72859A]">
                {getCapitalsLabel(lastResult.countryId)
                  ? `${getCapitalsLabel(lastResult.countryId)} · `
                  : ''}
                {formatKm(lastResult.kmDistance)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {lastResult.timeDelta !== undefined && lastResult.timeDelta !== 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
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
              className="flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-extrabold"
              style={{
                backgroundColor: `${lastResult.swatch.fill}77`,
                color: lastResult.swatch.accent,
              }}
            >
              {lastResult.score === 1000 ? (
                <Sparkles className="h-3 w-3" />
              ) : (
                <MapPin className="h-3 w-3" />
              )}
              +{lastResult.score}
            </span>
          </div>
        </div>
      )}

      {/* Active Country Card */}
      <div className="flex flex-col gap-3 rounded-3xl border border-[#DCE6F0] bg-white/90 p-4 shadow-[0_14px_40px_-14px_rgba(52,78,107,0.22)] backdrop-blur-md">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {mode === 'outline' && flagUrl && (
              <img
                src={flagUrl}
                alt={`${country.name} flag`}
                className="h-7 w-10 shrink-0 rounded-md border border-[#E2EAF2] object-cover shadow-xs"
              />
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.14em] text-[#7D8FA3] uppercase">
                {mode === 'flag'
                  ? 'Which country is this?'
                  : mode === 'capital'
                    ? 'Find this capital'
                    : 'Place this country'}
              </p>
              {mode === 'outline' ? (
                <>
                  <h2 className="font-display truncate text-xl leading-tight font-semibold text-[#2B3544]">
                    {country.name}
                  </h2>
                  {capitals && (
                    <p className="flex items-center gap-1 truncate text-[11px] font-medium text-[#6B7E93]">
                      <Landmark className="h-3 w-3 shrink-0 text-[#91A4B8]" />
                      {capitals}
                    </p>
                  )}
                </>
              ) : mode === 'capital' ? (
                <h2 className="font-display text-xl leading-tight font-semibold text-[#2B3544]">
                  {capitals || country.name}
                </h2>
              ) : (
                <h2 className="font-display text-lg leading-tight font-semibold text-[#2B3544]">
                  Flag Drop
                </h2>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleHint}
            className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
              showHint
                ? 'border-[#C8DFD1] bg-[#EDF7F1] text-[#3F7659]'
                : 'border-[#E0E8F0] bg-[#F7FAFC] text-[#66798E] hover:bg-[#EFF4F8]'
            }`}
            title="Show continent hint (H)"
          >
            <Compass className="h-3.5 w-3.5" />
            {showHint ? country.region : 'Hint'}
          </button>
        </div>

        {/* Draggable Target Well */}
        <div
          onPointerDown={onDragStart}
          className={`group relative flex h-24 items-center justify-center rounded-2xl border transition sm:h-28 ${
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
            <div className="flex flex-col items-center gap-1 px-4 text-center">
              <Landmark className="h-7 w-7 text-[#689EC4]" />
              <span className="font-display text-lg font-semibold text-[#2B3544]">
                {capitals}
              </span>
            </div>
          )}

          {!isDragging && (
            <div className="pointer-events-none absolute right-2.5 bottom-2 flex items-center gap-1 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-[#66798E] shadow-xs">
              <Hand className="h-3 w-3" />
              Drag
            </div>
          )}
        </div>

        {/* Instruction hint */}
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#6B7E93]">
          <MousePointerClick className="h-3.5 w-3.5 text-[#8BA2B8]" />
          <span>
            {mode === 'outline'
              ? 'Click on the map or drag the shape'
              : 'Hover countries to see names, then click or drag'}
          </span>
        </div>
      </div>
    </div>
  );
}
