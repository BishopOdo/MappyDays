import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Globe2,
  Home,
  Maximize2,
  Minimize2,
  RotateCcw,
  Smartphone,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { COUNTRIES, type CountryDatum } from './data/countries.generated';
import { filterCountries, pickSwatch, shuffle } from './data/gameConfig';
import {
  buildDailyChallenge,
  getDailyNumber,
  getTodayKey,
} from './utils/daily';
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
import type {
  GameMode,
  GamePhase,
  GameSettings,
  PlacementResult,
} from './types/game';

const STORAGE_BEST_PREFIX = 'mappydays:best:v3:';
const STORAGE_DAILY_PREFIX = 'mappydays:daily:v1:';
const STORAGE_MUTED_KEY = 'mappydays:muted';
const TIMED_START_SECONDS = 60;

interface DeckItem {
  country: CountryDatum;
  mode: GameMode;
}

function bestKey(settings: GameSettings): string {
  return `${STORAGE_BEST_PREFIX}${settings.mode}:${settings.difficulty}:${settings.region}:${settings.roundLength}`;
}

function readNumber(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function writeNumber(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [isDaily, setIsDaily] = useState(false);
  const [dailyDateKey, setDailyDateKey] = useState(() => getTodayKey());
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

  const [deck, setDeck] = useState<DeckItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [results, setResults] = useState<PlacementResult[]>([]);
  const [activeReveal, setActiveReveal] = useState<PlacementResult | null>(null);
  const [isSlidingHome, setIsSlidingHome] = useState(false);
  const [isRevealing, setIsRevealing] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [streak, setStreak] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TIMED_START_SECONDS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [celebration, setCelebration] = useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);

  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(document.documentElement.requestFullscreen);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser declined fullscreen request (e.g., iOS Safari)
    }
  };

  const tryEnterFullscreenOnTouch = () => {
    try {
      if (
        typeof window !== 'undefined' &&
        window.matchMedia('(pointer: coarse)').matches &&
        canFullscreen &&
        !document.fullscreenElement
      ) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // Ignore
    }
  };

  const [isDraggingFromCard, setIsDraggingFromCard] = useState(false);
  const [externalPointer, setExternalPointer] = useState<{
    clientX: number;
    clientY: number;
  } | null>(null);

  const slideStartTimerRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const totalScoreRef = useRef(0);
  const pendingNextIndexRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (slideStartTimerRef.current !== null) {
      window.clearTimeout(slideStartTimerRef.current);
      slideStartTimerRef.current = null;
    }
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (celebrationTimerRef.current !== null) {
      window.clearTimeout(celebrationTimerRef.current);
      celebrationTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const pool = useMemo(
    () => filterCountries(COUNTRIES, settings.region),
    [settings.region]
  );

  const isTimed = !isDaily && settings.roundLength === 'timed';
  const effectiveRegion = isDaily ? 'world' : settings.region;
  const effectiveDifficulty = isDaily ? 'normal' : settings.difficulty;

  const dailyBest = useMemo(
    () => readNumber(`${STORAGE_DAILY_PREFIX}${getTodayKey()}`),
    [isNewBest, phase]
  );

  const bestScore = useMemo(() => {
    if (isDaily) return readNumber(`${STORAGE_DAILY_PREFIX}${dailyDateKey}`);
    return readNumber(bestKey(settings));
  }, [dailyDateKey, isDaily, isNewBest, phase, settings]);

  const currentItem = deck[currentIndex] ?? null;
  const currentCountry = currentItem?.country ?? null;
  const currentMode: GameMode = currentItem?.mode ?? settings.mode;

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
      const key = isDaily
        ? `${STORAGE_DAILY_PREFIX}${dailyDateKey}`
        : bestKey(settings);
      const prevBest = readNumber(key);
      if (prevBest === null || finalScore > prevBest) {
        writeNumber(key, finalScore);
        setIsNewBest(true);
      } else {
        setIsNewBest(false);
      }
      setActiveReveal(null);
      setIsSlidingHome(false);
      setIsRevealing(false);
      pendingNextIndexRef.current = null;
      setIsDraggingFromCard(false);
      setExternalPointer(null);
      setPhase('summary');
      playSummarySound(muted);
    },
    [dailyDateKey, isDaily, muted, settings]
  );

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
      tryEnterFullscreenOnTouch();
      clearTimers();
      const filtered = filterCountries(COUNTRIES, nextSettings.region);
      const count =
        nextSettings.roundLength === 'timed'
          ? filtered.length
          : Math.min(nextSettings.roundLength, filtered.length);
      const picked = shuffle(filtered)
        .slice(0, count)
        .map((country) => ({ country, mode: nextSettings.mode }));

      setIsDaily(false);
      setSettings(nextSettings);
      setDeck(picked);
      setCurrentIndex(0);
      setResults([]);
      setActiveReveal(null);
      setIsSlidingHome(false);
      setIsRevealing(false);
      pendingNextIndexRef.current = null;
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

  const startDaily = useCallback(() => {
    tryEnterFullscreenOnTouch();
    clearTimers();
    const today = getTodayKey();
    const pool197 = filterCountries(COUNTRIES, 'world');
    const dailyQuestions = buildDailyChallenge(pool197, today);

    setIsDaily(true);
    setDailyDateKey(today);
    setDeck(dailyQuestions);
    setCurrentIndex(0);
    setResults([]);
    setActiveReveal(null);
    setIsSlidingHome(false);
    setIsRevealing(false);
    pendingNextIndexRef.current = null;
    setShowHint(false);
    setStreak(0);
    setIsNewBest(false);
    setTimeLeft(TIMED_START_SECONDS);
    setCelebration(null);
    setIsDraggingFromCard(false);
    setExternalPointer(null);
    setPhase('playing');
    playPickupSound(muted);
  }, [muted]);

  const advanceAfterReveal = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    const nextIdx = pendingNextIndexRef.current;
    pendingNextIndexRef.current = null;
    setActiveReveal(null);
    setIsSlidingHome(false);
    setIsRevealing(false);
    setShowHint(false);

    if (nextIdx === null) return;

    if (nextIdx >= deck.length) {
      if (isTimed) {
        setDeck(
          shuffle(filterCountries(COUNTRIES, settings.region)).map((c) => ({
            country: c,
            mode: settings.mode,
          }))
        );
        setCurrentIndex(0);
      } else {
        finishRound(totalScoreRef.current);
      }
    } else {
      setCurrentIndex(nextIdx);
    }
  }, [deck.length, finishRound, isTimed, settings.mode, settings.region]);

  const handlePlace = useCallback(
    (
      x: number,
      y: number,
      screenPercent: { x: number; y: number },
      hitCountryId: string | null
    ) => {
      if (phase !== 'playing' || !currentCountry) return;
      // Clicking during the reveal animation skips cleanly to the next question!
      if (isRevealing) {
        advanceAfterReveal();
        return;
      }

      const isBorderMode = currentMode === 'flag' || currentMode === 'capital';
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
        mode: currentMode,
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

      setResults((prev) => [...prev, placement]);
      setActiveReveal(placement);
      setIsSlidingHome(false);
      setIsRevealing(true);
      setIsDraggingFromCard(false);
      setExternalPointer(null);
      setShowHint(false);
      setStreak((prev) => (outcome.score >= 820 ? prev + 1 : 0));
      playPlacementSound(muted, outcome.score);

      if (outcome.score === MAX_SCORE_PER_COUNTRY) {
        setCelebration({ id: now, x: screenPercent.x, y: screenPercent.y });
        if (celebrationTimerRef.current !== null) {
          window.clearTimeout(celebrationTimerRef.current);
        }
        celebrationTimerRef.current = window.setTimeout(() => {
          setCelebration(null);
        }, 1400);
      }

      if (slideStartTimerRef.current !== null) {
        window.clearTimeout(slideStartTimerRef.current);
      }
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }

      // Brief pause so the player registers the drop, then smoothly glide home — keeping borders & cursor frozen!
      slideStartTimerRef.current = window.setTimeout(() => {
        setIsSlidingHome(true);
      }, 120);

      pendingNextIndexRef.current = currentIndex + 1;
      const revealDurationMs = isTimed
        ? 650
        : isBorderMode && outcome.score < MAX_SCORE_PER_COUNTRY
          ? 2000
          : 1200;

      advanceTimerRef.current = window.setTimeout(() => {
        advanceAfterReveal();
      }, revealDurationMs);
    },
    [
      advanceAfterReveal,
      currentCountry,
      currentIndex,
      currentMode,
      currentSwatch,
      isRevealing,
      isTimed,
      muted,
      phase,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== 'playing') return;
      if (isRevealing && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        advanceAfterReveal();
      } else if (e.key.toLowerCase() === 'h') {
        setShowHint((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [advanceAfterReveal, isRevealing, phase]);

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
    if (phase !== 'playing' || isRevealing) return;
    e.preventDefault();
    setIsDraggingFromCard(true);
    setExternalPointer({ clientX: e.clientX, clientY: e.clientY });
    playPickupSound(muted);
  };

  const modeLabel = isDaily
    ? `Daily #${getDailyNumber(dailyDateKey)}`
    : `${settings.mode === 'flag' ? 'Flag Drop' : settings.mode === 'capital' ? 'Capital Drop' : `Outline (${settings.difficulty})`} · ${settings.region === 'world' ? 'All 197' : settings.region}`;

  return (
    <div className="ocean-canvas relative h-[100dvh] w-screen overflow-hidden">
      {/* Friendly rotate-to-landscape overlay on narrow portrait phones */}
      <div className="rotate-prompt ocean-canvas fixed inset-0 z-50 flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-[#DCE9E1] bg-white/90 text-[#4C8A6A] shadow-md">
          <Smartphone className="h-8 w-8 rotate-90 transition-transform" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-semibold text-[#2B3544]">
            Rotate to landscape
          </h2>
          <p className="max-w-xs text-sm leading-relaxed text-[#64788E]">
            MappyDays gives you the whole world map cleanly in horizontal view. Turn your phone sideways to play!
          </p>
        </div>
      </div>

      <WorldMapStage
        phase={phase}
        mode={currentMode}
        difficulty={effectiveDifficulty}
        region={effectiveRegion}
        currentCountry={currentCountry}
        currentSwatch={currentSwatch}
        placedMap={placedMap}
        activeReveal={activeReveal}
        isSlidingHome={isSlidingHome}
        isRevealing={isRevealing}
        isDraggingFromCard={isDraggingFromCard}
        externalPointer={externalPointer}
        onPlace={handlePlace}
      />

      {celebration && (
        <CelebrationBurst
          id={celebration.id}
          xPercent={celebration.x}
          yPercent={celebration.y}
        />
      )}

      {phase !== 'menu' && (
        <header className="pointer-events-none absolute top-0 right-0 left-0 z-10 flex items-center justify-between gap-3 p-3 sm:p-4">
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

          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-[#DCE6F0] bg-white/88 px-3.5 py-2 shadow-sm backdrop-blur-md">
            {isDaily && (
              <span className="rounded-full bg-[#FFF3D6] px-2 py-0.5 text-[10px] font-bold text-[#946B1E] uppercase">
                Daily #{getDailyNumber(dailyDateKey)}
              </span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                currentMode === 'flag'
                  ? 'bg-[#EDF4FC] text-[#355A82]'
                  : currentMode === 'capital'
                    ? 'bg-[#F4EEFB] text-[#6A57A3]'
                    : effectiveDifficulty === 'normal'
                      ? 'bg-[#FDF1EF] text-[#8E4B45]'
                      : 'bg-[#EDF7F1] text-[#3F7659]'
              }`}
            >
              {currentMode === 'outline' ? effectiveDifficulty : currentMode}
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
                  {Math.min(results.length + (isRevealing ? 0 : 1), deck.length)} / {deck.length}
                </span>
                {deck.length <= 20 && (
                  <div className="hidden items-center gap-1 sm:flex">
                    {deck.map((item, idx) => {
                      const res = placedMap.get(item.country.id);
                      const isCurrent =
                        idx === currentIndex && phase !== 'summary';
                      return (
                        <span
                          key={item.country.id}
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

            {canFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#DCE6F0] bg-white/85 text-[#53667A] shadow-sm backdrop-blur-md transition hover:bg-white hover:text-[#2B3544] sm:h-9 sm:w-9 sm:rounded-2xl"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleMuted}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#DCE6F0] bg-white/85 text-[#53667A] shadow-sm backdrop-blur-md transition hover:bg-white hover:text-[#2B3544] sm:h-9 sm:w-9 sm:rounded-2xl"
            >
              {muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => (isDaily ? startDaily() : startRound())}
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

      {phase === 'playing' && currentCountry && (
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 flex justify-start sm:bottom-4 sm:left-4">
          <CountryPromptCard
            mode={currentMode}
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

      {phase === 'menu' && (
        <StartOverlay
          settings={settings}
          availableCount={pool.length}
          bestScore={bestScore}
          dailyBest={dailyBest}
          onChangeSettings={setSettings}
          onStart={() => startRound(settings)}
          onStartDaily={startDaily}
        />
      )}

      {phase === 'summary' && (
        <SummaryOverlay
          results={results}
          totalScore={totalScore}
          bestScore={bestScore}
          isNewBest={isNewBest}
          isTimed={isTimed}
          isDaily={isDaily}
          modeLabel={modeLabel}
          dailyDateKey={dailyDateKey}
          onPlayAgain={() => (isDaily ? startDaily() : startRound(settings))}
          onChangeMode={() => setPhase('menu')}
        />
      )}
    </div>
  );
}
