// OPF 0.38: diagram emphasis (`diagram.highlight`), the diagram form of `chart.highlight`. The nodes, links and sets a diagram names are
// drawn in the highlight color and every other node, link and set in the muted color, so the story parts of a flowchart, a network, a
// sankey (or alluvial) flow, a venn, or one of OPF's own chord, circle packing, arc and tile map diagrams stand out as a highlighted
// chart's marks do.
//
// Core owns the whole decision, so the preview, the PPTX picture and the native PPTX shapes show the same drawing:
// - `markDiagramHighlight` resolves the names against the parsed diagram and rewrites pele's drawing so each marked element takes one of
//   four colors by CSS variable (DIAGRAM_HIGHLIGHT_TOKENS), with the element's own color as the fallback;
// - `diagramHighlightColors` gives those four colors from the slide (diagramPalette sets them as tokens when the item has a highlight),
//   with chart.highlight's own function (chartHighlightColors), so a diagram and a chart on one slide match.
// A diagram without `highlight` is never touched.
import { chartHighlightColors, namedColorReference, normalizeHexColor, resolveChartColors, textColorForFill, type ChartColorContext } from './color.js';

/**
 * The diagram types (ComposedDiagram.type) that take a highlight: a Mermaid flowchart or graph (and a DOT graph, drawn as one), sankey,
 * venn, and OPF's own families (diagram-families.ts): chord, circlepack, arc and tilemap.
 */
export const DIAGRAM_HIGHLIGHT_FAMILIES: readonly string[] = Object.freeze(['flowchart', 'sankey', 'venn', 'chord', 'circlepack', 'arc', 'tilemap']);

/** OPF's own families, whose drawing (not a pele parse) names their parts. */
const OWN_FAMILIES: Readonly<Record<string, { noun: string; links: boolean }>> = { chord: { noun: 'group', links: true }, arc: { noun: 'node', links: true }, circlepack: { noun: 'circle', links: false }, tilemap: { noun: 'tile', links: false } };

/** The CSS variables a marked drawing names: the highlighted elements' fill and text, and the muted elements' fill and text. */
export const DIAGRAM_HIGHLIGHT_TOKENS = Object.freeze({ accent: '--opf-highlight', accentText: '--opf-highlight-text', muted: '--opf-muted', mutedText: '--opf-muted-text' });

/** An authored `diagram.highlight`, as far as engines read it. */
export interface DiagramHighlight {
  nodes?: string[];
  links?: (string | { from: string; to: string })[];
  color?: unknown;
  mutedColor?: unknown;
}

/**
 * What a highlight finding says: its code, its dotted path below the diagram value (`highlight.nodes.0`) and its message. A name or link
 * the diagram does not have is `diagram-highlight-unknown-name` (an error, as chart.highlight's unknown name is); a highlight on a family
 * that takes none, and a link on a family without links, is `diagram-highlight-adapted` (a warning).
 */
export interface DiagramHighlightIssue {
  code: 'diagram-highlight-unknown-name' | 'diagram-highlight-adapted';
  path: string;
  message: string;
}

/** The parts of a parsed pele model the highlight reads (a flowchart, a sankey or a venn). */
interface Part { id: string; label?: string }
interface Link { id: string; from: string; to: string }
interface Model { nodes: Part[]; links: Link[] | undefined; noun: string }

/** The authored highlight of a diagram value, or undefined (a string diagram, no highlight, or one that is not an object). */
export function diagramHighlightOf(value: unknown): DiagramHighlight | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const highlight = (value as { highlight?: unknown }).highlight;
  return highlight && typeof highlight === 'object' && !Array.isArray(highlight) ? highlight as DiagramHighlight : undefined;
}

/** The two ends a link entry names: `{ from, to }`, or the string "A->B"; undefined for anything else. */
export function diagramHighlightLink(entry: unknown): { from: string; to: string } | undefined {
  if (typeof entry === 'string') {
    const at = entry.indexOf('->');
    if (at <= 0) return undefined;
    const from = entry.slice(0, at).trim(), to = entry.slice(at + 2).trim();
    return from && to ? { from, to } : undefined;
  }
  if (!entry || typeof entry !== 'object') return undefined;
  const { from, to } = entry as { from?: unknown; to?: unknown };
  return typeof from === 'string' && typeof to === 'string' ? { from, to } : undefined;
}

const plain = (text: string) => decodeXml(text.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** The highlightable parts of a parsed pele model of `type`, or undefined for a family without a highlight. */
function modelOf(type: string, parsed: unknown, svg: string): Model | undefined {
  const record = (parsed ?? {}) as Record<string, unknown>;
  if (type === 'flowchart') {
    const drawnLabels = new Map<string, string>();
    for (const [, id, inner] of svg.matchAll(/<g class="pele-node(?=[\s"])[^"]*" data-id="([^"]*)"[^>]*>([\s\S]*?)<\/g>/g)) {
      const label = /<text\b[^>]*>([\s\S]*?)<\/text>/.exec(inner!)?.[1];
      if (label !== undefined) drawnLabels.set(decodeXml(id!), plain(label));
    }
    const nodes: Part[] = [];
    const entries = record.nodes instanceof Map ? [...record.nodes.values()] as { id?: unknown; text?: unknown }[] : [];
    for (const node of entries) {
      if (typeof node.id !== 'string') continue;
      nodes.push({ id: node.id, label: drawnLabels.get(node.id) ?? (typeof node.text === 'string' ? plain(node.text) : undefined) });
    }
    const links = (Array.isArray(record.edges) ? record.edges as { id?: unknown; start?: unknown; end?: unknown }[] : [])
      .flatMap(edge => typeof edge.id === 'string' && typeof edge.start === 'string' && typeof edge.end === 'string' ? [{ id: edge.id, from: edge.start, to: edge.end }] : []);
    return { nodes, links, noun: 'node' };
  }
  if (type === 'sankey') {
    const nodes = (Array.isArray(record.nodes) ? record.nodes as { id?: unknown }[] : []).flatMap(node => typeof node.id === 'string' ? [{ id: node.id }] : []);
    const links = (Array.isArray(record.links) ? record.links as { source?: { id?: unknown }; target?: { id?: unknown } }[] : [])
      .flatMap(link => typeof link.source?.id === 'string' && typeof link.target?.id === 'string' ? [{ id: `${link.source.id}->${link.target.id}`, from: link.source.id, to: link.target.id }] : []);
    return { nodes, links, noun: 'node' };
  }
  const own = Object.hasOwn(OWN_FAMILIES, type) ? OWN_FAMILIES[type]! : undefined;
  if (own) {
    // OPF's families draw each part as a group with its name as data-id, and each link with its two ends (diagram-families.ts).
    const seen = new Set<string>(), nodes: Part[] = [];
    for (const [, id] of svg.matchAll(/<g class="pele-node(?=[\s"])[^"]*" data-id="([^"]*)"/g)) {
      const name = decodeXml(id!);
      if (!seen.has(name)) { seen.add(name); nodes.push({ id: name }); }
    }
    const links: Link[] = [];
    for (const [tag] of svg.matchAll(/<path class="pele-(?:chord-ribbon|arc-link)"[^>]*>/g)) {
      const attribute = (name: string) => decodeXml(new RegExp(`\\s${name}="([^"]*)"`).exec(tag!)?.[1] ?? '');
      links.push({ id: attribute('data-id'), from: attribute('data-from'), to: attribute('data-to') });
    }
    return { nodes, links: own.links ? links : undefined, noun: own.noun };
  }
  if (type === 'venn') {
    const nodes = (Array.isArray(record.subsets) ? record.subsets as { sets?: unknown; label?: unknown }[] : [])
      .flatMap(subset => Array.isArray(subset.sets) && subset.sets.length === 1 && typeof subset.sets[0] === 'string' ? [{ id: subset.sets[0], ...(typeof subset.label === 'string' ? { label: plain(subset.label) } : {}) }] : []);
    return { nodes, links: undefined, noun: 'set' };
  }
  return undefined;
}

const FAMILY_NAMES: Readonly<Record<string, string>> = { flowchart: 'flowchart', sankey: 'sankey diagram', venn: 'venn diagram', chord: 'chord diagram', circlepack: 'circle packing', arc: 'arc diagram', tilemap: 'tile map' };

/**
 * Resolve a diagram's `highlight` against its drawing and mark it: the pele SVG with every node, link and set of a highlightable family
 * colored by DIAGRAM_HIGHLIGHT_TOKENS (highlighted or muted), and the findings. `parsed` is pele's parse of the drawn source, `type` its
 * diagram type, `ids` the pele id of each node by the name the author wrote (a DOT graph's renamed nodes). A family without a highlight
 * returns the drawing unmarked with one finding at `highlight`; a name or link that matches nothing is a finding at its entry; a highlight
 * that names nothing the diagram has returns the drawing unmarked. Pure.
 */
export function markDiagramHighlight(svg: string, type: string, parsed: unknown, highlight: DiagramHighlight, options: { ids?: Readonly<Record<string, string>>; syntax?: string } = {}): { svg: string; marked: boolean; issues: DiagramHighlightIssue[] } {
  const issues: DiagramHighlightIssue[] = [];
  const model = options.syntax === 'plantuml' ? undefined : modelOf(type, parsed, svg);
  if (!model) {
    const kind = options.syntax === 'plantuml' ? `A PlantUML ${type} diagram` : `A ${type} diagram`;
    issues.push({ code: 'diagram-highlight-adapted', path: 'highlight', message: `${kind} takes no highlight, so it is drawn without one; highlight works on Mermaid flowcharts and graphs, DOT graphs, sankey, venn, chord, circle packing, arc and tile map diagrams.` });
    return { svg, marked: false, issues };
  }
  const ids = options.ids ?? {};
  const byId = new Set(model.nodes.map(node => node.id));
  // A name is a node id (a DOT graph's own name included), else the label of every node that carries it: an id wins over a label.
  const resolve = (name: string): string[] => {
    const trimmed = name.trim();
    const id = Object.hasOwn(ids, trimmed) ? ids[trimmed]! : trimmed;
    if (byId.has(id)) return [id];
    const wanted = plain(trimmed);
    return model.nodes.filter(node => node.label !== undefined && node.label === wanted).map(node => node.id);
  };
  const nodes = new Set<string>(), links = new Set<string>();
  const nodeNames = Array.isArray(highlight.nodes) ? highlight.nodes : [];
  nodeNames.forEach((name, index) => {
    const found = typeof name === 'string' ? resolve(name) : [];
    if (!found.length) {
      const known = model.nodes.map(node => node.label && node.label !== node.id ? `${node.id} (${node.label})` : node.id);
      const shown = known.slice(0, 12).join(', ');
      issues.push({ code: 'diagram-highlight-unknown-name', path: `highlight.nodes.${index}`, message: `highlight names ${model.noun} ${JSON.stringify(name)}, which the ${FAMILY_NAMES[type]} does not have as an id or label${shown ? `; its ${model.noun}s are ${shown}${known.length > 12 ? ', ...' : ''}` : ''}; it highlights nothing` });
    }
    for (const id of found) nodes.add(id);
  });
  const linkEntries = Array.isArray(highlight.links) ? highlight.links : [];
  linkEntries.forEach((entry, index) => {
    if (!model.links) {
      issues.push({ code: 'diagram-highlight-adapted', path: `highlight.links.${index}`, message: `highlight names a link, and a ${FAMILY_NAMES[type]} has none (its ${model.noun}s are named in highlight.nodes); it highlights nothing` });
      return;
    }
    const ends = diagramHighlightLink(entry);
    const from = ends ? resolve(ends.from) : [], to = ends ? resolve(ends.to) : [];
    // A link runs as written; one written the other way matches an edge drawn the other way when none runs as written (an undirected
    // graph, or a DOT edge with dir=back, which is drawn from its head).
    const matching = (a: string[], b: string[]) => model.links!.filter(link => a.includes(link.from) && b.includes(link.to));
    const found = from.length && to.length ? (matching(from, to).length ? matching(from, to) : matching(to, from)) : [];
    if (!found.length) {
      const written = ends ? `${ends.from}->${ends.to}` : JSON.stringify(entry);
      issues.push({ code: 'diagram-highlight-unknown-name', path: `highlight.links.${index}`, message: `highlight names link ${JSON.stringify(written)}, which the ${FAMILY_NAMES[type]} does not draw${ends && (!from.length || !to.length) ? ` (it has no ${model.noun} ${JSON.stringify(!from.length ? ends.from : ends.to)})` : ''}; it highlights nothing` });
    }
    for (const link of found) links.add(link.id);
  });
  // A highlight that names nothing the diagram has (empty lists, or only names it does not have) draws as if there were none, as
  // chart.highlight does (chartHighlightMarks): nothing is muted.
  if (!nodes.size && !links.size) return { svg, marked: false, issues };
  return { svg: markSvg(svg, type, nodes, links), marked: true, issues };
}

const SHAPES = /^(?:rect|polygon|circle|ellipse|path|line|polyline)$/;

/** `color` as the CSS value a marked element takes: the token, with what the element drew as the fallback. */
const token = (name: string, original: string | undefined) => `var(${name}${original ? `, ${original}` : ''})`;

/**
 * Rewrite one start tag: `fill` and `stroke` (unless none; added where `add` gives what the element inherits) take the tokens, and the
 * fill and stroke declarations of its style give way, so the highlight is the drawing's only emphasis.
 */
function recolorTag(tag: string, fill: string | undefined, stroke: string | undefined, add: { fill?: string; stroke?: string } = {}): string {
  const close = tag.endsWith('/>') ? '/>' : '>';
  let body = tag.slice(0, tag.length - close.length);
  const style = /\sstyle="([^"]*)"/.exec(body);
  const declared = (property: string) => style ? new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`).exec(style[1]!)?.[1]?.trim() : undefined;
  const styleFill = declared('fill'), styleStroke = declared('stroke');
  if (style) {
    const rest = style[1]!.split(';').filter(entry => entry.trim() && !/^\s*(?:fill|stroke)\s*:/.test(entry)).join(';');
    body = body.replace(style[0], rest ? ` style="${rest}"` : '');
  }
  // `inherited` is what an element without the attribute draws (its group's color), the fallback of an added one.
  const set = (attribute: string, name: string | undefined, fromStyle: string | undefined, inherited: string | undefined) => {
    if (!name) return;
    const pattern = new RegExp(`\\s${attribute}="([^"]*)"`);
    const current = fromStyle ?? pattern.exec(body)?.[1];
    if (current === 'none' || current === 'transparent') return;
    if (current === undefined && inherited === undefined) return;
    const value = token(name, current ?? inherited);
    body = pattern.test(body) ? body.replace(pattern, ` ${attribute}="${value}"`) : `${body} ${attribute}="${value}"`;
  };
  set('fill', fill, styleFill, add.fill);
  set('stroke', stroke, styleStroke, add.stroke);
  return body + close;
}

/** The index just past the element that opens at `start` (a `<g ...>` with nested groups), or -1. */
function elementEnd(svg: string, start: number, name: string): number {
  const pattern = new RegExp(`<(/?)${name}\\b[^>]*?(/?)>`, 'g');
  pattern.lastIndex = start;
  let depth = 0;
  for (let match = pattern.exec(svg); match; match = pattern.exec(svg)) {
    if (match[1]) depth--;
    else if (!match[2]) depth++;
    if (depth === 0) return match.index + match[0].length;
  }
  return -1;
}

/** Recolor every shape start tag (and, with `text`, every text start tag) inside one element's markup. */
function recolorInside(markup: string, kind: 'node' | 'edge', on: boolean): string {
  const { accent, accentText, muted, mutedText } = DIAGRAM_HIGHLIGHT_TOKENS;
  const color = on ? accent : muted, ink = on ? accentText : mutedText;
  return markup.replace(/<([a-zA-Z][\w:-]*)\b[^>]*>/g, (tag, name: string) => {
    // An edge's line inherits its group's stroke (the connector color); its marker is filled.
    if (SHAPES.test(name)) return kind === 'node' ? recolorTag(tag, color, color) : recolorTag(tag, color, color, { stroke: 'var(--_l)' });
    // A node's label inherits the drawing's text color; a tspan of its own color keeps to the label's.
    if (kind === 'node' && name === 'text') return recolorTag(tag, ink, undefined, { fill: 'var(--_fg)' });
    if (kind === 'node' && name === 'tspan') return recolorTag(tag, ink, undefined);
    return tag;
  });
}

function markSvg(svg: string, type: string, nodes: Set<string>, links: Set<string>): string {
  const { accent, muted } = DIAGRAM_HIGHLIGHT_TOKENS;
  if (Object.hasOwn(OWN_FAMILIES, type)) return markOwnFamily(svg, nodes, links);
  if (type === 'flowchart') {
    let out = '', at = 0;
    const groups = /<g class="(pele-node|pele-edge)(?=[\s"])[^"]*" data-id="([^"]*)"[^>]*>/g;
    for (let match = groups.exec(svg); match; match = groups.exec(svg)) {
      const end = elementEnd(svg, match.index, 'g');
      if (end < 0) break;
      const id = decodeXml(match[2]!), kind = match[1] === 'pele-node' ? 'node' : 'edge';
      out += svg.slice(at, match.index) + recolorInside(svg.slice(match.index, end), kind, kind === 'node' ? nodes.has(id) : links.has(id));
      at = end;
      groups.lastIndex = end;
    }
    return out + svg.slice(at);
  }
  const element = type === 'sankey' ? /<(?:rect|path)\b[^>]*\bclass="pele-sankey-(node|link)"[^>]*>/g : /<[a-zA-Z]+\b[^>]*\bclass="pele-venn-set"[^>]*>/g;
  return svg.replace(element, (tag, part?: string) => {
    const id = decodeXml(/\sdata-id="([^"]*)"/.exec(tag)?.[1] ?? '');
    const on = part === 'link' ? links.has(id) : nodes.has(id);
    const color = on ? accent : muted;
    // A sankey band's fill is its gradient between the two node colors (url(#...) with a solid fallback): it becomes one solid color.
    const solid = part === 'link' ? tag.replace(/\sfill="url\([^)]*\)\s*([^"]*)"/, (_, fallback: string) => ` fill="${fallback}"`) : tag;
    return type === 'venn' ? recolorTag(solid, color, color) : recolorTag(solid, color, undefined);
  });
}

/**
 * Mark a drawing of OPF's own families: each part (a chord group, a circle, an arc node, a tile) and its text, each link (a chord ribbon's
 * fill, an arc's stroke), and a circle packing's group label drawn in its group's color. The circle behind a whole packing keeps its
 * surface unless it is named, as a drawing's background would.
 */
function markOwnFamily(svg: string, nodes: Set<string>, links: Set<string>): string {
  const { accent, muted } = DIAGRAM_HIGHLIGHT_TOKENS;
  let out = '', at = 0;
  const groups = /<g class="(pele-node|pele-label)(?=[\s"])([^"]*)" data-id="([^"]*)"[^>]*>/g;
  for (let match = groups.exec(svg); match; match = groups.exec(svg)) {
    const end = elementEnd(svg, match.index, 'g');
    if (end < 0) break;
    const id = decodeXml(match[3]!), on = nodes.has(id), markup = svg.slice(match.index, end);
    let marked = markup;
    if (match[1] === 'pele-node') marked = !on && /\bpele-circlepack-root\b/.test(match[2]!) ? markup : recolorInside(markup, 'node', on);
    // A label drawn in its part's series color follows the part: the highlight color, or the drawing's muted text.
    else marked = markup.replace(/<text\b[^>]*\sfill="var\(--pele-series-[^"]*"[^>]*>/g, tag => on ? recolorTag(tag, accent, undefined) : tag.replace(/\sfill="[^"]*"/, ' fill="var(--_m)"'));
    out += svg.slice(at, match.index) + marked;
    at = end;
    groups.lastIndex = end;
  }
  out += svg.slice(at);
  return out.replace(/<path class="pele-(chord-ribbon|arc-link)"[^>]*>/g, (tag, part: string) => {
    const color = links.has(decodeXml(/\sdata-id="([^"]*)"/.exec(tag)?.[1] ?? '')) ? accent : muted;
    return part === 'chord-ribbon' ? recolorTag(tag, color, undefined) : recolorTag(tag, undefined, color);
  });
}

/** The four colors of a highlighted diagram on a surface: what each token of DIAGRAM_HIGHLIGHT_TOKENS takes. */
export interface DiagramHighlightColors {
  accent: string;
  accentText: string;
  muted: string;
  mutedText: string;
}

/**
 * The colors of a highlighted diagram, decided as chart.highlight decides them (chartHighlightColors) so a diagram and a chart on one slide
 * match: `accent` is `highlight.color` as written, else the scheme's `highlight` named color (the primary color unless the scheme names another)
 * kept at 3:1 against the surface; `muted` is `highlight.mutedColor` as written, else the scheme's own `muted` named color when it sets one,
 * else the surface mixed towards the text color (the muted default, color-map aware through the surface and text the slide resolves).
 * Text on each fill is the slide's text color where it keeps 4.5:1, else the scheme's light or dark text, else black or white.
 */
export function diagramHighlightColors(input: { surface: string; text: string; highlight: DiagramHighlight; colorScheme?: Record<string, unknown>; context?: ChartColorContext; textOnLight?: string; textOnDark?: string }): DiagramHighlightColors {
  const scheme = input.colorScheme ?? {};
  const [color, mutedColor, named, ownMuted] = resolveChartColors([
    input.highlight.color ?? null, input.highlight.mutedColor ?? null, 'highlight', namedColorReference('muted', scheme) !== undefined ? 'muted' : null,
  ], scheme, input.context ?? {});
  const surface = normalizeHexColor(input.surface) ?? '#FFFFFF', text = normalizeHexColor(input.text) ?? textColorForFill(surface, '#000000');
  const authoredMuted = mutedColor ?? ownMuted;
  const colors = chartHighlightColors(surface, named ?? '#000000', text, { ...(color ? { color } : {}), ...(authoredMuted ? { mutedColor: authoredMuted } : {}) });
  // A translucent color's text is chosen on what it shows over the surface.
  const shown = (hex: string) => hex.length === 9 ? blend(hex, surface) : hex;
  const fallbacks = [input.textOnDark, input.textOnLight].filter((entry): entry is string => typeof entry === 'string');
  return { accent: colors.accent, accentText: textColorForFill(shown(colors.accent), text, fallbacks), muted: colors.muted, mutedText: textColorForFill(shown(colors.muted), text, fallbacks) };
}

function blend(hex: string, base: string): string {
  const alpha = Number.parseInt(hex.slice(7, 9), 16) / 255;
  const channel = (color: string, offset: number) => Number.parseInt(color.slice(offset, offset + 2), 16);
  return `#${[1, 3, 5].map(offset => Math.round(channel(base, offset) + (channel(hex, offset) - channel(base, offset)) * alpha).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function decodeXml(text: string): string {
  return text.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    if (lower === 'amp') return '&';
    const code = lower.startsWith('#x') ? Number.parseInt(lower.slice(2), 16) : Number(lower.slice(1));
    return Number.isFinite(code) ? String.fromCodePoint(code) : '';
  });
}
