/**
 * Shape blocks (shapes SH-02): a block that draws a DrawingML preset (`shape: "chevron"`) or a custom outline (`shape: { path }`), with a fill,
 * a stroke, a theme style and optional text inside its text rectangle. Core resolves everything both engines draw from: the frame,
 * the evaluated geometry (SH-01's `presetGeometry`, in slide coordinates), the effective fill and stroke (the author's, else the
 * style's), the text rectangle with its insets, and the effects to hand to SH-03. Engines resolve the ColorRefs and draw: the
 * preview the paths as SVG, the PPTX export a native `p:sp` with `a:prstGeom` (or `a:custGeom`), `a:ln` and `p:style`.
 *
 * The same stroke vocabulary is a picture's line (`stroke` on an image block, renamed from `border`), and the preset masks of
 * image blocks come from the same geometry (`presetMask`).
 *
 * Everything here reads a block through blockSettings: one flat record, `shape` a DrawingML preset.
 */
import { colorContrast } from './color.js';
import type { CustomPathInput, ShapeAdjustment, ShapeGeometry, ShapePath, ShapePathFill } from './shape-geometry.js';
import { loadShapeGeometry, shapeGeometry } from '#shape-engine';
import { blockSettings, presetOfShape, shapeNameOf } from './block-settings.js';
import { TEXT_CURVES, type ComposedTextCurve, type TextCurve } from './text-curve.js';
import { PRESET_NAMES } from './generated/preset-names.js';
import { resolveReference, type CatalogOptions } from './catalog-refs.js';
import { resolveDesignRecords } from './design-records.js';

/** The 187 DrawingML preset names (ECMA-376 ST_ShapeType), without loading their geometry. */
export const SHAPE_PRESETS: readonly string[] = PRESET_NAMES;
const PRESET_SET: ReadonlySet<string> = new Set(PRESET_NAMES);
/** Whether `name` is one of the 187 preset names. */
export const isPresetShape = (name: unknown): name is string => typeof name === 'string' && PRESET_SET.has(name);

/**
 * The four picture masks core draws without SH-01's preset geometry (FA-22's masks, the ECMA-376 formulas of rect, roundRect, ellipse
 * and hexagon), so a deck whose pictures use only these never loads the geometry in a browser. Every other preset, and every shape
 * block, needs the geometry: `ensureShapes` loads it where it is lazy.
 */
export const BUILT_IN_MASKS: readonly string[] = Object.freeze(['rect', 'roundRect', 'ellipse', 'hexagon']);
const BUILT_IN = new Set(BUILT_IN_MASKS);
const builtInAdjustments = (preset: string, width: number, height: number): Record<string, ShapeAdjustment> => {
  const ss = Math.min(width, height);
  if (preset === 'roundRect') return { adj: { default: 0.16667, min: 0, max: 0.5, unit: 'fraction' } };
  if (preset === 'hexagon') return { adj: { default: 0.25, min: 0, max: Math.round(0.5 * width / Math.max(ss, 1e-9) * 1e5) / 1e5, unit: 'fraction' }, vf: { default: 1.1547, min: null, max: null, unit: 'fraction' } };
  return {};
};
/** Whether a written `shape` (a name or { name, adjust }) is an outline core does not draw by itself. */
const beyondBuiltIn = (shape: unknown): boolean => { const name = typeof shape === 'string' ? shape : record(shape).name; return name !== undefined && !BUILT_IN.has(presetOfShape(name) ?? 'rect'); };
/** The adjust values of a preset (built-in masks without the geometry); undefined while the geometry is still loading. */
function adjustmentsOf(preset: string, width = 100, height = 100): Record<string, ShapeAdjustment> | undefined {
  if (BUILT_IN.has(preset)) return builtInAdjustments(preset, width, height);
  return shapeGeometry()?.presetAdjustments(preset, width, height);
}

/** Whether a card or surface style has a bar along an edge (`bar`, not `none`). */
const hasBar = (style: unknown): boolean => { const bar = record(style).bar; return bar !== undefined && bar !== null && bar !== 'none'; };

/**
 * SH-02: what a deck needs loaded before it composes in a browser or an edge runtime: `['shapes']` when it has a shape block or a
 * picture masked by a preset beyond the four built-in masks, or a tag chip of such a preset (OPF 0.38), and the preset geometry is not loaded,
 * else nothing. Node, Bun and Deno
 * load the geometry with core, so this is always empty there. With `diagrams` (SH-07: a PPTX export with `diagrams: "shapes"`, which fits
 * a diagram's node outlines to presets and reads their connection sites), a diagram needs the geometry too. Pass `catalogs` as to the composing call, so a theme or a layout that draws such outlines (a card bar, a decoration) counts.
 */
export function shapesPending(input: unknown, options: { diagrams?: boolean } & CatalogOptions = {}): string[] {
  if (shapeGeometry()) return [];
  const needs = (value: unknown, depth: number): boolean => {
    if (depth > 64 || value === null || typeof value !== 'object') return false;
    if (Array.isArray(value)) return value.some((item) => needs(item, depth + 1));
    const node = value as Rec;
    // A picture ({ src, ... }) needs it for a mask beyond the built-in ones, and for a sketched line (stroke.sketch), which the engine computes.
    if (node.src !== undefined) return beyondBuiltIn(node.shape) || typeof record(node.stroke).sketch === 'string';
    if (node.image === undefined && !Array.isArray(node.blocks) && (node.shape !== undefined || node.path !== undefined || node.type === 'shape')) return true;
    // SH-04: a connector's route is a connector preset evaluated by the engine, and its ends' sites come from the geometry.
    if (node.connector !== undefined) return true;
    if (options.diagrams && node.diagram !== undefined) return true;
    if (hasBar(node.surface)) return true;
    return Object.entries(node).some(([key, item]) => key !== 'extensions' && needs(item, depth + 1));
  };
  // OPF 0.38 (F5): a tag chip (design.tag.chip) with a preset beyond the built-in masks. opf#1960: the same for a card and an icon chip; a
  // card's bar (a line along one edge, cut to the corner) and a decoration are outlines the engine evaluates.
  const designNeeds = (value: unknown): boolean => {
    const design = record(value), card = record(design.card);
    return beyondBuiltIn(record(record(design.tag).chip).shape) || beyondBuiltIn(record(record(design.icon).chip).shape) || beyondBuiltIn(card.shape)
      || hasBar(card) || record(card.fill).gradient !== undefined || typeof record(card.stroke).sketch === 'string' || needs(design.decoration, 0);
  };
  const recordNeeds = (value: unknown): boolean => designNeeds(record(value).design) || needs(record(value).regions, 0);
  const deck = record(input), slides = Array.isArray(deck.slides) ? deck.slides : [];
  const embedded = Object.values(record(deck.catalogs)).flatMap((group) => [...Object.values(record(record(group).themes)), ...Object.values(record(record(group).layouts))]);
  if (designNeeds(deck.design) || slides.some((slide) => designNeeds(record(slide).design)) || embedded.some(recordNeeds) || needs(slides, 0)) return ['shapes'];
  // The theme and the layouts the slides name, from the catalogs of the call (the engine's own theme needs none of these).
  const catalogs = { catalogs: options.catalogs }, layouts = new Set(slides.map((slide) => record(slide).layout).filter((name): name is string => typeof name === 'string'));
  try {
    if (slides.some((slide, index) => (index === 0 || record(record(slide).design).theme !== undefined) && designNeeds(resolveDesignRecords(input, index, catalogs).theme.design))) return ['shapes'];
    if ([...layouts].some((name) => recordNeeds(resolveReference(input, 'layouts', name, catalogs)?.record))) return ['shapes'];
  } catch { /* a reference or a catalog that cannot be read is reported where the deck is composed */ }
  return [];
}

/** SH-02: load the preset geometry when the deck needs it (shapesPending); returns what it loaded. Await it before composing in a browser. */
export async function ensureShapes(input: unknown, options: { diagrams?: boolean } & CatalogOptions = {}): Promise<string[]> {
  const pending = shapesPending(input, options);
  if (pending.length) await loadShapeGeometry();
  return pending;
}

interface Box { x: number; y: number; width: number; height: number }
type Rec = Record<string, any>;
const record = (value: unknown): Rec => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Rec : {};
const finite = (value: unknown, min: number, max: number): number | undefined => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : undefined;
const round = (value: number) => Math.round(value * 1e6) / 1e6 || 0;

/** The theme shape styles (`style`), as PowerPoint's shape style gallery. */
export const SHAPE_STYLES = ['none', 'subtle', 'moderate', 'intense'] as const;
export type ShapeStyleName = typeof SHAPE_STYLES[number];
/** The style a shape takes when it names none: PowerPoint's default shape style, a solid accent fill with a darker line. */
export const DEFAULT_SHAPE_STYLE: ShapeStyleName = 'moderate';
/** The six effect keys (SH-03 draws them). */
export const SHAPE_EFFECT_KEYS = ['shadow', 'innerShadow', 'glow', 'softEdge', 'reflection', 'blur'] as const;
/** FR-17: the logical alignment of a shape's text from its `align` (start is the left in a left-to-right deck: composition's `left`); a shape's text is centered by default. */
export const shapeTextAlignment = (host: Rec): 'left' | 'center' | 'right' => host.align === 'start' ? 'left' : host.align === 'end' ? 'right' : 'center';
/** A line's default width on a shape: 1 point, PowerPoint's default line, in reference pixels. */
export const SHAPE_STROKE_WIDTH = 4 / 3;
/** A picture's line width when its stroke names none. */
export const PICTURE_STROKE_WIDTH = 2;
/** PowerPoint's default text insets (0.1 inch left and right, 0.05 inch top and bottom), in reference pixels. */
export const SHAPE_PADDING = { top: 4.8, right: 9.6, bottom: 4.8, left: 9.6 } as const;
/** The frame aspect of a preset when the block sets no `aspectRatio`: its natural proportions in PowerPoint's shape gallery. */
export const SHAPE_DEFAULT_ASPECT = 1.5;

const CIRCLE_SHAPE_GRADIENT_PRESETS: readonly string[] = [
  'bentArrow', 'bentUpArrow', 'blockArc', 'bracePair', 'chevron', 'circularArrow', 'cloudCallout', 'cornerTabs', 'curvedDownArrow',
  'curvedLeftArrow', 'curvedRightArrow', 'curvedUpArrow', 'donut', 'doubleWave', 'downArrow', 'downArrowCallout', 'ellipseRibbon',
  'ellipseRibbon2', 'flowChartDisplay', 'flowChartDocument', 'flowChartMagneticDisk', 'flowChartMultidocument', 'flowChartPunchedTape',
  'funnel', 'horizontalScroll', 'leftArrow', 'leftArrowCallout', 'leftBrace', 'leftCircularArrow', 'leftRightArrow',
  'leftRightArrowCallout', 'leftRightCircularArrow', 'leftRightRibbon', 'leftRightUpArrow', 'leftUpArrow', 'lightningBolt', 'mathDivide',
  'mathNotEqual', 'moon', 'noSmoking', 'notchedRightArrow', 'plaqueTabs', 'quadArrow', 'quadArrowCallout', 'ribbon', 'ribbon2',
  'rightArrow', 'rightArrowCallout', 'rightBrace', 'smileyFace', 'squareTabs', 'stripedRightArrow', 'sun', 'swooshArrow', 'upArrow',
  'upArrowCallout', 'upDownArrow', 'upDownArrowCallout', 'uturnArrow', 'verticalScroll', 'wave', 'wedgeEllipseCallout', 'wedgeRectCallout',
  'wedgeRoundRectCallout',
];
const SQUARE = /^(ellipse|triangle|diamond|pentagon|hexagon|heptagon|octagon|decagon|dodecagon|star\d+|pie|pieWedge|blockArc|donut|noSmoking|heart|sun|smileyFace|irregularSeal[12]|gear[69]|plus|math\w+|chart(X|Star|Plus)|flowChart(Connector|SummingJunction|Or|Sort|Collate|Extract|Merge|OfflineStorage|Decision)|cube|frame|chord|arc|(left|leftRight)?[cC]ircularArrow|quadArrow|quadArrowCallout|leftRightUpArrow|cloud|teardrop|actionButton\w+|foldedCorner|bevel|corner|halfFrame|diagStripe|lightningBolt|funnel|(square|corner|plaque)Tabs|rtTriangle|bentUpArrow|leftUpArrow|uturnArrow|bentArrow|moon)$/;
const WIDE = /^(rightArrow|leftArrow|leftRightArrow|notchedRightArrow|stripedRightArrow|homePlate|chevron|ribbon2?|ellipseRibbon2?|leftRightRibbon|horizontalScroll|wave|doubleWave|flowChartTerminator|flowChartPunchedTape|line|lineInv|straightConnector1|bentConnector[2-5]|curvedConnector[2-5]|leftRightArrowCallout|swooshArrow|curved(Up|Down)Arrow|bracketPair|bracePair)$/;
const TALL = /^(upArrow|downArrow|upDownArrow|verticalScroll|leftBrace|rightBrace|leftBracket|rightBracket|curved(Right|Left)Arrow|upDownArrowCallout|can)$/;
/**
 * The presets whose `shape` path gradient PowerPoint 365 draws as its `circle` gradient, not along the outline (measured: a deck of all
 * 187 presets with a shape gradient exported by PowerPoint and compared with both drawings; scripts in the SH-02 evidence). A custom path's
 * shape gradient is a circle too.
 */
export const CIRCLE_SHAPE_GRADIENTS: ReadonlySet<string> = new Set<string>(CIRCLE_SHAPE_GRADIENT_PRESETS);
/**
 * The presets whose `shape` gradient PowerPoint 365 lays along the outline of all their filled paths together (the action buttons, bevel
 * and cube: each face or icon part shaded by the whole shape's contours), not along each path's own outline (measured as above).
 */
export const UNION_SHAPE_GRADIENTS: ReadonlySet<string> = new Set<string>([
  'actionButtonBackPrevious', 'actionButtonBeginning', 'actionButtonDocument', 'actionButtonEnd', 'actionButtonForwardNext', 'actionButtonHelp',
  'actionButtonHome', 'actionButtonInformation', 'actionButtonMovie', 'actionButtonReturn', 'actionButtonSound', 'bevel', 'cube',
]);
/** The bounds of points, rounded. */
function boundsOf(points: [number, number][]): Box | undefined {
  if (!points.length) return undefined;
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x: round(x), y: round(y), width: round(Math.max(...xs) - x), height: round(Math.max(...ys) - y) };
}

/** The default frame aspect (width / height) of a shape, by its name in the format or its DrawingML preset: 1 for the round and regular shapes, 2 for horizontal arrows and bands, 0.5 for vertical ones, 1.5 otherwise. */
export function presetAspect(name: string | undefined): number {
  if (!name) return 1;
  const preset = presetOfShape(name) ?? name;
  return SQUARE.test(preset) ? 1 : WIDE.test(preset) ? 2 : TALL.test(preset) ? 0.5 : SHAPE_DEFAULT_ASPECT;
}

/** Whether a payload is a shape block: it has a `shape` and no `image`, and is no group. Also true of its blockSettings. */
export function isShapeBlock(host: unknown): boolean {
  const value = record(host);
  if (Array.isArray(value.blocks) || value.image !== undefined) return false;
  return value.type === 'shape' || value.shape !== undefined || value.path !== undefined;
}

/** SVG path data (absolute commands, as SH-01 writes them) moved by dx, dy. Arc radii and flags stay; only points move. */
export function translatePathData(d: string, dx: number, dy: number): string {
  if (!dx && !dy) return d;
  const tokens = d.match(/[MLHVCSQTAZmlhvcsqtaz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out: string[] = [];
  let command = '', index = 0;
  const n = (value: number) => String(Math.round(value * 1000) / 1000);
  for (const token of tokens) {
    if (/^[A-Za-z]$/.test(token)) { command = token; index = 0; out.push(token); continue; }
    const value = Number(token);
    let moved = value;
    if (command === 'H') moved = value + dx;
    else if (command === 'V') moved = value + dy;
    else if (command === 'A') { const at = index % 7; moved = at === 5 ? value + dx : at === 6 ? value + dy : value; }
    else if ('MLCSQT'.includes(command)) moved = index % 2 === 0 ? value + dx : value + dy;
    out.push(n(moved));
    index++;
  }
  return out.join(' ');
}

/** A frame mask or a shape's outline as one SVG path in slide coordinates: the preset's paths that take the fill, joined. */
export interface ShapeOutline {
  /** The DrawingML preset (an image mask names one, or `custom` for an outline no preset draws: edgeSquaredMask). */
  preset: string;
  /** DrawingML avLst guide values (1/100000 and 60000ths), for `a:prstGeom/a:avLst`. */
  adjust: Record<string, number>;
  /** The filled outline in slide coordinates. */
  path: string;
}

/**
 * An image frame's mask (FA-22, SH-02): `preset` (default rect) with the block's `adjust` (OPF units) at `box`, the DrawingML values
 * for export and the outline the preview clips to, from SH-01's preset geometry. An unknown preset is a rectangle.
 */
export function presetMask(preset: unknown, box: Box, adjust?: Record<string, number>): ShapeOutline & { kind: string } {
  const requested = isPresetShape(preset) ? preset : 'rect';
  const engine = shapeGeometry();
  // A mask beyond the built-in four is drawn as a rectangle until the geometry has loaded (ensureShapes).
  const name = BUILT_IN.has(requested) || engine ? requested : 'rect';
  const own = validAdjust(name, adjust, box.width, box.height);
  if (BUILT_IN.has(name)) return builtInMask(name, box, own);
  const geometry = engine!.presetGeometry(name, Math.max(box.width, 1e-6), Math.max(box.height, 1e-6), own);
  const filled = geometry.paths.filter(path => path.fill !== 'none');
  const path = (filled.length ? filled : geometry.paths).map(entry => translatePathData(entry.d, box.x, box.y)).join(' ');
  return { kind: name, preset: name, adjust: engine!.adjustToDrawingML(name, own), path };
}

const pathNumber = (value: number) => String(round(value));
/**
 * E7: a picture's roundRect mask at `box` with the corners squared on every side of the frame that reaches the edge of `canvas` (within
 * half a pixel), so a bled picture is square where it bleeds and keeps its rounded corners inside the slide. The rounded corners left
 * take a preset when one draws them (round2SameRect for the top or the bottom pair, rect for none); any other set is `custom`, which
 * the export writes as a:custGeom of `path`. Any other mask, a frame inside the slide, or no canvas returns `mask`.
 */
export function edgeSquaredMask(mask: ShapeOutline & { kind: string }, box: Box, canvas?: { width: number; height: number }): ShapeOutline & { kind: string } {
  const adj = mask.adjust.adj ?? 0, radius = Math.min(box.width, box.height) * adj / 100000;
  if (!canvas || mask.preset !== 'roundRect' || !(radius > 0)) return mask;
  const near = 0.5, { x, y, width: w, height: h } = box, r = x + w, b = y + h, n = pathNumber;
  const left = x <= near, top = y <= near, right = r >= canvas.width - near, bottom = b >= canvas.height - near;
  if (!left && !top && !right && !bottom) return mask;
  const tl = !top && !left, tr = !top && !right, br = !bottom && !right, bl = !bottom && !left, arc = (ex: number, ey: number) => `A${n(radius)} ${n(radius)} 0 0 1 ${n(ex)} ${n(ey)}`;
  // Absolute M, L and A only, the commands the export's custom geometry reads.
  const to = (px: number, py: number) => `L${n(px)} ${n(py)}`;
  const path = `M${n(x)} ${n(tl ? y + radius : y)}${tl ? arc(x + radius, y) : ''}${to(tr ? r - radius : r, y)}${tr ? arc(r, y + radius) : ''}${to(r, br ? b - radius : b)}${br ? arc(r - radius, b) : ''}${to(bl ? x + radius : x, b)}${bl ? arc(x, b - radius) : ''}Z`;
  const preset = !tl && !tr && !br && !bl ? 'rect' : tl && tr && !br && !bl ? 'round2SameRect' : !tl && !tr && br && bl ? 'round2SameRect' : 'custom';
  const adjust: Record<string, number> = preset === 'round2SameRect' ? (tl ? { adj1: adj, adj2: 0 } : { adj1: 0, adj2: adj }) : {};
  return { kind: preset, preset, adjust, path };
}
/**
 * The four built-in masks (FA-22): the ECMA-376 formulas of rect, roundRect (circular corners of adj times the shorter side), ellipse and
 * hexagon (adj and vf), with their DrawingML guide values: roundRect and hexagon write every guide, as PowerPoint and 0.14 do.
 */
function builtInMask(preset: string, box: Box, adjust: Record<string, number>): ShapeOutline & { kind: string } {
  const { x, y, width: w, height: h } = box, r = x + w, b = y + h, ss = Math.min(w, h), n = pathNumber;
  const rect = `M${n(x)} ${n(y)}H${n(r)}V${n(b)}H${n(x)}Z`;
  if (preset === 'roundRect') {
    const adj = Math.round(Math.min(0.5, Math.max(0, adjust.adj ?? 1 / 6)) * 100000), radius = ss * adj / 100000;
    const path = radius <= 0 ? rect : `M${n(x)} ${n(y + radius)}A${n(radius)} ${n(radius)} 0 0 1 ${n(x + radius)} ${n(y)}H${n(r - radius)}A${n(radius)} ${n(radius)} 0 0 1 ${n(r)} ${n(y + radius)}V${n(b - radius)}A${n(radius)} ${n(radius)} 0 0 1 ${n(r - radius)} ${n(b)}H${n(x + radius)}A${n(radius)} ${n(radius)} 0 0 1 ${n(x)} ${n(b - radius)}Z`;
    return { kind: preset, preset, adjust: { adj }, path };
  }
  if (preset === 'ellipse') {
    const cy = y + h / 2;
    return { kind: preset, preset, adjust: {}, path: `M${n(x)} ${n(cy)}A${n(w / 2)} ${n(h / 2)} 0 1 1 ${n(r)} ${n(cy)}A${n(w / 2)} ${n(h / 2)} 0 1 1 ${n(x)} ${n(cy)}Z` };
  }
  if (preset === 'hexagon') {
    const adj = Math.round((adjust.adj ?? 0.25) * 100000), vf = Math.round((adjust.vf ?? 1.1547) * 100000), a = Math.min(Math.max(adj, 0), 50000 * w / Math.max(ss, 1e-9));
    const x1 = ss * a / 100000, x2 = r - x1, vc = y + h / 2, dy1 = h / 2 * vf / 100000 * Math.sin(Math.PI / 3);
    return { kind: preset, preset, adjust: { adj, vf }, path: `M${n(x)} ${n(vc)}L${n(x + x1)} ${n(vc - dy1)}L${n(x2)} ${n(vc - dy1)}L${n(r)} ${n(vc)}L${n(x2)} ${n(vc + dy1)}L${n(x + x1)} ${n(vc + dy1)}Z` };
  }
  return { kind: 'rect', preset: 'rect', adjust: {}, path: rect };
}

/** The block's adjust values the preset has and that lie in range (out-of-range and unknown names are findings; the default is drawn). */
export function validAdjust(preset: string, adjust: unknown, width = 100, height = 100): Record<string, number> {
  const known = adjustmentsOf(preset, Math.max(width, 1e-6), Math.max(height, 1e-6)) ?? {}, out: Record<string, number> = {};
  for (const [name, value] of Object.entries(record(adjust))) {
    const spec = known[name];
    if (!spec || typeof value !== 'number' || !Number.isFinite(value)) continue;
    if ((spec.min !== null && value < spec.min - 1e-9) || (spec.max !== null && value > spec.max + 1e-9)) continue;
    out[name] = value;
  }
  return out;
}

/**
 * A custom `path` without a `viewBox` is drawn in a 0 to 1 box. Its extent (width or height of the points, control points included)
 * above this many boxes means the path was written on another grid (0 to 100, or an icon's 0 to 24); a path that overshoots the box
 * by less (a bulge, an arrow tip outside the frame) is not reported.
 */
export const PATH_UNITS_EXTENT = 3;
const PATH_ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/**
 * The extent of SVG path data in its own units: the end points and control points of every segment (an arc's end point only), or
 * undefined when the data does not parse. It reads the path itself, not the geometry engine, because validation runs where the
 * engine is still loading (a browser before `ensureShapes`).
 */
export function pathExtent(data: string): { width: number; height: number } | undefined {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, x = 0, y = 0, startX = 0, startY = 0;
  const point = (px: number, py: number) => { minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py); };
  for (const [, command, rest] of data.matchAll(/([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g)) {
    const upper = command!.toUpperCase(), relative = command !== upper, arity = PATH_ARITY[upper]!;
    if (arity === 0) { x = startX; y = startY; continue; }
    const numbers = (rest!.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(Number);
    if (numbers.length === 0 || numbers.length % arity !== 0 || !numbers.every(Number.isFinite)) return undefined;
    for (let index = 0; index < numbers.length; index += arity) {
      const n = numbers.slice(index, index + arity), ox = relative ? x : 0, oy = relative ? y : 0;
      if (upper === 'H') x = n[0]! + ox;
      else if (upper === 'V') y = n[0]! + oy;
      else {
        for (let k = 0; k + 1 < arity && upper !== 'A'; k += 2) point(n[k]! + ox, n[k + 1]! + oy);
        x = n[arity - 2]! + ox;
        y = n[arity - 1]! + oy;
      }
      if (upper === 'M') { startX = x; startY = y; }
      point(x, y);
    }
  }
  return Number.isFinite(minX) ? { width: maxX - minX, height: maxY - minY } : undefined;
}

/** A validation issue of a shape or image block's `shape`/`adjust` (schema-check reports them). */
export interface ShapeIssue { path: string; code: 'shape-adjust-unknown' | 'shape-adjust-range' | 'shape-link-hidden' | 'shape-path-units'; message: string; params: Record<string, unknown> }
/**
 * The findings of one block's preset and adjust values, and of a link on a hidden shape: an adjust name the preset does not have, a
 * value outside the preset's range (checked at the default square size; a range that depends on the size is checked there too), and
 * `link` with `hidden: true`. `host` is a block or an overlay entry as written; `at` builds a JSON Pointer under it. `owner` says where a
 * frame that is no block (a surface, a card, a connector) keeps its `adjust`.
 */
export function shapeIssues(host: unknown, at: (...keys: string[]) => string, owner?: readonly string[]): ShapeIssue[] {
  const value = blockSettings(host), issues: ShapeIssue[] = [];
  const inside = owner ?? (value.image !== undefined ? ['image', 'shape'] : ['shape']);
  const preset = typeof value.shape === 'string' ? value.shape : value.image !== undefined ? 'rect' : undefined;
  const adjust = record(value.adjust);
  if (Object.keys(adjust).length) {
    if (value.path !== undefined && value.shape === undefined) {
      for (const name of Object.keys(adjust)) issues.push({ path: at(...inside, 'adjust', name), code: 'shape-adjust-unknown', message: `adjust '${name}' has no effect on a custom path; adjust values belong to presets`, params: { name, shape: 'path', known: [] } });
    } else if (preset && isPresetShape(preset) && adjustmentsOf(preset)) {
      // While the geometry is loading (a browser before ensureShapes), a preset's adjust values are not checked: no finding either way.
      const known = adjustmentsOf(preset)!;
      for (const [name, number] of Object.entries(adjust)) {
        const spec = known[name];
        if (!spec) { issues.push({ path: at(...inside, 'adjust', name), code: 'shape-adjust-unknown', message: `${shapeNameOf(preset)} has no adjust value '${name}'${Object.keys(known).length ? `; it has ${Object.keys(known).join(', ')}` : '; it has none'}`, params: { name, shape: shapeNameOf(preset), known: Object.keys(known) } }); continue; }
        if (typeof number !== 'number') continue;
        if ((spec.min !== null && number < spec.min - 1e-9) || (spec.max !== null && number > spec.max + 1e-9))
          issues.push({ path: at(...inside, 'adjust', name), code: 'shape-adjust-range', message: `${shapeNameOf(preset)} adjust '${name}' is ${number}, outside ${spec.min ?? '-∞'} to ${spec.max ?? '∞'} (${spec.unit === 'degrees' ? 'degrees' : 'a fraction'}); the default ${spec.default} is drawn`, params: { name, shape: shapeNameOf(preset), value: number, min: spec.min, max: spec.max, default: spec.default, unit: spec.unit } });
      }
    }
  }
  if (value.path !== undefined && value.shape === undefined && (typeof value.path === 'string' || (typeof value.path === 'object' && value.path !== null && record(value.path).viewBox === undefined))) {
    const extent = pathExtent(typeof value.path === 'string' ? value.path : String(record(value.path).d));
    const width = extent?.width ?? 0, height = extent?.height ?? 0;
    if (extent && Math.max(width, height) > PATH_UNITS_EXTENT)
      issues.push({ path: at(...inside, 'path'), code: 'shape-path-units', message: `the path spans ${Number(width.toPrecision(3))} by ${Number(height.toPrecision(3))} units, but a path without a viewBox is drawn in a 0 to 1 box`, params: { width, height, limit: PATH_UNITS_EXTENT } });
  }
  if (value.hidden === true && typeof value.link === 'string') issues.push({ path: at(...inside, 'link'), code: 'shape-link-hidden', message: 'a hidden shape is not drawn, so its link cannot be clicked', params: {} });
  return issues;
}

// --- fill, stroke and style ------------------------------------------------------------------------------------------

export interface ComposedGradientStop { color: unknown; position: number }
export interface ComposedGradient { type: 'linear' | 'radial' | 'rectangle' | 'shape'; angle: number; stops: ComposedGradientStop[] }
/** A resolved fill; ColorRefs stay as authored (engines resolve them). `opacity` multiplies the colors' own alpha. */
export type ComposedFill =
  | { type: 'none' }
  | { type: 'solid'; color: unknown; opacity?: number }
  | { type: 'gradient'; gradient: ComposedGradient; opacity?: number }
  | { type: 'pattern'; preset: string; foreground?: unknown; background?: unknown; opacity?: number };
export interface ComposedArrowhead { type: 'triangle' | 'stealth' | 'diamond' | 'oval' | 'arrow'; width: 'small' | 'medium' | 'large'; length: 'small' | 'medium' | 'large' }
export interface ComposedStroke {
  /** ColorRef as authored; absent means the engine's neutral line color (a picture with no color). */
  color?: unknown;
  gradient?: ComposedGradient;
  /** Reference pixels, scaled to the canvas. */
  width: number;
  /** A DrawingML preset dash, or dash and gap lengths in stroke widths. */
  dash: string | number[];
  cap: 'flat' | 'round' | 'square';
  join: 'miter' | 'round' | 'bevel';
  miterLimit: number;
  compound: 'single' | 'double' | 'thickThin' | 'thinThick' | 'triple';
  align: 'center' | 'inside';
  start?: ComposedArrowhead;
  end?: ComposedArrowhead;
  sketch?: 'curved' | 'freehand' | 'scribble';
  /**
   * With `sketch`: the sketch both engines draw instead of the outline (shape-sketch.ts), with PowerPoint's seed (`sd`). One entry per
   * outline path (a shape's paths in order; a picture's mask), path data in slide pixels: `lines`, what the line strokes (null for a path
   * without a line), and `fills`, the sketched outline a stroked path's fill fills (null: the path itself).
   */
  sketched?: { seed: number; lines: (string | null)[]; fills: (string | null)[] };
}

const DASHES = new Set(['solid', 'dot', 'dash', 'longDash', 'dashDot', 'longDashDot', 'longDashDotDot', 'sysDot', 'sysDash', 'sysDashDot', 'sysDashDotDot']);
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed as readonly unknown[]).includes(value) ? value as T : fallback;

/** A gradient object (opf.schema.json Gradient), with its stops sorted; undefined when it has fewer than two valid stops. */
export function composeGradient(value: unknown): ComposedGradient | undefined {
  const gradient = record(value);
  const stops = (Array.isArray(gradient.stops) ? gradient.stops : []).map(record).filter(stop => stop.color !== undefined && finite(stop.position, 0, 1) !== undefined)
    .map(stop => ({ color: stop.color, position: stop.position as number })).sort((a, b) => a.position - b.position);
  if (stops.length < 2) return undefined;
  return { type: pick(gradient.type, ['linear', 'radial', 'rectangle', 'shape'] as const, 'linear'), angle: typeof gradient.angle === 'number' && Number.isFinite(gradient.angle) ? gradient.angle : 90, stops };
}

function arrowhead(value: unknown): ComposedArrowhead | undefined {
  if (value === undefined) return undefined;
  const head = record(value), type = head.type === undefined ? 'triangle' : head.type;
  if (type === 'none' || !['triangle', 'stealth', 'diamond', 'oval', 'arrow'].includes(type)) return undefined;
  const size = ['small', 'medium', 'large'] as const;
  return { type, width: pick(head.width, size, 'medium'), length: pick(head.length, size, 'medium') };
}

/**
 * A stroke (opf.schema.json Stroke) with its defaults, width scaled by `scale`; undefined for `"none"`, a width of 0, or nothing
 * (`value` undefined) when `defaults` gives no line. `defaults` is the style's line on a shape, or a picture's.
 */
export function composeStroke(value: unknown, scale: number, defaults: { color?: unknown; width: number; join: 'miter' | 'round' } | undefined): ComposedStroke | undefined {
  if (value === 'none') return undefined;
  if (value === undefined && !defaults) return undefined;
  const stroke = record(value);
  const width = finite(stroke.width, 0, 64) ?? defaults?.width ?? SHAPE_STROKE_WIDTH;
  if (!(width > 0)) return undefined;
  const gradient = composeGradient(stroke.gradient);
  const dash = Array.isArray(stroke.dash) && stroke.dash.length >= 2 && stroke.dash.every((entry: unknown) => finite(entry, 1e-9, 100) !== undefined) ? (stroke.dash as number[]).slice(0, 20)
    : DASHES.has(stroke.dash) ? stroke.dash as string : 'solid';
  const color = stroke.color ?? (gradient ? undefined : defaults?.color);
  const result: ComposedStroke = {
    ...(color !== undefined ? { color } : {}), ...(gradient ? { gradient } : {}), width: round(width * scale), dash,
    cap: pick(stroke.cap, ['flat', 'round', 'square'] as const, 'flat'), join: pick(stroke.join, ['miter', 'round', 'bevel'] as const, defaults?.join ?? 'round'),
    miterLimit: finite(stroke.miterLimit, 1, 100) ?? 8, compound: pick(stroke.compound, ['single', 'double', 'thickThin', 'thinThick', 'triple'] as const, 'single'),
    align: pick(stroke.align, ['center', 'inside'] as const, 'center'),
  };
  const start = arrowhead(stroke.start), end = arrowhead(stroke.end);
  if (start) result.start = start;
  if (end) result.end = end;
  if (['curved', 'freehand', 'scribble'].includes(stroke.sketch)) result.sketch = stroke.sketch;
  return result;
}

/**
 * Adds the sketch of `stroke.sketch` (`stroke.sketched`) for the outline `paths` (slide pixels, each with whether it has a line) of a
 * frame `box`. The seed depends only on the style, the frame's size and the outline, so a moved shape keeps its line.
 */
export function sketchStroke(stroke: ComposedStroke | undefined, paths: { d: string; stroke: boolean }[], box: Box, scale: number): void {
  const engine = shapeGeometry();
  // In a browser before ensureShapes the sketch is loading with the geometry: the plain line is drawn until then.
  if (!stroke?.sketch || !engine) return;
  const { sketchPathData, sketchSeed } = engine;
  const style = stroke.sketch;
  const local = paths.map(path => translatePathData(path.d, -box.x, -box.y)).join('|');
  const seed = sketchSeed(`${style}|${round(box.width)}x${round(box.height)}|${local}`);
  const sketches = paths.map((path, index) => path.stroke ? sketchPathData(path.d, seed + index, style, scale) : undefined);
  stroke.sketched = { seed, lines: paths.map((path, index) => path.stroke ? sketches[index]?.line ?? path.d : null), fills: sketches.map(sketch => sketch?.outline ?? null) };
}

/** A fill (opf.schema.json ShapeFill) with the block's `opacity`; undefined when `value` is not one. */
export function composeFill(value: unknown, opacity?: number): ComposedFill | undefined {
  const alpha = opacity !== undefined && opacity < 1 ? { opacity } : {};
  if (value === 'none') return { type: 'none' };
  if (typeof value === 'string' || (record(value).color !== undefined && record(value).gradient === undefined && record(value).pattern === undefined)) return { type: 'solid', color: value, ...alpha };
  const fill = record(value);
  if (fill.gradient !== undefined) { const gradient = composeGradient(fill.gradient); return gradient ? { type: 'gradient', gradient, ...alpha } : undefined; }
  if (fill.pattern !== undefined) {
    const pattern = record(fill.pattern);
    if (typeof pattern.preset !== 'string' || !pattern.preset) return undefined;
    return { type: 'pattern', preset: pattern.preset, ...(pattern.foregroundColor !== undefined ? { foreground: pattern.foregroundColor } : {}), ...(pattern.backgroundColor !== undefined ? { background: pattern.backgroundColor } : {}), ...alpha };
  }
  return undefined;
}

/**
 * What a theme style draws, as PowerPoint's shape styles on the theme's accent1 (Format > Shape Styles):
 * - subtle: "Light 1 Fill, Colored Outline": accent1 at 80% lighter, a 1 pt accent1 line, dark text (p:style lnRef 2, fillRef 1).
 * - moderate (the default): "Colored Fill": accent1, a 1 pt accent1 line 50% darker, light text (lnRef 2 with shade, fillRef 1).
 * - intense: "Intense Effect": accent1 25% darker, no line, bold light text and the soft shadow (lnRef 0, fillRef 1, effectRef 2).
 * - none: nothing the author did not set; text in the slide's text color.
 * `ref` is the `p:style` an export writes (the idx of each reference and its color), so PowerPoint shows the style as applied.
 */
export interface ShapeStyleLook {
  fill: unknown;
  stroke?: { color: unknown; width: number };
  text: unknown;
  bold: boolean;
  shadow?: 'soft';
  ref?: { line: { idx: number; color: unknown }; fill: { idx: number; color: unknown }; effect: { idx: number; color: unknown }; font: { idx: 'minor'; color: unknown } };
}
export function shapeStyleLook(style: ShapeStyleName): ShapeStyleLook {
  switch (style) {
    case 'none': return { fill: 'none', text: 'text', bold: false };
    case 'subtle': return { fill: { color: 'accent1', lighten: 0.8 }, stroke: { color: 'accent1', width: SHAPE_STROKE_WIDTH }, text: 'text', bold: false,
      ref: { line: { idx: 2, color: 'accent1' }, fill: { idx: 1, color: { color: 'accent1', lighten: 0.8 } }, effect: { idx: 0, color: 'accent1' }, font: { idx: 'minor', color: 'text' } } };
    case 'intense': return { fill: { color: 'accent1', darken: 0.25 }, text: 'light1', bold: true, shadow: 'soft',
      ref: { line: { idx: 0, color: 'accent1' }, fill: { idx: 1, color: { color: 'accent1', darken: 0.25 } }, effect: { idx: 2, color: 'accent1' }, font: { idx: 'minor', color: 'light1' } } };
    default: return { fill: 'accent1', stroke: { color: { color: 'accent1', darken: 0.5 }, width: SHAPE_STROKE_WIDTH }, text: 'light1', bold: false,
      ref: { line: { idx: 2, color: { color: 'accent1', darken: 0.5 } }, fill: { idx: 1, color: 'accent1' }, effect: { idx: 0, color: 'accent1' }, font: { idx: 'minor', color: 'light1' } } };
  }
}

// --- the composed shape ------------------------------------------------------------------------------------------------

/** One evaluated path of a shape, in slide coordinates (before rotation and flip, which engines apply about the frame's center). */
export interface ComposedShapePath {
  d: string;
  fill: ShapePathFill;
  stroke: boolean;
  /** True when the path does not end with Z: arrowheads draw at its ends. */
  open: boolean;
  /** An open path's two ends in slide coordinates, each with the direction (degrees, clockwise from +x) a line leaves the path there. */
  ends?: { start: ShapeEnd; end: ShapeEnd };
  /**
   * For a filled path of a shape whose `shapeGradient` is `outline`: one polygon in slide coordinates, star-shaped about the center of
   * `gradientBox`, whose copies scaled about that center are the gradient's contours (the path itself when it is star-shaped from the
   * center, otherwise its radial envelope: along each ray from the center the farthest point of the outline).
   */
  gradientOutline?: [number, number][][];
}
/** One end of an open path: the point, and the outward direction of the line there in degrees (clockwise from the positive x axis). */
export interface ShapeEnd { x: number; y: number; angle: number }
/**
 * The drawing of a shape block (`ComposedItem.shape`, `field` shape). Paint order: the paths in order (each filled in its mode,
 * `lighten` and `darken` shading the fill, then stroked where `stroke` is set), then the effects (SH-03), then the text.
 */
export interface ComposedShape {
  /** Allocated region (the cell). */
  region: Box;
  /** The frame: the largest box of the shape's aspect centered in the region (or the region itself for an aspect of 0). */
  box: Box;
  /** The DrawingML preset, absent for a custom path. */
  preset?: string;
  /** In a browser or edge runtime before `ensureShapes`: the preset geometry is still loading, so `paths` is empty (engines draw no outline). */
  loading?: true;
  /**
   * For a gradient fill: the box the gradient spans, the bounds of the shape's whole outline in slide coordinates (PowerPoint lays a
   * gradient across the geometry's bounds, which for most presets are the frame and for `arc`, `blockArc` and the like are smaller).
   */
  gradientBox?: Box;
  /**
   * How a `shape` gradient fill is drawn, as PowerPoint draws it: `outline`, contours that are the outline scaled about the center of
   * `gradientBox` (each filled path's `gradientOutline`), or `circle`, PowerPoint's circle gradient (some presets and every custom path).
   */
  shapeGradient?: 'outline' | 'circle';
  /** The custom outline as authored (`path`), absent for a preset. */
  custom?: CustomPathInput;
  /** The adjust values drawn (valid OPF values), and the same in DrawingML units for `a:avLst`. */
  adjust: Record<string, number>;
  avLst: Record<string, number>;
  paths: ComposedShapePath[];
  /** The preset's text rectangle in slide coordinates. */
  textRect: Box;
  /** Insets inside it (scaled reference pixels). */
  padding: { top: number; right: number; bottom: number; left: number };
  /** The text rectangle less the insets: where the text is fitted (for vertical text, the box turned about its center). */
  textBox: Box;
  anchor: 'top' | 'middle' | 'bottom';
  /** Where the fitted text block is drawn: `textBox` narrowed to the text's height at the anchor (present when the shape has text). */
  textArea?: Box;
  /**
   * RR-105: `none` when the text is one unwrapped line wider than `textBox` (a word that would otherwise break inside it): it is centered
   * on the text rectangle and reaches past the insets up to the shape's edges (`textArea` is that width). PPTX writes a:bodyPr wrap="none".
   */
  textWrap?: 'none';
  textDirection: 'horizontal' | 'vertical' | 'vertical270' | 'stacked';
  /** The curve the text runs along (`textCurve`): the text is one line inside the frame less the insets, and its direction and anchor do not apply. */
  textCurve?: TextCurve;
  /** With `textCurve` and text: every letter's place on the curve, and the PowerPoint text effect that draws the same (text-curve.ts). */
  curve?: ComposedTextCurve;
  /** True when `at.clip` cut the outline: `paths` are the cut outline, which engines draw in place of the preset's or the custom path's own. */
  clipped?: true;
  style: ShapeStyleName;
  /** The style's PowerPoint references (absent for style none). */
  styleRef?: ShapeStyleLook['ref'];
  fill: ComposedFill;
  stroke?: ComposedStroke;
  /** The color the text prefers (the style's), before `shapeTextColor` checks its contrast with the fill. */
  textColor: unknown;
  /** The ColorRef the text sits on: the fill's color (a gradient's middle stop, a pattern's background), absent on a transparent shape. */
  textBackdrop?: unknown;
  textBold: boolean;
  rotate?: number;
  flipH?: boolean;
  flipV?: boolean;
  alt?: string;
  decorative?: true;
  hidden?: true;
  link?: string;
  /** The effects to draw (the author's, and the soft shadow of the intense style): SH-03's drawEffects reads them. */
  effects?: Partial<Record<typeof SHAPE_EFFECT_KEYS[number], unknown>>;
  /** With `effects`: canvas pixels per reference pixel (min(width, height) / 720), the scale of the effects' lengths in both engines. */
  effectScale?: number;
}

// OPF 0.38: the insets are { top, bottom, start, end }; `start` is the side a line of the deck's text starts on (the right in a right-to-left deck).
const paddingOf = (value: unknown, scale: number, rtl = false) => {
  const all = finite(value, 0, 200);
  if (all !== undefined) return { top: all * scale, right: all * scale, bottom: all * scale, left: all * scale };
  const sides = record(value), start = finite(sides.start, 0, 200), end = finite(sides.end, 0, 200);
  const own = { top: finite(sides.top, 0, 200), bottom: finite(sides.bottom, 0, 200), left: rtl ? end : start, right: rtl ? start : end };
  const side = (key: 'top' | 'right' | 'bottom' | 'left') => (own[key] ?? SHAPE_PADDING[key]) * scale;
  return { top: side('top'), right: side('right'), bottom: side('bottom'), left: side('left') };
};

/** The geometry's number as its path data writes it. */
const frameNumber = (value: number) => String(Math.round(value * 1000) / 1000 || 0);
/**
 * opf#1960: a rectangle or a rounded rectangle as the preset geometry evaluates it (its path data, its text rectangle and its avLst), without
 * the geometry module. Cards and layout panels are these two, and a theme can ask for them on slides that hold no shape block, so a browser
 * draws and exports them right away, the same as Node (test/shape-browser-engine.mjs compares the two). Undefined for any other preset.
 */
export function plainFrame(preset: string | undefined, w: number, h: number, adjust: Record<string, number>): { geometry: ShapeGeometry; avLst: Record<string, number> } | undefined {
  if (preset !== 'rect' && preset !== 'roundRect') return undefined;
  const n = frameNumber, r = preset === 'rect' ? 0 : Math.min(w, h) * Math.min(50000, Math.max(0, Math.round((adjust.adj ?? 0.16667) * 100000))) / 100000, inset = r * 0.29289;
  const arc = (x: number, y: number) => `A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y)}`;
  const d = preset === 'rect' ? `M0 0 L${n(w)} 0 L${n(w)} ${n(h)} L0 ${n(h)} Z`
    : `M0 ${n(r)} ${arc(r, 0)} L${n(w - r)} 0 ${arc(w, r)} L${n(w)} ${n(h - r)} ${arc(w - r, h)} L${n(r)} ${n(h)} ${arc(0, h - r)} Z`;
  return {
    geometry: { paths: [{ d, fill: 'norm', stroke: true, commands: [['M', 0, r], ['Z']] }], textRect: { x: inset, y: inset, width: w - 2 * inset, height: h - 2 * inset }, connectionSites: [], handles: [] },
    avLst: preset === 'roundRect' && adjust.adj !== undefined ? { adj: Math.round(adjust.adj * 100000) } : {},
  };
}

/**
 * The geometry and look of a shape block in its `region` (the cell): the frame (the block's `aspectRatio`, else the preset's
 * aspect, as the largest centered box; `fill: true` in `options` takes the whole region), the evaluated paths, the text rectangle
 * and insets, and the effective fill, stroke, text color and effects. Text is fitted by composition in `textBox`.
 */
export function composeShape(host: Rec, region: Box, options: { scale: number; aspect?: number; anchorY?: 'top' | 'middle' | 'bottom'; rtl?: boolean; clip?: Box }): ComposedShape {
  const { scale } = options;
  host = blockSettings(host);
  const preset = typeof host.shape === 'string' && isPresetShape(host.shape) ? host.shape : host.path !== undefined ? undefined : 'rect';
  const custom = preset === undefined ? host.path as CustomPathInput : undefined;
  const aspect = finite(host.aspectRatio, Number.MIN_VALUE, 10) ?? options.aspect ?? presetAspect(preset);
  let box: Box = { ...region };
  if (aspect > 0) {
    const width = Math.min(region.width, region.height * aspect), height = width / aspect;
    const offset = region.height - height, y = options.anchorY === 'top' ? 0 : options.anchorY === 'bottom' ? offset : offset / 2;
    box = { x: region.x + (region.width - width) / 2, y: region.y + y, width, height };
  }
  box = { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) };
  const w = Math.max(box.width, 1e-6), h = Math.max(box.height, 1e-6);
  const adjust = preset ? validAdjust(preset, host.adjust, w, h) : {};
  let geometry: ShapeGeometry;
  const engine = shapeGeometry();
  // In a browser before ensureShapes the geometry is loading: the shape keeps its frame and text, with no outline yet (`loading`).
  // A plain rectangle or rounded rectangle (a card or a panel, which a theme can ask for on any slide) needs none of it: plainFrame.
  const plain = !engine && record(host.fill ?? {}).gradient === undefined && typeof record(host.stroke).sketch !== 'string' ? plainFrame(preset, w, h, adjust) : undefined;
  if (plain) geometry = plain.geometry;
  else if (!engine) geometry = { paths: [], textRect: { x: 0, y: 0, width: w, height: h }, connectionSites: [], handles: [] };
  else {
    try { geometry = preset ? engine.presetGeometry(preset, w, h, adjust) : engine.customGeometry(custom!, w, h); }
    catch { geometry = engine.presetGeometry('rect', w, h); }
  }
  const flipH = host.flip === 'horizontal' || host.flip === 'both', flipV = host.flip === 'vertical' || host.flip === 'both';
  const rotate = typeof host.rotate === 'number' && Number.isFinite(host.rotate) && host.rotate % 360 !== 0 ? round(((host.rotate % 360) + 360) % 360) : undefined;
  // `at.clip` (options.clip): the outline is cut in the shape's own frame before anything is measured on it, so a gradient spans what is drawn.
  const cut = options.clip && engine ? engine.clipShapePaths(geometry.paths, box, { rotate, flipH, flipV }, options.clip) : undefined;
  if (cut) geometry = { ...geometry, paths: cut };
  const paths = geometry.paths.map(path => pathIn(path, box));
  // A gradient spans the bounds of the shape's filled paths (gradientBox). A shape gradient's contours are an outline scaled about the
  // center of those bounds: each filled path's own outline, or for UNION_SHAPE_GRADIENTS the outline of all the filled paths together. The
  // engines fill each path with a fan of triangles from that center to the edges of its gradientOutline. PowerPoint draws some presets'
  // and every custom path's shape gradient as its circle gradient instead (CIRCLE_SHAPE_GRADIENTS). Both lists were measured on
  // PowerPoint 365; the engines draw what PowerPoint draws.
  const fillSpec = record(host.fill ?? {}).gradient;
  const outlineGradient = record(fillSpec).type === 'shape' && engine ? (!preset || cut || CIRCLE_SHAPE_GRADIENTS.has(preset) ? 'circle' as const : 'outline' as const) : undefined;
  const flat = fillSpec !== undefined && engine ? geometry.paths.map(path => engine.flattenShapePath(path.commands, 16).map(ring => ring.map(point => [box.x + point.x, box.y + point.y] as [number, number]))) : undefined;
  const filledRings = flat ? geometry.paths.flatMap((path, index) => path.fill !== 'none' ? flat[index]! : []) : [];
  const gradientBox = flat ? boundsOf((filledRings.length ? filledRings : flat.flat()).flat()) : undefined;
  if (outlineGradient === 'outline' && flat && gradientBox) {
    const center: [number, number] = [gradientBox.x + gradientBox.width / 2, gradientBox.y + gradientBox.height / 2];
    const star = (rings: [number, number][][]) => [engine!.starOutline(rings, center).map(([x, y]) => [round(x), round(y)] as [number, number])];
    const union = preset && UNION_SHAPE_GRADIENTS.has(preset) ? star(filledRings) : undefined;
    geometry.paths.forEach((path, index) => { if (path.fill !== 'none') paths[index]!.gradientOutline = union ?? star(flat[index]!); });
  }
  // PowerPoint flips a shape's text rectangle with its geometry (flipH mirrors it left to right, flipV top to bottom; the glyphs are not
  // mirrored), so the text sits in the mirrored rectangle. The PPTX export writes the flip on the frame and leaves the placement to PowerPoint.
  const own = geometry.textRect;
  let textRect = { x: round(box.x + (flipH ? w - own.x - own.width : own.x)), y: round(box.y + (flipV ? h - own.y - own.height : own.y)), width: round(own.width), height: round(own.height) };
  // A cut shape that is not turned keeps its text in what is left of its text rectangle.
  if (cut && rotate === undefined) {
    const clip = options.clip!, left = Math.max(textRect.x, clip.x), top = Math.max(textRect.y, clip.y), right = Math.min(textRect.x + textRect.width, clip.x + clip.width), bottom = Math.min(textRect.y + textRect.height, clip.y + clip.height);
    if (right > left && bottom > top) textRect = { x: round(left), y: round(top), width: round(right - left), height: round(bottom - top) };
  }
  const padding = paddingOf(host.padding, scale, options.rtl);
  const textCurve = (TEXT_CURVES as readonly unknown[]).includes(host.textCurve) ? host.textCurve as TextCurve : undefined;
  // Text on a curve follows the shape's frame, so a circle's text runs inside its edge; every other text sits in the preset's text rectangle.
  const textFrame = textCurve ? box : textRect;
  const inner = { x: textFrame.x + padding.left, y: textFrame.y + padding.top, width: Math.max(scale, textFrame.width - padding.left - padding.right), height: Math.max(scale, textFrame.height - padding.top - padding.bottom) };
  const textDirection = textCurve ? 'horizontal' as const : pick(host.textDirection, ['horizontal', 'vertical', 'vertical270', 'stacked'] as const, 'horizontal');
  const turned = textDirection === 'vertical' || textDirection === 'vertical270';
  const textBox = turned ? { x: round(inner.x + (inner.width - inner.height) / 2), y: round(inner.y + (inner.height - inner.width) / 2), width: round(inner.height), height: round(inner.width) } : { x: round(inner.x), y: round(inner.y), width: round(inner.width), height: round(inner.height) };
  const style = pick(host.style, SHAPE_STYLES, DEFAULT_SHAPE_STYLE);
  const look = shapeStyleLook(style);
  const opacity = finite(host.opacity, 0, 1);
  const fill = composeFill(host.fill ?? look.fill, opacity) ?? composeFill(look.fill, opacity) ?? { type: 'none' as const };
  let stroke = composeStroke(host.stroke, scale, look.stroke ? { ...look.stroke, join: 'miter' } : host.stroke !== undefined ? { color: style === 'none' ? 'text' : { color: 'accent1', darken: 0.5 }, width: SHAPE_STROKE_WIDTH, join: 'miter' } : undefined);
  // A cut line's ends are where the block's edge cut it, not ends an arrowhead belongs on.
  if (cut && stroke) { const { start: _start, end: _end, ...plain } = stroke; stroke = plain; }
  sketchStroke(stroke, paths, box, scale);
  const effects: NonNullable<ComposedShape['effects']> = {};
  if (look.shadow && host.shadow === undefined) effects.shadow = look.shadow;
  for (const key of SHAPE_EFFECT_KEYS) if (host[key] !== undefined) effects[key] = host[key];
  const result: ComposedShape = {
    region: { ...region }, box, ...(preset ? { preset } : { custom }), adjust, avLst: preset && engine ? engine.adjustToDrawingML(preset, adjust) : plain?.avLst ?? {}, ...(engine || plain ? {} : { loading: true as const }), paths,
    ...(gradientBox ? { gradientBox } : {}), ...(outlineGradient ? { shapeGradient: outlineGradient } : {}), textRect, padding, textBox,
    anchor: pick(host.verticalAlign, ['top', 'middle', 'bottom'] as const, 'middle'), textDirection, ...(textCurve ? { textCurve } : {}), ...(cut ? { clipped: true as const } : {}), style, ...(look.ref ? { styleRef: look.ref } : {}),
    fill, ...(stroke ? { stroke } : {}), textColor: look.text, ...(shapeBackdrop(fill) !== undefined ? { textBackdrop: shapeBackdrop(fill) } : {}), textBold: look.bold,
    ...(rotate !== undefined ? { rotate } : {}), ...(flipH ? { flipH: true } : {}), ...(flipV ? { flipV: true } : {}),
    ...(typeof host.alt === 'string' ? { alt: host.alt } : {}), ...(host.decorative === true ? { decorative: true as const } : {}), ...(host.hidden === true ? { hidden: true as const } : {}),
    ...(typeof host.link === 'string' && /^(https?:\/\/|mailto:|tel:|slide:)\S+$/.test(host.link) ? { link: host.link } : {}),
    ...(Object.keys(effects).length ? { effects, effectScale: scale } : {}),
  };
  return result;
}

function pathIn(path: ShapePath, box: Box): ComposedShapePath {
  const last = path.commands[path.commands.length - 1];
  const open = !last || last[0] !== 'Z';
  const ends = open ? pathEnds(path.commands, box.x, box.y) : undefined;
  return { d: translatePathData(path.d, box.x, box.y), fill: path.fill, stroke: path.stroke, open, ...(ends ? { ends } : {}) };
}

/** The two ends of an open path and the outward direction at each (from the nearest distinct control point), moved by dx, dy. */
export function pathEnds(commands: ShapePath['commands'], dx: number, dy: number): { start: ShapeEnd; end: ShapeEnd } | undefined {
  const points: [number, number][] = [];
  for (const command of commands) {
    if (command[0] === 'Z') return undefined;
    const values = command.slice(1) as number[];
    for (let index = 0; index + 1 < values.length; index += 2) points.push([values[index]!, values[index + 1]!]);
  }
  if (points.length < 2) return undefined;
  const same = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
  const first = points[0]!, next = points.find(point => !same(point, first)), lastPoint = points[points.length - 1]!, before = [...points].reverse().find(point => !same(point, lastPoint));
  if (!next || !before) return undefined;
  const angle = (from: [number, number], to: [number, number]) => round(Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI);
  return { start: { x: round(first[0] + dx), y: round(first[1] + dy), angle: angle(next, first) }, end: { x: round(lastPoint[0] + dx), y: round(lastPoint[1] + dy), angle: angle(before, lastPoint) } };
}

/** The ColorRef under a shape's text: a solid fill's color, a gradient's middle stop, a pattern's background; undefined without a fill. */
export function shapeBackdrop(fill: ComposedFill): unknown {
  if (fill.type === 'solid') return fill.color;
  if (fill.type === 'gradient') { const stops = fill.gradient.stops; return stops[Math.floor((stops.length - 1) / 2)]!.color; }
  if (fill.type === 'pattern') return fill.background ?? 'background';
  return undefined;
}

/**
 * LH-151 for shapes: the text color an engine draws on `backdrop` (the resolved fill under the text, #RRGGBB): the style's `preferred`
 * color when it reads at 4.5:1 (or the contrast cannot be measured), else whichever of the slide's text and background colors (tx1 and
 * bg1, so the export writes a theme color) reads better.
 */
export function shapeTextColor(backdrop: string, preferred: string, text: string, background: string): string {
  const own = colorContrast(preferred, backdrop);
  if (own === undefined || own >= 4.5) return preferred;
  return (colorContrast(text, backdrop) ?? 0) >= (colorContrast(background, backdrop) ?? 0) ? text : background;
}

/** The text to fit for `stacked` text: each character on its own line, as PowerPoint's stacked (wordArtVert) text draws it. */
export function stackedText(value: unknown): unknown {
  const stack = (text: string) => [...text].filter(char => char !== '\n').join('\n');
  if (typeof value === 'string') return stack(value);
  if (Array.isArray(value)) return value.map((run, index) => {
    const text = typeof run === 'string' ? run : record(run).text;
    if (typeof text !== 'string') return run;
    const stacked = (index > 0 ? '\n' : '') + stack(text);
    return typeof run === 'string' ? stacked : { ...run, text: stacked };
  });
  return value;
}
