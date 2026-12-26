import { annotationText } from './annotations.js';
import { viewsOf } from './playback.js';
import { embedValue } from './embed.js';
import { catalogKinds, checkCatalogsOption, type CatalogOptions } from './catalog-refs.js';
import { imageBackground, resolveCanvasDimensions, resolveFontFamilies } from './composition.js';
import { resolveDesignRecords } from './design-records.js';
import { LOGO_SHAPES } from './logos.js';
import { isRecord, visitContentPayloads } from './content-walk.js';
import { cellBlocks } from './grid-cells.js';
import { tableRows as bodyRowsOf } from './table.js';
import { listVariables, type VariableKind } from './variables.js';

/**
 * `stats(presentation)`: neutral, structural facts about a deck. Counts and lists only; no severities, no
 * judgments, no thresholds. Nothing is composed or measured, so it needs no fonts and no layout, it never
 * throws on an invalid deck (it reads what is there), and the same input always gives the same output with
 * the same key order. See docs/stats.md for the definition of every field.
 */

// biome-ignore lint/suspicious/noExplicitAny: authored JSON is walked untyped; every read is guarded.
type Rec = Record<string, any>;

/** A reference as authored: the string (a bare id, `name:id`, a tag or free text) or the inline object's id. */
export interface ReferenceFact {
  id: string | null;
  inline: boolean;
}
export interface SlideSizeFact {
  /** The preset name when one is set (`16:9`, `4:3`, `letter`, ...); null for custom inches. */
  preset: string | null;
  widthInches: number;
  heightInches: number;
  /** width / height, to 3 decimals. */
  aspectRatio: number;
  /** Where the size comes from: the deck's `design.dimensions`, its theme record, or the engine default (widescreen). */
  source: 'design' | 'theme' | 'default';
}
export interface StatsSlideRef {
  /** Zero-based position, the same index as `/slides/<index>`. */
  index: number;
  id: string | null;
}
export interface HeaderFooterFact {
  /** The deck sets this furniture. */
  configured: boolean;
  /** The deck sets it to `false`. */
  suppressed: boolean;
  zones: string[];
  /** Fields set in any zone: image, text, socials, date. */
  fields: string[];
}
export interface TableFact {
  slide: number;
  /** JSON Pointer of the table. */
  path: string;
  rows: number;
  columns: number;
  /** The top-level dataset the table takes its data from, if any. */
  dataset: string | null;
}
export interface DatasetFact {
  id: string;
  title: string | null;
  columns: number;
  rows: number;
  /** The data source the dataset names: the id of an entry of `datasources`, or an inline data source's `src`; null when it names none. */
  datasource: string | null;
  /** Charts and tables that reference it. */
  referencedBy: number;
}
export interface SlideStats {
  index: number;
  id: string | null;
  title: string | null;
  layout: string | null;
  section: string | null;
  hidden: boolean;
  /** Content payload kinds present on the slide (root and blocks), in a fixed order. */
  payloads: string[];
  words: { content: number; notes: number };
  hasNotes: boolean;
  /** Estimated speaking time for the notes at `wordsPerMinute`, in seconds. */
  speakingSeconds: number;
  images: number;
  charts: number;
  tables: number;
  citations: number;
}
export interface PresentationStats {
  deck: {
    name: string | null;
    description: boolean;
    filename: string | null;
    author: string[];
    language: ReferenceFact | null;
    slideSize: SlideSizeFact;
    template: boolean;
    tags: string[];
    takeaways: number;
    declaredMinutes: number | null;
    design: { theme: ReferenceFact | null; colorScheme: ReferenceFact | null; fontScheme: ReferenceFact | null };
    audience: ReferenceFact[];
    purpose: ReferenceFact | null;
    tone: ReferenceFact | null;
    narrative: (ReferenceFact & { beats: number }) | null;
  };
  people: {
    organizations: { id: string; name: string; role: string | null; hasLogo: boolean }[];
    speakers: { id: string; name: string; title: string | null; organization: string | null; hasPhoto: boolean }[];
  };
  slides: {
    total: number;
    hidden: StatsSlideRef[];
    withTitle: number;
    withoutTitle: number;
    withBeat: number;
    /** Consecutive slides sharing a `section` label. */
    sections: { name: string; slides: number; firstSlide: number }[];
    unsectioned: number;
    /** Slides per layout id. */
    layouts: Record<string, number>;
    withoutLayout: number;
    /** Slides whose own `design` object overrides the deck design. */
    withOwnDesign: number;
  };
  /** Content payloads by kind, counted across slide roots and blocks. */
  payloads: {
    text: number;
    items: number;
    bullets: number;
    quote: number;
    metric: number;
    code: number;
    timeline: number;
    diagram: number;
    chart: number;
    table: number;
    image: number;
    video: number;
    views: number;
    /** Embeds (FR-08): `embed` payloads, a live web page shown as a linked picture outside a web presenter. */
    embed: number;
    /** Block entries at any depth. */
    blocks: number;
    /** Root blocks placed in a cell of their slide's grid (`"region": "top:center"` on a slide without a layout). */
    cells: number;
    /** Blocks that hold nested `blocks`. */
    groups: number;
    /** Deepest block nesting; 0 when no slide has blocks. */
    maxDepth: number;
  };
  words: {
    content: number;
    notes: number;
    total: number;
    /** Content words per slide. */
    perSlide: { min: number; max: number; mean: number };
  };
  notes: { withNotes: number; withoutNotes: StatsSlideRef[] };
  speakingTime: {
    basis: 'estimate';
    wordsPerMinute: number;
    notesWords: number;
    minutes: number;
    declaredMinutes: number | null;
  };
  images: {
    /** Image payloads (image blocks and `Slide.image`). */
    content: { total: number; withAlt: number; decorative: number; missingAlt: number };
    /** Logo images: every asset of every organization's logo (each shape, and each of onLight and onDark). */
    logos: number;
    watermarks: { deck: boolean; slides: number };
    backgrounds: { deck: boolean; slides: number };
    headerFooter: number;
    speakerPhotos: number;
    videos: number;
  };
  charts: { total: number; byType: Record<string, number>; data: { inline: number; dataset: number; withDatasource: number } };
  tables: { total: number; datasetBacked: number; rows: number; columns: number; items: TableFact[] };
  datasets: { count: number; withDatasource: number; items: DatasetFact[] };
  citations: {
    references: number;
    /** Reference ids cited by at least one run, in declaration order. */
    cited: string[];
    /** Runs that cite. */
    citations: number;
    footnotes: number;
    captions: number;
    links: number;
  };
  variables: {
    declared: number;
    byKind: Record<string, number>;
    required: number;
    optional: number;
    filled: number;
    unfilled: string[];
    unfilledRequired: string[];
    /** Declared variables nothing references. */
    unused: string[];
  };
  assets: {
    registry: { entries: number; embedded: number; files: number; remote: number };
    /** Every asset-bearing field: images, videos, logos, photos, backgrounds, header/footer images, external chart data. */
    uses: { total: number; references: number; embedded: number; files: number; remote: number };
    /** Decoded size of the embedded `data:` URIs in `uses` and the registry. */
    embeddedBytes: number;
  };
  headerFooter: {
    header: HeaderFooterFact;
    footer: HeaderFooterFact;
    slides: { headerOverrides: number; headerSuppressed: number; footerOverrides: number; footerSuppressed: number };
  };
  fonts: {
    /** Every family named: by a font scheme in effect, an inline scheme, or a run's `fontFamily`. */
    families: string[];
    /** Font-scheme references in effect (deck and slide overrides). */
    schemeIds: string[];
    /** References that resolve nowhere (opf/unresolved-reference); the engine default font scheme is used for them. */
    unresolvedSchemeIds: string[];
    runOverrides: string[];
  };
  colors: { variables: { id: string; value: string | null; uses: number }[] };
  /** Keys under `extensions` on the deck, slides and payloads. */
  extensions: string[];
  /** The catalog groups the document embeds records in: each group's source and its record count per kind. */
  catalogs: Record<string, { source: string | null; records: Record<string, number> }>;
  /** Present only with `perSlide: true`. */
  perSlide?: SlideStats[];
}

export interface StatsOptions extends CatalogOptions {
  /** Add the per-slide breakdown as `perSlide`. */
  perSlide?: boolean;
  /** Variable values to count as filled, as for `resolveVariables`. */
  values?: Record<string, unknown>;
  /** Speaking pace for the notes estimate. Default 130. */
  wordsPerMinute?: number;
}

const DEFAULT_WORDS_PER_MINUTE = 130;
const KIND_ORDER = ['text', 'items', 'bullets', 'quote', 'metric', 'code', 'timeline', 'diagram', 'chart', 'table', 'image', 'video', 'views', 'embed'] as const;
const FURNITURE_FIELDS = ['image', 'text', 'socials', 'date'] as const;
const ZONES = ['start', 'center', 'end'] as const;

const WORD = /[\p{L}\p{N}\p{M}]+(?:['’.,-][\p{L}\p{N}\p{M}]+)*/gu;
/** Scripts written without spaces between words (Thai, Lao, Myanmar, Khmer, kana, Han) count one unit per character: a fixed rule, so a count never depends on the runtime's ICU data. */
const UNSPACED = /[฀-໿က-႟ក-៿぀-ヿ㐀-䶿一-鿿豈-﫿]/gu;
const wordCount = (text: string): number => {
  let extra = 0;
  const spaced = text.replace(UNSPACED, () => { extra++; return ' '; });
  return (spaced.match(WORD)?.length ?? 0) + extra;
};

const sorted = <T extends string>(values: Iterable<T>): T[] => [...new Set(values)].sort();
const sortedCounts = (counts: Map<string, number>): Record<string, number> => Object.fromEntries([...counts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
const bump = (counts: Map<string, number>, key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
const str = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const decimals = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;

const reference = (value: unknown): ReferenceFact | null => {
  if (typeof value === 'string') return { id: value, inline: false };
  if (isRecord(value)) return { id: str(value.id), inline: true };
  return null;
};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined ? [] : [value]);

type AssetForm = 'reference' | 'embedded' | 'remote' | 'file';
const assetForm = (src: string): AssetForm =>
  /^asset:/i.test(src) ? 'reference' : /^data:/i.test(src) ? 'embedded' : /^(https?:)?\/\//i.test(src) || /^pkg:/i.test(src) ? 'remote' : 'file';
const embeddedBytes = (src: string): number => {
  const comma = src.indexOf(',');
  if (comma < 0) return 0;
  const payload = src.slice(comma + 1);
  if (!/;base64$/i.test(src.slice(0, comma))) return payload.length;
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
};
const srcOf = (asset: unknown): string | undefined =>
  typeof asset === 'string' ? asset : isRecord(asset) && typeof asset.src === 'string' ? asset.src : undefined;

function slideSize(deck: Rec, catalogs: CatalogOptions): SlideSizeFact {
  const design = isRecord(deck.design) ? deck.design : {};
  const records = resolveDesignRecords(deck, undefined, catalogs);
  const theme = records.theme;
  const themed = typeof design.theme === 'string' && !records.diagnostics.some((diagnostic) => diagnostic.kind === 'themes');
  const source: SlideSizeFact['source'] = design.dimensions !== undefined ? 'design' : themed && theme.dimensions !== undefined ? 'theme' : 'default';
  const dimensions = design.dimensions ?? theme.dimensions;
  let width = 40 / 3, height = 7.5;
  try {
    const resolved = resolveCanvasDimensions(dimensions);
    width = resolved.width / 96; height = resolved.height / 96;
  } catch { /* an invalid size reads as the default; validate reports it */ }
  const preset = typeof dimensions === 'string' ? dimensions : isRecord(dimensions) && typeof dimensions.preset === 'string' && dimensions.widthInches === undefined && dimensions.heightInches === undefined ? dimensions.preset : null;
  return { preset, widthInches: decimals(width, 4), heightInches: decimals(height, 4), aspectRatio: decimals(width / height, 3), source };
}

const furniture = (value: unknown): HeaderFooterFact => {
  const zones: string[] = [], fields = new Set<string>();
  if (isRecord(value))
    for (const zone of ZONES) {
      const item = value[zone];
      if (!isRecord(item)) continue;
      const present = FURNITURE_FIELDS.filter((field) => item[field] !== undefined && item[field] !== false);
      if (present.length) { zones.push(zone); for (const field of present) fields.add(field); }
    }
  return { configured: isRecord(value), suppressed: value === "none", zones, fields: FURNITURE_FIELDS.filter((field) => fields.has(field)) };
};

/** Visit every text run of a text-bearing value: a string, a number, a run array, a run, a list item, a styled cell or a column. */
function visitRuns(value: unknown, visit: (run: Rec) => void): void {
  if (typeof value === 'string') visit({ text: value });
  else if (typeof value === 'number') visit({ text: String(value) });
  else if (Array.isArray(value)) for (const entry of value) visitRuns(entry, visit);
  else if (isRecord(value)) {
    if (typeof value.text === 'string') { visit(value); if (value.description !== undefined) visitRuns(value.description, visit); }
    else if (Array.isArray(value.text)) { visitRuns(value.text, visit); if (value.description !== undefined) visitRuns(value.description, visit); }
    else if (value.value !== undefined) visitRuns(value.value, visit);
    else if (typeof value.name === 'string') visit({ text: value.name });
  }
}

interface Tally {
  words: number;
  citations: number;
  footnotes: number;
  links: number;
  cited: Set<string>;
  families: Set<string>;
}

export function stats(presentation: unknown, options: StatsOptions = {}): PresentationStats {
  return compute(presentation, options);
}

/**
 * The local file sources the deck draws as images (relative paths and file: URLs, an `asset:<id>` reference followed to the
 * registry's source), each once, in the order the deck uses them. URLs, data URIs and videos are left out. Nothing is read:
 * a host with a file system checks that they exist (`opf validate` does, against the folder `opf convert` reads).
 */
export function localAssetSources(presentation: unknown): string[] {
  return drawnSources(presentation, 'file');
}

/** opf#1865: the web addresses of the pictures the deck draws (`http:` too, which a loader refuses with a reason), as `localAssetSources` finds the files. */
export function remoteAssetSources(presentation: unknown): string[] {
  return drawnSources(presentation, 'remote');
}

/** What a key of a deck holds that is not drawn as a picture: data, records other keys name, and a chart's or table's cells. */
const NOT_PICTURES: ReadonlySet<string> = new Set(['assets', 'icons', 'catalogs', 'datasets', 'datasources', 'extensions', 'chart', 'table', 'variables']);
const PICTURE_KEYS: ReadonlySet<string> = new Set(['image', 'photo', 'preview', 'watermark']);

/**
 * The pictures the deck draws, wherever one can stand: a block, a view, a card's surface, a shape, a quote's or a speaker's photo, a
 * header or footer, a watermark, a background, a logo, an image variable and a clip's or a web page's preview. Each `asset:` reference is
 * followed to its file. An icon's file is `iconsPending`'s.
 */
function drawnSources(presentation: unknown, form: 'file' | 'remote'): string[] {
  const found = new Set<string>();
  if (!isRecord(presentation)) return [];
  const registry: Rec = isRecord(presentation.assets) ? presentation.assets : {};
  const add = (asset: unknown): void => {
    let source = srcOf(asset);
    for (let hop = 0; source !== undefined && assetForm(source) === 'reference' && hop < 8; hop++) source = srcOf(registry[source.slice('asset:'.length)]);
    if (source !== undefined && !source.includes('{{') && !source.startsWith('var:') && assetForm(source) === form) found.add(source);
  };
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!isRecord(value)) return;
    for (const [key, child] of Object.entries(value)) {
      if (NOT_PICTURES.has(key)) continue;
      if (key === 'background') { const picture = imageBackground(child); if (picture) add(picture.src); }
      else if (key === 'logo') logoFiles(child).forEach(add);
      else if (PICTURE_KEYS.has(key) && !(key === 'watermark' && child === 'none')) add(child);
      visit(child);
    }
  };
  visit(presentation);
  for (const variable of Object.values(isRecord(presentation.variables) ? presentation.variables : {})) if (isRecord(variable) && variable.type === 'image') add(variable.value);
  return [...found];
}

/** The assets of an Organization.logo: one, or one per shape and background. */
function logoFiles(value: unknown): unknown[] {
  if (srcOf(value) !== undefined) return [value];
  if (!isRecord(value)) return [];
  return LOGO_SHAPES.flatMap((shape) => {
    const entry = value[shape];
    if (srcOf(entry) !== undefined) return [entry];
    return isRecord(entry) ? [entry.onLight, entry.onDark].filter((tone) => srcOf(tone) !== undefined) : [];
  });
}

function compute(presentation: unknown, options: StatsOptions): PresentationStats {
  const catalogs = { catalogs: checkCatalogsOption(options.catalogs, 'stats') };
  if (!isRecord(presentation)) throw new TypeError('stats needs a presentation object.');
  const deck = presentation as Rec;
  const wordsPerMinute = options.wordsPerMinute ?? DEFAULT_WORDS_PER_MINUTE;
  if (!Number.isFinite(wordsPerMinute) || wordsPerMinute <= 0) throw new RangeError('wordsPerMinute must be a positive number.');
  const slides: Rec[] = Array.isArray(deck.slides) ? deck.slides.filter(isRecord) : [];
  const design = isRecord(deck.design) ? deck.design : {};
  const registry: Rec = isRecord(deck.assets) ? deck.assets : {};

  // ---- assets ------------------------------------------------------------------------------
  const uses = { total: 0, references: 0, embedded: 0, files: 0, remote: 0 };
  let embeddedTotal = 0;
  const useAsset = (asset: unknown): void => {
    const src = srcOf(asset);
    if (src === undefined) return;
    const form = assetForm(src);
    uses.total++;
    uses[form === 'reference' ? 'references' : form === 'embedded' ? 'embedded' : form === 'remote' ? 'remote' : 'files']++;
    if (form === 'embedded') embeddedTotal += embeddedBytes(src);
  };
  const clipPreview = (video: unknown): void => { if (isRecord(video) && typeof video.preview === 'string') useAsset(video.preview); };
  const registryFacts = { entries: 0, embedded: 0, files: 0, remote: 0 };
  for (const entry of Object.values(registry)) {
    const src = srcOf(entry);
    if (src === undefined) continue;
    registryFacts.entries++;
    const form = assetForm(src);
    if (form === 'embedded') { registryFacts.embedded++; embeddedTotal += embeddedBytes(src); }
    else if (form === 'remote') registryFacts.remote++;
    else if (form === 'file') registryFacts.files++;
  }
  const altOf = (asset: unknown): string | undefined => {
    if (isRecord(asset) && typeof asset.alt === 'string') return asset.alt;
    const src = srcOf(asset);
    if (src?.startsWith('asset:')) {
      const entry = registry[src.slice('asset:'.length)];
      if (isRecord(entry) && typeof entry.alt === 'string') return entry.alt;
    }
    return undefined;
  };

  const images = { content: { total: 0, withAlt: 0, decorative: 0, missingAlt: 0 }, logos: 0, watermarks: { deck: false, slides: 0 }, backgrounds: { deck: false, slides: 0 }, headerFooter: 0, speakerPhotos: 0, videos: 0 };
  const contentImage = (asset: unknown): number => {
    if (srcOf(asset) === undefined) return 0;
    // A logo reference draws an organization logo, whose asset is counted on the organization.
    if (!String(srcOf(asset)).startsWith('var:organization.')) useAsset(asset);
    images.content.total++;
    const alt = altOf(asset);
    if (alt === undefined || (alt !== '' && alt.trim() === '')) images.content.missingAlt++;
    else if (alt === '') images.content.decorative++;
    else images.content.withAlt++;
    return 1;
  };
  const watermarkOf = (value: unknown): boolean => {
    if (value === undefined || value === "none") return false;
    if (srcOf(value) !== undefined) useAsset(value);
    return srcOf(value) !== undefined;
  };
  const backgroundImage = (value: unknown): boolean => {
    const picture = imageBackground(value);
    if (!picture) return false;
    useAsset(picture.src);
    return true;
  };
  const furnitureImages = (value: unknown): void => {
    if (!isRecord(value)) return;
    for (const zone of ZONES) {
      const item = value[zone];
      if (!isRecord(item) || srcOf(item.image) === undefined) continue;
      // A logo reference (`var:organization.logo.icon`) counts as a zone image; its asset is counted on the organization.
      if (!String(srcOf(item.image)).startsWith('var:organization.')) useAsset(item.image);
      images.headerFooter++;
    }
  };
  /** Deck or slide design: the asset-bearing fields (watermark, background picture, header and footer images). */
  const designAssets = (value: unknown, scope: 'deck' | 'slide'): void => {
    if (!isRecord(value)) return;
    if (watermarkOf(value.watermark)) { if (scope === 'deck') images.watermarks.deck = true; else images.watermarks.slides++; }
    if (backgroundImage(value.background)) { if (scope === 'deck') images.backgrounds.deck = true; else images.backgrounds.slides++; }
    furnitureImages(value.header);
    furnitureImages(value.footer);
  };

  // ---- deck metadata -------------------------------------------------------------------------
  const organizations = list(deck.organization).filter(isRecord).map((entry) => {
    const logos = logoFiles(entry.logo);
    for (const logo of logos) { useAsset(logo); images.logos++; }
    const hasLogo = logos.length > 0;
    return { id: str(entry.id) ?? '', name: str(entry.name) ?? '', role: str(entry.role), hasLogo };
  });
  const speakers = list(deck.speaker).filter(isRecord).map((entry) => {
    const hasPhoto = srcOf(entry.photo) !== undefined;
    if (hasPhoto) { useAsset(entry.photo); images.speakerPhotos++; }
    return { id: str(entry.id) ?? '', name: str(entry.name) ?? '', title: str(entry.title), organization: str(entry.organization), hasPhoto };
  });
  designAssets(design, 'deck');
  for (const variable of Object.values(isRecord(deck.variables) ? deck.variables : {})) if (isRecord(variable) && variable.type === 'image') useAsset(variable.value);

  const narrative = reference(deck.narrative);
  const deckFacts: PresentationStats['deck'] = {
    name: str(deck.name),
    description: typeof deck.description === 'string' && deck.description !== '',
    filename: str(deck.filename),
    author: list(deck.author).filter((entry): entry is string => typeof entry === 'string'),
    language: reference(deck.language),
    slideSize: slideSize(deck, catalogs),
    template: deck.template === true,
    tags: Array.isArray(deck.tags) ? deck.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    takeaways: list(deck.takeaway).filter((entry) => typeof entry === 'string').length,
    declaredMinutes: typeof deck.duration === 'number' ? deck.duration : null,
    design: { theme: reference(design.theme), colorScheme: reference(design.colorScheme), fontScheme: reference(design.fontScheme) },
    audience: list(deck.audience).flatMap((entry) => reference(entry) ?? []),
    purpose: reference(deck.purpose),
    tone: reference(deck.tone),
    narrative: narrative ? { ...narrative, beats: isRecord(deck.narrative) && Array.isArray(deck.narrative.beats) ? deck.narrative.beats.length : 0 } : null,
  };

  // ---- datasets ------------------------------------------------------------------------------
  const datasetRecords: [string, Rec][] = isRecord(deck.datasets) ? (Object.entries(deck.datasets).filter(([, value]) => isRecord(value)) as [string, Rec][]) : [];
  const datasetUse = new Map<string, number>();

  // ---- slides --------------------------------------------------------------------------------
  const payloadCounts = { text: 0, items: 0, bullets: 0, quote: 0, metric: 0, code: 0, timeline: 0, diagram: 0, chart: 0, table: 0, image: 0, video: 0, views: 0, embed: 0, blocks: 0, cells: 0, groups: 0, maxDepth: 0 };
  const layouts = new Map<string, number>(), chartTypes = new Map<string, number>(), extensions = new Set<string>();
  const chartData = { inline: 0, dataset: 0, withDatasource: 0 };
  const tableItems: TableFact[] = [];
  let tableRows = 0, tableColumns = 0, datasetBackedTables = 0, chartTotal = 0, captions = 0;
  const hidden: StatsSlideRef[] = [], withoutNotes: StatsSlideRef[] = [], sections: PresentationStats['slides']['sections'] = [];
  let withTitle = 0, withBeat = 0, unsectioned = 0, withoutLayout = 0, withOwnDesign = 0, withNotes = 0, contentWords = 0, notesWords = 0;
  const headerOverrides = { header: 0, headerSuppressed: 0, footer: 0, footerSuppressed: 0 };
  const total: Tally = { words: 0, citations: 0, footnotes: 0, links: 0, cited: new Set(), families: new Set() };
  const perSlide: SlideStats[] = [];
  const contentPerSlide: number[] = [];
  // The deck's design, then each slide whose own design names a font scheme or a theme: the font schemes in effect.
  const schemeDesigns: (number | undefined)[] = [undefined];

  slides.forEach((slide, index) => {
    const id = str(slide.id);
    const ref: StatsSlideRef = { index, id };
    const slideDesign = isRecord(slide.design) ? slide.design : undefined;
    const slideTally: Tally = { words: 0, citations: 0, footnotes: 0, links: 0, cited: new Set(), families: new Set() };
    const kinds = new Set<string>();
    let slideImages = 0, slideCharts = 0, slideTables = 0;

    const count = (text: string) => { slideTally.words += wordCount(text); };
    const run = (value: unknown) => visitRuns(value, (entry) => {
      count(entry.text as string);
      if (typeof entry.link === 'string' && entry.link !== '') slideTally.links++;
      if (entry.cite !== undefined) {
        slideTally.citations++;
        for (const cite of list(entry.cite)) if (typeof cite === 'string') slideTally.cited.add(cite);
      }
      if (entry.footnote !== undefined) slideTally.footnotes++;
      if (typeof entry.fontFamily === 'string' && entry.fontFamily !== '') slideTally.families.add(entry.fontFamily);
    });
    const caption = (node: Rec) => { if (node.caption !== undefined) { captions++; run(node.caption); } };

    const visitNode = (node: Rec, path: string, depth: number, kind: 'root' | 'block') => {
      if (kind === 'block') payloadCounts.blocks++;
      if (kind !== 'root' && Array.isArray(node.blocks)) payloadCounts.groups++;
      if (depth > payloadCounts.maxDepth) payloadCounts.maxDepth = depth;
      for (const key of KIND_ORDER) if (node[key] !== undefined) { payloadCounts[key]++; kinds.add(key); }
      if (isRecord(node.extensions)) for (const key of Object.keys(node.extensions)) extensions.add(key);
      run(node.text); run(node.items); run(node.bullets);
      caption(node);
      if (node.quote !== undefined) { const quote = node.quote; if (isRecord(quote)) { run(quote.text); run(quote.attribution); run(quote.source); } else run(quote); }
      if (isRecord(node.metric)) { run(node.metric.value); run(node.metric.label); run(node.metric.description); run(node.metric.unit); run(node.metric.delta); }
      if (node.timeline !== undefined) {
        const timeline = node.timeline, events = Array.isArray(timeline) ? timeline : isRecord(timeline) && Array.isArray(timeline.events) ? timeline.events : [];
        if (isRecord(timeline)) { run(timeline.name); run(timeline.description); }
        for (const event of events) if (isRecord(event)) { run(event.when); run(event.what); run(event.description); }
      }
      if (node.image !== undefined) slideImages += contentImage(node.image);
      if (node.video !== undefined) { useAsset(node.video); images.videos++; clipPreview(node.video); }
      for (const view of viewsOf(node)) {
        if (view.kind === 'image') slideImages += contentImage(view.value);
        if (view.kind === 'video') { useAsset(view.value); images.videos++; clipPreview(view.value); }
      }
      if (node.embed !== undefined) { const preview = embedValue(node.embed)?.preview; if (preview !== undefined) useAsset(preview); }
      if (isRecord(node.chart)) {
        chartTotal++; slideCharts++;
        bump(chartTypes, str(node.chart.type) ?? 'unknown');
        const data = node.chart.data;
        if (isRecord(data)) {
          if (typeof data.dataset === 'string') { chartData.dataset++; bump(datasetUse, data.dataset); }
          else if (Array.isArray(data.columns) || Array.isArray(data.rows)) chartData.inline++;
          if (data.datasource !== undefined) chartData.withDatasource++;
        }
      }
      if (isRecord(node.table)) {
        slideTables++;
        const table = node.table;
        let rows = 0, columns = 0, dataset: string | null = null;
        if (typeof table.dataset === 'string') {
          dataset = table.dataset; datasetBackedTables++; bump(datasetUse, dataset);
          const source: Rec | undefined = isRecord(deck.datasets) && isRecord(deck.datasets[dataset]) ? (deck.datasets[dataset] as Rec) : undefined;
          rows = Array.isArray(source?.rows) ? source.rows.length : 0;
          columns = Array.isArray(table.fields) ? table.fields.length : Array.isArray(source?.columns) ? source.columns.length : 0;
        } else {
          const body = bodyRowsOf(table).map((row) => row.cells);
          rows = Array.isArray(table.rows) ? table.rows.length : 0;
          columns = Array.isArray(table.columns) ? table.columns.length : body.reduce((widest: number, row: unknown[]) => Math.max(widest, row.length), 0);
          run(table.columns);
          for (const row of body) run(row);
        }
        tableRows += rows; tableColumns += columns;
        tableItems.push({ slide: index, path: `${path}/table`, rows, columns, dataset });
      }
    };

    // The slide is its own root payload; the blocks below it are walked by the shared content walk.
    run(slide.title); run(slide.subtitle); run(slide.tag);
    const slidePath = `/slides/${index}`;
    visitNode(slide, slidePath, 0, 'root');
    visitContentPayloads(slide, slidePath, (node, path) => {
      // `blocks/0`, `blocks/0/blocks/1`: depth = nesting of `blocks`.
      visitNode(node, path, (path.slice(slidePath.length + 1).match(/(^|\/)blocks\//g) ?? []).length, 'block');
    });
    payloadCounts.cells += cellBlocks(slide)?.length ?? 0;

    const notes = typeof slide.notes === 'string' ? slide.notes : '';
    const noteWords = wordCount(notes);
    const hasNotes = notes.trim() !== '';
    if (hasNotes) withNotes++; else withoutNotes.push(ref);
    notesWords += noteWords;
    contentWords += slideTally.words;
    contentPerSlide.push(slideTally.words);
    total.citations += slideTally.citations; total.footnotes += slideTally.footnotes; total.links += slideTally.links;
    for (const cite of slideTally.cited) total.cited.add(cite);
    for (const family of slideTally.families) total.families.add(family);

    const titleText = typeof slide.title === 'string' || Array.isArray(slide.title) ? annotationText(slide.title) : '';
    const title = titleText.trim() !== '' ? titleText : null;
    if (title) withTitle++;
    if (slide.beat !== undefined) withBeat++;
    if (slide.hidden === true) hidden.push(ref);
    const layout = str(slide.layout);
    if (layout) bump(layouts, layout); else withoutLayout++;
    const section = str(slide.section);
    if (section !== null && section !== '') {
      const last = sections.at(-1);
      if (last && last.name === section && last.firstSlide + last.slides === index) last.slides++;
      else sections.push({ name: section, slides: 1, firstSlide: index });
    } else unsectioned++;
    if (slideDesign) {
      withOwnDesign++;
      designAssets(slideDesign, 'slide');
      for (const kind of ['header', 'footer'] as const) {
        if (slideDesign[kind] === "none") headerOverrides[`${kind}Suppressed`]++;
        else if (isRecord(slideDesign[kind])) headerOverrides[kind]++;
      }
      // A slide's own scheme wins; its own theme supplies one only when the deck names no scheme (slide design overrides deck design per field).
      if (slideDesign.fontScheme !== undefined || (slideDesign.theme !== undefined && design.fontScheme === undefined)) schemeDesigns.push(index);
    }

    if (options.perSlide)
      perSlide.push({
        index, id, title, layout, section: section === '' ? null : section, hidden: slide.hidden === true,
        payloads: KIND_ORDER.filter((kind) => kinds.has(kind)),
        words: { content: slideTally.words, notes: noteWords },
        hasNotes,
        speakingSeconds: Math.round((noteWords / wordsPerMinute) * 60),
        images: slideImages, charts: slideCharts, tables: slideTables, citations: slideTally.citations,
      });
  });
  if (isRecord(deck.extensions)) for (const key of Object.keys(deck.extensions)) extensions.add(key);

  // ---- datasets, references, variables, fonts --------------------------------------------------
  const datasetItems: DatasetFact[] = datasetRecords.map(([id, value]) => ({
    id,
    title: str(value.title),
    columns: Array.isArray(value.columns) ? value.columns.length : 0,
    rows: Array.isArray(value.rows) ? value.rows.length : 0,
    datasource: typeof value.datasource === 'string' ? value.datasource : isRecord(value.datasource) ? str(value.datasource.src) : null,
    referencedBy: datasetUse.get(id) ?? 0,
  }));
  const references = Array.isArray(deck.references) ? deck.references.filter(isRecord) : [];
  const referenceIds = references.map((entry) => str(entry.id)).filter((entry): entry is string => entry !== null);
  const cited = referenceIds.filter((entry) => total.cited.has(entry));

  const variables = listVariables(deck, isRecord(options.values) ? options.values : {});
  const byKind = new Map<string, number>();
  for (const variable of variables) bump(byKind, variable.kind as VariableKind);
  const variableFacts: PresentationStats['variables'] = {
    declared: variables.length,
    byKind: sortedCounts(byKind),
    required: variables.filter((variable) => variable.required).length,
    optional: variables.filter((variable) => !variable.required).length,
    filled: variables.filter((variable) => variable.filled).length,
    unfilled: variables.filter((variable) => !variable.filled).map((variable) => variable.id),
    unfilledRequired: variables.filter((variable) => !variable.filled && variable.required).map((variable) => variable.id),
    unused: variables.filter((variable) => variable.uses.length === 0).map((variable) => variable.id),
  };

  const families = new Set<string>(total.families), schemeIds = new Set<string>(), unresolved = new Set<string>();
  const addScheme = (slideIndex: number | undefined) => {
    const resolved = resolveDesignRecords(deck, slideIndex, catalogs);
    for (const diagnostic of resolved.diagnostics) if (diagnostic.kind === 'fontSchemes') unresolved.add(diagnostic.reference);
    if (resolved.fontSchemeReference !== undefined) schemeIds.add(resolved.fontSchemeReference);
    const scheme = resolved.fontScheme;
    const named = resolveFontFamilies(scheme);
    families.add(named.heading); families.add(named.body);
    if (scheme.code !== undefined) families.add(named.code);
    if (named.accent) families.add(named.accent);
  };
  for (const entry of schemeDesigns) addScheme(entry);

  // Embedded records are records the deck carries; a deck can also hold unused ones, so only counts are reported.
  const catalogGroups: PresentationStats['catalogs'] = {};
  if (isRecord(deck.catalogs))
    for (const group of Object.keys(deck.catalogs).sort()) {
      const entry = deck.catalogs[group];
      if (!isRecord(entry)) continue;
      const records: Record<string, number> = {};
      for (const kind of catalogKinds) if (isRecord(entry[kind])) records[kind] = Object.keys(entry[kind]).length;
      catalogGroups[group] = { source: str(entry.source), records };
    }

  const colorVariables = variables.filter((variable) => variable.kind === 'color').map((variable) => ({ id: variable.id, value: typeof variable.value === 'string' ? variable.value : null, uses: variable.uses.length }));
  const contentMean = slides.length ? decimals(contentWords / slides.length, 1) : 0;

  const result: PresentationStats = {
    deck: deckFacts,
    people: { organizations, speakers },
    slides: {
      total: slides.length, hidden, withTitle, withoutTitle: slides.length - withTitle, withBeat, sections, unsectioned,
      layouts: sortedCounts(layouts), withoutLayout, withOwnDesign,
    },
    payloads: payloadCounts,
    words: {
      content: contentWords, notes: notesWords, total: contentWords + notesWords,
      perSlide: { min: contentPerSlide.length ? Math.min(...contentPerSlide) : 0, max: contentPerSlide.length ? Math.max(...contentPerSlide) : 0, mean: contentMean },
    },
    notes: { withNotes, withoutNotes },
    speakingTime: { basis: 'estimate', wordsPerMinute, notesWords, minutes: decimals(notesWords / wordsPerMinute, 1), declaredMinutes: deckFacts.declaredMinutes },
    images,
    charts: { total: chartTotal, byType: sortedCounts(chartTypes), data: chartData },
    tables: { total: tableItems.length, datasetBacked: datasetBackedTables, rows: tableRows, columns: tableColumns, items: tableItems },
    datasets: { count: datasetItems.length, withDatasource: datasetRecords.filter(([, value]) => value.datasource !== undefined).length, items: datasetItems },
    citations: { references: references.length, cited, citations: total.citations, footnotes: total.footnotes, captions, links: total.links },
    variables: variableFacts,
    assets: { registry: registryFacts, uses, embeddedBytes: embeddedTotal },
    headerFooter: {
      header: furniture(design.header),
      footer: furniture(design.footer),
      slides: { headerOverrides: headerOverrides.header, headerSuppressed: headerOverrides.headerSuppressed, footerOverrides: headerOverrides.footer, footerSuppressed: headerOverrides.footerSuppressed },
    },
    fonts: { families: sorted(families), schemeIds: sorted(schemeIds), unresolvedSchemeIds: sorted(unresolved), runOverrides: sorted(total.families) },
    colors: { variables: colorVariables },
    extensions: sorted(extensions),
    catalogs: catalogGroups,
  };
  if (options.perSlide) result.perSlide = perSlide;
  return result;
}
