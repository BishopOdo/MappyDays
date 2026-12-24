import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SVG_PATH = path.join(ROOT, 'assets', 'simple-world-map', 'world-map.svg');
const CSV_PATH = path.join(ROOT, 'assets', 'simple-world-map', 'mapping.csv');
const OUT_PATH = path.join(ROOT, 'src', 'data', 'countries.generated.ts');

/**
 * Parse a simple SVG path string (handles M, m, L, l, H, h, V, v, Z, z and curves by sampling control/end points)
 * and return bounding box and polygon vertices approximation for centroid calculation.
 */
function parsePathPoints(d) {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?/g) || [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const points = [];

  const record = (x, y) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    points.push([x, y]);
  };

  const isNum = (tok) => tok !== undefined && /^[-+.\d]/.test(tok);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
    }
    switch (cmd) {
      case 'M':
        cx = Number(tokens[i++]);
        cy = Number(tokens[i++]);
        sx = cx;
        sy = cy;
        record(cx, cy);
        cmd = 'L';
        break;
      case 'm':
        cx += Number(tokens[i++]);
        cy += Number(tokens[i++]);
        sx = cx;
        sy = cy;
        record(cx, cy);
        cmd = 'l';
        break;
      case 'L':
        cx = Number(tokens[i++]);
        cy = Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'l':
        cx += Number(tokens[i++]);
        cy += Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'H':
        cx = Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'h':
        cx += Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'V':
        cy = Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'v':
        cy += Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'C':
        i += 4;
        cx = Number(tokens[i++]);
        cy = Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'c':
        i += 4;
        cx += Number(tokens[i++]);
        cy += Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'S':
      case 'Q':
        i += 2;
        cx = Number(tokens[i++]);
        cy = Number(tokens[i++]);
        record(cx, cy);
        break;
      case 's':
      case 'q':
        i += 2;
        cx += Number(tokens[i++]);
        cy += Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'T':
        cx = Number(tokens[i++]);
        cy = Number(tokens[i++]);
        record(cx, cy);
        break;
      case 't':
        cx += Number(tokens[i++]);
        cy += Number(tokens[i++]);
        record(cx, cy);
        break;
      case 'Z':
      case 'z':
        cx = sx;
        cy = sy;
        break;
      default:
        // Skip unexpected token safely
        if (isNum(tokens[i])) i++;
        break;
    }
  }

  return { minX, minY, maxX, maxY, points };
}

function bboxArea(b) {
  return Math.max(0, b.maxX - b.minX) * Math.max(0, b.maxY - b.minY);
}

function parseCsv(csv) {
  const map = new Map();
  const lines = csv.split(/\r?\n/).slice(1);
  for (const line of lines) {
    if (!line.trim()) continue;
    const match = line.match(/^"([^"]+)","([^"]+)"$/);
    if (match) {
      map.set(match[1].trim(), match[2].trim());
    }
  }
  return map;
}

const REGION_BY_CODE = {
  // Europe
  al: 'Europe', at: 'Europe', ba: 'Europe', be: 'Europe', bg: 'Europe', by: 'Europe',
  ch: 'Europe', cy: 'Europe', cz: 'Europe', de: 'Europe', dk: 'Europe', ee: 'Europe',
  es: 'Europe', fi: 'Europe', fr: 'Europe', gb: 'Europe', gr: 'Europe', hr: 'Europe',
  hu: 'Europe', ie: 'Europe', is: 'Europe', it: 'Europe', lt: 'Europe', lu: 'Europe',
  lv: 'Europe', md: 'Europe', me: 'Europe', mk: 'Europe', mt: 'Europe', nl: 'Europe',
  no: 'Europe', pl: 'Europe', pt: 'Europe', ro: 'Europe', rs: 'Europe', ru: 'Europe',
  se: 'Europe', si: 'Europe', sk: 'Europe', ua: 'Europe',
  // North America
  bs: 'North America', bz: 'North America', ca: 'North America', cr: 'North America',
  cu: 'North America', dm: 'North America', do: 'North America', gl: 'North America',
  gt: 'North America', hn: 'North America', ht: 'North America', jm: 'North America',
  lc: 'North America', mx: 'North America', ni: 'North America', pa: 'North America',
  pr: 'North America', sv: 'North America', tt: 'North America', us: 'North America',
  vc: 'North America',
  // South America
  ar: 'South America', bo: 'South America', br: 'South America', cl: 'South America',
  co: 'South America', ec: 'South America', fk: 'South America', gy: 'South America',
  pe: 'South America', py: 'South America', sr: 'South America', uy: 'South America',
  ve: 'South America',
  // Africa
  _somaliland: 'Africa', ao: 'Africa', bf: 'Africa', bi: 'Africa', bj: 'Africa',
  bw: 'Africa', cd: 'Africa', cf: 'Africa', cg: 'Africa', ci: 'Africa', cm: 'Africa',
  cv: 'Africa', dj: 'Africa', dz: 'Africa', eg: 'Africa', eh: 'Africa', er: 'Africa',
  et: 'Africa', ga: 'Africa', gh: 'Africa', gm: 'Africa', gn: 'Africa', gq: 'Africa',
  gw: 'Africa', ke: 'Africa', km: 'Africa', lr: 'Africa', ls: 'Africa', ly: 'Africa',
  ma: 'Africa', mg: 'Africa', ml: 'Africa', mr: 'Africa', mu: 'Africa', mw: 'Africa',
  mz: 'Africa', na: 'Africa', ne: 'Africa', ng: 'Africa', rw: 'Africa', sc: 'Africa',
  sd: 'Africa', sl: 'Africa', sn: 'Africa', so: 'Africa', ss: 'Africa', st: 'Africa',
  sz: 'Africa', td: 'Africa', tg: 'Africa', tn: 'Africa', tz: 'Africa', ug: 'Africa',
  za: 'Africa', zm: 'Africa', zw: 'Africa',
  // Asia
  ae: 'Asia', af: 'Asia', am: 'Asia', az: 'Asia', bd: 'Asia', bn: 'Asia', bt: 'Asia',
  cn: 'Asia', ge: 'Asia', id: 'Asia', il: 'Asia', in: 'Asia', iq: 'Asia', ir: 'Asia',
  jo: 'Asia', jp: 'Asia', kg: 'Asia', kh: 'Asia', kp: 'Asia', kr: 'Asia', kw: 'Asia',
  kz: 'Asia', la: 'Asia', lb: 'Asia', lk: 'Asia', mm: 'Asia', mn: 'Asia', mv: 'Asia',
  my: 'Asia', np: 'Asia', om: 'Asia', ph: 'Asia', pk: 'Asia', ps: 'Asia', qa: 'Asia',
  sa: 'Asia', sg: 'Asia', sy: 'Asia', th: 'Asia', tj: 'Asia', tl: 'Asia', tm: 'Asia',
  tr: 'Asia', tw: 'Asia', uz: 'Asia', vn: 'Asia', ye: 'Asia',
  // Oceania
  au: 'Oceania', fj: 'Oceania', nc: 'Oceania', nz: 'Oceania', pg: 'Oceania',
  sb: 'Oceania', vu: 'Oceania',
  // Other / Antarctic
  tf: 'Other',
};

// Nicer display names for legacy CSV names and extra islands present in world-map.svg
const DISPLAY_NAME_OVERRIDES = {
  ba: 'Bosnia and Herzegovina',
  ci: "Côte d'Ivoire",
  cv: 'Cabo Verde',
  cz: 'Czechia',
  dm: 'Dominica',
  eh: 'Western Sahara',
  km: 'Comoros',
  lc: 'Saint Lucia',
  mk: 'North Macedonia',
  mt: 'Malta',
  mu: 'Mauritius',
  mv: 'Maldives',
  sc: 'Seychelles',
  st: 'São Tomé and Príncipe',
  sz: 'Eswatini',
  tr: 'Türkiye',
  vc: 'Saint Vincent and the Grenadines',
};

const svgText = fs.readFileSync(SVG_PATH, 'utf8');
const csvText = fs.readFileSync(CSV_PATH, 'utf8');
const nameMap = parseCsv(csvText);

const viewBoxMatch = svgText.match(/viewBox="([^"]+)"/);
const viewBox = viewBoxMatch ? viewBoxMatch[1] : '30.767 241.591 784.077 458.627';
const [vbX, vbY, vbW, vbH] = viewBox.split(/\s+/).map(Number);

// Extract direct child <path .../> and <g id="...">...</g> inside the outer <g>
const innerMatch = svgText.match(/<g>\s*([\s\S]*?)\s*<\/g>\s*<\/svg>/);
if (!innerMatch) {
  throw new Error('Could not find outer <g> in world-map.svg');
}
const inner = innerMatch[1];

const countries = [];
const topLevelRegex = /<g\s+id="([^"]+)">([\s\S]*?)<\/g>|<path\s+id="([^"]+)"[^>]*d="([^"]+)"[^>]*\/>/g;

let m;
while ((m = topLevelRegex.exec(inner)) !== null) {
  let id;
  let paths = [];
  if (m[1]) {
    id = m[1];
    const groupBody = m[2];
    const pathRegex = /<path([^>]*)\/>/g;
    let pm;
    while ((pm = pathRegex.exec(groupBody)) !== null) {
      const attrs = pm[1];
      const dMatch = attrs.match(/d="([^"]+)"/);
      if (!dMatch) continue;
      const isMainland = /class="[^"]*mainland[^"]*"/.test(attrs);
      paths.push({ d: dMatch[1], mainland: isMainland });
    }
  } else {
    id = m[3];
    paths.push({ d: m[4], mainland: true });
  }

  if (paths.length === 0) continue;

  // Analyze bboxes
  const parsed = paths.map((p) => {
    const info = parsePathPoints(p.d);
    return { ...p, ...info, area: bboxArea(info) };
  });

  // Combined bbox across all paths
  const fullBbox = parsed.reduce(
    (acc, p) => ({
      minX: Math.min(acc.minX, p.minX),
      minY: Math.min(acc.minY, p.minY),
      maxX: Math.max(acc.maxX, p.maxX),
      maxY: Math.max(acc.maxY, p.maxY),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  );

  // Anchor path for centroid: mainland if present, otherwise largest bbox area
  const mainland = parsed.find((p) => p.mainland) || [...parsed].sort((a, b) => b.area - a.area)[0];
  const anchorX = Number(((mainland.minX + mainland.maxX) / 2).toFixed(2));
  const anchorY = Number(((mainland.minY + mainland.maxY) / 2).toFixed(2));

  // For the preview outline bbox, exclude tiny far-flung territories when mainland exists and width/height balloons
  const mainW = mainland.maxX - mainland.minX;
  const mainH = mainland.maxY - mainland.minY;
  const fullW = fullBbox.maxX - fullBbox.minX;
  const fullH = fullBbox.maxY - fullBbox.minY;
  const useMainBbox =
    paths.length > 1 && (fullW > mainW * 1.9 || fullH > mainH * 1.9);

  const previewBbox = useMainBbox
    ? {
        x: Number(mainland.minX.toFixed(2)),
        y: Number(mainland.minY.toFixed(2)),
        width: Number(Math.max(1, mainW).toFixed(2)),
        height: Number(Math.max(1, mainH).toFixed(2)),
      }
    : {
        x: Number(fullBbox.minX.toFixed(2)),
        y: Number(fullBbox.minY.toFixed(2)),
        width: Number(Math.max(1, fullW).toFixed(2)),
        height: Number(Math.max(1, fullH).toFixed(2)),
      };

  const name = DISPLAY_NAME_OVERRIDES[id] || nameMap.get(id) || id.replace(/^_/, '');
  const region = REGION_BY_CODE[id] || 'Other';

  countries.push({
    id,
    name,
    region,
    paths: paths.map((p) => p.d),
    mainlandPath: mainland.d,
    anchor: { x: anchorX, y: anchorY },
    bbox: previewBbox,
    area: Number(mainland.area.toFixed(2)),
  });
}

// Sort alphabetically by name
countries.sort((a, b) => a.name.localeCompare(b.name));

const header = `// Auto-generated by scripts/extract-map.mjs from flekschas/simple-world-map (CC BY-SA 3.0)
export interface CountryDatum {
  id: string;
  name: string;
  region: string;
  paths: string[];
  mainlandPath: string;
  anchor: { x: number; y: number };
  bbox: { x: number; y: number; width: number; height: number };
  area: number;
}

export const MAP_VIEWBOX = {
  x: ${vbX},
  y: ${vbY},
  width: ${vbW},
  height: ${vbH},
  raw: '${viewBox}',
} as const;

export const COUNTRIES: CountryDatum[] = `;

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, `${header}${JSON.stringify(countries, null, 2)};\n`, 'utf8');

console.log(`Extracted ${countries.length} countries -> ${OUT_PATH}`);
