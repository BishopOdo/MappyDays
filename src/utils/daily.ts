import type { CountryDatum } from '../data/countries.generated';
import type { GameMode, PlacementResult } from '../types/game';
import { MAX_SCORE_PER_COUNTRY } from './scoring';

const DAILY_EPOCH_UTC = Date.UTC(2026, 11, 27); // Launch day: 2026-12-27 -> Day #1
export const DAILY_QUESTION_COUNT = 20;

export interface DailyQuestion {
  country: CountryDatum;
  mode: GameMode;
}

export function getTodayKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyNumber(dateKey: string = getTodayKey()): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const currentUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((currentUtc - DAILY_EPOCH_UTC) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

/** Deterministic string hash -> 32-bit seed */
function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Crisp deterministic Mulberry32 PRNG */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates the exact same 20-question mixed Daily Challenge (All 197 pool,
 * balanced random assortment of Outline, Flag Drop, and Capital Drop) for
 * everyone on any given UTC date.
 */
export function buildDailyChallenge(
  pool197: CountryDatum[],
  dateKey: string = getTodayKey()
): DailyQuestion[] {
  const rng = mulberry32(hashString(`mappydays-daily:${dateKey}`));
  const pickedCountries = seededShuffle(pool197, rng).slice(
    0,
    Math.min(DAILY_QUESTION_COUNT, pool197.length)
  );

  // Build a balanced shuffled list of modes (~7 outline, ~7 flag, ~6 capital)
  const modes: GameMode[] = [];
  const cycle: GameMode[] = ['outline', 'flag', 'capital'];
  for (let i = 0; i < pickedCountries.length; i++) {
    modes.push(cycle[i % cycle.length]);
  }
  const shuffledModes = seededShuffle(modes, rng);

  return pickedCountries.map((country, idx) => ({
    country,
    mode: shuffledModes[idx],
  }));
}

function scoreToEmoji(score: number): string {
  if (score === MAX_SCORE_PER_COUNTRY) return '🟩';
  if (score >= 820) return '🟦';
  if (score >= 560) return '🟨';
  if (score >= 300) return '🟧';
  return '🟥';
}

export function buildShareText(params: {
  results: PlacementResult[];
  totalScore: number;
  isDaily: boolean;
  isTimed: boolean;
  modeLabel: string;
  dateKey?: string;
}): string {
  const { results, totalScore, isDaily, isTimed, modeLabel, dateKey } = params;
  const maxTotal = Math.max(1, results.length) * MAX_SCORE_PER_COUNTRY;
  const accuracy =
    results.length > 0 ? Math.round((totalScore / maxTotal) * 100) : 0;
  const perfectCount = results.filter(
    (r) => r.score === MAX_SCORE_PER_COUNTRY
  ).length;

  const header = isDaily
    ? `🌍 MappyDays #${getDailyNumber(dateKey)} — Daily Challenge`
    : `🌍 MappyDays — ${modeLabel}`;

  const scoreLine = isTimed
    ? `Score: ${totalScore.toLocaleString()} pts (${results.length} countries · ${perfectCount} perfect ★)`
    : `Score: ${totalScore.toLocaleString()} / ${maxTotal.toLocaleString()} (${accuracy}%) · ${perfectCount} perfect ★`;

  const emojis = results.map((r) => scoreToEmoji(r.score));
  const rows: string[] = [];
  for (let i = 0; i < emojis.length; i += 10) {
    rows.push(emojis.slice(i, i + 10).join(''));
  }

  return [header, scoreLine, ...rows, 'https://bishopodo.github.io/MappyDays/'].join(
    '\n'
  );
}
