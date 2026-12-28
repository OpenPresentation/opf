// Embedded files and where a document keeps them (OPF 0.39): a picture written into the document as a data URI belongs in the
// `assets` registry, and `assets` is the last key of the file, so the slides are what a person or a tool reads first. The check
// (`opf/embedded-data-inline`, `opf/assets-not-last`), its fixes, the PowerPoint and ODP import and the editor's uploads all use this module.
import type { JsonPatchOperation } from "./generated/types/finding.js";
import { assetsAreLast, assetsLast } from "./format.js";
import { applyPatch, formatPointer, parsePointer } from "./patch.js";
import { schemaFields } from "./schema-fields.js";

type Rec = Record<string, unknown>;
const isRecord = (value: unknown): value is Rec => value !== null && typeof value === "object" && !Array.isArray(value);

/** The longest data URI, in characters, that may stay where it is used: a short line of an icon-sized picture is still readable. */
export const EMBEDDED_DATA_LIMIT = 1000;

/** One file written into the document as a data URI outside `assets`. */
export interface EmbeddedData {
  /** JSON Pointer of the source string. */
  path: string;
  /** Its length in characters. */
  length: number;
}

// The registries hold files on purpose: `assets` is where data belongs, and the others follow the slides.
const REGISTRIES: ReadonlySet<string> = new Set(["assets", "icons", "datasources", "catalogs", "extensions"]);

/** The long data URIs of the document outside the registries, in document order, before the schema is asked what they are. */
function longData(document: unknown): Map<string, string> {
  const found = new Map<string, string>();
  // A stack, not recursion: `extensions` below a slide may nest deeper than the call stack. `parent` guards against a cycle.
  interface Entry { value: unknown; key: string | number; parent?: Entry }
  const inside = (value: unknown, entry: Entry | undefined): boolean => {
    for (let above = entry; above; above = above.parent) if (above.value === value) return true;
    return false;
  };
  const stack: Entry[] = [{ value: document, key: "" }];
  for (let entry = stack.pop(); entry; entry = stack.pop()) {
    const { value } = entry;
    if (typeof value === "string") {
      if (value.length <= EMBEDDED_DATA_LIMIT || !/^data:/i.test(value)) continue;
      const path: (string | number)[] = [];
      for (let at: Entry | undefined = entry; at?.parent; at = at.parent) path.unshift(at.key);
      found.set(formatPointer(path), value);
    } else if (value !== null && typeof value === "object" && !inside(value, entry.parent)) {
      for (const [key, item] of Object.entries(value).reverse()) {
        if (typeof item === "string" ? item.length > EMBEDDED_DATA_LIMIT : item !== null && typeof item === "object") {
          if (entry.parent || !REGISTRIES.has(key)) stack.push({ value: item, key: Array.isArray(value) ? Number(key) : key, parent: entry });
        }
      }
    }
  }
  return found;
}

/** Those of them that stand where an `asset:<id>` reference may stand: the walk of the schema runs only when there is long data at all. */
function embeddedSources(document: unknown): { path: string; value: string }[] {
  const found = longData(document);
  if (!found.size) return [];
  const values = new Set(found.values());
  const accepted = new Set(schemaFields(document, (text) => values.has(text)).filter((field) => field.assetReference).map((field) => field.path));
  return [...found].filter(([path]) => accepted.has(path)).map(([path, value]) => ({ path, value }));
}

/** The data URIs over `EMBEDDED_DATA_LIMIT` characters that sit outside `assets`, in document order. */
export function embeddedData(document: unknown): EmbeddedData[] {
  return embeddedSources(document).map(({ path, value }) => ({ path, length: value.length }));
}

/** The operations that make `assets` the last key. A key's place changes only when it leaves the object, so it moves out and back. */
export function assetsLastPatch(document: unknown): JsonPatchOperation[] {
  let aside = "assets-moving";
  while (isRecord(document) && Object.hasOwn(document, aside)) aside += "-";
  return [{ op: "move", from: "/assets", path: `/${aside}` }, { op: "move", from: `/${aside}`, path: "/assets" }];
}

const FILLER = /^(?:a|an|the|of|with|on|in|at|from|to|and|by|over|under|across|along)$/;
const words = (text: unknown): string => (typeof text === "string" ? text : "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter((word) => word && !FILLER.test(word)).slice(0, 3).join("-");
const ROLES: readonly (readonly [RegExp, string])[] = [[/\/logo(?:\/|$)/, "logo"], [/\/background(?:\/|$)/, "background"], [/\/watermark(?:\/|$)/, "watermark"], [/\/photo(?:\/|$)/, "photo"], [/\/video(?:\/|$)/, "clip"], [/\/icon(?:\/|$)/, "icon"]];

/** A name for the file at `path`: the first words of its description, else what it is used for (`logo`, `background`), else `picture`. */
function nameOf(document: unknown, tokens: readonly string[], path: string): string {
  let holder: unknown = document;
  for (const token of tokens.slice(0, -1)) holder = Array.isArray(holder) ? holder[Number(token)] : isRecord(holder) ? holder[token] : undefined;
  const described = tokens.at(-1) === "src" && isRecord(holder) ? words(holder.alt) || words(holder.title) : "";
  return described || (ROLES.find(([pattern]) => pattern.test(path))?.[1] ?? "picture");
}

export interface MoveToAssetsOptions {
  /** Move only the data at these JSON Pointers (default: all of it). */
  only?: readonly string[];
  /** Leave `assets` where the document has it (an editor keeps the author's order). Default false: `assets` ends up last. */
  keepOrder?: boolean;
  /** Make the id of a file that is new in `assets` from its name (`logo`, `picture`); `taken` holds the ids in use. Default: the name, with a number when it is taken. */
  newId?: (name: string, taken: ReadonlySet<string>) => string;
}

/**
 * The JSON Patch that moves embedded data into `assets` and leaves an `asset:<id>` reference in its place, with `assets` last. The same
 * file is stored once, and a file the registry already holds is referenced. The data is copied by the patch itself (`copy`), so the patch
 * stays small. Empty when there is nothing to move. Nothing about the drawing changes.
 */
export function moveToAssetsPatch(document: unknown, options: MoveToAssetsOptions = {}): JsonPatchOperation[] {
  if (!isRecord(document)) return [];
  const wanted = options.only === undefined ? undefined : new Set(options.only);
  const found = embeddedSources(document).filter(({ path }) => !wanted || wanted.has(path));
  if (!found.length) return [];
  const registry = isRecord(document.assets) ? document.assets : undefined;
  const taken = new Set(Object.keys(registry ?? {}));
  const holders = new Map<string, string>();
  for (const [id, asset] of Object.entries(registry ?? {})) {
    const src = isRecord(asset) ? asset.src : asset;
    if (typeof src === "string" && !holders.has(src)) holders.set(src, id);
  }
  const patch: JsonPatchOperation[] = registry ? [] : [{ op: "add", path: "/assets", value: {} }];
  for (const { path, value } of found) {
    let id = holders.get(value);
    if (id === undefined) {
      const base = nameOf(document, parsePointer(path), path);
      id = options.newId?.(base, taken) ?? (base === "picture" ? "picture-1" : base);
      for (let number = 2; taken.has(id); number++) id = `${base}-${number}`;
      taken.add(id);
      holders.set(value, id);
      const entry = formatPointer(["assets", id]);
      patch.push({ op: "add", path: entry, value: {} }, { op: "copy", from: path, path: `${entry}/src` });
    }
    patch.push({ op: "replace", path, value: `asset:${id}` });
  }
  return registry && !options.keepOrder && !assetsAreLast(document) ? [...patch, ...assetsLastPatch(document)] : patch;
}

/**
 * The document as a file should be written for people: embedded data in `assets` (see `moveToAssetsPatch`) and `assets` last. The importers
 * return their decks through it. The input is not changed; it is returned as it is when there is nothing to do.
 */
export function readableDocument<T>(document: T): T {
  const patch = moveToAssetsPatch(document);
  return assetsLast(patch.length ? (applyPatch(document, patch) as T) : document);
}
