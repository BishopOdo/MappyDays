import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Hand,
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
import {
  MENU_PREVIEW_COUNTRIES,
  PASTEL_PALETTE,
  getRegionViewBox,
} from '../data/gameConfig';
import type {
  DifficultyMode,
  GamePhase,
  PastelSwatch,
  PlacementResult,
  RegionFilter,
} from '../types/game';

interface WorldMapStageProps {
  phase: GamePhase;
  difficulty: DifficultyMode;
  region: RegionFilter;
  currentCountry: CountryDatum | null;
  currentSwatch: PastelSwatch;
  placedMap: Map<string, PlacementResult>;
  activeReveal: PlacementResult | null;
  isSlidingHome: boolean;
  isDraggingFromCard: boolean;
  externalPointer: { clientX: number; clientY: number } | null;
  onPlace: (x: number, y: number) => void;
}

export function WorldMapStage({
  phase,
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

  // Auto-frame the map based on the selected region pool (menu shows whole world)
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

  // Clear hover point when leaving playing phase
  useEffect(() => {
    if (phase !== 'playing') {
      setHoverPoint(null);
    }
  }, [phase]);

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

  // Track external drag coordinates from CountryPromptCard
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

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phase === 'playing' && !isDraggingFromCard) {
      const pt = clientToSvg(e.clientX, e.clientY);
      setHoverPoint(pt);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phase !== 'playing' || isDraggingFromCard) return;
    if (e.button !== 0) return;

    const pt = clientToSvg(e.clientX, e.clientY);
    if (pt) {
      onPlace(pt.x, pt.y);
    }
  };

  const handlePointerLeave = () => {
    setHoverPoint(null);
  };

  // Listen for drag-release dropped from CountryPromptCard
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
      if (pt) {
        onPlace(pt.x, pt.y);
      }
    };
    window.addEventListener('atlas-drop-release', handler as EventListener);
    return () => window.removeEventListener('atlas-drop-release', handler as EventListener);
  });

  // Gentle decorative graticule grid lines in SVG space
  const latLines = [90, 170, 250, 330, 410];
  const lonLines = [120, 240, 360, 480, 600, 720, 840];

  // Keep strokes crisp regardless of whether the whole world or a zoomed region is framed
  const strokeScale = vb.width / MAP_VIEWBOX.width;
  const coastStrokeWidth = Math.max(0.32, 0.72 * strokeScale);
  const borderStrokeWidth = Math.max(0.24, 0.5 * strokeScale);

  const activeGhostPoint = isDraggingFromCard ? dragSvgPoint : hoverPoint;
  const activeGhostTranslate =
    activeGhostPoint && currentCountry
      ? `translate(${activeGhostPoint.x - currentCountry.anchor.x}, ${
          activeGhostPoint.y - currentCountry.anchor.y
        })`
      : null;

  // Reveal sliding country
  const revealCountry = useMemo(() => {
    if (!activeReveal) return null;
    return COUNTRIES.find((c) => c.id === activeReveal.countryId) || null;
  }, [activeReveal]);

  const revealOffset = activeReveal
    ? isSlidingHome
      ? { x: 0, y: 0 }
      : {
          x: activeReveal.guess.x - activeReveal.actual.x,
          y: activeReveal.guess.y - activeReveal.actual.y,
        }
    : null;

  const showBorders = phase === 'menu' || difficulty === 'easy';

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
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

        {/* BASE LAYER: Either dissolved coastal landmass ONLY (Normal mode) or full country borders (Easy mode / Menu) */}
        {!showBorders ? (
          <g>
            {/* Dissolved landmass coastal outline ONLY — no internal country borders! */}
            <path
              d={LAND_OUTLINE_PATH}
              fill="#F7F4EE"
              stroke="#B8C9D8"
              strokeWidth={coastStrokeWidth}
              strokeLinejoin="round"
            />

            {/* Previously placed countries appear in soft pastel on top of the landmass */}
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

            {/* Subtle dashed target footprint during reveal */}
            {phase === 'revealing' && activeReveal && revealCountry && (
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
              const placed = placedMap.get(country.id);
              const isActiveReveal = activeReveal?.countryId === country.id;
              const menuIdx =
                phase === 'menu' ? MENU_PREVIEW_COUNTRIES[country.id] : undefined;
              const menuSwatch =
                menuIdx !== undefined ? PASTEL_PALETTE[menuIdx] : null;

              let fill = '#F7F4EE';
              let stroke = '#C8D6E3';
              let sw = borderStrokeWidth;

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

              return (
                <path
                  key={country.id}
                  d={country.d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={sw}
                  strokeLinejoin="round"
                  strokeDasharray={
                    isActiveReveal
                      ? `${2.2 * strokeScale} ${2.2 * strokeScale}`
                      : undefined
                  }
                />
              );
            })}
          </g>
        )}

        {/* Connector line from user's guess to the actual country position */}
        {phase === 'revealing' && activeReveal && (
          <g pointerEvents="none">
            <line
              x1={activeReveal.guess.x}
              y1={activeReveal.guess.y}
              x2={activeReveal.actual.x}
              y2={activeReveal.actual.y}
              stroke={activeReveal.swatch.accent}
              strokeWidth={Math.max(0.7, 1.8 * strokeScale)}
              strokeDasharray={`${3.5 * strokeScale} ${3.5 * strokeScale}`}
              strokeLinecap="round"
              opacity={0.82}
            />
            <circle
              cx={activeReveal.guess.x}
              cy={activeReveal.guess.y}
              r={Math.max(1.4, 3.8 * strokeScale)}
              fill="#FFFFFF"
              stroke={activeReveal.swatch.accent}
              strokeWidth={Math.max(0.65, 1.6 * strokeScale)}
            />
            <circle
              cx={activeReveal.actual.x}
              cy={activeReveal.actual.y}
              r={Math.max(1.2, 3.2 * strokeScale)}
              fill={activeReveal.swatch.accent}
              opacity={isSlidingHome ? 0.95 : 0.65}
            />
          </g>
        )}

        {/* Sliding reveal country (smoothly glides from guess -> true position) */}
        {phase === 'revealing' && activeReveal && revealCountry && revealOffset && (
          <g
            pointerEvents="none"
            style={{
              transform: `translate(${revealOffset.x}px, ${revealOffset.y}px)`,
              transition: isSlidingHome
                ? 'transform 950ms cubic-bezier(0.22, 1, 0.36, 1)'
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

        {/* Interactive ghost country outline following cursor or drag */}
        {phase === 'playing' && currentCountry && activeGhostTranslate && (
          <g
            transform={activeGhostTranslate}
            pointerEvents="none"
            filter="url(#soft-shadow)"
            opacity={isDraggingFromCard ? 0.95 : 0.8}
          >
            <path
              d={currentCountry.d}
              fill={currentSwatch.fill}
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
    </div>
  );
}

interface CountryPromptCardProps {
  country: CountryDatum;
  swatch: PastelSwatch;
  phase: GamePhase;
  showHint: boolean;
  onToggleHint: () => void;
  activeReveal: PlacementResult | null;
  isLastCountry: boolean;
  onNext: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  isDragging: boolean;
}

export function CountryPromptCard({
  country,
  swatch,
  phase,
  showHint,
  onToggleHint,
  activeReveal,
  isLastCountry,
  onNext,
  onDragStart,
  isDragging,
}: CountryPromptCardProps) {
  const maxDim = Math.max(country.bbox.width, country.bbox.height);
  const padding = maxDim * 0.16;
  const previewVb = `${country.bbox.x - padding} ${country.bbox.y - padding} ${
    country.bbox.width + padding * 2
  } ${country.bbox.height + padding * 2}`;

  const tierLabel = activeReveal
    ? activeReveal.tier === 'bullseye'
      ? 'Spot on!'
      : activeReveal.tier === 'close'
        ? 'So close!'
        : activeReveal.tier === 'good'
          ? 'Pretty good'
          : activeReveal.tier === 'okay'
            ? 'Getting warmer'
            : 'Way off'
    : '';

  const formatKm = (km: number) => {
    if (km < 40) return 'Right on target';
    if (km >= 1000) return `${(km / 1000).toFixed(1)}k km away`;
    return `${Math.round(km / 10) * 10} km away`;
  };

  return (
    <div className="pointer-events-auto animate-float-in flex w-[min(92vw,305px)] flex-col gap-3 rounded-3xl border border-[#DCE6F0] bg-white/88 p-4 shadow-[0_14px_40px_-14px_rgba(52,78,107,0.22)] backdrop-blur-md sm:p-5">
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#7D8FA3] uppercase">
            {phase === 'revealing' ? 'Sliding home' : 'Place this country'}
          </p>
          <h2 className="font-display truncate text-2xl leading-tight font-semibold text-[#2B3544]">
            {country.name}
          </h2>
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

      {/* Country shape well (draggable!) */}
      <div
        onPointerDown={phase === 'playing' ? onDragStart : undefined}
        className={`group relative flex h-28 items-center justify-center rounded-2xl border transition sm:h-32 ${
          phase === 'playing'
            ? isDragging
              ? 'cursor-grabbing border-dashed border-[#9DB6CD] bg-[#F1F6FB] opacity-55'
              : 'cursor-grab border-[#E2EAF2] bg-[#F6FAFD] hover:border-[#C5D8E8] hover:bg-[#F0F7FC]'
            : 'border-[#E2EAF2] bg-[#F7FAF8]'
        }`}
        role={phase === 'playing' ? 'button' : undefined}
        aria-label={
          phase === 'playing'
            ? `Drag ${country.name} outline onto the map`
            : `${country.name} outline`
        }
      >
        <svg viewBox={previewVb} className="h-[82%] w-[82%] overflow-visible">
          <path
            d={country.previewD}
            fill={swatch.fill}
            stroke={swatch.accent}
            strokeWidth={maxDim * 0.018}
            strokeLinejoin="round"
          />
        </svg>

        {phase === 'playing' && !isDragging && (
          <div className="pointer-events-none absolute right-2.5 bottom-2 flex items-center gap-1 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-[#66798E] shadow-xs">
            <Hand className="h-3 w-3" />
            Drag
          </div>
        )}
      </div>

      {/* Footer: Instructions OR Reveal Feedback */}
      {phase === 'playing' ? (
        <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#6B7E93]">
          <MousePointerClick className="h-3.5 w-3.5 text-[#8BA2B8]" />
          <span>Click on the map or drag the shape</span>
        </div>
      ) : activeReveal ? (
        <div className="animate-pop-badge flex flex-col gap-2.5">
          <div className="flex items-center justify-between rounded-2xl border border-[#E5ECF3] bg-[#F8FBFD] px-3.5 py-2.5">
            <div>
              <div
                className="flex items-center gap-1 text-sm font-bold"
                style={{ color: activeReveal.swatch.accent }}
              >
                {activeReveal.score >= 930 ? (
                  <Sparkles className="h-3.5 w-3.5" />
                ) : (
                  <MapPin className="h-3.5 w-3.5" />
                )}
                {tierLabel}
              </div>
              <p className="text-[11px] font-medium text-[#72859A]">
                {formatKm(activeReveal.kmDistance)}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-2xl leading-none font-bold text-[#2B3544]">
                +{activeReveal.score}
              </p>
              <p className="text-[10px] font-semibold tracking-wider text-[#889AAF] uppercase">
                points
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onNext}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#3D5268] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#324457] active:scale-[0.98]"
          >
            {isLastCountry ? 'See results' : 'Next country'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
