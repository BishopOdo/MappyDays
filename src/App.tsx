import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Globe2,
  Home,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { COUNTRIES, type CountryDatum } from './data/countries.generated';
import { filterCountries, pickSwatch, shuffle } from './data/gameConfig';
import { evaluatePlacement, MAX_SCORE_PER_COUNTRY } from './utils/scoring';
import {
  playPickupSound,
  playPlacementSound,
  playSummarySound,
  playTickSound,
} from './utils/sound';
import { CountryPromptCard, WorldMapStage } from './components/WorldMapStage';
import { StartOverlay } from './components/StartOverlay';
import { SummaryOverlay } from './components/SummaryOverlay';
import { CelebrationBurst } from './components/CelebrationBurst';
import type { GamePhase, GameSettings, PlacementResult } from './types/game';

const STORAGE_BEST_PREFIX = 'mappydays:best:v3:';
const STORAGE_MUTED_KEY = 'mappydays:muted';
const TIMED_START_SECONDS = 60;

function bestKey(settings: GameSettings): string {
  return `${STORAGE_BEST_PREFIX}${settings.mode}:${settings.difficulty}:${settings.region}:${settings.roundLength}`;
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
    mode: 'outline',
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
  const [timeLeft, setTimeLeft] = useState(TIMED_START_SECONDS);
  const [celebration, setCelebration] = useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);

  // Drag-from-card state
  const [isDraggingFromCard, setIsDraggingFromCard] = useState(false);
  const [externalPointer, setExternalPointer] = useState<{
    clientX: number;
    clientY: number;
  } | null>(null);

  const slideStartTimerRef = useRef<number | null>(null);
  const slideClearTimerRef = useRef<number | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const totalScoreRef = useRef(0);

  const clearTimers = () => {
    if (slideStartTimerRef.current !== null) {
      window.clearTimeout(slideStartTimerRef.current);
      slideStartTimerRef.current = null;
    }
    if (slideClearTimerRef.current !== null) {
      window.clearTimeout(slideClearTimerRef.current);
      slideClearTimerRef.current = null;
    }
    if (celebrationTimerRef.current !== null) {
      window.clearTimeout(celebrationTimerRef.current);
      celebrationTimerRef.current = null;
    }
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const pool = useMemo(
    () => filterCountries(COUNTRIES, settings.region),
    [settings.region]
  );

  const isTimed = settings.roundLength === 'timed';
  const bestScore = useMemo(
    () => readBestScore(settings),
    [settings, isNewBest, phase]
  );

  const currentCountry = deck[currentIndex] ?? null;
  const currentSwatch = useMemo(() => {
    if (!currentCountry) return pickSwatch(0, 'default');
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
  totalScoreRef.current = totalScore;

  const lastResult = results.length > 0 ? results[results.length - 1] : null;

  const finishRound = useCallback(
    (finalScore: number) => {
      clearTimers();
      const prevBest = readBestScore(settings);
      if (prevBest === null || finalScore > prevBest) {
        saveBestScore(settings, finalScore);
        setIsNewBest(true);
      } else {
        setIsNewBest(false);
      }
      setActiveReveal(null);
      setIsSlidingHome(false);
      setIsDraggingFromCard(false);
      setExternalPointer(null);
      setPhase('summary');
      playSummarySound(muted);
    },
    [muted, settings]
  );

  // Countdown timer for 60s Blitz mode
  useEffect(() => {
    if (phase !== 'playing' || !isTimed) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        if (next <= 5 && next > 0) {
          playTickSound(muted);
        }
        if (next <= 0) {
          window.clearInterval(interval);
          window.setTimeout(() => finishRound(totalScoreRef.current), 0);
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [finishRound, isTimed, muted, phase]);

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
      const filtered = filterCountries(COUNTRIES, nextSettings.region);
      const count =
        nextSettings.roundLength === 'timed'
          ? filtered.length
          : Math.min(nextSettings.roundLength, filtered.length);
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
      setTimeLeft(TIMED_START_SECONDS);
      setCelebration(null);
      setIsDraggingFromCard(false);
      setExternalPointer(null);
      setPhase('playing');
      playPickupSound(muted);
    },
    [muted, settings]
  );

  const handlePlace = useCallback(
    (
      x: number,
      y: number,
      screenPercent: { x: number; y: number },
      hitCountryId: string | null
    ) => {
      if (phase !== 'playing' || !currentCountry) return;

      const isBorderMode = settings.mode === 'flag' || settings.mode === 'capital';
      const exactCountryHit = isBorderMode && hitCountryId === currentCountry.id;

      const outcome = evaluatePlacement(
        currentCountry,
        x,
        y,
        exactCountryHit
      );

      let timeDelta: number | undefined;
      if (isTimed) {
        if (outcome.score === MAX_SCORE_PER_COUNTRY) {
          timeDelta = 5;
          setTimeLeft((t) => t + 5);
        } else if (outcome.score < 350) {
          timeDelta = -5;
          setTimeLeft((t) => Math.max(0, t - 5));
        }
      }

      const now = Date.now();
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
        timeDelta,
        placedAt: now,
      };

      const updatedTotal = totalScoreRef.current + outcome.score;
      setResults((prev) => [...prev, placement]);
      setActiveReveal(placement);
      setIsSlidingHome(false);
      setIsDraggingFromCard(false);
      setExternalPointer(null);
      setShowHint(false);
      setStreak((prev) => (outcome.score >= 820 ? prev + 1 : 0));
      playPlacementSound(muted, outcome.score);

      // Confetti & star burst fanfare for a PERFECT 1000-pt drop!
      if (outcome.score === MAX_SCORE_PER_COUNTRY) {
        setCelebration({ id: now, x: screenPercent.x, y: screenPercent.y });
        if (celebrationTimerRef.current !== null) {
          window.clearTimeout(celebrationTimerRef.current);
        }
        celebrationTimerRef.current = window.setTimeout(() => {
          setCelebration(null);
        }, 1400);
      }

      // Slide the placed country smoothly home in the background
      if (slideStartTimerRef.current !== null) {
        window.clearTimeout(slideStartTimerRef.current);
      }
      if (slideClearTimerRef.current !== null) {
        window.clearTimeout(slideClearTimerRef.current);
      }
      slideStartTimerRef.current = window.setTimeout(() => {
        setIsSlidingHome(true);
      }, 60);
      // Keep the reveal & correct-country label visible longer on misses in Flag/Capital modes
      const revealDurationMs =
        isBorderMode && outcome.score < MAX_SCORE_PER_COUNTRY ? 2600 : 1250;
      slideClearTimerRef.current = window.setTimeout(() => {
        setActiveReveal((curr) => (curr?.placedAt === now ? null : curr));
        setIsSlidingHome(false);
      }, revealDurationMs);

      // Auto-advance immediately to the next country (or end round after a brief beat to watch the last slide!)
      const nextIndex = currentIndex + 1;
      if (nextIndex >= deck.length) {
        if (isTimed) {
          // Reshuffle for endless timed blitz if the player finishes the whole pool!
          setDeck(shuffle(filterCountries(COUNTRIES, settings.region)));
          setCurrentIndex(0);
        } else {
          finishTimerRef.current = window.setTimeout(() => {
            finishRound(updatedTotal);
          }, 950);
        }
      } else {
        setCurrentIndex(nextIndex);
      }
    },
    [
      currentCountry,
      currentIndex,
      currentSwatch,
      deck.length,
      finishRound,
      isTimed,
      muted,
      phase,
      settings.mode,
      settings.region,
    ]
  );

  // Keyboard shortcut: H toggles continent hint
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === 'playing' && e.key.toLowerCase() === 'h') {
        setShowHint((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase]);

  // Global pointer tracking when dragging from the prompt card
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
      {/* Full-bleed interactive map */}
      <WorldMapStage
        phase={phase}
        mode={settings.mode}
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

      {/* Confetti & star burst on PERFECT 1000-pt drop */}
      {celebration && (
        <CelebrationBurst
          id={celebration.id}
          xPercent={celebration.x}
          yPercent={celebration.y}
        />
      )}

      {/* Top floating HUD */}
      {phase !== 'menu' && (
        <header className="pointer-events-none absolute top-0 right-0 left-0 z-10 flex items-center justify-between gap-3 p-3 sm:p-4">
          {/* Left: MappyDays brand / home */}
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
              MappyDays
            </span>
          </button>

          {/* Center: progress OR countdown timer */}
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-[#DCE6F0] bg-white/88 px-3.5 py-2 shadow-sm backdrop-blur-md">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                settings.mode === 'flag'
                  ? 'bg-[#EDF4FC] text-[#355A82]'
                  : settings.mode === 'capital'
                    ? 'bg-[#F4EEFB] text-[#6A57A3]'
                    : settings.difficulty === 'normal'
                      ? 'bg-[#FDF1EF] text-[#8E4B45]'
                      : 'bg-[#EDF7F1] text-[#3F7659]'
              }`}
            >
              {settings.mode === 'outline' ? settings.difficulty : settings.mode}
            </span>

            {isTimed ? (
              <div
                className={`flex items-center gap-1 text-sm font-extrabold tabular-nums ${
                  timeLeft <= 10
                    ? 'animate-pulse text-[#C14B42]'
                    : 'text-[#2B3544]'
                }`}
              >
                <Timer className="h-4 w-4" />
                {timeLeft}s
              </div>
            ) : (
              <>
                <span className="text-xs font-bold text-[#44566B]">
                  {Math.min(results.length + 1, deck.length)} / {deck.length}
                </span>
                {deck.length <= 20 && (
                  <div className="hidden items-center gap-1 sm:flex">
                    {deck.map((c, idx) => {
                      const res = placedMap.get(c.id);
                      const isCurrent =
                        idx === currentIndex && phase !== 'summary';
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
              </>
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
              {muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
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
      {phase === 'playing' && currentCountry && (
        <div className="pointer-events-none absolute right-0 bottom-4 left-0 z-10 flex justify-center px-3 sm:right-auto sm:bottom-5 sm:left-5 sm:justify-start sm:px-0">
          <CountryPromptCard
            mode={settings.mode}
            country={currentCountry}
            swatch={currentSwatch}
            showHint={showHint}
            onToggleHint={() => setShowHint((h) => !h)}
            lastResult={lastResult}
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
          isTimed={isTimed}
          onPlayAgain={() => startRound(settings)}
          onChangeMode={() => setPhase('menu')}
        />
      )}
    </div>
  );
}
