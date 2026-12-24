export type GamePhase = 'menu' | 'playing' | 'revealing' | 'summary';

export type DifficultyMode = 'normal' | 'easy';

export type RegionFilter =
  | 'classic'
  | 'world'
  | 'Europe'
  | 'Americas'
  | 'Africa'
  | 'Asia & Oceania';

export interface GameSettings {
  difficulty: DifficultyMode;
  region: RegionFilter;
  roundLength: 10 | 20 | 50 | 100 | 197;
}

export interface PastelSwatch {
  fill: string;
  stroke: string;
  accent: string;
}

export interface PlacementResult {
  countryId: string;
  countryName: string;
  region: string;
  guess: { x: number; y: number };
  actual: { x: number; y: number };
  svgDistance: number;
  kmDistance: number;
  score: number;
  tier: ScoreTier;
  swatch: PastelSwatch;
}

export type ScoreTier = 'bullseye' | 'close' | 'good' | 'okay' | 'far';
