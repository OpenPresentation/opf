// SH-02: shape blocks and strokes in the SVG preview.
//
// A shape block (core ComposedItem.shape) is drawn from core's evaluated geometry (SH-01 presetGeometry, in slide coordinates):
// each path filled in its DrawingML mode (norm, or the fill shaded by lighten, lightenLess, darken and darkenLess) and stroked where
// the path takes the line, all fills before all lines (renderShapeBlock says why); then the text, fitted by core in shape.textArea; then the effects (SH-03's effectsSvg through drawEffects) wrap the outline and the text. The
// whole drawing turns about the frame's center (rotate) and mirrors (flip); the text turns with it but is not mirrored, and a vertical
// flip turns it upside down, as PowerPoint draws it. The PPTX export writes the same shape natively (opf-pptx src/shape-blocks.js).
//
// strokeElements draws every stroke property (color or gradient, width, dash presets and arrays, cap, join, miter limit, compound
// lines, inside alignment and arrowheads) for a shape's paths and for a picture's outline; sketch is PowerPoint's own randomized line
// and is drawn plain.

import { patternRuns, shapeTextColor } from "@openpresentation/opf/composition";
import { effectsSvg } from "./effects.js";

const HIDDEN = Object.freeze({ "aria-hidden": "true" });
const number = value => (Number.isInteger(value) ? String(value) : Number(value).toFixed(3).replace(/\.?0+$/, ""));
const precise = value => String(Math.round(value * 1e6) / 1e6);

/** DrawingML preset dashes as dash and gap lengths in line widths (PowerPoint's patterns for a flat cap). */
/**
 * FR-03: the attributes of the `a` a link draws. A web, mail or phone link opens in a new tab; a `slide:<id>` link is a fragment link that
 * carries the slide's id in `data-opf-slide-link`: the player and the presenter jump to that slide, the PDF export writes a link to its
 * page, and the PowerPoint export writes a slide jump. Nothing here opens a tab.
 */
export function linkAnchorAttrs(link, { newTab = false } = {}) {
  if (typeof link === "string" && link.startsWith("slide:") && link.length > 6) return { href: `#slide:${link.slice(6)}`, "data-opf-slide-link": link.slice(6) };
  return newTab ? { href: link, target: "_blank", rel: "noopener noreferrer" } : { href: link };
}

export const PRESET_DASHES = Object.freeze({
  solid: null, dot: [1, 3], dash: [4, 3], longDash: [8, 3], dashDot: [4, 3, 1, 3], longDashDot: [8, 3, 1, 3], longDashDotDot: [8, 3, 1, 3, 1, 3],
  sysDot: [1, 1], sysDash: [3, 1], sysDashDot: [3, 1, 1, 1], sysDashDotDot: [3, 1, 1, 1, 1, 1],
});
/** Compound lines as bands across the line's width, from its outer edge (0) to its inner edge (1): the parts that are drawn. */
export const COMPOUND_BANDS = Object.freeze({
  single: [[0, 1]], double: [[0, 1 / 3], [2 / 3, 1]], thickThin: [[0, 0.6], [0.8, 1]], thinThick: [[0, 0.2], [0.4, 1]], triple: [[0, 1 / 6], [1 / 3, 2 / 3], [5 / 6, 1]],
});
/** Arrowhead width and length in line widths, for small, medium and large. */
export const ARROWHEAD_SIZES = Object.freeze({ small: 2, medium: 3, large: 5 });
/**
 * E7: the line width an arrowhead is measured in is never less than 0.7 mm (about 2.65 slide pixels at 96 per inch), as PowerPoint
 * sizes the heads of a thin line: a 1.5 pt line with large heads draws a head about 13 px wide there, not 10.
 */
export const ARROWHEAD_MIN_LINE_WIDTH = 0.7 / 25.4 * 96;

// A ColorRef as an opaque #RRGGBB and the alpha of an eight-digit hex.
function paintOf(value, helpers, fallback) {
  const hex = helpers.resolveColorRef(value, fallback) ?? fallback;
  const raw = String(hex).replace(/^#/, "");
  const six = /^[0-9a-f]{3}$/i.test(raw) ? [...raw].map(char => char + char).join("") : raw.slice(0, 6);
  return { color: `#${six.toUpperCase()}`, alpha: raw.length === 8 ? parseInt(raw.slice(6), 16) / 255 : 1 };
}

// DrawingML path fill modes as PowerPoint draws them: lighten mixes 40% white into the fill, lightenLess 20%, darken scales it to 60%,
// darkenLess to 80%, on the sRGB values (measured in PowerPoint 365's export of can, cube and bevel).
const SHADE = Object.freeze({ lighten: ["tint", 0.6], lightenLess: ["tint", 0.8], darken: ["shade", 0.6], darkenLess: ["shade", 0.8] });
export function shadeColor(hex, mode) {
  const entry = SHADE[mode];
  if (!entry) return hex;
  const [kind, amount] = entry;
  const channels = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
  const mixed = channels.map(value => kind === "shade" ? value * amount : value * amount + (1 - amount));
  return `#${mixed.map(value => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

// A gradient (core ComposedGradient) in the frame `box` drawn as an SVG paint: linear along its angle across the box, radial (and a shape
// gradient PowerPoint draws as its circle gradient) as a circle. Rectangle and outline-following shape gradients are fans (fanElements).
function gradientDef(gradient, id, box, helpers, mode, alpha = 1) {
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  if (gradient.type === "linear") {
    // The preview samples the gradient as PowerPoint mixes it (sampleStops) so SVG's straight sRGB mixing between samples stays within
    // a level or two of it.
    const angle = gradient.angle * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    const half = (Math.abs(box.width * cos) + Math.abs(box.height * sin)) / 2;
    return helpers.tag("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: number(cx - half * cos), y1: number(cy - half * sin), x2: number(cx + half * cos), y2: number(cy + half * sin) }, sampledStops(gradient, helpers, mode, alpha));
  }
  // PowerPoint's circle gradient (a:path circle) is a true circle from the frame's center through its corners (radius half the diagonal,
  // whatever the frame's proportions), eased and mixed as a linear one (measured on PowerPoint 365's export).
  const samples = sampledStops(gradient, helpers, mode, alpha, false);
  return helpers.tag("radialGradient", { id, gradientUnits: "userSpaceOnUse", cx: number(cx), cy: number(cy), r: number(Math.hypot(box.width, box.height) / 2) }, samples);
}
const GRADIENT_SAMPLES = 24;
const toLinear = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const toSrgb = value => value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
// The color `t` of the way through gradient stops, as PowerPoint 365 draws it (measured on linear and rectangle gradients): a gradient of
// exactly two stops at 0 and 1 is eased by smoothstep and mixed in linear light; any other gradient (more stops, or a stop inside) is
// mixed straight in sRGB between neighboring stops. The alpha is mixed the same way.
function sampleStops(stops, t, helpers) {
  const paints = stops.map(entry => ({ position: entry.position, ...paintOf(entry.color, helpers, "#000000") }));
  if (t <= paints[0].position) return paints[0];
  const after = paints.findIndex(entry => entry.position >= t);
  if (after < 0) return paints[paints.length - 1];
  const a = paints[after - 1], b = paints[after], linear = b.position > a.position ? (t - a.position) / (b.position - a.position) : 1;
  const eased = paints.length === 2 && paints[0].position === 0 && paints[1].position === 1;
  const k = eased ? linear * linear * (3 - 2 * linear) : linear;
  const space = eased ? [toLinear, toSrgb] : [value => value, value => value];
  const channel = at => {
    const mixed = space[0](parseInt(a.color.slice(at, at + 2), 16) / 255) * (1 - k) + space[0](parseInt(b.color.slice(at, at + 2), 16) / 255) * k;
    return Math.round(Math.min(1, Math.max(0, space[1](mixed))) * 255).toString(16).padStart(2, "0");
  };
  return { color: `#${channel(1)}${channel(3)}${channel(5)}`.toUpperCase(), alpha: a.alpha * (1 - k) + b.alpha * k };
}

// The SVG paint of a fill (core ComposedFill) for one path's fill mode: { fill, opacity, defs }.
/**
 * A fan of triangles from the frame's center to each edge of `outline` (polygons), each filled with a linear gradient from the center
 * (the first stop) to the edge's line (the last stop): within a triangle the contour lines are parallel to its edge, so together they are
 * the outline scaled about the center. Each triangle is widened a little so neighbors overlap without a seam (they agree where they meet).
 */
function fanElements(gradient, outline, id, box, helpers, mode, alpha) {
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2, defs = [], shapes = [];
  let index = 0;
  for (const ring of outline) {
    for (let at = 0; at < ring.length; at++) {
      const [px, py] = ring[at], [qx, qy] = ring[(at + 1) % ring.length];
      const ex = qx - px, ey = qy - py, length = Math.hypot(ex, ey);
      if (length < 1e-6) continue;
      // The foot of the perpendicular from the center to the edge's line: where the last stop is.
      const k = ((cx - px) * ex + (cy - py) * ey) / (length * length), fx = px + ex * k, fy = py + ey * k;
      if (Math.hypot(fx - cx, fy - cy) < 1e-6) continue;
      const gid = `${id}-fan-${index++}`;
      defs.push(helpers.tag("linearGradient", { id: gid, gradientUnits: "userSpaceOnUse", x1: number(cx), y1: number(cy), x2: number(fx), y2: number(fy) }, sampledStops(gradient, helpers, mode, alpha)));
      // The triangle is widened by 0.8 px on every side (its apex split in two), so neighbors overlap all the way to the center and leave
      // no seam however thin they are; past the center the gradient pads with its first stop, the center's own color.
      const mx = (px + qx) / 2 - cx, my = (py + qy) / 2 - cy, md = Math.hypot(mx, my) || 1, ux = mx / md, uy = my / md;
      const side = Math.sign(ex * -uy + ey * ux) || 1, nx = -uy * side * 0.8, ny = ux * side * 0.8;
      const out = (x, y) => { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1; return [x + dx / d * 0.8, y + dy / d * 0.8]; };
      const [ax, ay] = out(px - nx, py - ny), [bx, by] = out(qx + nx, qy + ny);
      const points = [[cx - ux * 0.8 - nx, cy - uy * 0.8 - ny], [ax, ay], [bx, by], [cx - ux * 0.8 + nx, cy - uy * 0.8 + ny]];
      shapes.push(helpers.tag("path", { d: `M${points.map(([x, y]) => `${number(x)} ${number(y)}`).join("L")}Z`, fill: `url(#${gid})` }));
    }
  }
  return { defs: defs.join(""), body: shapes.join("") };
}

/** A slide background's round or rectangle gradient (format `Gradient`; `shape` is the slide's own rectangle) over the frame `box`: { defs, elements }. */
export function gradientBackdrop(gradient, id, box, helpers) {
  const paint = fillPaint({ type: "gradient", gradient: { ...gradient, type: gradient.type === "radial" ? "radial" : "rectangle" } }, "norm", id, box, helpers);
  return paint.fan ? { defs: paint.fan.defs, elements: paint.fan.body } : { defs: paint.defs, elements: helpers.tag("rect", { ...HIDDEN, ...box, fill: paint.fill }) };
}

// The stops of a gradient sampled as PowerPoint mixes them (sampleStops), from offset 0 to 1.
function sampledStops(gradient, helpers, mode, alpha, exactOffsets = true) {
  const stopsAt = new Map();
  for (const { position, color } of gradient.stops) {
    if (!stopsAt.has(position)) stopsAt.set(position, []);
    stopsAt.get(position).push(color);
  }
  const offsets = new Set(Array.from({ length: GRADIENT_SAMPLES + 1 }, (_, index) => index / GRADIENT_SAMPLES));
  // Coincident authored stops are a hard edge even between regular samples.
  for (const [position, colors] of stopsAt) if (exactOffsets || colors.length > 1) offsets.add(position);
  return [...offsets].sort((a, b) => a - b).map(offset => {
    const authored = stopsAt.get(offset);
    const colors = authored?.length > 1 ? authored.map(color => paintOf(color, helpers, "#000000")) : [sampleStops(gradient.stops, offset, helpers)];
    return colors.map(color => helpers.tag("stop", { offset: precise(offset), "stop-color": shadeColor(color.color, mode), "stop-opacity": color.alpha * alpha < 1 ? precise(color.alpha * alpha) : undefined })).join("");
  }).join("");
}

function fillPaint(fill, mode, id, box, helpers, shape, path) {
  if (!fill || fill.type === "none" || mode === "none") return { fill: "none" };
  const alpha = fill.opacity ?? 1;
  if (fill.type === "solid") {
    const paint = paintOf(fill.color, helpers, helpers.colors.primary);
    return { fill: shadeColor(paint.color, mode), opacity: paint.alpha * alpha };
  }
  if (fill.type === "gradient") {
    // Every gradient spans the bounds of the shape's outline (core gradientBox; the frame for most presets). Rectangle and shape gradients:
    // their contours are those bounds (rectangle) or the outline (shape) scaled about the bounds' center, so they are drawn exactly as a
    // fan of triangles from the center, each a linear gradient across it to its edge.
    const span = shape?.gradientBox ?? box;
    const outline = fill.gradient.type === "rectangle" ? [[[span.x, span.y], [span.x + span.width, span.y], [span.x + span.width, span.y + span.height], [span.x, span.y + span.height]]]
      : fill.gradient.type === "shape" && shape?.shapeGradient === "outline" ? path?.gradientOutline : undefined;
    if (outline) return { fan: fanElements(fill.gradient, outline, id, span, helpers, mode, alpha) };
    // A shape gradient PowerPoint draws as its circle gradient (shape.shapeGradient circle).
    const gradient = fill.gradient.type === "shape" ? { ...fill.gradient, type: "radial" } : fill.gradient;
    return { fill: `url(#${id})`, defs: gradientDef(gradient, id, span, helpers, mode, alpha) };
  }
  // PowerPoint tiles a pattern from the slide's top-left corner, not the shape's (measured on a PowerPoint-drawn rectangle: the tile phase matches to the pixel).
  const runs = patternRuns(fill.preset);
  const foreground = shadeColor(paintOf(fill.foreground ?? "accent1", helpers, helpers.colors.primary).color, mode);
  const background = paintOf(fill.background ?? helpers.colors.background, helpers, helpers.colors.background);
  if (!runs) helpers.report?.({ code: "unsupported-pattern", message: `Pattern ${fill.preset} is not implemented by the SVG preview.` });
  const cell = helpers.tag("rect", { width: 8, height: 8, fill: shadeColor(background.color, mode), "fill-opacity": background.alpha < 1 ? precise(background.alpha) : undefined })
    + (runs ? helpers.tag("path", { d: runs.map(run => `M${run.x} ${run.y}h${run.width}v1h-${run.width}z`).join(""), fill: foreground, "shape-rendering": "crispEdges" }) : "");
  return { fill: `url(#${id})`, opacity: alpha, defs: helpers.tag("pattern", { id, x: 0, y: 0, width: 8, height: 8, patternUnits: "userSpaceOnUse" }, cell) };
}

// An arrowhead at one end (core ShapeEnd), as a polygon in the line's color; `cover` is the part of the line the head hides.
function arrowheadParts(head, end, width, color, helpers) {
  const base = Math.max(width, ARROWHEAD_MIN_LINE_WIDTH), w = base * ARROWHEAD_SIZES[head.width], l = base * ARROWHEAD_SIZES[head.length];
  const at = `translate(${number(end.x)} ${number(end.y)}) rotate(${number(end.angle)})`;
  const attrs = { ...HIDDEN, transform: at, fill: color.color, "fill-opacity": color.alpha < 1 ? precise(color.alpha) : undefined };
  switch (head.type) {
    case "triangle": return { shape: helpers.tag("path", { ...attrs, d: `M0 0L${number(-l)} ${number(w / 2)}L${number(-l)} ${number(-w / 2)}Z` }), cover: { transform: at, x: -l, width: l, height: Math.max(w, width) } };
    case "stealth": return { shape: helpers.tag("path", { ...attrs, d: `M0 0L${number(-l)} ${number(w / 2)}L${number(-l / 2)} 0L${number(-l)} ${number(-w / 2)}Z` }), cover: { transform: at, x: -l / 2, width: l / 2, height: Math.max(w / 2, width) } };
    case "diamond": return { shape: helpers.tag("path", { ...attrs, d: `M${number(l / 2)} 0L0 ${number(w / 2)}L${number(-l / 2)} 0L0 ${number(-w / 2)}Z` }) };
    case "oval": return { shape: helpers.tag("ellipse", { ...attrs, cx: 0, cy: 0, rx: number(l / 2), ry: number(w / 2) }) };
    default: return { shape: helpers.tag("path", { ...HIDDEN, transform: at, d: `M${number(-l)} ${number(w / 2)}L0 0L${number(-l)} ${number(-w / 2)}`, fill: "none", stroke: color.color, "stroke-opacity": color.alpha < 1 ? precise(color.alpha) : undefined, "stroke-width": number(width), "stroke-linejoin": "miter" }) };
  }
}

// #1559: PowerPoint starts the dash pattern of a straight-sided closed outline again on every side, so each corner is drawn. SVG starts it
// again only on a new subpath, so each side becomes one, and starts half the line's width early to fill its corner. Other outlines
// (curves, several subpaths) are returned as they are.
function dashedSides(d, lead) {
  const tokens = d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [], points = [];
  let command = "", index = 0;
  while (index < tokens.length) {
    if (/^[a-z]$/i.test(tokens[index])) {
      command = tokens[index++];
      if (command === "Z" || command === "z") { if (index < tokens.length) return d; break; }
      if (!"MLHV".includes(command) || (command === "M") !== (points.length === 0)) return d;
      continue;
    }
    const last = points.at(-1), value = Number(tokens[index++]);
    if (command === "H") points.push([value, last[1]]);
    else if (command === "V") points.push([last[0], value]);
    else if (command === "M" || command === "L") points.push([value, Number(tokens[index++])]);
    else return d;
  }
  if (command.toUpperCase() !== "Z" || points.length < 3 || points.flat().some(value => !Number.isFinite(value))) return d;
  return points.map(([x, y], side) => {
    const [toX, toY] = points[(side + 1) % points.length], length = Math.hypot(toX - x, toY - y);
    return length < 1e-6 ? "" : `M${number(x - (toX - x) / length * lead)} ${number(y - (toY - y) / length * lead)}L${number(toX)} ${number(toY)}`;
  }).join("");
}

/**
 * The SVG of one stroke (core ComposedStroke) along path data `d`: the line, its compound bands and inside alignment as masks, and
 * its arrowheads at `ends` (an open path's ends). `closed` tells inside from outside. Returns { defs, elements }.
 */
export function strokeElements(stroke, d, id, { box, closed, ends, helpers, mode = "norm" }) {
  if (!stroke || !(stroke.width > 0)) return { defs: "", elements: "" };
  const defs = [], width = stroke.width;
  let paint;
  if (stroke.gradient) { defs.push(gradientDef(stroke.gradient, `${id}-grad`, box, helpers, mode)); paint = { stroke: `url(#${id}-grad)` }; }
  const color = paintOf(stroke.color ?? helpers.colors.border, helpers, helpers.colors.border);
  if (!paint) paint = { stroke: shadeColor(color.color, mode), "stroke-opacity": color.alpha < 1 ? precise(color.alpha) : undefined };
  const dash = Array.isArray(stroke.dash) ? stroke.dash : PRESET_DASHES[stroke.dash] ?? null;
  // The line's extent across the outline: centered on it, or inside it (closed outlines only).
  const inside = stroke.align === "inside" && closed, bands = COMPOUND_BANDS[stroke.compound] ?? COMPOUND_BANDS.single;
  // Offsets from the outline, positive outside: [outer, inner] edge of each band.
  const offsets = bands.map(([from, to]) => inside ? [-from * width, -to * width] : [width / 2 - from * width, width / 2 - to * width]);
  const reach = Math.max(...offsets.flat().map(Math.abs));
  const plain = !inside && bands.length === 1;
  const region = { x: -1e5, y: -1e5, width: 2e5, height: 2e5 };
  const heads = [stroke.start && ends?.start ? arrowheadParts(stroke.start, ends.start, width, color, helpers) : undefined, stroke.end && ends?.end ? arrowheadParts(stroke.end, ends.end, width, color, helpers) : undefined].filter(Boolean);
  const covers = heads.flatMap(head => head.cover ? [helpers.tag("rect", { transform: head.cover.transform, x: number(head.cover.x), y: number(-head.cover.height / 2 - 1), width: number(head.cover.width + 1), height: number(head.cover.height + 2), fill: "#000" })] : []);
  const base = { ...HIDDEN, d: dash && closed && !stroke.sketched ? dashedSides(d, plain ? width / 2 : reach) : d, fill: "none", ...paint, "stroke-linecap": stroke.cap === "flat" ? undefined : stroke.cap === "round" ? "round" : "square", "stroke-linejoin": stroke.join === "miter" ? "miter" : stroke.join, "stroke-miterlimit": stroke.join === "miter" ? number(stroke.miterLimit) : undefined,
    "stroke-dasharray": dash ? dash.map(part => number(part * width)).join(" ") : undefined };
  const elements = [], mask = (name, content) => { defs.push(helpers.tag("mask", { id: name, maskUnits: "userSpaceOnUse", ...region }, content + covers.join(""))); return `url(#${name})`; };
  const ring = (radius, color) => radius > 1e-9 ? helpers.tag("path", { d, fill: "none", stroke: color, "stroke-width": number(2 * radius), "stroke-linejoin": base["stroke-linejoin"], "stroke-miterlimit": base["stroke-miterlimit"], "stroke-linecap": base["stroke-linecap"] }) : "";
  if (plain) {
    elements.push(helpers.tag("path", { ...base, "stroke-width": number(width), mask: covers.length ? mask(`${id}-ends`, helpers.tag("rect", { ...region, fill: "#fff" })) : undefined }));
  } else {
    // Each band is the set of points whose distance from the outline (positive outside) lies between its inner and outer offsets: the
    // outline stroked as wide as the far edge less the stroke as wide as the near edge, on its side of a closed outline.
    let part = 0;
    const draw = content => elements.push(helpers.tag("path", { ...base, "stroke-width": number(2 * reach), mask: mask(`${id}-band-${part++}`, content) }));
    for (const [outer, inner] of offsets) {
      if (!closed) {
        const far = Math.max(Math.abs(outer), Math.abs(inner)), near = Math.sign(outer) === Math.sign(inner) ? Math.min(Math.abs(outer), Math.abs(inner)) : 0;
        draw(ring(far, "#fff") + ring(near, "#000"));
        continue;
      }
      const outHi = Math.max(0, outer), outLo = Math.max(0, inner);
      if (outHi - outLo > 1e-9) draw(ring(outHi, "#fff") + ring(outLo, "#000") + helpers.tag("path", { d, fill: "#000" }));
      const inFar = -Math.min(0, inner), inNear = -Math.min(0, outer);
      if (inFar - inNear > 1e-9) {
        const clip = `${id}-band-${part}-inside`;
        draw(helpers.tag("clipPath", { id: clip }, helpers.tag("path", { d })) + helpers.tag("g", { "clip-path": `url(#${clip})` }, ring(inFar, "#fff") + ring(inNear, "#000")));
      }
    }
  }
  return { defs: defs.join(""), elements: elements.join("") + heads.map(head => head.shape).join("") };
}

const NO_EFFECTS = Object.freeze({ defs: "", empty: true, wrap: (geometry = "", text = "") => `${geometry}${text}` });

/**
 * A shape's effects (shadow, innerShadow, glow, softEdge, reflection, blur), SH-03's effectsSvg: its outline is the shape's frame turned
 * by its rotation, its colors are the slide's ColorRefs resolved as the fill's are (a lighter or darker color included), and its lengths
 * are reference pixels at the canvas's scale (core effectScale). `defs` goes in the shape's defs; `wrap(geometry, text)` draws the
 * outline (already turned and mirrored) and the text with the effects: the inner shadow, soft edge, blur and glow on the outline, the
 * outer shadow and the reflection from both.
 */
export function drawEffects(shape, id, helpers) {
  if (!shape.effects) return NO_EFFECTS;
  return effectsSvg(shape.effects, { ...shape.box, rotate: shape.rotate ?? 0 }, ref => helpers.resolveColorRef(ref, "#000000") ?? "#000000", { id: `${id}-fx`, scale: shape.effectScale ?? 1 });
}

/** The color a shape's text is read against: the shape's own backdrop, else the slide's background. */
export function shapeTextGround(shape, helpers) {
  return shape.textBackdrop === undefined ? paintOf(helpers.colors.background, helpers, "#FFFFFF").color : paintOf(shape.textBackdrop, helpers, helpers.colors.background).color;
}

/** The text color of a shape: the style's preferred color where it reads at 4.5:1 on the backdrop, else the slide's text or background color (core shapeTextColor). */
export function shapeTextFill(shape, helpers) {
  const preferred = paintOf(shape.textColor, helpers, helpers.colors.text).color;
  return shapeTextColor(shapeTextGround(shape, helpers), preferred, paintOf(helpers.colors.text, helpers, "#000000").color, paintOf(helpers.colors.background, helpers, "#FFFFFF").color);
}

/** A shape block (core ComposedItem.shape). `helpers` gives the renderer's tag, colors and text drawing. */
export function renderShapeBlock(item, helpers) {
  const shape = item.shape;
  if (!shape || shape.hidden) return "";
  const id = `${helpers.idPrefix}-shape-${item.path.replace(/[^A-Za-z0-9]+/g, "-")}`, box = shape.box, defs = [], parts = [];
  const effects = drawEffects(shape, id, helpers);
  if (effects.defs) defs.push(effects.defs);
  // Paint order of a preset's paths: every path's fill first, in path order, then every path's line, in path order. A later path's
  // fill never covers an earlier path's line. ECMA-376 (Part 1, 20.1.9.15 path) gives each path its own fill and stroke but no paint
  // order across paths; this is the order PowerPoint 365 draws (qualification deck coverage-shape-presets): chartX, chartStar and
  // chartPlus list their lines first (fill="none") and the square after them (stroke="false"), and PowerPoint and Keynote draw the lines
  // over the square (slide 16); cloudCallout's overlapping bubbles each show their whole outline through the next one's fill (slide 10).
  // Of the 187 presets drawn with their defaults only these four change; in every other one the lines are already the last paths.
  const lines = [];
  shape.paths.forEach((path, index) => {
    const fill = fillPaint(shape.fill, path.fill, `${id}-fill-${index}`, box, helpers, shape, path);
    if (fill.defs) defs.push(fill.defs);
    const closed = !path.open;
    // A sketched line's path is filled within its sketched outline (core stroke.sketched), as PowerPoint fills it.
    const area = shape.stroke?.sketched?.fills[index] ?? path.d;
    if (fill.fan) {
      // The fan is clipped (antialiased) to the path it fills; its triangles overlap and are drawn without antialiasing, so the many thin
      // triangles of a curved outline meet without seams.
      defs.push(fill.fan.defs, helpers.tag("clipPath", { id: `${id}-fill-${index}-clip` }, helpers.tag("path", { d: area })));
      parts.push(helpers.tag("g", { ...HIDDEN, "clip-path": `url(#${id}-fill-${index}-clip)` }, helpers.tag("g", { "shape-rendering": "crispEdges" }, fill.fan.body)));
    }
    if (fill.fill && fill.fill !== "none") parts.push(helpers.tag("path", { ...HIDDEN, d: area, fill: fill.fill, "fill-opacity": fill.opacity !== undefined && fill.opacity < 1 ? precise(fill.opacity) : undefined }));
    if (path.stroke && shape.stroke) {
      // A sketched line (core stroke.sketched) is drawn along its sketched outline, as PowerPoint draws it.
      const stroke = strokeElements(shape.stroke, shape.stroke.sketched?.lines[index] ?? path.d, `${id}-line-${index}`, { box, closed, ends: path.ends, helpers });
      if (stroke.defs) defs.push(stroke.defs);
      lines.push(stroke.elements);
    }
  });
  parts.push(...lines);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const turn = shape.rotate ? `rotate(${number(shape.rotate)} ${number(cx)} ${number(cy)})` : "";
  const mirror = shape.flipH || shape.flipV ? `translate(${number(cx)} ${number(cy)}) scale(${shape.flipH ? -1 : 1} ${shape.flipV ? -1 : 1}) translate(${number(-cx)} ${number(-cy)})` : "";
  const outline = helpers.tag("g", { transform: [turn, mirror].filter(Boolean).join(" ") || undefined }, parts.join(""));
  let text = "";
  if (item.text && shape.textArea) {
    const area = shape.textArea, tx = area.x + area.width / 2, ty = shape.textBox.y + shape.textBox.height / 2;
    const fill = shapeTextFill(shape, helpers);
    // Text on a curve (core shape.curve) is drawn letter by letter where core placed each.
    const drawn = shape.curve ? helpers.drawCurve(item, fill, shapeTextGround(shape, helpers)) : helpers.drawText(item, area, fill, shapeTextGround(shape, helpers));
    const textTurn = [turn, shape.flipV ? `rotate(180 ${number(tx)} ${number(shape.textBox.y + shape.textBox.height / 2)})` : "", shape.textDirection === "vertical" ? `rotate(90 ${number(tx)} ${number(ty)})` : shape.textDirection === "vertical270" ? `rotate(-90 ${number(tx)} ${number(ty)})` : ""].filter(Boolean).join(" ");
    text = textTurn ? helpers.tag("g", { transform: textTurn }, drawn) : drawn;
  }
  // A decorative shape is hidden from assistive technology; alt text names the shape; otherwise its text is what is read.
  const accessible = shape.decorative ? HIDDEN : shape.alt !== undefined ? { role: "img", "aria-label": shape.alt } : {};
  const body = (defs.length ? helpers.tag("defs", {}, defs.join("")) : "") + effects.wrap(outline, text);
  const content = shape.link ? helpers.tag("a", linkAnchorAttrs(shape.link), body) : body;
  return helpers.tag("g", { ...accessible, ...helpers.trace }, content);
}

/**
 * SH-04: a connector of the slide's overlay (core ComposedConnector): its route (`paths[0]`, core's evaluation of PowerPoint's connector
 * preset in its frame) stroked with the shape stroke drawing, so dash, compound lines, the sketch and the arrowheads (`stroke.start` at
 * `from`, `stroke.end` at `to`) are drawn as on a shape's open path. A hidden connector draws nothing.
 */
export function renderConnector(connector, helpers) {
  const path = connector.paths?.[0];
  if (!path || connector.hidden || !connector.stroke) return "";
  const id = `${helpers.idPrefix}-connector-${connector.path.replace(/[^A-Za-z0-9]+/g, "-")}`;
  const stroke = strokeElements(connector.stroke, connector.stroke.sketched?.lines[0] ?? path.d, `${id}-line`, { box: connector.bounds, closed: false, ends: path.ends, helpers });
  const accessible = connector.decorative ? HIDDEN : connector.alt !== undefined ? { role: "img", "aria-label": connector.alt } : HIDDEN;
  return helpers.tag("g", { ...accessible, ...helpers.trace }, (stroke.defs ? helpers.tag("defs", {}, stroke.defs) : "") + stroke.elements);
}
