/**
 * Keys an author or an assistant writes because they sound right, and where OPF keeps that content instead: `list` on a slide is
 * `items`, a metric's `value` goes inside `metric`, a layout region's name is a block's `region`. They were never OPF keys, so they are
 * neither renames (renamed-keys.ts) nor typos (a near name): without this the finding could only say "review it".
 *
 * The finding says where the content goes and, where the move is unambiguous, offers a fix that keeps every authored value. The fixes
 * are not `safe`: the document never validated, so nothing says how it was meant to draw. Internal module: removedKeyRepair asks it last.
 */
import type { Finding, FindingFix, JsonPatchOperation } from "./generated/types/finding.js";
import { isRecord, pointerOf, readAt, segmentsOf } from "./finding-text-util.js";

export interface GuessedKeyRepair {
  help: string;
  fixes: FindingFix[];
}

/** Names of a slide's list, all of them `items`. */
const LIST_KEYS = new Set(["list", "listItems", "bulletPoints", "bulletList", "points"]);
/** Names of the speaker notes. */
const NOTES_KEYS = new Set(["speakerNotes", "speaker_notes", "presenterNotes"]);
/** Names of a slide's body: those that are region names of the default layouts keep the name as the block's `region`. */
const REGION_KEYS = new Set(["body", "lead", "aside", "media", "first", "second", "third"]);
const CONTENT_KEYS = new Set([...REGION_KEYS, "content", "contents", "elements", "components"]);
/** Design keys written beside `design` instead of inside it, on the deck or a slide. */
const DECK_DESIGN_KEYS = new Set(["theme", "colorScheme", "fontScheme", "background"]);
const SLIDE_DESIGN_KEYS = new Set(["background", "variant"]);
/** The fields of a metric, written on the block instead of inside `metric`. */
const METRIC_KEYS = ["value", "unit", "label", "description", "delta", "trend", "sentiment", "format"];
/** A slide's own payload: a slide holds one payload or a list of blocks, so with one of these there is no single move into `blocks`. */
const PAYLOAD_KEYS = ["text", "items", "bullets", "image", "video", "views", "embed", "chart", "table", "code", "metric", "quote", "timeline", "diagram"];

const fix = (id: string, title: string, operations: JsonPatchOperation[]): FindingFix[] => [{ id, title, kind: "patch", safe: false, patch: operations }];
const move = (parent: readonly string[], from: string, ...to: string[]): JsonPatchOperation => ({ op: "move", from: pointerOf([...parent, from]), path: pointerOf([...parent, ...to]) });
const quoted = (names: readonly string[]) => {
  const all = names.map((name) => JSON.stringify(name));
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
};

/** The blocks a guessed content key holds, or undefined when its value has no one reading. */
function blocksOf(value: unknown, region: string | undefined): Record<string, unknown>[] | undefined {
  const pin = region === undefined ? {} : { region };
  if (typeof value === "string") return [{ ...pin, text: value }];
  if (isRecord(value)) return [{ ...pin, ...value }];
  if (!Array.isArray(value) || value.length === 0) return undefined;
  if (value.every((entry) => typeof entry === "string")) return [{ ...pin, items: value }];
  return value.every(isRecord) ? value.map((entry) => ({ ...pin, ...(entry as Record<string, unknown>) })) : undefined;
}

function contentRepair(slide: Record<string, unknown>, at: readonly string[], key: string): GuessedKeyRepair {
  const pinned = typeof slide.layout === "string";
  const regionOf = (name: string) => (pinned && REGION_KEYS.has(name) ? name : undefined);
  const region = regionOf(key);
  const help = region
    ? `Put this content in the slide's "blocks" and name the region on the block: "blocks": [{ "region": ${JSON.stringify(region)}, ... }].`
    : `Put this content in the slide's "blocks", a list with one entry for each text, list, chart, picture or metric. A slide with one thing on it can hold it directly, as "text", "items", "chart", "table", "image" or "metric".`;
  // Every guessed content key of the slide moves together, in source order: one move alone would leave the others as errors.
  const keys = Object.keys(slide).filter((name) => CONTENT_KEYS.has(name));
  const moved = keys.map((name) => blocksOf(slide[name], regionOf(name)));
  if (moved.some((blocks) => blocks === undefined) || PAYLOAD_KEYS.some((name) => slide[name] !== undefined) || (slide.blocks !== undefined && !Array.isArray(slide.blocks))) return { help, fixes: [] };
  const blocks = [...((slide.blocks as unknown[] | undefined) ?? []), ...moved.flatMap((entry) => entry!)];
  return {
    help,
    fixes: fix("move-to-blocks", `Move ${keys.join(", ")} into blocks`, [
      ...keys.map((name): JsonPatchOperation => ({ op: "remove", path: pointerOf([...at, name]) })),
      { op: slide.blocks === undefined ? "add" : "replace", path: pointerOf([...at, "blocks"]), value: blocks },
    ]),
  };
}

function designRepair(owner: Record<string, unknown>, at: readonly string[], key: string): GuessedKeyRepair {
  const help = `Write ${JSON.stringify(key)} inside "design": "design": { ${JSON.stringify(key)}: ... }.`;
  if (owner.design === undefined) return { help, fixes: fix("move-into-design", `Move ${key} into design`, [{ op: "add", path: pointerOf([...at, "design"]), value: {} }, move(at, key, "design", key)]) };
  return { help, fixes: isRecord(owner.design) && !Object.hasOwn(owner.design, key) ? fix("move-into-design", `Move ${key} into design`, [move(at, key, "design", key)]) : [] };
}

function renameRepair(owner: Record<string, unknown>, at: readonly string[], key: string, target: string, help: string, fits: boolean): GuessedKeyRepair {
  return { help, fixes: fits && !Object.hasOwn(owner, target) ? fix(`rename-to:${target}`, `Rename to ${target}`, [move(at, key, target)]) : [] };
}

const arrangeRepair = (owner: Record<string, unknown>, at: readonly string[]): GuessedKeyRepair =>
  renameRepair(owner, at, "arrange", "composition", `Write "composition" for how blocks are arranged: "composition": { "mode": "grid", "columns": 2 }.`, isRecord(owner.arrange));

/** A metric's fields written on its block: `{ "type": "metric", "value": 42, "label": "Orders" }`. */
function metricRepair(block: Record<string, unknown>, at: readonly string[]): GuessedKeyRepair | undefined {
  const loose = METRIC_KEYS.filter((name) => Object.hasOwn(block, name));
  if (!loose.length || (block.type !== undefined && block.type !== "metric") || (block.type === undefined && !isRecord(block.metric) && !loose.includes("value"))) return undefined;
  const help = `Write ${quoted(loose)} inside "metric": "metric": { ${loose.map((name) => `${JSON.stringify(name)}: ...`).join(", ")} }.`;
  const metric = block.metric;
  if (metric !== undefined && (!isRecord(metric) || loose.some((name) => Object.hasOwn(metric, name)))) return { help, fixes: [] };
  if (metric === undefined && !loose.includes("value")) return { help, fixes: [] };
  return {
    help,
    fixes: fix("move-into-metric", `Move ${loose.join(", ")} into metric`, [
      ...(metric === undefined ? [{ op: "add", path: pointerOf([...at, "metric"]), value: {} } as JsonPatchOperation] : []),
      ...loose.map((name) => move(at, name, "metric", name)),
    ]),
  };
}

/** Whether `segments` is a block: an entry of a slide's `blocks`, or of a group's. */
const isBlock = (segments: readonly string[]) => segments.length >= 4 && segments.length % 2 === 0 && segments[0] === "slides" && segments.every((part, index) => index < 2 || (index % 2 === 0 ? part === "blocks" : /^\d+$/.test(part)));

/** Where the content of a guessed key goes, for a `opf/schema` finding; undefined when the key is not one. */
export function guessedKeyRepair(finding: Finding, document: unknown): GuessedKeyRepair | undefined {
  const validation = finding.validation;
  if (finding.ruleId !== "opf/schema" || !validation || finding.suggestions?.length) return undefined;
  const segments = segmentsOf(finding.path);
  // The same mistake also reports the missing `metric`, once by the schema and once by the payload check.
  if (validation.keyword === "required" || validation.keyword === "opf") {
    const block = readAt(document, segments);
    const missing = validation.keyword === "opf" || (validation.params as Record<string, unknown>).missingProperty === "metric";
    return missing && isBlock(segments) && isRecord(block) && block.type === "metric" && block.metric === undefined ? metricRepair(block, segments) : undefined;
  }
  if (validation.keyword !== "additionalProperties" || segments.length === 0) return undefined;
  const at = segments.slice(0, -1), key = segments.at(-1)!, owner = readAt(document, at);
  if (!isRecord(owner) || !Object.hasOwn(owner, key)) return undefined;
  if (at.length === 0) {
    if (key === "title") return renameRepair(owner, at, key, "name", `Write the deck's own title as "name"; "title" belongs to a slide.`, typeof owner[key] === "string");
    if (key === "sources") return renameRepair(owner, at, key, "references", `List what the texts cite in "references"; where a chart's data comes from is "datasources".`, Array.isArray(owner[key]));
    if (key === "tag") return renameRepair(owner, at, key, "keywords", `Write the deck's search words as "keywords", a list; "tag" is the words over a slide's title.`, Array.isArray(owner[key]));
    return DECK_DESIGN_KEYS.has(key) ? designRepair(owner, at, key) : undefined;
  }
  if (at.length === 2 && at[0] === "slides") {
    if (LIST_KEYS.has(key)) return renameRepair(owner, at, key, "items", `Write "items" for a list on a slide: "items": ["First point", "Second point"].`, Array.isArray(owner[key]));
    if (NOTES_KEYS.has(key)) return renameRepair(owner, at, key, "notes", `Write "notes" for a slide's speaker notes.`, typeof owner[key] === "string");
    if (SLIDE_DESIGN_KEYS.has(key)) return designRepair(owner, at, key);
    if (key === "arrange") return arrangeRepair(owner, at);
    if (key === "step") return renameRepair(owner, at, key, "beat", `Write "beat" for the part of the narrative a slide tells.`, typeof owner[key] === "string");
    return CONTENT_KEYS.has(key) ? contentRepair(owner, at, key) : undefined;
  }
  if (!isBlock(at)) return undefined;
  if (LIST_KEYS.has(key)) return renameRepair(owner, at, key, "items", `Write "items" for a block's list: "items": ["First point", "Second point"].`, Array.isArray(owner[key]));
  if (key === "arrange") return arrangeRepair(owner, at);
  // Only a block of the slide itself goes in a region; a block inside a group takes its place there.
  if (key === "position" && at.length === 4) return renameRepair(owner, at, key, "region", `Write "region" for where a block goes on the slide: a cell such as "end" or "top:start", or a region of the slide's layout.`, typeof owner[key] === "string");
  return METRIC_KEYS.includes(key) ? metricRepair(owner, at) : undefined;
}
