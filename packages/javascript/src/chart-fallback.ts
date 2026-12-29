// LH-60: chart fallbacks. Some data cannot be drawn by the chart type it is written for: a world map over categories that are not places
// (Q1 to Q4), a box-and-whisker chart with one value per category (every box is a single line), a pie or doughnut of several series (a pie
// plots one), a scatter whose X column holds text. Core decides once how such a chart is drawn, so the preview (opf-render) and the PPTX
// export (opf-pptx) draw the same chart, and it names every series the drawn construct still cannot plot (the `chart-series-dropped`
// warning), so no series is lost without a word.
//
// Browser-safe and synchronous. The place names come from the runtime's CLDR region names (Intl.DisplayNames), in English and in the deck
// language, so a right-to-left or CJK deck's country names count as places too.
import { chartOptionTarget, type ChartOptionKind } from './chart-options.js';
import {chartMapMatch} from './chart-map.js';
import { colorContrast, isDarkColor, shadeToLuminance, textColorForFill } from './color.js';
import type { DataCellValue, DataColumnType, DataDiagnostic, ResolvedChartData } from './chart-data.js';

/** Why a chart is drawn as another construct (or with its data regrouped). */
export type ChartFallback = 'map-as-columns' | 'pareto-as-columns' | 'box-per-series' | 'nested-rings' | 'scatter-by-position';

/** How the engines draw a chart: the construct and the data they plot. */
export interface ChartDrawPlan {
  /** The catalog chart type the engines draw: the authored one, or its fallback (`column` for a map, `doughnut` for a pie of several series). */
  type: string;
  kind: ChartOptionKind;
  /** Set when the chart is drawn other than as authored. */
  fallback?: ChartFallback;
  /** The resolved data as drawn: the category column, the X column of a scatter (when `hasX`), then the plotted series. */
  columns: string[];
  hasX: boolean;
  formats: (string | undefined)[];
  /** FR-05: the declared type of each drawn column, aligned with `columns`. */
  types: (DataColumnType | undefined)[];
  rows: DataCellValue[][];
  /** The index in the resolved columns of each drawn column (a dropped scatter X column shifts the series by one). */
  sources: number[];
  /** The resolved columns the drawn construct does not plot: the series after the first of a one-series construct, a scatter X column with no number. */
  dropped: string[];
}

/** The constructs that plot one value series (the first); a lone value column is binned or plotted against row numbers instead. */
const ONE_SERIES: ReadonlySet<ChartOptionKind> = new Set(['pie', 'treemap', 'sunburst', 'histogram', 'pareto', 'waterfall', 'funnel', 'map', 'pictogram', 'radial-bar']);

/** The catalog type id of a chart, lower-cased (`donut` is the doughnut). */
function typeId(chart: unknown): string {
  const raw = chart !== null && typeof chart === 'object' ? (chart as { type?: unknown }).type : undefined;
  const id = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return id === 'donut' ? 'doughnut' : id;
}

// ---------------------------------------------------------------------------------------------------------------
// Places

/** Places PowerPoint's map charts plot that CLDR has no region code for: US states, Canadian provinces and Australian states, and common country aliases. */
const SUBDIVISIONS = 'alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|district of columbia|alberta|british columbia|manitoba|new brunswick|newfoundland and labrador|nova scotia|ontario|prince edward island|quebec|saskatchewan|northwest territories|nunavut|yukon|new south wales|queensland|south australia|tasmania|victoria|western australia|northern territory|australian capital territory|usa|u.s.|u.s.a.|united states of america|america|uk|u.k.|great britain|britain|england|scotland|wales|northern ireland|czech republic|holland|korea|south korea|north korea|russia|ivory coast|burma|swaziland|macedonia|turkey|emea|apac|latam|americas|europe|asia|africa|oceania|middle east';
/** The UN M.49 areas CLDR names (continents and subregions), besides the two-letter region codes. */
const AREAS = ['001', '002', '005', '009', '011', '013', '014', '015', '017', '018', '019', '021', '029', '030', '034', '035', '039', '053', '054', '057', '061', '142', '143', '145', '150', '151', '154', '155', '202', '419', 'EU', 'EZ', 'UN'];

/** A label folded for comparison: trimmed, lower case, without diacritics, one kind of apostrophe and single spaces. */
const fold = (label: string): string => label.normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[’ʼ`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The languages whose region names always count, besides the deck language: a deck that declares no language (or another one) may still
 * name its places in its own script (日本, ألمانيا, Deutschland).
 */
const PLACE_LOCALES = ['en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'tr', 'ru', 'uk', 'ar', 'he', 'fa', 'hi', 'zh', 'ja', 'ko', 'vi', 'th', 'id'];

/** The folded region and area names of one locale (none when the runtime has no Intl.DisplayNames or does not know the locale). */
function regionNames(locale: string, codes: ReadonlySet<string>): string[] {
  let display: Intl.DisplayNames;
  try { display = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' }); } catch { return []; }
  const names: string[] = [];
  for (const code of [...codes, ...AREAS]) {
    try { const name = display.of(code); if (name) names.push(fold(name)); } catch { /* an area this runtime does not name */ }
  }
  return names;
}

const placeNames = new Map<string, ReadonlySet<string>>();
/** The region and area names of {@link PLACE_LOCALES} and `language`, folded, plus the subdivisions and aliases; cached per language. */
function placesFor(language: string | undefined): { names: ReadonlySet<string>; codes: ReadonlySet<string> } {
  const codes = regionCodes();
  let base = placeNames.get('');
  if (!base) {
    base = new Set([...SUBDIVISIONS.split('|'), ...PLACE_LOCALES.flatMap(locale => regionNames(locale, codes))]);
    placeNames.set('', base);
  }
  if (!language || PLACE_LOCALES.includes(language)) return { names: base, codes };
  let names = placeNames.get(language);
  if (!names) {
    names = new Set([...base, ...regionNames(language, codes)]);
    placeNames.set(language, names);
  }
  return { names, codes };
}

let assignedCodes: ReadonlySet<string> | undefined;
/** The two-letter region codes CLDR names (ISO 3166-1 alpha-2), read once from the runtime. */
function regionCodes(): ReadonlySet<string> {
  if (assignedCodes) return assignedCodes;
  const set = new Set<string>();
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      try { if (display.of(code)) set.add(code); } catch { /* not a region subtag */ }
    }
  } catch { /* no Intl.DisplayNames: only the listed names count as places */ }
  assignedCodes = set;
  return set;
}

/**
 * True when a category label names a place a map chart can plot: a country or area by its CLDR name (in English or in `language`, the
 * deck's BCP 47 tag), an upper-case two-letter region code (`DE`), a US state, a Canadian province or territory, an Australian state, or a
 * common alias such as `USA` or `UK`. Cities and postal codes are not recognized.
 */
export function isPlaceLabel(label: unknown, language?: string): boolean {
  if (typeof label !== 'string' && typeof label !== 'number') return false;
  const text = String(label).trim();
  if (!text) return false;
  const { names, codes } = placesFor(language);
  return (/^[A-Z]{2}$/.test(text) && codes.has(text)) || names.has(fold(text));
}

// ---------------------------------------------------------------------------------------------------------------
// The plan

const label = (cell: unknown): string => cell === null || cell === undefined ? '' : String(cell);

/**
 * How the engines draw a resolved chart (`resolved` is its `resolveChartData` result; `options.language` the deck language, for place
 * names). The rules, each over the data alone:
 *
 * - **Map over categories that are not places** (`map-as-columns`): a `world` chart whose category labels are fewer than half places
 *   ({@link isPlaceLabel}) is drawn as clustered columns, every series kept. A map needs places to plot; Q1 to Q4 would be empty tiles.
 * - **Several series on a Pareto chart** (`pareto-as-columns`, LH-175): a Pareto chart sorts one series and draws its cumulative share,
 *   so two or more series that hold numbers (Current and Baseline by quarter) are drawn as clustered columns in data order, every series
 *   kept, in the preview and in PowerPoint.
 * - **One value per box-and-whisker category** (`box-per-series`): when no category label repeats (two rows or more), each box would be a
 *   single value. The rows are one group named after the category column, so each series is one box of its values across the categories.
 * - **Several series on a pie or doughnut** (`nested-rings`): two or more series that hold numbers are drawn as a doughnut of one ring per
 *   series, the first series innermost (as PowerPoint orders the rings of a doughnut), every ring colored by category.
 * - **Scatter whose X column holds no number** (`scatter-by-position`): the text column cannot be an X axis, so it is left out and every
 *   series is plotted against the category position (1, 2, 3, ...), like a scatter of one value column.
 *
 * A construct that plots one series (treemap, histogram with categories, a Pareto chart of one numeric series, waterfall, funnel, map,
 * and pie) still draws only the first; the others are listed in `dropped`.
 */
export function chartDrawPlan(chart: unknown, resolved: Extract<ResolvedChartData, { ok: true }>, options: { language?: string } = {}): ChartDrawPlan {
  const authored = typeId(chart);
  const target = chartOptionTarget(authored);
  let type = authored, kind: ChartOptionKind | undefined = target?.kind;
  let { columns, hasX, formats, rows } = resolved;
  let sources = columns.map((_, index) => index);
  let fallback: ChartFallback | undefined;
  const dropped: string[] = [];
  const categorized = columns.length > 1;
  // The series that hold a number: a column of notes or labels beside a pie's values is not a ring.
  const first = hasX ? 2 : 1;
  const seriesCount = categorized ? columns.slice(first).filter((_, offset) => rows.some(row => typeof row[first + offset] === 'number')).length : 0;
  if (kind === 'map' && categorized) {
    const labels = rows.map(row => label(row[0]).trim()).filter(Boolean);
    const places = labels.filter(entry => isPlaceLabel(entry, options.language)).length;
    if (places * 2 < labels.length) ({ type, kind, fallback } = { type: 'column', kind: 'bar', fallback: 'map-as-columns' });
  } else if (kind === 'pareto' && seriesCount >= 2) {
    ({ type, kind, fallback } = { type: 'column', kind: 'bar', fallback: 'pareto-as-columns' });
  } else if (kind === 'box' && categorized && rows.length >= 2) {
    const labels = rows.map(row => label(row[0]));
    if (new Set(labels).size === labels.length) {
      fallback = 'box-per-series';
      rows = rows.map(row => [columns[0]!, ...row.slice(1)]);
    }
  } else if ((kind === 'pie' || kind === 'doughnut') && seriesCount >= 2) {
    ({ type, kind, fallback } = { type: 'doughnut', kind: 'doughnut', fallback: 'nested-rings' });
  } else if (kind === 'scatter' && hasX && rows.every(row => row[1] === null || row[1] === undefined)) {
    fallback = 'scatter-by-position';
    dropped.push(columns[1]!);
    const keep = columns.map((_, index) => index).filter(index => index !== 1);
    ({ columns, formats, rows, sources } = { columns: keep.map(index => columns[index]!), formats: keep.map(index => formats[index]), rows: rows.map(row => keep.map(index => row[index] ?? null)), sources: keep });
    hasX = false;
  }
  // FR-07: a bullet chart plots one measure series (its target is not a series); the others are named.
  if (((kind && ONE_SERIES.has(kind)) || authored === 'bullet') && categorized && columns.length > 2) dropped.push(...columns.slice(2));
  // 0.38: a stock chart plots four series (open, high, low, close); the others are named.
  if (kind === 'stock' && categorized && columns.length > 5) dropped.push(...columns.slice(5));
  return { type, kind: kind ?? 'bar', ...(fallback ? { fallback } : {}), columns, hasX, formats, types: sources.map(index => resolved.types[index]), rows, sources, dropped };
}

const quoted = (names: readonly string[]): string => names.map(name => JSON.stringify(name)).join(', ');

/**
 * The multi-series Pareto type-adaptation warning, or the `chart-series-dropped` warning when a drawn construct leaves a resolved column out ({@link chartDrawPlan}'s `dropped`), at
 * the chart's `type` (`path` is the chart's JSON Pointer). Empty when no reported type adaptation or series loss applies.
 */
export function chartDrawDiagnostics(chart: unknown, resolved: ResolvedChartData, path = '', options: { language?: string } = {}): DataDiagnostic[] {
  if (!resolved.ok) return [];
  const plan = chartDrawPlan(chart, resolved, options);
  if (plan.fallback === 'pareto-as-columns') return [{
    code: 'chart-mapping-adapted', severity: 'warning', path: `${path}/type`,
    message: 'a Pareto chart sorts one numeric series and draws its cumulative share; several numeric series are drawn as clustered columns in data order, with every series preserved; use one numeric series for a Pareto chart',
  }];
  // 0.38: a drawn map leaves out the rows whose label is not one of its regions.
  const places: DataDiagnostic[] = [];
  // A `world` chart that is not drawn as a map (columns, or the tiles of places neither bundled map holds) draws no highlight.
  const authoredMap = chartOptionTarget(typeId(chart))?.kind === 'map';
  const map = plan.kind === 'map' && plan.columns.length > 1 ? chartMapMatch(plan.rows.map(row => row[0]), options.language) : undefined;
  if (authoredMap && !map && chart !== null && typeof chart === 'object' && typeof (chart as { highlight?: unknown }).highlight === 'object' && (chart as { highlight?: unknown }).highlight !== null) places.push({
    code: 'chart-highlight-adapted', severity: 'warning', path: `${path}/highlight`,
    message: 'the highlight of a map chart colors the regions of the US states or world countries map; this chart is not drawn as one of them (its labels are not states or countries), so the highlight is not drawn',
  });
  if (map) {
    for (const row of map.unmatched) places.push({
      code: 'chart-map-unknown-place', severity: 'warning', path: `${path}/data/rows/${row}/0`,
      message: `${JSON.stringify(label(plan.rows[row]![0]))} is not a region of the ${map.map === 'us-states' ? 'US states' : 'world countries'} map this chart draws, so the row is not drawn; name a ${map.map === 'us-states' ? 'state (or its postal code)' : 'country (or its ISO 3166-1 alpha-2 code)'}`,
    });
  }
  if (!plan.dropped.length) return places;
  const type = typeId(chart);
  const message = plan.fallback === 'scatter-by-position'
    ? `the X column ${quoted(plan.dropped)} of this scatter chart holds no numbers, so its series are plotted against the category position (1, 2, 3, ...) and that column is not drawn; give the X column numbers, or use a line or column chart`
    : type === 'stock' ? `a stock chart plots four series (open, high, low and close), so ${quoted(plan.dropped)} ${plan.dropped.length === 1 ? 'is' : 'are'} not drawn; map the four with mapping.series`
    : `a '${type}' chart plots one series, so ${quoted(plan.dropped)} ${plan.dropped.length === 1 ? 'is' : 'are'} not drawn; use a chart type that plots several series (column, bar, line) or one chart per series`;
  return [...places, { code: 'chart-series-dropped', severity: 'warning', path: `${path}/type`, message }];
}

/**
 * LH-56: the color of a label drawn inside a mark (a treemap tile, a funnel bar, a map tile) of color `fill`: the deck's full text color
 * `text` when it reaches 4.5:1 on the fill, else the slide background `background` (the other role color, so the PPTX export still writes a
 * theme color) when that does, else black or white ({@link textColorForFill}). The preview and the PPTX export both call it.
 */
export function markLabelColor(fill: string, text: string, background?: string): string {
  return textColorForFill(fill, text, background);
}

/**
 * DD-31: PowerPoint draws a funnel's value label light on a bar whose relative luminance is below this, dark on any other (measured in
 * PowerPoint 16, round 6 of opf#1628: white on #B1B1B1 at 0.440, dark on #B5B5B5 at 0.462 and on every bar above it, whatever the hue).
 */
export const FUNNEL_LABEL_LIGHT_BELOW = 0.45;

/**
 * DD-31, DD-41: under this contrast a funnel label on its bar is reported (`funnel-label-contrast`, info): body text needs 4.5:1. A step the
 * scheme colors never falls under it ({@link funnelStepColors} moves it out of the band where it would, on any ground), so the note is only
 * ever about a color the deck writes.
 */
export const FUNNEL_LABEL_MIN_CONTRAST = 4.5;

// PowerPoint replaces a written funnel label color that is too close to the slide ground (#F7F4EE on #F8F5EF, 1.01:1) with a color of its
// own; #FFFFFF on #F8F5EF (1.09:1) was kept. A label color with this much contrast to the ground is kept.
const FUNNEL_LABEL_GROUND_MIN = 1.05;

/** The relative luminance of an opaque color (`colorContrast` against black, unfolded), or undefined when it is not one. */
const relativeLuminance = (color: string): number | undefined => {
  const contrast = colorContrast(color, '#000000');
  return contrast === undefined ? undefined : contrast * 0.05 - 0.05;
};

/**
 * DD-31 (opf#1628): the dark label of a funnel: #111111, or #000000 on a slide ground `background` too close to #111111. PowerPoint keeps a
 * written near-black (or white) funnel label but recolors any other color (the pptx3 pass: the deck's text #29343C drew yellow on the bars
 * that take light and red on those that take dark), so the deck's text color is never the label.
 */
function funnelDarkLabel(background?: string): string {
  if (background === undefined || (colorContrast('#111111', background) ?? Infinity) >= FUNNEL_LABEL_GROUND_MIN) return '#111111';
  return (colorContrast('#000000', background) ?? 0) > (colorContrast('#111111', background) ?? 0) ? '#000000' : '#111111';
}

/**
 * DD-31 (opf#1628): the color of a funnel's value label on a bar of color `fill`, the one PowerPoint draws whatever color the file writes:
 * #FFFFFF on a bar whose relative luminance is below {@link FUNNEL_LABEL_LIGHT_BELOW}, else #111111 (#000000 on a slide ground
 * `background` too close to that). The preview draws it on every bar; `contrast` is its ratio on the bar,
 * reported under {@link FUNNEL_LABEL_MIN_CONTRAST}. A fill that is not an opaque color takes the dark label, without a contrast claim.
 */
export function funnelLabelColor(fill: string, background?: string): { color: string; contrast: number } {
  const luminance = relativeLuminance(fill);
  const color = luminance !== undefined && luminance < FUNNEL_LABEL_LIGHT_BELOW ? '#FFFFFF' : funnelDarkLabel(background);
  return { color, contrast: colorContrast(color, fill) ?? Infinity };
}

/**
 * DD-31: the `funnel-label-contrast` note (info) for the label of the stage `name` on its bar of color `fill`, when that label
 * ({@link funnelLabelColor}) reads under {@link FUNNEL_LABEL_MIN_CONTRAST} there; undefined when it reads. PowerPoint picks the label's
 * lightness from the bar, so the stage color is what can change. Both engines report it at the label's `path`.
 */
export function funnelLabelContrastDiagnostic(name: string, fill: string, label: { color: string; contrast: number }, path: string): { code: 'funnel-label-contrast'; path: string; message: string } | undefined {
  if (!(label.contrast < FUNNEL_LABEL_MIN_CONTRAST)) return undefined;
  const light = label.color.toUpperCase() === '#FFFFFF';
  return {
    code: 'funnel-label-contrast', path,
    message: `The value label of the funnel stage ${JSON.stringify(name)} reads at ${label.contrast.toFixed(2)}:1 on its bar (${fill.toUpperCase()}), under ${FUNNEL_LABEL_MIN_CONTRAST}:1. PowerPoint draws a funnel label white on a bar of relative luminance under ${FUNNEL_LABEL_LIGHT_BELOW} and dark on any other, whatever color the file writes, and the preview draws the same; choose a ${light ? 'darker' : 'lighter'} color for that stage.`,
  };
}

/** DD-41: the highest relative luminance of a step on which the white label still reads at 4.5:1 (1.05 / 4.5 - 0.05). */
export const FUNNEL_WHITE_LABEL_MAX = 1.05 / 4.5 - 0.05;

/**
 * DD-41: the lowest relative luminance of a step from the scheme that keeps its color: the upper edge of the band
 * {@link funnelStepColors} moves steps out of, and the luminance a lightened step is given. PowerPoint drew the dark label on #B5B5B5 at
 * 0.462 and on every colored bar lightened to 0.462 to 0.467 (opf#1628, the DD-41 PowerPoint run); between its white at 0.440 and 0.462
 * nothing is measured, so the band ends here rather than at {@link FUNNEL_LABEL_LIGHT_BELOW}.
 */
export const FUNNEL_DARK_LABEL_MIN = 0.462;

/**
 * DD-41: the step colors of a funnel drawn on `fill`, from `palette` (the colors chartPaletteForFill placed for that fill). PowerPoint draws
 * a funnel's label white or dark by the bar's lightness and keeps no other color, so a step from the scheme (`legible[i]`,
 * {@link chartSchemeSeries}) whose relative luminance lies between {@link FUNNEL_WHITE_LABEL_MAX} and {@link FUNNEL_DARK_LABEL_MIN}, where
 * that label would read under 4.5:1 (or PowerPoint's side is unmeasured), moves out of the band towards the side that also raises its
 * contrast with the ground: lighter, to {@link FUNNEL_DARK_LABEL_MIN} (the dark label at about 9:1), on a dark `fill`; darker, to
 * {@link FUNNEL_WHITE_LABEL_MAX} (white at 4.5:1), on a light one. The side comes from the fill's own color, its alpha ignored, so a
 * translucent ground moves the step too. The step keeps its CIELAB hue; its chroma is kept as far as sRGB holds it at the new lightness,
 * so a vivid step lightened on a dark ground loses some (the boost orange #FF632A becomes #FF9C76). A color the deck writes is drawn as
 * written. Both engines call it.
 */
export function funnelStepColors(fill: string, palette: readonly string[], legible: readonly boolean[]): string[] {
  const dark = isDarkColor(fill);
  return palette.map((color, index) => {
    const luminance = legible[index] === true ? relativeLuminance(color) : undefined;
    if (luminance === undefined || luminance <= FUNNEL_WHITE_LABEL_MAX || luminance >= FUNNEL_DARK_LABEL_MIN) return color;
    return (dark ? shadeToLuminance(color, FUNNEL_DARK_LABEL_MIN, 'above') : shadeToLuminance(color, FUNNEL_WHITE_LABEL_MAX, 'below')) ?? color;
  });
}

/**
 * DD-31: the one label color a funnel's PPTX writes (series text and chart style part) for bars of the colors `fills`. PowerPoint keeps
 * it on a bar where it is on the bar's side and far enough from the ground and draws white or dark on the others, which is
 * {@link funnelLabelColor} on every bar. So it is #FFFFFF when every bar takes the light label and white is not close to the ground, else
 * the dark label.
 */
export function funnelWrittenLabelColor(fills: readonly string[], background?: string): string {
  const light = fills.length > 0 && fills.every((fill) => funnelLabelColor(fill, background).color === '#FFFFFF');
  const whiteFar = background === undefined || (colorContrast('#FFFFFF', background) ?? Infinity) >= FUNNEL_LABEL_GROUND_MIN;
  return light && whiteFar ? '#FFFFFF' : funnelDarkLabel(background);
}
