// The content of one slide of another tool, read from its HTML and Markdown: headings, blocks, columns and named slots in order, and
// their arrangement as an OPF slide. Internal module.
import { type Obj, type Run, clone, isRecord, mergeRuns, own, plainOf, runsOf } from "../convert/shared.js";
import { matchBracket, mathSpan, readDestination, unescapeInline } from "../markdown/inline.js";
import { parseInline } from "../markdown/inline.js";
import { fenceClose, fenceStart, parseForeignBlocks } from "../markdown/parse.js";
import { type Ctx, type Line, type Range, lineRange } from "../markdown/support.js";
import { type Arrival, type Clicks, arrivalOf, pointsReveal, settleReveals, stepAt, withoutArrival } from "./clicks.js";
import { cssColor, declarationsOf } from "./css.js";
import { type HtmlElement, type HtmlNode, HtmlTree, decodeEntities, isElement, isRun, outerHtml, tagEnd, textOf } from "./html.js";

type Text = string | Run[];
export type Item =
  | { kind: "heading"; level: number; value: Text; range: Range; wait?: Arrival }
  | { kind: "block"; payload: Obj; range: Range; parts?: Range[] }
  | { kind: "columns"; columns: Item[][]; tracks: number; range: Range }
  | { kind: "slot"; name: string; range: Range };

export interface ContentHost {
  ctx: Ctx;
  /** The tool, which starts the rule ids of its findings: `marp`, `slidev`, `reveal`. */
  tool: string;
  /** JSON Pointer of the slide. */
  path: string;
  /** A picture or clip address as OPF writes it. */
  source(url: string): string;
  /** A link as OPF writes it, or undefined for one that leads nowhere outside the tool. */
  link(url: string): string | undefined;
  /** The words between the brackets of a Markdown picture: its text, or undefined when the tool takes the picture for itself. */
  picture?(alt: string, src: string, range: Range): string | undefined;
  /** What a picture OPF drew stands for, by its address as OPF writes it. */
  kept?: ReadonlyMap<string, Obj>;
  /** Classes of the deck's own style sheet that stand their children side by side. */
  columnClasses?: ReadonlySet<string>;
  /** Style sheets inside the slide. */
  style?(css: string): void;
  notes?(text: string): void;
  /** A short line over the title. */
  tag?(text: string): void;
  /** The clicks of the slide so far. */
  clicks?: Clicks;
}
const clicksOf = (host: ContentHost): Clicks => (host.clicks ??= { last: 0 });
/** The items come with a click, but for what comes later by itself. */
function waitFor(items: readonly Item[], wait: Arrival): void {
  for (const item of items) {
    if (item.kind === "heading") item.wait ??= wait;
    else if (item.kind === "block") item.payload.reveal ??= { ...wait };
    else if (item.kind === "columns") for (const column of item.columns) waitFor(column, wait);
  }
}

const BLANK = /^[ \t]*$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
const INLINE_TAGS = "a|abbr|b|br|cite|code|del|em|font|i|ins|kbd|mark|q|s|samp|small|span|strike|strong|sub|sup|u|var|Link";
const BLOCK_TAG = new RegExp(`^[ \\t]*<(?!(?:/?(?:${INLINE_TAGS}))(?:[\\s/>]|$))/?[A-Za-z][A-Za-z0-9:-]*(?:[\\s/>]|$)`);
const TABLE_DELIMITER = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)+\|?[ \t]*$/;

export const lost = (host: ContentHost, what: string, range: Range): void => host.ctx.report(`${host.tool}/left-out`, "warning", `${what} has no OPF form, so it was left out.`, "Add it again in OPF if the slide needs it.", range, host.path);

// --- Markdown ------------------------------------------------------------------------------------

/** Call `edit` on the parts of a text outside code spans. */
function outsideCode(text: string, edit: (part: string) => string): string {
  let out = "", at = 0;
  // An equation is LaTeX and not Markdown: a private character stands for it meanwhile.
  const equations: string[] = [];
  if (text.includes("$")) {
    let plain = "";
    const code = /(`+)(?!`)[\s\S]*?[^`]\1(?!`)/y;
    for (let i = 0; i < text.length; ) {
      code.lastIndex = i;
      const span = text[i] === "`" ? code.exec(text)?.[0] : undefined, found = text[i] === "$" ? mathSpan(text, i) : undefined;
      if (found && equations.length < 6400) { plain += String.fromCharCode(0xe000 + equations.length); equations.push(text.slice(i, found.end)); i = found.end; }
      else { const part = span ?? (text[i] === "\\" ? text.slice(i, i + 2) : text[i]!); plain += part; i += part.length; }
    }
    if (equations.length) return outsideCode(plain, edit).replace(/[\ue000-\uf8ff]/g, (sign) => equations[sign.charCodeAt(0) - 0xe000] ?? sign);
  }
  for (const match of text.matchAll(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g)) {
    out += edit(text.slice(at, match.index)) + match[0];
    at = match.index + match[0].length;
  }
  return out + edit(text.slice(at));
}

/** Inline HTML and attribute lists of the tools as the inline syntax of OPF Markdown. */
function inlineMarkdown(text: string, host: ContentHost): string {
  return outsideCode(text, (part) => {
    let s = part;
    if (s.includes("<")) {
      s = s
        .replace(/<span\b([^>]*)>([^<>[\]]*)<\/span>/gi, (_, attrs: string, inner: string) => { const color = cssColor(declarationsOf(/style\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs)?.slice(1).find(Boolean) ?? "").color); return color && inner.trim() ? `[${inner}]{color=${color}}` : inner; })
        .replace(/<(?:a|Link)\b[^>]*\b(?:href|to)\s*=\s*(?:"([^"\s]*)"|'([^'\s]*)')[^>]*>([^<>[\]]*)<\/(?:a|Link)>/gi, (_, a: string | undefined, b: string | undefined, inner: string) => `[${inner}](${a ?? b})`)
        .replace(/<(strong|b)\b[^>]*>(\s*)([\s\S]*?)(\s*)<\/\1>/gi, "$2**$3**$4")
        .replace(/<(em|i)\b[^>]*>(\s*)([\s\S]*?)(\s*)<\/\1>/gi, "$2*$3*$4")
        .replace(/<(s|del|strike)\b[^>]*>(\s*)([\s\S]*?)(\s*)<\/\1>/gi, "$2~~$3~~$4")
        .replace(/<(code|kbd|samp)\b[^>]*>([^<`]*)<\/\1>/gi, "`$2`")
        .replace(/<(u|ins)\b[^>]*>/gi, "<u>").replace(/<\/ins>/gi, "</u>")
        .replace(/<(sup|sub)\s[^>]*>/gi, "<$1>")
        .replace(/<\/?(?!(?:u|sup|sub|br)\s*\/?>|https?:|mailto:)[A-Za-z][A-Za-z0-9:-]*(?:\s[^<>]*)?\/?>/g, "").replace(/[ \t]*<br\s*\/?>[ \t]*/gi, "<br>").replace(/(?:<br>)+$/, "");
    }
    // Slidev's and markdown-it's attribute lists: [text]{.class}, `code`{.class}, a trailing {.class}.
    s = s.replace(/([\])*_`])\{[.#:][^{}]*\}/g, "$1").replace(/\s\{[.#][^{}]*\}\s*$/g, "");
    // GitHub's task boxes and callout labels.
    s = s.replace(/^(\s*(?:[-+*]|\d+[.)])\s+)\[( |x|X)\]\s/, (_, marker: string, mark: string) => `${marker}${mark === " " ? "☐" : "☑"} `).replace(/^(\s*>\s*)\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/, "$1");
    return decodeEntities(s).replaceAll("\u00a0", " ");
  });
}

interface Picture {
  alt: string;
  src: string;
  title?: string;
  start: number;
  end: number;
}
function picturesOf(text: string): Picture[] {
  const found: Picture[] = [];
  let code = "";
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\") { i++; continue; }
    if (text[i] === "`") {
      const run = /^`+/.exec(text.slice(i))![0];
      code = code ? (run === code ? "" : code) : text.indexOf(run, i + run.length) > 0 ? run : "";
      i += run.length - 1;
      continue;
    }
    if (code || text[i] !== "!" || text[i + 1] !== "[") continue;
    const close = matchBracket(text, i + 1), dest = close > 0 && text[close + 1] === "(" ? readDestination(text, close + 1) : undefined;
    if (!dest?.url) continue;
    found.push({ alt: unescapeInline(text.slice(i + 2, close)), src: dest.url, ...(dest.title ? { title: dest.title } : {}), start: i, end: dest.end });
    i = dest.end - 1;
  }
  return found;
}

export const imagePayload = (host: ContentHost, src: string, alt?: string, title?: string): Obj => {
  const address = host.source(src), file = /\.(?:mp4|webm|mov|m4v|ogv)(?:[?#]|$)/i.test(address);
  const words = { ...(alt?.trim() ? { alt: alt.trim() } : {}), ...(title?.trim() ? { title: title.trim() } : {}) };
  return { [file ? "video" : "image"]: Object.keys(words).length ? { src: address, ...words } : address };
};

/** The items of Markdown lines: headings, pictures, slots, and OPF blocks for everything between them. */
function markdownItems(host: ContentHost, source: readonly Line[], references: ReadonlyMap<string, string>): Item[] {
  const items: Item[] = [], { ctx } = host;
  let run: Line[] = [], after: Item[] = [];
  const flush = () => {
    if (run.some((line) => !BLANK.test(line.text))) for (const block of parseForeignBlocks(ctx, run, host.path)) {
      const payload = withLinks(block.payload, host), first = host.tool === "marp" && Array.isArray(payload.list) ? run.find((line) => line.end > block.range.start && !BLANK.test(line.text)) : undefined;
      // Marp shows the points of a list one at a time when it is written with `*` or `1)`.
      if (first && /^ {0,3}(?:\*|\d+\))[ \t]/.test(first.text)) pointsWait(payload, clicksOf(host), clicksOf(host).last + 1);
      items.push({ kind: "block", ...block, payload });
    }
    items.push(...after);
    run = [];
    after = [];
  };
  const inline = (text: string, range: Range) => withLinks(parseInline(inlineMarkdown(refer(text), host), (rule, message) => ctx.report(`${host.tool}/${rule.replace(/^markdown\//, "")}`, "warning", message, "Check this text on the slide.", range, host.path)), host) as Text;
  const refer = (text: string) => (references.size ? outsideCode(text, (part) => part.replace(/(!?\[[^[\]]*\])(?:\[([^[\]]*)\])?(?!\(|\{|:)/g, (whole, label: string, id?: string) => { const url = references.get((id || label.replace(/^!?\[|\]$/g, "")).trim().toLowerCase()); return url ? `${label}(${url})` : whole; })) : text);
  let fence: RegExp | undefined;
  for (let i = 0; i < source.length; i++) {
    const line = source[i]!, text = line.text;
    if (fence) {
      if (fence.test(text)) fence = undefined;
      run.push(line);
      continue;
    }
    const open = fenceStart(text);
    if (open) {
      // Slidev's magic move holds the steps of one code block: the last step is the finished code.
      if (/^(?:md|markdown)\s+magic-move/.test(open.info)) {
        const close = fenceClose(open.fence);
        let end = i + 1;
        while (end < source.length && !close.test(source[end]!.text)) end++;
        const inner = source.slice(i + 1, end), starts = inner.flatMap((entry, at) => (fenceStart(entry.text) && inner.slice(0, at).filter((before) => /^\s*`{3,}/.test(before.text)).length % 2 === 0 ? [at] : []));
        run.push({ ...line, text: "" }, ...inner.slice(starts.at(-1) ?? 0));
        i = end;
        continue;
      }
      fence = fenceClose(open.fence);
      if (!source.slice(i + 1).some((entry) => fence!.test(entry.text))) fence = /^$(?!)/; // never closed: the rest is code
      run.push(line);
      continue;
    }
    const slot = /^::\s*([\w.-]+)\s*::\s*$/.exec(text);
    if (slot) {
      flush();
      items.push({ kind: "slot", name: slot[1]!, range: lineRange(line) });
      continue;
    }
    const heading = HEADING.exec(text), next = source[i + 1];
    const under = !heading && next && /^ {0,3}(=+|-+)[ \t]*$/.exec(next.text)?.[1];
    const starts = !BLANK.test(text) && !/^ {0,3}(?:[-+*>|]|\d+[.)])(?:[ \t]|$)/.test(text) && (i === 0 || BLANK.test(source[i - 1]!.text) || run.length === 0);
    if (heading || (under && starts)) {
      flush();
      const range = lineRange(line, under ? next! : line), level = heading ? heading[1]!.length : (under || "")[0] === "=" ? 1 : 2;
      const words = (heading ? (heading[2] ?? "").replace(/(?:^|[ \t]+)#+[ \t]*$/, "") : text).trim(), pictures = picturesOf(words);
      const rest = pictures.reduceRight((left, picture) => left.slice(0, picture.start) + left.slice(picture.end), words).trim();
      if (rest) items.push({ kind: "heading", level, value: inline(rest, range), range });
      for (const picture of pictures) items.push(...pictureItem(host, picture, range));
      if (under) i++;
      continue;
    }
    // A table may leave out its outer pipes.
    if (next && text.includes("|") && !/^\s*\|/.test(text) && TABLE_DELIMITER.test(next.text) && !fenceStart(text)) {
      let at = i;
      while (at < source.length && source[at]!.text.includes("|")) { const row = source[at]!.text.trim(); run.push({ ...source[at]!, text: inlineMarkdown(refer(`|${row.replace(/^\|/, "")}`), host) }); at++; }
      i = at - 1;
      continue;
    }
    const referred = refer(text), pictures = picturesOf(referred), range = lineRange(line);
    if (pictures.length) {
      const flows = /^\s*(?:[-+*>|]|\d+[.)]\s)/.test(referred);
      const found = pictures.flatMap((picture) => pictureItem(host, picture, range));
      const rest = pictures.reduceRight((left, picture) => left.slice(0, picture.start) + left.slice(picture.end), referred);
      const words = rest.replace(/^\s*(?:[-+*]|\d+[.)])\s*$/, "").trim() ? rest : "";
      if (flows) {
        after.push(...found);
        run.push({ ...line, text: inlineMarkdown(words, host) });
      } else {
        if (words) run.push({ ...line, text: inlineMarkdown(words, host) });
        flush();
        items.push(...found);
      }
      continue;
    }
    // Who said a quote, as `<cite>`.
    const cited = /^(\s*>\s*)<cite>(.*)<\/cite>\s*$/i.exec(referred);
    if (cited) { run.push({ ...line, text: `${cited[1]}— ${inlineMarkdown(cited[2]!, host)}` }); continue; }
    // An item's description stands under it in small type.
    const described = /^(\s*)((?:[-+*]|\d+[.)])\s+.*?)\s*<br\s*\/?>\s*<small>(.*)<\/small>\s*$/i.exec(referred);
    if (described) {
      run.push({ ...line, text: inlineMarkdown(described[1]! + described[2]!, host) }, { ...line, text: `${described[1]}    : ${inlineMarkdown(described[3]!, host)}` });
      continue;
    }
    run.push({ ...line, text: inlineMarkdown(referred, host) });
  }
  flush();
  return items;
}

function pictureItem(host: ContentHost, { alt, src, title }: Pick<Picture, "alt" | "src" | "title">, range: Range): Item[] {
  const kept = host.kept?.get(host.source(src));
  if (kept) return [{ kind: "block", payload: clone(kept), range }];
  const words = host.picture ? host.picture(alt, src, range) : alt;
  return words === undefined ? [] : [{ kind: "block", payload: imagePayload(host, src, words, title), range }];
}

/** The links of a payload's runs as OPF writes them; the text of a link that leads nowhere stays. */
function withLinks<T>(value: T, host: ContentHost): T {
  if (Array.isArray(value)) return value.map((entry) => withLinks(entry, host)) as T;
  if (!isRecord(value)) return value;
  const out: Obj = {};
  for (const [key, entry] of Object.entries(value)) {
    if (key === "link" && typeof entry === "string") {
      const link = host.link(entry);
      if (link) out.link = link;
    } else out[key] = key === "source" ? entry : withLinks(entry, host);
  }
  return out as T;
}

/** Slide Markdown that may hold HTML, as a tree. */
export function treeOf(lines: readonly Line[]): HtmlElement {
  const tree = new HtmlTree();
  let fence: RegExp | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (fence) {
      if (fence.test(line.text)) fence = undefined;
      tree.markdown(line);
      continue;
    }
    const open = fenceStart(line.text);
    if (open) {
      fence = fenceClose(open.fence);
      if (!lines.slice(i + 1).some((entry) => fence!.test(entry.text))) fence = undefined;
      tree.markdown(line);
      continue;
    }
    if (!BLOCK_TAG.test(line.text)) {
      tree.markdown(line);
      continue;
    }
    // A tag, a style sheet, a script, a drawing or preformatted text runs over as many lines as it needs.
    let text = line.text, end = i;
    const more = () => { text += `\n${lines[++end]!.text}`; };
    while (end + 1 < lines.length && end - i < 40 && unclosedTag(text)) more();
    const raw = /^[ \t]*<(style|script|svg|pre|textarea|table|ul|ol|dl|p|video|h[1-6])\b/i.exec(text)?.[1];
    if (raw && !new RegExp(`</${raw}\\s*>`, "i").test(text) && lines.slice(end + 1).some((entry) => new RegExp(`</${raw}\\s*>`, "i").test(entry.text))) while (!new RegExp(`</${raw}\\s*>`, "i").test(text)) more();
    tree.html(text, line.start, true);
    i = end;
  }
  return tree.root;
}

function unclosedTag(text: string): boolean {
  const at = text.lastIndexOf("<");
  return at >= 0 && /^<\/?[A-Za-z]/.test(text.slice(at)) && tagEnd(text, at) < 0;
}

// --- HTML ----------------------------------------------------------------------------------------

const TRANSPARENT = new Set(["#root", "div", "section", "article", "main", "header", "footer", "center", "figure", "details", "summary", "form", "fieldset", "nav", "aside", "template", "a", "body", "html"]);
const INLINE = new Set([...INLINE_TAGS.split("|"), "label", "time", "data", "button", "tspan", "math"]);
const SIDE_BY_SIDE = /^(?:columns?|cols?|row|two-columns?|three-columns?|grid-?[2-4]|split|multi-?columns?|r-hstack|side-by-side)$/;

interface Style {
  bold?: true;
  italic?: true;
  underline?: true;
  strikethrough?: true;
  code?: true;
  superscript?: true;
  subscript?: true;
  color?: string;
  link?: string;
}

/** The runs of inline HTML. White space collapses as a browser collapses it. */
export function inlineOf(nodes: readonly HtmlNode[], host: ContentHost): Text {
  const runs: Run[] = [];
  const visit = (node: HtmlNode, style: Style): void => {
    if (typeof node === "string" || isRun(node)) {
      const text = textOf(node).replace(/[ \t\r\n\f]+/g, " ");
      if (text) runs.push(Object.keys(style).length ? { text, ...style } : text);
      return;
    }
    if (node.name === "br") { runs.push("\n"); return; }
    if (isEquation(node)) { runs.push({ math: node.attrs["data-math"]!, ...(style.color ? { color: style.color } : {}) }); return; }
    if (["script", "style", "svg", "img", "video", "iframe", "ul", "ol", "table", "pre"].includes(node.name)) return;
    const css = declarationsOf(node.attrs.style ?? ""), color = cssColor(css.color ?? (node.name === "font" ? node.attrs.color : undefined));
    const next: Style = {
      ...style,
      ...(node.name === "strong" || node.name === "b" || /^(?:bold|[6-9]00)$/.test(css["font-weight"] ?? "") ? { bold: true as const } : {}),
      ...(["em", "i", "cite", "var"].includes(node.name) && !/\b(?:fa|bi|icon)/.test(node.attrs.class ?? "") ? { italic: true as const } : {}),
      ...(node.name === "u" || node.name === "ins" ? { underline: true as const } : {}),
      ...(["s", "del", "strike"].includes(node.name) ? { strikethrough: true as const } : {}),
      ...(["code", "kbd", "samp"].includes(node.name) ? { code: true as const } : {}),
      ...(node.name === "sup" ? { superscript: true as const } : {}),
      ...(node.name === "sub" ? { subscript: true as const } : {}),
      ...(color ? { color } : {}),
    };
    const link = (node.name === "a" || node.name === "Link") && (node.attrs.href ?? node.attrs.to) ? host.link((node.attrs.href ?? node.attrs.to)!) : undefined;
    if (link) next.link = link;
    if (node.name === "Link" && !node.children.length && node.attrs.title) visit(node.attrs.title, next);
    for (const child of node.children) visit(child, next);
  };
  for (const node of nodes) visit(node, {});
  return tidy(runs);
}

/** Runs without the white space at the ends, around line breaks and after another space. */
function tidy(runs: Run[]): Text {
  const pieces = runs.map((run) => (typeof run === "string" ? { text: run } : { ...run }) as Obj);
  let space = true;
  for (const [index, piece] of pieces.entries()) {
    if (piece.math !== undefined) { space = false; continue; }
    let text = "";
    for (const c of String(piece.text)) {
      if (c === " " && space) continue;
      if (c === "\n") {
        if (!text && index && pieces[index - 1]!.math === undefined) pieces[index - 1]!.text = String(pieces[index - 1]!.text).replace(/ $/, "");
        text = text.replace(/ $/, "");
      }
      text += c;
      space = c === " " || c === "\n";
    }
    piece.text = text;
  }
  const kept = pieces.filter((piece) => piece.text !== "");
  while (kept.length) {
    const last = kept.at(-1)!;
    if (last.math !== undefined) break;
    const text = String(last.text).replace(/[ \n]+$/, "");
    if (text) { last.text = text; break; }
    kept.pop();
  }
  const merged = mergeRuns(kept.map((piece) => (Object.keys(piece).length === 1 && piece.math === undefined ? String(piece.text) : piece)));
  return merged.every((run) => typeof run === "string") ? merged.join("") : merged;
}

const empty = (value: Text) => plainOf(value).trim() === "";
const boldText = (value: Text): Run[] => runsOf(value).map((run) => (typeof run === "string" ? { text: run, bold: true } : run.math !== undefined ? run : { ...run, bold: true }));

/** The points of the list come one at a time from the click `from`. */
function pointsWait(payload: Obj, clicks: Clicks, from: number): void {
  const count = (payload.list as unknown[]).filter((entry) => !(isRecord(entry) && Number(entry.level) > 0)).length;
  payload.reveal = { by: "items", step: from };
  clicks.last = Math.max(clicks.last, from + count - 1);
}

function listOf(element: HtmlElement, host: ContentHost): Obj {
  const list: (Text | Obj)[] = [], ordered: boolean[] = [];
  const visit = (node: HtmlElement, level: number): void => {
    ordered[level] ??= node.name === "ol";
    for (const child of node.children) {
      if (!isElement(child)) continue;
      if (child.name === "ul" || child.name === "ol") { visit(child, level + 1); continue; }
      const nested = child.children.filter((entry): entry is HtmlElement => isElement(entry) && (entry.name === "ul" || entry.name === "ol"));
      const small = child.children.find((entry): entry is HtmlElement => isElement(entry) && entry.name === "small"), description = small ? inlineOf(small.children, host) : "";
      const text = inlineOf(child.children.filter((entry) => !nested.includes(entry as HtmlElement) && entry !== small), host);
      if (!empty(text)) list.push((level && list.length) || !empty(description) ? { text, ...(level && list.length ? { level } : {}), ...(empty(description) ? {} : { description }) } : text);
      for (const inner of nested) visit(inner, level + 1);
    }
  };
  visit(element, 0);
  const start = Number(element.attrs.start), first = ordered[0] && start > 1 && start < 32768 ? { style: "numbers", start } : "numbers";
  const styles = ordered.map((is) => (is ? "numbers" : "none"));
  return { list, ...(ordered.some(Boolean) ? { numbering: styles.every((style) => style === "numbers") ? first : [ordered[0] ? first : "none", ...styles.slice(1)] } : {}) };
}

function tableOf(element: HtmlElement, host: ContentHost): Obj | undefined {
  const rows: { cells: unknown[]; head: boolean }[] = [];
  const visit = (node: HtmlElement, head: boolean): void => {
    for (const child of node.children) {
      if (!isElement(child)) continue;
      if (child.name !== "tr") { visit(child, head || child.name === "thead"); continue; }
      const cells = child.children.filter((entry): entry is HtmlElement => isElement(entry) && (entry.name === "td" || entry.name === "th"));
      if (!cells.length) continue;
      rows.push({
        head: head || (rows.length === 0 && cells.every((cell) => cell.name === "th")),
        cells: cells.flatMap((cell) => {
          const text = inlineOf(cell.children, host), value = empty(text) ? null : text;
          return [value, ...Array.from({ length: Math.min(50, Math.max(1, Number(cell.attrs.colspan) || 1)) - 1 }, () => null)];
        }),
      });
    }
  };
  visit(element, false);
  const width = Math.max(0, ...rows.map(({ cells }) => cells.length));
  if (!width) return undefined;
  const full = (cells: unknown[]) => [...cells, ...Array.from({ length: width - cells.length }, () => null)];
  const head = rows[0]!.head ? rows.shift() : undefined;
  return { table: { ...(head ? { columns: full(head.cells) } : {}), rows: rows.map(({ cells }) => full(cells)) } };
}

/** A number OPF set on the page: its value in `<strong>`, its label in `<span>`, a note in `<small>`, a change in `<em>`. */
function metricOf(node: HtmlElement): Obj {
  const metric: Obj = {};
  for (const child of node.children) if (isElement(child)) { const key = ({ strong: "value", span: "label", small: "description", em: "delta" } as Record<string, string>)[child.name], text = textOf(child).replace(/\s+/g, " ").trim(); if (key && text) metric[key] = text; }
  return metric.value === undefined ? { value: textOf(node).replace(/\s+/g, " ").trim() } : metric;
}

function videoAddress(url: string): string | undefined {
  const id = /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(url)?.[1];
  return id ? `https://www.youtube.com/watch?v=${id}` : undefined;
}

function embedItem(host: ContentHost, address: string | undefined, title: string | undefined, range: Range): Item[] {
  const url = address?.startsWith("//") ? `https:${address}` : address;
  const src = url && (videoAddress(url) ?? url);
  if (!src || !/^https:\/\/[^\s/?#]+[^\s]*$/.test(src)) { lost(host, "A frame that shows a page without an https address", range); return []; }
  return [{ kind: "block", payload: { embed: title?.trim() ? { src, title: title.trim() } : src }, range }];
}

function sideBySide(element: HtmlElement, host: ContentHost): number {
  const css = declarationsOf(element.attrs.style ?? ""), classes = (element.attrs.class ?? "").split(/\s+/).filter(Boolean);
  const grid = classes.map((name) => /^grid-cols-(?:(\d+)|\[(.+)\])$/.exec(name)).find(Boolean);
  if (grid) return grid[1] ? Number(grid[1]) : grid[2]!.split("_").length;
  // Slidev's attribute form: <div grid="~ cols-2">.
  const spread = "grid" in element.attrs ? /(?:^|\s)cols-(\d+)/.exec(element.attrs.grid!)?.[1] : undefined;
  if (spread) return Number(spread);
  const template = css["grid-template-columns"];
  if (template) return Number(/repeat\((\d+)/.exec(template)?.[1]) || template.split(/\s+(?![^(]*\))/).length;
  const flex = (/^(?:inline-)?flex$/.test(css.display ?? "") && !/^column/.test(css["flex-direction"] ?? css["flex-flow"] ?? "")) || (classes.includes("flex") && !classes.some((name) => /^flex-col/.test(name)));
  return flex || classes.some((name) => SIDE_BY_SIDE.test(name) || host.columnClasses?.has(name)) ? Infinity : 0;
}

/** The items of an element's children, in order. */
export function itemsOf(element: HtmlElement, host: ContentHost, references: ReadonlyMap<string, string> = new Map()): Item[] {
  const items: Item[] = [];
  let inline: HtmlNode[] = [];
  const flush = () => {
    const text = inlineOf(inline, host);
    if (!empty(text)) items.push({ kind: "block", payload: { text }, range: inline.find(isElement)?.range ?? element.range });
    inline = [];
  };
  for (const node of element.children) {
    if (typeof node === "string") { inline.push(node); continue; }
    if (isRun(node)) {
      if (node.lines.every((line) => BLANK.test(line.text))) continue;
      flush();
      items.push(...markdownItems(host, node.lines, references));
      continue;
    }
    if (isInline(node) && !hasBlock(node)) { inline.push(node); continue; }
    flush();
    items.push(...elementItems(node, host, references));
  }
  flush();
  return items;
}

/** opf#509: an equation in a line, which toReveal draws and names in LaTeX. */
const isEquation = (node: HtmlElement): boolean => node.name === "svg" && !!node.attrs["data-math"];
const isInline = (node: HtmlElement): boolean => INLINE.has(node.name) || isEquation(node);
const hasBlock = (element: HtmlElement): boolean => element.children.some((child) => (isElement(child) ? !isInline(child) || hasBlock(child) : isRun(child)));

function elementItems(node: HtmlElement, host: ContentHost, references: ReadonlyMap<string, string>): Item[] {
  const { name, attrs, range } = node, block = (payload: Obj): Item[] => [{ kind: "block", payload, range }];
  const wait = arrivalOf(node, host.tool, clicksOf(host));
  if (wait) {
    const items = elementItems(/^v-?(?:click|after)$/i.test(name) ? { ...node, name: "div" } : withoutArrival(node), host, references);
    waitFor(items, wait);
    return items;
  }
  if (host.tool === "slidev" && /^v-?clicks$/i.test(name)) {
    const clicks = clicksOf(host), from = stepAt(attrs.at, clicks), items = itemsOf(node, host, references), [only] = items;
    if (items.length === 1 && only?.kind === "block" && Array.isArray(only.payload.list)) pointsWait(only.payload, clicks, from);
    else items.forEach((item, index) => { waitFor([item], { step: from + index }); clicks.last = Math.max(clicks.last, from + index); });
    return items;
  }
  if (attrs["data-opf"]) {
    const payload = readPayload(attrs["data-opf"]);
    if (payload) return block(payload);
  }
  // The header and footer that OPF writes on each slide come back with the deck.
  if ((name === "header" || name === "footer") && attrs.class === "opf") return [];
  // A part of a drawing that comes with a later click belongs to the drawing before it.
  if (name === "div" && attrs.class === "opf-layer") return [];
  if (name === "div" && attrs.class === "metric") return block({ metric: metricOf(node) });
  if (name === "div" && attrs.class === "tag") { const tag = textOf(node).trim(); if (tag) host.tag?.(tag); return []; }
  if (/^h[1-6]$/.test(name)) {
    const value = inlineOf(node.children, host), images = [...picturesIn(node, host)];
    return [...(empty(value) ? [] : [{ kind: "heading" as const, level: Number(name[1]), value, range }]), ...images];
  }
  switch (name) {
    case "p":
    case "dt":
    case "dd":
    case "figcaption": {
      if (node.children.some((child) => isRun(child))) return itemsOf(node, host, references);
      const text = inlineOf(node.children, host);
      return [...(empty(text) ? [] : block({ text })), ...picturesIn(node, host)];
    }
    case "ul":
    case "ol": {
      if (node.children.some((child) => isRun(child) && child.lines.some((line) => !BLANK.test(line.text)))) return itemsOf(node, host, references);
      const payload = listOf(node, host), reveal = pointsReveal(node.children.flatMap((child) => (isElement(child) && child.name === "li" ? [arrivalOf(child, host.tool, clicksOf(host))] : [])));
      if (reveal && payload.list.length) payload.reveal = reveal;
      return [...(payload.list.length ? block(payload) : []), ...picturesIn(node, host)];
    }
    case "table": {
      const payload = tableOf(node, host);
      return payload ? block(payload) : [];
    }
    case "pre": {
      const code = node.children.find((child): child is HtmlElement => isElement(child) && child.name === "code"), of = code ?? node, classes = `${of.attrs.class ?? ""} ${node.attrs.class ?? ""}`;
      let source = textOf(of).replace(/^\r?\n/, "").replace(/\s+$/, "");
      const indent = Math.min(...source.split("\n").filter((line) => line.trim()).map((line) => /^[ \t]*/.exec(line)![0].length));
      if (indent > 0 && Number.isFinite(indent)) source = source.split("\n").map((line) => line.slice(indent)).join("\n");
      if (!source) return [];
      const language = /\b(?:language|lang)-([\w+#.-]+)/.exec(classes)?.[1] ?? classes.split(/\s+/).find((word) => word && !/^(?:hljs|code-wrapper|r-stretch|fragment|line-numbers|nohighlight)$/.test(word));
      if (language === "mermaid" || classes.split(/\s+/).includes("mermaid")) return block({ diagram: source });
      const lines = (of.attrs["data-line-numbers"] ?? "").split("|").find((step) => /\d/.test(step))?.split(",").flatMap((part): unknown[] => { const [, a, b] = /^\s*(\d+)(?:-(\d+))?\s*$/.exec(part) ?? []; return a ? [b && b !== a ? [Number(a), Number(b)] : Number(a)] : []; }) ?? [];
      const known = language && /^[A-Za-z0-9_+#.-]+$/.test(language) ? { language } : {};
      return block({ code: Object.keys(known).length || lines.length ? { source, ...known, ...(lines.length ? { highlight: { lines } } : {}) } : source });
    }
    case "blockquote": {
      const inner = itemsOf(node, host, references), texts = inner.flatMap((item) => (item.kind === "block" && own(item.payload, "text") ? [item.payload.text as Text] : item.kind === "heading" ? [item.value] : []));
      if (!texts.length) return inner;
      const last = node.children.filter(isElement).at(-1), cited = last && (last.name === "cite" ? last : last.children.length === 1 && isElement(last.children[0]!) && last.children[0].name === "cite" ? last : undefined);
      const credit = texts.length > 1 && cited ? plainOf(texts.pop()!).replace(/^\s*(?:—|–|--|-)\s*/, "").trim() : texts.length > 1 && /^\s*(?:—|–|--|-)\s*\S/.test(plainOf(texts.at(-1)!)) ? plainOf(texts.pop()!).replace(/^\s*(?:—|–|--|-)\s*/, "").trim() : undefined;
      const text = texts.length === 1 ? texts[0]! : tidy(texts.flatMap((value, index) => [...(index ? ["\n"] : []), ...runsOf(value)]));
      return [...block({ quote: credit ? { text, attribution: credit } : typeof text === "string" ? text : { text } }), ...inner.filter((item) => item.kind === "block" && !own(item.payload, "text"))];
    }
    case "img":
      return attrs.src ?? attrs["data-src"] ? pictureItem(host, { alt: attrs.alt ?? "", src: (attrs.src ?? attrs["data-src"])!, title: attrs.title }, range) : [];
    case "picture":
      return [...picturesIn(node, host)];
    case "svg":
      return block({ image: { src: `data:image/svg+xml,${encodeURIComponent(outerHtml({ ...node, attrs: { xmlns: "http://www.w3.org/2000/svg", ...node.attrs } }))}`, ...(attrs["aria-label"] ? { alt: attrs["aria-label"] } : {}) } });
    case "video":
    case "SlidevVideo": {
      const src = attrs.src ?? attrs["data-src"] ?? node.children.filter(isElement).map((child) => child.attrs.src ?? child.attrs["data-src"]).find(Boolean);
      if (!src) return [];
      const auto = own(attrs, "autoplay") || own(attrs, "data-autoplay"), poster = attrs.poster ? host.source(attrs.poster) : undefined;
      const extra = { ...(attrs.title ? { title: attrs.title } : {}), ...(poster ? { preview: poster } : {}), ...(auto ? { play: "auto" } : {}), ...(own(attrs, "loop") ? { loop: true } : {}), ...(own(attrs, "muted") ? { muted: true } : {}) };
      return block({ video: Object.keys(extra).length ? { src: host.source(src), ...extra } : host.source(src) });
    }
    case "iframe":
      return embedItem(host, attrs.src ?? attrs["data-src"], attrs.title, range);
    case "Youtube":
      return embedItem(host, attrs.id ? `https://www.youtube.com/watch?v=${attrs.id}` : undefined, undefined, range);
    case "Tweet":
      return attrs.id ? block({ text: [{ text: `x.com/i/status/${attrs.id}`, link: `https://x.com/i/status/${attrs.id}` }] }) : [];
    case "style":
      host.style?.(textOf(node));
      return [];
    case "script":
      lost(host, "A <script> element", range);
      return [];
    case "link":
    case "meta":
    case "title":
    case "head":
    case "br":
    case "hr":
      return [];
    case "canvas":
    case "audio":
    case "object":
    case "embed":
      lost(host, `A <${name}> element`, range);
      return [];
    case "aside":
      if (/\bnotes\b/.test(attrs.class ?? "")) { host.notes?.(noteText(node)); return []; }
      break;
    case "dl": {
      const terms: Item[] = [];
      for (const child of node.children.filter(isElement)) { const text = inlineOf(child.children, host); if (!empty(text)) terms.push({ kind: "block", payload: { text: child.name === "dt" ? boldText(text) : text }, range: child.range }); }
      return terms;
    }
  }
  // A component of the tool: what it wraps stays, one that draws by itself does not.
  const component = !TRANSPARENT.has(name) && !INLINE.has(name);
  const inner = itemsOf(node, host, references);
  if (component && !node.children.length) { lost(host, `The component <${name}>`, range); return []; }
  const tracks = sideBySide(node, host);
  if (tracks <= 1) return inner;
  const parts = node.children.flatMap((child): Item[][] => (typeof child === "string" && !child.trim() ? [] : isElement(child) && !isInline(child) ? [elementItems(child, host, references)] : isRun(child) ? markdownItems(host, child.lines, references).map((item) => [item]) : [itemsOf({ ...node, children: [child] }, host, references)])).filter((items) => items.length);
  return parts.length > 1 ? [{ kind: "columns", columns: parts, tracks: Math.min(parts.length, tracks), range }] : inner;
}

function* picturesIn(node: HtmlElement, host: ContentHost): Generator<Item> {
  for (const child of node.children) if (isElement(child) && !isEquation(child)) if (["img", "svg", "video", "iframe"].includes(child.name)) yield* elementItems(child, host, new Map()); else yield* picturesIn(child, host);
}

/** Speaker notes as plain text: one line for each paragraph or list entry. */
export function noteText(node: HtmlElement): string {
  const lines: string[] = [""];
  const visit = (child: HtmlNode, bullet = ""): void => {
    if (!isElement(child)) { lines[lines.length - 1] += isRun(child) ? textOf(child) : child.replace(/\s+/g, " "); return; }
    const own = /^(?:p|li|div|h[1-6]|ul|ol|br|blockquote|pre)$/.test(child.name);
    if (own && lines.at(-1)!.trim()) lines.push("");
    if (child.name === "li") lines[lines.length - 1] = "- ";
    for (const inner of child.children) visit(inner, bullet);
    if (own && lines.at(-1)!.trim()) lines.push("");
  };
  for (const child of node.children) visit(child);
  return lines.map((line) => line.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** An OPF payload or slide that OPF itself wrote into the file, as JSON. */
export function readPayload(text: string): Obj | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

// --- the slide -----------------------------------------------------------------------------------

/** The items after headings became text: one OPF block for each, columns as groups. */
export function blocksOf(items: readonly Item[]): { payload: Obj; range: Range; parts?: Range[] }[] {
  return items.flatMap((item) => {
    if (item.kind === "slot") return [];
    if (item.kind === "heading") return [{ payload: { text: boldText(item.value), ...(item.wait ? { reveal: { ...item.wait } } : {}) }, range: item.range }];
    if (item.kind === "block") return [{ payload: item.payload, range: item.range, ...(item.parts ? { parts: item.parts } : {}) }];
    return [{ payload: { type: "group", blocks: columnBlocks(item.columns), composition: compositionOf(item) }, range: item.range }];
  });
}

export const columnBlocks = (columns: readonly Item[][]): Obj[] => columns.flatMap((column) => { const inner = blocksOf(column).map(({ payload }) => payload); return inner.length > 1 ? [{ type: "group", blocks: inner, composition: { mode: "column" } }] : inner; });
const compositionOf = ({ columns, tracks }: { columns: Item[][]; tracks: number }): Obj => (tracks >= columns.length ? { mode: "row" } : { mode: "grid", columns: Math.min(12, tracks) });

export interface Assembled {
  title?: Text;
  subtitle?: Text;
}

/** Take the slide's title and subtitle out of its items. */
export function takeHeadings(items: Item[]): Assembled {
  let from = items;
  if (!items.some((item) => item.kind === "heading")) {
    // A slide that is only columns may carry its title in the first of them.
    const only = items.length === 1 ? items[0] : undefined;
    if (only?.kind !== "columns" || only.columns[0]![0]?.kind !== "heading" || only.columns.slice(1).some((column) => column.some((item) => item.kind === "heading"))) return {};
    from = only.columns[0]!;
  }
  const at = from.findIndex((item) => item.kind === "heading"), title = from[at] as Extract<Item, { kind: "heading" }>, next = from[at + 1];
  const subtitle = next?.kind === "heading" && next.level > title.level && !(from[at + 2]?.kind === "block" && from.slice(at + 2).some((item) => item.kind === "heading" && item.level === next.level)) ? next : undefined;
  from.splice(at, subtitle ? 2 : 1);
  if (from !== items && !from.length) (items[0] as Extract<Item, { kind: "columns" }>).columns.shift();
  return { title: title.value, ...(subtitle ? { subtitle: subtitle.value } : {}) };
}

/** Put the items into `slide` as its content: one root field, or blocks, side by side when the slide is one row of columns. */
export function placeContent(slide: Obj, items: readonly Item[], ctx: Ctx, path: string): void {
  const [only] = items;
  if (items.length === 1 && only?.kind === "columns" && !slide.blocks) {
    const blocks = columnBlocks(only.columns);
    if (blocks.length > 1) {
      slide.composition = compositionOf(only);
      slide.blocks = blocks;
      settleReveals(slide);
      ctx.ranges.set(`${path}/blocks`, only.range);
      return;
    }
  }
  const blocks = blocksOf(items);
  if (!blocks.length) return;
  const sole = blocks.length === 1 && !slide.blocks ? blocks[0]! : undefined;
  if (sole && !own(sole.payload, "type") && !own(sole.payload, "id") && Object.keys(sole.payload).every((key) => key === "numbering" || key === "reveal" || ROOTS.has(key))) {
    Object.assign(slide, clone(sole.payload));
    settleReveals(slide);
    for (const key of Object.keys(sole.payload)) {
      ctx.ranges.set(`${path}/${key}`, sole.range);
      for (const [index, part] of (key === "numbering" || key === "reveal" ? [] : (sole.parts ?? [])).entries()) ctx.ranges.set(`${path}/${key}/${index}`, part);
    }
    return;
  }
  if (!Array.isArray(slide.blocks)) slide.blocks = [];
  const list = slide.blocks as Obj[];
  for (const { payload, range } of blocks) {
    ctx.ranges.set(`${path}/blocks/${list.length}`, range);
    list.push(payload);
  }
  settleReveals(slide);
}
const ROOTS = new Set(["text", "list", "image", "video", "embed", "model", "chart", "table", "code", "metric", "quote", "timeline", "diagram", "math"]);

/** An opening slide that holds only a title and a line or two reads as title, subtitle and text. */
export function openers(slide: Obj, items: { kind: string; payload?: Obj }[], opener: boolean): void {
  if (!opener || slide.title === undefined || slide.subtitle !== undefined || !items.length || items.length > 2) return;
  if (!items.every((item) => item.kind === "block" && item.payload?.text !== undefined)) return;
  const text = items[0]!.payload!.text;
  if (plainOf(text).length <= 120 && !plainOf(text).includes("\n")) { slide.subtitle = text; items.shift(); }
}

/** The payloads a slide of OPF's own kept beside its pictures: `{ blocks: { "./deck-media/chart.svg": {...} } }`. */
export const keptBlocks = (kept: Obj): Map<string, Obj> => new Map(isRecord(kept.blocks) ? Object.entries(kept.blocks).filter((entry): entry is [string, Obj] => isRecord(entry[1])) : []);

// --- furniture shared by the slides --------------------------------------------------------------

/** Put the value most slides share on the deck's design, and what differs on the slides that differ. `undefined` on a slide is "none". */
export function hoist(document: Obj, values: readonly (unknown | undefined)[], key: string): void {
  const counts = new Map<string, number>();
  for (const value of values) if (value !== undefined) counts.set(JSON.stringify(value), (counts.get(JSON.stringify(value)) ?? 0) + 1);
  if (!counts.size) return;
  const [common, count] = [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  const shared = count > values.length / 2 ? common : undefined;
  if (shared) document.design = { ...document.design, [key]: JSON.parse(shared) };
  (document.slides as Obj[]).forEach((slide, index) => {
    const value = values[index], text = value === undefined ? undefined : JSON.stringify(value);
    if (text === shared) return;
    slide.design = { ...slide.design, [key]: value === undefined ? "none" : clone(value) };
  });
}
