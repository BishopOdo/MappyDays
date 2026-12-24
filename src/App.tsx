import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Globe2,
  Home,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { COUNTRIES, type CountryDatum } from './data/countries.generated';
import { filterCountries, pickSwatch, shuffle } from './data/gameConfig';
import { evaluatePlacement } from './utils/scoring';
import {
  playPickupSound,
  playPlacementSound,
  playSlideHomeSound,
  playSummarySound,
} from './utils/sound';
import { CountryPromptCard, WorldMapStage } from './components/WorldMapStage';
import { StartOverlay } from './components/StartOverlay';
import { SummaryOverlay } from './components/SummaryOverlay';
import type { GamePhase, GameSettings, PlacementResult } from './types/game';

const STORAGE_BEST_PREFIX = 'where-does-it-go:best:v2:';
const STORAGE_MUTED_KEY = 'where-does-it-go:muted';

function bestKey(settings: GameSettings): string {
  return `${STORAGE_BEST_PREFIX}${settings.difficulty}:${settings.region}:${settings.roundLength}`;
}

function readBestScore(settings: GameSettings): number | null {
  try {
    const raw = localStorage.getItem(bestKey(settings));
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function saveBestScore(settings: GameSettings, score: number) {
  try {
    localStorage.setItem(bestKey(settings), String(score));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [settings, setSettings] = useState<GameSettings>({
    difficulty: 'normal',
    region: 'classic',
    roundLength: 10,
  });
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_MUTED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [deck, setDeck] = useState<CountryDatum[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [results, setResults] = useState<PlacementResult[]>([]);
  const [activeReveal, setActiveReveal] = useState<PlacementResult | null>(null);
  const [isSlidingHome, setIsSlidingHome] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [streak, setStreak] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);

  // Drag-from-card state
  const [isDraggingFromCard, setIsDraggingFromCard] = useState(false);
  const [externalPointer, setExternalPointer] = useState<{
    clientX: number;
    clientY: number;
  } | null>(null);

  const slideTimerRef = useRef<number | null>(null);
  const slideSoundTimerRef = useRef<number | null>(null);
  const advancingRef = useRef(false);

  const clearTimers = () => {
    if (slideTimerRef.current !== null) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    if (slideSoundTimerRef.current !== null) {
      window.clearTimeout(slideSoundTimerRef.current);
      slideSoundTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const pool = useMemo(
    () => filterCountries(COUNTRIES, settings.region),
    [settings.region]
  );

  const bestScore = useMemo(
    () => readBestScore(settings),
    [settings, isNewBest, phase]
  );

  const currentCountry = deck[currentIndex] ?? null;
  const currentSwatch = useMemo(() => {
    if (!currentCountry) {
      return pickSwatch(0, 'default');
    }
    return pickSwatch(currentIndex, currentCountry.id);
  }, [currentCountry, currentIndex]);

  const placedMap = useMemo(() => {
    const map = new Map<string, PlacementResult>();
    for (const r of results) {
      map.set(r.countryId, r);
    }
    return map;
  }, [results]);

  const totalScore = useMemo(
    () => results.reduce((sum, r) => sum + r.score, 0),
    [results]
  );

  const toggleMuted = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_MUTED_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const startRound = useCallback(
    (nextSettings: GameSettings = settings) => {
      clearTimers();
      advancingRef.current = false;
      const filtered = filterCountries(COUNTRIES, nextSettings.region);
      const count = Math.min(nextSettings.roundLength, filtered.length);
      const picked = shuffle(filtered).slice(0, count);

      setSettings(nextSettings);
      setDeck(picked);
      setCurrentIndex(0);
      setResults([]);
      setActiveReveal(null);
      setIsSlidingHome(false);
      setShowHint(false);
      setStreak(0);
      setIsNewBest(false);
      setIsDraggingFromCard(false);
      setExternalPointer(null);
      setPhase('playing');
      playPickupSound(muted);
    },
    [muted, settings]
  );

  const handlePlace = useCallback(
    (x: number, y: number) => {
      if (phase !== 'playing' || !currentCountry) return;

      const outcome = evaluatePlacement(currentCountry, x, y);
      const placement: PlacementResult = {
        countryId: currentCountry.id,
        countryName: currentCountry.name,
        region: currentCountry.region,
        guess: { x, y },
        actual: { x: currentCountry.anchor.x, y: currentCountry.anchor.y },
        svgDistance: outcome.svgDistance,
        kmDistance: outcome.kmDistance,
        score: outcome.score,
        tier: outcome.tier,
        swatch: currentSwatch,
      };

      advancingRef.current = false;
      setActiveReveal(placement);
      setResults((prev) => [...prev, placement]);
      setIsSlidingHome(false);
      setPhase('revealing');
      setIsDraggingFromCard(false);
      setExternalPointer(null);

      setStreak((prev) => (outcome.score >= 760 ? prev + 1 : 0));
      playPlacementSound(muted, outcome.score);

      // Pause briefly so the player sees where they dropped it, then glide home!
      clearTimers();
      slideTimerRef.current = window.setTimeout(() => {
        setIsSlidingHome(true);
      }, 360);
      slideSoundTimerRef.current = window.setTimeout(() => {
        playSlideHomeSound(muted);
      }, 420);
    },
    [currentCountry, currentSwatch, muted, phase]
  );

  const handleNext = useCallback(() => {
    if (advancingRef.current || phase !== 'revealing') return;
    advancingRef.current = true;
    clearTimers();

    if (currentIndex + 1 >= deck.length) {
      const prevBest = readBestScore(settings);
      const finalScore = results.reduce((sum, r) => sum + r.score, 0);
      if (prevBest === null || finalScore > prevBest) {
        saveBestScore(settings, finalScore);
        setIsNewBest(true);
      } else {
        setIsNewBest(false);
      }
      setActiveReveal(null);
      setIsSlidingHome(false);
      setPhase('summary');
      playSummarySound(muted);
      return;
    }

    setCurrentIndex((i) => i + 1);
    setActiveReveal(null);
    setIsSlidingHome(false);
    setShowHint(false);
    setPhase('playing');
    playPickupSound(muted);
  }, [currentIndex, deck.length, muted, phase, results, settings]);

  // Keyboard shortcuts: Enter/Space advances to the next country during reveal, H toggles hint
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === 'revealing' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNext();
      } else if (phase === 'playing' && e.key.toLowerCase() === 'h') {
        setShowHint((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, phase]);

  // Global pointer tracking when dragging the country shape from the prompt card
  useEffect(() => {
    if (!isDraggingFromCard) return;

    const onMove = (e: PointerEvent) => {
      setExternalPointer({ clientX: e.clientX, clientY: e.clientY });
    };

    const onUp = (e: PointerEvent) => {
      setIsDraggingFromCard(false);
      setExternalPointer(null);
      window.dispatchEvent(
        new CustomEvent('atlas-drop-release', {
          detail: { clientX: e.clientX, clientY: e.clientY },
        })
      );
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isDraggingFromCard]);

  const handleCardDragStart = (e: React.PointerEvent) => {
    if (phase !== 'playing') return;
    e.preventDefault();
    setIsDraggingFromCard(true);
    setExternalPointer({ clientX: e.clientX, clientY: e.clientY });
    playPickupSound(muted);
  };

  return (
    <div className="ocean-canvas relative h-screen w-screen overflow-hidden">
      {/* Full-bleed interactive map (auto-framed per region, no manual zoom/scroll) */}
      <WorldMapStage
        phase={phase}
        difficulty={settings.difficulty}
        region={settings.region}
        currentCountry={currentCountry}
        currentSwatch={currentSwatch}
        placedMap={placedMap}
        activeReveal={activeReveal}
        isSlidingHome={isSlidingHome}
        isDraggingFromCard={isDraggingFromCard}
        externalPointer={externalPointer}
        onPlace={handlePlace}
      />

      {/* Top floating HUD (shown during play/reveal/summary) */}
      {phase !== 'menu' && (
        <header className="pointer-events-none absolute top-0 right-0 left-0 z-10 flex items-center justify-between gap-3 p-3 sm:p-4">
          {/* Left: title / home button */}
          <button
            type="button"
            onClick={() => {
              clearTimers();
              setPhase('menu');
            }}
            className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-2xl border border-[#DCE6F0] bg-white/85 px-3 py-2 text-[#2B3544] shadow-sm backdrop-blur-md transition hover:bg-white"
            title="Back to menu"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#EBF7F0] text-[#4C8A6A]">
              <Globe2 className="h-4 w-4" />
            </div>
            <span className="font-display hidden text-sm font-semibold sm:inline">
              Where Does It Go?
            </span>
          </button>

          {/* Center: progress dots & mode pill */}
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-[#DCE6F0] bg-white/85 px-3.5 py-2 shadow-sm backdrop-blur-md">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                settings.difficulty === 'normal'
                  ? 'bg-[#FDF1EF] text-[#8E4B45]'
                  : 'bg-[#EDF7F1] text-[#3F7659]'
              }`}
            >
              {settings.difficulty}
            </span>
            <span className="text-xs font-bold text-[#44566B]">
              {Math.min(currentIndex + 1, deck.length)} / {deck.length}
            </span>
            {deck.length <= 20 && (
              <div className="hidden items-center gap-1 sm:flex">
                {deck.map((c, idx) => {
                  const res = placedMap.get(c.id);
                  const isCurrent = idx === currentIndex && phase !== 'summary';
                  return (
                    <span
                      key={c.id}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        isCurrent ? 'w-4' : 'w-2'
                      }`}
                      style={{
                        backgroundColor: res
                          ? res.swatch.stroke
                          : isCurrent
                            ? currentSwatch.accent
                            : '#DCE5EE',
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: score, streak, sound, restart */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            {streak >= 2 && (
              <div className="hidden items-center gap-1 rounded-2xl border border-[#F3DCBF] bg-[#FEF4E7] px-2.5 py-2 text-xs font-bold text-[#B36B2C] shadow-xs sm:flex">
                <Flame className="h-3.5 w-3.5" />
                {streak}
              </div>
            )}

            <div className="flex items-center gap-1.5 rounded-2xl border border-[#DCE6F0] bg-white/85 px-3 py-2 text-xs font-bold text-[#2B3544] shadow-sm backdrop-blur-md">
              <span className="font-display text-sm font-bold">
                {totalScore.toLocaleString()}
              </span>
              <span className="hidden text-[10px] font-semibold text-[#8496AA] uppercase sm:inline">
                pts
              </span>
            </div>

            <button
              type="button"
              onClick={toggleMuted}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-2xl border border-[#DCE6F0] bg-white/85 text-[#53667A] shadow-sm backdrop-blur-md transition hover:bg-white hover:text-[#2B3544]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => startRound()}
              aria-label="Restart round"
              title="Restart round"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-2xl border border-[#DCE6F0] bg-white/85 text-[#53667A] shadow-sm backdrop-blur-md transition hover:bg-white hover:text-[#2B3544]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                clearTimers();
                setPhase('menu');
              }}
              aria-label="Menu"
              title="Menu"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-2xl border border-[#DCE6F0] bg-white/85 text-[#53667A] shadow-sm backdrop-blur-md transition hover:bg-white hover:text-[#2B3544] sm:hidden"
            >
              <Home className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* Floating Country Prompt Card */}
      {(phase === 'playing' || phase === 'revealing') && currentCountry && (
        <div className="pointer-events-none absolute right-0 bottom-4 left-0 z-10 flex justify-center px-3 sm:right-auto sm:bottom-5 sm:left-5 sm:justify-start sm:px-0">
          <CountryPromptCard
            country={currentCountry}
            swatch={currentSwatch}
            phase={phase}
            showHint={showHint}
            onToggleHint={() => setShowHint((h) => !h)}
            activeReveal={activeReveal}
            isLastCountry={currentIndex + 1 >= deck.length}
            onNext={handleNext}
            onDragStart={handleCardDragStart}
            isDragging={isDraggingFromCard}
          />
        </div>
      )}

      {/* Menu Start Overlay */}
      {phase === 'menu' && (
        <StartOverlay
          settings={settings}
          availableCount={pool.length}
          bestScore={bestScore}
          onChangeSettings={setSettings}
          onStart={() => startRound(settings)}
        />
      )}

      {/* Summary Overlay */}
      {phase === 'summary' && (
        <SummaryOverlay
          results={results}
          totalScore={totalScore}
          bestScore={bestScore}
          isNewBest={isNewBest}
          onPlayAgain={() => startRound(settings)}
          onChangeMode={() => setPhase('menu')}
        />
      )}
    </div>
  );
}
