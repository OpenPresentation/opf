// What writing a Marp, a Slidev and a reveal.js deck shares: the drawing, the pages, the files beside the deck, one style sheet for the look
// most slides share, and what opening the file again gives back. Internal module.
import { type Obj, clone, isRecord, own, report, same } from "../convert/shared.js";
import { slideTransition } from "../playback.js";
import { slideReveal } from "../reveals.js";
import type { Presentation } from "../types.js";
import { validate } from "../validator.js";
import type { HtmlElement } from "./html.js";
import { linesOf, readDrawing, unwrapped, within } from "./drawn.js";
import { keep } from "./kept.js";
import { type Css, type Page, type PageItem, type Part, type Steps, fontStack, pageOf } from "./page.js";
import type { FromSlideToolResult } from "./read.js";

/** The parts of `@openpresentation/opf-render` that draw the slides. */
export interface SlideRenderer {
  drawSlide(presentation: unknown, slide: number, options?: Record<string, unknown>): { svg: string; geometry: Record<string, unknown> };
  resolvePresentation(presentation: unknown, options?: Record<string, unknown>): { presentation: unknown };
}
/** A file that goes beside the deck. `name` is its path from the deck. */
export interface SlideToolFile {
  name: string;
  type: string;
  bytes: Uint8Array;
}
export interface ToSlideToolOptions {
  /** `@openpresentation/opf-render`, which draws the slides: `import * as renderer from "@openpresentation/opf-render"`. */
  renderer: SlideRenderer;
  /** Options for the drawing, as `drawSlide` takes them: `fonts` (what `loadFonts()` returns), `catalogs`, `imageResolver`, `date`. */
  drawing?: Record<string, unknown>;
  /** The base name of the files beside the deck: `deck` gives `deck-media/chart-1.svg`. Default `slides`. */
  name?: string;
  /** Put the deck's open fonts beside it (default true). Without them the text shows in the reader's own fonts. */
  embedFonts?: boolean;
}
export interface ToSlideToolResult {
  /** The deck as text. */
  text: string;
  /** The pictures, clips, fonts and style sheets it names. */
  files: SlideToolFile[];
  /** Whether opening the text again gives the same deck. */
  lossless: boolean;
  /** What opening the text again does not give back, as paths of the deck. */
  loss: string[];
  /** The slides, as paths of the deck, whose `reveal` the tool cannot show click by click: they show everything at once. */
  atOnce: string[];
}

const EXTENSIONS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg", "image/avif": "avif", "image/bmp": "bmp", "video/mp4": "mp4", "video/webm": "webm", "video/ogg": "ogv", "video/quicktime": "mov", "font/ttf": "ttf", "font/otf": "otf", "font/woff2": "woff2", "font/woff": "woff" };
export function bytesOfUri(uri: string): { type: string; bytes: Uint8Array } | undefined {
  const match = /^data:([^;,]+)((?:;[^;,]*)*),([\s\S]*)$/.exec(uri);
  if (!match) return undefined;
  try {
    const type = match[1]!.toLowerCase();
    if (!/;base64$/i.test(match[2]!)) return { type, bytes: new TextEncoder().encode(decodeURIComponent(match[3]!)) };
    const raw = atob(match[3]!.replace(/\s+/g, "")), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return { type, bytes };
  } catch {
    return undefined;
  }
}

export interface Tool {
  name: "marp" | "slidev" | "reveal";
  markdown: boolean;
  frames: boolean;
  mermaid: boolean;
  /** Where the files stand, and how the page and the style sheet name them. */
  folder: string;
  address: string;
  /** Slides the tool cannot hide are left out. */
  hides: boolean;
  /** How the tool shows the parts of a slide one click at a time. */
  steps: Steps;
  /** Whether it can show these clicks: `waits` has the click of each part that waits, in the page's order. */
  plays?(waits: readonly number[]): boolean;
  slideLink(number: number, id: string | undefined): string;
  read(text: string): FromSlideToolResult;
  /** The whole file. `kept` holds what each slide and the deck keep beside the page. */
  write(deck: Composed, kept: { deck: Obj; slides: (Obj | undefined)[] }): { text: string; files?: SlideToolFile[] };
}
export interface ComposedSlide {
  page: Page;
  slide: Obj;
  /** Its place among the written slides, from one. */
  number: number;
  transition: string;
  first: boolean;
}
export interface Composed {
  presentation: Obj;
  slides: ComposedSlide[];
  width: number;
  height: number;
  rtl: boolean;
  /** Declarations of all slides, then of single ones. */
  shared: Map<string, Css>;
  own: Map<string, Css>[];
  fontFaces: string;
}

const encoder = new TextEncoder();

export function compose(input: Presentation | Record<string, unknown>, options: ToSlideToolOptions, tool: Tool, caller: string): ToSlideToolResult {
  if (!isRecord(options) || !isRecord(options.renderer) && typeof options.renderer !== "object" || typeof options.renderer.drawSlide !== "function") throw new TypeError(`${caller} needs { renderer }: pass @openpresentation/opf-render, which draws the slides.`);
  const checked = validate(input, { only: ["format"] });
  if (!checked.valid) throw new TypeError(`${caller} needs a valid OPF deck: ${checked.findings.find((found) => found.severity === "error")?.message ?? "it does not validate"}`);
  const { renderer, drawing = {} } = options, resolved = renderer.resolvePresentation(input, drawing).presentation as Obj;
  const files = new Map<string, SlideToolFile>(), byContent = new Map<string, string>(), counts = new Map<string, number>(), inks = new Set<string>(), loss = new Set<string>(), atOnce: string[] = [];
  const add = (bytes: Uint8Array, type: string, kind: string, key: string): string => {
    const known = byContent.get(key);
    if (known) return known;
    const count = (counts.get(kind) ?? 0) + 1, name = `${kind}-${count}.${EXTENSIONS[type] ?? "bin"}`;
    counts.set(kind, count);
    files.set(name, { name: `${tool.folder}${name}`, type, bytes });
    byContent.set(key, `${tool.address}${name}`);
    return `${tool.address}${name}`;
  };
  const media = (content: string, kind: string) => add(encoder.encode(content), "image/svg+xml", kind, content);
  const assets = isRecord(resolved.assets) ? resolved.assets : {}, resolver = typeof drawing.imageResolver === "function" ? (drawing.imageResolver as (src: string) => unknown) : undefined;
  const asset = (src: string, depth = 0): string | undefined => {
    const id = /^asset:(.+)$/.exec(src)?.[1], entry = id === undefined ? undefined : assets[id];
    if (id !== undefined) { const next = typeof entry === "string" ? entry : isRecord(entry) ? entry.src : undefined; return typeof next === "string" && depth < 5 ? asset(next, depth + 1) : undefined; }
    if (src.startsWith("data:")) { const found = bytesOfUri(src); return found && EXTENSIONS[found.type] ? add(found.bytes, found.type, found.type.split("/")[0] === "video" ? "clip" : "picture", src) : undefined; }
    if (/^https?:\/\//.test(src)) return src;
    if (/^[a-z][\w-]*:/i.test(src)) return undefined;
    const loaded = resolver?.(src), uri = typeof loaded === "string" ? loaded : isRecord(loaded) && typeof loaded.src === "string" ? loaded.src : undefined;
    if (uri?.startsWith("data:")) return asset(uri, depth + 1);
    return tool.name === "slidev" ? undefined : src;
  };

  // Pictures and clips written inside the deck move beside the file, and the deck names them there.
  const moved = (value: unknown): unknown => (typeof value === "string" ? (value.startsWith("data:") ? back(asset(value) ?? value, tool) : value) : Array.isArray(value) ? value.map(moved) : isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, moved(entry)])) : value);
  const source = moved(input) as Obj, sources = (source.slides ?? []) as Obj[], written = sources.map((slide, index) => ({ slide, index })).filter(({ slide }) => tool.hides || slide.hidden !== true);
  const places = new Map(written.map(({ index }, at) => [index, at + 1])), ids = new Map(sources.flatMap((slide, index) => (typeof slide.id === "string" ? [[slide.id, index] as const] : [])));
  const link = (url: string): string | undefined => {
    const id = /^#?slide:(.+)$/.exec(url)?.[1];
    if (id === undefined) return /^(?:https?:|mailto:|tel:)/i.test(url) ? url : undefined;
    const index = ids.get(id), number = index === undefined ? undefined : places.get(index);
    return number === undefined ? undefined : tool.slideLink(number, id);
  };
  let width = 1280, height = 720, rtl = false;
  const slides = written.map(({ slide, index }, at): ComposedSlide => {
    const reveal = slideReveal(resolved, index), clicks = reveal.steps.length > 0;
    const draw = (text: "system" | "paths") => renderer.drawSlide(input, index + 1, { ...drawing, trace: true, text, ...(clicks ? { reveals: true } : {}) }), read = (svg: string) => (clicks ? unwrapped(readDrawing(svg)) : readDrawing(svg));
    const { svg, geometry } = draw("system"), root = read(svg);
    width = Number(geometry.width);
    height = Number(geometry.height);
    rtl = geometry.direction === "rtl" || root.attrs.direction === "rtl";
    let outlined: HtmlElement | undefined;
    const template = (path: unknown): unknown => { const steps = String(path).split("."); const at = (from: unknown) => steps.reduce<unknown>((value, step) => (isRecord(value) ? value[step] : undefined), from); return at(slide) ?? at(source); };
    const furniture = ((isRecord(geometry.furniture) ? geometry.furniture.parts : undefined) ?? []) as Obj[];
    const pageWith = (played: boolean) => pageOf({
      ...(played ? { reveal, steps: tool.steps } : {}),
      markdown: tool.markdown, index, slide, width, height, rtl, root, link, media, asset, frames: tool.frames, mermaid: tool.mermaid,
      items: geometry.items as PageItem[],
      furniture: furniture.map((part) => ({ ...part, source: template(part.sourcePath ?? part.path) })),
      // Words inside a picture are outlines when the fonts are at hand: a picture cannot use the page's fonts.
      outlined: () => { if (!outlined) { try { outlined = isRecord(drawing.fonts) && drawing.fonts.outlines ? read(draw("paths").svg) : root; } catch { outlined = root; } } return outlined; },
      ink: (color) => { inks.add(color); return `ink-${color.slice(1).toLowerCase()}`; },
      lost: (_what, path) => loss.add(path),
    });
    let page = pageWith(clicks);
    if (clicks && (tool.plays?.(page.waits) === false || new Set(page.waits).size < reveal.steps.length)) {
      atOnce.push(`slides.${index}`);
      page = pageWith(false);
    }
    if (furniture.length) { const words = linesOf(root); for (const part of furniture) furnitureRule(page, part, words.find((line) => within(line.path, String(part.path)))?.fill, rtl); }
    return { page, slide, number: at + 1, transition: slideTransition(resolved, index, drawing).type, first: at === 0 };
  });
  const { shared, own: single } = settle(slides.map(({ page }) => page.css));
  for (const color of [...inks].sort()) shared.set(`.ink-${color.slice(1).toLowerCase()}`, { color });
  const composed: Composed = { presentation: resolved, slides, width, height, rtl, shared, own: single, fontFaces: options.embedFonts === false ? "" : fontFaces([shared, ...single], drawing.fonts, add) };

  // The deck without its slides stands in the file whole; pictures inside it move beside the file. Its review comments stay out, as in
  // every file that goes to an audience (docs/comments.md), and the report names them.
  const deck: Obj = clone(Object.fromEntries(Object.entries(source).filter(([key]) => key !== "slides" && key !== "$schema" && key !== "comments")));
  if (!tool.hides && written.length < sources.length) deck.$hidden = Object.fromEntries([...sources.entries()].filter(([, slide]) => slide.hidden === true));
  const blank = slides.map(({ page }) => pictures(page, tool)), draft = tool.read(tool.write(composed, { deck, slides: blank }).text).presentation as Obj;
  const kept = slides.map(({ slide, page }, index) => {
    const read = (draft.slides as Obj[] | undefined)?.[written[index]!.index], held = blank[index], more = read ? keep(slide, read, page.order) : { slide: slide };
    return more || held ? { ...more, ...held } : undefined;
  });
  const { text, files: extra = [] } = tool.write(composed, { deck, slides: kept }), again = tool.read(text).presentation as Obj;
  for (const [index, { slide }] of slides.entries()) if (!same(slide, (again.slides as Obj[])[written[index]!.index])) loss.add(`slides.${sources.indexOf(slide)}`);
  for (const key of new Set([...Object.keys(source), ...Object.keys(again)])) if (key !== "slides" && key !== "$schema" && !same(source[key], again[key])) loss.add(key);
  return { text, files: [...files.values(), ...extra], ...report([...loss]), atOnce };
}

/** An address of the page as the deck names the file. */
export const back = (address: string, tool: Tool): string => (address.startsWith(tool.address) ? `./${tool.folder}${address.slice(tool.address.length)}` : address);
const pictures = (page: Page, tool: Tool): Obj | undefined => (page.pictures.size ? { blocks: Object.fromEntries([...page.pictures].map(([address, payload]) => [back(address, tool), payload])) } : undefined);

function furnitureRule(page: Page, part: Obj, fill: string | undefined, rtl: boolean): void {
  const box = part.box as { x: number; y: number; width: number; height: number } | undefined, style = (part.style ?? {}) as Obj, fit = (part.fit ?? {}) as Obj;
  if (!box || part.type !== "text") return;
  const px = (value: number) => `${Math.round(value * 10) / 10}px`, zone = String(part.zone);
  page.css.set(`${String(part.kind)} .${zone}`, { position: "absolute", left: px(box.x), top: px(box.y), width: px(box.width), "text-align": zone === "center" ? "center" : (zone === "end") !== rtl ? "right" : "left", "font-family": fontStack(String(style.fontFamily ?? "sans-serif")), "font-size": px(Number(fit.fontSize ?? 16)), "font-weight": String(style.fontWeight ?? 400), "line-height": "1.22", ...(fill ? { color: fill } : {}) });
}

/** What most slides that use a selector say goes to the deck's style sheet; the rest stays with the slide. */
function settle(sheets: readonly Map<string, Css>[]): { shared: Map<string, Css>; own: Map<string, Css>[] } {
  const shared = new Map<string, Css>(), named = /\.(?:part|row|card)\d/;
  // A rule for one tag also meets that tag on every other slide, so it is shared only if each slide says its own for all of them.
  const tagOf = (selector: string) => /^[a-z]\w*/.exec(selector)?.[0], scoped = sheets.map((sheet) => { const found = new Map<string, Map<string, Css>>(); for (const [selector, css] of sheet) { const scope = /^(\.(?:part|card|row)\d+ )/.exec(selector)?.[1] ?? "", inner = selector.replaceAll(scope || "\0", ""), rules = found.get(scope) ?? new Map<string, Css>(); rules.set(inner, css); found.set(scope, rules); } return [...found.values()]; });
  for (const selector of new Set(sheets.flatMap((sheet) => [...sheet.keys()]))) {
    if (named.test(selector) || /nth-child/.test(selector)) continue;
    const tag = tagOf(selector), uses = tag ? scoped.flatMap((groups) => groups.filter((rules) => [...rules.keys()].some((known) => tagOf(known) === tag))).map((rules) => rules.get(selector)) : selector.startsWith("&") ? sheets.map((sheet) => sheet.get(selector)) : [];
    if (uses.some((css) => css === undefined)) continue;
    const all = sheets.flatMap((sheet) => { const found = sheet.get(selector); return found ? [found] : []; }), css: Css = {};
    for (const key of Object.keys(all[0]!)) {
      if (!all.every((entry) => own(entry, key)) || !uses.every((entry) => own(entry!, key))) continue;
      const counts = new Map<string, number>();
      for (const entry of all) counts.set(entry[key]!, (counts.get(entry[key]!) ?? 0) + 1);
      css[key] = [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
    }
    if (Object.keys(css).length) shared.set(selector, css);
  }
  return { shared, own: sheets.map((sheet) => new Map([...sheet].flatMap(([selector, css]) => { const common = shared.get(selector) ?? {}, rest = Object.fromEntries(Object.entries(css).filter(([key, value]) => common[key] !== value)); return Object.keys(rest).length ? [[selector, rest] as const] : []; }))) };
}

/** Rules as text, each selector under `scope`. */
export function sheet(rules: ReadonlyMap<string, Css>, scope: string): string {
  return [...rules].map(([selector, css]) => `${selector.split(/,\s*(?![^()]*\))/).map((part) => (part === "&" ? scope : part.startsWith("&") ? `${scope}${part.slice(1)}` : `${scope} ${part}`)).join(", ")} { ${Object.entries(css).map(([key, value]) => `${key}: ${value};`).join(" ")} }`).join("\n");
}

function fontFaces(sheets: readonly ReadonlyMap<string, Css>[], fonts: unknown, add: (bytes: Uint8Array, type: string, kind: string, key: string) => string): string {
  const faces = isRecord(fonts) && Array.isArray(fonts.embeddedFonts) ? (fonts.embeddedFonts as { family: string; weight: number; italic: boolean; dataUrl?: string }[]) : [], wanted = new Map<string, Set<string>>();
  for (const rules of sheets) for (const css of rules.values()) { const list = css["font-family"]?.split(",").map((name) => name.replace(/"/g, "").trim()) ?? [], family = list.find((name) => faces.some((face) => face.family === name)); if (family) { const weights = wanted.get(family) ?? new Set(["700"]); weights.add(css["font-weight"] ?? "400"); wanted.set(family, weights); } }
  return faces.filter((face) => wanted.get(face.family)?.has(String(face.weight)) && face.dataUrl).flatMap((face) => {
    const data = bytesOfUri(face.dataUrl!);
    if (!data) return [];
    const type = EXTENSIONS[data.type] ? data.type : "font/ttf", address = add(data.bytes, type, `${face.family.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${face.weight}${face.italic ? "-italic" : ""}`, face.dataUrl!);
    return [`@font-face { font-family: "${face.family}"; font-weight: ${face.weight}; font-style: ${face.italic ? "italic" : "normal"}; src: url("${address}"); }`];
  }).join("\n");
}

/** Header or footer words by zone, as spans. */
export const zones = (parts: readonly Part[], safe: (text: string) => string, counters?: { number: string; total: string }): string => parts.flatMap((part) => (part.number && !counters ? [] : [`<span class="${part.zone}">${part.number ? numbering(part).map((piece) => (piece === "number" || piece === "total" ? counters![piece] : safe(piece.text))).join("") : safe(part.text)}</span>`])).join("");
/** Words around the slide number and the number of slides. */
export const numbering = (part: Part): ("number" | "total" | { text: string })[] => (part.pattern ?? "{{slide.number}}").split(/(\{\{\s*(?:slide\.number|deck\.slideCount)\s*\}\})/).filter(Boolean).map((piece) => (/slide\.number/.test(piece) ? "number" : /deck\.slideCount/.test(piece) ? "total" : { text: piece }));
/** JSON that can stand in a comment, an attribute or a script. */
export const safeJson = (value: unknown): string => JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e").replaceAll("--", "-\\u002d");
export const facts = (deck: Obj): { title?: string; description?: string; author?: string; keywords?: string[]; language?: string } => {
  const authors = (Array.isArray(deck.author) ? deck.author : deck.author === undefined ? [] : [deck.author]).map((author: unknown) => (typeof author === "string" ? author : isRecord(author) ? String(author.name ?? "") : "")).filter(Boolean);
  return { ...(typeof deck.name === "string" ? { title: deck.name } : {}), ...(typeof deck.description === "string" ? { description: deck.description } : {}), ...(authors.length ? { author: authors.join(", ") } : {}), ...(Array.isArray(deck.keywords) ? { keywords: deck.keywords.map(String) } : {}), ...(typeof deck.language === "string" ? { language: deck.language } : {}) };
};
