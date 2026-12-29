// fromMarp: a Marp deck (Marpit Markdown) as an OPF deck. Internal module of `@openpresentation/opf/marp`.
import { type Obj, isRecord, plainOf } from "../convert/shared.js";
import { fenceClose, fenceStart, frontMatter } from "../markdown/parse.js";
import { parseInline } from "../markdown/inline.js";
import type { Line, Range } from "../markdown/support.js";
import { type ContentHost, hoist, keptBlocks, openers, itemsOf, placeContent, takeHeadings, treeOf } from "./content.js";
import { type CssRule, type Look, cssColor, cssGradient, cssUrl, designOf, isDark, lookOf, readCss } from "./css.js";
import { restoreAll } from "./kept.js";
import { Ctx, type FromSlideToolOptions, type FromSlideToolResult, SlideNumbers, checkInput, dimensionsOf, finished, localPath, looseYaml, oneLine, sourceLines, takeComments, takeReferences, wordsOf } from "./read.js";

const RULER = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const GLOBALS = new Set(["theme", "style", "headingDivider", "size", "math", "title", "author", "description", "keywords", "url", "image", "marp", "lang", "opf"]);
const LOCALS = new Set(["paginate", "header", "footer", "class", "backgroundColor", "backgroundImage", "backgroundPosition", "backgroundRepeat", "backgroundSize", "color", "transition"]);

export const MARP_THEMES: Record<string, { look: Look; invert: Look }> = {
  default: { look: { background: "#FFFFFF", text: "#1F2328", heading: "#224466", accent: "#0969DA" }, invert: { background: "#0D1117", text: "#E6EDF3", heading: "#CEE7FF", accent: "#4493F8" } },
  gaia: { look: { background: "#FFF8E1", text: "#455A64", accent: "#0288D1", font: "Lato" }, invert: { background: "#455A64", text: "#FFF8E1", accent: "#81D4FA", font: "Lato" } },
  uncover: { look: { background: "#FDFCFF", text: "#202228", accent: "#009DD5", centered: true }, invert: { background: "#202228", text: "#FFFFFF", accent: "#009DD5", centered: true } },
};

/** Cut the body into slides at rulers, and at headings where `headingDivider` says so. */
function slidesOf(lines: readonly Line[], divider: unknown): Line[][] {
  const levels = new Set((Array.isArray(divider) ? divider : typeof divider === "number" || /^\d$/.test(String(divider)) ? Array.from({ length: Number(divider) }, (_, index) => index + 1) : []).map(Number));
  const slides: Line[][] = [[]];
  let fence: RegExp | undefined, comment = false;
  for (const [index, line] of lines.entries()) {
    const current = slides.at(-1)!, text = line.text;
    if (fence) {
      if (fence.test(text)) fence = undefined;
      current.push(line);
      continue;
    }
    if (comment || (/^ {0,3}<!--/.test(text) && !text.includes("-->"))) {
      comment = !text.includes("-->");
      current.push(line);
      continue;
    }
    const open = fenceStart(text);
    if (open) {
      const close = fenceClose(open.fence);
      if (lines.slice(index + 1).some((entry) => close.test(entry.text))) fence = close;
      current.push(line);
      continue;
    }
    if (RULER.test(text)) {
      // Hyphens right under a paragraph make it a heading.
      const above = current.at(-1)?.text ?? "";
      if (!/^ {0,3}-+[ \t]*$/.test(text) || !above.trim() || /^(?: {0,3}(?:#{1,6}[ \t]|>|[-+*][ \t]|\d+[.)][ \t]|<|\|)|\s{4})/.test(above) || inList(current)) {
        slides.push([]);
        continue;
      }
    }
    const level = /^ {0,3}(#{1,6})(?:[ \t]|$)/.exec(text)?.[1]?.length;
    if (level && levels.has(level) && current.some((entry) => entry.text.trim() && !/^\s*<!--.*-->\s*$/.test(entry.text))) {
      // Directives right above the heading belong to its slide.
      let at = current.length;
      while (at > 0 && (!current[at - 1]!.text.trim() || /^\s*<!--.*-->\s*$/.test(current[at - 1]!.text))) at--;
      slides.push([...current.splice(at), line]);
      continue;
    }
    current.push(line);
  }
  return slides;
}
function inList(lines: readonly Line[]): boolean {
  for (let i = lines.length - 1; i >= 0 && lines[i]!.text.trim(); i--) if (/^\s*(?:[-+*]|\d+[.)])[ \t]/.test(lines[i]!.text)) return true;
  return false;
}

interface Ground {
  src: string;
  words: string[];
  range: Range;
}

/** Marp's words for a picture: `bg`, a side and its share, a fit, filters. */
function groundOf({ src, words }: Ground): { background: Obj; edge?: string; size: number } {
  const side = words.map((word) => /^(left|right)(?::([\d.]+)%)?$/.exec(word)).find(Boolean);
  const number = (word: string, or: number) => { const value = /:([\d.]+)(%?)/.exec(word); return value ? Number(value[1]) / (value[2] ? 100 : 1) : or; };
  const opacity = words.find((word) => /^opacity/.test(word)), brightness = words.find((word) => /^brightness/.test(word));
  const dimmed = brightness ? number(brightness, 1.5) : 1;
  return {
    background: {
      type: "image", src,
      ...(words.some((word) => word === "fit" || word === "contain") ? { fit: "contain" } : {}),
      ...(opacity ? { opacity: Math.min(1, Math.max(0, number(opacity, 0.5))) } : {}),
      ...(dimmed < 1 ? { appearance: "dark", overlay: { color: "#000000", opacity: Math.round((1 - dimmed) * 100) / 100 } } : {}),
    },
    ...(side ? { edge: side[1] === "left" ? "start" : "end" } : {}),
    size: Math.min(0.9, Math.max(0.1, side?.[2] ? Number(side[2]) / 100 : 0.5)),
  };
}

const PICTURE_WORDS = /^(?:bg|fit|auto|contain|cover|vertical|(?:left|right)(?::[\d.]+%)?|[\d.]+%|(?:w|h|width|height):\S+|(?:blur|brightness|contrast|drop-shadow|grayscale|hue-rotate|invert|opacity|saturate|sepia)(?::\S+)?)$/;

export interface MarpDirectives {
  [key: string]: unknown;
}

/** Convert a Marp deck to an OPF deck. Never throws for malformed content; read `valid` and `findings`. */
export function fromMarp(markdown: string, options: FromSlideToolOptions = {}): FromSlideToolResult {
  checkInput(markdown, options, "fromMarp");
  const ctx = new Ctx(markdown), numbers = new SlideNumbers(), keeps: (Obj | undefined)[] = [], rules: CssRule[] = [], references = new Map<string, string>();
  let lines = sourceLines(markdown), front: Obj = {};
  const matter = frontMatter(lines);
  if (matter && matter !== "unterminated") {
    front = looseYaml(markdown.slice(matter.yaml.start, matter.yaml.end)) ?? {};
    ctx.ranges.set("", matter.yaml);
    lines = lines.slice(matter.end);
  }
  // Global directives may stand in a comment anywhere, and the last one wins.
  const global: Obj = Object.fromEntries(Object.entries(front).filter(([key]) => GLOBALS.has(key)));
  for (const { text } of takeComments(lines).comments) for (const [key, value] of Object.entries(looseYaml(text) ?? {})) if (GLOBALS.has(key) && key !== "opf") global[key] = value;
  if (typeof global.style === "string") rules.push(...readCss(global.style));
  lines = takeReferences(lines, references);

  const parts = slidesOf(lines, global.headingDivider), slides: Obj[] = [], states: Obj[] = [];
  let local: Obj = Object.fromEntries(Object.entries(front).filter(([key]) => LOCALS.has(key)));
  let first = true;
  // Style sheets first: they say which classes stand side by side.
  for (const part of parts) treeStyles(part, rules);
  const columnClasses = new Set(rules.flatMap(({ selectors, declarations }) => (/^(?:inline-)?(?:flex|grid)$/.test(declarations.display ?? "") && !/^column/.test(declarations["flex-direction"] ?? "") ? selectors.flatMap((selector) => /\.([\w-]+)$/.exec(selector)?.[1] ?? []) : [])));

  for (const part of parts) {
    const index = slides.length, path = `/slides/${index}`, slide: Obj = {}, notes: string[] = [], grounds: Ground[] = [];
    const taken = takeComments(part), spot: Obj = {};
    let kept: Obj = {};
    const body = taken.lines.filter((line) => line.text.trim());
    if (first && parts.length > 1 && !body.length && !taken.comments.length) { first = false; continue; } // a ruler above the first slide
    first = false;
    if (part.length) ctx.ranges.set(path, { start: part[0]!.start, end: part.at(-1)!.end });
    for (const comment of taken.comments) {
      const directives = looseYaml(comment.text);
      if (!directives) { if (!/^\s*(?:prettier-ignore|markdownlint-|lint |fit\s*$)/.test(comment.text) && comment.text.trim()) notes.push(comment.text.trim()); continue; }
      let known = false;
      if (isRecord(directives.opf)) { kept = directives.opf; known = true; }
      for (const [key, value] of Object.entries(directives)) {
        if (LOCALS.has(key)) { local = { ...local, [key]: value }; known = true; }
        else if (key.startsWith("_") && LOCALS.has(key.slice(1))) { spot[key.slice(1)] = value; known = true; }
        else if (GLOBALS.has(key)) known = true;
      }
      if (!known) notes.push(comment.text.trim());
    }
    const state = { ...local, ...spot };
    states.push(state);
    const host: ContentHost = {
      ctx, tool: "marp", path, columnClasses, tag: (text) => { slide.tag = text; }, kept: keptBlocks(kept),
      source: (url) => localPath(url),
      link: (url) => { const number = /^#(\d+)$/.exec(url)?.[1]; return number ? numbers.link(Number(number)) : /^(?:https?:|mailto:|tel:|slide:)/i.test(url) ? url : undefined; },
      picture: (alt, src, range) => {
        const words = alt.split(/\s+/).filter(Boolean);
        if (!words.includes("bg")) return words.filter((word) => !PICTURE_WORDS.test(word) || /^(?:left|right|fit|cover|auto|contain|vertical)$/.test(word)).join(" ");
        grounds.push({ src: localPath(src), words, range });
        return undefined;
      },
    };
    const items = itemsOf(treeOf(taken.lines), host, references), headings = takeHeadings(items);
    Object.assign(slide, headings);
    if (headings.title !== undefined) ctx.ranges.set(`${path}/title`, ctx.ranges.get(path) ?? { start: 0, end: 0 });
    openers(slide, items, slides.length === 0 || wordsOf(state.class).join(" ").split(/\s+/).includes("lead"));

    // Backgrounds: a side picture is a placed picture; the last whole one is the slide's background.
    const whole = grounds.filter((ground) => !groundOf(ground).edge), sides = grounds.filter((ground) => groundOf(ground).edge);
    if (sides.length) slide.blocks = sides.slice(0, 1).map((ground) => { const { edge, size } = groundOf(ground); return { image: ground.src, placement: { edge, size } }; });
    if (whole.length > 1 && !items.length) placeContent(slide, [{ kind: "columns", columns: whole.map((ground) => [{ kind: "block", payload: { image: ground.src }, range: ground.range }]), tracks: whole.length, range: whole[0]!.range }], ctx, path);
    else if (whole.length) setDesign(slide, "background", groundOf(whole[0]!).background);
    for (const extra of [...sides.slice(1), ...(items.length ? whole.slice(1) : [])]) items.push({ kind: "block", payload: { image: extra.src }, range: extra.range });
    placeContent(slide, items, ctx, path);
    if (notes.length) slide.notes = notes.join("\n\n");
    slides.push(slide);
    keeps.push(Object.keys(kept).length ? kept : undefined);
  }
  while (slides.length > 1 && !Object.keys(slides.at(-1)!).length) { slides.pop(); states.pop(); keeps.pop(); }
  numbers.finish(slides);
  slides.splice(0, slides.length, ...restoreAll(slides, keeps));

  const document: Obj = { ...(options.defaults ?? {}), ...metadata(global), slides };
  const own = isRecord(front.opf) ? front.opf : undefined;
  if (own) {
    // Marp cannot hide a slide, so the hidden ones wait in the front matter.
    const { $hidden: hidden, ...deck } = own;
    if (isRecord(hidden)) for (const [at, slide] of Object.entries(hidden).sort(([a], [b]) => Number(a) - Number(b))) if (/^\d+$/.test(at) && isRecord(slide)) slides.splice(Number(at), 0, slide);
    Object.assign(document, deck, { slides });
  }
  else {
    applyLook(document, states, rules, oneLine(global.theme) ?? "default");
    furniture(document, states);
  }
  const size = /^(\d+(?:\.\d+)?)(?::|x|px\s*x?\s*)(\d+(?:\.\d+)?)/.exec(oneLine(global.size) ?? ""), dimensions = size && !own ? dimensionsOf(Number(size[1]), Number(size[2])) : undefined;
  if (dimensions) document.design = { ...document.design, dimensions };
  const { slides: ordered, assets, ...rest } = document;
  return finished(ctx, { ...rest, slides: ordered, ...(assets === undefined ? {} : { assets }) }, options, "marp");
}

const setDesign = (slide: Obj, key: string, value: unknown): void => { slide.design = { ...slide.design, [key]: value }; };

function metadata(global: Obj): Obj {
  const name = oneLine(global.title), description = oneLine(global.description), author = wordsOf(global.author), keywords = wordsOf(global.keywords), language = oneLine(global.lang);
  return { ...(name ? { name } : {}), ...(description ? { description } : {}), ...(author.length ? { author: author.length > 1 ? author : author[0] } : {}), ...(keywords.length ? { keywords } : {}), ...(language && /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/.test(language) ? { language } : {}) };
}

/** The rules of `<style>` elements, which style the whole deck unless they are scoped. */
function treeStyles(lines: readonly Line[], rules: CssRule[]): void {
  if (!lines.some((line) => /<style/i.test(line.text))) return;
  const visit = (node: ReturnType<typeof treeOf>): void => { for (const child of node.children) if (typeof child === "object" && "name" in child) { if (child.name === "style" && !("scoped" in child.attrs)) rules.push(...readCss(child.children.map(String).join(""))); else visit(child); } };
  visit(treeOf(lines));
}

function applyLook(document: Obj, states: readonly Obj[], rules: readonly CssRule[], theme: string): void {
  const slides = document.slides as Obj[], preset = MARP_THEMES[theme] ?? MARP_THEMES.default!;
  const classesOf = (state: Obj) => new Set(wordsOf(state.class).join(" ").split(/\s+/).filter(Boolean));
  const inverted = states.map((state) => classesOf(state).has("invert")), mostly = inverted.filter(Boolean).length > states.length / 2;
  const roots = ["section", ":root", "body"], base = lookOf(rules, mostly ? preset.invert : preset.look, roots);
  // One ground color on most slides is the deck's.
  const grounds = states.map((state) => cssColor(state.backgroundColor)), texts = states.map((state) => cssColor(state.color));
  const common = (values: (string | undefined)[]) => { const [value] = values.filter((entry) => entry && values.filter((other) => other === entry).length > values.length / 2); return value; };
  const look: Look = { ...base, ...(common(grounds) ? { background: common(grounds)! } : {}), ...(common(texts) ? { text: common(texts)! } : {}) };
  if (common(texts)) delete look.heading;
  document.design = { ...document.design, ...designOf(look) };
  const dark = look.background ? isDark(look.background) : false;
  slides.forEach((slide, index) => {
    const state = states[index]!, classes = classesOf(state), design: Obj = {}, own = grounds[index];
    const picture = cssUrl(state.backgroundImage), gradient = cssGradient(state.backgroundImage);
    if (picture) design.background = { type: "image", src: localPath(picture), ...(/contain/.test(String(state.backgroundSize ?? "")) ? { fit: "contain" } : {}) };
    else if (gradient) design.background = gradient;
    else if (own && own !== look.background) design.background = { type: "solid", color: own };
    else if (inverted[index] !== mostly && !own) design.variant = dark ? "light1" : "dark1";
    for (const { selectors, declarations } of rules)
      if (!design.background && selectors.some((selector) => { const name = /^section\.([\w-]+)$/.exec(selector)?.[1]; return name && classes.has(name); })) {
        const color = cssColor(declarations["background-color"] ?? declarations.background);
        if (color && color !== look.background) design.background = { type: "solid", color };
      }
    // A picture with light words on it stands behind dark ground.
    const text = texts[index];
    if (text && isRecord(design.background ?? slide.design?.background)) { const ground = (design.background ?? slide.design.background) as Obj; if (ground.type === "image") ground.appearance ??= isDark(text) ? "light" : "dark"; if (!design.background) design.background = ground; }
    if (classes.has("lead") && !look.centered) { design.align = "center"; design.title = { align: "center" }; slide.composition ??= { anchor: { y: "middle" } }; }
    if (Object.keys(design).length) slide.design = { ...slide.design, ...design, ...(slide.design?.background && !design.background ? { background: slide.design.background } : {}) };
    const transition = TRANSITIONS[oneLine(state.transition)?.split(" ")[0] ?? ""];
    if (transition) slide.design = { ...slide.design, transition };
  });
}
const TRANSITIONS: Record<string, string> = { fade: "fade", "fade-out": "fade", push: "push", slide: "push", cover: "cover", wipe: "wipe", "wipe-in": "wipe", none: "none" };

/** `header`, `footer` and `paginate` as the header and footer of the deck, with what differs on single slides. */
function furniture(document: Obj, states: readonly Obj[]): void {
  const zone = (value: unknown): Obj | undefined => {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) return undefined;
    const picture = /^!\[[^\]]*\]\(\s*<?([^)>\s]+)>?[^)]*\)\s*/.exec(text), rest = plainOf(parseInline(picture ? text.slice(picture[0].length) : text)).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
    return picture || rest ? { ...(picture ? { image: localPath(picture[1]!) } : {}), ...(rest ? { text: rest } : {}) } : undefined;
  };
  const numbered = (state: Obj) => state.paginate === true || state.paginate === "true" || state.paginate === "hold";
  hoist(document, states.map((state) => { const start = zone(state.header); return start ? { start } : undefined; }), "header");
  hoist(document, states.map((state) => { const start = zone(state.footer); return start || numbered(state) ? { ...(start ? { start } : {}), ...(numbered(state) ? { end: { text: "{{slide.number}}" } } : {}) } : undefined; }), "footer");
}
