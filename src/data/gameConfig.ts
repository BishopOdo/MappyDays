import { MAP_VIEWBOX, type CountryDatum } from './countries.generated';
import type { GameMode, PastelSwatch, RegionFilter, RoundLengthOption } from '../types/game';

export const PASTEL_PALETTE: PastelSwatch[] = [
  { fill: '#BFE4CF', stroke: '#73AC8E', accent: '#4C8A6A' }, // Sage Mint
  { fill: '#F8CFCB', stroke: '#CC8881', accent: '#B0625A' }, // Blush Coral
  { fill: '#FDEAB6', stroke: '#D3AE55', accent: '#AE862B' }, // Buttercream
  { fill: '#DAD1F5', stroke: '#9282C9', accent: '#6B5BA8' }, // Soft Lavender
  { fill: '#FBD8BA', stroke: '#CE9260', accent: '#AE6D38' }, // Peach Mist
  { fill: '#C0E0F7', stroke: '#70A3C9', accent: '#477FA9' }, // Powder Blue
  { fill: '#BCE7E4', stroke: '#69AAA5', accent: '#428781' }, // Seafoam
  { fill: '#F6D1E3', stroke: '#C682A5', accent: '#A85C84' }, // Petal Pink
];

export const REGION_OPTIONS: {
  id: RegionFilter;
  label: string;
  subtitle: string;
}[] = [
  { id: 'classic', label: 'Classic', subtitle: 'Well-known countries' },
  { id: 'Europe', label: 'Europe', subtitle: 'European nations' },
  { id: 'Americas', label: 'Americas', subtitle: 'North & South America' },
  { id: 'Africa', label: 'Africa', subtitle: 'African nations' },
  { id: 'Asia & Oceania', label: 'Asia & Oceania', subtitle: 'East to Pacific' },
  { id: 'world', label: 'All 197', subtitle: 'UN + observers + XK/TW' },
];

export const GAME_MODE_OPTIONS: {
  id: GameMode;
  label: string;
  subtitle: string;
}[] = [
  { id: 'outline', label: 'Outline', subtitle: 'Shape + name' },
  { id: 'flag', label: 'Flag Drop', subtitle: 'Match the flag' },
  { id: 'capital', label: 'Capital Drop', subtitle: 'Find the capital' },
];

export const ROUND_LENGTH_OPTIONS: RoundLengthOption[] = [
  10, 20, 50, 100, 197, 'timed',
];

export interface ZoomPreset {
  id: string;
  label: string;
  viewBox: { x: number; y: number; width: number; height: number };
}

export const CONTINENT_ZOOM_PRESETS: ZoomPreset[] = [
  // Extra open ocean on the left so the bottom-left prompt card NEVER covers South America!
  { id: 'world', label: 'World', viewBox: { x: -130, y: 0, width: 1130, height: 505 } },
  { id: 'na', label: 'N. Am', viewBox: { x: 45, y: 18, width: 410, height: 260 } },
  { id: 'sa', label: 'S. Am', viewBox: { x: 105, y: 235, width: 320, height: 245 } },
  { id: 'eu', label: 'Europe', viewBox: { x: 345, y: 36, width: 245, height: 155 } },
  { id: 'af', label: 'Africa', viewBox: { x: 340, y: 150, width: 300, height: 270 } },
  { id: 'as', label: 'Asia', viewBox: { x: 465, y: 70, width: 405, height: 280 } },
  { id: 'oc', label: 'Oceania', viewBox: { x: 695, y: 255, width: 305, height: 225 } },
];

export const HOTSPOT_ZOOM_PRESETS: ZoomPreset[] = [
  { id: 'balkans', label: 'Balkans', viewBox: { x: 445, y: 102, width: 125, height: 82 } },
  { id: 'west-africa', label: 'W. Africa', viewBox: { x: 405, y: 214, width: 122, height: 80 } },
  { id: 'caribbean', label: 'Caribbean', viewBox: { x: 222, y: 194, width: 128, height: 86 } },
  { id: 'gulf', label: 'Gulf', viewBox: { x: 538, y: 166, width: 122, height: 80 } },
];

export interface AutoZoomZone {
  id: string;
  label: string;
  cx: number;
  cy: number;
  triggerRadius: number;
  viewBox: { x: number; y: number; width: number; height: number };
}

export const AUTO_ZOOM_ZONES: AutoZoomZone[] = [
  {
    id: 'balkans',
    label: 'Balkans',
    cx: 503,
    cy: 144,
    triggerRadius: 34,
    viewBox: { x: 432, y: 98, width: 150, height: 92 },
  },
  {
    id: 'west-africa',
    label: 'W. Africa',
    cx: 462,
    cy: 258,
    triggerRadius: 30,
    viewBox: { x: 398, y: 212, width: 138, height: 92 },
  },
  {
    id: 'caribbean',
    label: 'Caribbean',
    cx: 286,
    cy: 240,
    triggerRadius: 34,
    viewBox: { x: 218, y: 192, width: 145, height: 98 },
  },
  {
    id: 'gulf',
    label: 'Gulf',
    cx: 598,
    cy: 206,
    triggerRadius: 30,
    viewBox: { x: 530, y: 162, width: 142, height: 92 },
  },
];

/**
 * Curated viewBox framing for each map pool (auto-zooms regional pools so every country fits comfortably
 * with NO manual scrolling/zooming needed).
 */
export function getRegionViewBox(region: RegionFilter): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  switch (region) {
    case 'Europe':
      // Framed on Europe (Iceland to Ural/Cyprus, Scandinavia to Mediterranean)
      return { x: 365, y: 28, width: 235, height: 170 };
    case 'Americas':
      // North & South America (Alaska/Greenland down to Tierra del Fuego)
      return { x: 105, y: 18, width: 365, height: 470 };
    case 'Africa':
      // Africa + Madagascar with slight Mediterranean context
      return { x: 380, y: 146, width: 255, height: 278 };
    case 'Asia & Oceania':
      // Middle East through East Asia, Australia, New Zealand & Pacific islands
      return { x: 505, y: 78, width: 495, height: 405 };
    case 'classic':
    case 'world':
    default:
      return {
        x: -130,
        y: 0,
        width: 1130,
        height: 505,
      };
  }
}

// Well-known countries for Classic mode (excludes tiny islands and non-sovereign territories)
const CLASSIC_EXCLUDE_NAMES = new Set([
  'Somaliland',
  'Northern Cyprus',
  'Siachen Glacier',
  'Western Sahara',
  'Falkland Islands',
  'New Caledonia',
  'Brunei',
  'Gambia',
  'Guinea-Bissau',
  'Equatorial Guinea',
  'Burundi',
  'Rwanda',
  'Djibouti',
  'Eswatini',
  'Lesotho',
  'Timor-Leste',
  'Palestine',
  'Luxembourg',
  'Andorra',
  'Monaco',
  'Liechtenstein',
  'San Marino',
  'Vatican',
  'Malta',
  'Jersey',
  'Guernsey',
  'Isle of Man',
  'Åland',
  'Aland',
  'Faeroe Is.',
  'Faroe Is.',
  'Puerto Rico',
  'Trinidad and Tobago',
  'Bahamas',
  'Belize',
  'Dominica',
  'Saint Lucia',
  'St. Vin. and Gren.',
  'Grenada',
  'Barbados',
  'Antigua and Barb.',
  'St. Kitts and Nevis',
  'Montserrat',
  'Anguilla',
  'British Virgin Is.',
  'U.S. Virgin Is.',
  'Cayman Is.',
  'Turks and Caicos Is.',
  'Aruba',
  'Curaçao',
  'Sint Maarten',
  'St-Martin',
  'St-Barthélemy',
  'Bermuda',
  'St. Pierre and Miquelon',
  'Cabo Verde',
  'Comoros',
  'Mauritius',
  'Seychelles',
  'São Tomé and Principe',
  'St. Helena',
  'Maldives',
  'Bahrain',
  'Qatar',
  'Kuwait',
  'Singapore',
  'Hong Kong',
  'Macao',
  'Cyprus',
  'Lebanon',
  'Bhutan',
  'Fiji',
  'Vanuatu',
  'Solomon Islands',
  'Samoa',
  'American Samoa',
  'Tonga',
  'Kiribati',
  'Micronesia',
  'Marshall Is.',
  'Palau',
  'Nauru',
  'Tuvalu',
  'Guam',
  'N. Mariana Is.',
  'Fr. Polynesia',
  'El Salvador',
  'Haiti',
  'Dominican Republic',
  'Jamaica',
  'Kosovo',
  'Montenegro',
  'North Macedonia',
  'Slovenia',
  'Moldova',
  'Armenia',
  'Azerbaijan',
  'Georgia',
  'Albania',
  'Bosnia and Herzegovina',
]);

// Non-UN territories, dependencies & disputed regions excluded from the exact 197 "All Countries" pool
// (193 UN member states + Vatican & Palestine + Kosovo + Taiwan = 197)
const NON_197_TERRITORIES = new Set([
  'Åland',
  'American Samoa',
  'Anguilla',
  'Aruba',
  'Bermuda',
  'British Virgin Is.',
  'Cayman Is.',
  'Curaçao',
  'Faeroe Is.',
  'Fr. Polynesia',
  'Greenland',
  'Guam',
  'Guernsey',
  'Hong Kong',
  'Isle of Man',
  'Jersey',
  'Macao',
  'Montserrat',
  'New Caledonia',
  'Northern Cyprus',
  'Puerto Rico',
  'Saint Helena',
  'Siachen Glacier',
  'Sint Maarten',
  'Somaliland',
  'St. Pierre and Miquelon',
  'Turks and Caicos Is.',
  'U.S. Virgin Is.',
  'Western Sahara',
]);

// Exclude tiny specks from regional pools when they're basically invisible
const REGIONAL_TINY_EXCLUDE = new Set([
  'Siachen Glacier',
  'Vatican',
  'Monaco',
  'San Marino',
  'Liechtenstein',
  'Andorra',
  'Jersey',
  'Guernsey',
  'Isle of Man',
  'Montserrat',
  'Anguilla',
  'St-Barthélemy',
  'St-Martin',
  'Sint Maarten',
  'St. Pierre and Miquelon',
  'American Samoa',
  'Nauru',
  'Tuvalu',
  'Macao',
  'Hong Kong',
  'St. Helena',
]);

export function isIn197Pool(name: string): boolean {
  return !NON_197_TERRITORIES.has(name);
}

export function filterCountries(
  all: CountryDatum[],
  region: RegionFilter
): CountryDatum[] {
  if (region === 'world') return all.filter((c) => !NON_197_TERRITORIES.has(c.name));
  if (region === 'classic') {
    return all.filter((c) => !CLASSIC_EXCLUDE_NAMES.has(c.name) && c.area >= 32);
  }
  if (region === 'Americas') {
    return all.filter(
      (c) =>
        (c.region === 'North America' || c.region === 'South America') &&
        !REGIONAL_TINY_EXCLUDE.has(c.name) &&
        c.area >= 8
    );
  }
  if (region === 'Asia & Oceania') {
    return all.filter(
      (c) =>
        (c.region === 'Asia' || c.region === 'Oceania') &&
        !REGIONAL_TINY_EXCLUDE.has(c.name) &&
        c.area >= 8
    );
  }
  return all.filter(
    (c) => c.region === region && !REGIONAL_TINY_EXCLUDE.has(c.name) && c.area >= 4
  );
}

export function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickSwatch(index: number, seedId: string): PastelSwatch {
  let hash = index;
  for (let i = 0; i < seedId.length; i++) {
    hash = (hash * 31 + seedId.charCodeAt(i)) >>> 0;
  }
  return PASTEL_PALETTE[hash % PASTEL_PALETTE.length];
}

// Soft decorative showcase colors for the idle start-screen background map (ISO numeric IDs)
export const MENU_PREVIEW_COUNTRIES: Record<string, number> = {
  '250': 0, // France
  '076': 4, // Brazil
  '392': 1, // Japan
  '036': 2, // Australia
  '818': 5, // Egypt
  '124': 3, // Canada
  '356': 6, // India
  '032': 7, // Argentina
  '710': 0, // South Africa
  '380': 2, // Italy
  '484': 1, // Mexico
  '578': 5, // Norway
  '792': 3, // Turkey
  '604': 6, // Peru
  '360': 4, // Indonesia
  '352': 7, // Iceland
  '450': 2, // Madagascar
  '826': 3, // UK
  '276': 4, // Germany
  '724': 0, // Spain
  '156': 5, // China
  '840': 6, // US
  '554': 0, // New Zealand
  '764': 7, // Thailand
  '170': 2, // Colombia
  '404': 1, // Kenya
  '504': 4, // Morocco
  '752': 6, // Sweden
  '300': 1, // Greece
};
