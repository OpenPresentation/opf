// A small, tolerant HTML reader for the slides of other tools: reveal.js pages, and the HTML that Marp and Slidev decks mix into their
// Markdown. It knows tags, attributes, comments and raw text elements, never runs anything and never throws. Internal module.
import type { Line, Range } from "../markdown/support.js";

export interface HtmlElement {
  name: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
  range: Range;
}
/** Lines of Markdown between HTML tags. */
export interface MarkdownRun {
  lines: Line[];
}
export type HtmlNode = HtmlElement | MarkdownRun | string;

export const isElement = (node: HtmlNode): node is HtmlElement => typeof node === "object" && "name" in node;
export const isRun = (node: HtmlNode): node is MarkdownRun => typeof node === "object" && "lines" in node;

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
/** Elements whose content is text up to their end tag. */
const RAW = new Set(["script", "style", "textarea", "title", "template-raw"]);
/** Elements a start tag of the same kind ends (an `<li>` closes the `<li>` before it). */
const CLOSES: Record<string, readonly string[]> = { li: ["li"], p: ["p"], dt: ["dt", "dd"], dd: ["dt", "dd"], tr: ["tr", "td", "th"], td: ["td", "th"], th: ["td", "th"], tbody: ["thead", "tbody", "tr", "td", "th"], option: ["option"] };
/** Where such an implied end stops looking. */
const SCOPES = new Set(["ul", "ol", "dl", "table", "section", "div", "blockquote", "td", "th"]);
const MAX_DEPTH = 200;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", times: "×", divide: "÷", deg: "°", euro: "€", pound: "£", yen: "¥", cent: "¢", larr: "←", rarr: "→", uarr: "↑", darr: "↓", harr: "↔", rArr: "⇒", le: "≤", ge: "≥", ne: "≠", plusmn: "±", frac12: "½", laquo: "«", raquo: "»", check: "✓", emsp: "\u2003", ensp: "\u2002", thinsp: "\u2009", shy: "\u00ad", para: "¶", sect: "§", infin: "∞", asymp: "≈" };

/** Text with its character references replaced. An unknown one stays as written. */
export function decodeEntities(text: string): string {
  return text.includes("&")
    ? text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,30}));/g, (whole, decimal?: string, hex?: string, name?: string) => {
        if (name) return Object.hasOwn(ENTITIES, name) ? ENTITIES[name]! : whole;
        const code = decimal ? Number(decimal) : Number.parseInt(hex!, 16);
        return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : whole;
      })
    : text;
}

/** The end of the tag that starts at `from` (after its `>`), or -1 when it is not closed. Quoted values may hold `>`. */
export function tagEnd(text: string, from: number): number {
  let quote = "";
  for (let i = from + 1; i < text.length; i++) {
    const c = text[i]!;
    if (quote) {
      if (c === quote) quote = "";
    } else if ((c === '"' || c === "'") && /[=\s]/.test(text[i - 1]!)) quote = c;
    else if (c === ">") return i + 1;
  }
  return -1;
}

function attributesOf(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of source.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g)) {
    const key = match[1]!.toLowerCase();
    if (!Object.hasOwn(attrs, key)) Object.defineProperty(attrs, key, { value: decodeEntities(match[2] ?? match[3] ?? match[4] ?? ""), enumerable: true, configurable: true, writable: true });
  }
  return attrs;
}

/** Builds a tree from HTML text and Markdown lines in the order they are fed. */
export class HtmlTree {
  readonly root: HtmlElement = { name: "#root", attrs: {}, children: [], range: { start: 0, end: 0 } };
  private stack: HtmlElement[] = [this.root];

  private get top(): HtmlElement {
    return this.stack.at(-1)!;
  }

  markdown(line: Line): void {
    const last = this.top.children.at(-1);
    if (last !== undefined && isRun(last)) last.lines.push(line);
    else this.top.children.push({ lines: [line] });
  }

  private text(value: string): void {
    if (value) this.top.children.push(value);
  }

  private open(element: HtmlElement, selfClosing: boolean): void {
    const closes = CLOSES[element.name];
    if (closes) {
      let at = this.stack.length - 1;
      while (at > 0 && !closes.includes(this.stack[at]!.name) && !SCOPES.has(this.stack[at]!.name)) at--;
      if (at > 0 && closes.includes(this.stack[at]!.name)) this.stack.length = at;
    }
    this.top.children.push(element);
    if (!selfClosing && !VOID.has(element.name) && this.stack.length < MAX_DEPTH) this.stack.push(element);
  }

  private close(name: string): void {
    let at = this.stack.length - 1;
    while (at > 0 && this.stack[at]!.name !== name) at--;
    if (at > 0) this.stack.length = at;
  }

  /** Feed HTML text. `base` is its offset in the source; `keepCase` keeps the names of components (`<Youtube>`). */
  html(text: string, base: number, keepCase = false): void {
    let at = 0;
    while (at < text.length) {
      const next = text.indexOf("<", at);
      if (next < 0) break;
      this.text(decodeEntities(text.slice(at, next)));
      if (text.startsWith("<!--", next)) {
        const end = text.indexOf("-->", next + 4);
        at = end < 0 ? text.length : end + 3;
        continue;
      }
      const tag = /^<(\/?)([A-Za-z][A-Za-z0-9:-]*)/.exec(text.slice(next, next + 80));
      if (!tag) {
        const end = /^<[!?]/.test(text.slice(next, next + 2)) ? text.indexOf(">", next) : -1;
        if (end < 0) this.text("<");
        at = end < 0 ? next + 1 : end + 1;
        continue;
      }
      const end = tagEnd(text, next);
      if (end < 0) {
        this.text(decodeEntities(text.slice(next)));
        return;
      }
      const name = keepCase && /[A-Z]/.test(tag[2]!) ? tag[2]! : tag[2]!.toLowerCase();
      at = end;
      if (tag[1]) {
        this.close(name);
        continue;
      }
      const inner = text.slice(next + tag[0].length, end - 1);
      const element: HtmlElement = { name, attrs: attributesOf(inner.replace(/\/\s*$/, "")), children: [], range: { start: base + next, end: base + end } };
      const raw = RAW.has(name) || (name === "script" && element.attrs.type === "text/template");
      this.open(element, /\/\s*$/.test(inner) && (keepCase || !HTML_NAMES.has(name)));
      if (raw && this.top === element) {
        const close = new RegExp(`</${name}\\s*>`, "i").exec(text.slice(at));
        const stop = close ? at + close.index : text.length;
        if (stop > at) element.children.push(name === "textarea" || name === "title" ? decodeEntities(text.slice(at, stop)) : text.slice(at, stop));
        this.stack.pop();
        at = close ? stop + close[0].length : text.length;
      }
      element.range.end = base + at;
    }
    this.text(decodeEntities(text.slice(at)));
  }
}

const HTML_NAMES = new Set("a abbr article aside audio b blockquote body button canvas caption center cite code dd del details dfn div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 header html i iframe ins kbd li main mark math nav object ol p pre q s samp script section small span strong style sub summary sup svg table tbody td template textarea tfoot th thead title tr u ul var video".split(" "));

/** Parse a whole HTML document or fragment. */
export function parseHtml(text: string): HtmlElement {
  const tree = new HtmlTree();
  tree.html(text, 0);
  return tree.root;
}

export function* elementsOf(node: HtmlElement): Generator<HtmlElement> {
  for (const child of node.children)
    if (isElement(child)) {
      yield child;
      yield* elementsOf(child);
    }
}

/** The text of a node, as written (no white space is collapsed). */
export const textOf = (node: HtmlNode): string => (typeof node === "string" ? node : isRun(node) ? node.lines.map((line) => line.text).join("\n") : node.name === "br" ? "\n" : node.children.map(textOf).join(""));

/** The source of an element written again as XML (an inline SVG drawing). */
export function outerHtml(node: HtmlNode): string {
  const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  if (typeof node === "string") return escape(node);
  if (isRun(node)) return escape(textOf(node));
  const attrs = Object.entries(node.attrs).map(([key, value]) => ` ${SVG_CASE[key] ?? key}="${escape(value).replaceAll('"', "&quot;")}"`).join("");
  const name = SVG_CASE[node.name] ?? node.name;
  return node.children.length ? `<${name}${attrs}>${node.children.map(outerHtml).join("")}</${name}>` : `<${name}${attrs}/>`;
}
const SVG_CASE = Object.fromEntries("viewBox preserveAspectRatio gradientTransform gradientUnits linearGradient radialGradient clipPath clipPathUnits patternUnits patternTransform patternContentUnits spreadMethod textLength lengthAdjust markerWidth markerHeight markerUnits refX refY stdDeviation baseFrequency numOctaves startOffset textPath foreignObject feGaussianBlur feOffset feMerge feMergeNode feBlend feFlood feComposite feColorMatrix feDropShadow maskUnits maskContentUnits filterUnits primitiveUnits".split(" ").map((name) => [name.toLowerCase(), name]));
