import { CalendarDays, CheckCircle2, Flag, Globe2, Landmark, Layers, Play, Timer, Trophy } from 'lucide-react';
import {
  GAME_MODE_OPTIONS,
  REGION_OPTIONS,
  ROUND_LENGTH_OPTIONS,
} from '../data/gameConfig';
import { getDailyNumber } from '../utils/daily';
import type { DifficultyMode, GameMode, GameSettings } from '../types/game';

interface StartOverlayProps {
  settings: GameSettings;
  availableCount: number;
  bestScore: number | null;
  dailyBest: number | null;
  onChangeSettings: (next: GameSettings) => void;
  onStart: () => void;
  onStartDaily: () => void;
}

const DIFFICULTY_OPTIONS: {
  id: DifficultyMode;
  label: string;
  subtitle: string;
}[] = [
  { id: 'normal', label: 'Normal', subtitle: 'Coastlines only — no borders' },
  { id: 'easy', label: 'Easy', subtitle: 'Show country borders' },
];

export function StartOverlay({
  settings,
  availableCount,
  bestScore,
  dailyBest,
  onChangeSettings,
  onStart,
  onStartDaily,
}: StartOverlayProps) {
  const dailyNumber = getDailyNumber();
  const isTimed = settings.roundLength === 'timed';
  const effectiveLength =
    settings.roundLength === 'timed'
      ? null
      : Math.min(settings.roundLength, availableCount);

  const modeIcon = (id: GameMode) => {
    if (id === 'flag') return <Flag className="h-3.5 w-3.5" />;
    if (id === 'capital') return <Landmark className="h-3.5 w-3.5" />;
    return <Globe2 className="h-3.5 w-3.5" />;
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4 sm:p-6">
      <div className="pointer-events-auto animate-float-in flex max-h-[94vh] w-full max-w-lg flex-col gap-3.5 overflow-y-auto rounded-[32px] border border-[#DCE6F0] bg-white/90 p-5 shadow-[0_24px_64px_-20px_rgba(48,74,102,0.22)] backdrop-blur-lg sm:p-7">
        {/* Brand header */}
        <div className="flex flex-col items-center gap-1.5 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#DCE9E1] bg-[#EBF7F0] text-[#4C8A6A] shadow-xs">
            <Globe2 className="h-5.5 w-5.5" />
          </div>
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-[#2B3544] sm:text-4xl">
            MappyDays
          </h1>
          <p className="max-w-sm text-xs leading-relaxed text-[#64788E]">
            Place outlines, match flags, or pinpoint capitals across the world map.
          </p>
        </div>

        {/* Daily Challenge banner card */}
        <button
          type="button"
          onClick={onStartDaily}
          className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#E8D7B0] bg-gradient-to-r from-[#FFF8E8] via-[#FEF3EE] to-[#EFF7F2] px-4 py-3 text-left shadow-xs transition hover:border-[#D9BE80] hover:shadow-sm active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#EBD8AD] bg-white/90 text-[#A87A24] shadow-xs">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-[#3B3326]">
                  Daily Challenge #{dailyNumber}
                </span>
                {dailyBest !== null && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#4C8A6A]" />
                )}
              </div>
              <p className="truncate text-[11px] font-medium text-[#7A6B52]">
                {dailyBest !== null
                  ? `Today's best: ${dailyBest.toLocaleString()} / 20,000 · Replay?`
                  : '20 mixed questions · All 197 · Same for everyone today'}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-[#3D5268] px-3 py-1.5 text-[11px] font-bold text-white transition group-hover:bg-[#2E4054]">
            Play
          </span>
        </button>

        {/* Game mode selector */}
        <div className="flex flex-col gap-1.5">
          <span className="px-0.5 text-[11px] font-bold tracking-[0.14em] text-[#7D8FA3] uppercase">
            Game mode
          </span>
          <div className="grid grid-cols-3 gap-2">
            {GAME_MODE_OPTIONS.map((opt) => {
              const active = settings.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, mode: opt.id })}
                  className={`flex cursor-pointer flex-col items-start gap-0.5 rounded-2xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-[#B8CFEF] bg-[#EDF4FC] text-[#2E5278] shadow-xs'
                      : 'border-[#E3EBF2] bg-[#F8FBFD] text-[#4D6075] hover:border-[#CFDCE8] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    {modeIcon(opt.id)}
                    {opt.label}
                  </div>
                  <span
                    className={`text-[10px] leading-tight ${
                      active ? 'text-[#557CA3]' : 'text-[#8496AA]'
                    }`}
                  >
                    {opt.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Difficulty mode selector (Outline mode only — Flag & Capital always show borders + hover names) */}
        {settings.mode === 'outline' && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 px-0.5">
              <Layers className="h-3.5 w-3.5 text-[#7D8FA3]" />
              <span className="text-[11px] font-bold tracking-[0.14em] text-[#7D8FA3] uppercase">
                Map borders
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const active = settings.difficulty === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeSettings({ ...settings, difficulty: opt.id })
                    }
                    className={`flex cursor-pointer flex-col items-start rounded-2xl border px-3 py-2 text-left transition ${
                      active
                        ? opt.id === 'normal'
                          ? 'border-[#D9B8B4] bg-[#FDF1EF] text-[#7D433E] shadow-xs'
                          : 'border-[#A6C9B6] bg-[#EDF7F1] text-[#2F5E45] shadow-xs'
                        : 'border-[#E3EBF2] bg-[#F8FBFD] text-[#4D6075] hover:border-[#CFDCE8] hover:bg-white'
                    }`}
                  >
                    <span className="text-xs font-bold">{opt.label}</span>
                    <span
                      className={`text-[10px] leading-tight ${
                        active
                          ? opt.id === 'normal'
                            ? 'text-[#9F635D]'
                            : 'text-[#55846B]'
                          : 'text-[#8496AA]'
                      }`}
                    >
                      {opt.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Region / Pool selector */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-bold tracking-[0.14em] text-[#7D8FA3] uppercase">
              Map pool
            </span>
            <span className="text-[11px] font-semibold text-[#66798E]">
              {availableCount} countries
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {REGION_OPTIONS.map((opt) => {
              const active = settings.region === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, region: opt.id })}
                  className={`flex cursor-pointer flex-col items-start rounded-2xl border px-3 py-1.5 text-left transition ${
                    active
                      ? 'border-[#A6C9B6] bg-[#EDF7F1] text-[#2F5E45] shadow-xs'
                      : 'border-[#E3EBF2] bg-[#F8FBFD] text-[#4D6075] hover:border-[#CFDCE8] hover:bg-white'
                  }`}
                >
                  <span className="text-xs font-bold">{opt.label}</span>
                  <span
                    className={`text-[10px] leading-tight ${
                      active ? 'text-[#55846B]' : 'text-[#8496AA]'
                    }`}
                  >
                    {opt.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Round length selector (+ 60s Timed mode) */}
        <div className="flex flex-col gap-1.5">
          <span className="px-0.5 text-[11px] font-bold tracking-[0.14em] text-[#7D8FA3] uppercase">
            Round length
          </span>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {ROUND_LENGTH_OPTIONS.map((len) => {
              const active = settings.roundLength === len;
              const isTimedBtn = len === 'timed';
              const label = isTimedBtn
                ? '60s'
                : len === 197
                  ? availableCount === 197
                    ? 'All 197'
                    : `All ${availableCount}`
                  : len > availableCount
                    ? `${availableCount}`
                    : `${len}`;
              return (
                <button
                  key={String(len)}
                  type="button"
                  onClick={() =>
                    onChangeSettings({ ...settings, roundLength: len })
                  }
                  className={`flex cursor-pointer items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-center text-[11px] font-bold transition ${
                    active
                      ? isTimedBtn
                        ? 'border-[#E6BE9E] bg-[#FDF1E7] text-[#9A5926] shadow-xs'
                        : 'border-[#B8CFEF] bg-[#EDF4FC] text-[#355A82] shadow-xs'
                      : 'border-[#E3EBF2] bg-[#F8FBFD] text-[#4D6075] hover:border-[#CFDCE8] hover:bg-white'
                  }`}
                  title={
                    isTimedBtn
                      ? '60s Timed Blitz: +5s for perfect drops, -5s for misses'
                      : `${len === 197 ? availableCount : Math.min(len, availableCount)} countries`
                  }
                >
                  {isTimedBtn && <Timer className="h-3 w-3" />}
                  {label}
                </button>
              );
            })}
          </div>
          {isTimed && (
            <p className="px-0.5 text-[10px] font-medium text-[#9A5926]">
              Start with 60 seconds · +5s for a perfect drop · −5s for a miss (&lt;350 pts)
            </p>
          )}
        </div>

        {/* Play action */}
        <div className="flex flex-col gap-2 pt-0.5">
          <button
            type="button"
            onClick={onStart}
            className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#3D5268] px-6 py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(45,66,89,0.55)] transition hover:bg-[#314356] active:scale-[0.98]"
          >
            {isTimed ? (
              <>
                <Timer className="h-4 w-4" />
                Start 60s Blitz
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                Play {effectiveLength} countries
              </>
            )}
          </button>

          {bestScore !== null && (
            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#75889C]">
              <Trophy className="h-3.5 w-3.5 text-[#CFA94E]" />
              Best in this mode:{' '}
              <span className="text-[#3C4E63]">{bestScore.toLocaleString()}</span>
            </div>
          )}
        </div>

        {/* Subtle attribution */}
        <p className="text-center text-[10px] text-[#94A4B5]">
          Natural Earth 1:50m map data via{' '}
          <a
            href="https://github.com/topojson/world-atlas"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-[#CBD8E4] underline-offset-2 hover:text-[#5B7087]"
          >
            topojson/world-atlas
          </a>{' '}
          (Public Domain) · Flags via{' '}
          <a
            href="https://flagcdn.com"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-[#CBD8E4] underline-offset-2 hover:text-[#5B7087]"
          >
            flagcdn
          </a>
        </p>
      </div>
    </div>
  );
}
