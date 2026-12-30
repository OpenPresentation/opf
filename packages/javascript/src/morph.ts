/**
 * Morph (`design.transition: "morph"`): the parts of a slide that glide on from the slide before instead of fading. PowerPoint pairs objects by
 * name, so every engine asks here which parts are the same one: the PowerPoint export names them, the players and a recording move them.
 */
import { type CatalogOptions } from "./catalog-refs.js";
import { MAX_COMPOSITION_DEPTH } from "./composition.js";
import { slideTransition } from "./playback.js";

type Rec = Record<string, unknown>;
const isRecord = (value: unknown): value is Rec => value !== null && typeof value === "object" && !Array.isArray(value);

/** A part of a slide that is also on a neighboring slide: its dot path (`slides.1.blocks.0`) and a key the two share, unique in the deck. */
export interface MorphPart { path: string; key: string }

const CONTENT = ["text", "list", "bullets", "image", "shape", "video", "embed", "chart", "table", "code", "metric", "quote", "timeline", "diagram", "math"] as const;
/** What says where a part stands or when it comes, not what it is. */
const PLACE = new Set(["id", "type", "at", "x", "y", "width", "height", "rotate", "reveal", "design", "group", "layer", "area", "locked"]);

interface Part { path: string; kind: string; same: string; head: string | undefined }

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (isRecord(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}
const words = (value: unknown): string => (typeof value === "string" ? value : Array.isArray(value) ? value.map(words).join("") : isRecord(value) ? words(value.text) : "").trim();

/** What a part goes by when its content differs: a list's first point, a number's label, a picture's file, a shape's name and words. */
function headOf(kind: string, value: unknown): string | undefined {
  const own = isRecord(value) ? value : {};
  if (kind === "list" || kind === "bullets") return Array.isArray(value) && value.length ? words(value[0]) || undefined : undefined;
  if (kind === "metric") return words(own.label) || undefined;
  if (kind === "image" || kind === "video") return typeof value === "string" ? value : typeof own.src === "string" ? own.src : undefined;
  if (kind === "shape") return stable(typeof value === "string" ? value : own.name);
  return undefined;
}

function partsOf(slide: Rec, base: string): Part[] {
  const parts: Part[] = [];
  const add = (path: string, kind: string, content: unknown, value: unknown, text?: unknown) => {
    const head = headOf(kind, value);
    parts.push({ path, kind, same: stable(content), head: head === undefined ? undefined : `${head}|${words(text)}` });
  };
  for (const key of ["title", "subtitle"] as const) if (words(slide[key])) add(`${base}.${key}`, key, slide[key], undefined);
  for (const key of CONTENT) if (slide[key] !== undefined) add(`${base}.${key}`, key, slide[key], slide[key]);
  const block = (value: unknown, path: string, depth: number) => {
    if (!isRecord(value)) return;
    if (Array.isArray(value.blocks) && depth < MAX_COMPOSITION_DEPTH) { value.blocks.forEach((child, index) => { block(child, `${path}.blocks.${index}`, depth + 1); }); return; }
    const kind = CONTENT.find((key) => key !== "text" && value[key] !== undefined) ?? "text";
    if (value[kind] !== undefined) add(path, kind, Object.fromEntries(Object.entries(value).filter(([key]) => !PLACE.has(key))), value[kind], kind === "text" ? undefined : value.text);
  };
  if (Array.isArray(slide.blocks)) slide.blocks.forEach((child, index) => { block(child, `${base}.blocks.${index}`, 0); });
  if (Array.isArray(slide.shapes)) slide.shapes.forEach((entry, index) => {
    if (isRecord(entry) && entry.connector === undefined) add(`${base}.shapes.${index}`, "overlay", Object.fromEntries(Object.entries(entry).filter(([key]) => !PLACE.has(key))), undefined);
  });
  return parts;
}

/** Kinds of which a slide often has one, so the only one on both slides is the same one with new content. */
const SINGLE = new Set(["title", "subtitle", "chart", "table", "diagram", "metric", "timeline"]);

/** The pairs of two slides: first the parts with the same content, then those that go by the same name, then the only ones of their kind. Each part is used once. */
function pairsOf(before: readonly Part[], after: readonly Part[]): [string, string][] {
  const pairs: [string, string][] = [], used = new Set<Part>();
  const match = (alike: (a: Part, b: Part) => boolean) => {
    for (const next of after) {
      if (used.has(next)) continue;
      const last = before.find((part) => !used.has(part) && part.kind === next.kind && alike(part, next));
      if (last) { used.add(last); used.add(next); pairs.push([last.path, next.path]); }
    }
  };
  const single = (parts: readonly Part[], kind: string) => parts.filter((part) => part.kind === kind).length === 1;
  match((a, b) => a.same === b.same);
  match((a, b) => a.head !== undefined && a.head === b.head);
  match((a) => SINGLE.has(a.kind) && single(before, a.kind) && single(after, a.kind));
  return pairs;
}

/**
 * The parts of a slide that glide on from the slide before (when this slide arrives with a morph) or on to the next one (when that does), with
 * the key the parts of a pair share. Hidden slides are skipped. Empty for a slide with no morph beside it.
 */
export function slideMorph(presentation: unknown, index: number, options: CatalogOptions = {}): MorphPart[] {
  const slides = isRecord(presentation) && Array.isArray(presentation.slides) ? presentation.slides : [];
  const shown = slides.flatMap((slide, at) => (isRecord(slide) && slide.hidden !== true ? [at] : [])), own = shown.indexOf(index);
  if (own < 0) return [];
  const arrives = (place: number) => place > 0 && place < shown.length && slideTransition(presentation, shown[place]!, options).type === "morph";
  if (!arrives(own) && !arrives(own + 1)) return [];
  let start = own;
  while (arrives(start)) start -= 1;
  const partsAt = (place: number) => partsOf(slides[shown[place]!] as Rec, `slides.${shown[place]}`);
  let keys = new Map<string, string>(), parts = partsAt(start);
  for (let place = start; ; place += 1) {
    const next = arrives(place + 1) ? partsAt(place + 1) : [], ahead = new Map<string, string>();
    for (const [from, to] of pairsOf(parts, next)) {
      if (!keys.has(from)) keys.set(from, `${shown[place]! + 1}-${parts.findIndex((part) => part.path === from) + 1}`);
      ahead.set(to, keys.get(from)!);
    }
    if (place === own) return [...keys].map(([path, key]) => ({ path, key }));
    keys = ahead;
    parts = next;
  }
}

/** The key of a drawn part: that of the closest part it belongs to. */
export function morphKey(parts: readonly MorphPart[], path: string): string | undefined {
  return parts.find((part) => path === part.path || path.startsWith(`${part.path}.`))?.key;
}
