// One OPF slide as the page of another tool: its words as Markdown or HTML that stays easy to edit, the rest as pictures, and a style
// sheet that puts every part where OPF draws it. Internal module of the Marp, Slidev and reveal.js writers.
import { type Obj, type Run, isRecord, own, plainOf, runText, runsOf } from "../convert/shared.js";
import { codeSpan, escapeInline, escapeLineStart } from "../markdown/inline.js";
import { mathBox } from "../math-layout.js";
import { type RevealPlace, type SlideReveal, revealPlace } from "../reveals.js";
import { cssColor, isDark } from "./css.js";
import { type Box, type DrawnLine, type Panel, around, bottom, boundsOf, cutSvg, drawnRun, layerOf, waitsIn, linesOf, panelAt, panelOf, pathOf, right, smallCaps, within } from "./drawn.js";
import { type HtmlElement, elementsOf, isElement } from "./html.js";

export type Css = Record<string, string>;
export interface PageItem { path: string; field: string; payload: Obj; box: Box; frameBox?: Box; blockSurface?: number; alignment?: string; listColumns?: { box: Box }[]; image?: Obj; metricRecord?: unknown; text?: Obj }
export interface Page {
  /** The words of the page, without its header, footer and notes. */
  body: string;
  /** Selector to declarations. Selectors are inside the slide; `&` is the slide itself. */
  css: Map<string, Css>;
  /** The background: one color, and a picture of what else stands behind the words. */
  color?: string;
  ground?: string;
  header: Part[];
  footer: Part[];
  /** The block of the slide each block of the page stands for, in the page's order. */
  order: string[];
  /** Payloads by the address of the picture that stands for them. */
  pictures: Map<string, Obj>;
  /** The click of each part that waits for one, in the page's order. */
  waits: number[];
}
/** How a tool shows the parts of a slide one click at a time. */
export interface Steps {
  /** Content that comes with a click. */
  wrap(content: string, place: RevealPlace): string;
  /** A Markdown list whose points come one click after another; the first comes with the click `first`. */
  list?(content: string, first: number): string;
  /** The attributes of a point of an HTML list. */
  point?(place: RevealPlace): string;
  /** The tool takes a list marker for a point that waits. */
  markers?: boolean;
}
export interface Part { text: string; zone: string; number: boolean; /** The words with their placeholders, where a number stands among them. */ pattern?: string }
export interface PageHost {
  /** Markdown, or HTML for a page that is HTML. */
  markdown: boolean;
  index: number;
  slide: Obj;
  width: number;
  height: number;
  rtl: boolean;
  items: PageItem[];
  furniture: Obj[];
  root: HtmlElement;
  /** The drawing with its text as outlines, for the pictures. */
  outlined(): HtmlElement;
  /** Add a file beside the deck and give its address. */
  media(content: string, name: string): string;
  /** The address of a picture or clip of the deck. */
  asset(src: string): string | undefined;
  link(url: string): string | undefined;
  /** Whether a web page can show inside a slide. */
  frames: boolean;
  /** A mermaid diagram the tool draws itself. */
  mermaid?: boolean;
  /** The clicks of the slide, where the tool can show them. */
  reveal?: SlideReveal;
  steps?: Steps;
  ink(color: string): string;
  lost(what: string, path: string): void;
}

const px = (value: number): string => { const rounded = Math.round(value * 10) / 10; return rounded === 0 ? "0" : `${rounded}px`; };
export const escapeHtml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const attribute = (text: string): string => escapeHtml(text).replaceAll('"', "&quot;").replace(/\s*\n\s*/g, " ");
/** A drawn font list with every family name in quotes. */
export const fontStack = (family: string): string => family.split(",").map((name) => name.trim().replace(/["'\\]/g, "")).filter(Boolean).map((name) => (/^(?:sans-serif|serif|monospace|system-ui|cursive)$/.test(name) ? name : `"${name}"`)).join(", ");

interface Cell { box: Box; item?: Item; cells?: Cell[]; way: "item" | "column" | "row" | "free"; panel?: Panel; loose?: boolean }
interface Item extends PageItem { lines: DrawnLine[]; ink: Box; drawing?: string; layers?: { address: string; place: RevealPlace }[]; spill?: Box }

export function pageOf(host: PageHost): Page {
  return new Writer(host).page();
}

class Writer {
  private readonly css = new Map<string, Css>();
  private readonly order: string[] = [];
  private readonly pictures = new Map<string, Obj>();
  private readonly prefix: string;
  private names = 0;
  private readonly waits: number[] = [];
  /** The click that the part being written already waits for. */
  private now = 0;
  private readonly equations = new Map<Item, number>();
  private kinds = new Map<string, number>();
  constructor(private readonly host: PageHost) {
    this.prefix = `slides.${host.index}`;
  }

  page(): Page {
    const { host } = this, items = host.items.map((item) => this.measured(item)).filter((item) => item !== undefined);
    const { color, ground } = this.ground(items);
    this.rule("&", { "background-color": color, ...(host.rtl ? { direction: "rtl" } : {}) });
    for (const item of items) { const kind = tagOf(item); this.kinds.set(kind, (this.kinds.get(kind) ?? 0) + 1); }
    const bleeding = items.filter((item) => item.drawing === undefined && item.field === "image" && this.bleeds(item.box));
    const flow = items.filter((item) => !bleeding.includes(item)), root: Box = { x: 0, y: 0, width: host.width, height: host.height };
    const parts = bleeding.map((item) => this.cell({ box: item.box, item, way: "item", loose: true }, root, { y: 0 }));
    if (flow.length) {
      const tree = this.arrange(this.panels(flow)), pad = around(flow.map((item) => item.ink)), side = Math.max(0, Math.min(pad.x, host.width - right(pad)));
      const inner: Box = { x: side, y: Math.max(0, pad.y), width: host.width - 2 * side, height: host.height - pad.y };
      this.rule("&", { padding: `${px(inner.y)} ${px(side)} 0` });
      const at = { y: inner.y };
      for (const cell of tree.way === "column" ? tree.cells! : [tree]) parts.push(this.cell(cell, inner, at));
    } else this.rule("&", { padding: "0" });
    const furniture = (kind: string): Part[] => host.furniture.filter((part) => part.kind === kind && part.type === "text" && String(part.text ?? "").trim()).map((part) => ({ text: String(part.text), zone: String(part.zone), number: /slide\.number/.test(String(part.source ?? "")), ...(/slide\.number/.test(String(part.source ?? "")) && !/\{\{(?!\s*(?:slide\.number|deck\.slideCount)\s*\}\})/.test(String(part.source)) ? { pattern: String(part.source) } : {}) }));
    return { body: parts.join("\n\n"), css: this.css, color, ...(ground ? { ground } : {}), header: furniture("header"), footer: furniture("footer"), order: this.order, pictures: this.pictures, waits: this.waits };
  }

  private rule(selector: string, css: Record<string, string | undefined>): void {
    const known = this.css.get(selector) ?? {};
    for (const [key, value] of Object.entries(css)) if (value !== undefined) known[key] = value;
    this.css.set(selector, known);
  }

  private bleeds(box: Box): boolean {
    const { width, height } = this.host;
    return [box.x < 2, box.y < 2, right(box) > width - 2, bottom(box) > height - 2].filter(Boolean).length > 1;
  }

  // --- what each block needs ---------------------------------------------------------------------

  private nodesOf(path: string): HtmlElement[] {
    const found: HtmlElement[] = [];
    const visit = (node: HtmlElement): void => { for (const child of node.children) if (isElement(child)) if (within(pathOf(child), path)) found.push(child); else visit(child); };
    visit(this.host.root);
    return found;
  }

  private measured(item: PageItem): Item | undefined {
    const nodes = this.nodesOf(item.path), set = this.widthsOf(item, nodes);
    // A drawing says how wide a line is only where it stretches it; the layout knows it for all.
    const lines = nodes.flatMap((node) => linesOf(node)).map((line) => { const width = line.width ?? set.find((other) => Math.abs(other.baseline - line.baseline) < 1)?.width; return width === undefined ? line : { ...line, width }; }), words = lines.filter((line) => !line.marker);
    const ink = words.length ? { x: item.box.x, y: Math.min(...words.map((line) => topOf(line, words))), width: item.box.width, height: 0 } : { ...item.box };
    if (words.length) ink.height = Math.max(...words.map((line) => lowOf(line, words))) - ink.y;
    const shown = TEXTS.has(item.field);
    const drawn = this.drawnOnly(item, nodes);
    if (drawn) {
      // The shapes of an arranged list and the marks of an icon reach beyond the words.
      const parts = this.partsOf(item, this.host.root).filter((node) => [node, ...elementsOf(node)].some((inner) => inner.attrs["data-opf-arrangement"] !== undefined || inner.attrs["data-opf-arrangement-path"] !== undefined)).flatMap((node) => boundsOf(node) ?? []), stroke = item.field === "shape" ? (item.payload.stroke as Obj | undefined) : undefined, edge = item.field === "image" ? (Number((item.image?.stroke as Obj | undefined)?.width) || 0) / 2 : isRecord(stroke) ? (Number(stroke.width) || 1) / 2 + (stroke.sketch === undefined ? 0 : 4) : 0, box = item.field === "list" || item.field === "bullets" ? this.onSlide(around([item.box, ...parts])) : item.field === "shape" || edge ? this.reach(item, edge) : item.box;
      const spill = item.field === "shape" ? this.spill(item, box) : box;
      return { ...item, box, lines, ink: box, ...this.drawn({ ...item, box: spill }), ...(spill === box ? {} : { spill }) };
    }
    if (shown && !words.length && item.field !== "table") return undefined;
    if (item.field === "image") {
      const shown = nodes.flatMap((node) => [node, ...elementsOf(node)]).find((node) => node.name === "image"), at = shown && boundsOf(shown);
      if (at && at.width > 0 && at.x >= item.box.x - 1 && at.y >= item.box.y - 1 && right(at) <= right(item.box) + 1 && bottom(at) <= bottom(item.box) + 1) return { ...item, box: at, lines, ink: at };
    }
    const box = ["table", "code"].includes(item.field) ? around(nodes.flatMap((node) => [node, ...elementsOf(node)]).flatMap((node) => panelOf(node)?.box ?? []).concat(words.length ? [ink] : [item.box])) : shown ? ink : item.box;
    return { ...item, lines, ink: box };
  }

  private drawn(item: PageItem): { drawing: string; layers?: { address: string; place: RevealPlace }[] } {
    const parts = this.layered(item);
    return parts ? { drawing: parts.base, layers: parts.layers } : { drawing: this.picture(item) };
  }

  /** How wide each line of the block is, by its baseline. A layout without places lists them in their order. */
  private widthsOf(item: PageItem, nodes: readonly HtmlElement[]): { baseline: number; width: number }[] {
    const placed = (item.text?.placement as Obj | undefined)?.lines as { baseline: number; width: number }[] | undefined, listed = item.text?.sourceLines as { width: number }[] | undefined;
    if (placed || !listed) return placed ?? [];
    const own = nodes.flatMap((node) => linesOf(node)).filter((line) => line.path === `${item.path}.text` || line.path === item.path), body = own.some((line) => line.path !== item.path) ? own.filter((line) => line.path !== item.path) : own;
    return [...new Set(body.map((line) => line.baseline))].sort((a, b) => a - b).slice(0, listed.length).map((baseline, index) => ({ baseline, width: listed[index]!.width }));
  }

  /** Blocks whose look only a drawing keeps. */
  private drawnOnly(item: PageItem, nodes: readonly HtmlElement[]): boolean {
    const { field, payload } = item;
    // An equation that stands alone (one among words is set in its line).
    if (["chart", "timeline", "shape", "model"].includes(field) || texOf(item) !== undefined) return true;
    if (field === "diagram") return !(this.host.mermaid && mermaidOf(payload.diagram));
    if (field === "embed") return !this.host.frames;
    if (field === "video") return this.source(payload.video) === undefined;
    if (field === "image") { const value = payload.image; return this.source(value) === undefined || own(isRecord(value) ? value : {}, "callouts") || !["rect", "roundRect", "ellipse", undefined].includes((item.image?.shape as Obj | undefined)?.preset) || item.image?.stroke !== undefined || nodes.some((node) => [node, ...elementsOf(node)].some((inner) => ["filter", "clipPath", "mask"].includes(inner.name) || inner.attrs["clip-path"] || inner.attrs.filter)) || (isRecord(value) && ["crop", "recolor", "effect", "effects"].some((key) => own(value, key))); }
    if (field === "metric") return nodes.some((node) => [node, ...elementsOf(node)].some((inner) => inner.attrs["data-opf-gauge-part"] !== undefined)) || (nodes.some((node) => [...elementsOf(node)].some((inner) => inner.attrs["data-opf-metric-role"] === "pill")) && (item.frameBox !== undefined || this.boardOf(item) !== undefined)) || item.metricRecord !== undefined || nodes.some((node) => [node, ...elementsOf(node)].some((inner) => inner.name === "path" && !panelOf(inner) && (inner.attrs.d ?? "").length > 80));
    // Rows of a dataset, or cells shaded by value: the page would show neither.
    if (field === "table") return !nodes.flatMap((node) => linesOf(node)).some((line) => line.path.startsWith(`${item.path}.rows`)) || (isRecord(payload.table) && ["colorScale", "dataset"].some((key) => own(payload.table as Obj, key)));
    if (field === "list") {
      const list = (payload.list ?? payload.bullets) as unknown[];
      if (Array.isArray(list) && list.some((entry) => isRecord(entry) && entry.icon !== undefined)) return true;
      return this.host.root.children.some((node) => isElement(node) && node.attrs["data-opf-arrangement"] !== undefined && [node, ...elementsOf(node)].some((inner) => within(pathOf(inner), item.path)));
    }
    return false;
  }

  /** The block as a picture of its own, with its words as outlines. */
  private picture(item: PageItem): string {
    const root = this.host.outlined();
    return this.host.media(cutSvg(root, this.partsOf(item, root), item.box), item.field);
  }

  /** The pictures of a drawing that comes in parts: what is there first, and one for each later click. */
  private layered(item: PageItem): { base: string; layers: { address: string; place: RevealPlace }[] } | undefined {
    if (!this.host.reveal) return undefined;
    const root = this.host.outlined(), nodes = this.partsOf(item, root), first = revealPlace(this.host.reveal, item.path)?.step ?? 0, waits = waitsIn(nodes).filter((place) => place.step > first);
    if (!waits.length) return undefined;
    const cut = (keeps: (step: number) => boolean) => this.host.media(cutSvg(root, nodes.flatMap((node) => layerOf(node, keeps) ?? []), item.box), item.field);
    return { base: cut((step) => step <= first), layers: waits.map((place) => ({ address: cut((step) => step === place.step), place })) };
  }

  /** The click a cell comes with, unless what stands around it already waits for it. */
  private arrival(cell: Cell): RevealPlace | undefined {
    const { reveal, steps } = this.host, items = itemsIn(cell);
    if (!reveal || !steps || !items.length) return undefined;
    let path = items[0]!.path;
    for (const item of items.slice(1)) while (!within(item.path, path)) path = path.split(".").slice(0, -1).join(".");
    const place = revealPlace(reveal, path);
    // The points of a list alone wait by themselves.
    if (!place || place.step === this.now || (cell.way === "item" && items[0]!.drawing === undefined && this.points(items[0]!)?.[0]?.step === place.step)) return undefined;
    return place;
  }

  /** The click of each top point of a list that comes in points. */
  private points(item: Item): (RevealPlace | undefined)[] | undefined {
    const list = item.payload.list ?? item.payload.bullets;
    if (!this.host.reveal || !this.host.steps || !Array.isArray(list)) return undefined;
    const around = revealPlace(this.host.reveal, item.path), places = list.flatMap((entry, index) => ((isRecord(entry) ? Number(entry.level) || 0 : 0) === 0 ? [revealPlace(this.host.reveal!, `${item.path}.${index}`)] : []));
    return places.some((place) => place && place.step !== around?.step) ? places : undefined;
  }

  /** The room of a shape with its outline, what stands out of its frame (the tail of a callout) and its turn. */
  private reach(item: PageItem, edge: number): Box {
    const parts = item.field === "shape" ? this.partsOf(item, this.host.root).filter((node) => node.name !== "text").flatMap((node) => boundsOf(node) ?? []) : [], box = around([item.box, ...parts]);
    const angle = ((Number(item.payload.rotate) || 0) * Math.PI) / 180, cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle)), width = box.width * cos + box.height * sin + 2 * edge, height = box.width * sin + box.height * cos + 2 * edge;
    return this.onSlide({ x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height });
  }

  /** A shape's room with its shadow, glow and reflection, which do not count when the blocks are arranged. */
  private spill(item: PageItem, box: Box): Box {
    const parts = this.partsOf(item, this.host.root).flatMap((node) => [node, ...elementsOf(node)]), used = new Set(parts.flatMap((node) => /url\(#([^)]+)\)/.exec(node.attrs.filter ?? "")?.[1] ?? []));
    const areas = [...elementsOf(this.host.root)].filter((node) => node.name === "filter" && used.has(node.attrs.id ?? "") && node.attrs.filterunits === "userSpaceOnUse").map((node) => ({ x: Number(node.attrs.x), y: Number(node.attrs.y), width: Number(node.attrs.width), height: Number(node.attrs.height) })).filter((found) => Object.values(found).every(Number.isFinite));
    if (item.payload.reflection !== undefined && item.payload.reflection !== "none") areas.push({ x: box.x, y: box.y, width: box.width, height: box.height * 2.2 });
    return areas.length ? this.onSlide(around([box, ...areas])) : box;
  }

  private onSlide(box: Box): Box {
    const x = Math.max(0, box.x), y = Math.max(0, box.y);
    return { x, y, width: Math.min(this.host.width, right(box)) - x, height: Math.min(this.host.height, bottom(box)) - y };
  }

  private partsOf(item: PageItem, root: HtmlElement): HtmlElement[] {
    const found: HtmlElement[] = [], arranged = ["list", "bullets"].includes(item.field);
    // The outline and the mask of a picture have no name of their own: they stand around it in one group.
    const framed = (node: HtmlElement): boolean => { const named = [...elementsOf(node)].map(pathOf).filter((path) => path !== undefined); return item.field === "image" && node.name === "g" && named.length > 0 && named.every((path) => within(path, item.path)); };
    const visit = (node: HtmlElement): void => { for (const child of node.children) if (isElement(child)) { const holds = (region: HtmlElement) => arranged && region.attrs["data-opf-region"] !== undefined && [...elementsOf(region)].some((inner) => within(pathOf(inner), item.path)); if (within(pathOf(child), item.path) || within(child.attrs["data-opf-icon"], item.path) || holds(child) || framed(child)) found.push(child); else if (child.name !== "defs") visit(child); } };
    visit(root);
    return found;
  }

  private source(value: unknown): string | undefined {
    const src = typeof value === "string" ? value : isRecord(value) && typeof value.src === "string" ? value.src : undefined;
    return src === undefined ? undefined : this.host.asset(src);
  }

  /** The slide's color, and a picture of what stands behind and between the blocks. */
  private ground(items: readonly Item[]): { color: string; ground?: string } {
    const { root, width, height } = this.host, paths = items.map((item) => item.path), drawn = items.filter((item) => item.drawing !== undefined).map((item) => blockOf(item.path)), taken = (path: string | undefined) => paths.some((known) => within(path, known) || within(path, known.replace(/\.[a-z]+$/, "")) && /\.blocks\.\d+(?:\.surface)?$/.test(path ?? ""));
    let color = "#FFFFFF";
    const rest: HtmlElement[] = [], over: HtmlElement[] = [], marks: HtmlElement[] = [];
    let blocks = false;
    for (const node of root.children) {
      if (!isElement(node) || node.name === "defs" || node.name === "style" || node.name === "title") continue;
      const path = pathOf(node), all = [node, ...elementsOf(node)];
      if (path === `${this.prefix}.design.background` && node.name === "rect") { const panel = panelOf(node); if (panel?.fill && !panel.opacity) { color = panel.fill; rest.length = 0; continue; } }
      if (all.some((inner) => inner.attrs["data-opf-furniture-kind"] && inner.attrs["data-opf-furniture-field"] === "text")) { const pictures = all.filter((inner) => inner.name === "image"); rest.push(...pictures); continue; }
      // The circles and lines behind steps stay behind the steps' words; an icon belongs to the picture of its block.
      if (node.attrs["data-opf-steps"] !== undefined && !all.some((inner) => drawn.some((known) => within(inner.attrs["data-opf-step-path"], known)))) { rest.push(node); continue; }
      if (all.some((inner) => drawn.some((known) => within(inner.attrs["data-opf-icon"], known)))) continue;
      // A picture and its shade behind a block's words, and the mark behind a change.
      if (all.some((inner) => /\.surface\.(?:image|scrim)$/.test(pathOf(inner) ?? "")) && !all.some((inner) => items.some((item) => within(pathOf(inner), item.path)))) { rest.push(node); continue; }
      if (node.attrs["data-opf-metric-container"] !== undefined && !drawn.some((known) => within(path, known))) for (const inner of node.children) if (isElement(inner) && ![inner, ...elementsOf(inner)].some((part) => part.name === "text")) marks.push(inner);
      // Lines between blocks; the lines inside one list belong to its style.
      if (node.attrs["data-opf-region"] !== undefined) {
        const rules = this.rulesIn(node), lists = items.filter((item) => item.drawing === undefined && (item.field === "list" || item.field === "bullets") && all.some((inner) => within(pathOf(inner), item.path)));
        if (rules.length && !lists.some((item) => ((item.payload.list ?? item.payload.bullets) as unknown[]).length === rules.length + 1)) marks.push(...rules);
      }
      if (node.attrs["data-opf-region"] !== undefined || node.attrs["data-opf-surface"] !== undefined || taken(path) || all.some((inner) => taken(pathOf(inner)) || within(inner.attrs["data-opf-surface"], this.prefix))) { blocks ||= all.some((inner) => taken(pathOf(inner))); continue; }
      if (node.name === "g" && all.every((inner) => inner.name === "g")) continue;
      const bounds = blocks ? boundsOf(node) : undefined;
      (blocks && items.some((item) => bounds === undefined || meets(bounds, item.ink)) ? over : rest).push(node);
    }
    const layer = (nodes: readonly HtmlElement[], name: string): string => {
      const outlined = nodes.some((node) => [node, ...elementsOf(node)].some((inner) => inner.name === "text")) ? this.host.outlined() : root, picked = nodes.map((node) => (outlined === root || marks.includes(node) ? node : drawable(outlined)[drawable(root).indexOf(node)]!));
      return this.host.media(cutSvg(outlined, picked.filter(Boolean), { x: 0, y: 0, width, height }), name);
    };
    rest.push(...marks);
    // Shapes drawn over the blocks stay over them.
    if (over.length) this.rule("&::before", { content: '""', display: "block", position: "absolute", inset: "0", "z-index": "2", "pointer-events": "none", background: `url("${layer(over, "overlay")}") 0 0 / 100% 100% no-repeat` });
    // Plain bars become part of the style sheet, so a slide needs no picture for them.
    const bars = rest.map((node) => panelOf(node));
    if (rest.length && rest.length <= 4 && bars.every((panel) => panel?.fill && !panel.radius && !panel.stroke && !panel.opacity)) {
      this.rule("&", { "background-image": bars.map((panel) => `linear-gradient(${panel!.fill}, ${panel!.fill})`).join(", "), "background-position": bars.map((panel) => `${px(panel!.box.x)} ${px(panel!.box.y)}`).join(", "), "background-size": bars.map((panel) => `${px(panel!.box.width)} ${px(panel!.box.height)}`).join(", "), "background-repeat": "no-repeat" });
      return { color };
    }
    if (!rest.length) { this.rule("&", { "background-image": "none", "background-position": "0 0", "background-size": "auto", "background-repeat": "no-repeat" }); return { color }; }
    const ground = layer(rest, "ground");
    this.rule("&", { "background-image": `url("${ground}")`, "background-position": "0 0", "background-size": "100% 100%", "background-repeat": "no-repeat" });
    return { color, ground };
  }

  // --- the arrangement ---------------------------------------------------------------------------

  /** The blocks as cells; blocks on one panel are one cell. */
  private panels(items: readonly Item[]): Cell[] {
    const cells: Cell[] = [], boards = new Map<number, Cell>();
    for (const item of items) {
      const cell: Cell = { box: item.ink, item, way: "item" };
      if (item.blockSurface !== undefined && item.frameBox) {
        let board = boards.get(item.blockSurface);
        if (!board) { board = { box: item.frameBox, cells: [], way: "column", panel: this.pictured(item) ? undefined : panelAt(this.host.root, item.frameBox) }; boards.set(item.blockSurface, board); cells.push(board); }
        board.cells!.push(cell);
        continue;
      }
      const frame = item.frameBox ?? (item.field === "code" || item.field === "table" || item.drawing !== undefined ? undefined : item.box), drawn = item.drawing !== undefined || this.pictured(item) ? undefined : this.boardOf(item), panel = this.pictured(item) ? undefined : (frame && item.field !== "image" ? panelAt(this.host.root, frame) : undefined) ?? drawn;
      const box = panel === drawn ? drawn?.box : frame, shared = panel && cells.find((known) => known.panel && known.box.x === box!.x && known.box.y === box!.y && known.box.width === box!.width);
      if (shared) { shared.cells!.push(cell); if (!boards.has(-cells.indexOf(shared) - 1)) boards.set(-cells.indexOf(shared) - 1, shared); }
      else cells.push(panel ? { box: box!, cells: [cell], way: "column", panel } : cell);
    }
    for (const board of boards.values()) { const inner = this.arrange(board.cells!); board.cells = inner.way === "column" ? inner.cells : [inner]; }
    return cells;
  }

  /** Whether a picture stands behind the block: the ground of the slide has it. */
  private pictured(item: PageItem): boolean {
    return [...elementsOf(this.host.root)].some((node) => /\.surface\.(?:image|scrim)$/.test(pathOf(node) ?? "") && within(item.path, pathOf(node)!.replace(/\.surface\.\w+$/, "")));
  }

  /** The panel drawn for this block alone, such as the bar of a callout. */
  private boardOf(item: PageItem): Panel | undefined {
    if (["code", "table", "image"].includes(item.field)) return undefined;
    const block = blockOf(item.path);
    for (const node of elementsOf(this.host.root)) if (pathOf(node) === block) { const panel = panelOf(node); if (panel?.fill && holds(panel.box, item.box)) return panel; }
    // The panel of the region that the block stands in.
    let found: Panel | undefined;
    for (const surface of elementsOf(this.host.root)) if (/\.regions\./.test(surface.attrs["data-opf-surface"] ?? "")) for (const node of elementsOf(surface)) { const panel = panelOf(node); if (panel?.fill && holds(panel.box, item.box) && (!found || panel.box.width < found.box.width)) found = panel; }
    return found;
  }

  /** Cut the cells into rows, and rows into columns, along the empty room between them. */
  private arrange(cells: readonly Cell[]): Cell {
    if (cells.length === 1) return cells[0]!;
    const cut = (from: (box: Box) => number, to: (box: Box) => number): Cell[][] => {
      const groups: { end: number; cells: Cell[] }[] = [];
      for (const cell of [...cells].sort((a, b) => from(a.box) - from(b.box))) { const last = groups.at(-1); if (last && from(cell.box) < last.end - 3) { last.cells.push(cell); last.end = Math.max(last.end, to(cell.box)); } else groups.push({ end: to(cell.box), cells: [cell] }); }
      return groups.map((group) => group.cells);
    };
    const rows = cut((box) => box.y, bottom), box = around(cells.map((cell) => cell.box));
    if (rows.length > 1) return { way: "column", box, cells: rows.map((row) => this.arrange(row)) };
    const columns = cut((box) => box.x, right);
    if (columns.length > 1) { const placed = columns.map((column) => this.arrange(column)); return { way: "row", box, cells: this.host.rtl ? placed.reverse() : placed }; }
    return { way: "free", box, cells: [...cells] };
  }

  private name(prefix: string): string {
    this.names += 1;
    return `${prefix}${this.names}`;
  }

  /** Where a cell stands in the one around it. `at.y` is where the flow has come to. */
  private place(box: Box, inside: Box, at: { y: number }, height?: number): Css {
    const left = Math.max(0, box.x - inside.x), end = Math.max(0, right(inside) - right(box)), start = this.host.rtl ? end : left, rest = this.host.rtl ? left : end, top = box.y - at.y;
    at.y = box.y + (height ?? box.height);
    return { margin: `${px(top)} ${px(this.host.rtl ? start : rest)} 0 ${px(this.host.rtl ? rest : start)}` };
  }

  private cell(cell: Cell, inside: Box, at: { y: number }): string {
    const place = this.arrival(cell), before = this.now;
    if (!place) return this.settled(cell, inside, at);
    this.waits.push(place.step);
    this.now = place.step;
    const content = this.settled(cell, inside, at);
    this.now = before;
    // A part that stands in a place of its own has no room around it that could be uncovered.
    return this.host.steps!.wrap(content, cell.loose && place.effect === "wipe" ? { ...place, effect: "fade" } : place);
  }

  private settled(cell: Cell, inside: Box, at: { y: number }): string {
    const { host } = this;
    if (cell.way === "item") {
      const item = cell.item!, tag = tagOf(item), alone = !cell.loose && !item.layers && (this.kinds.get(tag) === 1 || tag === "h1" || tag === "h2") && !(tag === "img" && this.kinds.has("p"));
      const place = cell.loose ? { position: "absolute", left: px(cell.box.x), top: px(cell.box.y), margin: "0" } : this.place(cell.box, inside, at);
      if (alone) return this.item(item, "", place);
      const name = this.name("part");
      this.rule(`.${name}`, place);
      return this.wrap(name, this.item(item, `.${name} `, { margin: "0" }));
    }
    const name = this.name(cell.way === "row" ? "row" : cell.panel ? "card" : "part"), place = this.place(cell.box, inside, at);
    if (cell.way === "row") {
      const cells = cell.cells!, tracks = cells.map((inner, index) => { const last = index === cells.length - 1; return last ? inner.box.width : inner.box.width; }), gap = cells.slice(1).map((inner, index) => (host.rtl ? cells[index]!.box.x - right(inner.box) : inner.box.x - right(cells[index]!.box)));
      // One gap between all columns; what a gap has more is room in the column before it.
      const least = Math.max(0, Math.min(...gap)), widths = tracks.map((width, index) => width + (index < gap.length ? gap[index]! - least : 0));
      this.rule(`.${name}`, { display: "grid", "grid-template-columns": widths.map(px).join(" "), "column-gap": px(least), "align-items": "start", ...place });
      return this.wrap(`columns ${name}`, cells.map((inner) => {
        const start = { y: cell.box.y };
        if (inner.panel) return this.cell(inner, inner.box, start);
        const box = inner.box, content = (inner.way === "column" ? inner.cells! : [inner]).map((part) => this.cell(part, box, start)).join("\n\n");
        return this.wrap("", content);
      }).join(host.markdown ? "\n" : "\n"));
    }
    if (cell.way === "free") {
      this.rule(`.${name}`, { position: "relative", height: px(cell.box.height), ...place });
      return this.wrap(name, cell.cells!.map((inner) => { const own = this.name("part"); this.rule(`.${own}`, { position: "absolute", left: px(inner.box.x - cell.box.x), top: px(inner.box.y - cell.box.y), width: px(inner.box.width) }); return this.wrap(own, this.cell(inner, inner.box, { y: inner.box.y })); }).join("\n"));
    }
    const panel = cell.panel, edge = panel?.stroke ? panel.strokeWidth : 0, inner = around(cell.cells!.map((part) => part.box)), top = inner.y - cell.box.y, left = Math.max(0, Math.min(...cell.cells!.map((part) => part.box.x)) - cell.box.x), rest = Math.max(0, Math.min(left, right(cell.box) - right(inner))) || left;
    this.rule(`.${name}`, {
      ...place, "box-sizing": "border-box", ...(panel ? { "min-height": px(cell.box.height), padding: `${px(Math.max(0, top - edge))} ${px(Math.max(0, rest - edge))} 0 ${px(Math.max(0, left - edge))}` } : {}),
      ...(panel?.fill ? { background: panel.opacity ? `color-mix(in srgb, ${panel.fill} ${Math.round(panel.opacity * 100)}%, transparent)` : panel.fill } : {}), ...(panel?.stroke ? { border: `${px(edge)} ${panel.dashed ? "dashed" : "solid"} ${panel.stroke}` } : {}), ...(panel?.radius ? { "border-radius": px(panel.radius) } : {}),
    });
    const start = { y: panel ? inner.y : cell.box.y }, room: Box = { x: cell.box.x + left, y: inner.y, width: cell.box.width - left - rest, height: cell.box.height };
    return this.wrap(name, cell.cells!.map((part) => this.cell(part, panel ? room : cell.box, start)).join("\n\n"));
  }

  private wrap(name: string, content: string): string {
    const open = name ? `<div class="${name}">` : "<div>";
    if (!this.host.markdown || /^<(?:video|iframe)\b/.test(content) && !/\n\n/.test(content)) return `${open}\n${content}\n</div>`;
    return `${open}\n\n${content}\n\n</div>`;
  }

  // --- the blocks --------------------------------------------------------------------------------

  private type(line: DrawnLine | undefined, item: Item, lines: readonly DrawnLine[] = item.lines): Css {
    if (!line) return {};
    return { "text-wrap": balanced(lines.filter((other) => !other.marker && other.path === line.path), item.box.width, sourceOf(item.payload)) ? "balance" : "wrap", "font-family": fontStack(line.family), "font-size": px(line.size), "font-weight": String(line.weight), "font-style": line.italic ? "italic" : "normal", "line-height": String(leading(line, lines)), "letter-spacing": line.spacing ? `${Math.round(line.spacing * 100) / 100}px` : "normal", color: line.fill ?? "inherit", "text-align": alignOf(line, item), ...capsOf(line, item), ...(this.host.rtl && !RTL.test(lines.map((other) => other.text).join("")) ? { "unicode-bidi": "plaintext" } : {}) };
  }

  private item(item: Item, scope: string, place: Css): string {
    const { host } = this, { field, payload } = item, heading = item.path === `${this.prefix}.title` ? "h1" : item.path === `${this.prefix}.subtitle` ? "h2" : undefined;
    if (item.path === `${this.prefix}.tag`) {
      this.rule(`${scope}.tag`, { display: "block", ...place, ...this.type(item.lines[0], item) });
      return `<div class="tag">${escapeHtml(item.lines.map((line) => line.text).join(" "))}</div>`;
    }
    if (heading) {
      this.rule(`${scope}${heading}`, { ...HEAD, ...place, ...this.type(item.lines[0], item), ...this.inset(item, item.lines) });
      const value = payload.text ?? item.lines.map((line) => line.text).join("");
      return host.markdown ? `${heading === "h1" ? "#" : "##"} ${this.words(value, item, "<br>")}` : `<${heading}>${this.words(value, item, "<br>")}</${heading}>`;
    }
    const block = item.path.slice(this.prefix.length).replace(/\.[A-Za-z]+$/, "");
    this.order.push(block);
    const tex = texOf(item);
    if (tex !== undefined && item.drawing !== undefined) return this.image(item, scope, place, item.drawing, mathBox(tex, true).words, { math: tex });
    if (item.drawing !== undefined) return this.image(item, scope, place, item.drawing, altOf(payload[field] ?? payload, item), payload);
    switch (field) {
      case "list": case "bullets": return this.list(item, scope, place);
      case "table": return this.table(item, scope, place);
      case "code": return this.code(item, scope, place);
      case "quote": return this.quote(item, scope, place);
      case "metric": return this.metric(item, scope, place);
      case "image": return this.image(item, scope, place, this.source(payload.image)!, isRecord(payload.image) ? String(payload.image.alt ?? "") : "");
      case "video": return this.video(item, scope, place);
      case "embed": {
        const src = typeof payload.embed === "string" ? payload.embed : String(payload.embed.src), title = isRecord(payload.embed) && payload.embed.title ? ` title="${attribute(String(payload.embed.title))}"` : "";
        this.rule(`${scope}iframe`, { ...place, display: "block", width: px(item.box.width), height: px(item.box.height), border: "0" });
        return `<iframe src="${attribute(src)}"${title}></iframe>`;
      }
      case "diagram": return `\`\`\`mermaid\n${mermaidOf(payload.diagram)}\n\`\`\``;
      default: return this.text(item, scope, place);
    }
  }

  /** The line whose look the words have where nothing else is said. */
  private base: DrawnLine | undefined;

  private text(item: Item, scope: string, place: Css): string {
    const value = trimmed(item.payload.text ?? item.lines.map((line) => line.text).join("\n")), lines = item.lines, body = mostOf(lines);
    this.rule(`${scope}p:not(blockquote p)`, { ...place, padding: "0", ...this.type(body, item), ...this.inset(item, lines) });
    // OPF sets the first of several paragraphs, or the words before a colon, as a lead: it stands out on the page too.
    this.base = body;
    const lead = lines[0]!, own = runsOf(value), first = own.length === 1 && typeof own[0] === "string" ? own[0].indexOf("\n") : -1;
    const shown = first > 0 && lead.weight >= 600 && body.weight < 600 ? [{ text: own[0]!.slice(0, first), bold: true }, own[0]!.slice(first)] : (leadOf(own, lines, body) ?? value), words = this.words(shown, item, "\ue000").replace(/\ue000+/g, this.gaps(plainOf(value), lines, body));
    this.base = undefined;
    return this.host.markdown ? escapeLineStart(words) : `<p>${words}</p>`;
  }

  /** Each break of a paragraph, with the room that the drawing leaves there. */
  private gaps(text: string, lines: readonly DrawnLine[], body: DrawnLine): (breaks: string) => string {
    const rows = rowsOf(lines), height = leading(body, lines), above = (row: Row) => Math.max(body.size, ...row.lines.map((line) => line.size)) * (height / 2 + 0.35), below = (row: Row) => Math.max(body.size, ...row.lines.map((line) => line.size)) * (height / 2 - 0.35);
    const steps = rows.slice(1).flatMap((row, index) => (parted(rows[index]!, row) ? [row.y - rows[index]!.y - below(rows[index]!) - above(row)] : [])), known = steps.length === (text.trim().match(/\n+/g)?.length ?? 0);
    let at = 0;
    return (breaks) => {
      const room = (known ? steps[at++]! : 0) - (breaks.length - 1) * height * body.size, name = `gap-${Math.round(room)}`;
      if (room < 1.5) return "<br>".repeat(breaks.length);
      this.rule(`.${name}`, { display: "block", height: px(Math.round(room)) });
      return `${"<br>".repeat(breaks.length)}<span class="${name}"></span>`;
    };
  }

  /** Room at the end of the lines that a browser would fill and OPF does not, so that both break at the same words. */
  private inset(item: Item, lines: readonly DrawnLine[]): Css {
    const rows = rowsOf(lines), room = item.ink.width, low = Math.max(...rows.map((row) => row.width));
    const high = Math.min(...rows.slice(1).flatMap((row, index) => { const before = rows[index]!, text = row.lines.map((line) => line.text).join("").trim(), word = /^[^\s-]+-?/.exec(text)?.[0] ?? ""; return parted(before, row) || !before.width || !row.width ? [] : [before.width + (row.width / Math.max(1, text.length)) * (word.length + (/\s$/.test(before.lines.at(-1)!.text) ? 0 : 1))]; }));
    if (rows.length < 2 || !Number.isFinite(high) || low < room * 0.8 || high > room * 1.02 || high - low < 1.5) return {};
    const rest = px(room - (low + high) / 2), align = alignOf(lines[0]!, item);
    return { padding: align === "center" ? `0 ${px((room - (low + high) / 2) / 2)}` : align === "right" ? `0 0 0 ${rest}` : `0 ${rest} 0 0`, "text-wrap": "wrap" };
  }

  private rulesIn(node: HtmlElement): HtmlElement[] {
    return [...elementsOf(node)].filter((inner) => inner.name === "line" && inner.attrs["data-opf-generated"] !== undefined);
  }

  private list(item: Item, scope: string, place: Css): string {
    const { host } = this, { payload } = item, list = (payload.list ?? payload.bullets) as unknown[], lines = item.lines.filter((line) => !line.marker), numbering = payload.numbering;
    const entryOf = (line: DrawnLine) => Number(line.path.slice(item.path.length + 1).split(".")[0]), of = (index: number, description = false) => lines.filter((line) => entryOf(line) === index && line.path.endsWith(".description") === description);
    const levels = list.map((entry) => (isRecord(entry) ? Number(entry.level) || 0 : 0)), ordered = (level: number) => (Array.isArray(numbering) ? (numbering[level] ?? "none") : numbering) !== undefined && (Array.isArray(numbering) ? numbering[level] : numbering) !== "none";
    const region = this.host.root.children.filter((node): node is HtmlElement => isElement(node) && [node, ...elementsOf(node)].some((inner) => within(pathOf(inner), item.path))), markers = region.flatMap((node) => linesOf(node)).filter((line) => line.marker || (line.path === item.path));
    const first = of(0)[0] ?? lines[0]!, tag = ordered(0) || (levels.every((level) => level === 0) && markers.some((line) => /^\d/.test(line.text))) ? "ol" : "ul", columns = item.listColumns?.length ?? 1;
    const starts = list.map((_, index) => of(index)[0]).filter((line) => line !== undefined), at = (level: number) => list.findIndex((_, index) => levels[index] === level), roomOf = (index: number) => (item.text?.listEntries as { textBox?: Box; descriptionBox?: Box }[] | undefined)?.[index], from = (box: Box | undefined, line: DrawnLine) => (host.rtl ? right(item.box) - (box ? right(box) : line.x) : (box?.x ?? line.x) - item.box.x), indent = Math.max(0, from(roomOf(0)?.textBox, first));
    const type = this.type(first, item), height = Number(type["line-height"]) * first.size, end = Math.max(topOf(first, lines) + height, ...lines.filter((line) => entryOf(line) === 0).map((line) => lowOf(line, lines))), gap = columns > 1 || starts.length < 2 ? 0 : Math.max(0, topOf(starts[1]!, lines) - end);
    this.rule(`${scope}${tag}`, { ...place, padding: host.rtl ? `0 ${px(indent)} 0 0` : `0 0 0 ${px(indent)}`, "list-style": "none", ...type, ...(columns > 1 ? { columns: String(columns), "column-gap": px((item.listColumns![1]?.box.x ?? 0) - right(item.listColumns![0]!.box)) } : {}) });
    const ruled = item.lines.length > 0 && list.length > 1 && region.reduce((count, node) => count + this.rulesIn(node).length, 0) === list.length - 1;
    const rule = ruled ? region.flatMap((node) => [...elementsOf(node)]).find((inner) => inner.name === "line" && inner.attrs["data-opf-generated"]) : undefined;
    this.rule(`${scope}li`, { position: "relative", margin: "0", padding: "0" });
    if (rule) { const y = Number(rule.attrs.y1), top = topOf(starts[1]!, lines) - y, low = y - end; this.rule(`${scope}li + li`, { "margin-top": px(low + top) }); this.rule(`${scope}li + li::after`, { content: '""', position: "absolute", top: px(-top), [host.rtl ? "right" : "left"]: px(-indent), width: px(item.box.width), "border-top": `1px solid ${rule.attrs.stroke}` }); }
    else this.rule(`${scope}li + li`, { "margin-top": px(gap) });
    const marker = markers[0], ring = marker && region.flatMap((node) => [...elementsOf(node)]).find((inner) => inner.name === "circle" && (within(pathOf(inner), item.path) || (pathOf(inner) === undefined && Math.abs(Number(inner.attrs.cy) - marker.baseline + marker.size * 0.35) < Number(inner.attrs.r) / 2)));
    if (marker) {
      const drawn = marker.text.trim(), number = /^(0?)(?:\d+|[A-Za-z]+)([.)]?)$/.exec(drawn), style = isRecord(numbering) ? numbering.style : typeof numbering === "string" ? numbering : "numbers", radius = Number(ring?.attrs.r ?? 0);
      this.rule(`${scope}${tag} > li::before`, {
        content: tag === "ol" && number ? `counter(list-item${number[1] ? ", decimal-leading-zero" : COUNTERS[String(style)] ? `, ${COUNTERS[String(style)]}` : ""})${number[2] ? ` "${number[2]}"` : ""}` : `"${drawn.replace(/["\\]/g, "")}"`,
        position: "absolute", [host.rtl ? "right" : "left"]: px(-indent), color: marker.fill ?? "inherit", "font-weight": String(marker.weight), "font-size": px(marker.size),
        ...(ring ? { width: px(radius * 2), height: px(radius * 2), "line-height": px(radius * 2), top: px(height / 2 - radius), "text-align": "center", "border-radius": "50%", background: ring.attrs.fill ?? "none" } : {}),
      });
    }
    const deep = at(1), inner = deep >= 0 ? of(deep)[0] : undefined;
    if (inner) {
      const nested = from(roomOf(deep)?.textBox, inner) - indent, sign = markers.find((line) => Math.abs(line.baseline - inner.baseline) < 1);
      const between = (from: number, to: number): number | undefined => { const index = list.findIndex((_, at) => at > 0 && levels[at - 1] === from && levels[at] === to && of(at).length > 0 && of(at - 1).length > 0); return index < 0 ? undefined : Math.max(0, topOf(of(index)[0]!, lines) - lowOf(of(index - 1).at(-1)!, lines)); };
      const next = between(0, 0) ?? between(1, 0) ?? gap, after = between(1, 0) ?? next;
      this.rule(`${scope}li + li`, { "margin-top": px(next) });
      this.rule(`${scope}li:has(ul, ol) + li`, { "margin-top": px(after) });
      this.rule(`${scope}li li + li`, { "margin-top": px(between(1, 1) ?? gap) });
      this.rule(`${scope}li :is(ul, ol)`, { margin: `${px(between(0, 1) ?? gap)} 0 0`, padding: host.rtl ? `0 ${px(nested)} 0 0` : `0 0 0 ${px(nested)}`, "list-style": "none", ...this.type(inner, item) });
      if (sign) this.rule(`${scope}li li::before`, { content: ordered(1) ? 'counter(list-item) "."' : `"${sign.text.trim().replace(/["\\]/g, "")}"`, position: "absolute", [host.rtl ? "right" : "left"]: px(-nested), color: sign.fill ?? "inherit", "font-size": px(sign.size), "font-weight": String(sign.weight) });
    }
    const described = list.findIndex((_, index) => of(index, true).length > 0);
    if (described >= 0) {
      const small = of(described, true)[0]!, lead = of(described)[0]!, beside = Math.abs(small.baseline - lead.baseline) < 2;
      this.rule(`${scope}li small`, { display: "block", ...this.type(small, item), ...(beside ? { position: "absolute", top: px(topOf(small, lines) - topOf(lead, lines)), [host.rtl ? "right" : "left"]: px(from(roomOf(described)?.descriptionBox, small) - from(roomOf(described)?.textBox, lead)) } : { "margin-top": px(topOf(small, lines) - lowOf(of(described).at(-1)!, lines)) }) });
      if (beside) {
        // The description stands beside its words, which keep their column; the row is as high as the higher of the two.
        const column = roomOf(described)?.textBox?.width, wide = roomOf(described)?.descriptionBox?.width;
        const high = list.map((_, index) => { const rows = lines.filter((line) => entryOf(line) === index); return rows.length ? Math.max(...rows.map((line) => lowOf(line, lines))) - Math.min(...rows.map((line) => topOf(line, lines))) : 0; }), least = Math.min(...high);
        this.rule(`${scope}li`, { position: "relative", margin: "0", padding: column ? (host.rtl ? `0 0 0 ${px(item.box.width - indent - column)}` : `0 ${px(item.box.width - indent - column)} 0 0`) : "0", "min-height": px(least) });
        if (wide) this.rule(`${scope}li small`, { width: px(wide) });
        high.forEach((value, index) => { if (value > least + 1) this.rule(`${scope}li:nth-child(${index + 1})`, { "min-height": px(value) }); });
      }
      this.rule(`${scope}li small + br, ${scope}li br:has(+ small)`, { display: "none" });
    }
    const counters: number[] = [], out: string[] = [], html: string[] = [], points = this.points(item), waiting = points?.flatMap((place, index) => (place ? [{ place, index }] : [])) ?? [], marks = points && host.steps!.markers ? ["*", ")"] : ["-", "."];
    let depth = 0, top = -1;
    this.waits.push(...waiting.map(({ place }) => place.step));
    list.forEach((entry, index) => {
      const level = Math.min(levels[index]!, depth + 1), words = this.words(isRecord(entry) ? (entry.text ?? "") : entry, item, "<br>"), description = isRecord(entry) && entry.description !== undefined ? `<br><small>${this.words(entry.description, item, "<br>")}</small>` : "";
      counters.length = level + 1;
      counters[level] = (counters[level] ?? 0) + 1;
      if (level === 0) top++;
      const waits = level === 0 ? points?.[top] : undefined, [bullet, dot] = level === 0 ? marks : ["-", "."];
      const kind = level === 0 ? tag : ordered(level) ? "ol" : "ul", start = level === 0 && isRecord(numbering) && Number(numbering.start) > 0 ? Number(numbering.start) - 1 : 0;
      out.push(`${"   ".repeat(level)}${kind === "ol" ? `${counters[level]! + start}${dot}` : bullet} ${escapeLineStart(words)}${description}`);
      while (depth < level) { html.push(`<${kind}>`); depth++; }
      while (depth > level) { html.push("</li>", ordered(depth) ? "</ol>" : "</ul>"); depth--; }
      if (counters[level]! > 1) html.push("</li>");
      html.push(`<li${waits && host.steps!.point ? host.steps!.point(waits) : ""}>${words}${description}`);
    });
    if (host.markdown) return waiting.length && host.steps!.list ? host.steps!.list(out.join("\n"), waiting[0]!.place.step - waiting[0]!.index) : out.join("\n");
    while (depth > 0) { html.push("</li>", ordered(depth) ? "</ol>" : "</ul>"); depth--; }
    const start = isRecord(numbering) && Number(numbering.start) > 1 ? ` start="${Number(numbering.start)}"` : "";
    return `<${tag}${tag === "ol" ? start : ""}>${html.join("")}</li></${tag}>`;
  }

  private table(item: Item, scope: string, place: Css): string {
    const { host } = this, table = item.payload.table as Obj, columns = Array.isArray(table.columns) ? table.columns as unknown[] : undefined, rows = (table.rows ?? []) as unknown[][], drawn = new Map<string, DrawnLine[]>(), nodes = this.nodesOf(item.path).flatMap((node) => [node, ...elementsOf(node)]);
    for (const line of item.lines) { const key = line.path.slice(item.path.length + 1).replace(/\.(?:value|text)$/, ""), list = drawn.get(key) ?? []; list.push(line); drawn.set(key, list); }
    const panels = new Map<string, Panel>();
    for (const node of nodes) { const panel = panelOf(node), key = (pathOf(node) ?? "").slice(item.path.length + 1); if (panel && /^(?:columns|rows)\./.test(key) && panel.box.height > 4 && !panels.has(key)) panels.set(key, panel); }
    const count = Math.max(columns?.length ?? 0, ...rows.map((row) => (Array.isArray(row) ? row.length : 0)));
    if (!Array.isArray(rows) || !rows.every(Array.isArray) || !count) { this.order.pop(); this.order.push(item.path.slice(this.prefix.length).replace(/\.[A-Za-z]+$/, "")); return this.image(item, scope, place, this.picture(item), "Table", item.payload); }
    const cell = (entry: unknown, key: string): string => { const value = isRecord(entry) && own(entry, "value") ? entry.value : entry; return (typeof value === "string" || Array.isArray(value) ? this.words(value, item, "<br>") : isRecord(value) && (typeof value.text === "string" || Array.isArray(value.text)) ? this.words(value.text, item, "<br>") : escapeInline((drawn.get(key) ?? []).map((line) => line.text.trim()).join(" "))).replace(/\|/g, "\\|"); };
    const head = columns?.map((column, index) => cell(isRecord(column) && !own(column, "value") ? (column.name ?? column.text ?? "") : column, `columns.${index}`)), body = rows.map((row, r) => Array.from({ length: count }, (_, c) => cell(row[c] ?? "", `rows.${r}.${c}`)));
    const sample = drawn.get("rows.0.0") ?? [...drawn].find(([key]) => key.startsWith("rows"))?.[1], top = [...drawn].find(([key]) => key.startsWith("columns"))?.[1], anchors = Array.from({ length: count }, (_, c) => { const all = ["columns", ...rows.map((_row, r) => `rows.${r}`)].flatMap((row) => drawn.get(`${row}.${c}`)?.[0]?.anchor ?? []); return ["middle", "end"].find((anchor) => all.filter((own) => own === anchor).length * 2 >= all.length && all.length > 0) ?? "start"; });
    const key = columns ? "columns" : "rows.0", widths = Array.from({ length: count }, (_, c) => panels.get(`${key}.${c}`)?.box.width), pad = panels.get("rows.0.0") && sample ? Math.max(0, sample[0]!.x - panels.get("rows.0.0")!.box.x) : 10, heights = rows.map((_, r) => panels.get(`rows.${r}.0`)?.box.height ?? 0);
    const line = nodes.find((node) => node.name === "line" && /rows/.test(pathOf(node) ?? "")) ?? nodes.find((node) => node.name === "line"), border = line ? `${px(Number(line.attrs["stroke-width"] ?? 1))} solid ${line.attrs.stroke}` : "0", across = nodes.some((node) => node.name === "line" && node.attrs.x1 === node.attrs.x2);
    this.rule(`${scope}table`, { ...place, display: "table", width: px(item.ink.width), "table-layout": "fixed", "border-collapse": "collapse", border: "0", background: "transparent", ...this.type(sample?.[0], item), "text-align": "start" });
    this.rule(`${scope}table tr`, { background: "transparent !important", border: "0" });
    this.rule(`${scope}table td, ${scope}table th`, { "box-sizing": "border-box", padding: `0 ${px(pad)}`, border: "0", "border-bottom": border, ...(across ? { "border-inline-end": border } : {}), "vertical-align": "middle", color: "inherit" });
    this.rule(`${scope}table td`, { height: px(heights.length ? Math.min(...heights) : 40), background: panels.get("rows.0.0")?.fill ?? "transparent" });
    const banded = panels.get("rows.1.0")?.fill;
    if (rows.length > 2 && banded !== panels.get("rows.0.0")?.fill) this.rule(`${scope}table tbody tr:nth-child(even) td`, { background: banded ?? "transparent" });
    if (columns) this.rule(`${scope}table th`, { ...this.type(top?.[0], item), "text-align": "inherit", height: px(panels.get("columns.0")?.box.height ?? 40), background: panels.get("columns.0")?.fill ?? "transparent" });
    else this.rule(`${scope}table thead`, { display: "none" });
    if (widths.every((width) => width !== undefined)) for (const [c, width] of widths.entries()) this.rule(`${scope}table tr > :nth-child(${c + 1})`, { width: px(width!) });
    // The look of a cell that stands out.
    for (const [r, row] of rows.entries()) for (let c = 0; c < row.length; c++) {
      const own = drawn.get(`rows.${r}.${c}`)?.[0], usual = sample?.[0], fill = panels.get(`rows.${r}.${c}`)?.fill, row0 = panels.get(rows.length > 2 ? `rows.${r % 2}.0` : "rows.0.0")?.fill;
      const look: Css = { ...(own && usual && own.weight !== usual.weight ? { "font-weight": String(own.weight) } : {}), ...(own?.fill && usual && own.fill !== usual.fill ? { color: own.fill } : {}), ...(fill !== row0 ? { background: fill ?? "transparent" } : {}) };
      if (Object.keys(look).length) this.rule(`${scope}table tbody tr:nth-child(${r + 1}) td:nth-child(${c + 1})`, look);
    }
    const aligned = (anchor: string) => (anchor === "middle" ? "center" : (anchor === "end") !== host.rtl ? "right" : "left");
    if (host.markdown) return [`| ${(head ?? Array.from({ length: count }, () => "")).concat(Array.from({ length: count - (head?.length ?? count) }, () => "")).join(" | ")} |`, `| ${anchors.map((anchor) => ({ left: ":---", center: ":---:", right: "---:" })[aligned(anchor)]).join(" | ")} |`, ...body.map((row) => `| ${row.join(" | ")} |`)].join("\n");
    const td = (name: string, words: string, c: number) => `<${name}${aligned(anchors[c]!) === "left" ? "" : ` style="text-align: ${aligned(anchors[c]!)}"`}>${words}</${name}>`;
    return `<table>${head ? `<thead><tr>${head.map((words, c) => td("th", words, c)).join("")}</tr></thead>` : ""}<tbody>\n${body.map((row) => `<tr>${row.map((words, c) => td("td", words, c)).join("")}</tr>`).join("\n")}\n</tbody></table>`;
  }

  private code(item: Item, scope: string, place: Css): string {
    const { host } = this, value = item.payload.code, { source, language, filename, highlight } = (isRecord(value) ? value : { source: value }) as { source: string; language?: string; filename?: string; highlight?: Obj }, body = item.lines.filter((line) => /source$|code$/.test(line.path)), first = body[0] ?? item.lines[0]!;
    const panel = this.nodesOf(item.path).flatMap((node) => [node, ...elementsOf(node)]).map(panelOf).find((found) => found?.fill), pad = first.x - item.ink.x, top = topOf(first, item.lines) - item.ink.y, type = this.type(first, item);
    this.rule(`${scope}pre`, { ...place, "box-sizing": "border-box", width: px(item.ink.width), "min-height": px(item.ink.height), padding: `${px(Math.max(0, top))} ${px(pad)} 0`, background: panel?.fill ?? "transparent", border: panel?.stroke ? `${px(panel.strokeWidth)} solid ${panel.stroke}` : "0", "border-radius": px(panel?.radius ?? 0), overflow: "hidden", "box-shadow": "none", ...(panel?.fill ? { "color-scheme": isDark(panel.fill) ? "dark" : "light" } : {}), ...type });
    // The name of the file and of the language stand above the code.
    const names = item.lines.filter((line) => !body.includes(line)), head = names[0];
    if (head) this.rule(`${scope}pre`, { position: "relative" });
    if (head) this.rule(`${scope}pre::before`, { ...this.type(head, item, names), content: `"${names.map((line) => line.text.trim().replace(/["\\]/g, "\\$&")).join("\\a ")}"`, "white-space": "pre", position: "absolute", left: px(head.x - item.ink.x), top: px(topOf(head, names) - item.ink.y) });
    // Lines too long for the panel go on in the next line; a tool that shrinks them to one line instead sees that they fit.
    const wrapped = new Set(body.map((line) => line.baseline)).size > source.trimEnd().split("\n").length;
    this.rule(`${scope}pre code`, { padding: "0", background: "transparent", color: "inherit", font: "inherit", display: "block", width: wrapped ? px(item.ink.width - 2 * pad) : "auto", "white-space": wrapped ? "pre-wrap" : "pre", "max-height": "none" });
    const lines = (Array.isArray(highlight?.lines) ? (highlight!.lines as (number | number[])[]) : []).map((entry) => (Array.isArray(entry) ? entry.join("-") : entry)).join(",");
    if (host.markdown) {
      const fence = "`".repeat(Math.max(3, ...[...source.matchAll(/`+/g)].map((match) => match[0].length + 1)));
      return `${fence}${language ?? ""}${filename ? ` [${filename}]` : ""}${lines ? ` {${lines}}` : ""}\n${source.replace(/\n$/, "")}\n${fence}`;
    }
    return `<pre><code${language ? ` class="language-${attribute(language)}"` : ' class="nohighlight"'} data-trim data-noescape${lines ? ` data-line-numbers="${lines}"` : ""}>${escapeHtml(source)}</code></pre>`;
  }

  private quote(item: Item, scope: string, place: Css): string {
    const value = item.payload.quote, { text, attribution, source } = (isRecord(value) ? value : { text: value }) as Obj, big = item.lines.length > 1 ? item.lines.find((line) => QUOTES.test(line.text.trim())) : undefined, body = item.lines.filter((line) => line !== big && (line.path.endsWith(".text") || !isRecord(value))), rest = item.lines.filter((line) => !body.includes(line) && line !== big), first = body[0] ?? item.lines[0]!, last = rest[0];
    this.rule(`${scope}blockquote`, { ...place, padding: "0", border: "0", background: "transparent", "box-shadow": "none", width: "auto", "max-width": "none" });
    this.rule(`${scope}blockquote::before, ${scope}blockquote::after`, { display: "none", content: "none" });
    const inset = Math.max(0, Math.min(...body.map((line) => (line.anchor === "start" ? line.x : Infinity)), Infinity) - item.ink.x), plain = plainOf(text).trim(), open = first.text.trim().charAt(0), close = (body.at(-1)?.text ?? "").trim().slice(-1);
    // The large mark above a quotation.
    if (big) this.rule(`${scope}blockquote::before`, { display: "block", content: `"${big.text.trim().replace(/"/g, '\\"')}"`, position: "static", margin: `0 0 ${px(topOf(first, body) - lowOf(big, [big]))} ${Number.isFinite(inset) ? px(inset) : 0}`, ...this.type(big, item, [big]) });
    this.rule(`${scope}blockquote p`, { margin: "0", padding: Number.isFinite(inset) ? (this.host.rtl ? `0 ${px(inset)}` : `0 ${px(Math.max(0, Math.min(inset, item.ink.width - inset - 1 - Math.max(...rowsOf(body).map((row) => row.width)))))} 0 ${px(inset)}`) : "0", ...this.type(first, item) });
    if (QUOTES.test(open) && !plain.startsWith(open)) this.rule(`${scope}blockquote p:first-child::before`, { content: `"${open.replace(/"/g, '\\"')}"` });
    if (QUOTES.test(close) && !plain.endsWith(close)) this.rule(`${scope}blockquote p:first-child::after`, { content: `"${close.replace(/"/g, '\\"')}"` });
    const credit = [attribution, source].filter((part) => part !== undefined).map((part) => plainOf(part)).join(last?.text.includes(" – ") ? " – " : ", ");
    if (credit && last) this.rule(`${scope}blockquote p + p`, { ...this.type(last, item), "margin-top": px(topOf(last, rest) - lowOf(body.at(-1)!, body)) });
    if (credit) this.rule(`${scope}cite`, { "font-style": last?.italic ? "italic" : "normal", color: "inherit" });
    const words = this.words(text ?? "", item, "<br>");
    return this.host.markdown ? `> ${escapeLineStart(words)}${credit ? `\n>\n> <cite>${escapeInline(credit)}</cite>` : ""}` : `<blockquote><p>${words}</p>${credit ? `<p><cite>${escapeHtml(credit)}</cite></p>` : ""}</blockquote>`;
  }

  private metric(item: Item, scope: string, place: Css): string {
    const { lines } = item, parts: string[] = [];
    let end: number | undefined;
    this.rule(`${scope}.metric`, { ...place, "text-align": alignOf(lines[0]!, item) });
    for (const role of [...new Set([...lines].sort((a, b) => a.baseline - b.baseline).map((line) => line.path.slice(item.path.length + 1) || "note"))]) {
      const own = lines.filter((line) => (line.path.slice(item.path.length + 1) || "note") === role), tag = ({ value: "strong", label: "span", description: "small", delta: "em" } as Record<string, string>)[role] ?? "i", top = topOf(own[0]!, own), beside = role !== "value" && lines.some((line) => !own.includes(line) && line.baseline - line.size < own[0]!.baseline && line.baseline > own[0]!.baseline - own[0]!.size);
      if (beside) {
        const wide = this.nodesOf(item.path).flatMap((node) => [node, ...elementsOf(node)]).find((node) => node.attrs["data-opf-metric-role"] === role && node.attrs["data-opf-box-width"] !== undefined), left = Number(wide?.attrs["data-opf-box-x"] ?? own[0]!.x), first = Math.min(...lines.map((line) => topOf(line, lines)));
        this.rule(`${scope}.metric`, { position: "relative" });
        this.rule(`${scope}.metric ${tag}`, { ...this.type(own[0], item), position: "absolute", margin: "0", left: px(left - item.ink.x), top: px(top - first), "white-space": "nowrap", "text-align": "left" });
        parts.push(`<${tag}>${own.map((line) => escapeHtml(line.text.trim())).join("<br>")}</${tag}>`);
        continue;
      }
      this.rule(`${scope}.metric ${tag}`, { display: "block", margin: `${px(end === undefined ? 0 : top - end)} 0 0`, ...this.type(own[0], item), ...this.shift(item, role) });
      end = lowOf(own.at(-1)!, own);
      parts.push(`<${tag}>${escapeHtml(own.map((line) => line.text.trim()).join(" "))}</${tag}>`);
    }
    return `<div class="metric">${parts.join("")}</div>`;
  }

  /** How far beside the middle of the block a centered part stands, as a value with its change next to it. */
  private shift(item: Item, role: string): Css {
    const part = this.nodesOf(item.path).flatMap((node) => [node, ...elementsOf(node)]).find((node) => node.name === "g" && node.attrs["data-opf-metric-role"] === role), off = part ? Number(part.attrs["data-opf-box-x"]) + Number(part.attrs["data-opf-box-width"]) / 2 - (item.ink.x + item.ink.width / 2) : 0;
    return alignOf(item.lines[0]!, item) === "center" && Math.abs(off) > 2 ? { position: "relative", left: px(off) } : {};
  }

  private image(item: Item, scope: string, place: Css, src: string, alt: string, kept?: Obj): string {
    const value = item.payload.image, shape = kept ? undefined : (item.image as Obj | undefined), shown = kept ? undefined : this.nodesOf(item.path).flatMap((node) => [node, ...elementsOf(node)]).find((node) => node.name === "image"), ratio = shown?.attrs.preserveaspectratio ?? "xMidYMid meet", box = kept ? (item.spill ?? item.box) : ((shape?.box as Box | undefined) ?? item.box), focus = shape?.focus as { x: number; y: number } | undefined, clip = shape?.shape as Obj | undefined;
    const round = clip?.kind === "ellipse" || clip?.preset === "ellipse" ? "50%" : clip?.preset === "roundRect" ? px(Math.min(box.width, box.height) * (Number(clip.adjust?.adj ?? 16667) / 100000)) : "0";
    const shifted = { ...place };
    if (kept && item.spill) {
      const [top = 0, end = 0, , start = 0] = (place.margin ?? "0").split(" ").map(Number.parseFloat), { spill, box: room } = item;
      // One negative margin below: two of them, above and below, would collapse into the larger.
      Object.assign(shifted, { position: "relative", top: px(spill.y - room.y), margin: [top, end - (right(spill) - right(room)), room.height - spill.height, start - (room.x - spill.x)].map(px).join(" ") });
    }
    this.rule(`${scope}img`, { display: "block", ...shifted, width: px(box.width), height: px(box.height), "max-width": "none", "max-height": "none", border: "0", "box-shadow": "none", background: "transparent", "object-fit": kept ? "fill" : shape?.fit === "contain" || (!shape?.fit && shown && / meet$/.test(ratio)) ? "contain" : shape?.fit === "stretch" || ratio === "none" ? "fill" : "cover", "object-position": focus ? `${Math.round(focus.x * 100)}% ${Math.round(focus.y * 100)}%` : "50% 50%", "border-radius": round, ...(isRecord(value) && typeof value.opacity === "number" && !kept ? { opacity: String(value.opacity) } : {}) });
    if (kept) this.pictures.set(src, kept);
    if (item.layers && place.position !== "absolute" && this.css.get(scope.trim())?.position !== "absolute") this.rule(scope.trim(), { position: "relative" });
    if (item.layers) this.rule(`${scope}.opf-layer img`, { position: "absolute", left: "0", top: "0", margin: "0" });
    const later = (item.layers ?? []).map(({ address, place }) => { this.waits.push(place.step); return `\n${this.host.steps!.wrap(`<div class="opf-layer"><img src="${attribute(address)}" alt=""></div>`, place)}`; }).join("");
    const words = alt.replace(/\s+/g, " ").trim(), link = isRecord(value) && typeof value.link === "string" ? this.host.link(value.link) : undefined;
    if (!this.host.markdown) return `${link ? `<a href="${attribute(link)}">` : ""}<img src="${attribute(src)}" alt="${attribute(words)}">${link ? "</a>" : ""}${later}`;
    const picture = `![${escapeInline(words).replace(/\b(bg|fit|cover|contain|left|right|auto|vertical|blur|brightness|contrast|drop-shadow|grayscale|hue-rotate|invert|opacity|saturate|sepia|w|h|width|height)\b(?=[\s:]|$)/gi, "$1\u200b")}](${/[\s()]/.test(src) ? `<${src}>` : src})`;
    return `${link ? `[${picture}](${link})` : picture}${later ? `\n${later}` : ""}`;
  }

  private video(item: Item, scope: string, place: Css): string {
    const value = isRecord(item.payload.video) ? item.payload.video : {}, src = this.source(item.payload.video)!, poster = value.preview === undefined ? undefined : this.source(value.preview);
    this.rule(`${scope}video`, { ...place, display: "block", width: px(item.box.width), height: px(item.box.height), "max-width": "none", "object-fit": "contain" });
    return `<video src="${attribute(src)}"${poster ? ` poster="${attribute(poster)}"` : ""} controls${value.play === "auto" ? " autoplay" : ""}${value.loop ? " loop" : ""}${value.muted ? " muted" : ""}></video>`;
  }

  // --- the words ---------------------------------------------------------------------------------

  /** Words with their formatting, in Markdown or HTML. */
  private words(value: unknown, item: Item, lineBreak: string): string {
    const { markdown } = this.host, runs = typeof value === "number" ? [String(value)] : runsOf(value);
    return runs.map((run, index) => this.run(run, item, lineBreak, markdown, runText(runs[index + 1] ?? "")[0] ?? "", runText(runs[index - 1] ?? "").at(-1) ?? "")).join("");
  }

  /** opf#509: an equation in a line. Marp and Slidev set `$…$` themselves; reveal.js has no equations of its own and gets the drawing. */
  private equation(run: Obj, item: Item, markdown: boolean): string {
    // A Slidev page reads {{ as code; LaTeX reads { { the same way.
    const tex = String(run.math).replace(/\s*\n\s*/g, " ").trim().replace(/\{(?=\{)/g, "{ "), box = mathBox(String(run.math), false);
    const nth = this.equations.get(item) ?? 0, drawn = nodesWith(this.nodesOf(item.path), nth), em = (value: number) => `${Math.round(value * 1000) / 1000}em`;
    this.equations.set(item, nth + 1);
    const classes = [...(run.color !== undefined && drawn?.fill ? [this.host.ink(drawn.fill)] : []), ...(run.fontSize !== undefined && drawn ? [this.sized(drawn.size)] : [])];
    const out = markdown ? `$${tex}$` : box.d === undefined ? `<i>${escapeHtml(box.words)}</i>`
      : `<svg data-math="${attribute(String(run.math))}" role="img" aria-label="${attribute(box.words)}" viewBox="0 ${-box.ascent} ${box.width} ${box.ascent + box.descent}" fill="currentColor" style="width: ${em(box.width)}; height: ${em(box.ascent + box.descent)}; vertical-align: ${em(-box.descent)}; overflow: visible"><path d="${box.d}"/></svg>`;
    return classes.length ? `<span class="${classes.join(" ")}">${out}</span>` : out;
  }

  private run(run: Run, item: Item, lineBreak: string, markdown: boolean, after: string, before: string): string {
    const plain = (text: string) => text.replace(/ {2,}/g, (spaces) => `${"\u00a0".repeat(spaces.length - 1)} `).split("\n").map((line) => (markdown ? escapeInline(line).replace(/(?<!\\)\$/g, "\\$").replace(/<(?=[^a-z/!]|$)/gi, "&lt;").replace(/&(?=#?\w+;)/g, "&amp;") : escapeHtml(line))).join(lineBreak);
    if (typeof run === "string") {
      // Words without a look of their own may stand beside words that most of the block looks like.
      const word = run.trim().split("\n")[0]!, drawn = this.base && word ? drawnRun(item.lines, word) : undefined;
      if (!drawn || (drawn.weight === this.base!.weight && Math.abs(drawn.size - this.base!.size) < 0.1) || run.trim().includes("\n")) return plain(run);
      return this.run({ text: run, fontSize: drawn.size } as Run, item, lineBreak, markdown, after, before);
    }
    if (typeof run.math === "string") return this.equation(run, item, markdown);
    const text = runText(run), lead = /^\s*/.exec(text)![0], core = text.slice(lead.length).trimEnd(), trail = text.slice(lead.length + core.length);
    if (!core) return plain(text);
    // Stars next to a letter or inside punctuation do not close in Markdown; a tag always does.
    const stars = markdown && !(trail === "" && /[\p{L}\p{N}]/u.test(after)) && !(lead === "" && /[\p{L}\p{N}]/u.test(before)) && !core.includes("\n") && !/^[^\p{L}\p{N}]|[^\p{L}\p{N}]$/u.test(core);
    const wrap = (words: string, mark: string, tag: string) => (stars ? `${mark}${words}${mark}` : `<${tag}>${words}</${tag}>`);
    let out = run.code === true ? (markdown && !core.includes("\n") ? codeSpan(core) : `<code>${plain(core)}</code>`) : plain(core);
    const drawn = drawnRun(item.lines, core.split("\n")[0]!), classes = [...((run.color !== undefined || (drawn?.fill !== this.base?.fill && this.base && run.link === undefined && run.code !== true)) && drawn?.fill ? [this.host.ink(drawn.fill)] : []), ...(run.fontSize !== undefined && drawn ? [this.sized(drawn.size)] : []), ...(this.base && drawn && drawn.weight < 600 && this.base.weight >= 600 ? [this.weighted(drawn.weight)] : []), ...this.lettering(run)];
    if (classes.length) out = `<span class="${classes.join(" ")}">${out}</span>`;
    if (run.subscript === true) out = `<sub>${out}</sub>`;
    if (run.superscript === true) out = `<sup>${out}</sup>`;
    if (run.underline === true) out = `<u>${out}</u>`;
    if (run.strikethrough === true) out = wrap(out, "~~", "s");
    if (run.italic === true) out = wrap(out, "*", "em");
    if (run.bold === true || (run.fontWeight !== undefined && Number(run.fontWeight) >= 600)) out = wrap(out, "**", "strong");
    const link = typeof run.link === "string" ? this.host.link(run.link) : undefined;
    if (link) this.rule("a", { color: drawn?.fill ?? "inherit", "text-decoration": "underline", border: "0" });
    if (link) out = markdown ? `[${out}](${/[\s()]/.test(link) ? `<${link}>` : link})` : `<a href="${attribute(link)}">${out}</a>`;
    return plain(lead) + out + plain(trail);
  }

  /** Capitals and letter spacing that a few words have for themselves. */
  private lettering(run: Exclude<Run, string>): string[] {
    const { caps, letterSpacing } = run as Obj, names: string[] = [];
    if (caps === "all" || caps === "small") { names.push(`caps-${caps}`); this.rule(`.caps-${caps}`, CAPS[caps]!); }
    if (typeof letterSpacing === "number" && letterSpacing) { const name = `spaced-${String(letterSpacing).replace(/[^\d]+/g, "-")}`; names.push(name); this.rule(`.${name}`, { "letter-spacing": `${letterSpacing}em` }); }
    return names;
  }

  private weighted(weight: number): string {
    this.rule(`.weight-${weight}`, { "font-weight": String(weight) });
    return `weight-${weight}`;
  }

  private sized(size: number): string {
    const name = `size-${Math.round(size)}`;
    this.rule(`.${name}`, { "font-size": px(size) });
    return name;
  }
}

/** The color and size the nth equation of a block is drawn with. */
function nodesWith(nodes: readonly HtmlElement[], nth: number): { fill?: string; size: number } | undefined {
  const node = nodes.flatMap((from) => [from, ...elementsOf(from)]).filter((from) => from.attrs["data-opf-segment"] === "math")[nth];
  if (!node) return undefined;
  const fill = cssColor(node.attrs.fill);
  return { ...(fill ? { fill } : {}), size: Number(/scale\(([\d.]+)\)/.exec(node.attrs.transform ?? "")?.[1] ?? node.attrs["font-size"] ?? 16) };
}

const TEXTS = new Set(["title", "subtitle", "tag", "text", "list", "bullets", "quote", "metric", "code", "table"]);
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const CAPS: Record<string, Css> = { all: { "text-transform": "uppercase" }, small: { "font-variant-caps": "small-caps" } };
/** Every word of a payload as it is written. */
const sourceOf = (value: unknown): string => (typeof value === "string" ? value : Array.isArray(value) ? value.map((entry) => (isRecord(entry) && typeof entry.text === "string" ? entry.text : sourceOf(entry))).join(value.every((entry) => typeof entry === "string") && value.length > 1 ? "\u0001" : "") : isRecord(value) ? Object.values(value).map(sourceOf).join("\u0001") : "");
/** Words that are drawn as capitals and written otherwise. */
function capsOf(line: DrawnLine, item: Item): Css {
  const source = sourceOf(item.payload), lower = source.toLowerCase(), raised = line.text.split(/\s+/).some((word) => word !== word.toLowerCase() && word === word.toUpperCase() && !source.includes(word) && lower.includes(word.toLowerCase()));
  return raised && item.field !== "tag" && item.field !== "metric" ? CAPS[smallCaps(line.text, line.parts) ? "small" : "all"]! : {};
}
const HEAD: Css = { padding: "0", border: "0", "text-transform": "none", "text-shadow": "none" };
const COUNTERS: Record<string, string> = { "roman-upper": "upper-roman", "roman-lower": "lower-roman", "alpha-upper": "upper-alpha", "alpha-lower": "lower-alpha" };
const tagOf = (item: Item): string => (/^slides\.\d+\.title$/.test(item.path) ? "h1" : /^slides\.\d+\.subtitle$/.test(item.path) ? "h2" : /^slides\.\d+\.tag$/.test(item.path) ? "tag" : item.drawing !== undefined || item.field === "image" ? "img" : (({ list: "list", bullets: "list", table: "table", code: "pre", quote: "blockquote", metric: "metric", video: "video", embed: "iframe" }) as Record<string, string>)[item.field] ?? "p");
/** One quotation mark of any language. */
const QUOTES = /^["“”„«»‘’‚‹›「」『』《》]$/;
/** Words without the empty lines around them: their room is part of the page's spacing. */
function trimmed(value: unknown): unknown {
  if (typeof value === "string") return value.replace(/^\s*\n|\n\s*$/g, "");
  if (!Array.isArray(value)) return value;
  const runs = [...value] as Run[];
  while (runs.length > 1 && !runText(runs[0]!).trim()) runs.shift();
  while (runs.length > 1 && !runText(runs.at(-1)!).trim()) runs.pop();
  return runs;
}
interface Row { y: number; from?: number; to?: number; width: number; lines: DrawnLine[] }
/** The drawn lines from top to bottom; the pieces of one line are one row. */
function rowsOf(lines: readonly DrawnLine[]): Row[] {
  const rows: Row[] = [];
  for (const line of [...lines].sort((a, b) => a.baseline - b.baseline)) {
    const row = rows.at(-1);
    if (row && line.baseline - row.y < 1) { row.lines.push(line); row.width += line.width ?? 0; if (line.from !== undefined) { row.from = Math.min(row.from ?? line.from, line.from); row.to = Math.max(row.to ?? 0, line.to ?? 0); } }
    else rows.push({ y: line.baseline, width: line.width ?? 0, lines: [line], ...(line.from === undefined ? {} : { from: line.from, to: line.to }) });
  }
  return rows;
}
/** Whether the words break between two rows for a new paragraph, and not because the line is full. */
const parted = (before: Row, after: Row): boolean => before.to !== undefined && after.from !== undefined && after.from > before.to;
/** The line height of the words a line belongs to, as a share of their size. */
function leading(line: DrawnLine, lines: readonly DrawnLine[]): number {
  const alike = lines.filter((other) => !other.marker && other.path === line.path && Math.abs(other.size - line.size) < 0.6), rows = rowsOf(alike), steps = rows.slice(1).flatMap((row, index) => (parted(rows[index]!, row) ? [] : [row.y - rows[index]!.y])).filter((step) => step > line.size / 2);
  // Only the steps inside a paragraph: a new one may stand lower.
  const height = steps.length ? Math.min(...steps) / line.size : 1.22;
  return Math.round(Math.min(2.5, Math.max(1, height)) * 100) / 100;
}
/** Where a browser starts and ends the line that has its words on this baseline: most typefaces stand 0.35 of their size below the middle. */
const topOf = (line: DrawnLine, lines: readonly DrawnLine[]): number => line.baseline - line.size * (leading(line, lines) / 2 + 0.35);
const lowOf = (line: DrawnLine, lines: readonly DrawnLine[]): number => line.baseline + line.size * (leading(line, lines) / 2 - 0.35);
/** Whether the drawing breaks the lines earlier than it must, to make them even. */
function balanced(lines: readonly DrawnLine[], room: number, source: string): boolean {
  const rows = new Map<number, { width: number; text: string }>();
  for (const line of lines) { const key = Math.round(line.baseline), row = rows.get(key) ?? { width: 0, text: "" }; row.width += line.width ?? 0; row.text += line.text; rows.set(key, row); }
  const list = [...rows].sort((a, b) => a[0] - b[0]).map(([, row]) => row);
  const lower = source.toLowerCase(), hard = (before: string, after: string) => lower.split("\n").slice(1).some((next, index) => next.trim().startsWith(after.toLowerCase()) && lower.split("\n")[index]!.trim().endsWith((/\S+$/.exec(before.trim())?.[0] ?? "").toLowerCase()));
  return list.length > 1 && list.length < 7 && (list.length === 2 || list.at(-1)!.width > 0.55 * Math.max(...list.map((row) => row.width))) && list.slice(1).some((row, index) => { const before = list[index]!, word = /^\S+/.exec(row.text.trim())?.[0] ?? "", each = row.width / Math.max(1, row.text.length); return before.width > 0 && row.width > 0 && !hard(before.text, word) && before.width + each * word.length < room * 0.98; });
}
/** The line whose look most of the words have. */
function mostOf(lines: readonly DrawnLine[]): DrawnLine {
  const counts = new Map<string, { line: DrawnLine; count: number }>();
  for (const line of lines) { const key = `${line.size} ${line.weight} ${line.fill}`, known = counts.get(key) ?? { line, count: 0 }; known.count += line.text.length; if (line.text.length > known.line.text.length) known.line = line; counts.set(key, known); }
  return [...counts.values()].reduce((best, entry) => (entry.count > best.count ? entry : best)).line;
}
/** Plain words whose first few are drawn in another color or weight, as runs. */
function leadOf(own: readonly Run[], lines: readonly DrawnLine[], body: DrawnLine): Run[] | undefined {
  const text = own.length === 1 && typeof own[0] === "string" ? own[0] : undefined, first = lines[0]!, alike = (line: DrawnLine) => line.fill === first.fill && line.weight === first.weight;
  if (text === undefined || alike(body)) return undefined;
  const end = lines.findIndex((line) => !alike(line)), letters = lines.slice(0, end).map((line) => line.text).join("").replace(/\s+/g, "").length;
  let at = 0;
  for (let seen = 0; at < text.length && seen < letters; at++) if (/\S/.test(text[at]!)) seen++;
  return at > 0 && at < text.length ? [{ text: text.slice(0, at), ...(first.weight >= 600 && body.weight < 600 ? { bold: true } : {}), ...(first.fill !== body.fill && first.fill ? { color: first.fill } : {}) } as Run, text.slice(at)] : undefined;
}
/** A list whose signs stand at its edge is not centered, whatever the slide's alignment is. */
const startsAt = (item: Item): boolean => (item.field === "list" || item.field === "bullets") && item.lines.some((line) => line.marker && Math.abs(line.x - item.box.x) < 2);
const alignOf = (line: DrawnLine, item: Item): string => (line.anchor === "middle" ? "center" : line.anchor === "end" ? "right" : item.alignment === "center" && !startsAt(item) ? "center" : sideOf(item));
/** The side that lines with places of their own keep to. */
function sideOf(item: Item): string {
  if (item.field === "list" || item.field === "bullets" || item.field === "table" || item.field === "metric") return "left";
  const lines = rowsOf(item.lines.filter((line) => !line.marker && line.width !== undefined && line.anchor === "start")).map((row) => { const x = Math.min(...row.lines.map((line) => line.x)); return { before: x - item.box.x, after: right(item.box) - x - row.width }; }), short = lines.sort((a, b) => b.before - a.before)[0];
  return !short || short.before < 3 ? "left" : Math.abs(short.after) < 4 ? "right" : Math.abs(short.after - short.before) < 6 ? "center" : "left";
}
/** The LaTeX of an equation that is a block of its own. */
const texOf = (item: PageItem): string | undefined => { const [run] = item.path.endsWith(".math") && Array.isArray(item.payload.text) ? (item.payload.text as Obj[]) : []; return isRecord(run) && typeof run.math === "string" ? run.math : undefined; };
function altOf(value: unknown, item: Item): string {
  const named = isRecord(value) ? (value.alt ?? value.title ?? value.name) : undefined;
  const text = named === undefined ? item.lines.map((line) => line.text.trim()).filter(Boolean).slice(0, 24).join(", ") : plainOf(named);
  return text.slice(0, 300) || item.field;
}
/** The block a payload stands in; the payload itself where a slide has it without blocks. */
const itemsIn = (cell: Cell): Item[] => (cell.item ? [cell.item] : (cell.cells ?? []).flatMap(itemsIn));
const blockOf = (path: string): string => (/\.blocks\.\d+\.[A-Za-z]+$/.test(path) ? path.replace(/\.[A-Za-z]+$/, "") : path);
const drawable = (root: HtmlElement): HtmlElement[] => root.children.filter((node): node is HtmlElement => isElement(node) && !["defs", "style", "title", "desc"].includes(node.name));
const holds = (a: Box, b: Box): boolean => a.x <= b.x + 1 && a.y <= b.y + 1 && right(a) >= right(b) - 1 && bottom(a) >= bottom(b) - 1;
const meets = (a: Box, b: Box): boolean => a.x < right(b) - 1 && right(a) > b.x + 1 && a.y < bottom(b) - 1 && bottom(a) > b.y + 1;
const MERMAID = /^\s*(?:---[\s\S]*?---\s*)?(?:%%[^\n]*\n\s*)*(?:graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|journey|mindmap|gitGraph|timeline|quadrantChart)\b/;
const mermaidOf = (value: unknown): string | undefined => { const source = typeof value === "string" ? value : isRecord(value) && typeof value.source === "string" ? value.source : undefined; return source && MERMAID.test(source) ? source : undefined; };
