// What a slide looks like, read from OPF's own drawing of it: where each line of text stands and in what type, the panels behind blocks,
// and the parts that only a picture can keep. Internal module of the Marp, Slidev and reveal.js writers.
import type { RevealEffect, RevealPlace } from "../reveals.js";
import { cssColor } from "./css.js";
import { type HtmlElement, type HtmlNode, HtmlTree, elementsOf, isElement, outerHtml, textOf } from "./html.js";

export interface Box { x: number; y: number; width: number; height: number }
export const right = (box: Box): number => box.x + box.width;
export const bottom = (box: Box): number => box.y + box.height;
export const around = (boxes: readonly Box[]): Box => {
  const x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y));
  return { x, y, width: Math.max(...boxes.map(right)) - x, height: Math.max(...boxes.map(bottom)) - y };
};

export interface DrawnLine {
  /** The closest traced path, and whether the line is a list's marker. */
  path: string;
  marker: boolean;
  text: string;
  x: number;
  baseline: number;
  size: number;
  weight: number;
  italic: boolean;
  family: string;
  fill?: string;
  anchor: string;
  /** How wide the words were drawn, where the drawing says. */
  width?: number;
  spacing: number;
  /** Where its words stand in the source, where the drawing says. */
  from?: number;
  to?: number;
  parts: { text: string; fill?: string; size: number; weight: number }[];
}
export interface Panel { box: Box; fill?: string; opacity?: number; stroke?: string; strokeWidth: number; dashed?: boolean; radius: number }

const own = (value: object, key: string): boolean => Object.hasOwn(value, key);
const number = (value: string | undefined, or = 0): number => { const found = Number.parseFloat(value ?? ""); return Number.isFinite(found) ? found : or; };
const paint = (value: string | undefined): string | undefined => (value && value !== "none" ? cssColor(value) : undefined);

/** The drawing as a tree. Tag names keep their case. */
export function readDrawing(svg: string): HtmlElement {
  const tree = new HtmlTree();
  tree.html(svg, 0, true);
  return tree.root.children.find((node): node is HtmlElement => isElement(node) && node.name === "svg") ?? tree.root;
}
/** The same tree without the groups that hold what waits for a click: what stood in one says so itself. */
export function unwrapped(node: HtmlElement, place?: { step: string; effect: string }): HtmlElement {
  const children = node.children.flatMap((child): HtmlNode[] => {
    if (!isElement(child)) return [child];
    const step = child.attrs["data-opf-reveal"];
    if (step === undefined) return [unwrapped(child, place)];
    return unwrapped({ ...child, attrs: {} }, { step, effect: child.attrs["data-opf-effect"] ?? "fade" }).children;
  });
  return { ...node, attrs: place && !own(node.attrs, "data-opf-wait") ? { ...node.attrs, "data-opf-wait": place.step, "data-opf-wait-effect": place.effect } : node.attrs, children };
}
/** The clicks that parts of these nodes wait for. */
export function waitsIn(nodes: readonly HtmlElement[]): RevealPlace[] {
  const found = new Map<number, RevealPlace>();
  for (const node of nodes) for (const { attrs } of [node, ...elementsOf(node)]) if (attrs["data-opf-wait"]) found.set(Number(attrs["data-opf-wait"]), { step: Number(attrs["data-opf-wait"]), effect: attrs["data-opf-wait-effect"] as RevealEffect });
  return [...found.values()].sort((a, b) => a.step - b.step);
}
/** What of a drawn part comes with the clicks `keeps` names (0: there from the start), in the groups that place it. */
export function layerOf(node: HtmlElement, keeps: (step: number) => boolean): HtmlElement | undefined {
  const inner = node.children.filter(isElement);
  if (node.name === "defs" || node.name === "style") return node;
  if (node.name !== "g" || !inner.length || !inner.some((child) => [child, ...elementsOf(child)].some(({ attrs }) => attrs["data-opf-wait"] !== node.attrs["data-opf-wait"]))) return keeps(Number(node.attrs["data-opf-wait"] ?? 0)) ? node : undefined;
  const children = inner.flatMap((child) => layerOf(child, keeps) ?? []);
  return children.some((child) => child.name !== "defs" && child.name !== "style") ? { ...node, children } : undefined;
}

export const pathOf = (node: HtmlElement): string | undefined => node.attrs["data-opf-path"] ?? node.attrs["data-opf-step-path"] ?? node.attrs["data-opf-arrangement-path"] ?? node.attrs["data-opf-image-callout"] ?? node.attrs["data-opf-surface"];
export const within = (path: string | undefined, root: string): boolean => path !== undefined && (path === root || path.startsWith(`${root}.`));

const placed = (node: HtmlElement, at: "start" | "end"): number | undefined => { const value = node.attrs[`data-opf-text-${at}`] ?? node.attrs[`data-opf-source-${at}`]; return value === undefined ? undefined : Number(value); };
/** Small capitals are drawn as capitals of two sizes. */
export const smallCaps = (text: string, parts: DrawnLine["parts"]): boolean => { const most = Math.max(...parts.map((part) => part.size)); return parts.length > 1 && text === text.toUpperCase() && text !== text.toLowerCase() && parts.some((part) => Math.abs(part.size / most - 0.8) < 0.01) && parts.every((part) => part.size === most || Math.abs(part.size / most - 0.8) < 0.01); };

/** Every line of text under `node`, in the order it is drawn. */
export function linesOf(node: HtmlElement, inherited: { path: string; attrs: Record<string, string>; step?: boolean } = { path: "", attrs: {} }): DrawnLine[] {
  const path = node.attrs["data-opf-path"] ?? node.attrs["data-opf-step-path"] ?? inherited.path, attrs = { ...inherited.attrs, ...node.attrs }, step = inherited.step || node.attrs["data-opf-step-path"] !== undefined;
  if (node.name !== "text") return node.children.filter(isElement).flatMap((child) => linesOf(child, { path, attrs, step }));
  const text = textOf(node);
  if (!text.trim()) return [];
  const parts: DrawnLine["parts"] = [];
  const visit = (part: HtmlNode, from: Record<string, string>): void => {
    if (isElement(part)) { const own = { ...from, ...part.attrs }; for (const child of part.children) visit(child, own); }
    else if (textOf(part)) parts.push({ text: textOf(part), fill: paint(from.fill), size: number(from["font-size"], 16), weight: number(from["font-weight"], 400) });
  };
  for (const child of node.children) visit(child, attrs);
  const lead = parts.reduce((best, part) => (part.text.length > best.text.length ? part : best)), [first] = node.children, inner = isElement(first!) ? { ...attrs, ...first.attrs } : attrs;
  return [{
    path, marker: step || node.attrs["data-opf-path"] === undefined && node.attrs["text-anchor"] === undefined && /(?:list|bullets)$/.test(path), text, x: number(node.attrs.x ?? inner.x), baseline: number(node.attrs.y), size: smallCaps(text, parts) ? Math.max(...parts.map((part) => part.size)) : lead.size, weight: lead.weight, italic: inner["font-style"] === "italic", family: inner["font-family"] ?? "",
    ...(lead.fill ? { fill: lead.fill } : {}), anchor: attrs["text-anchor"] ?? "start", ...(node.attrs.textlength || inner.textlength ? { width: [node, ...elementsOf(node)].reduce((sum, part) => sum + number(part.attrs.textlength), 0) } : {}), spacing: number(attrs["letter-spacing"]), parts, ...(placed(node, "start") === undefined ? {} : { from: placed(node, "start"), to: placed(node, "end") }),
  }];
}

/** A plain filled or outlined shape as a panel: a rectangle, or a path that goes around one. */
export function panelOf(node: HtmlElement): Panel | undefined {
  const { attrs } = node;
  let box: Box | undefined, radius = 0;
  if (node.name === "rect") { box = { x: number(attrs.x), y: number(attrs.y), width: number(attrs.width), height: number(attrs.height) }; radius = number(attrs.rx); }
  else if (node.name === "path" && /^[\sMLAHVZ\d.,-]+$/.test(attrs.d ?? "")) {
    const xs: number[] = [], ys: number[] = [];
    for (const [, command, rest] of attrs.d!.matchAll(/([MLA])([^MLAHVZ]*)/g)) { const n = rest!.trim().split(/[\s,]+/).map(Number); if (command === "A") { radius = Math.max(radius, n[0]!); xs.push(n[5]!); ys.push(n[6]!); } else { xs.push(n[0]!); ys.push(n[1]!); } }
    // Four edges drawn one by one, each a little longer than the side: the sides are where the edges run.
    const edges = [...attrs.d!.matchAll(/M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)/g)].map((match) => match.slice(1).map(Number));
    if (edges.length === 4) { const sides = edges.filter((edge) => edge[0] === edge[2]).map((edge) => edge[0]!), levels = edges.filter((edge) => edge[1] === edge[3]).map((edge) => edge[1]!); if (sides.length === 2 && levels.length === 2) { xs.splice(0, xs.length, ...sides, ...sides); ys.splice(0, ys.length, ...levels, ...levels); } }
    if (xs.length > 3 && xs.every(Number.isFinite) && ys.every(Number.isFinite)) box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
  }
  if (!box) return undefined;
  const fill = paint(attrs.fill), stroke = paint(attrs.stroke), opacity = number(attrs["fill-opacity"], 1) * number(attrs.opacity, 1);
  return { box, radius, strokeWidth: stroke ? number(attrs["stroke-width"], 1) : 0, ...(fill ? { fill } : {}), ...(stroke ? { stroke } : {}), ...(stroke && attrs["stroke-dasharray"] && attrs["stroke-dasharray"] !== "none" ? { dashed: true } : {}), ...(opacity < 1 ? { opacity } : {}) };
}
const near = (a: number, b: number) => Math.abs(a - b) < 1.5;
export const sameBox = (a: Box, b: Box): boolean => near(a.x, b.x) && near(a.y, b.y) && near(a.width, b.width) && near(a.height, b.height);

/** The panel drawn at `box`: a fill and an outline may be two shapes. */
export function panelAt(root: HtmlElement, box: Box): Panel | undefined {
  let found: Panel | undefined;
  for (const node of elementsOf(root)) {
    const panel = panelOf(node);
    if (panel && sameBox(panel.box, box) && (panel.fill || panel.stroke)) found = found ? { ...panel, ...found, ...(found.stroke ? {} : { stroke: panel.stroke, strokeWidth: panel.strokeWidth, dashed: panel.dashed }) } : panel;
  }
  return found;
}

/** Part of the drawing as an SVG file of its own. */
export function cutSvg(root: HtmlElement, nodes: readonly HtmlElement[], box: Box): string {
  const clean = (node: HtmlNode): HtmlNode => (isElement(node) ? { ...node, attrs: Object.fromEntries(Object.entries(node.attrs).filter(([key]) => !/^(?:data-opf|aria-|role$)/.test(key))), children: node.children.map(clean) } : node);
  const defs = root.children.filter((node): node is HtmlElement => isElement(node) && (node.name === "defs" || node.name === "style") && !nodes.includes(node)), body = nodes.map((node) => outerHtml(clean(node))).join("\n");
  // Only the definitions the part uses.
  const used = (text: string) => new Set([...text.matchAll(/(?:url\(#|href="#)([^")]+)/g)].map((match) => match[1]!));
  const wanted = used(body), all = defs.flatMap((node) => (node.name === "style" ? [node] : node.children.filter(isElement))), kept = new Set<HtmlElement>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const node of all) if (!kept.has(node) && (node.name === "style" ? /@font-face/.test(textOf(node)) && /<text/.test(body) : wanted.has(node.attrs.id ?? "") || [...elementsOf(node)].some((inner) => wanted.has(inner.attrs.id ?? "")))) { kept.add(node); for (const id of used(outerHtml(node))) wanted.add(id); grew = true; }
  }
  const round = (value: number) => Math.round(value * 100) / 100, size = [box.x, box.y, box.width, box.height].map(round);
  const head = [...kept].map((node) => (node.name === "style" ? `<style>${textOf(node)}</style>` : outerHtml(clean(node)))).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${size.join(" ")}" width="${size[2]}" height="${size[3]}">${head ? `<defs>${head}</defs>` : ""}${body}</svg>\n`;
}

/** The first type a run of text is drawn in. */
export function drawnRun(lines: readonly DrawnLine[], text: string): DrawnLine["parts"][number] | undefined {
  const wanted = text.trim().toLowerCase();
  for (const line of lines) for (const part of line.parts) { const drawn = part.text.trim().toLowerCase(); if (drawn && (wanted.startsWith(drawn) || drawn.startsWith(wanted))) return part; }
  return undefined;
}

/** The room a drawn part takes, a little generous for curves. */
export function boundsOf(node: HtmlElement): Box | undefined {
  const boxes: Box[] = [];
  for (const { name, attrs } of [node, ...elementsOf(node)]) {
    const n = (key: string) => number(attrs[key]);
    if (name === "defs" || attrs.transform) return undefined;
    if (name === "rect" || name === "image") boxes.push({ x: n("x"), y: n("y"), width: n("width"), height: n("height") });
    else if (name === "circle") boxes.push({ x: n("cx") - n("r"), y: n("cy") - n("r"), width: 2 * n("r"), height: 2 * n("r") });
    else if (name === "ellipse") boxes.push({ x: n("cx") - n("rx"), y: n("cy") - n("ry"), width: 2 * n("rx"), height: 2 * n("ry") });
    else if (name === "line") boxes.push({ x: Math.min(n("x1"), n("x2")), y: Math.min(n("y1"), n("y2")), width: Math.abs(n("x2") - n("x1")), height: Math.abs(n("y2") - n("y1")) });
    else if (name === "g" && attrs["data-opf-box-width"] !== undefined) boxes.push({ x: n("data-opf-box-x"), y: n("data-opf-box-y"), width: n("data-opf-box-width"), height: n("data-opf-box-height") });
    else if (name === "path" || name === "polygon" || name === "polyline") {
      const xs: number[] = [], ys: number[] = [];
      for (const [, command, rest] of (attrs.d ?? `M${attrs.points ?? ""}`).matchAll(/([A-Z])([^A-Z]*)/g)) {
        const values = (rest!.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
        if (command === "H") xs.push(...values);
        else if (command === "V") ys.push(...values);
        else if (command === "A") for (let i = 5; i < values.length; i += 7) { xs.push(values[i]!); ys.push(values[i + 1]!); }
        else for (let i = 0; i + 1 < values.length; i += 2) { xs.push(values[i]!); ys.push(values[i + 1]!); }
      }
      if (xs.length && ys.length) boxes.push({ x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) });
    }
  }
  return boxes.length ? around(boxes) : undefined;
}
