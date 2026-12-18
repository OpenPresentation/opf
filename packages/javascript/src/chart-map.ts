/**
 * 0.38: the map a `world` chart draws. The category labels of a map chart name places; when at least half of them are US states, or
 * countries, the chart is drawn as that map: every region's outline, the named ones shaded by their value. The outlines are bundled
 * (chart-map-geometry-data.ts: U.S. Census Bureau state boundaries in the Albers USA projection, Natural Earth 1:110m countries in the
 * Equal Earth projection), so the preview and the PPTX export draw the same shapes without a network.
 *
 * A place is matched by name or code:
 * - a US state by its English name or its upper-case postal code (`Texas`, `TX`; `District of Columbia`, `DC`);
 * - a country by its CLDR name in the deck language or one of the common languages, its upper-case ISO 3166-1 alpha-2 code, or a common
 *   alias (`USA`, `UK`, `Russia`).
 * A label both maps know (`Georgia`, `CA`) follows the map the other labels choose; countries win a tie.
 */
import {US_STATE_NAMES, WORLD_COUNTRY_CODES} from './chart-map-regions.js';

export type ChartMapId = 'us-states' | 'world';

/** Which map a chart's labels choose and the region each row names: the part of {@link chartMapPlan} that needs no outlines. */
export interface ChartMapMatch {
  map: ChartMapId;
  /** Per row: the id of the region its label names (a US postal code or an ISO 3166-1 alpha-2 code), or undefined. */
  ids: (string | undefined)[];
  /** The rows whose label is not a region of the map: they are not drawn. */
  unmatched: number[];
}

const fold = (label: string): string => label.normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[’ʼ`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const MAP_LOCALES = ['en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'tr', 'ru', 'uk', 'ar', 'he', 'fa', 'hi', 'zh', 'ja', 'ko', 'vi', 'th', 'id'];
const COUNTRY_ALIASES: Readonly<Record<string, string>> = {
  usa: 'US', 'u.s.': 'US', 'u.s.a.': 'US', 'united states of america': 'US', america: 'US', uk: 'GB', 'u.k.': 'GB', 'great britain': 'GB', britain: 'GB',
  'czech republic': 'CZ', holland: 'NL', korea: 'KR', 'south korea': 'KR', 'north korea': 'KP', russia: 'RU', 'ivory coast': 'CI', burma: 'MM',
  swaziland: 'SZ', macedonia: 'MK', turkey: 'TR',
};

const stateByName = new Map(Object.entries(US_STATE_NAMES).map(([code, name]) => [fold(name), code]));
const countryCodes: ReadonlySet<string> = new Set(WORLD_COUNTRY_CODES.split(' '));
const countryNames = new Map<string, ReadonlyMap<string, string>>();

function namesOf(locale: string, into: Map<string, string>): void {
  let display: Intl.DisplayNames;
  try { display = new Intl.DisplayNames([locale], {type: 'region', fallback: 'none'}); } catch { return; }
  for (const code of countryCodes) {
    try { const name = display.of(code); if (name && !into.has(fold(name))) into.set(fold(name), code); } catch { /* a code this runtime does not name */ }
  }
}

/** The folded country names of the common languages and `language`, with the aliases; cached per language. */
function countriesFor(language: string | undefined): ReadonlyMap<string, string> {
  const key = language && !MAP_LOCALES.includes(language) ? language : '';
  let names = countryNames.get(key);
  if (!names) {
    const built = new Map<string, string>(Object.entries(COUNTRY_ALIASES).filter(([, code]) => countryCodes.has(code)));
    for (const locale of MAP_LOCALES) namesOf(locale, built);
    if (key) namesOf(key, built);
    names = built;
    countryNames.set(key, names);
  }
  return names;
}

const text = (cell: unknown): string => typeof cell === 'string' || typeof cell === 'number' ? String(cell).trim() : '';
const stateOf = (label: string): string | undefined => /^[A-Z]{2}$/.test(label) && Object.hasOwn(US_STATE_NAMES, label) ? label : stateByName.get(fold(label));
const countryOf = (label: string, language: string | undefined): string | undefined => /^[A-Z]{2}$/.test(label) && countryCodes.has(label) ? label : countriesFor(language).get(fold(label));

/**
 * The map a `world` chart draws for its category labels (`labels[i]` is row i's label; `language` the deck's BCP 47 tag) and the region
 * of each row, or undefined when fewer than half of the labels that hold text are regions of one map: the chart then keeps its
 * non-geographic drawing. The US map is chosen when more labels are states than countries.
 */
export function chartMapMatch(labels: readonly unknown[], language?: string): ChartMapMatch | undefined {
  const named = labels.map(text);
  const filled = named.filter(Boolean).length;
  if (!filled) return undefined;
  const states = named.map(label => label ? stateOf(label) : undefined), countries = named.map(label => label ? countryOf(label, language) : undefined);
  const stateCount = states.filter(Boolean).length, countryCount = countries.filter(Boolean).length;
  if (Math.max(stateCount, countryCount) * 2 < filled) return undefined;
  const map: ChartMapId = stateCount > countryCount ? 'us-states' : 'world';
  const ids = map === 'us-states' ? states : countries;
  return {map, ids, unmatched: named.flatMap((label, row) => label && !ids[row] ? [row] : [])};
}
