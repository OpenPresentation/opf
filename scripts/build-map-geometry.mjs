#!/usr/bin/env node
// Builds packages/javascript/src/chart-map-geometry-data.ts: the outlines a `world` chart draws (US states and the countries of the
// world), projected and quantized once so the preview and the PPTX export need no projection code and no network.
//
//   node scripts/build-map-geometry.mjs <node_modules>
//
// <node_modules> is a folder that holds us-atlas@3.0.1, world-atlas@2.0.2, topojson-client@3 and d3-geo@3 (none is a dependency of this
// repository: install them in a scratch folder, `npm i us-atlas@3.0.1 world-atlas@2.0.2 topojson-client@3 d3-geo@3`). The output is
// committed; this script runs only when the outlines change.
//
// Sources (packages/javascript/THIRD-PARTY-NOTICES.md):
//   us-atlas states-albers-10m.json: U.S. Census Bureau cartographic boundary files (public domain), already in the Albers USA
//     projection on a 975 x 610 grid.
//   world-atlas countries-110m.json: Natural Earth 1:110m Admin 0 countries (public domain). Projected here with Equal Earth onto a
//     2000-unit-wide grid; Antarctica is left out.
//
// Format of one region: [id, labelX, labelY, rings]. `rings` is the outline's closed rings joined by ";"; a ring is its first point
// "x,y" and then one "dx,dy" step per further point, all integers on the map's grid. The label point is the centroid of the largest ring.
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = process.argv[2];
if (!root) throw new Error('Pass the node_modules folder that holds us-atlas, world-atlas, topojson-client and d3-geo.');
const require = createRequire(pathToFileURL(resolve(root, '_.js')));
const load = async name => import(pathToFileURL(require.resolve(name)).href);
const {feature} = await load('topojson-client');
const {geoEqualEarth, geoPath} = await load('d3-geo');
const json = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));

const FIPS = {'01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL', '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME', '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND', '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT', '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI', '56': 'WY'};
// Natural Earth's short names that CLDR's English region names do not match. An empty code is an area with no ISO 3166-1 code: it is
// drawn, and no data row can name it.
const COUNTRY = {'W. Sahara': 'EH', 'United States of America': 'US', 'Dem. Rep. Congo': 'CD', 'Dominican Rep.': 'DO', 'Falkland Is.': 'FK', 'Fr. S. Antarctic Lands': 'TF', "Côte d'Ivoire": 'CI', 'Central African Rep.': 'CF', Congo: 'CG', 'Eq. Guinea': 'GQ', Palestine: 'PS', Myanmar: 'MM', Turkey: 'TR', 'Solomon Is.': 'SB', 'N. Cyprus': '', Somaliland: '', 'Bosnia and Herz.': 'BA', Macedonia: 'MK', 'Trinidad and Tobago': 'TT', 'S. Sudan': 'SS'};

const display = new Intl.DisplayNames(['en'], {type: 'region', fallback: 'none'});
const codeOf = new Map();
for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
  const code = String.fromCharCode(a, b);
  // A deprecated alias (UK, FX, BU) names the same region as its current code; only the current code is kept.
  try { const name = display.of(code); if (name && new Intl.Locale(`und-${code}`).region === code) codeOf.set(name.toLowerCase(), code); } catch { /* not a region */ }
}

const area = ring => { let sum = 0; for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; sum += x1 * y2 - x2 * y1; } return sum / 2; };
function centroid(ring) {
  let x = 0, y = 0, a = 0;
  for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length], f = x1 * y2 - x2 * y1; x += (x1 + x2) * f; y += (y1 + y2) * f; a += f; }
  return a ? [x / (3 * a), y / (3 * a)] : ring[0];
}
// The rings of a projected geometry, rounded to the grid, without repeated or collinear points; rings under `minArea` are dropped
// (the largest always stays).
function ringsOf(geometry, path, minArea) {
  // The path generator cuts a polygon that crosses the antimeridian and resamples its edges; its drawing calls are the rings.
  const raws = [];
  path.context({moveTo(x, y) { raws.push([[x, y]]); }, lineTo(x, y) { raws.at(-1).push([x, y]); }, closePath() {}, arc() {}})(geometry);
  const rings = [];
  for (const raw of raws) {
    const points = [];
    for (const projected of raw) {
      const point = [Math.round(projected[0]), Math.round(projected[1])], last = points.at(-1);
      if (!last || last[0] !== point[0] || last[1] !== point[1]) points.push(point);
    }
    if (points.length > 1 && points[0][0] === points.at(-1)[0] && points[0][1] === points.at(-1)[1]) points.pop();
    const kept = points.filter((point, i) => {
      const before = points[(i + points.length - 1) % points.length], after = points[(i + 1) % points.length];
      return (point[0] - before[0]) * (after[1] - point[1]) !== (point[1] - before[1]) * (after[0] - point[0]);
    });
    if (kept.length >= 3) rings.push(kept);
  }
  rings.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  return rings.filter((ring, i) => i === 0 || Math.abs(area(ring)) >= minArea);
}
const encode = rings => rings.map(ring => ring.map((point, i) => i === 0 ? `${point[0]},${point[1]}` : `${point[0] - ring[i - 1][0]},${point[1] - ring[i - 1][1]}`).join(' ')).join(';');
function region(id, geometry, path, minArea) {
  const rings = ringsOf(geometry, path, minArea);
  if (!rings.length) return undefined;
  const [x, y] = centroid(rings[0]);
  return [id, Math.round(x), Math.round(y), encode(rings)];
}

// US states: already projected.
const us = json('us-atlas/states-albers-10m.json');
const states = feature(us, us.objects.states).features.map(entry => {
  const code = FIPS[entry.id];
  if (!code) throw new Error(`No postal code for FIPS ${entry.id} (${entry.properties.name}).`);
  return {code, name: entry.properties.name, region: region(code, entry.geometry, geoPath(), 6)};
}).sort((a, b) => a.code.localeCompare(b.code));

// Countries: Equal Earth, 2000 units wide.
const world = json('world-atlas/countries-110m.json');
const countries = feature(world, world.objects.countries).features.filter(entry => entry.properties.name !== 'Antarctica');
const projection = geoEqualEarth().fitWidth(2000, {type: 'FeatureCollection', features: countries});
const [[, top], [, bottom]] = geoPath(projection).bounds({type: 'FeatureCollection', features: countries});
const worldHeight = Math.ceil(bottom - top);
projection.translate([projection.translate()[0], projection.translate()[1] - top]);
const worldRegions = countries.map(entry => {
  const name = entry.properties.name, code = name in COUNTRY ? COUNTRY[name] : codeOf.get(name.toLowerCase());
  if (code === undefined) throw new Error(`No region code for ${name}.`);
  return region(code, entry.geometry, geoPath(projection), 8);
}).filter(Boolean).sort((a, b) => a[0].localeCompare(b[0]) || a[3].localeCompare(b[3]));

const lines = regions => regions.map(entry => `    ${JSON.stringify(entry)},`).join('\n');
const out = `// Generated by scripts/build-map-geometry.mjs from us-atlas 3.0.1 (U.S. Census Bureau boundaries) and world-atlas 2.0.2 (Natural Earth
// 1:110m countries), both public domain data; see THIRD-PARTY-NOTICES.md. Do not edit by hand.

/** One region of a map: its id (a US postal code, an ISO 3166-1 alpha-2 code, or '' for an area without one), its label point and its rings. */
export type MapRegionData = readonly [id: string, labelX: number, labelY: number, rings: string];
/** A map's grid size and regions. A ring is "x,y dx,dy dx,dy ..." in grid units; rings are joined by ";". */
export interface MapGeometryData { readonly width: number; readonly height: number; readonly regions: readonly MapRegionData[] }

/** US states and the District of Columbia in the Albers USA projection (Alaska and Hawaii inset). */
export const US_STATES_MAP: MapGeometryData = {
  width: 975, height: 610, regions: [
${lines(states.map(entry => entry.region))}
  ],
};

/** The countries of the world (Natural Earth 1:110m, without Antarctica) in the Equal Earth projection. */
export const WORLD_COUNTRIES_MAP: MapGeometryData = {
  width: 2000, height: ${worldHeight}, regions: [
${lines(worldRegions)}
  ],
};
`;
const target = resolve(dirname(fileURLToPath(import.meta.url)), '../packages/javascript/src/chart-map-geometry-data.ts');
writeFileSync(target, out);
// The regions alone (no outlines), for the code that only matches labels to regions (validation).
const regionsOut = `// Generated by scripts/build-map-geometry.mjs with chart-map-geometry-data.ts: the regions of the two bundled maps, without their outlines.
// Do not edit by hand.

/** The English names of the US states and the District of Columbia by postal code. */
export const US_STATE_NAMES: Readonly<Record<string, string>> = ${JSON.stringify(Object.fromEntries(states.map(entry => [entry.code, entry.name])))};

/** The ISO 3166-1 alpha-2 codes of the countries the world map draws, space-separated. */
export const WORLD_COUNTRY_CODES = ${JSON.stringify([...new Set(worldRegions.map(entry => entry[0]).filter(Boolean))].join(' '))};
`;
writeFileSync(resolve(dirname(target), 'chart-map-regions.ts'), regionsOut);
console.log(`Wrote ${target}: ${states.length} states, ${worldRegions.length} countries, ${out.length} bytes.`);
