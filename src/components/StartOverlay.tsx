import { Globe2, Layers, Play, Trophy } from 'lucide-react';
import { REGION_OPTIONS, ROUND_LENGTH_OPTIONS } from '../data/gameConfig';
import type { DifficultyMode, GameSettings } from '../types/game';

interface StartOverlayProps {
  settings: GameSettings;
  availableCount: number;
  bestScore: number | null;
  onChangeSettings: (next: GameSettings) => void;
  onStart: () => void;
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
  onChangeSettings,
  onStart,
}: StartOverlayProps) {
  const effectiveLength = Math.min(settings.roundLength, availableCount);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4 sm:p-6">
      <div className="pointer-events-auto animate-float-in flex max-h-[92vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-[32px] border border-[#DCE6F0] bg-white/88 p-6 shadow-[0_24px_64px_-20px_rgba(48,74,102,0.22)] backdrop-blur-lg sm:p-7">
        {/* Brand header */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#DCE9E1] bg-[#EBF7F0] text-[#4C8A6A] shadow-xs">
            <Globe2 className="h-5.5 w-5.5" />
          </div>
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-[#2B3544] sm:text-4xl">
            Where Does It Go?
          </h1>
          <p className="max-w-sm text-xs leading-relaxed text-[#64788E] sm:text-sm">
            See a country&apos;s outline, click or drag it onto the map, and watch it slide into place.
          </p>
        </div>

        {/* Difficulty mode selector */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 px-0.5">
            <Layers className="h-3.5 w-3.5 text-[#7D8FA3]" />
            <span className="text-[11px] font-bold tracking-[0.14em] text-[#7D8FA3] uppercase">
              Difficulty
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DIFFICULTY_OPTIONS.map((opt) => {
              const active = settings.difficulty === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, difficulty: opt.id })}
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {REGION_OPTIONS.map((opt) => {
              const active = settings.region === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, region: opt.id })}
                  className={`flex cursor-pointer flex-col items-start rounded-2xl border px-3 py-2 text-left transition ${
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

        {/* Round length selector */}
        <div className="flex flex-col gap-1.5">
          <span className="px-0.5 text-[11px] font-bold tracking-[0.14em] text-[#7D8FA3] uppercase">
            Round length
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {ROUND_LENGTH_OPTIONS.map((len) => {
              const active = settings.roundLength === len;
              const disabled = len === 197 && availableCount < 197;
              const label =
                len === 197
                  ? availableCount === 197
                    ? 'All 197'
                    : `All ${availableCount}`
                  : len > availableCount
                    ? `${availableCount}`
                    : `${len}`;
              return (
                <button
                  key={len}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, roundLength: len })}
                  className={`cursor-pointer rounded-2xl border px-2 py-2 text-center text-[11px] font-bold transition ${
                    active
                      ? 'border-[#B8CFEF] bg-[#EDF4FC] text-[#355A82] shadow-xs'
                      : 'border-[#E3EBF2] bg-[#F8FBFD] text-[#4D6075] hover:border-[#CFDCE8] hover:bg-white'
                  } ${disabled ? 'opacity-70' : ''}`}
                  title={
                    len === 197
                      ? 'Play every country in the pool'
                      : `${Math.min(len, availableCount)} countries`
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Play action */}
        <div className="flex flex-col gap-2 pt-0.5">
          <button
            type="button"
            onClick={onStart}
            className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#3D5268] px-6 py-3.5 text-sm font-bold text-white shadow-[0_10px_24px_-10px_rgba(45,66,89,0.55)] transition hover:bg-[#314356] active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" />
            Play {effectiveLength} countries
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
          (Public Domain)
        </p>
      </div>
    </div>
  );
}
