/**
 * Quick fixes for the schema findings that have an unambiguous repair, as RFC 6902 patches the host applies through its own undoable edit path
 * (`Finding.fixes`, kind `patch`): add a required property, change an enum value to the nearest allowed one, rename an unknown property to its near
 * miss, move it under `extensions`, wrap a string in a list, write a number as text, add the first slide. Never applied by core.
 *
 * Internal module: `validate` attaches them to `opf/schema` findings that carry no fixes of their own, and removedKeyRepair to the
 * findings of keys and values OPF 0.35 removed.
 */
import type { Finding, FindingFix, JsonPatchOperation } from "./generated/types/finding.js";
import { isRecord, nearest, pointerOf, readAt, segmentsOf } from "./finding-text-util.js";
import { starterValue } from "./finding-text.js";
import { schemaAtPath, schemaVariants } from "./schema-navigation.js";
import { FLAT_TITLE_KEYS, MOVED_DESIGN_KEYS, REMOVED_DESIGN_KEYS } from "./design-hints.js";
import { flatTitleHelp, flatTitleKeyOperations, flatTitleTarget, regionRuleOperations } from "./title-keys.js";
import { cellsInReadingOrder, type GridCell, nearestGridCell } from "./grid-cells.js";
import type { CatalogOptions } from "./catalog-refs.js";
import { resolvesToValidRecord } from "./record-validity.js";
import { LOOKS_LIKE_HOST_AND_PATH, renameBuiltinTokens, renamedKeyAt, renamedKeyMessage, renamedNumbering, RENAMED_NUMBERING_STYLE, renamedScriptGroupValue, renamedSince, renamedValueMessage } from "./renamed-keys.js";
import { resolveSlideDirection } from "./script-fonts.js";
import { guessedKeyRepair } from "./guessed-keys.js";

/** The most "Change to ..." fixes one enum finding carries. */
const MAX_CHANGES = 5;

/** A patch fix; `changesDrawing` (FindingFix) is written only when true: the fixed deck can draw differently from the release that wrote it. */
const patch = (id: string, title: string, operations: JsonPatchOperation[], safe = false, changesDrawing = false): FindingFix => ({ id, title, kind: "patch", safe, ...(changesDrawing ? { changesDrawing: true } : {}), patch: operations });

/**
 * OPF 0.35: how the fixes of the removed design keys (REMOVED_DESIGN_KEYS) are marked. Both fixes delete the key and write nothing in its
 * place: the engine composes the slide, so a slide the key shaped can draw differently (`changesDrawing`). `chartPrimary` never applied
 * to a slide with a layout, so deleting it from a layout record changes nothing. An author who wants a specific arrangement sets the
 * slide's `composition` (mode, weights).
 */
export const REMOVED_DESIGN_KEY_FIXES: Readonly<Record<string, { safe: boolean; changesDrawing: (segments: readonly string[]) => boolean }>> = Object.freeze({
  contentDirection: { safe: true, changesDrawing: () => true },
  chartPrimary: { safe: true, changesDrawing: (segments: readonly string[]) => !(segments[0] === "catalogs" && segments[2] === "layouts") },
});

/**
 * The operations that delete the removed design key at `segments`: the key, or its whole `design` object when the key is the only one it
 * holds, so the fix never leaves `"design": {}` (in a slide, the deck, a theme or a layout record). `fix` removes a design object that
 * fixes of the same round emptied together.
 */
export function removedDesignKeyOperations(document: unknown, segments: readonly string[]): JsonPatchOperation[] {
  const parent = segments.slice(0, -1), design = readAt(document, parent);
  const alone = isRecord(design) && Object.keys(design).length === 1;
  return [{ op: "remove", path: pointerOf(alone ? parent : segments) }];
}

/**
 * OPF 0.38 (cleanup B): the operations that move the flat design key at `segments` to `design.<object>.<field>`, merged into an object
 * already there. Where that object already sets the field, the old key is only removed: the 0.38 key is the one that draws.
 */
/**
 * OPF 0.38 (cleanup B): a key 0.37 wrote beside its partner that moved into the partner's object form: a reference line's labelPosition
 * (label: { text, position }), a header or footer zone's dateFormat (date: { format }, with { value, format } for a written date) and a
 * connector's fromSite and toSite (from: { id, site }, to: { id, site }). `fold` turns the partner's old value into the object, or gives
 * undefined when the partner is absent or takes no object (the moved key then meant nothing and is only removed).
 */
export const FOLDED_KEYS: Readonly<Record<string, { into: string; field: string; at: (parent: readonly string[]) => boolean; fold: (value: unknown) => Record<string, unknown> | undefined }>> = Object.freeze({
  labelPosition: { into: "label", field: "position", at: (parent) => parent.at(-2) === "referenceLines", fold: (value) => (typeof value === "string" ? { text: value } : undefined) },
  dateFormat: { into: "date", field: "format", at: (parent) => parent.at(-2) === "header" || parent.at(-2) === "footer", fold: (value) => (value === true ? {} : typeof value === "string" ? { value } : undefined) },
  fromSite: { into: "from", field: "site", at: (parent) => parent.at(-1) === "connector", fold: (value) => (typeof value === "string" ? { id: value } : undefined) },
  toSite: { into: "to", field: "site", at: (parent) => parent.at(-1) === "connector", fold: (value) => (typeof value === "string" ? { id: value } : undefined) },
});

/**
 * OPF 0.38 (cleanup B, B7 and B8): a shape's and a table cell's `padding` and a cell's `borders` were written with the physical sides
 * `left` and `right`; they take `start` and `end` (padding: { top, bottom, start, end }, borders likewise), as a surface's padding does.
 * `start` is the left side of a left-to-right slide and the right side of a right-to-left one, so the fix writes `left` as `start` and
 * `right` as `end` in a left-to-right slide and the other way round in a right-to-left one: it draws the same. A path the slide does
 * not decide (a record in a catalog) gets no fix, because the record is drawn in the direction of whichever slide uses it.
 */
function sidedKeyRepair(document: unknown, segments: readonly string[], keyword: string, params: Record<string, unknown>): KeyRepair | undefined {
  // The finding names one key (additionalProperties, the padding has other sides too) or the whole padding (anyOf: no form accepts its keys).
  const named = keyword === "additionalProperties" ? [segments.at(-1) ?? ""] : keyword === "anyOf" || keyword === "oneOf" ? (Array.isArray(params.properties) ? params.properties.map(String) : []) : [];
  const parent = keyword === "additionalProperties" ? segments.slice(0, -1) : segments, what = parent.at(-1);
  const keys = named.filter((key) => (key === "left" || key === "right") && isRecord(readAt(document, parent)) && Object.hasOwn(readAt(document, parent) as object, key));
  if (!keys.length) return undefined;
  const padding = what === "padding" && parent.at(-2) !== "composition", borders = what === "borders" && parent.at(-2) === "style";
  if (!padding && !borders) return undefined;
  const noun = padding ? "padding" : "cell border", own = readAt(document, parent) as Record<string, unknown>;
  const names = keys.map((key) => `"${key}"`).join(" and "), base = `OPF 0.38 writes a ${noun}'s sides as top, bottom, start and end; ${names} ${keys.length === 1 ? "is" : "are"} ${keys.map((key) => (key === "left" ? "start" : "end")).join(" and ")} in left-to-right text.`;
  const message = `${names} ${keys.length === 1 ? "is" : "are"} not a ${noun} side: use start or end (OPF 0.38).`;
  const slide = segments[0] === "slides" && /^\d+$/u.test(segments[1] ?? "");
  if (segments[0] === "catalogs") return { help: `${base} A catalog record draws in the direction of the slide that uses it, so the fix cannot tell which side is which; write start for the side a line starts on and end for the other.`, message, exclusive: true, dropSuggestions: true, fixes: [] };
  const ltr = resolveSlideDirection(document, slide ? Number(segments[1]) : undefined) === "ltr";
  const target = (key: string) => (key === "left") === ltr ? "start" : "end";
  if (keys.some((key) => Object.hasOwn(own, target(key)))) return { help: `${base} The ${noun} already sets ${keys.map(target).join(" or ")}, so the fix cannot write it; remove one of them.`, message, exclusive: true, dropSuggestions: true, fixes: [] };
  const operations: JsonPatchOperation[] = keys.flatMap((key): JsonPatchOperation[] => [{ op: "remove", path: pointerOf([...parent, key]) }, { op: "add", path: pointerOf([...parent, target(key)]), value: own[key] }]);
  return {
    help: `${base}${ltr ? "" : " This slide reads right to left, where the physical left is the end side, so the fix writes the other word."} It draws the same.`,
    message,
    exclusive: true,
    dropSuggestions: true,
    fixes: [patch("logical-sides", `Write ${keys.map(target).join(" and ")}`, operations, true)],
  };
}

/** The repair of a FOLDED_KEYS key at `segments`, or undefined when the path is not one. */
export function foldedKeyRepair(document: unknown, segments: readonly string[]): KeyRepair | undefined {
  const key = segments.at(-1)!, parent = segments.slice(0, -1), rule = Object.hasOwn(FOLDED_KEYS, key) ? FOLDED_KEYS[key]! : undefined;
  if (!rule || !rule.at(parent) || readAt(document, segments) === undefined) return undefined;
  const value = readAt(document, segments), partner = readAt(document, [...parent, rule.into]);
  const object = isRecord(partner) ? (Object.hasOwn(partner, rule.field) ? undefined : { ...partner, [rule.field]: value }) : rule.fold(partner);
  const operations: JsonPatchOperation[] = [{ op: "remove", path: pointerOf(segments) }];
  if (object && !isRecord(partner)) operations.push({ op: "replace", path: pointerOf([...parent, rule.into]), value: { ...object, [rule.field]: value } });
  else if (object) operations.push({ op: "add", path: pointerOf([...parent, rule.into, rule.field]), value });
  const moved = operations.length > 1;
  return {
    help: `OPF 0.38 moved ${key} into ${rule.into}: { ${rule.field} }. ${moved ? "It draws the same; the fix moves it." : `Here ${rule.into} takes no ${rule.field}, so ${key} did nothing; the fix removes it.`}`,
    message: `"${key}" is now ${rule.into}.${rule.field} (OPF 0.38).`,
    exclusive: true,
    dropSuggestions: true,
    fixes: [patch(moved ? "fold-into-object" : `remove:${key}`, moved ? `Move to ${rule.into}.${rule.field}` : `Delete ${key}`, operations, true)],
  };
}

export function movedDesignKeyOperations(document: unknown, segments: readonly string[], object: string, field: string): JsonPatchOperation[] {
  const designAt = segments.slice(0, -1), value = readAt(document, segments), target = readAt(document, [...designAt, object]);
  const remove: JsonPatchOperation = { op: "remove", path: pointerOf(segments) };
  if (isRecord(target)) return target[field] !== undefined ? [remove] : [remove, { op: "add", path: pointerOf([...designAt, object, field]), value }];
  return [remove, { op: "add", path: pointerOf([...designAt, object]), value: { [field]: value } }];
}

const allowsKey = (document: unknown, segments: string[], key: string): boolean => {
  try {
    return schemaVariants(schemaAtPath(document, segments)).some((variant) => Object.hasOwn((variant.properties ?? {}) as object, key));
  } catch {
    return false;
  }
};

/** The fixes of one `opf/schema` finding for `document`; empty when there is no unambiguous repair. */
export function schemaFixes(finding: Finding, document: unknown): FindingFix[] {
  const validation = finding.validation;
  if (finding.ruleId !== "opf/schema" || !validation) return [];
  const segments = segmentsOf(finding.path);
  const params = validation.params as Record<string, unknown>;
  switch (validation.keyword) {
    case "required": {
      const property = String(params.missingProperty ?? "");
      if (!property || !isRecord(readAt(document, segments)) || Object.hasOwn(readAt(document, segments) as object, property)) return [];
      const value = starterValue(document, segments, property);
      if (value === undefined) return [];
      return [patch(`add:${property}`, `Add \`${property}\``, [{ op: "add", path: pointerOf([...segments, property]), value }])];
    }
    case "enum": {
      const allowed = Array.isArray(params.allowedValues) ? (params.allowedValues as unknown[]) : [];
      if (!allowed.length || readAt(document, segments) === undefined) return [];
      const current = readAt(document, segments);
      // OPF 0.38: design.title.position has two values, top and start, which are arrangements, not spellings of each other: the message
      // lists both and no value is offered for an unknown one (end, beside, middle).
      if (segments.at(-1) === "position" && segments.at(-2) === "title") return [];
      // The near misses first (an alias such as middle to center, an edit distance of two), then the values in the order the schema lists them.
      const values = [...new Set([...nearest(current, allowed, MAX_CHANGES).close, ...allowed])].slice(0, MAX_CHANGES);
      return values.map((value) => patch(`change-to:${String(value)}`, `Change to ${String(value)}`, [{ op: "replace", path: finding.path, value }]));
    }
    case "additionalProperties": {
      const name = String(params.additionalProperty ?? segments.at(-1) ?? "");
      const parent = segments.slice(0, -1);
      const owner = readAt(document, parent);
      if (!name || !isRecord(owner) || !Object.hasOwn(owner, name)) return [];
      const fixes: FindingFix[] = [];
      for (const suggestion of finding.suggestions ?? []) {
        const target = String(suggestion.value);
        if (!Object.hasOwn(owner, target)) fixes.push(patch(`rename-to:${target}`, `Rename to ${target}`, [{ op: "move", from: finding.path, path: pointerOf([...parent, target]) }]));
      }
      if (allowsKey(document, parent, "extensions") && name !== "extensions") {
        const existing = owner.extensions;
        if (existing === undefined) fixes.push(patch("move-to-extensions", "Move into extensions", [{ op: "add", path: pointerOf([...parent, "extensions"]), value: {} }, { op: "move", from: finding.path, path: pointerOf([...parent, "extensions", name]) }]));
        else if (isRecord(existing) && !Object.hasOwn(existing, name)) fixes.push(patch("move-to-extensions", "Move into extensions", [{ op: "move", from: finding.path, path: pointerOf([...parent, "extensions", name]) }]));
      }
      return fixes;
    }
    case "type": {
      const current = readAt(document, segments);
      if (current === undefined) return [];
      if (params.type === "array" && (typeof current === "string" || isRecord(current))) return [patch("wrap-in-list", "Wrap in a list", [{ op: "replace", path: finding.path, value: [current] }], typeof current === "string")];
      if (params.type === "string" && (typeof current === "number" || typeof current === "boolean")) return [patch("convert-to-string", "Convert to string", [{ op: "replace", path: finding.path, value: String(current) }], true)];
      return [];
    }
    case "oneOf":
    case "anyOf": {
      const current = readAt(document, segments);
      const forms = (validation.alternatives ?? []).map((entry) => String(entry).split(":")[0]?.trim());
      if (forms.includes("string") && (typeof current === "number" || typeof current === "boolean")) return [patch("convert-to-string", "Convert to string", [{ op: "replace", path: finding.path, value: String(current) }], true)];
      return [];
    }
    case "minItems":
      if (finding.path === "/slides" && Array.isArray(readAt(document, segments)) && params.limit === 1) return [patch("add-slide", "Add a slide", [{ op: "add", path: "/slides/0", value: { title: "Slide title" } }])];
      return [];
    default:
      return [];
  }
}

/**
 * OPF 0.35: a removed design key (`contentDirection`, `chartPrimary`; REMOVED_DESIGN_KEYS) in a deck, slide, theme or layout `design`, a
 * layout region's removed `flow: "none"`, `listColumns`, `sequence`, `pyramidDirection`, `arrangement` `flow` / `vertical-flow` or
 * `role: "secondary"`: what replaced it, as the finding's help, and the fix where the conversion is mechanical (delete the design key or
 * `listColumns`; `none` becomes `max: 1`; `sequence` becomes `arrangement`; a pyramid's `pyramidDirection` becomes its arrangement;
 * `flow` becomes `process`). `secondary` gets two fixes, neither marked safe.
 * For `opf/schema` and `opf/catalog-record` findings, the document's own and its embedded records; undefined for any other finding.
 */
/**
 * Whether deleting a region's `listColumns` can change how its long lists draw. Only `"auto"` on a region made for a list (`list` its first
 * accepted kind, without an arrangement or with `numbered`) keeps its rule: 0.35 gives such a region what `"auto"` did. `1` kept a long
 * list in one column, which may now take columns (`"columns": 1` on the list keeps one), and `"auto"` elsewhere becomes the guarded rule
 * (columns only when they set the list at least as large as one column) or one column in a region with `steps` or a diagram.
 */
function listColumnsChangeDrawing(region: unknown): boolean {
  if (!isRecord(region) || region.listColumns !== "auto") return true;
  const accepts = Array.isArray(region.accepts) ? region.accepts : [];
  // A 0.34 region says its sequence in `sequence` (use-arrangement moves it to `arrangement`).
  const arrangement = region.arrangement ?? region.sequence;
  return !(accepts[0] === "list" && (arrangement === undefined || arrangement === "numbered"));
}

/** A sheet name as spreadsheets write it in a reference: quoted, with a quote doubled, unless it is plain letters, digits and underscores (a name such as FY26 is written as it is). */
function sheetReference(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `'${name.replaceAll("'", "''")}'`;
}

/**
 * OPF 0.37: a string `datasource` on a dataset or on inline chart data that is no id (a path or a URL). A string is only ever the id of an entry of
 * `datasources`; the file or URL is written as an inline data source. The fix is not marked safe: the author may have meant an id.
 */
function datasourceStringRepair(finding: Finding, document: unknown, segments: string[]): { help: string; fixes: FindingFix[] } | undefined {
  const parent = segments.slice(0, -1), owner = readAt(document, parent), value = readAt(document, segments);
  const where = parent.length === 2 && parent[0] === "datasets" ? "dataset" : parent.at(-1) === "data" && parent.at(-2) === "chart" ? "chart data" : undefined;
  if (where === undefined || !isRecord(owner) || typeof value !== "string") return undefined;
  return {
    help: `A string \`datasource\` is only ever the id of an entry of the root \`datasources\` map (letters, digits, dots, hyphens and underscores). A file or a URL is written as an inline data source: { "src": ${JSON.stringify(value)} }.`,
    fixes: [patch("datasource-to-src", `Write the ${where}'s datasource as { "src": ${JSON.stringify(value)} }`, [{ op: "replace", path: finding.path, value: { src: value } }])],
  };
}

/** OPF 0.37: what replaced a dataset's or inline chart data's nested `source` object (sourceRepair). */
export const REMOVED_SOURCE = "OPF 0.37 removed the nested `source` object. Where the data came from is written in the keys of the dataset or chart data itself: `datasource` (the id of an entry of the root `datasources` map, or an inline data source such as { \"src\": \"./revenue.csv\" }), `query` (the sheet and range, \"FY26!A1:C13\"), `retrieved`, `version`, `sha256` and `generator`.";
/**
 * OPF 0.37: the repair of a dataset's or inline chart data's `source` object, which the flat provenance keys replaced. `src` becomes
 * `datasource: { src }` (with the source's `description`), `retrieved` moves up, `sheet` and `range` fold into `query`
 * (`FY26!A1:C13`), and `fields` is dropped: the data holds its own columns. Undefined for any other `source`.
 */
function sourceRepair(finding: Finding, document: unknown, segments: string[]): { help: string; fixes: FindingFix[] } | undefined {
  const parent = segments.slice(0, -1), owner = readAt(document, parent), old = readAt(document, segments);
  const where = parent.length === 2 && parent[0] === "datasets" ? "dataset" : parent.at(-1) === "data" && parent.at(-2) === "chart" ? "chart data" : undefined;
  if (where === undefined || !isRecord(owner) || !isRecord(old)) return undefined;
  const text = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);
  const src = text(old.src), description = text(old.description), retrieved = text(old.retrieved), sheet = text(old.sheet), range = text(old.range);
  const query = sheet !== undefined && range !== undefined ? `${sheetReference(sheet)}!${range}` : sheet !== undefined ? sheetReference(sheet) : range;
  const dropped = Array.isArray(old.fields) && old.fields.length ? " Its `fields` list is dropped: the data holds its own columns." : "";
  const help = `${REMOVED_SOURCE}${dropped}`;
  // The keys the source would write must be free in the owner; an owner that already says where its data came from keeps its own words.
  const writes: [string, unknown][] = [];
  if (src !== undefined) writes.push(["datasource", { src, ...(description !== undefined ? { description } : {}) }]);
  if (query !== undefined) writes.push(["query", query]);
  if (retrieved !== undefined) writes.push(["retrieved", retrieved]);
  if (writes.some(([key]) => Object.hasOwn(owner, key))) return { help, fixes: [] };
  const operations: JsonPatchOperation[] = [{ op: "remove", path: finding.path }, ...writes.map(([key, value]): JsonPatchOperation => ({ op: "add", path: pointerOf([...parent, key]), value }))];
  const title = `Write the ${where}'s ${writes.map(([key]) => key).join(", ") || "provenance"} keys in place of source${dropped ? " (fields is dropped)" : ""}`;
  return { help, fixes: [patch("use-datasource", title, operations, true)] };
}

/** FR-15 (anchor): what replaced the one-direction `anchor` of a layout record, a split and a region (anchorRepair). */
export const ANCHOR_HELP = "An anchor places an object and names its two directions: { \"x\": start | center | end | stretch, \"y\": top | middle | bottom | stretch } on a block, a group, a composition, a layout record, a split and a body region (a heading region takes { \"y\": top | middle | bottom }). It replaced the one-direction anchor there (\"middle\" is { \"y\": \"middle\" }). The text inside a shape, an overlay shape or a table cell is placed by verticalAlign instead.";
/** FR-15: what replaced the one-direction `anchor` of a box that holds text (anchorRepair). */
export const VERTICAL_ALIGN_HELP = "The text inside a shape, an overlay shape or a table cell sits up and down by verticalAlign: \"top\", \"middle\" or \"bottom\" (OPF 0.37 wrote it anchor). anchor places objects: on a shape block, anchor { x, y } places the shape in its cell.";
/** FR-15: the word of the other direction written in an anchor, and the word that means it here (x is start | center | end, y is top | middle | bottom). */
const ANCHOR_SYNONYMS: Readonly<Record<"x" | "y", Readonly<Record<string, string>>>> = Object.freeze({ x: Object.freeze({ middle: "center" }), y: Object.freeze({ center: "middle" }) });
/**
 * FR-15 (anchor): the repair of the released one-direction form and of the middle word of the other direction. The 0.37 `anchor` string
 * is read by where it is written, and both fixes are safe and draw the same: on a box that holds text (a shape block, an overlay shape, a
 * table cell's style) it placed the text, so it is written `verticalAlign` (`use-vertical-align`); on a layout record, a split or a
 * region it placed the content, so it is `{ "y": value }` (`use-anchor-y`). `{ "y": "center" }` means middle and `{ "x": "middle" }`
 * means center: the safe fixes `change-to:middle` and `change-to:center`.
 */
/**
 * FR-15: whether the `anchor` at `segments` is on a box that holds text, where 0.37 wrote the text's place: an overlay shape
 * (`slides/n/shapes/m`), a table cell's style, or a shape block (a `shape` without `image`, or a `path`).
 */
function holdsText(document: unknown, segments: readonly string[]): boolean {
  if (segments.at(-3) === "shapes") return true;
  if (segments.at(-2) === "style" && segments.includes("table")) return true;
  const owner = readAt(document, segments.slice(0, -1));
  return isRecord(owner) && ((owner.shape !== undefined && owner.image === undefined) || owner.path !== undefined);
}
function anchorRepair(finding: Finding, document: unknown, segments: string[]): KeyRepair | undefined {
  const validation = finding.validation!, key = segments.at(-1), value = readAt(document, segments);
  if (key === "anchor" && typeof value === "string" && ["top", "middle", "bottom"].includes(value) && holdsText(document, segments)) {
    const parent = segments.slice(0, -1), owner = readAt(document, parent);
    if (isRecord(owner) && Object.hasOwn(owner, "verticalAlign")) return { help: `${VERTICAL_ALIGN_HELP} This object has both: keep verticalAlign and remove anchor.`, dropSuggestions: true, exclusive: true, fixes: [] };
    // A 0.37 record (a deck, or the document a 0.37 PowerPoint file stores, imported as written): the message names opf fix.
    return { message: `The text's place is written verticalAlign "${value}" since OPF 0.38 (0.37 wrote anchor "${value}"); run opf fix, which rewrites it and draws the same.`, help: VERTICAL_ALIGN_HELP, dropSuggestions: true, exclusive: true, fixes: [patch("use-vertical-align", `Write verticalAlign ${value}`, [{ op: "move", from: finding.path, path: pointerOf([...parent, "verticalAlign"]) }], true)] };
  }
  if (key === "anchor" && validation.keyword === "type" && typeof value === "string" && ["top", "middle", "bottom"].includes(value))
    return { message: `anchor is written { "y": "${value}" } since OPF 0.38 (0.37 wrote "${value}"); run opf fix, which rewrites it and draws the same.`, help: ANCHOR_HELP, dropSuggestions: true, exclusive: true, fixes: [patch("use-anchor-y", `Write anchor { y: ${value} }`, [{ op: "replace", path: finding.path, value: { y: value } }], true)] };
  if ((key === "x" || key === "y") && segments.at(-2) === "anchor" && validation.keyword === "enum" && typeof value === "string") {
    const synonym = ANCHOR_SYNONYMS[key][value];
    if (synonym) return { help: `anchor.${key} is ${key === "x" ? "start | center | end | stretch (side to side)" : "top | middle | bottom | stretch (up and down)"}: "${value}" is written "${synonym}" here.`, dropSuggestions: true, exclusive: true, fixes: [patch(`change-to:${synonym}`, `Change to ${synonym}`, [{ op: "replace", path: finding.path, value: synonym }], true)] };
  }
  // FR-15 (the #1693 schema review): verticalAlign takes the anchor word for up and down; "center" is the side-to-side word, written "middle".
  if (key === "verticalAlign" && validation.keyword === "enum" && value === "center")
    return { help: `${VERTICAL_ALIGN_HELP} "center" is written "middle" here.`, dropSuggestions: true, exclusive: true, fixes: [patch("change-to:middle", 'Change to "middle"', [{ op: "replace", path: finding.path, value: "middle" }], true)] };
  // Any other anchor on a cell or an overlay shape (an object, another word): their text goes by verticalAlign; no move into extensions.
  if (key === "anchor" && validation.keyword === "additionalProperties" && (segments.at(-3) === "shapes" || (segments.at(-2) === "style" && segments.includes("table"))))
    return { help: VERTICAL_ALIGN_HELP, dropSuggestions: true, exclusive: true, fixes: [] };
  return undefined;
}

/** OPF 0.35: what replaced a layout region's `listColumns` (removedKeyRepair). */
export const REMOVED_LIST_COLUMNS = "OPF 0.35 removed the region key listColumns. Delete it: a list of more than 6 entries flows into up to three columns in any region without an arrangement (or with the numbered one) when that sets it at least as large as one column; a list payload's own columns (1, 2, 3 or \"auto\") still chooses.";
export interface KeyRepair {
  help: string;
  fixes: FindingFix[];
  dropSuggestions?: true;
  /** The finding's own message in place of the schema engine's. */
  message?: string;
  /** No generic fix (a near-miss rename, a move into `extensions`) is added after this one. */
  exclusive?: true;
}

/**
 * OPF 0.37 and 0.38: a key or value that was renamed (renamed-keys.ts). An old key fails the closed schema as an unknown property: the finding
 * says what it became, and the safe fix `rename-key` moves it (none when the new key is already there: the author removes one), writing the
 * new value where the rename maps values (0.38's `emphasis` and `design.contentBox` to `surface`; none for a value with no new form). An old short
 * `scriptGroup` value (`ea`, `cs`) fails the enum: the safe fix `rename-value` writes the long name; so does 0.39's numbering style `arabic` (`numbers`). A reference `link` that lacks its
 * scheme gets the fix `add-https`, which is not safe. `undefined` for any other finding.
 */
export function renamedKeyRepair(finding: Finding, document: unknown, options?: CatalogOptions): KeyRepair | undefined {
  const validation = finding.validation;
  if (!validation || (finding.ruleId !== "opf/schema" && finding.ruleId !== "opf/catalog-record")) return undefined;
  const segments = segmentsOf(finding.path);
  // FR-17: a slide takes align in its design; the slide's root keys hold no align (no move into extensions either).
  if (validation.keyword === "additionalProperties" && segments.length === 3 && segments[0] === "slides" && segments[2] === "align" && /^\d+$/u.test(segments[1] ?? "")) {
    const value = readAt(document, segments);
    const shown = typeof value === "string" ? value : "center";
    return {
      help: `A slide takes align in its design: "design": { "align": "${shown}" }.`,
      message: '"align" is not a slide key; a slide takes align in its design.',
      dropSuggestions: true,
      exclusive: true,
      fixes: [],
    };
  }
  if (validation.keyword === "additionalProperties") {
    const rename = renamedKeyAt(segments);
    if (!rename) return undefined;
    const parent = segments.slice(0, -1), owner = readAt(document, parent);
    if (!isRecord(owner) || !Object.hasOwn(owner, rename.from)) return undefined;
    const both = Object.hasOwn(owner, rename.to);
    const note = rename.note ? ` ${rename.note}` : "", since = renamedSince(rename);
    const old = owner[rename.from], value = rename.value ? rename.value(old, document, segments, options) : old;
    const help = both
      ? `OPF ${since} renamed "${rename.from}" to "${rename.to}".${note} This object has both: keep "${rename.to}" and remove "${rename.from}".`
      : value === undefined ? `OPF ${since} renamed "${rename.from}" to "${rename.to}".${note} ${JSON.stringify(old)} has no new form: write "${rename.to}" yourself.`
      : `OPF ${since} renamed "${rename.from}" to "${rename.to}".${note} It draws the same; the fix renames it.`;
    const operations: JsonPatchOperation[] = rename.value
      ? [{ op: "remove", path: finding.path }, { op: "add", path: pointerOf([...parent, rename.to]), value }]
      : [{ op: "move", from: finding.path, path: pointerOf([...parent, rename.to]) }];
    const fixes = both || value === undefined ? [] : [patch("rename-key", `Rename ${rename.from} to ${rename.to}${rename.value ? ` (${JSON.stringify(value)})` : ""}`, operations, true)];
    return { help, message: renamedKeyMessage(rename, both), dropSuggestions: true, exclusive: true, fixes };
  }
  // FR-17: align is logical (start, center, end). "left" and "right" are physical: in left-to-right text left is start and right is end,
  // so the fix writes that (safe); in a right-to-left slide they swap, and the fix (not safe) writes the other one for the author to confirm.
  if (validation.keyword === "enum" && segments.at(-1) === "align" && Array.isArray((validation.params as { allowedValues?: unknown }).allowedValues) && ((validation.params as { allowedValues: unknown[] }).allowedValues).includes("start")) {
    const old = readAt(document, segments);
    if (old !== "left" && old !== "right") return { help: `align takes the edge a paragraph starts on ("start"), "center" or the opposite edge ("end").`, fixes: [], message: `${typeof old === "string" ? `"${old}"` : "This"} is not an align value: use "start", "center" or "end".` };
    const logical = old === "left" ? "start" : "end";
    const slideIndex = segments[0] === "slides" && /^\d+$/u.test(segments[1] ?? "") ? Number(segments[1]) : undefined;
    const ltr = resolveSlideDirection(document, slideIndex) === "ltr";
    const written = ltr ? logical : logical === "start" ? "end" : "start";
    return {
      help: `align is logical: "start" is the edge a paragraph starts on and "end" the opposite edge, so "${old}" is "${logical}" in left-to-right text${ltr ? "; the fix writes it and the slide draws the same." : `. This slide reads right to left, where "${old}" is "${written}"; the fix writes "${written}" for you to confirm.`}`,
      message: `"${old}" is not an align value: use "${logical}" (${old} in left-to-right text).`,
      exclusive: true,
      fixes: [patch("logical-align", `Write ${written}`, [{ op: "replace", path: finding.path, value: written }], ltr)],
    };
  }
  if (validation.keyword === "enum" && segments.at(-1) === "scriptGroup") {
    const old = readAt(document, segments), long = renamedScriptGroupValue(old);
    if (long === undefined) return undefined;
    return {
      help: `OPF 0.37 writes the script groups of a font scheme "latin", "eastAsian" and "complexScript"; "${String(old)}" is "${long}". It draws the same.`,
      message: renamedValueMessage(String(old), long),
      exclusive: true,
      fixes: [patch("rename-value", `Write ${long}`, [{ op: "replace", path: finding.path, value: long }], true)],
    };
  }
  const numbered = segments.lastIndexOf("numbering");
  if (["enum", "anyOf", "oneOf"].includes(validation.keyword) && numbered !== -1 && numbered >= segments.length - 3) {
    // The style may sit in the numbering itself, in its object, or in one entry of an array; the finding's own place is rewritten, else the whole value.
    const { from, to } = RENAMED_NUMBERING_STYLE;
    const at = readAt(document, segments) === from ? segments : segments.slice(0, numbered + 1);
    const old = readAt(document, at), value = at.at(-1) === "style" ? to : renamedNumbering(old);
    if (value !== old) return {
      help: `OPF 0.39 writes the numbering style 1, 2, 3 as "${to}"; it was "${from}". It draws the same.`,
      message: renamedValueMessage(from, to, "0.39"),
      dropSuggestions: true,
      exclusive: true,
      fixes: [patch("rename-value", `Write ${to}`, [{ op: "replace", path: pointerOf(at), value }], true)],
    };
  }
  if (validation.keyword === "pattern" && segments.at(-1) === "link" && segments.at(-3) === "references") {
    const value = readAt(document, segments);
    if (typeof value !== "string" || !LOOKS_LIKE_HOST_AND_PATH.test(value)) return undefined;
    return {
      help: `A reference's link is an http or https address, a "mailto:" or a "tel:" link. "${value}" looks like an address without its scheme; "https://${value}" is a guess the author confirms, so the fix is not applied by default.`,
      exclusive: true,
      fixes: [patch("add-https", "Add https://", [{ op: "replace", path: finding.path, value: `https://${value}` }])],
    };
  }
  return undefined;
}

/** The design keys (B9) whose `false` ("off") is now `"none"`. */
const OFF_DESIGN_KEYS: readonly string[] = ["logo", "watermark", "header", "footer"];

/**
 * OPF 0.38 (cleanup B, B9): `false` no longer switches off a logo, watermark, header, footer or an image background's overlay; "none" does,
 * as everywhere else in OPF. Only these five keys took `false`.
 */
function offKeyRepair(document: unknown, found: readonly string[]): KeyRepair | undefined {
  // The union of the background forms fails at the background itself, so an image background's overlay is found from there.
  const background = found.at(-1) === "background" && found.at(-2) === "design" ? readAt(document, found) : undefined;
  const segments = isRecord(background) && background.type === "image" && background.overlay === false ? [...found, "overlay"] : found;
  const key = segments.at(-1) ?? "";
  if (readAt(document, segments) !== false) return undefined;
  const design = segments.at(-2) === "design" && OFF_DESIGN_KEYS.includes(key);
  const overlay = key === "overlay" && segments.at(-2) === "background" && segments.at(-3) === "design";
  if (!design && !overlay) return undefined;
  const name = design ? `design.${key}` : "the image background's overlay";
  return {
    help: `OPF 0.38 writes "off" as "none" everywhere: ${name} is "none", not false. It draws the same.`,
    message: `${name} is "none" when it is off, not false (OPF 0.38).`,
    exclusive: true,
    dropSuggestions: true,
    fixes: [patch("false-to-none", 'Write "none"', [{ op: "replace", path: pointerOf(segments), value: "none" }], true)],
  };
}

/** OPF 0.38 (cleanup B, B10): a chart's `dataLabels` true and false are the words "all" and "none". */
function dataLabelsRepair(document: unknown, segments: readonly string[]): KeyRepair | undefined {
  const value = readAt(document, segments);
  if (segments.at(-1) !== "dataLabels" || typeof value !== "boolean") return undefined;
  const word = value ? "all" : "none";
  return {
    help: `OPF 0.38 writes a chart's dataLabels as a word: "all" for true, "none" for false ("highlighted" labels the highlighted marks only). It draws the same.`,
    message: `dataLabels is "${word}" when it is ${value} (OPF 0.38).`,
    exclusive: true,
    dropSuggestions: true,
    fixes: [patch("boolean-to-word", `Write "${word}"`, [{ op: "replace", path: pointerOf(segments), value: word }], true)],
  };
}

export function removedKeyRepair(finding: Finding, document: unknown, options?: CatalogOptions): KeyRepair | undefined {
  // OPF 0.39: a text that still shows a speaker's job title by its old name.
  if (finding.ruleId === "opf/variable-unknown-builtin") {
    const old = readAt(document, segmentsOf(finding.path));
    const text = typeof old === "string" ? renameBuiltinTokens(old) : old;
    if (typeof text !== "string" || text === old || !/^speaker\.(?:[A-Za-z0-9_-]+\.)?title$/.test(finding.message.match(/^'([^']+)'/)?.[1] ?? "")) return undefined;
    return { help: 'OPF 0.39 renamed a speaker\'s "title" to "role", so a text shows it with {{speaker.role}}. It draws the same; the fix rewrites the text.', fixes: [patch("rename-variable", "Write speaker.role", [{ op: "replace", path: finding.path, value: text }], true)] };
  }
  const validation = finding.validation;
  if (!validation || (finding.ruleId !== "opf/schema" && finding.ruleId !== "opf/catalog-record")) return undefined;
  const renamed = renamedKeyRepair(finding, document, options);
  if (renamed) return renamed;
  const segments = segmentsOf(finding.path);
  const anchored = anchorRepair(finding, document, segments);
  if (anchored) return anchored;
  if (validation.keyword === "additionalProperties" && segments.length === 3 && segments[0] === "slides" && readAt(document, segments) !== undefined && nearestGridCell(segments[2]!) !== undefined) return cellKeyRepair(document, segments.slice(0, 2), segments[2]!, options);
  if (validation.keyword === "pattern" && finding.ruleId === "opf/schema" && segments.at(-1) === "datasource") {
    const repaired = datasourceStringRepair(finding, document, segments);
    if (repaired) return repaired;
  }
  if (validation.keyword === "additionalProperties" && finding.ruleId === "opf/schema" && segments.at(-1) === "source") {
    const repaired = sourceRepair(finding, document, segments);
    if (repaired) return repaired;
  }
  // OPF 0.38: a released flat title key (titleAlignment, titlePosition) in a deck, slide, theme or layout design moves into design.title.
  const flat = segments.at(-1) ?? "";
  if (validation.keyword === "additionalProperties" && segments.at(-2) === "design" && Object.hasOwn(FLAT_TITLE_KEYS, flat) && readAt(document, segments) !== undefined) {
    const value = readAt(document, segments), target = flatTitleTarget(flat, value)!;
    // Where a deck's or theme's value no longer reaches slides whose layout record sets the field, opf/design-precedence says so, and
    // `fix` keeps it (the key marks the deck as written for 0.37) before this move.
    return { help: flatTitleHelp(flat, value), exclusive: true, dropSuggestions: true, fixes: [patch("move-to-title", `Move to design.${target.object}.${target.field}`, flatTitleKeyOperations(document, segments), true)] };
  }
  // OPF 0.38 (cleanup B): a flat design key 0.37 shipped that moved into an object (listBullet: design.list.bullet).
  if (validation.keyword === "additionalProperties" && segments.at(-2) === "design" && Object.hasOwn(MOVED_DESIGN_KEYS, flat) && readAt(document, segments) !== undefined) {
    const [object, field] = MOVED_DESIGN_KEYS[flat]!;
    return {
      help: `OPF 0.38 moved design.${flat} into design.${object}.${field}; its values are unchanged. It draws the same; the fix moves it${isRecord(readAt(document, [...segments.slice(0, -1), object])) ? ` into the design.${object} already there` : ""}.`,
      message: `"${flat}" is now design.${object}.${field} (OPF 0.38).`,
      exclusive: true,
      dropSuggestions: true,
      fixes: [patch("move-into-object", `Move to design.${object}.${field}`, movedDesignKeyOperations(document, segments, object, field), true)],
    };
  }
  // OPF 0.38 (cleanup B): a code block's highlight list moved into highlight: { lines }.
  if (validation.keyword === "type" && segments.at(-1) === "highlight" && segments.at(-2) === "code" && Array.isArray(readAt(document, segments))) {
    return {
      help: "OPF 0.38 moved a code block's list of marked lines into highlight: { lines }; the lines are unchanged. It draws the same; the fix moves the list.",
      message: "A code block's highlight is now highlight: { lines } (OPF 0.38).",
      exclusive: true,
      dropSuggestions: true,
      fixes: [patch("wrap-in-object", "Move to highlight.lines", [{ op: "replace", path: pointerOf(segments), value: { lines: readAt(document, segments) } }], true)],
    };
  }
  // OPF 0.38 (cleanup B): the physical sides of a padding (a shape's or a table cell's) and of a cell's borders became logical.
  const sided = sidedKeyRepair(document, segments, validation.keyword, validation.params as Record<string, unknown>);
  if (sided) return sided;
  // OPF 0.38 (cleanup B): a key 0.37 wrote beside its partner moved into the partner's object form (FOLDED_KEYS).
  const folded = validation.keyword === "additionalProperties" ? foldedKeyRepair(document, segments) : undefined;
  if (folded) return folded;
  // OPF 0.38: design.titleSlide.title takes no position: the heading group's arrangement is design.title.position, on title slides too.
  const positionAt = flat === "position" ? segments : (validation.params as Record<string, unknown>)?.additionalProperty === "position" ? [...segments, "position"] : undefined;
  if (validation.keyword === "additionalProperties" && positionAt && positionAt.at(-2) === "title" && positionAt.at(-3) === "titleSlide" && positionAt.at(-4) === "design" && readAt(document, positionAt) !== undefined) {
    const designAt = positionAt.slice(0, -3), value = readAt(document, positionAt), title = readAt(document, [...designAt, "title"]);
    const free = !(isRecord(title) && title.position !== undefined);
    const operations: JsonPatchOperation[] = [{ op: "remove", path: pointerOf(positionAt) }, isRecord(title) ? { op: "add", path: pointerOf([...designAt, "title", "position"]), value } : { op: "add", path: pointerOf([...designAt, "title"]), value: { position: value } }];
    return {
      help: `design.titleSlide.title takes no position: write it at design.title.position, which arranges the heading group beside the body (start) or above it (top) on every slide, title slides included. For text alignment use align.`,
      message: "design.titleSlide.title takes no position; write it at design.title.position",
      exclusive: true,
      dropSuggestions: true,
      fixes: free ? [patch("move-to-title-position", "Move to design.title.position", operations, false, true)] : [],
    };
  }
  // OPF 0.38 (cleanup B, B9): `false` as "off" is "none" on design.logo, design.watermark, design.header, design.footer and an image background's overlay.
  const off = offKeyRepair(document, segments);
  if (off) return off;
  // OPF 0.38 (cleanup B, B10): chart.dataLabels true and false are "all" and "none".
  const labels = dataLabelsRepair(document, segments);
  if (labels) return labels;
  // OPF 0.38: a title region's boolean rule (0.37) moves into its record's design.title.rule ("above" for true).
  const ruleAt = segments.at(-1) === "rule" ? segments : (validation.params as Record<string, unknown>)?.additionalProperty === "rule" ? [...segments, "rule"] : undefined;
  if (ruleAt && ruleAt.at(-3) === "regions" && typeof readAt(document, ruleAt) === "boolean") {
    const recordAt = ruleAt.slice(0, ruleAt.indexOf("regions"));
    const on = readAt(document, ruleAt) === true;
    return {
      help: `OPF 0.38 moved the title region's rule into the record's design.title.rule: true is "above" (the short accent rule above the title, drawn where the headings are the slide's message, as before), false is no rule. "below", "none" and the object form { "position", "length", "thickness", "color", "gap" } are new.`,
      message: `the title region takes no rule since OPF 0.38; ${on ? 'write design.title.rule "above" in the record' : "remove it"}`,
      exclusive: true,
      dropSuggestions: true,
      fixes: [patch("move-to-title", on ? "Move to design.title.rule" : "Remove rule", regionRuleOperations(document, ruleAt, recordAt), true)],
    };
  }
  const inRegion = segments.at(-3) === "regions";
  if (validation.keyword === "additionalProperties" && inRegion && (segments.at(-1) === "sequence" || segments.at(-1) === "pyramidDirection")) {
    const parent = segments.slice(0, -1), region = readAt(document, parent), value = readAt(document, segments);
    if (!isRecord(region) || value === undefined) return undefined;
    const arrangement = region.arrangement;
    if (segments.at(-1) === "sequence") {
      const help = `OPF 0.35 replaced the region key sequence with arrangement: a region has one arrangement, a sequence ("steps" or "numbered") or a diagram. Write "arrangement": ${JSON.stringify(value)} in its place.`;
      if (arrangement !== undefined || (value !== "steps" && value !== "numbered")) return { help: `${help}${arrangement !== undefined ? ` This region also has "arrangement": ${JSON.stringify(arrangement)}; keep one of the two.` : ""}`, fixes: [] };
      return { help, fixes: [patch("use-arrangement", `Write arrangement ${value}`, [{ op: "move", from: finding.path, path: pointerOf([...parent, "arrangement"]) }], true)] };
    }
    const help = 'OPF 0.35 removed the region key pyramidDirection: "arrangement": "inverted-pyramid" draws the pyramid upside down (what "down" did), and "arrangement": "pyramid" draws it upright ("up", the default).';
    if (arrangement !== "pyramid") return { help, fixes: [] };
    if (value === "down") return { help, fixes: [patch("use-inverted-pyramid", "Write arrangement inverted-pyramid", [{ op: "remove", path: finding.path }, { op: "replace", path: pointerOf([...parent, "arrangement"]), value: "inverted-pyramid" }], true)] };
    if (value === "up") return { help, fixes: [patch("use-pyramid", "Keep arrangement pyramid (upright)", [{ op: "remove", path: finding.path }], true)] };
    return { help, fixes: [] };
  }
  if (validation.keyword === "enum" && inRegion && segments.at(-1) === "arrangement") {
    const value = readAt(document, segments), renamed = value === "flow" ? "process" : value === "vertical-flow" ? "vertical-process" : undefined;
    if (renamed === undefined) return undefined;
    return { help: `OPF 0.35 renamed the arrangement "${String(value)}" to "${renamed}", PowerPoint's name (${renamed === "process" ? "Basic Process" : "Vertical Process"}); it draws the same.`, fixes: [patch("rename-arrangement", `Write arrangement ${renamed}`, [{ op: "replace", path: finding.path, value: renamed }], true)] };
  }
  // An embedded record copied before OPF 0.34 (a host's stale copy of a built-in layout) can still say left or right, which 0.34 renamed.
  const alignment = segments.at(-1);
  if (validation.keyword === "enum" && finding.ruleId === "opf/catalog-record" && (segments.at(-2) === "design" || segments.at(-3) === "design") && (alignment === "align" || (alignment === "align" && segments.at(-3) === "design"))) {
    const value = readAt(document, segments), next = value === "left" ? "start" : value === "right" ? "end" : undefined;
    if (next === undefined) return undefined;
    return { help: `OPF 0.34 renamed the alignment "${String(value)}" to "${next}" (the start and end of the reading direction; the left and right edges of a left-to-right deck).`, fixes: [patch(`change-to:${next}`, `Change to ${next}`, [{ op: "replace", path: finding.path, value: next }], true)] };
  }
  if (validation.keyword === "enum" && inRegion && segments.at(-1) === "role" && readAt(document, segments) === "secondary") {
    return {
      help: 'OPF 0.35 removed the role "secondary" (bound after primary, before supporting): a region\'s role is "primary" (the default), "media" or "supporting". Write "supporting" for a region that takes what the primary regions leave, or "primary".',
      fixes: [patch("change-to:supporting", "Change to supporting", [{ op: "replace", path: finding.path, value: "supporting" }]), patch("change-to:primary", "Change to primary", [{ op: "replace", path: finding.path, value: "primary" }])],
    };
  }
  if (validation.keyword === "additionalProperties") {
    const name = segments.at(-1) ?? "";
    if (name === "listColumns" && segments.at(-3) === "regions" && readAt(document, segments) !== undefined) return { help: REMOVED_LIST_COLUMNS, fixes: [patch("remove:listColumns", "Delete listColumns", [{ op: "remove", path: finding.path }], true, listColumnsChangeDrawing(readAt(document, segments.slice(0, -1))))] };
    if (segments.at(-2) !== "design" || !Object.hasOwn(REMOVED_DESIGN_KEYS, name) || readAt(document, segments) === undefined) return guessedKeyRepair(finding, document);
    const marks = REMOVED_DESIGN_KEY_FIXES[name] ?? { safe: true, changesDrawing: () => true };
    return { help: REMOVED_DESIGN_KEYS[name]!, fixes: [patch(`remove:${name}`, `Delete design.${name}`, removedDesignKeyOperations(document, segments), marks.safe, marks.changesDrawing(segments))] };
  }
  if (validation.keyword === "pattern" && segments.at(-1) === "region" && segments.at(-3) === "blocks" && segments[0] === "slides" && segments.length === 5) {
    const typed = readAt(document, segments), near = typeof typed === "string" ? nearestGridCell(typed) : undefined;
    if (!near?.help) return undefined;
    return { help: `${JSON.stringify(typed)} is no cell of the slide's grid. ${near.help}`, fixes: near.cell ? [patch(`change-to:${near.cell}`, `Change to ${near.cell}`, [{ op: "replace", path: finding.path, value: near.cell }])] : [] };
  }
  if (validation.keyword === "enum" && segments.at(-1) === "flow" && segments.at(-3) === "regions" && readAt(document, segments) === "none") {
    const parent = segments.slice(0, -1), region = readAt(document, parent);
    const help = 'OPF 0.35 removed flow "none": a region of one block says "max": 1 (blocks no region had room for still join it), and its flow is "auto", "grid", "row" or "column".';
    if (!isRecord(region) || (region.max !== undefined && region.max !== 1)) return { help, fixes: [] };
    return { help, fixes: [patch("use-max-1", "Write max 1 (a region of one block)", [{ op: "remove", path: finding.path }, { op: "add", path: pointerOf([...parent, "max"]), value: 1 }], true)] };
  }
  // A key that was never OPF but sounds right (a slide's `list`, a metric's `value` beside `metric`): where its content goes.
  return guessedKeyRepair(finding, document);
}

/** The fields that make a slide hold root content: with any of them, a slide had no promoted regions to move. */
const ROOT_CONTENT = ["type", "text", "list", "bullets", "image", "video", "views", "embed", "chart", "table", "code", "metric", "quote", "timeline", "diagram", "shape", "path", "blocks"];

/**
 * OPF 0.35: the slide keys of `slide` that named a cell of its 3 x 3 grid through 0.34 (the promoted regions `start`, `top:start`, ...,
 * and a key written like one: `left`, `start:top`), each with the cell it names, in reading order of the cells (keys of one cell in
 * the slide's key order).
 */
export function removedCellKeys(slide: unknown): { key: string; cell: GridCell }[] {
  if (!isRecord(slide)) return [];
  const found = Object.keys(slide).flatMap((key) => { const cell = nearestGridCell(key)?.cell; return cell ? [{ key, cell }] : []; });
  const order = cellsInReadingOrder(found);
  return order.flatMap((cell) => found.filter((entry) => entry.cell === cell));
}

/**
 * OPF 0.35: the blocks a slide's removed cell keys become (`removedCellKeys`), in reading order of their cells: each key's payload,
 * unchanged, with `region` naming its cell (after its `id`, when it has one). On a slide with a layout the blocks name no cell, so they
 * bind to the layout's regions by kind. Undefined when the slide cannot move them as they are: it has no such key, a key holds no payload
 * object, or the slide also holds root content or blocks (0.34 rejected that mix). Only the slide's own keys move; the payloads, their
 * text and their nested blocks are copied as written.
 */
function cellKeysAsBlocks(slide: unknown, placed: boolean): { keys: string[]; blocks: Record<string, unknown>[] } | undefined {
  const keys = removedCellKeys(slide);
  if (!keys.length || !isRecord(slide) || ROOT_CONTENT.some((field) => slide[field] !== undefined) || keys.some(({ key }) => !isRecord(slide[key]))) return undefined;
  const blocks = keys.map(({ key, cell }) => {
    const { id, region: _ignored, ...rest } = slide[key] as Record<string, unknown>;
    return { ...(id !== undefined ? { id } : {}), ...(placed ? { region: cell } : {}), ...rest };
  });
  return { keys: keys.map(({ key }) => key), blocks };
}

function cellKeyRepair(document: unknown, slideSegments: string[], key: string, options?: CatalogOptions): { help: string; fixes: FindingFix[]; dropSuggestions: true } {
  const slide = readAt(document, slideSegments), near = nearestGridCell(key)!;
  const layout = isRecord(slide) && slide.layout !== undefined && (slide.layout !== "auto" || resolvesToValidRecord(document, "layouts", "auto", options));
  const example = near.cell ? `{ "region": "${near.cell}", ... }` : '{ "region": "top:start", ... }';
  const help = `OPF 0.35 removed the slide keys that placed content in the cells of a slide's 3 x 3 grid (the promoted regions): a block of the slide's blocks names its cell with "region", as ${example}. Blocks that name the same cell stack in it, and a slide places every block in a cell or none.`
    + (layout ? " This slide also has a layout, and a cell word names no region of a layout: the fix keeps the layout and moves each cell's content into a block without region, which binds to the layout's regions by kind, so the slide draws on its layout. To keep a grid of cells instead, remove layout and name the cells on the blocks." : "")
    + (near.help ? ` ${near.help}` : "");
  const moved = near.cell ? cellKeysAsBlocks(slide, !layout) : undefined;
  if (!moved) return { help, fixes: [], dropSuggestions: true };
  const operations: JsonPatchOperation[] = [...moved.keys.map((name) => ({ op: "remove" as const, path: pointerOf([...slideSegments, name]) })), { op: "add", path: pointerOf([...slideSegments, "blocks"]), value: moved.blocks }];
  return { help, fixes: [layout ? patch("cells-to-layout-blocks", "Move the regions into blocks of the layout", operations, true, true) : patch("cells-to-blocks", "Move the regions into blocks with region", operations, true)], dropSuggestions: true };
}
