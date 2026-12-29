// fromSlidev: a Slidev deck as an OPF deck. Internal module of `@openpresentation/opf/slidev`.
import { type Obj, isRecord, plainOf } from "../convert/shared.js";
import { fenceClose, fenceStart } from "../markdown/parse.js";
import type { Line } from "../markdown/support.js";
import { type ContentHost, type Item, blocksOf, itemsOf, keptBlocks, lost, openers, placeContent, takeHeadings, treeOf } from "./content.js";
import { type Look, cssColor, cssGradient, cssUrl, designOf } from "./css.js";
import { restoreAll } from "./kept.js";
import { Ctx, type FromSlideToolOptions, type FromSlideToolResult, SlideNumbers, checkInput, dimensionsOf, finished, localPath, looseYaml, oneLine, sourceLines, takeComments, takeReferences, wordsOf } from "./read.js";

export const SLIDEV_THEMES: Record<string, { light: Look; dark: Look }> = {
  default: { light: { background: "#FFFFFF", text: "#181818", accent: "#5D8392", font: "Nunito Sans", codeFont: "Fira Code" }, dark: { background: "#121212", text: "#E8E8E8", accent: "#5D8392", font: "Nunito Sans", codeFont: "Fira Code" } },
  seriph: { light: { background: "#FFFFFF", text: "#181818", accent: "#5D8392", font: "PT Serif", codeFont: "Fira Code" }, dark: { background: "#121212", text: "#E8E8E8", accent: "#5D8392", font: "PT Serif", codeFont: "Fira Code" } },
};

interface Part {
  front: Obj;
  lines: Line[];
  start: number;
  end: number;
}

/** Slidev's own way of cutting a file: `---` ends a slide, and text right under it is the front matter of the next one. */
function partsOf(ctx: Ctx, lines: readonly Line[]): Part[] {
  const parts: Part[] = [];
  let from = 0, content = 0, front: Obj = {}, comment = false;
  const cut = (end: number) => {
    if (from === end) return;
    let body = lines.slice(content, end);
    // A slide may also keep its front matter in a first code block of YAML.
    const first = body.findIndex((line) => line.text.trim()), open = first >= 0 ? /^\s*```ya?ml\s*$/.test(body[first]!.text) : false;
    if (open && !Object.keys(front).length) {
      const close = body.findIndex((line, index) => index > first && /^\s*```\s*$/.test(line.text)), value = close > 0 ? looseYaml(body.slice(first + 1, close).map((line) => line.text).join("\n")) : undefined;
      if (value) { front = value; body = body.slice(close + 1); }
    }
    parts.push({ front, lines: body, start: lines[from]!.start, end: lines[end - 1]!.end });
    from = content = end + 1;
    front = {};
  };
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i]!.text.trimEnd();
    if (comment) { if (text.includes("-->")) comment = false; continue; }
    if (text.startsWith("---")) {
      cut(i);
      from = content = i + 1;
      if (text[3] !== "-" && lines[i + 1]?.text.trim()) {
        const start = i;
        for (i++; i < lines.length && lines[i]!.text.trimEnd() !== "---"; i++);
        const yaml = lines.slice(start + 1, i), value = looseYaml(yaml.map((line) => line.text).join("\n"));
        from = start;
        content = i + 1;
        front = value ?? {};
        if (!value && yaml.some((line) => line.text.trim())) ctx.report("slidev/front-matter", "warning", "The lines right under `---` are read as the slide's settings, and these are not valid settings, so they were left out.", "Add an empty line after `---` if they are slide content.", { start: yaml[0]!.start, end: yaml.at(-1)!.end });
      }
      continue;
    }
    const open = fenceStart(text);
    if (open) {
      const close = fenceClose(open.fence);
      let end = i + 1;
      while (end < lines.length && !close.test(lines[end]!.text)) end++;
      if (end < lines.length) i = end;
      continue;
    }
    const at = text.lastIndexOf("<!--");
    if (at >= 0 && !text.includes("-->", at)) comment = true;
  }
  if (from < lines.length) cut(lines.length);
  return parts;
}

const TRANSITIONS: Record<string, string> = { fade: "fade", "fade-out": "fade", "slide-left": "push", "slide-right": "push", "slide-up": "push", "slide-down": "push", "view-transition": "fade", none: "none" };

/** Convert a Slidev deck to an OPF deck. Never throws for malformed content; read `valid` and `findings`. */
export function fromSlidev(markdown: string, options: FromSlideToolOptions = {}): FromSlideToolResult {
  checkInput(markdown, options, "fromSlidev");
  const ctx = new Ctx(markdown), numbers = new SlideNumbers(), keeps: (Obj | undefined)[] = [], references = new Map<string, string>();
  const parts = partsOf(ctx, takeReferences(sourceLines(markdown), references)), head: Obj = parts[0]?.front ?? {}, slides: Obj[] = [];
  const shown = parts.filter((part) => part.front.disabled !== true), aliases = new Map(shown.flatMap((part, index) => (oneLine(part.front.routeAlias) ? [[oneLine(part.front.routeAlias)!, index + 1] as const] : [])));
  const own = isRecord(head.opf) ? head.opf : {}, dark = head.colorSchema === "dark", shared = isRecord(head.defaults) ? head.defaults : {};
  const source = (url: string) => localPath(url, "./public/");

  for (const [index, part] of shown.entries()) {
    const path = `/slides/${index}`, front: Obj = { ...shared, ...part.front }, slide: Obj = {}, kept: Obj = isRecord(front.opfSlide) ? front.opfSlide : {}, range = { start: part.start, end: part.end };
    ctx.ranges.set(path, range);
    const { lines, comments } = takeComments(part.lines), note = comments.find((comment) => comment.last)?.text.replace(/\[click(?::\d+)?\]/g, "").trim();
    const host: ContentHost = {
      ctx, tool: "slidev", path, source, tag: (text) => { slide.tag = text; }, kept: keptBlocks(kept),
      link: (url) => { const to = /^(?:#?\/)?([\w-]+)$/.exec(url)?.[1], number = to === undefined ? 0 : /^\d+$/.test(to) ? Number(to) : (aliases.get(to) ?? 0); return number ? numbers.link(number) : /^(?:https?:|mailto:|tel:|slide:)/i.test(url) ? url : undefined; },
    };
    if (front.src) lost(host, `The slides of the other file ${JSON.stringify(front.src)}`, range);
    const items = itemsOf(treeOf(lines), host, references), layout = oneLine(front.layout) ?? (index === 0 ? "cover" : "default"), classes = wordsOf(front.class).join(" ").split(/\s+/);
    const slots = new Map<string, Item[]>([["default", []]]);
    let slot = slots.get("default")!;
    for (const item of items) if (item.kind === "slot") { slot = slots.get(item.name) ?? []; slots.set(item.name, slot); } else slot.push(item);
    const main = slots.get("default")!, columns = layout === "two-cols" ? [main, slots.get("right") ?? []] : layout === "two-cols-header" ? [slots.get("left") ?? [], slots.get("right") ?? []] : undefined;
    // In two columns the title that opens the left one is the slide's.
    const headings = takeHeadings(main);
    Object.assign(slide, headings);
    if (headings.title !== undefined) ctx.ranges.set(`${path}/title`, range);
    openers(slide, main, layout === "cover" || layout === "intro");
    let content = main;
    if (columns?.some((column) => column.length)) {
      const sides = columns.filter((column) => column.length), pair: Item = { kind: "columns", columns: sides, tracks: sides.length, range };
      content = [...(layout === "two-cols-header" ? main : []), ...(sides.length > 1 ? [pair] : sides[0]!), ...(slots.get("bottom") ?? [])];
      for (const [name, rest] of slots) if (!["default", "left", "right", "bottom"].includes(name)) content.push(...rest);
    } else for (const [name, rest] of slots) if (name !== "default") content = [...content, ...rest];

    const ground = oneLine(front.background) ?? oneLine(front.backgroundImage), picture = isRecord(front.image) ? oneLine(front.image.src) : oneLine(front.image), size = oneLine(front.backgroundSize);
    const placed = /^(image|iframe)-(left|right)$/.exec(layout), url = oneLine(front.url), placement = { edge: placed?.[2] === "left" ? "start" : "end", size: 0.5 };
    if (placed?.[1] === "image" && picture) slide.blocks = [{ image: size === "contain" ? { src: source(picture), fit: "contain" } : source(picture), placement }];
    else if (url && /^https:/.test(url) && /^iframe/.test(layout)) {
      // A frame has no place at the slide's edge in OPF, as a picture has: it stands in a column beside the words.
      const frame: Item = { kind: "block", payload: { embed: url }, range };
      content = !placed || !content.length ? [...content, frame] : [{ kind: "columns", columns: placed[2] === "left" ? [[frame], content] : [content, [frame]], tracks: 2, range }];
    }
    else if (url && /^iframe/.test(layout)) lost(host, "A frame that shows a page without an https address", range);
    const background = layout === "image" && picture ? picture : ground;
    if (background) setBackground(slide, background, layout === "cover" || layout === "intro" || layout === "section", size, source);

    if (layout === "quote" && slide.title !== undefined && !slide.blocks) {
      const texts = blocksOf(content);
      const credit = [slide.subtitle, ...texts.map(({ payload }) => payload.text)].filter((text) => text !== undefined).map((text) => plainOf(text));
      if (texts.every(({ payload }) => payload.text !== undefined) && credit.length <= 1) {
        content = [{ kind: "block", payload: { quote: { text: plainOf(slide.title).replace(/^["“](.*)["”]$/s, "$1"), ...(credit.length ? { attribution: credit[0]!.replace(/^\s*(?:—|–|--|-)\s*/, "") } : {}) } }, range }];
        delete slide.title;
        delete slide.subtitle;
      }
    }
    if (layout === "end" && slide.title === undefined && !content.length) slide.title = "END";
    placeContent(slide, content, ctx, path);
    const opf = LAYOUTS[layout];
    if (opf && !slide.blocks && !(opf === "statement" && Object.keys(slide).some((key) => !["title", "subtitle", "text"].includes(key)))) slide.layout = opf;
    if (layout === "center" || (classes.includes("text-center") && !opf)) { slide.design = { ...slide.design, align: "center", title: { align: "center" } }; if (layout === "center") slide.composition ??= { anchor: { y: "middle" } }; }
    const transition = oneLine(isRecord(front.transition) ? front.transition.name : front.transition)?.replace(/\|.*/, "").trim();
    if (transition && index > 0 && TRANSITIONS[transition]) slide.design = { ...slide.design, transition: TRANSITIONS[transition] };
    if (front.hide === true) slide.hidden = true;
    if (note) slide.notes = note;
    slides.push(slide);
    keeps.push(Object.keys(kept).length ? kept : undefined);
  }
  numbers.finish(slides);
  slides.splice(0, slides.length, ...restoreAll(slides, keeps));

  const name = oneLine(head.title), description = oneLine(typeof head.info === "string" ? head.info.split(/\n+/).filter((line) => !/^\s*#/.test(line)).join(" ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1") : head.description), author = wordsOf(head.author), keywords = wordsOf(head.keywords), language = isRecord(head.htmlAttrs) ? oneLine(head.htmlAttrs.lang) : undefined;
  const document: Obj = {
    ...(options.defaults ?? {}), ...(name ? { name } : {}), ...(description ? { description } : {}), ...(author.length ? { author: author.length > 1 ? author : author[0] } : {}), ...(keywords.length ? { keywords } : {}),
    ...(language && /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/.test(language) ? { language } : {}),
  };
  if (Object.keys(own).length) Object.assign(document, own, { slides });
  else {
    document.slides = slides;
    const theme = SLIDEV_THEMES[(oneLine(head.theme) ?? "default").replace(/^@slidev\/theme-/, "")] ?? SLIDEV_THEMES.default!, look = dark ? theme.dark : theme.light;
    const fonts = isRecord(head.fonts) ? head.fonts : {}, family = (value: unknown) => wordsOf(value)[0]?.replace(/^["']|["']$/g, "");
    const primary = isRecord(head.themeConfig) ? cssColor(head.themeConfig.primary) : undefined;
    const sans = family(fonts.sans), code = family(fonts.mono);
    document.design = { ...document.design, ...designOf({ ...look, ...(sans ? { font: sans } : {}), ...(code ? { codeFont: code } : {}), ...(primary ? { accent: primary } : {}) }) };
    const ratio = /^(\d+(?:\.\d+)?)(?:\s*[/:x]\s*(\d+(?:\.\d+)?))?$/.exec(oneLine(head.aspectRatio) ?? ""), dimensions = ratio ? dimensionsOf(Number(ratio[1]), Number(ratio[2] ?? 1)) : undefined;
    if (dimensions) document.design.dimensions = dimensions;
    const deckTransition = TRANSITIONS[oneLine(head.transition)?.replace(/\|.*/, "").trim() ?? ""];
    if (deckTransition && deckTransition !== "none") document.design.transition = deckTransition;
  }
  const { slides: ordered, assets, ...rest } = document;
  return finished(ctx, { ...rest, slides: ordered, ...(assets === undefined ? {} : { assets }) }, options, "slidev");
}

const LAYOUTS: Record<string, string> = { cover: "cover", intro: "cover", section: "section", statement: "statement", fact: "statement", quote: "quote", end: "closing" };

function setBackground(slide: Obj, value: string, opener: boolean, size: string | undefined, source: (url: string) => string): void {
  const color = cssColor(value), gradient = cssGradient(value);
  // Slidev darkens the picture behind an opening slide and sets its words in white.
  const background = color ? { type: "solid", color } : gradient ?? { type: "image", src: source(cssUrl(value) ?? value), ...(size === "contain" ? { fit: "contain" } : {}), ...(opener ? { appearance: "dark", overlay: { color: "#000000", opacity: 0.4 } } : {}) };
  slide.design = { ...slide.design, background };
}
