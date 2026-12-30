// LH-14: icons. An `icon` on a list entry, a metric or a group names one drawing:
//
//   `<set>:<name>`  an icon of a set (a catalog's `iconSets` record, such as the gallery's `lucide` or `tabler`);
//   `<name>`        a deck-local icon from the document's `icons` map (an author's or an LLM's SVG, written once and reused);
//   a source        `asset:<id>`, `./file.svg`, `https://…` or a `data:image/svg+xml` URI: an SVG file, as pictures accept.
//   a logo          `var:organization.logo.icon` (FR-16, a slide's heading mark only): an organization's SVG logo, its onLight or onDark
//                   file chosen for the slide's background.
//
// Catalog-free and edge-safe: this module reads the document and the catalogs a host registers, never bundled data. A host
// registers a set as its record or as a function that loads it (the gallery loads each set on first use), and `ensureIcons`
// loads the sets (and the SVG files) a document uses before the synchronous code (validate, composition, the engines) reads
// them, as `ensureDiagrams` does for diagram types. Every icon is normalized to one form: path commands (M, L, C, Z only) in a
// 24 x 24 viewBox, which the preview draws as SVG paths and the PPTX export as a native custom geometry. An SVG that is not one
// color (a monochrome icon: one paint, or `currentColor`) is a picture with its own colors.
import { presetOfShape } from './block-settings.js';
import { applyHslTransforms, colorContrast, hexSaturation, normalizeHexColor, readableSchemeColor, softTint, type ResolvedColorRoles } from './color.js';
import { ICON_SOURCE } from './image-source.js';
import { gridCells } from './grid-cells.js';
import { tableRows } from './table.js';
import { parseLogoName, resolveOrganizationLogo } from './logos.js';
import { pictureReads, rememberedPicture, rememberedPictures } from './picture-names.js';

/** The viewBox every resolved icon is drawn in (its larger side is scaled to fit, centered). */
export const ICON_VIEWBOX = 24;
/** An SVG an icon reads is at most this many characters. */
export const ICON_SVG_LIMIT = 200_000;
/** A set id, an icon name and a deck-local icon name. */
export const ICON_SET_PATTERN = /^[a-z][a-z0-9-]*$/, ICON_NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
/** Set ids the schema reserves: `var:` is a variable (an organization logo) and `asset:` an SVG source, never a set. */
const RESERVED_ICON_SETS: ReadonlySet<string> = new Set(['var', 'asset']);
/** FR-16: an organization logo reference (`var:organization.logo.icon`, `var:organization.beta.logo`), which a slide's heading mark accepts. */
const LOGO_PATTERN = /^var:organization(?:\.[A-Za-z0-9_-]+)?\.logo(?:\.(?:full|stacked|icon|wordmark))?$/;
/** A raster file or data URI: an icon draws SVG only. */
const RASTER_PATTERN = /^data:image\/(?!svg)|\.(?:png|jpe?g|gif|webp|avif|bmp|tiff?)(?:[?#]|$)/i;

/** An icon reference as written: a set's icon, a deck-local icon or an SVG source. */
export type IconReference = { kind: 'set'; set: string; name: string } | { kind: 'deck'; name: string } | { kind: 'source'; src: string } | { kind: 'logo'; name: string };

/**
 * OPF 0.38: the name of an `icon` value: the string form itself, or the object form's `name` ({ name, color, ... }). Anything else
 * (an object with no name, which only sets the look of the icons under it) gives undefined.
 */
export function iconName(value: unknown): unknown {
  return isRec(value) ? value.name : value;
}

/** Parse an `icon` value; undefined when it is none of the three forms. */
export function parseIconReference(value: unknown): IconReference | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (ICON_SOURCE.test(text)) return { kind: 'source', src: text };
  if (LOGO_PATTERN.test(text)) return { kind: 'logo', name: text };
  const colon = text.indexOf(':');
  if (colon > 0) {
    const set = text.slice(0, colon), name = text.slice(colon + 1);
    return ICON_SET_PATTERN.test(set) && !RESERVED_ICON_SETS.has(set) && ICON_NAME_PATTERN.test(name) ? { kind: 'set', set, name } : undefined;
  }
  return ICON_SET_PATTERN.test(text) ? { kind: 'deck', name: text } : undefined;
}

/** One icon of a set record: its path data (drawn as the set's style) or its stroked and filled parts. */
export type IconSetIcon = string | { stroke?: string; fill?: string };
/** An icon-set record (https://openpresentation.org/schema/opf-icon-set/v1), embedded or registered. */
export interface IconSetRecord {
  name: string; license: string; copyright: string; viewBox: readonly [number, number, number, number]; style: 'stroke' | 'fill';
  strokeWidth?: number; strokeLinecap?: 'butt' | 'round' | 'square'; strokeLinejoin?: 'miter' | 'round' | 'bevel';
  icons: Readonly<Record<string, IconSetIcon>>; keywords?: Readonly<Record<string, readonly string[]>>;
  summary?: string; version?: string; package?: string; homepage?: string; licenseText?: string;
  /** The set's former icon names by current name (`{ "triangle-alert": "triangle-exclamation-point" }`), read for the finding of an old name; an old name never resolves. */
  renamed?: Readonly<Record<string, string>>;
}
/**
 * A registered catalog's set: its record, or a function that loads it (a module whose default export is the record also does).
 * RR-63: ensureIcons calls a loader with the icons a document draws (`{ icons: [names] }`; a search asks for `{ keywords: true }`), and a
 * loader may resolve with only those: a record whose `names` lists every icon of the set and whose `icons` holds the ones asked for
 * (the gallery's sets read one file per icon). A loader that ignores the request resolves with the whole record, as before. An icon
 * asked for that `names` lists and `icons` lacks could not be read: `errors` may give the reason by name (`{ truck: "... answered 404." }`).
 */
export interface IconSetRequest { icons?: readonly string[]; keywords?: boolean }
export type IconSetLoader = (request?: IconSetRequest) => Promise<unknown>;
export type RegisteredIconSet = IconSetRecord | IconSetLoader;

/** A path command in absolute coordinates: every SVG command is normalized to these four. */
export type IconCommand = ['M', number, number] | ['L', number, number] | ['C', number, number, number, number, number, number] | ['Z'];
/** One part of a monochrome icon: filled (nonzero, or even-odd), stroked at `stroke` viewBox units, or both, in the one ink. */
export interface IconPart { commands: IconCommand[]; fill?: true; evenOdd?: true; stroke?: number; linecap?: 'butt' | 'round' | 'square'; linejoin?: 'miter' | 'round' | 'bevel' }
/** A resolved icon: a monochrome glyph (`parts`, in a 0 0 24 24 viewBox) or a multicolor SVG `picture` with its own colors. */
export interface ResolvedIcon {
  /** The reference as written. */
  reference: string;
  kind: IconReference['kind'];
  /** `set` for a set's icon (with `name`), the deck-local name, or the source. */
  set?: string;
  name: string;
  parts?: IconPart[];
  /** A multicolor SVG (sanitized: no script, external reference or raster), drawn contained in the icon's box, with its aspect. */
  picture?: { svg: string; width: number; height: number };
  /** The set's license and copyright, for a set's icon. */
  license?: string;
  copyright?: string;
}
export type IconResolution = { ok: true; icon: ResolvedIcon } | { ok: false; code: 'icon-unknown' | 'icon-invalid' | 'icon-unloaded'; message: string; suggestions?: string[]; /** `<set>:<name>` when the icon was renamed upstream: the one name to write. */ renamed?: string };

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value);

// ------------------------------------------------------------------------------------------------------------------------------
// Path data

const round = (value: number) => { const rounded = Math.round(value * 1000) / 1000; return Object.is(rounded, -0) ? 0 : rounded; };

/** Arc to cubic curves (SVG 2 appendix B.2.4: endpoint to center parameterization), each segment at most a quarter turn. */
function arcCurves(x1: number, y1: number, rx: number, ry: number, angle: number, large: boolean, sweep: boolean, x2: number, y2: number): IconCommand[] {
  if (x1 === x2 && y1 === y2) return [];
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) return [['L', x2, y2]];
  const phi = angle * Math.PI / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = cos * dx + sin * dy, y1p = -sin * dx + cos * dy;
  const lambda = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const numerator = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, denominator = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const coefficient = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, numerator / denominator));
  const cxp = coefficient * rx * y1p / ry, cyp = -coefficient * ry * x1p / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const vectorAngle = (ux: number, uy: number, vx: number, vy: number) => { const sign = ux * vy - uy * vx < 0 ? -1 : 1; return sign * Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy))))); };
  const theta = vectorAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let delta = vectorAngle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9)), step = delta / segments, k = 4 / 3 * Math.tan(step / 4);
  const point = (t: number) => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos] as const;
  const derivative = (t: number) => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos] as const;
  const curves: IconCommand[] = [];
  for (let index = 0; index < segments; index++) {
    const t1 = theta + index * step, t2 = t1 + step, [px, py] = point(t1), [qx, qy] = index === segments - 1 ? [x2, y2] : point(t2), [d1x, d1y] = derivative(t1), [d2x, d2y] = derivative(t2);
    curves.push(['C', px + k * d1x, py + k * d1y, qx - k * d2x, qy - k * d2y, qx, qy]);
  }
  return curves;
}

/**
 * SVG path data as absolute M, L, C and Z commands (H and V become lines, S, Q and T cubic curves, arcs cubic curves of at most a
 * quarter turn each). Throws a RangeError for path data that is not well formed.
 */
export function iconPathCommands(d: string): IconCommand[] {
  const tokens = String(d).match(/[MmLlHhVvCcSsQqTtAaZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? [];
  const out: IconCommand[] = [];
  let at = 0, command = '', x = 0, y = 0, startX = 0, startY = 0, lastControl: [number, number] | undefined, lastQuad: [number, number] | undefined;
  const number = () => { const token = tokens[at++]; if (token === undefined || /[a-z]/i.test(token)) throw new RangeError('Icon path data ends inside a command.'); return Number(token); };
  // An arc's flags may be written without separators ("a1 1 0 001 1"); the tokenizer then joins them into one number.
  const flag = () => {
    const token = tokens[at];
    if (token === undefined) throw new RangeError('Icon path data ends inside an arc.');
    if (token === '0' || token === '1') { at++; return token === '1'; }
    if (/^[01]/.test(token)) { tokens[at] = token.slice(1); return token[0] === '1'; }
    throw new RangeError('An arc flag is not 0 or 1.');
  };
  while (at < tokens.length) {
    if (/^[a-z]$/i.test(tokens[at]!)) command = tokens[at++]!;
    else if (!command) throw new RangeError('Icon path data does not start with a command.');
    const upper = command.toUpperCase(), relative = command !== upper;
    const ox = relative ? x : 0, oy = relative ? y : 0;
    switch (upper) {
      case 'M': { x = ox + number(); y = oy + number(); startX = x; startY = y; out.push(['M', x, y]); command = relative ? 'l' : 'L'; lastControl = lastQuad = undefined; break; }
      case 'L': { x = ox + number(); y = oy + number(); out.push(['L', x, y]); lastControl = lastQuad = undefined; break; }
      case 'H': { x = ox + number(); out.push(['L', x, y]); lastControl = lastQuad = undefined; break; }
      case 'V': { y = (relative ? y : 0) + number(); out.push(['L', x, y]); lastControl = lastQuad = undefined; break; }
      case 'C': { const x1 = ox + number(), y1 = oy + number(), x2 = ox + number(), y2 = oy + number(); x = ox + number(); y = oy + number(); out.push(['C', x1, y1, x2, y2, x, y]); lastControl = [x2, y2]; lastQuad = undefined; break; }
      case 'S': { const [x1, y1] = lastControl ? [2 * x - lastControl[0], 2 * y - lastControl[1]] : [x, y], x2 = ox + number(), y2 = oy + number(); x = ox + number(); y = oy + number(); out.push(['C', x1, y1, x2, y2, x, y]); lastControl = [x2, y2]; lastQuad = undefined; break; }
      case 'Q': case 'T': {
        const [qx, qy] = upper === 'Q' ? [ox + number(), oy + number()] : lastQuad ? [2 * x - lastQuad[0], 2 * y - lastQuad[1]] : [x, y];
        const ex = ox + number(), ey = oy + number();
        out.push(['C', x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), ex + 2 / 3 * (qx - ex), ey + 2 / 3 * (qy - ey), ex, ey]);
        x = ex; y = ey; lastQuad = [qx, qy]; lastControl = undefined; break;
      }
      case 'A': { const rx = number(), ry = number(), angle = number(), large = flag(), sweep = flag(), ex = ox + number(), ey = oy + number(); out.push(...arcCurves(x, y, rx, ry, angle, large, sweep, ex, ey)); x = ex; y = ey; lastControl = lastQuad = undefined; break; }
      case 'Z': { out.push(['Z']); x = startX; y = startY; lastControl = lastQuad = undefined; command = ''; if (at < tokens.length && !/^[a-z]$/i.test(tokens[at]!)) throw new RangeError('Icon path data has numbers after a closepath.'); break; }
      default: throw new RangeError(`Unknown path command ${command}.`);
    }
  }
  return out;
}

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const multiply = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const applyPoint = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
function transformCommands(commands: readonly IconCommand[], m: Matrix): IconCommand[] {
  return commands.map(command => {
    if (command[0] === 'Z') return command;
    if (command[0] === 'C') { const [a, b] = applyPoint(m, command[1], command[2]), [c, d] = applyPoint(m, command[3], command[4]), [e, f] = applyPoint(m, command[5], command[6]); return ['C', round(a), round(b), round(c), round(d), round(e), round(f)]; }
    const [a, b] = applyPoint(m, command[1], command[2]);
    return [command[0], round(a), round(b)];
  });
}
/** An SVG `transform` list as one matrix; undefined when it cannot be read. */
function parseTransform(value: string): Matrix | undefined {
  let m: Matrix = IDENTITY;
  const pattern = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)/g;
  let consumed = '';
  for (const match of value.matchAll(pattern)) {
    consumed += match[0];
    const a = (match[2]!.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? []).map(Number);
    let n: Matrix;
    switch (match[1]) {
      case 'matrix': if (a.length !== 6) return undefined; n = a as Matrix; break;
      case 'translate': n = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0]; break;
      case 'scale': n = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0]; break;
      case 'rotate': { const r = (a[0] ?? 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), cx = a[1] ?? 0, cy = a[2] ?? 0; n = multiply(multiply([1, 0, 0, 1, cx, cy], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]); break; }
      case 'skewX': n = [1, 0, Math.tan((a[0] ?? 0) * Math.PI / 180), 1, 0, 0]; break;
      default: n = [1, Math.tan((a[0] ?? 0) * Math.PI / 180), 0, 1, 0, 0];
    }
    m = multiply(m, n);
  }
  return consumed.replace(/[\s,]/g, '') === value.replace(/[\s,]/g, '') ? m : undefined;
}

/** Path commands as SVG path data (what the preview draws). */
export function iconPathData(commands: readonly IconCommand[]): string {
  const n = (value: number) => String(round(value));
  return commands.map(command => command[0] === 'Z' ? 'Z' : command[0] === 'C' ? `C${command.slice(1).map(value => n(value as number)).join(' ')}` : `${command[0]}${n(command[1])} ${n(command[2])}`).join('');
}

/** The commands placed in `box` (canvas pixels) from the 0 0 24 24 icon viewBox. */
export function placeIconCommands(commands: readonly IconCommand[], box: { x: number; y: number; width: number; height: number }): IconCommand[] {
  const scale = Math.min(box.width, box.height) / ICON_VIEWBOX;
  return transformCommands(commands, [scale, 0, 0, scale, box.x + (box.width - scale * ICON_VIEWBOX) / 2, box.y + (box.height - scale * ICON_VIEWBOX) / 2]);
}

/** The matrix that fits a viewBox into the 0 0 24 24 icon box, its larger side scaled to 24 and centered. */
function normalizer(viewBox: readonly number[]): Matrix {
  const [x, y, width, height] = viewBox as [number, number, number, number], scale = ICON_VIEWBOX / Math.max(width, height);
  return [scale, 0, 0, scale, -x * scale + (ICON_VIEWBOX - width * scale) / 2, -y * scale + (ICON_VIEWBOX - height * scale) / 2];
}

/** A set's icon as parts in the 0 0 24 24 viewBox; undefined when its path data cannot be read. */
function setIconParts(set: IconSetRecord, icon: IconSetIcon): IconPart[] | undefined {
  const m = normalizer(set.viewBox), scale = m[0], width = (set.strokeWidth ?? 2) * scale;
  const stroke = (d: string): IconPart => ({ commands: transformCommands(iconPathCommands(d), m), stroke: round(width), linecap: set.strokeLinecap ?? 'round', linejoin: set.strokeLinejoin ?? 'round' });
  try {
    if (typeof icon === 'string') return [set.style === 'fill' ? { commands: transformCommands(iconPathCommands(icon), m), fill: true } : stroke(icon)];
    return [...(icon.fill ? [{ commands: transformCommands(iconPathCommands(icon.fill), m), fill: true as const }] : []), ...(icon.stroke ? [stroke(icon.stroke)] : [])];
  } catch { return undefined; }
}

// ------------------------------------------------------------------------------------------------------------------------------
// SVG intake

/** Elements an icon is drawn from; anything that can run code, load a document or show a raster refuses the SVG. */
const SHAPES = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const QUIET = new Set(['title', 'desc', 'metadata']);
const REFUSED = new Set(['script', 'foreignobject', 'image', 'iframe', 'object', 'embed', 'audio', 'video', 'handler', 'listener', 'feimage']);
const PAINTS = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'display', 'visibility', 'color'] as const;

interface SvgElement { name: string; attributes: Record<string, string>; children: SvgElement[] }

/** The text of an SVG that refuses nothing: one root <svg>, well nested, no DOCTYPE, CDATA or entity other than the predefined ones. */
function parseSvg(text: string): SvgElement {
  const entity = (value: string) => value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_all, name: string) => name[0] === '#' ? String.fromCodePoint(name[1]!.toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1))) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[name.toLowerCase()]!);
  const stack: SvgElement[] = [];
  let root: SvgElement | undefined, index = 0;
  while (index < text.length) {
    const open = text.indexOf('<', index);
    if (open < 0) { if (text.slice(index).trim()) throw new Error('text outside the root element'); break; }
    if (text.slice(index, open).includes('&') && /&(?!(?:#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);)/i.test(text.slice(index, open))) throw new Error('an entity reference');
    if (!stack.length && text.slice(index, open).trim()) throw new Error('text outside the root element');
    if (text.startsWith('<!--', open)) { const end = text.indexOf('-->', open + 4); if (end < 0) throw new Error('an unterminated comment'); index = end + 3; continue; }
    if (text.startsWith('<?', open)) { const end = text.indexOf('?>', open + 2); if (end < 0 || !/^<\?xml[\s?]/i.test(text.slice(open, open + 6))) throw new Error('a processing instruction'); index = end + 2; continue; }
    if (text.startsWith('<!', open)) throw new Error('a DOCTYPE or CDATA section');
    const close = /^<\/\s*([A-Za-z_][\w:.-]*)\s*>/.exec(text.slice(open));
    if (close) {
      const element = stack.pop();
      if (!element || element.name !== close[1]!.toLowerCase().replace(/^svg:/, '')) throw new Error(`</${close[1]}> closes nothing open`);
      index = open + close[0].length; continue;
    }
    const tag = /^<([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_:][\w:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/.exec(text.slice(open));
    if (!tag) throw new Error('an unreadable tag');
    const element: SvgElement = { name: tag[1]!.toLowerCase().replace(/^svg:/, ''), attributes: {}, children: [] };
    for (const attribute of tag[2]!.matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g)) {
      const key = attribute[1]!.toLowerCase();
      if (Object.hasOwn(element.attributes, key)) throw new Error(`the attribute ${key} twice`);
      element.attributes[key] = entity(attribute[2] ?? attribute[3] ?? '');
    }
    if (stack.length) stack.at(-1)!.children.push(element);
    else if (root) throw new Error('more than one root element');
    else root = element;
    if (!tag[3]) stack.push(element);
    index = open + tag[0].length;
  }
  if (stack.length) throw new Error(`<${stack.at(-1)!.name}> is never closed`);
  if (!root || root.name !== 'svg') throw new Error('the root element is not <svg>');
  return root;
}

/** Why an SVG cannot be an icon (script, external reference, raster), or undefined when nothing is refused. */
function refusal(element: SvgElement): string | undefined {
  if (REFUSED.has(element.name)) return `a <${element.name}> element`;
  for (const [key, value] of Object.entries(element.attributes)) {
    if (/^on/.test(key)) return `an event handler (${key})`;
    if (/(?:^|:)href$/.test(key) && !value.trim().startsWith('#')) return 'an external reference';
    if (/url\(\s*['"]?(?!#)/i.test(value) || /@import/i.test(value) || /javascript:/i.test(value)) return 'an external reference';
  }
  if (element.name === 'style' && element.children.length) return 'a nested element in a style sheet';
  for (const child of element.children) { const found = refusal(child); if (found) return found; }
  return undefined;
}

/** The paint attributes an element sets, from its attributes and its `style` declarations (which win). */
function paintsOf(element: SvgElement): Partial<Record<typeof PAINTS[number], string>> {
  const out: Partial<Record<typeof PAINTS[number], string>> = {};
  for (const key of PAINTS) if (element.attributes[key] !== undefined) out[key] = element.attributes[key]!.trim();
  for (const declaration of (element.attributes.style ?? '').split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const key = declaration.slice(0, colon).trim().toLowerCase() as typeof PAINTS[number], value = declaration.slice(colon + 1).trim();
    if ((PAINTS as readonly string[]).includes(key)) out[key] = value;
  }
  return out;
}

const pathOfShape = (element: SvgElement): string => {
  const a = element.attributes, value = (key: string) => Number.parseFloat(a[key] ?? '0') || 0, n = (number: number) => String(round(number));
  switch (element.name) {
    case 'path': return a.d ?? '';
    case 'line': return `M${n(value('x1'))} ${n(value('y1'))}L${n(value('x2'))} ${n(value('y2'))}`;
    case 'polyline': case 'polygon': {
      const values = (a.points ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
      const points: string[] = [];
      for (let index = 0; index + 1 < values.length; index += 2) points.push(`${n(values[index]!)} ${n(values[index + 1]!)}`);
      return points.length < 2 ? '' : `M${points.join('L')}${element.name === 'polygon' ? 'Z' : ''}`;
    }
    case 'circle': case 'ellipse': {
      const cx = value('cx'), cy = value('cy'), rx = element.name === 'circle' ? value('r') : value('rx'), ry = element.name === 'circle' ? value('r') : value('ry');
      return rx > 0 && ry > 0 ? `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z` : '';
    }
    default: {
      const x = value('x'), y = value('y'), width = value('width'), height = value('height');
      if (!(width > 0 && height > 0)) return '';
      let rx = a.rx === undefined ? a.ry : a.rx, ry = a.ry === undefined ? a.rx : a.ry;
      const rxv = Math.min(Math.max(0, Number.parseFloat(rx ?? '0') || 0), width / 2), ryv = Math.min(Math.max(0, Number.parseFloat(ry ?? '0') || 0), height / 2);
      if (!rxv || !ryv) return `M${n(x)} ${n(y)}H${n(x + width)}V${n(y + height)}H${n(x)}Z`;
      const arc = (dx: number, dy: number) => `A${n(rxv)} ${n(ryv)} 0 0 1 ${n(dx)} ${n(dy)}`;
      rx = ry = undefined;
      return `M${n(x + rxv)} ${n(y)}H${n(x + width - rxv)}${arc(x + width, y + ryv)}V${n(y + height - ryv)}${arc(x + width - rxv, y + height)}H${n(x + rxv)}${arc(x, y + height - ryv)}V${n(y + ryv)}${arc(x + rxv, y)}Z`;
    }
  }
};

/**
 * An author's or an LLM's SVG as an icon. A script, an event handler, an external reference (`href`, `url()` or `@import` that is not
 * a fragment) or a raster refuses it (`icon-invalid`): nothing is fetched or run. An SVG whose shapes (path, circle, ellipse, rect,
 * line, polyline, polygon, in groups with transforms) are drawn in one paint (a color or `currentColor`, opacity 1) is a monochrome
 * glyph: its shapes become path commands in the 0 0 24 24 viewBox (normalized from its own viewBox, or its width and height), drawn in
 * the accent. Any other SVG (several colors, gradients, text, opacity) is a picture with its own colors.
 */
export function iconFromSvg(text: string): { ok: true; parts?: IconPart[]; picture?: ResolvedIcon['picture'] } | { ok: false; message: string } {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, message: 'The icon has no SVG text.' };
  if (text.length > ICON_SVG_LIMIT) return { ok: false, message: `The icon's SVG is longer than ${ICON_SVG_LIMIT} characters.` };
  let root: SvgElement;
  try { root = parseSvg(text.trim()); } catch (error) { return { ok: false, message: `The icon is not a well-formed SVG: ${(error as Error).message}.` }; }
  const refused = refusal(root);
  if (refused) return { ok: false, message: `The icon's SVG has ${refused}; an icon draws only its own shapes.` };
  const numbers = (value: string | undefined) => (value ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
  let viewBox = numbers(root.attributes.viewbox);
  if (viewBox.length !== 4 || !viewBox.every(Number.isFinite) || viewBox[2]! <= 0 || viewBox[3]! <= 0) {
    const width = Number.parseFloat(root.attributes.width ?? ''), height = Number.parseFloat(root.attributes.height ?? '');
    if (!(width > 0 && height > 0)) return { ok: false, message: "The icon's SVG has no viewBox and no width and height, so it has no size." };
    viewBox = [0, 0, width, height];
  }
  const picture = { svg: text.trim(), width: viewBox[2]!, height: viewBox[3]! };
  // The paints the drawn shapes use, inherited down the tree as SVG does (fill black and stroke none at the root).
  const inks = new Set<string>(), parts: IconPart[] = [];
  let convertible = true;
  const visit = (element: SvgElement, inherited: Record<string, string>, m: Matrix) => {
    if (QUIET.has(element.name) || !convertible) return;
    if (element.name !== 'svg' && element.name !== 'g' && !SHAPES.has(element.name)) { convertible = false; return; }
    const own = paintsOf(element), paint: Record<string, string> = { ...inherited, ...Object.fromEntries(Object.entries(own).filter(([, value]) => value !== 'inherit')) };
    if (paint.display === 'none' || paint.visibility === 'hidden') return;
    let matrix = m;
    if (element.attributes.transform !== undefined) { const t = parseTransform(element.attributes.transform); if (!t) { convertible = false; return; } matrix = multiply(m, t); }
    for (const key of ['opacity', 'fill-opacity', 'stroke-opacity']) if (paint[key] !== undefined && Number.parseFloat(paint[key]!) !== 1 && element.name !== 'svg') { convertible = false; return; }
    if (!SHAPES.has(element.name)) { for (const child of element.children) visit(child, paint, matrix); return; }
    const ink = (value: string | undefined) => { const lower = (value ?? '').trim().toLowerCase(); return lower === 'currentcolor' ? 'currentcolor' : normalizeHexColor(lower)?.toLowerCase() ?? lower; };
    // A line has no area to fill; every other shape (a polyline too) fills as SVG does.
    const fill = paint.fill ?? 'black', stroke = paint.stroke ?? 'none', filled = fill.toLowerCase() !== 'none' && element.name !== 'line', stroked = stroke.toLowerCase() !== 'none';
    if (!filled && !stroked) return;
    let commands: IconCommand[];
    try { commands = iconPathCommands(pathOfShape(element)); } catch { convertible = false; return; }
    if (!commands.length) return;
    if (filled) inks.add(ink(fill));
    if (stroked) inks.add(ink(stroke));
    const det = Math.sqrt(Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]));
    const linecap = (['butt', 'round', 'square'] as const).find(cap => cap === paint['stroke-linecap']) ?? 'butt', linejoin = (['miter', 'round', 'bevel'] as const).find(join => join === paint['stroke-linejoin']) ?? 'miter';
    parts.push({ commands: transformCommands(commands, matrix), ...(filled ? { fill: true as const } : {}), ...(filled && paint['fill-rule'] === 'evenodd' ? { evenOdd: true as const } : {}),
      ...(stroked ? { stroke: round((Number.parseFloat(paint['stroke-width'] ?? '1') || 1) * det), linecap, linejoin } : {}) });
  };
  visit(root, {}, IDENTITY);
  if (!convertible || inks.size !== 1 || !parts.length) return { ok: true, picture };
  const normal = normalizer(viewBox), scale = normal[0];
  return { ok: true, parts: parts.map(part => ({ ...part, commands: transformCommands(part.commands, normal), ...(part.stroke !== undefined ? { stroke: round(part.stroke * scale) } : {}) })) };
}

// ------------------------------------------------------------------------------------------------------------------------------
// Resolution

/**
 * What ensureIcons loaded, shared by every copy of core in the process (RR-63): a server that bundles core and keeps the engines
 * external has two copies, its own (which loads) and the one opf-render and opf-pptx import (which draws), so the registry lives on
 * `globalThis` under a registered symbol. Made on first use, so a bundle that never touches icons keeps none.
 *
 * - `loadedSets`: sets loaded by ensureIcons (or registered as records), by the source of their catalog and their id (`setKey`), so two
 *   catalogs that use one set id keep their own icons. A set loaded one icon at a time has `names` (every icon of the set) and the
 *   icons loaded so far, merged over the calls.
 * - `currentSets`: by set id, the key of the set that the synchronous code resolves the id in when it is given no catalogs
 *   (composition): the one of the last ensureIcons call for a document that names the set.
 * - `failedIcons`: the icons whose load failed, by set key and then name, each with its finding's message. A failed icon is settled: it
 *   is not pending (nothing waits on it, so a preview draws without it) and resolves to `icon-unknown` with that message. Only an
 *   explicit `ensureIcons(deck, { retry: true })` asks the loader for it again.
 * - `sourceTexts`: the SVG text of the icon sources ensureIcons read, by source.
 */
interface IconRegistry {
  loadedSets: Map<string, IconSetRecord & { names?: readonly string[] }>;
  currentSets: Map<string, string>;
  failedIcons: Map<string, Map<string, string>>;
  sourceTexts: Map<string, string>;
}
const ICON_REGISTRY = Symbol.for('@openpresentation/opf/icon-registry/v2');
const registry = (): IconRegistry => {
  const shared = globalThis as Record<symbol, IconRegistry | undefined>;
  let found = shared[ICON_REGISTRY];
  if (!found) {
    found = { loadedSets: new Map(), currentSets: new Map(), failedIcons: new Map(), sourceTexts: new Map() };
    shared[ICON_REGISTRY] = found;
  }
  return found;
};
const loadedSets = () => registry().loadedSets;
const currentSets = () => registry().currentSets;
const setKey = (source: string, id: string): string => JSON.stringify([source, id]);
/** A loaded set: the one of the catalog with this source, or, with no source, the current one of that id. */
const loadedSet = (id: string, source?: string) => {
  const key = source === undefined ? currentSets().get(id) : setKey(source, id);
  return key === undefined ? undefined : loadedSets().get(key);
};
const failedIcons = () => registry().failedIcons;
const sourceTexts = () => registry().sourceTexts;
let reads = 0;
/** How many icons and library pictures this copy of core has looked up: whether a composition drew any (composition-cache.ts). */
export const iconReads = (): number => reads + pictureReads();
/** What the registry answers with, one value after the other: a new set, a failure or a source text makes a list that differs. */
export const iconRegistryState = (): unknown[] => {
  const state: unknown[] = [rememberedPictures()];
  for (const [id, key] of currentSets()) state.push(id, loadedSets().get(key));
  for (const [key, names] of failedIcons()) for (const [name, message] of names) state.push(key, name, message);
  for (const [source, text] of sourceTexts()) state.push(source, text);
  return state;
};
const failureOf = (source: string, set: string, name: string): string | undefined => failedIcons().get(setKey(source, set))?.get(name);
/** Every icon name of a set: its `names` when it is loaded one icon at a time, else its icons. */
const setNames = (set: IconSetRecord & { names?: readonly string[] }): readonly string[] => Array.isArray(set.names) ? set.names : Object.keys(set.icons);

/** The registered catalogs' sets, by id (the first catalog that registers an id wins). */
function registeredSets(catalogs: readonly unknown[] | undefined): Map<string, RegisteredIconSet> {
  return new Map([...registeredSources(catalogs)].map(([id, entry]) => [id, entry.set]));
}
/** The registered sets with the source of the catalog that registers each. */
function registeredSources(catalogs: readonly unknown[] | undefined): Map<string, { set: RegisteredIconSet; source: string }> {
  const sets = new Map<string, { set: RegisteredIconSet; source: string }>();
  for (const catalog of catalogs ?? []) {
    const own = isRec(catalog) ? catalog.iconSets : undefined;
    if (!isRec(own) || typeof (catalog as Rec).source !== 'string') continue;
    for (const [id, set] of Object.entries(own)) if (!sets.has(id) && (typeof set === 'function' || isRec(set))) sets.set(id, { set: set as RegisteredIconSet, source: (catalog as Rec).source as string });
  }
  return sets;
}
/** The sets the document embeds (`catalogs.<group>.iconSets`), `custom` first, then `default`, then the named groups. */
function embeddedSets(document: unknown): Map<string, IconSetRecord> {
  const sets = new Map<string, IconSetRecord>(), catalogs = isRec(document) && isRec(document.catalogs) ? document.catalogs : {};
  const groups = ['custom', 'default', ...Object.keys(catalogs).filter(name => name !== 'custom' && name !== 'default')];
  for (const group of groups) {
    const own = isRec(catalogs[group]) ? (catalogs[group] as Rec).iconSets : undefined;
    if (isRec(own)) for (const [id, set] of Object.entries(own)) if (!sets.has(id) && isRec(set) && isRec(set.icons)) sets.set(id, set as unknown as IconSetRecord);
  }
  return sets;
}

/**
 * Every `icon` value of a document (or a slide), with its dotted path: list entries, metrics, groups and shape blocks at any depth, and
 * FR-12's overlay shapes (`shapes.N.icon`).
 */
export function documentIcons(input: unknown): { path: string; value: unknown }[] {
  const found: { path: string; value: unknown }[] = [];
  // OPF 0.38: an icon's object form names its icon in `name` (reported at `.icon.name`); one with no name names none.
  const add = (icon: unknown, path: string) => { if (isRec(icon)) { if (icon.name !== undefined) found.push({ path: `${path}.name`, value: icon.name }); } else if (icon !== undefined) found.push({ path, value: icon }); };
  const payload = (value: unknown, path: string, depth: number) => {
    if (!isRec(value) || depth > 40) return;
    add(value.icon, `${path}.icon`);
    if (isRec(value.metric)) { add(value.metric.icon, `${path}.metric.icon`); if (isRec(value.metric.gauge)) add(value.metric.gauge.icon, `${path}.metric.gauge.icon`); }
    // OPF 0.40: the icon a pictogram chart repeats.
    if (isRec(value.chart) && isRec(value.chart.pictogram)) add(value.chart.pictogram.icon, `${path}.chart.pictogram.icon`);
    if (Array.isArray(value.list)) value.list.forEach((entry, index) => { if (isRec(entry)) add(entry.icon, `${path}.list.${index}.icon`); });
    const timeline = value.timeline, events = Array.isArray(timeline) ? timeline : isRec(timeline) ? timeline.events : undefined;
    if (Array.isArray(events)) events.forEach((event, index) => { if (isRec(event)) add(event.icon, `${path}.timeline.${Array.isArray(timeline) ? '' : 'events.'}${index}.icon`); });
    // OPF 0.40: the icons in a table's cells.
    if (isRec(value.table)) {
      const cells = (row: readonly unknown[], at: string) => { row.forEach((cell, index) => { if (isRec(cell)) add(cell.icon, `${at}.${index}.icon`); }); };
      if (Array.isArray(value.table.columns)) cells(value.table.columns, `${path}.table.columns`);
      for (const row of tableRows(value.table, `${path}.table`)) cells(row.cells, row.cellsPath);
    }
    if (Array.isArray(value.blocks)) value.blocks.forEach((block, index) => { payload(block, `${path}.blocks.${index}`, depth + 1); });
  };
  // A slide holds root payload fields (items, metric) or blocks, as a group does; a block placed in a cell of its grid is one of them.
  // composeSlide's own view of such a slide keeps each cell under its cell word (`start`, `center+end`, ...), each a payload of its
  // own: their icons are loaded, drawn and reported as any block's.
  const slide = (value: unknown, path: string) => {
    payload(value, path, 0);
    if (isRec(value) && Array.isArray(value.shapes)) value.shapes.forEach((shape, index) => { if (isRec(shape)) add(shape.icon, `${path}.shapes.${index}.icon`); });
    if (isRec(value)) for (const key of gridCells) payload(value[key], `${path}.${key}`, 1);
  };
  if (isRec(input) && Array.isArray(input.slides)) input.slides.forEach((value, index) => { slide(value, `slides.${index}`); });
  else slide(input, 'slide');
  return found;
}

/**
 * FR-12, OPF 0.38: the nameless `icon` of a list, a metric block or a group (the look of the icons inside it; at any depth, a block in a
 * cell of a slide's grid too) with no icon under it, by dotted path: nothing is drawn with it (finding opf/chip-unused). A nameless icon on
 * another kind of block is a format error instead, and design.icon is a default, which may style nothing on a slide.
 */
export function unusedChips(input: unknown): string[] {
  const found: string[] = [];
  // A shape block's icon takes no chip (its `icon.color` colors it): a `shape` with no `image`, and no group (isShapeBlock).
  const shapeBlock = (value: Record<string, unknown>) => !Array.isArray(value.blocks) && value.image === undefined && (value.type === 'shape' || value.shape !== undefined);
  const hasIcon = (value: unknown, depth: number): boolean => {
    if (!isRec(value) || depth > 40) return false;
    if ((iconName(value.icon) !== undefined && !shapeBlock(value)) || (isRec(value.metric) && iconName(value.metric.icon) !== undefined)) return true;
    for (const key of ['list', 'bullets']) { const entries = value[key]; if (Array.isArray(entries) && entries.some(entry => isRec(entry) && iconName(entry.icon) !== undefined)) return true; }
    return Array.isArray(value.blocks) && value.blocks.some(block => hasIcon(block, depth + 1));
  };
  const payload = (value: unknown, path: string, depth: number) => {
    if (!isRec(value) || depth > 40) return;
    const holds = ['list', 'bullets', 'metric', 'blocks'].some(key => value[key] !== undefined);
    if (depth > 0 && isRec(value.icon) && value.icon.name === undefined && holds && !hasIcon(value, depth)) found.push(`${path}.icon`);
    if (Array.isArray(value.blocks)) value.blocks.forEach((block, index) => { payload(block, `${path}.blocks.${index}`, depth + 1); });
  };
  const slide = (value: unknown, path: string) => {
    payload(value, path, 0);
    if (isRec(value)) for (const key of gridCells) payload(value[key], `${path}.${key}`, 1);
  };
  if (isRec(input) && Array.isArray(input.slides)) input.slides.forEach((value, index) => { slide(value, `slides.${index}`); });
  else slide(input, 'slide');
  return found;
}

/** The deck-local icon map's value for `name`, as SVG text or a source. */
const deckIcon = (document: unknown, name: string): unknown => isRec(document) && isRec(document.icons) && Object.hasOwn(document.icons, name) ? document.icons[name] : undefined;

/** The source an asset reference stands for (`asset:<id>` through the document's `assets`), else the source itself. */
function sourceOf(document: unknown, src: string): string | undefined {
  if (!src.startsWith('asset:')) return src;
  const asset = isRec(document) && isRec(document.assets) ? document.assets[src.slice(6)] : undefined;
  const value = typeof asset === 'string' ? asset : isRec(asset) && typeof asset.src === 'string' ? asset.src : undefined;
  return value === undefined || value.startsWith('asset:') ? undefined : value;
}
/** The SVG text of a data URI, or undefined when the URI is not an SVG data URI. */
function dataUriText(uri: string): string | undefined {
  const match = /^data:image\/svg\+xml((?:;[^;,]*)*),/i.exec(uri);
  if (!match) return undefined;
  try {
    const payload = uri.slice(match[0].length);
    if (/;base64/i.test(match[1]!)) { const binary = atob(payload.replace(/\s+/g, '')); return new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0))); }
    return decodeURIComponent(payload);
  } catch { return undefined; }
}

/** Damerau-free edit distance, bounded: the near-name suggestions of `icon-unknown`. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!; row[0] = i;
    for (let j = 1; j <= b.length; j++) { const current = row[j]!; row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1)); previous = current; }
  }
  return row[b.length]!;
}
/**
 * Up to `limit` names nearest to `name`, best first. A name is read word by word ("triangle-alert" is "triangle" and "alert"), so the
 * candidates are, in order: names that contain what was written (or whose words and keywords cover every word written), names that share
 * some of its words, then names a few edits away (a typo). `keywords` (the set's search words by name, when it is loaded with them) let a renamed
 * icon find its new name by meaning: "triangle-alert" finds the triangle whose keywords say "alert". A name inside a longer word
 * is not a match ("angle" is not near "triangle").
 */
export function nearIconNames(name: string, names: Iterable<string>, limit = 5, keywords?: Readonly<Record<string, readonly string[]>>): string[] {
  const words = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const wanted = words(name), scored: [string, number][] = [];
  for (const candidate of names) {
    const own = words(candidate), searchWords = new Set((keywords?.[candidate] ?? []).flatMap(words)), edits = distance(name, candidate);
    const named = wanted.filter(word => own.includes(word)).length, meant = wanted.filter(word => own.includes(word) || searchWords.has(word)).length;
    const contained = name.length >= 3 && candidate.includes(name);
    const tier = contained || (wanted.length > 1 && meant === wanted.length && named > 0) ? 0 : named > 0 || meant > 0 ? 1 : edits <= Math.max(2, Math.floor(name.length / 3)) ? 2 : 3;
    if (tier === 3) continue;
    scored.push([candidate, tier * 100 + (wanted.length - meant) * 10 + own.length - named + edits / 10 + Math.abs(candidate.length - name.length) / 1000]);
  }
  return scored.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([candidate]) => candidate);
}

export interface IconOptions {
  /** The catalogs the host registered: their `iconSets` (records or loaders) are where `<set>:<name>` resolves after the document's own. */
  catalogs?: readonly unknown[];
  /** FR-16: whether the slide's background is dark, for a logo reference: its `onDark` file first, else `onLight`. */
  darkBackground?: boolean;
}

/**
 * Resolve one `icon` value. The order: a deck-local name in the document's `icons`; a set's icon in the sets the document embeds
 * (`catalogs.<group>.iconSets`), then in the registered catalogs' sets (records, or the sets ensureIcons loaded); a source through
 * the document's assets, as a data URI or the text ensureIcons read. `icon-unknown` (with near names) when the set or name is not
 * found, `icon-invalid` for a value or an SVG that cannot be an icon, `icon-unloaded` for a registered set or a source that
 * ensureIcons has not loaded yet (not a problem of the document).
 */
export function resolveIcon(document: unknown, input: unknown, options: IconOptions = {}): IconResolution {
  reads++;
  const value = iconName(input), reference = parseIconReference(value);
  if (!reference) return { ok: false, code: 'icon-invalid', message: `${JSON.stringify(value)} is not an icon: write "<set>:<name>" (such as "lucide:truck"), a name from the document's icons, or an SVG source ("asset:<id>", "./icon.svg").` };
  const written = String(value).trim();
  if (reference.kind === 'logo') return resolveLogoIcon(document, written, options.darkBackground === true);
  if (reference.kind === 'set') {
    const embedded = embeddedSets(document).get(reference.set), entry = registeredSources(options.catalogs).get(reference.set), registered = entry?.set;
    const set = embedded && Object.hasOwn(embedded.icons, reference.name) ? embedded : isRec(registered) ? registered as IconSetRecord : loadedSet(reference.set, entry?.source) ?? embedded;
    const failed = entry && typeof registered === 'function' ? failureOf(entry.source, reference.set, reference.name) : undefined;
    // A library's picture (expandPictures with `remember`): an icon set of the same id comes first.
    const picture = set || registered ? undefined : rememberedPicture(written);
    if (picture) return resolveSource(document, picture.src, written, written);
    if (!set) {
      if (failed !== undefined) return { ok: false, code: 'icon-unknown', message: failed };
      if (typeof registered === 'function') return { ok: false, code: 'icon-unloaded', message: `The icon set ${reference.set} is registered but not loaded yet (ensureIcons).` };
      const known = new Set([...embeddedSets(document).keys(), ...registeredSets(options.catalogs).keys(), ...currentSets().keys()]);
      const suggestions = nearIconNames(reference.set, known);
      return { ok: false, code: 'icon-unknown', message: `No icon set ${reference.set} is embedded or registered${known.size ? ` (sets: ${[...known].sort().join(', ')})` : ''}.`, ...(suggestions.length ? { suggestions: suggestions.map(set => `${set}:${reference.name}`) } : {}) };
    }
    const icon = Object.hasOwn(set.icons, reference.name) ? set.icons[reference.name] : undefined;
    if (icon === undefined) {
      const names = setNames(set);
      if (Array.isArray((set as { names?: unknown }).names) && names.includes(reference.name)) return failed !== undefined ? { ok: false, code: 'icon-unknown', message: failed } : { ok: false, code: 'icon-unloaded', message: `The icon ${written} is registered but not loaded yet (ensureIcons).` };
      const current = Object.hasOwn(set.renamed ?? {}, reference.name) ? set.renamed![reference.name] : undefined;
      if (current !== undefined && names.includes(current)) {
        const now = `${reference.set}:${current}`;
        return { ok: false, code: 'icon-unknown', message: `${written} was renamed ${now}; the old name does not draw.`, suggestions: [now], renamed: now };
      }
      const suggestions = nearIconNames(reference.name, names, 5, (set as { keywords?: Readonly<Record<string, readonly string[]>> }).keywords);
      return { ok: false, code: 'icon-unknown', message: `The icon set ${reference.set} has no icon ${reference.name}.`, ...(suggestions.length ? { suggestions: suggestions.map(name => `${reference.set}:${name}`) } : {}) };
    }
    const parts = setIconParts(set, icon);
    if (!parts) return { ok: false, code: 'icon-invalid', message: `The path data of ${written} cannot be read.` };
    return { ok: true, icon: { reference: written, kind: 'set', set: reference.set, name: reference.name, parts, license: set.license, copyright: set.copyright } };
  }
  let svg: string | undefined, name: string;
  if (reference.kind === 'deck') {
    name = reference.name;
    const local = deckIcon(document, reference.name);
    if (local === undefined) {
      const names = isRec(document) && isRec(document.icons) ? Object.keys(document.icons) : [];
      const suggestions = nearIconNames(reference.name, names);
      return { ok: false, code: 'icon-unknown', message: `The document's icons have no ${reference.name}; a set's icon is written "<set>:<name>", such as "lucide:${reference.name}".`, ...(suggestions.length ? { suggestions } : {}) };
    }
    if (typeof local !== 'string') return { ok: false, code: 'icon-invalid', message: `icons.${reference.name} is not SVG text or an SVG source.` };
    if (local.trim().startsWith('<')) svg = local;
    else { const nested = parseIconReference(local); if (nested?.kind !== 'source') return { ok: false, code: 'icon-invalid', message: `icons.${reference.name} is neither SVG text ("<svg …>") nor an SVG source.` }; return resolveSource(document, nested.src, written, name); }
  } else return resolveSource(document, reference.src, written, reference.src);
  return fromSvg(svg, written, 'deck', name);
}
function fromSvg(svg: string, written: string, kind: 'deck' | 'source', name: string): IconResolution {
  const read = iconFromSvg(svg);
  if (!read.ok) return { ok: false, code: 'icon-invalid', message: read.message };
  return { ok: true, icon: { reference: written, kind, name, ...(read.parts ? { parts: read.parts } : { picture: read.picture! }) } };
}
/** The file of an organization logo reference for one background, as a source string; a message when it has none. */
function logoSource(document: unknown, written: string, onDark: boolean): { src: string } | { message: string } {
  const parsed = parseLogoName(written, document);
  if (!parsed) return { message: `${written} is not an organization logo reference such as "var:organization.logo.icon".` };
  if ('error' in parsed) return { message: parsed.error };
  const result = resolveOrganizationLogo(document, parsed, { onDark });
  if (!result.ok) return { message: result.message };
  const source = result.logo.source, src = typeof source === 'string' ? source : isRec(source) && typeof source.src === 'string' ? source.src : '';
  return src.trim() ? { src: src.trim() } : { message: `${written} has no file.` };
}
/** FR-16: an organization's logo as a heading mark: its SVG file for the slide's background, drawn as any SVG icon is. */
function resolveLogoIcon(document: unknown, written: string, onDark: boolean): IconResolution {
  const found = logoSource(document, written, onDark);
  if ('message' in found) return { ok: false, code: 'icon-unknown', message: found.message };
  const file = sourceOf(document, found.src) ?? found.src;
  if (RASTER_PATTERN.test(file)) return { ok: false, code: 'icon-invalid', message: `The logo ${written} is the raster image ${found.src}; a heading mark draws an SVG logo.` };
  return resolveSource(document, found.src, written, written);
}
function resolveSource(document: unknown, src: string, written: string, name: string): IconResolution {
  const source = sourceOf(document, src);
  if (source === undefined) return { ok: false, code: 'icon-unknown', message: `The asset ${src.slice(6)} the icon names is not in the document's assets.` };
  const text = source.startsWith('data:') ? dataUriText(source) : sourceTexts().get(source);
  if (text === undefined) return source.startsWith('data:') ? { ok: false, code: 'icon-invalid', message: 'An icon data URI must be an SVG (data:image/svg+xml).' } : { ok: false, code: 'icon-unloaded', message: `The SVG ${source} has not been read yet (ensureIcons with readSource).` };
  return fromSvg(text, written, 'source', name);
}

/**
 * What ensureIcons loads: the registered sets the document names that are not loaded yet, and the SVG files it has not read. An icon
 * whose load failed is not pending (RR-63): it is settled, drawn as missing with its `opf/icon-unknown` finding.
 */
export function iconsPending(document: unknown, options: IconOptions = {}): { sets: string[]; sources: string[] } {
  const { sets, sources } = pendingIcons(document, options);
  return { sets: [...sets.keys()], sources };
}
/** The registered sets with the icons of each a document names that are not loaded yet, and the SVG files it has not read. */
function pendingIcons(document: unknown, options: IconOptions): { sets: Map<string, Set<string>>; sources: string[] } {
  const sets = new Map<string, Set<string>>(), sources = new Set<string>(), registered = registeredSources(options.catalogs), embedded = embeddedSets(document);
  const visit = (value: unknown) => {
    const reference = parseIconReference(value);
    if (reference?.kind === 'set') {
      const entry = registered.get(reference.set);
      const picture = entry || embedded.has(reference.set) || loadedSet(reference.set) ? undefined : rememberedPicture(`${reference.set}:${reference.name}`);
      if (picture && !picture.src.startsWith('data:') && !sourceTexts().has(picture.src)) sources.add(picture.src);
      if (!entry || typeof entry.set !== 'function' || (embedded.get(reference.set) && Object.hasOwn(embedded.get(reference.set)!.icons, reference.name))) return;
      if (failureOf(entry.source, reference.set, reference.name) !== undefined) return;
      const loaded = loadedSet(reference.set, entry.source);
      // Loaded, but another catalog's set of this id is the current one: ensureIcons makes this one current, with nothing to load.
      if (loaded && currentSets().get(reference.set) !== setKey(entry.source, reference.set) && !sets.has(reference.set)) sets.set(reference.set, new Set());
      // A whole set is loaded once; a set loaded one icon at a time loads each icon it has, once.
      if (loaded && (!Array.isArray(loaded.names) || Object.hasOwn(loaded.icons, reference.name) || !loaded.names.includes(reference.name))) return;
      (sets.get(reference.set) ?? sets.set(reference.set, new Set()).get(reference.set)!).add(reference.name);
    }
    else if (reference?.kind === 'source') { const source = sourceOf(document, reference.src); if (source && !source.startsWith('data:') && !sourceTexts().has(source)) sources.add(source); }
    else if (reference?.kind === 'deck') { const local = deckIcon(document, reference.name); if (typeof local === 'string' && !local.trim().startsWith('<')) visit(local); }
    // FR-16: a logo's file for each background, since the slide's background picks one of them.
    else if (reference?.kind === 'logo') for (const onDark of [false, true]) {
      const found = logoSource(document, reference.name, onDark);
      const source = 'src' in found ? sourceOf(document, found.src) : undefined;
      if (source && !source.startsWith('data:') && !RASTER_PATTERN.test(source) && !sourceTexts().has(source)) sources.add(source);
    }
  };
  for (const { value } of documentIcons(document)) visit(value);
  return { sets, sources: [...sources] };
}

/**
 * Load what a document's icons need before the synchronous code reads them: each registered set it names that is a loader (the
 * gallery's sets load on first use, so a deck that draws no icon never loads one), and, with `readSource`, each SVG file it names (an
 * asset, a relative path or an HTTPS URL; core never fetches by itself). Resolves with the sets and sources it loaded. Cheap when
 * nothing is pending. opf-pptx's `toPptx`, the renderer's browser fonts handle, core's Node file API, the CLI and the MCP call it.
 *
 * It never rejects for an icon (RR-63): an icon whose loader fails is settled with the reason, so the deck draws without it and its
 * finding (`opf/icon-unknown`) names the icon and the reason; a later call does not ask again. `retry: true` asks again for the
 * document's failed icons (a host's "try again" after it fixed the files or the connection).
 */
export async function ensureIcons(document: unknown, options: IconOptions & { readSource?: (source: string) => Promise<string | Uint8Array | undefined>; retry?: boolean } = {}): Promise<{ sets: string[]; sources: string[] }> {
  const registered = registeredSources(options.catalogs), named = new Set<string>();
  for (const { value } of documentIcons(document)) {
    const reference = parseIconReference(value), entry = reference?.kind === 'set' ? registered.get(reference.set) : undefined;
    if (reference?.kind !== 'set' || !entry) continue;
    named.add(reference.set);
    if (options.retry) failedIcons().get(setKey(entry.source, reference.set))?.delete(reference.name);
  }
  const pending = pendingIcons(document, options), loaded: string[] = [], read: string[] = [];
  // A set registered as its record is available to the synchronous code (composition has no catalogs option) as a loaded one is.
  for (const [id, { set, source }] of registered) if (isRec(set) && !loadedSets().has(setKey(source, id)) && isRec(set.icons)) loadedSets().set(setKey(source, id), set as unknown as IconSetRecord);
  await Promise.all([...pending.sets].map(async ([id, names]) => {
    const entry = registered.get(id), loader = entry?.set;
    if (!entry || typeof loader !== 'function' || !names.size) return;
    let module: unknown;
    const key = setKey(entry.source, id), failures = failedIcons().get(key) ?? failedIcons().set(key, new Map()).get(key)!;
    const settle = (why: string) => { for (const name of names) failures.set(name, `The icon ${id}:${name} could not be loaded: ${why}`); };
    // A loader that fails (a host that cannot read the icon files) settles the icons it was asked for with its message, never a rejection.
    try { module = await (loader as IconSetLoader)({ icons: [...names].sort() }); } catch (error) { settle(error instanceof Error ? error.message : String(error)); return; }
    const record = isRec(module) && isRec(module.default) && !isRec(module.icons) ? module.default : module;
    if (!isRec(record) || !isRec(record.icons) || !Array.isArray(record.viewBox)) { settle(`the loader of the registered set ${id} resolved with no icon-set record.`); return; }
    const previous = loadedSets().get(key);
    const { errors, ...set } = record as unknown as IconSetRecord & { names?: readonly string[]; errors?: unknown };
    loadedSets().set(key, Array.isArray(set.names) && previous && Array.isArray(previous.names) ? { ...set, icons: { ...previous.icons, ...set.icons } } : set);
    // An icon the set has (in `names`) that the loader did not give could not be read: settled, with the loader's reason when it gave one.
    const listed = Array.isArray(set.names) ? new Set(set.names) : undefined;
    for (const name of names) {
      if (!listed || !listed.has(name) || Object.hasOwn(set.icons, name)) { failures.delete(name); continue; }
      const why = isRec(errors) && typeof errors[name] === 'string' ? errors[name] as string : 'the loader did not return it.';
      failures.set(name, `The icon ${id}:${name} could not be loaded: ${why}`);
    }
    loaded.push(id);
  }));
  if (options.readSource) await Promise.all(pending.sources.map(async source => {
    try {
      const bytes = await options.readSource!(source);
      if (bytes === undefined) return;
      sourceTexts().set(source, typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes));
      read.push(source);
    } catch { /* an unreadable file stays unloaded: resolveIcon reports it */ }
  }));
  // The sets the document names become the current ones of their ids; any other set is current only while its id has none.
  for (const [id, { source }] of registered) {
    const key = setKey(source, id);
    if (loadedSets().has(key) && (named.has(id) || !currentSets().has(id))) currentSets().set(id, key);
  }
  return { sets: loaded, sources: read };
}

/** The finding an icon value gets in validation, or undefined when it resolves (or waits on a load the host has not made). */
export function iconIssue(document: unknown, value: unknown, options: IconOptions = {}): Extract<IconResolution, { ok: false }> | undefined {
  const resolution = resolveIcon(document, value, options), named = parseIconReference(value);
  // A picture of a registered library: expandPictures resolves it, and reports a name the library has not.
  if (!resolution.ok && named?.kind === 'set' && !registeredSources(options.catalogs).has(named.set) && (options.catalogs ?? []).some(catalog => isRec(catalog) && isRec(catalog.pictureLibraries) && Object.hasOwn(catalog.pictureLibraries, named.set))) return undefined;
  if (!resolution.ok && resolution.code === 'icon-unknown' && parseIconReference(value)?.kind === 'logo') return undefined;
  return resolution.ok || resolution.code === 'icon-unloaded' ? undefined : resolution;
}

/**
 * Embed the set icons a document uses: each set's icons it names go under `catalogs.default.iconSets.<id>` (the set's license,
 * copyright, viewBox and style, and only those icons), so the document draws them with no registered catalog. The group is the one
 * the set's catalog is the source of: `default` when the document's default has that source or names none (it is then given the
 * source), else `custom`. A registered set embeds once it is loaded (ensureIcons). Returns a copy, and the `<set>:<name>` added.
 */
export function embedIcons(document: unknown, options: IconOptions = {}): { document: unknown; added: string[] } {
  if (!isRec(document)) return { document, added: [] };
  const wanted = new Map<string, Set<string>>();
  for (const { value } of documentIcons(document)) { const reference = parseIconReference(value); if (reference?.kind === 'set') (wanted.get(reference.set) ?? wanted.set(reference.set, new Set()).get(reference.set)!).add(reference.name); }
  const embedded = embeddedSets(document), registered = registeredSources(options.catalogs), added: string[] = [];
  const catalogs: Rec = isRec(document.catalogs) ? { ...document.catalogs } : {};
  const groups = new Map<string, Rec>();
  const groupFor = (origin: string): Rec | undefined => {
    const current = isRec(catalogs.default) ? catalogs.default as Rec : undefined;
    const name = catalogs.default === 'none' || (current && typeof current.source === 'string' && current.source !== origin) ? 'custom' : 'default';
    if (!groups.has(name)) {
      const base: Rec = isRec(catalogs[name]) ? { ...catalogs[name] as Rec } : {};
      if (name === 'default' && base.source === undefined) base.source = origin;
      groups.set(name, { ...base, iconSets: isRec(base.iconSets) ? { ...base.iconSets as Rec } : {} });
    }
    return groups.get(name)!.iconSets as Rec;
  };
  for (const [id, names] of wanted) {
    const own = embedded.get(id), entry = registered.get(id), source = (entry && isRec(entry.set) ? entry.set as IconSetRecord : undefined) ?? (entry ? loadedSet(id, entry.source) : undefined);
    if (!source || !entry) continue;
    const sets = groupFor(entry.source)!;
    const missing = [...names].filter(name => !(own && Object.hasOwn(own.icons, name)) && Object.hasOwn(source.icons, name)).sort();
    if (!missing.length) continue;
    const base = isRec(sets[id]) ? sets[id] as Rec : (({ icons: _icons, keywords: _keywords, licenseText: _text, names: _names, renamed: _renamed, ...rest }) => Object.fromEntries(Object.entries(rest).filter(([key]) => key !== '$schema' && key !== 'id' && !key.startsWith('x-'))))(source as unknown as Rec & IconSetRecord);
    sets[id] = { ...base, icons: { ...(isRec(base.icons) ? base.icons : {}), ...Object.fromEntries(missing.map(name => [name, source.icons[name]])) } };
    added.push(...missing.map(name => `${id}:${name}`));
  }
  if (!added.length) return { document, added };
  return { document: { ...document, catalogs: { ...catalogs, ...Object.fromEntries(groups) } }, added };
}

// ------------------------------------------------------------------------------------------------------------------------------
// Colors

/**
 * The color of an icon's chip or glyph: the slide's primary with a DrawingML luminance transform, or a scheme slot. FR-12: `ref`, a
 * color the author set (a chip's `fill` or `color`, an icon's `color` or a shape's text color): `ref` is the ColorRef as written,
 * which the export writes as the theme color it names where the theme holds it; `base` is that color before the transform, on a tint of it.
 */
export interface IconPaint { hex: string; role: 'primary' | 'bg1' | 'tx1' | 'ref'; satMod?: number; lumMod?: number; lumOff?: number; ref?: unknown; base?: string }
/** LH-14: on a light slide the chip is the primary mixed with 75% white (softTint): at 80% it fell within the noise of the card it stands on in most schemes. */
export const ICON_CHIP_TINT = { lumMod: 25000, lumOff: 75000 } as const;
/** The least contrast of an icon's glyph against its chip (WCAG 1.4.11, graphical objects). */
export const ICON_MIN_CONTRAST = 3;

/**
 * LH-14: the chip and glyph colors of an icon, as Claude Design draws an icon chip. On a light slide: a chip in a light tint of the
 * primary (ICON_CHIP_TINT) with the glyph in the primary; on a dark one the inverse: a primary chip with the glyph in the scheme
 * color that reads best on it (readableSchemeColor). A glyph under ICON_MIN_CONTRAST against its chip takes the text color instead.
 * The export writes the primary as its theme accent with the same transform, so the icon recolors with the theme.
 */
export function iconColors(roles: Pick<ResolvedColorRoles, 'primary' | 'text' | 'background'>, dark: boolean): { chip: IconPaint; glyph: IconPaint } {
  const primary = normalizeHexColor(roles.primary) ?? roles.primary;
  if (dark) {
    const readable = readableSchemeColor(primary, roles as ResolvedColorRoles);
    return { chip: { hex: primary, role: 'primary' }, glyph: { hex: readable.hex, role: readable.slot === 'bg1' ? 'bg1' : 'tx1' } };
  }
  const chip: IconPaint = { ...softTint(primary, ICON_CHIP_TINT.lumOff / 100000), role: 'primary' };
  const glyph: IconPaint = (colorContrast(primary, chip.hex) ?? 0) >= ICON_MIN_CONTRAST ? { hex: primary, role: 'primary' } : { hex: normalizeHexColor(roles.text) ?? roles.text, role: 'tx1' };
  return { chip, glyph };
}

/**
 * FR-12: the look an icon is drawn with, as one level writes it or as the levels resolve: its chip's preset shape (or `none`), the ColorRefs
 * of the chip's fill and of the glyph, and the icon's size in reference pixels. composeSlide merges the levels field by field (chipAt).
 */
export interface IconChipSpec { shape?: string; fill?: unknown; color?: unknown; size?: number }
/**
 * FR-12: a chip value as written (an icon's `chip`): its shape, fill and color, or undefined for anything that is neither an object nor
 * 'none' (the short form of `{ shape: 'none' }`). Fields of the wrong type are left out.
 */
export function iconChipSpec(value: unknown): IconChipSpec | undefined {
  if (value === 'none') return { shape: 'none' };
  if (!isRec(value)) return undefined;
  return { ...(typeof value.shape === 'string' ? { shape: presetOfShape(value.shape) ?? value.shape } : {}), ...(value.fill !== undefined ? { fill: value.fill } : {}), ...(value.color !== undefined ? { color: value.color } : {}) };
}
/**
 * OPF 0.38 (A3): the look one `icon` value writes ({ name, color, size, chip }, or design.icon): its chip's fields, its `size`, and its
 * `color`, which wins over its chip's `color` at the same level. The string form, and anything that is not an object, writes none.
 */
export function iconLookSpec(value: unknown): IconChipSpec | undefined {
  if (!isRec(value)) return undefined;
  const size = typeof value.size === 'number' && Number.isFinite(value.size) && value.size > 0 ? value.size : undefined;
  const look: IconChipSpec = { ...iconChipSpec(value.chip), ...(value.color !== undefined ? { color: value.color } : {}), ...(size !== undefined ? { size } : {}) };
  return Object.keys(look).length ? look : undefined;
}
/** FR-12: the looks of an icon's levels (`icon` values) from the nearest (first) to the farthest, merged field by field: the nearest that sets a field wins. */
export function mergeIconChips(...levels: readonly unknown[]): IconChipSpec | undefined {
  const merged: IconChipSpec = {};
  for (const level of [...levels].reverse()) Object.assign(merged, iconLookSpec(level) ?? {});
  return Object.keys(merged).length ? merged : undefined;
}
/**
 * FR-12: the chip and glyph colors of an icon whose `chip` sets a fill or a glyph color (or no chip, `shape: none`). `base` is the
 * default pair (iconColors); `resolve` turns a ColorRef into a hex color (undefined when it does not resolve); `ground` is the color
 * behind a chipless glyph (the slide's background, or the card or surface it sits on). An author's color is a `ref` paint, which the
 * export writes as the theme color it names. A glyph without its own color takes the primary where it reads ICON_MIN_CONTRAST on its
 * chip (or ground), else the scheme color that reads best there.
 */
export function chipColors(base: { chip: IconPaint; glyph: IconPaint }, chip: IconChipSpec | undefined, roles: Pick<ResolvedColorRoles, 'primary' | 'text' | 'background'>, resolve: (reference: unknown) => string | undefined, ground?: string): { chip: IconPaint; glyph: IconPaint } {
  if (!chip) return base;
  const own = (reference: unknown): IconPaint | undefined => { if (reference === undefined) return undefined; const hex = normalizeHexColor(resolve(reference)); return hex ? { hex, role: 'ref', ref: reference } : undefined; };
  const none = chip.shape === 'none', fill = own(chip.fill), color = own(chip.color);
  const chipPaint = fill ?? base.chip;
  if (color) return { chip: chipPaint, glyph: color };
  if (!fill && !none) return { chip: chipPaint, glyph: base.glyph };
  const backdrop = none ? normalizeHexColor(ground) ?? normalizeHexColor(roles.background) ?? '#FFFFFF' : chipPaint.hex, primary = normalizeHexColor(roles.primary) ?? roles.primary;
  if ((colorContrast(primary, backdrop) ?? 0) >= ICON_MIN_CONTRAST) return { chip: chipPaint, glyph: { hex: primary, role: 'primary' } };
  const readable = readableSchemeColor(backdrop, roles as ResolvedColorRoles);
  return { chip: chipPaint, glyph: { hex: readable.hex, role: readable.slot === 'bg1' ? 'bg1' : 'tx1' } };
}
/** FR-12 #1626: the least contrast of the number or glyph on a ground-aware chip (groundChipColors) against the chip (WCAG 1.4.3, text). */
export const CHIP_TEXT_MIN_CONTRAST = 4.5;
/**
 * FR-12 #1626: the colors of a solid chip whose default fill is the primary (an icon chip drawn solid, a number badge that cannot be soft), measured against the
 * ground it sits on (`ground`: the slide's background color, or the fill of the card it sits in). The default fill is the primary where it
 * reads ICON_MIN_CONTRAST (3:1) against the ground, else the ground's text color (the slide's text, or the scheme's light or dark where it
 * reads better there). The number or glyph is the primary where it reads CHIP_TEXT_MIN_CONTRAST (4.5:1) on the chip, else the scheme
 * color that reads best on the chip (the slide's background or text, the scheme's light or dark). Every default is a scheme role or slot (`resolve('light1')` and `resolve('dark1')` give the scheme's light and
 * dark; without them only the slide's roles are candidates), never a literal; the chip's own `fill` and `color` (a number chip's `color` defaults to its level's `color`) are kept as written, at any contrast. The
 * ground is a color: a picture is not measured, so a chip on a picture without an overlay needs its own fill.
 */
export function groundChipColors(roles: Pick<ResolvedColorRoles, 'primary' | 'text' | 'background'>, ground: string | undefined, chip: IconChipSpec | undefined, resolve: (reference: unknown) => string | undefined): { chip: IconPaint; glyph: IconPaint } {
  const own = (reference: unknown): IconPaint | undefined => { if (reference === undefined) return undefined; const hex = normalizeHexColor(resolve(reference)); return hex ? { hex, role: 'ref', ref: reference } : undefined; };
  const contrast = (a: string, b: string) => colorContrast(a, b) ?? 0;
  // The candidate that reads best on `on`; the earlier one wins a tie, so the slide's own roles come before the scheme's slots.
  const best = (candidates: readonly IconPaint[], on: string) => candidates.reduce((kept, next) => contrast(next.hex, on) > contrast(kept.hex, on) ? next : kept);
  const primary: IconPaint = { hex: normalizeHexColor(roles.primary) ?? roles.primary, role: 'primary' };
  const back = normalizeHexColor(ground) ?? normalizeHexColor(roles.background) ?? '#FFFFFF';
  const background: IconPaint = { hex: normalizeHexColor(roles.background) ?? roles.background, role: 'bg1' }, text: IconPaint = { hex: normalizeHexColor(roles.text) ?? roles.text, role: 'tx1' };
  const scheme = (['light1', 'dark1'] as const).flatMap(slot => { const hex = normalizeHexColor(resolve(slot)); return hex ? [{ hex, role: 'ref' as const, ref: slot }] : []; });
  const fill = own(chip?.fill) ?? (contrast(primary.hex, back) >= ICON_MIN_CONTRAST ? primary : best([text, ...scheme], back));
  const color = own(chip?.color);
  if (color) return { chip: fill, glyph: color };
  if (contrast(primary.hex, fill.hex) >= CHIP_TEXT_MIN_CONTRAST) return { chip: fill, glyph: primary };
  return { chip: fill, glyph: best([background, text, ...scheme], fill.hex) };
}
/** #1698: the least contrast of a number badge's pale tint against a light ground, and of its tone against a dark one. */
const BADGE_TINT_MIN = 1.2, BADGE_TONE_MIN = 1.9;
/** #1698: the contrast against a dark ground that a number badge's tone aims for: it stands off the ground without shining. */
const BADGE_TONE_TARGET = 2.4;
/** #1698: the relative luminance above which a ground is light: it takes a pale tint (black reads 9:1 on it, white 2.3:1). */
const BADGE_LIGHT_GROUND = 0.4;
/** #1698: the most a badge's tint or tone is saturated (HSL): a vivid primary's would glow (a deep green's is neon mint). */
const BADGE_TINT_SATURATION = 0.45, BADGE_TONE_SATURATION = 0.55;
/**
 * #1698: the default colors of a number badge (`numbering[].chip` without a `fill`), soft and matched to the ground it sits on (`ground`: the
 * slide's background, or the fill of the card, group or region behind the list). On a light ground: a pale tint of the primary with the
 * number in the primary, darkened where it does not read 4.5:1. On a dark one: the primary lightened or darkened to a tone a little
 * lighter than the ground, with a light number; where no such tone holds a readable number (a ground of middle lightness), the pale tint. Where neither stands off the ground, the solid badge (groundChipColors). A tint or tone is the primary with a luminance
 * and saturation transform, so it recolors with the theme; a vivid primary's is muted. The chip's own `fill` is kept as written and its own `color` too: where that color does not
 * read on the soft fill, the badge is the solid one.
 */
export function numberBadgeColors(roles: Pick<ResolvedColorRoles, 'primary' | 'text' | 'background'>, ground: string | undefined, chip: IconChipSpec | undefined, resolve: (reference: unknown) => string | undefined): { chip: IconPaint; glyph: IconPaint } {
  const solid = groundChipColors(roles, ground, chip, resolve);
  if (chip?.fill !== undefined && solid.chip.role === 'ref') return solid;
  const contrast = (a: string, b: string) => colorContrast(a, b) ?? 0;
  const primary = normalizeHexColor(roles.primary) ?? roles.primary;
  const back = normalizeHexColor(ground) ?? normalizeHexColor(roles.background) ?? '#FFFFFF';
  const own = chip?.color !== undefined && solid.glyph.role === 'ref' ? solid.glyph : undefined;
  const reads = (glyph: IconPaint, fill: IconPaint) => contrast(glyph.hex, fill.hex) >= CHIP_TEXT_MIN_CONTRAST;
  /** The primary at `mod` percent of its luminance plus `off` percent, no more saturated than `cap`. */
  const shade = (mod: number, off = 0, cap = 1): IconPaint => {
    const saturation = hexSaturation(primary) ?? 0;
    const transforms = { ...(saturation > cap ? { satMod: Math.round(100 * cap / saturation) * 1000 } : {}), ...(mod !== 100 ? { lumMod: mod * 1000 } : {}), ...(off ? { lumOff: off * 1000 } : {}) };
    return { hex: Object.keys(transforms).length ? applyHslTransforms(primary, transforms) : primary, role: 'primary', ...transforms };
  };
  const slots: IconPaint[] = [{ hex: normalizeHexColor(roles.background) ?? roles.background, role: 'bg1' }, { hex: normalizeHexColor(roles.text) ?? roles.text, role: 'tx1' },
    ...(['light1', 'dark1'] as const).flatMap(slot => { const hex = normalizeHexColor(resolve(slot)); return hex ? [{ hex, role: 'ref' as const, ref: slot }] : []; })];
  const best = (fill: IconPaint) => slots.reduce((kept, next) => contrast(next.hex, fill.hex) > contrast(kept.hex, fill.hex) ? next : kept);
  const tint = (least: number) => {
    for (const off of [80, 75, 70, 65, 60, 50, 40]) {
      const fill = shade(100 - off, off, BADGE_TINT_SATURATION);
      if (contrast(fill.hex, back) < least) continue;
      const glyph = own ?? [shade(100), shade(75), shade(50)].find(ink => reads(ink, fill)) ?? best(fill);
      if (reads(glyph, fill)) return { chip: fill, glyph };
    }
    return undefined;
  };
  // Contrast with black is (luminance + .05) / .05.
  if (contrast(back, '#000000') >= (BADGE_LIGHT_GROUND + .05) / .05) return tint(BADGE_TINT_MIN) ?? solid;
  const tones = [100, 90, 80, 70, 60, 50, 40, 30].map(mod => shade(mod, 0, BADGE_TONE_SATURATION)).concat([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map(off => shade(100 - off, off, BADGE_TONE_SATURATION)));
  const lighter = (a: string, b: string) => contrast(a, '#000000') > contrast(b, '#000000');
  const tone = tones.map(fill => ({ chip: fill, glyph: own ?? best(fill), off: Math.abs(contrast(fill.hex, back) - BADGE_TONE_TARGET) }))
    .filter(pair => lighter(pair.chip.hex, back) && lighter(pair.glyph.hex, pair.chip.hex) && contrast(pair.chip.hex, back) >= BADGE_TONE_MIN && reads(pair.glyph, pair.chip))
    .reduce<{ chip: IconPaint; glyph: IconPaint; off: number } | undefined>((kept, next) => kept && kept.off <= next.off ? kept : next, undefined);
  return tone ? { chip: tone.chip, glyph: tone.glyph } : tint(BADGE_TINT_MIN) ?? solid;
}
/**
 * FR-16: the color of a slide's heading mark (`slide.icon`), drawn with no chip: the primary where it reads ICON_MIN_CONTRAST against the
 * background, else the text color. The export names it by its theme slot as it does a glyph's.
 */
export function markColor(roles: Pick<ResolvedColorRoles, 'primary' | 'text' | 'background'>): IconPaint {
  const primary = normalizeHexColor(roles.primary) ?? roles.primary;
  return (colorContrast(primary, roles.background) ?? 0) >= ICON_MIN_CONTRAST ? { hex: primary, role: 'primary' } : { hex: normalizeHexColor(roles.text) ?? roles.text, role: 'tx1' };
}
