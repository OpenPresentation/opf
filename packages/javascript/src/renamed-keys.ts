/**
 * OPF 0.37 to 0.40: the keys and values that were renamed, in one table that validation and `fix` both read (0.37 renamed eight keys of 0.36
 * for consistency; 0.39 renamed the list payload `items` to `list`, the search words `tags` to `keywords` and a speaker's `title` to `role`, and the numbering style `arabic` to `numbers`; 0.38 replaced `emphasis` and `design.contentBox` with `surface`, mapping their values; and renamed `design.contentAlignment` to `align`, FR-17). Before 1.0 OPF
 * keeps no alias, so a deck that still writes the old name fails its schema; validation says what the name became and offers the safe
 * fix that renames it (`rename-key`, `rename-value`). Nothing else in core accepts an old name. The PowerPoint importer passes the records
 * it restores through the same table (`renameRecordKeys`), so files written before 0.37 still import.
 *
 * Internal module (`renamedKeyRepair` in schema-fixes.ts, the unknown-key text in check-document.ts); `renameRecordKeys` is exported for
 * the importer.
 */
import { isRecord } from "./finding-text-util.js";
import { isGridCell } from "./grid-cells.js";
import { movedDesign, titleKeysMoved } from "./title-keys.js";
import { resolveReference, type CatalogOptions } from "./catalog-refs.js";
import { resolveDesignRecords } from "./design-records.js";
import { movedOwner } from "./format-moves.js";

/** One renamed key: where it applies is decided by the segments of its path (several old names are also valid keys elsewhere). */
export interface KeyRename {
  /** The old name. */
  from: string;
  /** The new name. */
  to: string;
  /** The release that renamed it. Default "0.37". */
  since?: string;
  /**
   * The new value for an old one, where the rename maps values (0.38: `emphasis: true` is `surface: "emphasis"`); `undefined` when the old
   * value has no unambiguous new one, so the finding offers no fix. `document` and `segments` (the old key's path) let a value depend on
   * where it sits, and `options` the catalogs its records resolve in. Absent: the value is kept.
   */
  value?: (old: unknown, document?: unknown, segments?: readonly string[], options?: CatalogOptions) => unknown;
  /** Whether a key of this name at `segments` (the path of the key itself) is the renamed one. Absent: wherever the name appears. */
  at?: (segments: readonly string[]) => boolean;
  /** One line of what else changed with the key, appended to the finding's help. */
  note?: string;
}

/** Whether a design object draws cards: `surface: "card"`, or 0.37's `contentBox: true`; undefined when it says nothing. */
const designCards = (design: unknown): boolean | undefined => {
  if (!isRecord(design)) return undefined;
  if (design.surface === "card" || design.contentBox === true) return true;
  if (design.surface === "none" || design.contentBox === false) return false;
  return undefined;
};

/**
 * Whether the block at `segments` is drawn where the design draws cards: the first of the slide's design, the deck's design, the theme's
 * design and the slide's layout record's design that says (design.surface, or 0.37's design.contentBox), resolved in the document's catalogs
 * and the host's (`options`). A path outside a slide reads the document's own design (a record's).
 */
function drawsCards(document: unknown, segments: readonly string[], options: CatalogOptions = {}): boolean {
  if (!isRecord(document)) return false;
  const index = segments[0] === "slides" && /^\d+$/.test(segments[1] ?? "") ? Number(segments[1]) : undefined;
  const slide = index !== undefined && Array.isArray(document.slides) && isRecord(document.slides[index]) ? document.slides[index] as Record<string, unknown> : undefined;
  const theme = (): unknown => { try { return resolveDesignRecords(document, index, options).theme.design; } catch { return undefined; } };
  const layout = (): unknown => {
    const reference = slide?.layout;
    if (isRecord(reference)) return reference.design;
    try { return typeof reference === "string" ? (resolveReference(document, "layouts", reference, options)?.record as Record<string, unknown> | undefined)?.design : undefined; } catch { return undefined; }
  };
  for (const design of [() => slide?.design, () => document.design, theme, layout]) {
    const cards = designCards(design());
    if (cards !== undefined) return cards;
  }
  return false;
}

/**
 * OPF 0.38: `emphasis: true` is `surface: "emphasis"`. `emphasis: false` kept a block out of the automatic emphasis rules and on the
 * design's card where the design draws cards: `surface: "card"` where it does (a card, out of the rules), `surface: "none"` where it does not.
 */
const emphasisValue = (old: unknown, document?: unknown, segments: readonly string[] = [], options?: CatalogOptions): unknown =>
  old === true ? "emphasis" : old === false ? (drawsCards(document, segments, options) ? "card" : "none") : undefined;
const designSurfaceValue = (old: unknown): unknown => old === true ? "card" : old === false ? "none" : undefined;

/** The authoring objects that carry search words; `audience` and `purpose` may also be lists of them. */
const WITH_KEYWORDS: ReadonlySet<string> = new Set(["audience", "purpose", "language", "tone"]);

/**
 * OPF 0.39: where `tags` was the search words: on the deck or a record itself, on an audience, purpose, language or tone, on an embedded
 * catalog record (`catalogs.<group>.<kind>.<id>`), and in the deck metadata and layout records an exported PowerPoint file stores. `tags` on a slide was never
 * a key (the likely mistake for `tag`, the words over the title), so it is no rename.
 */
const searchWordsAt = (segments: readonly string[]): boolean => {
  if (segments.length === 1) return true;
  if (segments[0] === "catalogs") return segments.length === 5;
  const owner = /^\d+$/.test(segments.at(-2) ?? "") ? segments.at(-3) : segments.at(-2);
  return owner !== undefined && (WITH_KEYWORDS.has(owner) || (segments[0] === "metadata" && segments.length === 2) || (segments[0] === "layoutRecord" && segments.length === 3));
};

/** Whether `segments` is a field of a speaker: the deck's (one, or a list of them), or the one an exported PowerPoint file stores. */
const speakerFieldAt = (segments: readonly string[]): boolean => {
  const at = segments[0] === "metadata" ? segments.slice(1) : segments;
  return at[0] === "speaker" && (at.length === 2 || (at.length === 3 && /^\d+$/.test(at[1]!)));
};

/** OPF 0.40: whether `segments` is a field of a data source: a named one of the deck, or one written where the data is. */
const dataSourceFieldAt = (segments: readonly string[]): boolean => (segments[0] === "datasources" && segments.length === 3) || segments.at(-2) === "datasource";

/**
 * OPF 0.39: where `items` was a list payload: on a slide, on a block (or a block of a group), and in a grid cell of a slide. Any other
 * `items` is somebody else's word (a JSON Schema, a row of authored data).
 */
const listPayloadAt = (segments: readonly string[]): boolean => {
  const owner = segments.at(-2) ?? "", list = segments.at(-3);
  return /^\d+$/.test(owner) ? list === "slides" || list === "blocks" : segments.length === 4 && segments[0] === "slides" && isGridCell(owner);
};

/**
 * The renames of OPF 0.37 (listed in the migration note), less the one 0.38 reversed, and the three of OPF 0.38 (`surface`, FR-14; `align`,
 * FR-17). FR-15 made `verticalAlign` the key for text up and down in a table cell, a shape and an overlay shape again, so a cell's 0.36
 * `verticalAlign` is valid as it is and `opf fix` writes a 0.37 string `anchor` there as `verticalAlign` (schema-fixes.ts anchorRepair).
 */
export const KEY_RENAMES: readonly KeyRename[] = Object.freeze([
  { from: "languageFamily", to: "scriptGroup", note: 'Its values are "latin", "eastAsian" and "complexScript"; "ea" and "cs" are no longer accepted.' },
  { from: "organizationId", to: "organization" },
  { from: "minFontSize", to: "minFontSizePx", note: "The numbers are unchanged: reference pixels." },
  { from: "maxFontSize", to: "maxFontSizePx", note: "The numbers are unchanged: reference pixels." },
  { from: "url", to: "link", at: (segments) => segments.at(-3) === "references", note: 'A reference link is an http or https address, a "mailto:" or a "tel:" link.' },
  { from: "tone", to: "appearance", at: (segments) => segments.at(-2) === "background" },
  { from: "line", to: "lineSeries", at: (segments) => segments.at(-2) === "chart" },
  { from: "emphasis", to: "surface", since: "0.38", value: emphasisValue, at: (segments) => segments.at(-2) !== "design", note: 'true is "emphasis"; false is "card" where the design draws cards, else "none".' },
  { from: "contentBox", to: "surface", since: "0.38", value: designSurfaceValue, at: (segments) => segments.at(-2) === "design", note: 'true is "card", false is "none".' },
  // OPF 0.38 (FR-17): one word for horizontal text alignment at every level; the values are unchanged (start, center, end).
  { from: "contentAlignment", to: "align", since: "0.38", at: (segments) => segments.at(-2) === "design", note: "Its values are unchanged. The nearest align wins: a run's, then a block's, then its group's, then design.align." },
  { from: "title", to: "role", since: "0.39", at: speakerFieldAt, note: 'A text that shows it says {{speaker.role}}.' },
  { from: "items", to: "list", since: "0.39", at: listPayloadAt, note: 'Its entries are unchanged, and "bullets" keeps its name.' },
  { from: "tags", to: "keywords", since: "0.39", at: searchWordsAt, note: 'The search words of a deck or a catalog record; a slide\'s "tag", the words over its title, keeps its name.' },
  { from: "connector", to: "kind", since: "0.40", at: dataSourceFieldAt, note: "Its value is unchanged." },
]);

/** OPF 0.39: the built-in `speaker.title` (or `speaker.<id>.title`) in a text, whole tokens only; an escaped `\\{{` is literal text. */
const SPEAKER_TITLE_TOKEN = /(?<!\\)(\{\{\s*speaker\.(?:[A-Za-z0-9_-]+\.)?)title(?=\s*(?:\|[^{}]*)?\}\})/g;

/** `text` with the built-in variables that followed a renamed key written under their new name; the same string when it has none. */
export const renameBuiltinTokens = (text: string): string => text.includes("{{") ? text.replace(SPEAKER_TITLE_TOKEN, "$1role") : text;

/** The release that renamed `entry`. */
export const renamedSince = (entry: KeyRename): string => entry.since ?? "0.37";

/** The renamed key a key at `segments` (its own path) is, or `undefined`. */
export function renamedKeyAt(segments: readonly string[]): KeyRename | undefined {
  const name = segments.at(-1);
  return name === undefined ? undefined : KEY_RENAMES.find((entry) => entry.from === name && (entry.at === undefined || entry.at(segments)));
}

/** The data registries: only the fields of a data source are the format's, never a column, a cell or a query. */
const REGISTRIES: ReadonlySet<string> = new Set(["datasets", "datasources"]);

/**
 * A deck's `datasets` or `datasources` map (`name`) with the renamed fields of its data sources, as `opf fix` writes them; the same object
 * when none is old.
 */
function renameRegistryKeys<T>(registry: T, name: "datasets" | "datasources"): T {
  if (!isRecord(registry)) return registry;
  let changed = false;
  const entries = Object.entries(registry).map(([id, entry]): [string, unknown] => {
    const source = name === "datasources" ? entry : isRecord(entry) ? entry.datasource : undefined;
    if (!isRecord(source) || !Object.hasOwn(source, "connector") || Object.hasOwn(source, "kind")) return [id, entry];
    changed = true;
    const next = Object.fromEntries(Object.entries(source).map(([key, value]) => [key === "connector" ? "kind" : key, value]));
    return [id, name === "datasources" ? next : { ...(entry as object), datasource: next }];
  });
  return (changed ? Object.fromEntries(entries) : registry) as T;
}

/** Opaque data and registries whose entries contain no renamed fields (an icon set's `keywords` is a map of icon names). */
const OPAQUE_KEYS: ReadonlySet<string> = new Set(["extensions", "datasets", "datasources", "variables", "icons", "assets", "tags", "keywords"]);

// Catalogs contain group names, then catalog kinds, then record IDs. Only the record values carry schema keys to migrate.
const catalogDictionary = (segments: readonly string[]): boolean => {
  const at = segments.indexOf("catalogs");
  return at !== -1 && (segments.length === at + 1 || segments.length === at + 3);
};

const authoredChartRow = (segments: readonly string[]): boolean =>
  /^\d+$/.test(segments.at(-1) ?? "") && (segments.at(-2) === "data" || (segments.at(-2) === "rows" && segments.at(-3) === "data"));

/** The 0.36 short values of a font scheme's `scriptGroup` and what they are written since 0.37. */
export const RENAMED_SCRIPT_GROUP_VALUES: Readonly<Record<string, string>> = Object.freeze({ ea: "eastAsian", cs: "complexScript" });

/** The new spelling of a font scheme's old short `scriptGroup` value, or `undefined` for any other value. */
export function renamedScriptGroupValue(value: unknown): string | undefined {
  return typeof value === "string" && Object.hasOwn(RENAMED_SCRIPT_GROUP_VALUES, value) ? RENAMED_SCRIPT_GROUP_VALUES[value] : undefined;
}

/** The finding text of a renamed key (the validator's message in place of the generic unknown-key text). */
export const renamedKeyMessage = (entry: KeyRename, bothPresent: boolean): string => `"${entry.from}" was renamed "${entry.to}" in OPF ${renamedSince(entry)}${bothPresent ? `, and this object has both: remove one` : ""}.`;

/** The finding text of an old value of `scriptGroup` or of a numbering style. */
export const renamedValueMessage = (from: string, to: string, since = "0.37"): string => `"${from}" is written "${to}" since OPF ${since}.`;

/** The numbering style 1, 2, 3 as OPF 0.38 and earlier wrote it, and since OPF 0.39. */
export const RENAMED_NUMBERING_STYLE = Object.freeze({ from: "arabic", to: "numbers" });

/** A `numbering` value (a style name, an object with a `style`, or an array of them) with the old style name rewritten; the same value when it has none. */
export function renamedNumbering(value: unknown): unknown {
  if (value === RENAMED_NUMBERING_STYLE.from) return RENAMED_NUMBERING_STYLE.to;
  if (Array.isArray(value)) {
    const next = value.map(renamedNumbering);
    return next.some((entry, index) => entry !== value[index]) ? next : value;
  }
  return isRecord(value) && value.style === RENAMED_NUMBERING_STYLE.from ? { ...value, style: RENAMED_NUMBERING_STYLE.to } : value;
}

/** Looks like a host and path without its scheme (`acme.com/report`), so `Add https://` is a sensible offer. */
export const LOOKS_LIKE_HOST_AND_PATH = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:\d+)?([/?#]\S*)?$/;

/**
 * Applies the safe rewrites of the table to a record the importer restored: every renamed key of a record `value` (a whole record or any
 * part of one) is renamed in place of the old one unless the new key is already there, a font scheme's short `scriptGroup` values
 * are written long, and the numbering style "arabic" is written "numbers". Returns the same object when nothing needs rewriting (nothing is copied), else a rewritten copy; the input is never
 * mutated. A setting that moved to another place or form moves with it (format-moves.ts). A text that shows a renamed built-in variable is rewritten with it (`renameBuiltinTokens`). `segments` is the path of `value` inside its record, for the keys whose rename depends on where they sit, and `root` the whole
 * record (a deck, or a theme or layout record), whose design a mapped value may depend on (0.38's `emphasis: false`).
 */
export function renameRecordKeys<T>(value: T, segments: readonly string[] = [], root: unknown = value): T {
  if (typeof value === "string") return renameBuiltinTokens(value) as T;
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((entry, index) => {
      const rewritten = renameRecordKeys(entry, [...segments, String(index)], root);
      if (rewritten !== entry) changed = true;
      return rewritten;
    });
    return (changed ? next : value) as T;
  }
  if (!isRecord(value) || authoredChartRow(segments)) return value;
  // A layout record's title region and flat title keys, wherever the record is stored (a catalog, or a slide's own copy).
  const layout = Array.isArray(value.regions) && !segments.includes("regions") ? titleKeysMoved(value) : undefined;
  if (layout) return renameRecordKeys(layout, segments, root) as T;
  const dictionary = catalogDictionary(segments);
  let changed = false;
  const entries: [string, unknown][] = [];
  for (const [key, child] of Object.entries(value)) {
    const path = [...segments, key];
    const rename = dictionary ? undefined : renamedKeyAt(path);
    const mapped = rename?.value ? rename.value(child, root, path) : child;
    const name = rename && !Object.hasOwn(value, rename.to) && mapped !== undefined ? rename.to : key;
    // The flat title keys move into design.title, including the title rule for a layout record.
    const layoutDesign = segments.at(-2) === "layouts" || (segments.length === 0 && Array.isArray(value.regions));
    const moved = !dictionary && key === "design" ? movedDesign(child, layoutDesign) : undefined;
    let rewritten = name !== key && rename?.value
      ? mapped
      : !dictionary && REGISTRIES.has(key) && segments.length === 0 ? renameRegistryKeys(child, key as "datasets" | "datasources")
      : !dictionary && OPAQUE_KEYS.has(key) ? child : renameRecordKeys(moved ?? child, path, root);
    if (!dictionary && name === "scriptGroup") {
      const long = renamedScriptGroupValue(rewritten);
      if (long !== undefined) rewritten = long;
    }
    if (!dictionary && name === "numbering") rewritten = renamedNumbering(rewritten);
    if (name !== key || rewritten !== child) changed = true;
    entries.push([name, rewritten]);
  }
  // First what only changed its name, then what moved to another place or form (format-moves.ts), as the releases did it.
  const renamed = changed ? Object.fromEntries(entries) : value;
  return (dictionary && segments.length !== 1 ? renamed : movedOwner(renamed, segments)) as T;
}
