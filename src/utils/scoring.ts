import type { CountryDatum } from '../data/countries.generated';
import type { ScoreTier } from '../types/game';

export const MAX_SCORE_PER_COUNTRY = 1000;
// Approximate km per SVG unit on our 1000px-wide Natural Earth projection (~40,075 km equator)
const KM_PER_SVG_UNIT = 40.1;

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
  guessY: number
): ScoreOutcome {
  const dx = guessX - country.anchor.x;
  const dy = guessY - country.anchor.y;
  const svgDistance = Math.hypot(dx, dy);
  const kmDistance = Math.round(svgDistance * KM_PER_SVG_UNIT);

  // Give larger countries a slightly wider forgiveness zone
  const sizeRadius = Math.min(
    36,
    Math.max(8, Math.sqrt(country.bbox.width * country.bbox.height) * 0.28)
  );
  const effectiveDist = Math.max(0, svgDistance - sizeRadius * 0.55);

  let score = 0;
  if (effectiveDist <= 4.5) {
    score = MAX_SCORE_PER_COUNTRY;
  } else {
    score = Math.round(MAX_SCORE_PER_COUNTRY * Math.exp(-effectiveDist / 96));
    score = Math.max(0, Math.min(MAX_SCORE_PER_COUNTRY, score));
  }

  let tier: ScoreTier;
  let label: string;
  let color: string;

  if (score >= 930) {
    tier = 'bullseye';
    label = 'Spot on!';
    color = '#4C8A6A';
  } else if (score >= 760) {
    tier = 'close';
    label = 'So close!';
    color = '#428781';
  } else if (score >= 520) {
    tier = 'good';
    label = 'Pretty good';
    color = '#AE862B';
  } else if (score >= 280) {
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
  if (km < 40) return 'Right there!';
  if (km >= 1000) {
    return `${(km / 1000).toFixed(1)}k km away`;
  }
  return `${Math.round(km / 10) * 10} km away`;
}
