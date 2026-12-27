import { MAP_VIEWBOX, type CountryDatum } from '../data/countries.generated';
import type { ScoreTier } from '../types/game';

export const MAX_SCORE_PER_COUNTRY = 1000;
// Approximate km per SVG unit on our 1000px-wide Natural Earth projection (~40,075 km equator)
const KM_PER_SVG_UNIT = 40.1;

/**
 * Shortest signed horizontal delta on a horizontally wrapping world map.
 * E.g. dropping near the left edge for a country near the right edge wraps the short way!
 */
export function wrappedDx(fromX: number, toX: number): number {
  let dx = fromX - toX;
  const half = MAP_VIEWBOX.width / 2;
  if (dx > half) dx -= MAP_VIEWBOX.width;
  else if (dx < -half) dx += MAP_VIEWBOX.width;
  return dx;
}

export interface ScoreOutcome {
  svgDistance: number;
  kmDistance: number;
  score: number;
  tier: ScoreTier;
  label: string;
  color: string;
}

export function evaluatePlacement(
  country: CountryDatum,
  guessX: number,
  guessY: number,
  exactCountryHit = false
): ScoreOutcome {
  const dx = wrappedDx(guessX, country.anchor.x);
  const dy = guessY - country.anchor.y;
  const svgDistance = exactCountryHit ? 0 : Math.hypot(dx, dy);
  const kmDistance = Math.round(svgDistance * KM_PER_SVG_UNIT);

  let score = 0;

  if (exactCountryHit) {
    score = MAX_SCORE_PER_COUNTRY;
  } else {
    // Stricter forgiveness radius: half of the original distance so 1000 pts truly feels earned!
    const sizeRadius = Math.min(
      18,
      Math.max(4, Math.sqrt(country.bbox.width * country.bbox.height) * 0.14)
    );
    const effectiveDist = Math.max(0, svgDistance - sizeRadius * 0.55);

    if (effectiveDist <= 2.2) {
      score = MAX_SCORE_PER_COUNTRY;
    } else {
      score = Math.round(MAX_SCORE_PER_COUNTRY * Math.exp(-effectiveDist / 72));
      score = Math.max(0, Math.min(MAX_SCORE_PER_COUNTRY - 1, score));
    }
  }

  let tier: ScoreTier;
  let label: string;
  let color: string;

  if (score === MAX_SCORE_PER_COUNTRY) {
    tier = 'bullseye';
    label = 'Perfect!';
    color = '#4C8A6A';
  } else if (score >= 820) {
    tier = 'close';
    label = 'So close!';
    color = '#428781';
  } else if (score >= 560) {
    tier = 'good';
    label = 'Pretty good';
    color = '#AE862B';
  } else if (score >= 300) {
    tier = 'okay';
    label = 'Getting warmer';
    color = '#AE6D38';
  } else {
    tier = 'far';
    label = 'Way off';
    color = '#B0625A';
  }

  return {
    svgDistance: Number(svgDistance.toFixed(2)),
    kmDistance,
    score,
    tier,
    label,
    color,
  };
}

export function formatDistance(km: number): string {
  if (km < 30) return 'Spot on!';
  if (km >= 1000) {
    return `${(km / 1000).toFixed(1)}k km away`;
  }
  return `${Math.round(km / 10) * 10} km away`;
}
