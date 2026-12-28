import { useState } from 'react';
import {
  Check,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { getCapitalsLabel, getFlagUrl } from '../data/countryMeta';
import { buildShareText, getDailyNumber } from '../utils/daily';
import { MAX_SCORE_PER_COUNTRY, formatDistance } from '../utils/scoring';
import type { PlacementResult } from '../types/game';

interface SummaryOverlayProps {
  results: PlacementResult[];
  totalScore: number;
  bestScore: number | null;
  isNewBest: boolean;
  isTimed: boolean;
  isDaily: boolean;
  modeLabel: string;
  dailyDateKey?: string;
  onPlayAgain: () => void;
  onChangeMode: () => void;
}

export function SummaryOverlay({
  results,
  totalScore,
  bestScore,
  isNewBest,
  isTimed,
  isDaily,
  modeLabel,
  dailyDateKey,
  onPlayAgain,
  onChangeMode,
}: SummaryOverlayProps) {
  const [copied, setCopied] = useState(false);

  const maxTotal = Math.max(1, results.length) * MAX_SCORE_PER_COUNTRY;
  const accuracyPct =
    results.length > 0 ? Math.round((totalScore / maxTotal) * 100) : 0;
  const avgKm =
    results.length > 0
      ? Math.round(
          results.reduce((acc, r) => acc + r.kmDistance, 0) / results.length
        )
      : 0;
  const perfectCount = results.filter(
    (r) => r.score === MAX_SCORE_PER_COUNTRY
  ).length;

  const sorted = [...results].sort((a, b) => b.score - a.score);

  const handleShare = async () => {
    const text = buildShareText({
      results,
      totalScore,
      isDaily,
      isTimed,
      modeLabel,
      dateKey: dailyDateKey,
    });

    // Only use native share sheet on touch/mobile devices (desktop Windows Chrome shows an empty share dialog)
    const isTouchDevice =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches;

    if (isTouchDevice && typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // User cancelled or share failed — fall through to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for older browsers
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4 sm:p-6">
      <div className="pointer-events-auto animate-float-in flex max-h-[90vh] w-full max-w-lg flex-col gap-3.5 rounded-[32px] border border-[#DCE6F0] bg-white/92 p-6 shadow-[0_24px_64px_-20px_rgba(48,74,102,0.24)] backdrop-blur-lg sm:p-7">
        {/* Top celebratory header */}
        <div className="flex flex-col items-center gap-1.5 text-center">
          <div className="flex items-center gap-1.5 rounded-full border border-[#F0E1B6] bg-[#FDF6E2] px-3 py-1 text-[11px] font-bold text-[#9C7824]">
            {isNewBest ? (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                New personal best!
              </>
            ) : (
              <>
                <Trophy className="h-3.5 w-3.5" />
                {isDaily
                  ? `Daily Challenge #${getDailyNumber(dailyDateKey)}`
                  : isTimed
                    ? "Time's up!"
                    : 'Round complete'}
              </>
            )}
          </div>
          <h2 className="font-display text-4xl font-semibold text-[#2B3544]">
            {totalScore.toLocaleString()}
            {!isTimed && (
              <span className="ml-1 text-lg font-medium text-[#8799AC]">
                / {maxTotal.toLocaleString()}
              </span>
            )}
          </h2>
          <p className="text-xs font-medium text-[#6B7E93]">
            {results.length} countries · {accuracyPct}% accuracy · {perfectCount}{' '}
            perfect
            {results.length > 0 ? ` · avg ${formatDistance(avgKm)}` : ''}
          </p>
        </div>

        {/* Stat pills */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-[#DCE9E1] bg-[#F2F9F4] p-2.5 text-center">
            <p className="font-display text-xl font-bold text-[#3F7659]">
              {accuracyPct}%
            </p>
            <p className="text-[10px] font-semibold tracking-wider text-[#6A947C] uppercase">
              Accuracy
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE6F2] bg-[#F2F7FC] p-2.5 text-center">
            <p className="font-display text-xl font-bold text-[#3C648F]">
              {perfectCount}
            </p>
            <p className="text-[10px] font-semibold tracking-wider text-[#6C8BAE] uppercase">
              Perfect
            </p>
          </div>
          <div className="rounded-2xl border border-[#EAE0F2] bg-[#F8F4FC] p-2.5 text-center">
            <p className="font-display text-xl font-bold text-[#6A57A3]">
              {(bestScore ?? totalScore).toLocaleString()}
            </p>
            <p className="text-[10px] font-semibold tracking-wider text-[#8C7DBA] uppercase">
              Best
            </p>
          </div>
        </div>

        {/* Share Results CTA */}
        <button
          type="button"
          onClick={handleShare}
          className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold shadow-xs transition active:scale-[0.98] ${
            copied
              ? 'border-[#A6C9B6] bg-[#EBF7F0] text-[#2F5E45]'
              : 'border-[#E8D7B0] bg-[#FFF8E8] text-[#8F651A] hover:bg-[#FFF2D4]'
          }`}
        >
          {copied ? (
            <>
              <Check className="h-4 w-4" />
              Copied results to clipboard!
            </>
          ) : (
            <>
              <Share2 className="h-4 w-4" />
              Share results
            </>
          )}
        </button>

        {/* Country breakdown list */}
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
          {sorted.map((item) => {
            const flagUrl = getFlagUrl(item.countryId);
            const caps = getCapitalsLabel(item.countryId);
            const modeTag =
              item.mode && isDaily
                ? item.mode === 'flag'
                  ? 'Flag'
                  : item.mode === 'capital'
                    ? 'Capital'
                    : 'Outline'
                : null;
            return (
              <div
                key={`${item.countryId}-${item.placedAt}`}
                className="flex items-center justify-between rounded-2xl border border-[#E7EEF4] bg-[#FAFDFE] px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {flagUrl ? (
                    <img
                      src={flagUrl}
                      alt=""
                      className="h-4.5 w-6.5 shrink-0 rounded-[4px] border border-[#DDE5EE] object-cover"
                    />
                  ) : (
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border"
                      style={{
                        backgroundColor: item.swatch.fill,
                        borderColor: item.swatch.stroke,
                      }}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-[#2E3C4D]">
                        {item.countryName}
                      </p>
                      {modeTag && (
                        <span className="shrink-0 rounded-full bg-[#EDF3F8] px-1.5 py-0.2 text-[9px] font-bold text-[#5C738A] uppercase">
                          {modeTag}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10px] font-medium text-[#7C8FA3]">
                      {caps ? `${caps} · ` : ''}
                      {formatDistance(item.kmDistance)}
                    </p>
                  </div>
                </div>
                <span
                  className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold"
                  style={{
                    backgroundColor: `${item.swatch.fill}66`,
                    color: item.swatch.accent,
                  }}
                >
                  +{item.score}
                </span>
              </div>
            );
          })}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={onChangeMode}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#DCE6F0] bg-[#F6F9FC] px-4 py-3 text-xs font-bold text-[#495D72] transition hover:bg-white active:scale-[0.98]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Change mode
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[#3D5268] px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#314356] active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" />
            Play again
          </button>
        </div>
      </div>
    </div>
  );
}
