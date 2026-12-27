export type GamePhase = 'menu' | 'playing' | 'summary';

export type GameMode = 'outline' | 'flag' | 'capital';

export type DifficultyMode = 'normal' | 'easy';

export type RoundLengthOption = 10 | 20 | 50 | 100 | 197 | 'timed';

export type RegionFilter =
  | 'classic'
  | 'world'
  | 'Europe'
  | 'Americas'
  | 'Africa'
  | 'Asia & Oceania';

export interface GameSettings {
  mode: GameMode;
  difficulty: DifficultyMode;
  region: RegionFilter;
  roundLength: RoundLengthOption;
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
  timeDelta?: number; // +5 / -5 in timed mode
  placedAt: number; // timestamp for confetti / animation keys
}

export type ScoreTier = 'bullseye' | 'close' | 'good' | 'okay' | 'far';
