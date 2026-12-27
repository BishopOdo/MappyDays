import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { geoNaturalEarth1, geoPath, geoArea } from 'd3-geo';
import { feature } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const OUT_PATH = path.join(ROOT, 'src', 'data', 'countries.generated.ts');

// ViewBox dimensions for projected world map (Natural Earth 1, Antarctica excluded)
const VB_WIDTH = 1000;
const VB_HEIGHT = 500;

// ISO 3166-1 numeric code -> region
const REGION_BY_ISO = {
  // Europe
  '008': 'Europe', '020': 'Europe', '040': 'Europe', '056': 'Europe', '070': 'Europe',
  '100': 'Europe', '112': 'Europe', '191': 'Europe', '196': 'Europe', '203': 'Europe',
  '208': 'Europe', '233': 'Europe', '246': 'Europe', '250': 'Europe', '276': 'Europe',
  '300': 'Europe', '348': 'Europe', '352': 'Europe', '372': 'Europe', '380': 'Europe',
  '428': 'Europe', '438': 'Europe', '440': 'Europe', '442': 'Europe', '470': 'Europe',
  '492': 'Europe', '498': 'Europe', '499': 'Europe', '528': 'Europe', '578': 'Europe',
  '616': 'Europe', '620': 'Europe', '642': 'Europe', '643': 'Europe', '674': 'Europe',
  '688': 'Europe', '703': 'Europe', '705': 'Europe', '724': 'Europe', '752': 'Europe',
  '756': 'Europe', '804': 'Europe', '807': 'Europe', '826': 'Europe', '831': 'Europe',
  '832': 'Europe', '833': 'Europe', '248': 'Europe', '234': 'Europe', '336': 'Europe',
  // North America
  '028': 'North America', '044': 'North America', '052': 'North America', '060': 'North America',
  '084': 'North America', '124': 'North America', '136': 'North America', '188': 'North America',
  '192': 'North America', '212': 'North America', '214': 'North America', '222': 'North America',
  '304': 'North America', '308': 'North America', '320': 'North America', '332': 'North America',
  '340': 'North America', '388': 'North America', '484': 'North America', '531': 'North America',
  '533': 'North America', '534': 'North America', '558': 'North America', '591': 'North America',
  '630': 'North America', '659': 'North America', '660': 'North America', '662': 'North America',
  '666': 'North America', '670': 'North America', '780': 'North America', '796': 'North America',
  '840': 'North America', '850': 'North America', '092': 'North America', '500': 'South America',
  // South America
  '032': 'South America', '068': 'South America', '076': 'South America', '152': 'South America',
  '170': 'South America', '218': 'South America', '328': 'South America', '600': 'South America',
  '604': 'South America', '740': 'South America', '858': 'South America', '862': 'South America',
  // Africa
  '012': 'Africa', '024': 'Africa', '072': 'Africa', '108': 'Africa', '120': 'Africa',
  '132': 'Africa', '140': 'Africa', '148': 'Africa', '174': 'Africa', '178': 'Africa',
  '180': 'Africa', '204': 'Africa', '226': 'Africa', '231': 'Africa', '232': 'Africa',
  '262': 'Africa', '266': 'Africa', '270': 'Africa', '288': 'Africa', '324': 'Africa',
  '384': 'Africa', '404': 'Africa', '426': 'Africa', '430': 'Africa', '434': 'Africa',
  '450': 'Africa', '454': 'Africa', '466': 'Africa', '478': 'Africa', '480': 'Africa',
  '504': 'Africa', '508': 'Africa', '516': 'Africa', '562': 'Africa', '566': 'Africa',
  '624': 'Africa', '646': 'Africa', '654': 'Africa', '678': 'Africa', '686': 'Africa',
  '690': 'Africa', '694': 'Africa', '706': 'Africa', '710': 'Africa', '716': 'Africa',
  '728': 'Africa', '729': 'Africa', '732': 'Africa', '748': 'Africa', '768': 'Africa',
  '788': 'Africa', '800': 'Africa', '818': 'Africa', '834': 'Africa', '854': 'Africa',
  '894': 'Africa',
  // Asia
  '004': 'Asia', '031': 'Asia', '048': 'Asia', '050': 'Asia', '051': 'Asia',
  '064': 'Asia', '096': 'Asia', '104': 'Asia', '116': 'Asia', '144': 'Asia',
  '156': 'Asia', '158': 'Asia', '268': 'Asia', '344': 'Asia', '356': 'Asia',
  '360': 'Asia', '364': 'Asia', '368': 'Asia', '376': 'Asia', '392': 'Asia',
  '398': 'Asia', '400': 'Asia', '408': 'Asia', '410': 'Asia', '414': 'Asia',
  '417': 'Asia', '418': 'Asia', '422': 'Asia', '446': 'Asia', '458': 'Asia',
  '462': 'Asia', '496': 'Asia', '512': 'Asia', '524': 'Asia', '586': 'Asia',
  '608': 'Asia', '626': 'Asia', '634': 'Asia', '682': 'Asia', '702': 'Asia',
  '704': 'Asia', '760': 'Asia', '762': 'Asia', '764': 'Asia', '784': 'Asia',
  '792': 'Asia', '795': 'Asia', '860': 'Asia', '887': 'Asia', '275': 'Asia',
  // Oceania
  '036': 'Oceania', '242': 'Oceania', '258': 'Oceania', '316': 'Oceania', '540': 'Oceania',
  '548': 'Oceania', '554': 'Oceania', '583': 'Oceania', '584': 'Oceania', '585': 'Oceania',
  '598': 'Oceania', '090': 'Oceania', '882': 'Oceania', '776': 'Oceania', '296': 'Oceania',
  '520': 'Oceania', '798': 'Oceania', '016': 'Oceania',
};

// Nicer display names for a few Natural Earth labels
const NAME_OVERRIDES = {
  'United States of America': 'United States',
  'Dem. Rep. Congo': 'Democratic Republic of the Congo',
  'Central African Rep.': 'Central African Republic',
  'Dominican Rep.': 'Dominican Republic',
  'Eq. Guinea': 'Equatorial Guinea',
  'S. Sudan': 'South Sudan',
  'Bosnia and Herz.': 'Bosnia and Herzegovina',
  'Solomon Is.': 'Solomon Islands',
  'Falkland Is.': 'Falkland Islands',
  'W. Sahara': 'Western Sahara',
  'N. Cyprus': 'Northern Cyprus',
  'Macedonia': 'North Macedonia',
  'eSwatini': 'Eswatini',
  'Turkey': 'Türkiye',
  'Czechia': 'Czechia',
  "Côte d'Ivoire": "Côte d'Ivoire",
};

// Countries/territories we exclude from gameplay (Antarctica & tiny uninhabited specks)
const EXCLUDE_NAMES = new Set([
  'Antarctica',
  'Fr. S. Antarctic Lands',
  'Heard I. and McDonald Is.',
  'S. Geo. and the Is.',
  'Ashmore and Cartier Is.',
  'Indian Ocean Ter.',
  'Clipperton I.',
]);

// Curated fallback region by name for features without numeric ISO codes (e.g. Kosovo, Somaliland)
const REGION_BY_NAME = {
  Kosovo: 'Europe',
  Somaliland: 'Africa',
  'Northern Cyprus': 'Europe',
  'N. Cyprus': 'Europe',
  'Siachen Glacier': 'Asia',
  Aland: 'Europe',
  Åland: 'Europe',
};

/**
 * Round numbers in an SVG path string to 1 decimal place to shrink payload drastically
 * while keeping sub-pixel visual crispness.
 */
function compactPath(d) {
  if (!d) return '';
  return d.replace(/-?\d+\.\d+/g, (n) => {
    const rounded = Number(n).toFixed(1);
    return rounded.endsWith('.0') ? rounded.slice(0, -2) : rounded;
  });
}

/**
 * Extract the mainland polygon (largest spherical area) from a GeoJSON Feature
 * so anchors for countries with distant overseas territories (France, USA, etc.) stay on their mainland.
 */
function getMainlandFeature(feat) {
  const geom = feat.geometry;
  if (!geom || geom.type !== 'MultiPolygon') return feat;
  let bestPoly = geom.coordinates[0];
  let bestArea = -1;
  for (const coords of geom.coordinates) {
    const sub = { type: 'Feature', properties: feat.properties, geometry: { type: 'Polygon', coordinates: coords } };
    const a = geoArea(sub);
    if (a > bestArea) {
      bestArea = a;
      bestPoly = coords;
    }
  }
  return {
    type: 'Feature',
    properties: feat.properties,
    geometry: { type: 'Polygon', coordinates: bestPoly },
  };
}

// Load Natural Earth 1:50m TopoJSON files from world-atlas
const rawCountries = require('world-atlas/countries-50m.json');
const rawLand = require('world-atlas/land-50m.json');

// Apply topology-preserving simplification using quantile threshold:
// keeps ~190-200 crisp vertices on Italy (9x more detailed than simple-world-map) while staying super fast!
const preCountries = presimplify(rawCountries);
const countriesTopo = simplify(preCountries, quantile(preCountries, 0.28));
const preLand = presimplify(rawLand);
const landTopo = simplify(preLand, quantile(preLand, 0.28));

const countriesGeo = feature(countriesTopo, countriesTopo.objects.countries);
const landGeo = feature(landTopo, landTopo.objects.land);

// Exclude Antarctica before fitting the projection so the inhabited world fills the map nicely!
const visibleCountryFeatures = countriesGeo.features.filter(
  (f) => !EXCLUDE_NAMES.has(f.properties?.name)
);

// Fit projection to the visible world (minus Antarctica, slightly cropped polar latitude)
const fitCollection = {
  type: 'FeatureCollection',
  features: visibleCountryFeatures,
};

// Standard atlas centering: rotate 11.5° east so the cut runs through 168.5°W (open Pacific),
// keeping Samoa, Tonga, Fiji, Tuvalu, Kiribati & eastern Russia cleanly together on the RIGHT side
// and leaving the bottom-left empty for the country prompt card.
const projection = geoNaturalEarth1()
  .rotate([-11.5, 0])
  .fitExtent(
    [
      [16, 12],
      [VB_WIDTH - 16, VB_HEIGHT - 10],
    ],
    fitCollection
  );

const pathGen = geoPath(projection);

// Build dissolved land coastal outline path (clip out Antarctica by filtering its polygon below -60 deg)
function stripAntarcticaFromLand(landFeatureCollection) {
  const outFeatures = [];
  for (const f of landFeatureCollection.features) {
    const geom = f.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon') {
      const avgLat =
        geom.coordinates[0].reduce((sum, pt) => sum + pt[1], 0) /
        geom.coordinates[0].length;
      if (avgLat > -61) outFeatures.push(f);
    } else if (geom.type === 'MultiPolygon') {
      const kept = geom.coordinates.filter((poly) => {
        const ring = poly[0];
        if (!ring || ring.length === 0) return false;
        const avgLat = ring.reduce((sum, pt) => sum + pt[1], 0) / ring.length;
        // Drop Antarctica & sub-Antarctic ice shelf rings
        return avgLat > -61;
      });
      if (kept.length > 0) {
        outFeatures.push({
          type: 'Feature',
          properties: f.properties,
          geometry: { type: 'MultiPolygon', coordinates: kept },
        });
      }
    }
  }
  return { type: 'FeatureCollection', features: outFeatures };
}

const cleanLandGeo = stripAntarcticaFromLand(landGeo);
const landOutlinePath = compactPath(pathGen(cleanLandGeo));

const countries = [];
const seenIds = new Set();

for (const f of visibleCountryFeatures) {
  const rawName = (f.properties?.name || '').trim();
  if (!rawName) continue;
  const isoNum = String(f.id || '').padStart(3, '0');
  const displayName = NAME_OVERRIDES[rawName] || rawName;
  const region = REGION_BY_ISO[isoNum] || REGION_BY_NAME[rawName] || REGION_BY_NAME[displayName] || 'Other';

  // Skip tiny micro-dependencies that aren't in a region and would clutter the pool
  if (region === 'Other') continue;

  const fullPath = compactPath(pathGen(f));
  if (!fullPath) continue;

  const mainlandFeat = getMainlandFeature(f);
  const mainBounds = pathGen.bounds(mainlandFeat);
  const fullBounds = pathGen.bounds(f);
  const mainCentroid = pathGen.centroid(mainlandFeat);

  // Skip invalid/degenerate geometry
  if (
    !Number.isFinite(mainCentroid[0]) ||
    !Number.isFinite(mainCentroid[1]) ||
    !Number.isFinite(mainBounds[0][0]) ||
    !Number.isFinite(mainBounds[1][0])
  ) {
    continue;
  }

  const mainW = Math.max(0.5, mainBounds[1][0] - mainBounds[0][0]);
  const mainH = Math.max(0.5, mainBounds[1][1] - mainBounds[0][1]);
  const fullW = Math.max(0.5, fullBounds[1][0] - fullBounds[0][0]);
  const fullH = Math.max(0.5, fullBounds[1][1] - fullBounds[0][1]);

  // For countries with far-flung overseas territories (France, USA, Netherlands, UK, Russia antimeridian),
  // frame the outline preview around the mainland so the shape stays legible!
  const useMainBbox =
    f.geometry?.type === 'MultiPolygon' &&
    (fullW > mainW * 1.85 || fullH > mainH * 1.85 || fullW > VB_WIDTH * 0.5);

  const previewBounds = useMainBbox ? mainBounds : fullBounds;
  const pbX = previewBounds[0][0];
  const pbY = previewBounds[0][1];
  const pbW = Math.max(0.5, previewBounds[1][0] - pbX);
  const pbH = Math.max(0.5, previewBounds[1][1] - pbY);

  // Unique ID (ISO numeric if valid, else slugified name)
  let id = isoNum !== '000' && isoNum !== 'undefined' && !seenIds.has(isoNum)
    ? isoNum
    : rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (seenIds.has(id)) {
    id = `${id}-${countries.length}`;
  }
  seenIds.add(id);

  // Mainland path is used for accurate preview when a country crosses the antimeridian (e.g. Russia, Fiji)
  const mainlandPath = compactPath(pathGen(mainlandFeat));
  const area = Number((mainW * mainH).toFixed(1));

  countries.push({
    id,
    name: displayName,
    region,
    d: fullPath,
    previewD: useMainBbox ? mainlandPath : fullPath,
    anchor: {
      x: Number(mainCentroid[0].toFixed(1)),
      y: Number(mainCentroid[1].toFixed(1)),
    },
    bbox: {
      x: Number(pbX.toFixed(1)),
      y: Number(pbY.toFixed(1)),
      width: Number(pbW.toFixed(1)),
      height: Number(pbH.toFixed(1)),
    },
    area,
  });
}

// Add Tuvalu (UN member state omitted from Natural Earth 1:50m because its coral atolls total ~26 km²)
// Projected directly through the exact same Natural Earth 1 projection at Funafuti (179.19°E, 8.52°S)
if (!countries.some((c) => c.name === 'Tuvalu')) {
  const tuvaluPt = projection([179.19, -8.52]);
  if (tuvaluPt && Number.isFinite(tuvaluPt[0]) && Number.isFinite(tuvaluPt[1])) {
    const tx = Number(tuvaluPt[0].toFixed(1));
    const ty = Number(tuvaluPt[1].toFixed(1));
    const r = 1.6;
    const atollPath = `M${(tx - r).toFixed(1)},${ty}A${r},${r} 0 1,0 ${(tx + r).toFixed(1)},${ty}A${r},${r} 0 1,0 ${(tx - r).toFixed(1)},${ty}Z`;
    countries.push({
      id: '798',
      name: 'Tuvalu',
      region: 'Oceania',
      d: atollPath,
      previewD: atollPath,
      anchor: { x: tx, y: ty },
      bbox: {
        x: Number((tx - r).toFixed(1)),
        y: Number((ty - r).toFixed(1)),
        width: Number((r * 2).toFixed(1)),
        height: Number((r * 2).toFixed(1)),
      },
      area: Number(((r * 2) * (r * 2)).toFixed(1)),
    });
  }
}

countries.sort((a, b) => a.name.localeCompare(b.name));

const italy = countries.find((c) => c.name === 'Italy');
const italyVerts = italy ? (italy.d.match(/[ML]/g) || []).length : 0;

const header = `// Auto-generated by scripts/build-map-data.mjs from Natural Earth 1:50m (world-atlas, Public Domain)
export interface CountryDatum {
  id: string;
  name: string;
  region: string;
  d: string;
  previewD: string;
  anchor: { x: number; y: number };
  bbox: { x: number; y: number; width: number; height: number };
  area: number;
}

export const MAP_VIEWBOX = {
  x: 0,
  y: 0,
  width: ${VB_WIDTH},
  height: ${VB_HEIGHT},
  raw: '0 0 ${VB_WIDTH} ${VB_HEIGHT}',
} as const;

export const LAND_OUTLINE_PATH = ${JSON.stringify(landOutlinePath)};

export const COUNTRIES: CountryDatum[] = `;

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, `${header}${JSON.stringify(countries)};\n`, 'utf8');

const sizeKb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
console.log(
  `Built Natural Earth 1:50m dataset: ${countries.length} countries, land outline ${(landOutlinePath.length / 1024).toFixed(1)} KB, total ${sizeKb} KB (Italy vertices: ${italyVerts})`
);
