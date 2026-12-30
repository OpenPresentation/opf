/**
 * Playback (opf#1865): views that share one frame, clips, and when and how slides change. Every engine reads the authored values
 * here, so the player, the exporters and a recording agree on what is shown and for how long. Nothing here plays or fetches a file.
 */
import { OPFApiError } from "./api-errors.js";
import { type CatalogOptions, resolveReference } from "./catalog-refs.js";
import { visitContentPayloads } from "./content-walk.js";
import { slideTheme } from "./title-keys.js";

type Rec = Record<string, unknown>;
const isRecord = (value: unknown): value is Rec => value !== null && typeof value === "object" && !Array.isArray(value);
const rec = (value: unknown): Rec => (isRecord(value) ? value : {});
const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

export const VIEW_KINDS = ["image", "video", "diagram"] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];
/** One view as authored: its label, its kind and that kind's value. */
export interface ViewEntry { label: string; kind: ViewKind; value: unknown; index: number }

/** The views of a slide or block, in order; empty when it has none. An entry the schema rejects is left out. */
export function viewsOf(payload: unknown): ViewEntry[] {
  const views = rec(payload).views;
  if (!Array.isArray(views)) return [];
  return views.flatMap((view, index) => {
    const own = rec(view), kind = VIEW_KINDS.find((key) => own[key] !== undefined);
    return kind && typeof own.label === "string" ? [{ label: own.label, kind, value: own[kind], index }] : [];
  });
}

/** The payload with its `views` replaced by one view's content: the one labelled `view`, else the first. */
function showView(payload: Rec, view: string | undefined): { payload: Rec; shown?: ViewEntry } {
  const entries = viewsOf(payload), shown = entries.find((entry) => entry.label === view) ?? entries[0];
  if (!shown) return { payload };
  const out: Rec = {};
  for (const [key, value] of Object.entries(payload)) {
    if (key === "views") out[shown.kind] = shown.value;
    // `type: "views"` names the authored kind; the shown content infers its own.
    else if (!(key === "type" && value === "views") && key !== shown.kind) out[key] = value;
  }
  return { payload: out, shown };
}

/** One slide with every `views` replaced by the view shown, and the map from its paths to the authored ones. Undefined when it has no views. */
export function slideWithViews(slide: unknown, base: string, view?: string): { slide: Rec; path: (value: string) => string } | undefined {
  if (!isRecord(slide)) return undefined;
  const moved: [from: string, to: string][] = [];
  const walk = (payload: Rec, at: string, depth: number): Rec => {
    const { payload: own, shown } = showView(payload, view);
    if (shown) moved.push([`${at}.${shown.kind}`, `${at}.views.${shown.index}.${shown.kind}`]);
    if (!Array.isArray(own.blocks) || depth > 32) return own;
    const blocks = own.blocks.map((block, index) => (isRecord(block) ? walk(block, `${at}.blocks.${index}`, depth + 1) : block));
    return blocks.some((block, index) => block !== (own.blocks as unknown[])[index]) ? { ...own, blocks } : own;
  };
  const result = walk(slide, base, 0);
  if (!moved.length) return undefined;
  const path = (value: string) => {
    const hit = moved.find(([from]) => value === from || value.startsWith(`${from}.`));
    return hit ? hit[1] + value.slice(hit[0].length) : value;
  };
  return { slide: result, path };
}

export interface SelectViewsOptions {
  /** The label of the view to show. A slide without that label shows its first view. Absent: every slide shows its first view. */
  view?: string;
}

/**
 * The presentation with each `views` replaced by the content of one view, for an output that shows a single view (PDF, PNG, PowerPoint).
 * A presentation without views is returned as it is. Throws `OPFApiError` `invalid-option` for a label no slide has.
 */
export function selectViews<T>(presentation: T, options: SelectViewsOptions = {}): T {
  const deck: unknown = presentation, { view } = options;
  if (!isRecord(deck) || !Array.isArray(deck.slides)) return presentation;
  if (view !== undefined) {
    const labels = new Set<string>();
    for (const slide of deck.slides) for (const payload of payloadsOf(slide)) for (const entry of viewsOf(payload)) labels.add(entry.label);
    if (!labels.has(view)) throw new OPFApiError(`No slide has a view labelled ${JSON.stringify(view)}${labels.size ? ` (the labels are ${[...labels].map((label) => JSON.stringify(label)).join(", ")})` : ""}.`, "invalid-option");
  }
  let changed = false;
  const slides = deck.slides.map((slide, index) => {
    const own = slideWithViews(slide, `slides.${index}`, view);
    if (!own) return slide;
    changed = true;
    return own.slide;
  });
  return changed ? ({ ...deck, slides } as T) : presentation;
}

/** The slide root, then its blocks in source order. */
function payloadsOf(slide: unknown): Rec[] {
  if (!isRecord(slide)) return [];
  const out = [slide];
  visitContentPayloads(slide, "", (payload) => out.push(payload));
  return out;
}

/** A clip as authored in object form (a string is `{ src }`), with its defaults filled in. */
export interface ClipValue {
  src: string;
  title?: string;
  alt?: string;
  mediaType?: string;
  preview?: string;
  captions?: unknown;
  play: "auto" | "click";
  trim?: { from?: number; to?: number };
  speed: number;
  loop: boolean;
  muted: boolean;
}

/** The object form of a `video` value, or undefined when it is neither a source nor an object with one. */
export function clipValue(value: unknown): ClipValue | undefined {
  const own = typeof value === "string" ? { src: value } : rec(value);
  if (typeof own.src !== "string") return undefined;
  const text = (key: string) => (typeof (own as Rec)[key] === "string" ? { [key]: (own as Rec)[key] as string } : {});
  const trim = rec((own as Rec).trim), from = typeof trim.from === "number" ? trim.from : undefined, to = typeof trim.to === "number" ? trim.to : undefined;
  return {
    src: own.src, ...text("title"), ...text("alt"), ...text("mediaType"), ...text("preview"),
    ...((own as Rec).captions !== undefined ? { captions: (own as Rec).captions } : {}),
    play: (own as Rec).play === "click" ? "click" : "auto",
    ...(from !== undefined || to !== undefined ? { trim: { ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) } } : {}),
    speed: positive((own as Rec).speed) ? ((own as Rec).speed as number) : 1,
    loop: (own as Rec).loop === true, muted: (own as Rec).muted === true,
  };
}

/** The clips of a slide in source order, those of every view included. */
export function slideClips(slide: unknown): ClipValue[] {
  return payloadsOf(slide).flatMap((payload) => [payload.video, ...viewsOf(payload).map((view) => (view.kind === "video" ? view.value : undefined))])
    .flatMap((value) => clipValue(value) ?? []);
}

/** The file a source names: an `asset:<id>` reference followed to the registry entry's `src`, anything else as written. */
export function assetSource(presentation: unknown, src: string): string {
  let source = src;
  for (let hop = 0; source.startsWith("asset:") && hop < 8; hop++) {
    const entry = rec(rec(presentation).assets)[source.slice(6)], next = typeof entry === "string" ? entry : rec(entry).src;
    if (typeof next !== "string") return source;
    source = next;
  }
  return source;
}

export const ADVANCE_TRIGGERS = ["click", "time", "click-or-time"] as const;
export const TRANSITION_TYPES = ["none", "fade", "push", "wipe", "cover", "morph"] as const;
/** The length of a transition that does not set one, in seconds. */
export const TRANSITION_DURATION = 0.5;
/** The length of a morph that does not set one, in seconds: a glide takes longer to follow than a fade. */
export const MORPH_DURATION = 1;
export interface SlideAdvance { on: (typeof ADVANCE_TRIGGERS)[number]; after?: number | "video"; hold: number }
export interface SlideTransition { type: (typeof TRANSITION_TYPES)[number]; duration: number }

/** The levels that can set a design key of a slide, nearest first: the slide, its layout record, the deck, the theme. */
function designLevels(presentation: unknown, index: number, options: CatalogOptions): Rec[] {
  const deck = rec(presentation), slide = rec((Array.isArray(deck.slides) ? deck.slides : [])[index]);
  let layout: unknown;
  if (typeof slide.layout === "string") try { layout = resolveReference(deck, "layouts", slide.layout, options)?.record; } catch { /* reported by validate */ }
  return [slide, rec(layout), deck, rec(slideTheme(deck, slide, options)?.record)].map((level) => rec(level.design));
}

/** The nearest allowed value of a field; the string form of the key is its `short` field. */
function field(levels: readonly Rec[], key: string, name: string, short: string, allowed: (value: unknown) => boolean): unknown {
  for (const level of levels) {
    const own = level[key], value = typeof own === "string" ? (name === short ? own : undefined) : rec(own)[name];
    if (allowed(value)) return value;
  }
  return undefined;
}

/** When a slide moves on: `design.advance`, each field from the slide, its layout record, the deck or the theme. */
export function slideAdvance(presentation: unknown, index: number, options: CatalogOptions = {}): SlideAdvance {
  const levels = designLevels(presentation, index, options);
  const on = field(levels, "advance", "on", "on", (value) => (ADVANCE_TRIGGERS as readonly unknown[]).includes(value));
  const after = field(levels, "advance", "after", "on", (value) => value === "video" || positive(value));
  const hold = field(levels, "advance", "hold", "on", (value) => value === 0 || positive(value));
  return { on: (on ?? "click") as SlideAdvance["on"], ...(after !== undefined ? { after: after as number | "video" } : {}), hold: (hold ?? 0) as number };
}

/** How a slide arrives: `design.transition`, each field from the slide, its layout record, the deck or the theme. */
export function slideTransition(presentation: unknown, index: number, options: CatalogOptions = {}): SlideTransition {
  const levels = designLevels(presentation, index, options);
  const type = field(levels, "transition", "type", "type", (value) => (TRANSITION_TYPES as readonly unknown[]).includes(value));
  const duration = field(levels, "transition", "duration", "type", positive);
  return { type: (type ?? "none") as SlideTransition["type"], duration: (duration ?? (type === "morph" ? MORPH_DURATION : TRANSITION_DURATION)) as number };
}

const ms = (seconds: number) => Math.round(seconds * 1000);

/** How long a clip plays, in milliseconds, given the length of its file in seconds: its trim, then its speed. Rounded up, so its last frame is never cut. */
export function clipLength(clip: ClipValue, fileSeconds: number): number {
  const to = Math.min(clip.trim?.to ?? fileSeconds, fileSeconds), from = Math.min(clip.trim?.from ?? 0, to);
  // Drop the floating-point tail first: 4.5 s is 4500 ms, not 4501.
  return Math.ceil(Number((((to - from) * 1000) / clip.speed).toFixed(6)));
}

export interface SlideLengthOptions extends CatalogOptions {
  /** The length of a clip's file, in seconds, by its source (an `asset:` reference already followed). Undefined when it is not known. */
  clipSeconds?: (source: string, clip: ClipValue) => number | undefined;
}

/** How long a slide lasts, in milliseconds: its `after` and `hold`. Undefined for a slide with no `after`. Throws `OPFApiError` `slide-length` when it waits for a clip whose length is not known. */
export function slideLength(presentation: unknown, index: number, options: SlideLengthOptions = {}): number | undefined {
  const { after, hold } = slideAdvance(presentation, index, options);
  if (after === undefined) return undefined;
  if (after !== "video") return ms(after) + ms(hold);
  const slides = rec(presentation).slides, clip = slideClips(Array.isArray(slides) ? slides[index] : undefined)[0];
  if (!clip) throw new OPFApiError(`Slide ${index + 1} waits for its video, but it has none.`, "slide-length");
  if (clip.loop) throw new OPFApiError(`Slide ${index + 1} waits for a video that loops, so it never ends.`, "slide-length");
  const source = assetSource(presentation, clip.src), seconds = options.clipSeconds?.(source, clip);
  if (!positive(seconds)) throw new OPFApiError(`Slide ${index + 1} waits for its video, but the length of ${source.slice(0, 120)} is not known.`, "slide-length");
  return clipLength(clip, seconds) + ms(hold);
}

export interface TimelineOptions extends SlideLengthOptions {
  /** The length, in seconds, of every slide that sets none because it waits for a click. */
  clickSeconds?: number;
  /** How many pages a slide continues on (an overfull slide); its time is split evenly between them. Default 1. */
  pages?: (index: number) => number;
  /** How many clicks a page of a slide takes to show everything (`reveal`); they share the page's time evenly. Default 0. */
  steps?: (index: number, page: number) => number;
  /** The click, from 1, that shows the clip a slide waits for (0: it is there from the start). The clicks up to it take no time, so the clip plays whole. */
  clipStep?: (index: number) => number;
}
/** When each of `count` clicks comes, in milliseconds from the start of a page that lasts `length`: evenly spaced, those up to `first` at the start. */
export function stepTimes(length: number, count: number, first = 0): number[] {
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, at) => (at < first ? 0 : Math.round((length * (at + 1 - first)) / (count - first + 1))));
}
/** One slide on the timeline. Every time is in whole milliseconds from the start; its transition ends at `start`, where its clock begins. */
export interface TimelineSlide { index: number; transition: { type: SlideTransition["type"]; duration: number }; start: number; end: number; pages: { start: number; end: number; /** When each click comes; absent on a page that shows everything at once. */ steps?: number[] }[] }
export interface Timeline { slides: TimelineSlide[]; duration: number }

/**
 * The whole presentation on one clock, as a recording plays it: hidden slides take no time, a slide's transition runs after the slide
 * before it ends, and then its own clock starts. Throws `OPFApiError` `slide-length` naming the first slide with no length.
 */
export function presentationTimeline(presentation: unknown, options: TimelineOptions = {}): Timeline {
  const slides = rec(presentation).slides, out: TimelineSlide[] = [];
  let clock = 0;
  (Array.isArray(slides) ? slides : []).forEach((slide, index) => {
    if (rec(slide).hidden === true) return;
    const length = slideLength(presentation, index, options) ?? (positive(options.clickSeconds) ? ms(options.clickSeconds) + ms(slideAdvance(presentation, index, options).hold) : undefined);
    if (length === undefined) throw new OPFApiError(`Slide ${index + 1} has no length: set design.advance.after on it, or give the length of the slides that wait for a click.`, "slide-length");
    const own = slideTransition(presentation, index, options), duration = out.length === 0 || own.type === "none" ? 0 : ms(own.duration);
    const start = clock + duration, count = Math.max(1, Math.floor(options.pages?.(index) ?? 1)), cut = (page: number) => start + Math.round((length * page) / count);
    clock = start + length;
    out.push({ index, transition: { type: duration ? own.type : "none", duration }, start, end: clock, pages: Array.from({ length: count }, (_, page) => {
      const from = cut(page), end = cut(page + 1), clicks = options.steps?.(index, page) ?? 0;
      if (!(clicks > 0)) return { start: from, end };
      const { after, hold } = slideAdvance(presentation, index, options), waits = after === "video";
      return { start: from, end, steps: stepTimes(end - from - (waits ? ms(hold) : 0), clicks, waits ? options.clipStep?.(index) : 0).map((time) => from + time) };
    }) });
  });
  return { slides: out, duration: clock };
}

export interface PlaybackIssue { keys: string[]; code: "view-label-duplicate" | "video-trim-order" | "video-data-uri"; message: string }
/** What the schema cannot say about a slide's or block's views and clips. Read by the format check. */
export function playbackIssues(payload: Rec, document: unknown): PlaybackIssue[] {
  const issues: PlaybackIssue[] = [], labels = new Map<string, number>();
  const clip = (value: unknown, keys: string[]) => {
    const own = clipValue(value);
    if (!own) return;
    if (own.trim?.to !== undefined && own.trim.to <= (own.trim.from ?? 0)) issues.push({ keys: [...keys, "trim", "to"], code: "video-trim-order", message: `The clip's trim stops at ${own.trim.to} s, which is not after its start at ${own.trim.from ?? 0} s, so nothing would play.` });
    if (/^data:/i.test(assetSource(document, own.src))) issues.push({ keys: typeof value === "string" ? keys : [...keys, "src"], code: "video-data-uri", message: "The clip is written into the document as a data URI, so it is not played; its preview is shown instead." });
  };
  clip(payload.video, ["video"]);
  for (const view of viewsOf(payload)) {
    const first = labels.get(view.label);
    if (first !== undefined) issues.push({ keys: ["views", String(view.index), "label"], code: "view-label-duplicate", message: `Views ${first + 1} and ${view.index + 1} share the label ${JSON.stringify(view.label)}, so a viewer or an export cannot tell them apart.` });
    else labels.set(view.label, view.index);
    if (view.kind === "video") clip(view.value, ["views", String(view.index), "video"]);
  }
  return issues;
}
