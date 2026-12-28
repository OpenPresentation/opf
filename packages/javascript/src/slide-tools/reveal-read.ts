// fromReveal: a reveal.js page as an OPF deck. Internal module of `@openpresentation/opf/reveal`.
import { type Obj, isRecord } from "../convert/shared.js";
import type { Line, Range } from "../markdown/support.js";
import { type ContentHost, type Item, hoist, itemsOf, keptBlocks, lost, placeContent, readPayload, takeHeadings, treeOf } from "./content.js";
import { type CssRule, type Look, cssColor, cssGradient, cssUrl, declarationsOf, designOf, isDark, lookOf, readCss } from "./css.js";
import { type HtmlElement, elementsOf, isElement, parseHtml, textOf } from "./html.js";
import { restoreAll } from "./kept.js";
import { Ctx, type FromSlideToolOptions, type FromSlideToolResult, SlideNumbers, checkInput, dimensionsOf, finished, localPath, oneLine, sourceLines, takeComments, takeReferences } from "./read.js";

const CAPS = { caps: true, centered: true }, PLAIN = { centered: true };
export const REVEAL_THEMES: Record<string, Look> = {
  black: { background: "#191919", text: "#FFFFFF", accent: "#42AFFA", font: "Source Sans Pro", ...CAPS },
  white: { background: "#FFFFFF", text: "#222222", accent: "#2A76DD", font: "Source Sans Pro", ...CAPS },
  "black-contrast": { background: "#000000", text: "#FFFFFF", accent: "#42AFFA", font: "Source Sans Pro", ...CAPS },
  "white-contrast": { background: "#FFFFFF", text: "#000000", accent: "#2A76DD", font: "Source Sans Pro", ...CAPS },
  league: { background: "#1C1E20", text: "#EEEEEE", accent: "#13DAEC", font: "Lato", headingFont: "League Gothic", ...CAPS },
  beige: { background: "#F7F3DE", text: "#333333", accent: "#8B743D", font: "Lato", headingFont: "League Gothic", ...CAPS },
  night: { background: "#111111", text: "#EEEEEE", accent: "#E7AD52", font: "Open Sans", headingFont: "Montserrat", ...PLAIN },
  serif: { background: "#F0F1EB", text: "#000000", heading: "#383D3D", accent: "#51483D", font: "Palatino Linotype", ...PLAIN },
  simple: { background: "#FFFFFF", text: "#000000", accent: "#00008B", font: "Lato", headingFont: "News Cycle", ...CAPS },
  solarized: { background: "#FDF6E3", text: "#657B83", heading: "#586E75", accent: "#268BD2", font: "Lato", headingFont: "League Gothic", ...CAPS },
  moon: { background: "#002B36", text: "#93A1A1", heading: "#EEE8D5", accent: "#268BD2", font: "Lato", headingFont: "League Gothic", ...CAPS },
  sky: { background: "#F7FBFC", text: "#333333", accent: "#2A76DD", font: "Open Sans", headingFont: "Quicksand", ...CAPS },
  blood: { background: "#222222", text: "#EEEEEE", accent: "#AA2233", font: "Ubuntu", ...CAPS },
  dracula: { background: "#191919", text: "#F8F8F2", accent: "#BD93F9", ...PLAIN },
};
const TRANSITIONS: Record<string, string> = { slide: "push", fade: "fade", convex: "push", concave: "push", zoom: "fade", none: "none" };

interface Section {
  attrs: Record<string, string>;
  element: HtmlElement;
  /** The Markdown the slide is written in, in place of HTML. */
  markdown?: Line[];
  notes?: string;
}

/** The slides in reading order: a stack of vertical slides reads from top to bottom. */
function sectionsOf(root: HtmlElement, ctx: Ctx, outside: (element: HtmlElement, attrs: Record<string, string>) => void): Section[] {
  const found: Section[] = [];
  const visit = (section: HtmlElement, inherited: Record<string, string>): void => {
    const attrs = { ...inherited, ...section.attrs }, inner = section.children.filter((child): child is HtmlElement => isElement(child) && child.name === "section");
    if (inner.length) {
      const passed = Object.fromEntries(Object.entries(section.attrs).filter(([key]) => /^data-(?:background|transition|visibility)/.test(key)));
      for (const child of inner) visit(child, passed);
      return;
    }
    if ("data-markdown" in section.attrs) {
      if (section.attrs["data-markdown"]) outside(section, attrs);
      else found.push(...markdownSections(section, attrs, ctx));
      return;
    }
    found.push({ attrs, element: section });
  };
  for (const child of root.children) if (isElement(child) && child.name === "section") visit(child, {});
  return found;
}

function markdownSections(section: HtmlElement, attrs: Record<string, string>, ctx: Ctx): Section[] {
  const holder = section.children.find((child): child is HtmlElement => isElement(child) && (child.name === "textarea" || child.name === "script")) ?? section;
  const text = holder.children.map(textOf).join(""), at = Math.max(0, ctx.source.indexOf(text.trim().slice(0, 200), section.range.start));
  const from = at + 0 - (/^\s*/.exec(text)![0].length), lines = sourceLines(text).map((line) => ({ ...line, start: Math.max(0, from + line.start), end: Math.max(0, from + line.end) }));
  // The Markdown may be indented like the HTML around it.
  const indent = Math.min(...lines.filter((line) => line.text.trim()).map((line) => /^[ \t]*/.exec(line.text)![0].length));
  const body = lines.map((line) => ({ ...line, text: line.text.slice(Number.isFinite(indent) ? indent : 0) }));
  const pattern = (value: string | undefined): RegExp | undefined => { if (value === undefined) return undefined; try { return value.length > 200 ? undefined : new RegExp(`^(?:${value.replace(/^\^|\$$/g, "").replace(/\\r\?\\n|\\r|\\n|\r?\n/g, "")})$`); } catch { return undefined; } };
  const across = pattern(attrs["data-separator"]) ?? /^---$/, down = pattern(attrs["data-separator-vertical"]), noted = (() => { try { return new RegExp(attrs["data-separator-notes"] ?? "^\\s*notes?:", "i"); } catch { return /^\s*notes?:/i; } })();
  const slides: Line[][] = [[]];
  let fence = false;
  for (const line of body) {
    if (/^\s*(?:```|~~~)/.test(line.text)) fence = !fence;
    if (!fence && (across.test(line.text.trimEnd()) || down?.test(line.text.trimEnd()))) slides.push([]);
    else slides.at(-1)!.push(line);
  }
  const passed = Object.fromEntries(Object.entries(attrs).filter(([key]) => !/^data-(?:markdown|separator|charset)/.test(key)));
  return slides.map((part) => {
    const split = part.findIndex((line) => noted.test(line.text)), notes = split < 0 ? undefined : part.slice(split).map((line, index) => (index ? line.text : line.text.replace(noted, ""))).join("\n").trim();
    return { attrs: passed, element: section, markdown: split < 0 ? part : part.slice(0, split), ...(notes ? { notes } : {}) };
  });
}

/** One plain setting of `Reveal.initialize({ ... })`. */
function setting(script: string, name: string): string | undefined {
  const found = new RegExp(`(?:^|[\\s,{])["']?${name}["']?\\s*:\\s*(?:"([^"\\n]*)"|'([^'\\n]*)'|([\\w.%-]+))`).exec(script);
  return found?.slice(1).find((part) => part !== undefined);
}

/** Convert a reveal.js page (or its `<section>` elements alone) to an OPF deck. Never throws for malformed content; read `valid` and `findings`. */
export function fromReveal(html: string, options: FromSlideToolOptions = {}): FromSlideToolResult {
  checkInput(html, options, "fromReveal");
  const ctx = new Ctx(html), numbers = new SlideNumbers(), keeps: (Obj | undefined)[] = [], page = parseHtml(html), elements = [...elementsOf(page)], rules: CssRule[] = [], slides: Obj[] = [];
  const classed = (name: string) => elements.find((element) => (element.attrs.class ?? "").split(/\s+/).includes(name));
  const root = classed("slides") ?? classed("reveal") ?? elements.find((element) => element.children.some((child) => isElement(child) && child.name === "section")) ?? page;
  for (const element of elements) if (element.name === "style") rules.push(...readCss(textOf(element)));
  const script = elements.filter((element) => element.name === "script" && !element.attrs.src).map(textOf).join("\n").replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/[^\n]*/g, "");
  const sheet = elements.filter((element) => element.name === "link").map((element) => /(?:^|\/)theme\/([\w-]+?)(?:\.min)?\.css/.exec(element.attrs.href ?? "")?.[1]).find(Boolean);
  const saved = elements.find((element) => element.name === "script" && element.attrs.id === "opf-deck"), own = saved ? readPayload(textOf(saved)) : undefined;
  const columnClasses = new Set(rules.flatMap(({ selectors, declarations }) => (/^(?:inline-)?(?:flex|grid)$/.test(declarations.display ?? "") && !/^column/.test(declarations["flex-direction"] ?? "") ? selectors.flatMap((selector) => /\.([\w-]+)$/.exec(selector)?.[1] ?? []) : [])));

  const sections = sectionsOf(root, ctx, (section, attrs) => ctx.report("reveal/left-out", "warning", `The slides of the other file ${JSON.stringify(attrs["data-markdown"])} are not in this page, so they were left out.`, "Convert that file too, or paste its Markdown into the page.", section.range));
  const anchors = new Map(sections.flatMap((section, index) => (section.attrs.id ? [[section.attrs.id, index + 1] as const] : [])));
  for (const section of sections) {
    const index = slides.length, path = `/slides/${index}`, slide: Obj = {}, notes: string[] = [], range: Range = section.markdown?.length ? { start: section.markdown[0]!.start, end: section.markdown.at(-1)!.end } : section.element.range;
    let attrs = section.attrs;
    ctx.ranges.set(path, range);
    const kept = attrs["data-opf-slide"] ? (readPayload(attrs["data-opf-slide"]) ?? {}) : {};
    const host: ContentHost = {
      ctx, tool: "reveal", path, columnClasses, tag: (text) => { slide.tag = text; }, kept: keptBlocks(kept),
      source: (url) => localPath(url),
      link: (url) => { const to = /^#\/?([^/]+)/.exec(url)?.[1], number = to === undefined ? 0 : (anchors.get(to) ?? (/^\d+$/.test(to) ? Number(to) + 1 : 0)); return number ? numbers.link(number) : /^(?:https?:|mailto:|tel:|slide:)/i.test(url) ? url : undefined; },
      notes: (text) => { if (text) notes.push(text); },
    };
    let items: Item[];
    if (section.markdown) {
      const references = new Map<string, string>(), { lines, comments } = takeComments(takeReferences(section.markdown, references));
      for (const { text } of comments) { const settings = /^\s*\.slide:\s*([\s\S]*)$/.exec(text)?.[1]; if (settings) { const [holder] = parseHtml(`<i ${settings}></i>`).children; if (holder && isElement(holder)) attrs = { ...attrs, ...holder.attrs }; } }
      items = itemsOf(treeOf(lines), host, references);
      if (section.notes) notes.push(section.notes);
    } else items = itemsOf(section.element, host);
    if (attrs["data-notes"]) notes.unshift(attrs["data-notes"]);

    const headings = takeHeadings(items);
    Object.assign(slide, headings);
    if (headings.title !== undefined) ctx.ranges.set(`${path}/title`, range);
    placeContent(slide, items, ctx, path);
    if (attrs.id && /^[A-Za-z][\w-]*$/.test(attrs.id)) slide.id = attrs.id;
    const ground = backgroundOf(attrs, declarationsOf(attrs.style ?? ""));
    if (attrs["data-background-video"]) lost(host, "A video behind the slide", range);
    if (attrs["data-background-iframe"]) lost(host, "A page behind the slide", range);
    const transition = TRANSITIONS[attrs["data-transition"]?.split(/[\s-]/)[0] ?? ""];
    if (ground || transition) slide.design = { ...slide.design, ...(ground ? { background: ground } : {}), ...(transition ? { transition } : {}) };
    if (attrs["data-visibility"] === "hidden") slide.hidden = true;
    if (notes.length) slide.notes = notes.join("\n\n");
    slides.push(slide);
    keeps.push(Object.keys(kept).length ? kept : undefined);
  }
  const ids = new Set<string>();
  for (const slide of slides) if (slide.id) if (ids.has(slide.id)) delete slide.id; else ids.add(slide.id);
  numbers.finish(slides);
  slides.splice(0, slides.length, ...restoreAll(slides, keeps));

  const meta = (name: string) => oneLine(elements.find((element) => element.name === "meta" && element.attrs.name?.toLowerCase() === name)?.attrs.content);
  const heading = elements.find((element) => element.name === "title"), name = heading ? oneLine(textOf(heading)) : undefined, author = meta("author"), description = meta("description"), language = elements.find((element) => element.name === "html")?.attrs.lang;
  const document: Obj = { ...(options.defaults ?? {}), ...(name ? { name } : {}), ...(description ? { description } : {}), ...(author ? { author } : {}), ...(language && /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/.test(language) ? { language } : {}) };
  // A page that OPF wrote has the deck's own facts in full; the page's language and title may be stand-ins.
  if (own) { for (const key of ["name", "language", "description", "author"]) if (!(key in own)) delete document[key]; Object.assign(document, own, { slides }); }
  else {
    document.slides = slides;
    const look = lookOf(rules, sheet === undefined ? { centered: true } : (REVEAL_THEMES[sheet] ?? { centered: true }), [".reveal", "body", ".reveal-viewport", ".reveal .slides", ".reveal .slides section", ":root"]);
    document.design = { ...document.design, ...designOf(look) };
    if (setting(script, "center") !== "false") document.slides.forEach((slide: Obj) => { slide.composition = { ...slide.composition, anchor: { y: "middle" } }; });
    const width = Number(setting(script, "width") ?? 960), height = Number(setting(script, "height") ?? 700), dimensions = dimensionsOf(width, height);
    if (dimensions) document.design.dimensions = dimensions;
    const transition = TRANSITIONS[setting(script, "transition") ?? ""];
    if (transition && transition !== "none") document.design.transition = transition;
    const numbered = setting(script, "slideNumber");
    if (numbered && numbered !== "false") hoist(document, slides.map(() => ({ end: { text: "{{slide.number}}" } })), "footer");
    // A slide whose ground turns the other way takes the other set of words.
    const dark = look.background ? isDark(look.background) : false;
    for (const slide of slides) {
      const ground = slide.design?.background as Obj | undefined;
      if (ground?.type === "image" && !ground.appearance) ground.appearance = dark ? "dark" : "light";
    }
  }
  const { slides: ordered, assets, ...rest } = document;
  return finished(ctx, { ...rest, slides: ordered, ...(assets === undefined ? {} : { assets }) }, options, "reveal");
}

function backgroundOf(attrs: Record<string, string>, css: Record<string, string>): Obj | undefined {
  const short = attrs["data-background"], picture = attrs["data-background-image"] ?? (short && !cssColor(short) && !cssGradient(short) ? short : undefined);
  const src = picture && (cssUrl(picture) ?? picture.split(",")[0]!.trim()), opacity = Number(attrs["data-background-opacity"]);
  if (src) return { type: "image", src: localPath(src), ...(attrs["data-background-size"] === "contain" ? { fit: "contain" } : {}), ...(opacity > 0 && opacity < 1 ? { opacity } : {}) };
  const gradient = cssGradient(attrs["data-background-gradient"] ?? short);
  if (gradient) return gradient;
  const color = cssColor(attrs["data-background-color"] ?? short ?? css["background-color"]);
  return color ? { type: "solid", color } : undefined;
}
