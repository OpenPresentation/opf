// What Markdown and HTML have no words for, kept beside a slide: the slide as OPF wrote it, with a reference to the words, pictures and
// tables on the page in place of each value. A value the page still shows as it was written comes back exactly; an edited one comes back
// as edited. Internal module.
import { CONTENT_KEYS, type Obj, clone, isRecord, own, same } from "../convert/shared.js";

const WORDS = ["title", "subtitle", "notes"] as const;
/** A short print of a value, to see that a reader edited it. */
export function print(value: unknown): string {
  const text = JSON.stringify(value, (_, inner: unknown) => (isRecord(inner) ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1))) : inner)) ?? "";
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < text.length; i++) { a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0; b = (Math.imul(b, 31) + text.charCodeAt(i)) >>> 0; }
  return a.toString(36) + b.toString(36);
}
const contentOf = (value: Obj): Obj => Object.fromEntries([...CONTENT_KEYS, "numbering"].filter((key) => own(value, key)).map((key) => [key, value[key]]));

/** The blocks that hold the content of a slide, in the order the slide lists them. */
export function leavesOf(slide: Obj): { path: string; value: Obj }[] {
  const leaves: { path: string; value: Obj }[] = [];
  const visit = (value: Obj, path: string): void => {
    if (Object.keys(contentOf(value)).length) leaves.push({ path, value });
    if (Array.isArray(value.blocks)) for (const [index, block] of (value.blocks as unknown[]).entries()) if (isRecord(block)) visit(block, `${path}.blocks.${index}`);
  };
  visit(slide, "");
  return leaves;
}

/** What the slide keeps: `read` is what the page gives back, `order` the block that each leaf of the page stands for. */
export function keep(slide: Obj, read: Obj, order: readonly string[]): Obj | undefined {
  if (same(slide, read)) return undefined;
  const parts = keepParts(slide, read, order);
  return same(restore(read, parts), slide) ? parts : { whole: clone(slide), if: print(contentsOf(read)) };
}
function keepParts(slide: Obj, read: Obj, order: readonly string[]): Obj {
  const page = leavesOf(read), kept = clone(slide), leaves = leavesOf(slide), copies = new Map(leavesOf(kept).map((leaf) => [leaf.path, leaf.value]));
  if (page.length !== order.length) return { whole: kept, if: print(contentsOf(read)) };
  for (const { path, value } of leaves) {
    const at = order.indexOf(path), copy = copies.get(path)!;
    if (at < 0) continue;
    const before = contentOf(value), after = contentOf(page[at]!.value);
    for (const key of Object.keys(before)) delete copy[key];
    copy.$ = same(before, after) ? at : [at, print(after), before];
  }
  for (const key of WORDS) if (own(slide, key) && own(read, key)) { if (same(slide[key], read[key])) delete kept[key]; else kept[key] = { if: print(read[key]), was: slide[key] }; }
  return { slide: kept };
}
const contentsOf = (slide: Obj) => [WORDS.map((key) => slide[key] ?? null), leavesOf(slide).map(({ value }) => contentOf(value))];

/** The slide again: `read` is what the page says now, `kept` what `keep` gave. */
export function restore(read: Obj, kept: Obj): Obj {
  if (isRecord(kept.whole)) return kept.if === print(contentsOf(read)) ? clone(kept.whole) : read;
  if (!isRecord(kept.slide)) return read;
  const page = leavesOf(read), slide = clone(kept.slide), wanted = leavesWith(slide), used = new Set(wanted.map(({ at }) => at));
  const words = Object.fromEntries(WORDS.flatMap((key) => {
    const was = slide[key];
    delete slide[key];
    // The page never showed it, or somebody took it off the page.
    if (!own(read, key)) return was === undefined || isRecord(was) ? [] : [[key, was]];
    return [[key, isRecord(was) && was.if === print(read[key]) ? was.was : read[key]]];
  }));
  // Blocks came or went: the page's own arrangement counts, with the look of the slide.
  if (used.size !== page.length || page.some((_, at) => !used.has(at))) {
    const { blocks: _blocks, composition: _composition, layout: _layout, $: _at, ...look } = slide;
    return { ...look, ...read, ...(isRecord(look.design) ? { design: { ...read.design, ...look.design } } : {}) };
  }
  for (const { target, at, seen, was } of wanted) {
    const now = contentOf(page[at]!.value);
    delete target.$;
    Object.assign(target, seen !== undefined && seen === print(now) ? was : now);
  }
  return { ...words, ...slide };
}
function leavesWith(slide: Obj): { target: Obj; at: number; seen?: string; was?: Obj }[] {
  const found: { target: Obj; at: number; seen?: string; was?: Obj }[] = [];
  const visit = (value: Obj): void => {
    if (typeof value.$ === "number") found.push({ target: value, at: value.$ });
    else if (Array.isArray(value.$) && typeof value.$[0] === "number" && isRecord(value.$[2])) found.push({ target: value, at: value.$[0], seen: String(value.$[1]), was: value.$[2] });
    if (Array.isArray(value.blocks)) for (const block of value.blocks) if (isRecord(block)) visit(block);
  };
  visit(slide);
  return found;
}

/** Every slide as `restore` gives it, with links that follow a slide to the id it has back. */
export function restoreAll(read: readonly Obj[], kept: readonly (Obj | undefined)[]): Obj[] {
  const slides = read.map((slide, index) => (kept[index] ? restore(slide, kept[index]!) : slide)), moved = new Map<string, string | undefined>(read.flatMap((slide, index) => (typeof slide.id === "string" && slides[index]!.id !== slide.id ? [[`slide:${slide.id}`, slides[index]!.id as string | undefined] as const] : [])));
  if (!moved.size) return slides;
  const known = new Set<string>(slides.map((slide) => `slide:${String(slide.id)}`));
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!isRecord(value)) return;
    if (typeof value.link === "string" && !known.has(value.link) && moved.get(value.link)) value.link = `slide:${moved.get(value.link)}`;
    Object.values(value).forEach(visit);
  };
  visit(slides);
  return slides;
}
