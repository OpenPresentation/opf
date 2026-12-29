// SH-02: shape blocks as native PowerPoint shapes, and the stroke (a:ln) of shapes and pictures.
//
// A shape block (core ComposedItem.shape) is one native p:sp named `OPF shape <path>`: core's frame as a:xfrm (rot, flipH, flipV),
// the preset as a:prstGeom with its a:avLst (core's adjust values in DrawingML units), or a custom path as a:custGeom; the fill
// (a:noFill, a:solidFill, a:gradFill with a:lin or a:path, a:pattFill), the line (a:ln with every stroke property), the effects
// (SH-03's a:effectLst through drawEffects; an empty a:effectLst for a shape without effects, so the theme's effect style adds nothing the preview does not draw) and a
// p:style with the theme references of the shape's style, so PowerPoint shows the style as applied. The text is the shape's own
// p:txBody: core's fitted size and font, centered, at core's anchor (a:bodyPr anchor), insets (lIns, tIns, rIns, bIns) and direction
// (vert), wrapped by PowerPoint in the same text rectangle, and never autofit. Alt text is p:cNvPr descr, decorative the adec extension,
// hidden p:cNvPr hidden and the click link a:hlinkClick (the package writer writes its relationship).
//
// The package writer writes the shape with its runs (escaping, languages and run links stay its job); writeShapeBlocks then replaces its
// p:spPr, a:bodyPr and p:cNvPr in the finished slide part, before RR-96 turns the literal scheme colors into a:schemeClr (with
// a:lumMod and a:lumOff for the lighter and darker colors, theme-colors.js addTransformedColors).
import { shapeSites } from '@openpresentation/opf/composition';
import { effectsXml } from './effects.js';
import { writeFrameAlt } from './frame-alt.js';

const EMU_PER_PX = 9525;
const emu = value => Math.round(value * EMU_PER_PX);
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]));

/** OPF dash names to DrawingML a:prstDash values. */
export const PRESET_DASH_VALUES = Object.freeze({ solid: 'solid', dot: 'dot', dash: 'dash', longDash: 'lgDash', dashDot: 'dashDot', longDashDot: 'lgDashDot', longDashDotDot: 'lgDashDotDot', sysDot: 'sysDot', sysDash: 'sysDash', sysDashDot: 'sysDashDot', sysDashDotDot: 'sysDashDotDot' });
const CAPS = { flat: 'flat', round: 'rnd', square: 'sq' };
const COMPOUNDS = { single: 'sng', double: 'dbl', thickThin: 'thickThin', thinThick: 'thinThick', triple: 'tri' };
const HEAD_SIZES = { small: 'sm', medium: 'med', large: 'lg' };
const SKETCH = { curved: 'lineSketchCurved', freehand: 'lineSketchFreehand', scribble: 'lineSketchScribble' };
const SKETCH_URI = '{C807C97D-BFC1-408E-A445-0C87EB9F89A2}';
const SKETCH_NS = 'http://schemas.microsoft.com/office/drawing/2018/sketchyshapes';

/**
 * A DrawingML color element for a ColorRef: `paint(ref, fallback)` gives `{hex, alpha, scheme}` (RRGGBB, 0..1 and the slide's scheme
 * value where the reference names one) from the exporter's resolution; `alpha` multiplies in (a fill's opacity). Otherwise a literal,
 * which RR-96 rewrites where it is a scheme color.
 */
export function colorXml(ref, paint, fallback, alpha = 1) {
  const { hex, alpha: own, scheme } = paint(ref, fallback);
  const value = Math.round(own * alpha * 100000), transparency = value < 100000 ? `<a:alpha val="${value}"/>` : '';
  return scheme ? `<a:schemeClr val="${scheme}">${transparency}</a:schemeClr>` : `<a:srgbClr val="${hex}">${transparency}</a:srgbClr>`;
}

/** a:gradFill for a core ComposedGradient: a:lin at its angle (unscaled), or a:path circle, rect or shape from the center. */
export function gradientXml(gradient, paint, alpha = 1) {
  const stops = gradient.stops.map(stop => `<a:gs pos="${Math.round(stop.position * 100000)}">${colorXml(stop.color, paint, '000000', alpha)}</a:gs>`).join('');
  const shade = gradient.type === 'linear'
    ? `<a:lin ang="${Math.round((((gradient.angle % 360) + 360) % 360) * 60000)}" scaled="0"/>`
    : `<a:path path="${gradient.type === 'radial' ? 'circle' : gradient.type === 'rectangle' ? 'rect' : 'shape'}"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>`;
  return `<a:gradFill rotWithShape="1"><a:gsLst>${stops}</a:gsLst>${shade}</a:gradFill>`;
}

/** The fill of a shape (core ComposedFill). */
export function fillXml(fill, paint, context) {
  if (!fill || fill.type === 'none') return '<a:noFill/>';
  const alpha = fill.opacity ?? 1;
  if (fill.type === 'solid') return `<a:solidFill>${colorXml(fill.color, paint, context.primary, alpha)}</a:solidFill>`;
  if (fill.type === 'gradient') return gradientXml(fill.gradient, paint, alpha);
  return `<a:pattFill prst="${escape(fill.preset === 'diagStripe' ? 'wdUpDiag' : fill.preset)}"><a:fgClr>${colorXml(fill.foreground ?? 'accent1', paint, context.primary, alpha)}</a:fgClr><a:bgClr>${colorXml(fill.background ?? 'background', paint, context.background, alpha)}</a:bgClr></a:pattFill>`;
}

/**
 * a:ln for a core ComposedStroke (shapes and pictures): width, cap, compound and alignment, the solid or gradient line, the preset or
 * custom dash, the join, the arrowheads and the sketch style. A sketched line (core `stroke.sketched`) is stored as PowerPoint stores
 * it: the extension's a:custGeom is the sketched outline itself, in the frame `box`, which PowerPoint draws as stored (it does not
 * compute a sketch when it opens a file), so it draws the preview's line; it fills that geometry too, so it holds every path of the shape
 * (`paths`, core's; a picture's mask when absent): a stroked path's fill along its sketched outline, the others as they are, then the
 * sketched lines. Undefined stroke: no line.
 */
export function lineXml(stroke, paint, context, box, paths) {
  if (!stroke) return '<a:ln><a:noFill/></a:ln>';
  const fill = stroke.gradient ? gradientXml(stroke.gradient, paint) : `<a:solidFill>${colorXml(stroke.color ?? 'border', paint, context.border)}</a:solidFill>`;
  const dash = Array.isArray(stroke.dash)
    ? `<a:custDash>${pairs(stroke.dash).map(([d, sp]) => `<a:ds d="${Math.round(d * 100000)}" sp="${Math.round(sp * 100000)}"/>`).join('')}</a:custDash>`
    : `<a:prstDash val="${PRESET_DASH_VALUES[stroke.dash] ?? 'solid'}"/>`;
  const join = stroke.join === 'round' ? '<a:round/>' : stroke.join === 'bevel' ? '<a:bevel/>' : `<a:miter lim="${Math.round(stroke.miterLimit * 100000)}"/>`;
  const head = (name, value) => value ? `<a:${name} type="${value.type}" w="${HEAD_SIZES[value.width]}" len="${HEAD_SIZES[value.length]}"/>` : '';
  const sketched = stroke.sketch && stroke.sketched && box ? geometryXml({ box, paths: sketchPaths(stroke.sketched, paths) }) : undefined;
  const sketch = sketched ? `<a:extLst><a:ext uri="${SKETCH_URI}"><ask:lineSketchStyleProps xmlns:ask="${SKETCH_NS}" sd="${stroke.sketched.seed}">${sketched}<ask:type><ask:${SKETCH[stroke.sketch]}/></ask:type></ask:lineSketchStyleProps></a:ext></a:extLst>` : '';
  return `<a:ln w="${emu(stroke.width)}" cap="${CAPS[stroke.cap] ?? 'flat'}" cmpd="${COMPOUNDS[stroke.compound] ?? 'sng'}" algn="${stroke.align === 'inside' ? 'in' : 'ctr'}">${fill}${dash}${join}${head('headEnd', stroke.start)}${head('tailEnd', stroke.end)}${sketch}</a:ln>`;
}
// The paths of a sketch's a:custGeom (geometryXml): each path's fill (along its sketched outline when it has a line), then the lines.
// A picture (no paths) draws the line of its first path only, so its sketched outline is filled and stroked there, then scribble's second
// pass follows on its own.
const sketchPaths = (sketched, paths) => paths ? [
  ...paths.flatMap((path, index) => path.fill === 'none' ? [] : [{ d: sketched.fills[index] ?? path.d, fill: path.fill, stroke: false }]),
  ...sketched.lines.flatMap(line => line ? [{ d: line, fill: 'none', stroke: true }] : []),
] : [{ d: sketched.fills[0], fill: 'norm', stroke: true }, ...(sketched.lines[0].length > sketched.fills[0].length ? [{ d: sketched.lines[0].slice(sketched.fills[0].length), fill: 'none', stroke: true }] : [])];
// An odd custom dash repeats, as SVG's dasharray does.
const pairs = values => {
  const list = values.length % 2 ? [...values, ...values] : values;
  return list.flatMap((value, index) => index % 2 ? [] : [[value, list[index + 1]]]);
};

// A shape cut along its block's edge (core shape.clipped) as the outline geometryXml writes: the cut paths with the uncut shape's connection
// sites and the text rectangle, both in the frame before its flips (PowerPoint mirrors them with the geometry).
function cutGeometry(shape) {
  const { box, textRect: at, flipH, flipV } = shape;
  const x = at.x - box.x, y = at.y - box.y;
  const sites = shapeSites({ ...shape, rotate: 0, flipH: false, flipV: false })?.map(site => ({ ...site, x: site.x - box.x, y: site.y - box.y }));
  return { box, paths: shape.paths, sites, textFrame: { x: flipH ? box.width - x - at.width : x, y: flipV ? box.height - y - at.height : y, width: at.width, height: at.height } };
}

/** a:prstGeom with core's DrawingML adjust values, or a:custGeom of a custom path (core's paths, frame-relative, in EMU). */
export function geometryXml(shape) {
  if (shape.preset) {
    const gd = Object.entries(shape.avLst ?? {}).map(([name, value]) => `<a:gd name="${name}" fmla="val ${value}"/>`).join('');
    return `<a:prstGeom prst="${shape.preset}">${gd ? `<a:avLst>${gd}</a:avLst>` : '<a:avLst/>'}</a:prstGeom>`;
  }
  const { x, y, width, height } = shape.box;
  const point = (px, py) => `<a:pt x="${emu(px - x)}" y="${emu(py - y)}"/>`;
  const paths = shape.paths.map(path => {
    const tokens = path.d.match(/[MLCQAZ]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
    let xml = '', at = 0, command = '', current = [0, 0];
    const read = () => Number(tokens[at++]);
    while (at < tokens.length) {
      if (/^[A-Za-z]$/.test(tokens[at])) command = tokens[at++].toUpperCase();
      if (command === 'Z') { xml += '<a:close/>'; continue; }
      if (command === 'M') { current = [read(), read()]; xml += `<a:moveTo>${point(...current)}</a:moveTo>`; command = 'L'; continue; }
      if (command === 'L') { current = [read(), read()]; xml += `<a:lnTo>${point(...current)}</a:lnTo>`; continue; }
      if (command === 'C') { const c = [read(), read(), read(), read(), read(), read()]; current = [c[4], c[5]]; xml += `<a:cubicBezTo>${point(c[0], c[1])}${point(c[2], c[3])}${point(c[4], c[5])}</a:cubicBezTo>`; continue; }
      if (command === 'Q') { const c = [read(), read(), read(), read()]; current = [c[2], c[3]]; xml += `<a:quadBezTo>${point(c[0], c[1])}${point(c[2], c[3])}</a:quadBezTo>`; continue; }
      if (command === 'A') { const [rx, ry, , large, sweep, ex, ey] = [read(), read(), read(), read(), read(), read(), read()]; xml += arcXml(current, rx, ry, large, sweep, [ex, ey], point); current = [ex, ey]; continue; }
      at++;
    }
    const fill = path.fill === 'norm' ? '' : ` fill="${path.fill}"`;
    return `<a:path w="${emu(width)}" h="${emu(height)}"${fill}${path.stroke ? '' : ' stroke="0"'}>${xml}</a:path>`;
  }).join('');
  // `sites` and `textFrame` (a cut shape's): the preset's own connection sites, which a connector names by index, and where its text sits, in the frame.
  // Each is a guide, a share of the frame, as PowerPoint writes a freeform's: LibreOffice draws no text in a rectangle of plain numbers.
  const guides = [], guide = (name, value, of, size) => { guides.push(`<a:gd name="${name}" fmla="*/ ${emu(value)} ${of} ${Math.max(1, emu(size))}"/>`); return name; };
  const site = ({ x: sx, y: sy, angle }, index) => `<a:cxn ang="${Math.round((((angle % 360) + 360) % 360) * 60000)}"><a:pos x="${guide(`siteX${index}`, sx, 'w', width)}" y="${guide(`siteY${index}`, sy, 'h', height)}"/></a:cxn>`;
  const sites = shape.sites?.length ? `<a:cxnLst>${shape.sites.map(site).join('')}</a:cxnLst>` : '<a:cxnLst/>';
  const rect = shape.textFrame ? `<a:rect l="${guide('textL', shape.textFrame.x, 'w', width)}" t="${guide('textT', shape.textFrame.y, 'h', height)}" r="${guide('textR', shape.textFrame.x + shape.textFrame.width, 'w', width)}" b="${guide('textB', shape.textFrame.y + shape.textFrame.height, 'h', height)}"/>` : '<a:rect l="l" t="t" r="r" b="b"/>';
  return `<a:custGeom><a:avLst/>${guides.length ? `<a:gdLst>${guides.join('')}</a:gdLst>` : '<a:gdLst/>'}<a:ahLst/>${sites}${rect}<a:pathLst>${paths}</a:pathLst></a:custGeom>`;
}

// An SVG elliptical arc (axis-aligned, as core's custom paths are) as cubic Béziers.
function arcXml([x1, y1], rx, ry, large, sweep, [x2, y2], point) {
  if (!rx || !ry) return `<a:lnTo>${point(x2, y2)}</a:lnTo>`;
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  let lambda = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); lambda = 1; }
  const sign = large === sweep ? -1 : 1, factor = sign * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx) / (rx * rx * dy * dy + ry * ry * dx * dx)));
  const cx = factor * rx * dy / ry + (x1 + x2) / 2, cy = -factor * ry * dx / rx + (y1 + y2) / 2;
  const angle = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const start = angle(1, 0, (x1 - cx) / rx, (y1 - cy) / ry);
  let sweepAngle = angle((x1 - cx) / rx, (y1 - cy) / ry, (x2 - cx) / rx, (y2 - cy) / ry);
  if (!sweep && sweepAngle > 0) sweepAngle -= 2 * Math.PI; else if (sweep && sweepAngle < 0) sweepAngle += 2 * Math.PI;
  const segments = Math.ceil(Math.abs(sweepAngle) / (Math.PI / 2)), step = sweepAngle / segments, k = 4 / 3 * Math.tan(step / 4);
  let xml = '';
  for (let index = 0; index < segments; index++) {
    const a = start + index * step, b = a + step;
    const p1 = [cx + rx * (Math.cos(a) - k * Math.sin(a)), cy + ry * (Math.sin(a) + k * Math.cos(a))];
    const p2 = [cx + rx * (Math.cos(b) + k * Math.sin(b)), cy + ry * (Math.sin(b) - k * Math.cos(b))];
    xml += `<a:cubicBezTo>${point(...p1)}${point(...p2)}${point(cx + rx * Math.cos(b), cy + ry * Math.sin(b))}</a:cubicBezTo>`;
  }
  return xml;
}

/**
 * A shape's effects as SH-03's a:effectLst (effectsXml): each color the slide's ColorRef as the fill's is (with its own alpha; a lighter
 * or darker theme color becomes a:schemeClr with a:lumMod and a:lumOff when the part is written), the lengths at the canvas's scale (core
 * effectScale). A shape without effects writes an empty a:effectLst, so the theme's effect style adds nothing the preview does not draw.
 */
export function drawEffects(shape, paint) {
  if (!shape.effects) return '';
  // A color the slide's theme holds is its scheme color, as the fill's is; a shadow's black (the presets' and the object form's default)
  // that the theme does not hold is PowerPoint's own preset black, as its Shadow gallery writes it.
  return effectsXml(shape.effects, ref => { const { hex, alpha, scheme } = paint(ref, '000000'); return alpha >= 1 && scheme ? `<a:schemeClr val="${scheme}"/>` : alpha >= 1 && hex.toUpperCase() === '000000' ? '<a:prstClr val="black"/>' : `#${hex}${alpha < 1 ? Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase() : ''}`; }, { scale: shape.effectScale ?? 1 });
}

/** The p:style of a shape's theme style (core ShapeStyleLook ref); empty for style none. */
export function styleXml(ref, paint, context) {
  if (!ref) return '';
  const color = value => colorXml(value, paint, context.primary);
  return `<p:style><a:lnRef idx="${ref.line.idx}">${color(ref.line.color)}</a:lnRef><a:fillRef idx="${ref.fill.idx}">${color(ref.fill.color)}</a:fillRef><a:effectRef idx="${ref.effect.idx}">${color(ref.effect.color)}</a:effectRef><a:fontRef idx="${ref.font.idx}">${color(ref.font.color)}</a:fontRef></p:style>`;
}

/** The finished parts of a shape: p:spPr, p:style and a:bodyPr, recorded by name for writeShapeBlocks. */
export function shapeBlockRecord(shape, paint, context) {
  const geometry = geometryXml(shape.clipped ? cutGeometry(shape) : shape), box = shape.box;
  const xfrm = `<a:xfrm${shape.rotate ? ` rot="${Math.round(shape.rotate * 60000)}"` : ''}${shape.flipH ? ' flipH="1"' : ''}${shape.flipV ? ' flipV="1"' : ''}><a:off x="${emu(box.x)}" y="${emu(box.y)}"/><a:ext cx="${emu(box.width)}" cy="${emu(box.height)}"/></a:xfrm>`;
  const effects = drawEffects(shape, paint) || '<a:effectLst/>';
  const spPr = `<p:spPr>${xfrm}${geometry}${fillXml(shape.fill, paint, context)}${lineXml(shape.stroke, paint, context, shape.box, shape.paths)}${effects}</p:spPr>`;
  const insets = shape.textRect && shape.padding ? shape.padding : { left: 0, top: 0, right: 0, bottom: 0 };
  const vert = { horizontal: 'horz', vertical: 'vert', vertical270: 'vert270', stacked: 'wordArtVert' }[shape.textDirection] ?? 'horz';
  const anchor = { top: 't', middle: 'ctr', bottom: 'b' }[shape.anchor] ?? 'ctr';
  const bodyPr = `<a:bodyPr rot="0" spcFirstLastPara="0" vertOverflow="overflow" horzOverflow="overflow" vert="${vert}" wrap="${shape.textWrap === 'none' ? 'none' : 'square'}" lIns="${emu(insets.left)}" tIns="${emu(insets.top)}" rIns="${emu(insets.right)}" bIns="${emu(insets.bottom)}" numCol="1" spcCol="0" rtlCol="0" fromWordArt="0" anchor="${anchor}" anchorCtr="${shape.textWrap === 'none' ? 1 : 0}" forceAA="0" compatLnSpc="1"><a:prstTxWarp prst="textNoShape"><a:avLst/></a:prstTxWarp><a:noAutofit/></a:bodyPr>`;
  return { spPr, style: styleXml(shape.styleRef, paint, context), bodyPr, alt: shape.alt, decorative: shape.decorative === true, hidden: shape.hidden === true };
}

/** The native name of the text of a shape whose text runs along a curve: a shape of its own, in one group with the shape. */
export const curvedTextName = path => `OPF curved text ${path}`;

/**
 * The text of a shape along a curve (core shape.curve) as a shape of its own with PowerPoint's text effect (a:prstTxWarp), recorded by
 * name for writeShapeBlocks: LibreOffice drops the fill of a shape whose own text has one. It is turned with the shape, about its center.
 */
export function curvedTextRecord(shape) {
  const { warp } = shape.curve, { box } = shape, rotate = ((shape.rotate ?? 0) + (shape.flipV ? 180 : 0) + (warp.rotate ?? 0)) % 360;
  const angle = (shape.rotate ?? 0) * Math.PI / 180, cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const dx = warp.box.x + warp.box.width / 2 - cx, dy = warp.box.y + warp.box.height / 2 - cy;
  const x = cx + dx * Math.cos(angle) - dy * Math.sin(angle) - warp.box.width / 2, y = cy + dx * Math.sin(angle) + dy * Math.cos(angle) - warp.box.height / 2;
  const gd = Object.entries(warp.avLst).map(([name, value]) => `<a:gd name="${name}" fmla="val ${value}"/>`).join('');
  return {
    textBox: true,
    spPr: `<p:spPr><a:xfrm${rotate ? ` rot="${Math.round(rotate * 60000)}"` : ''}><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(warp.box.width)}" cy="${emu(warp.box.height)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>`,
    style: '',
    bodyPr: `<a:bodyPr rot="0" spcFirstLastPara="0" vertOverflow="overflow" horzOverflow="overflow" vert="horz" wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" numCol="1" spcCol="0" rtlCol="0" anchor="ctr" anchorCtr="0" compatLnSpc="1"><a:prstTxWarp prst="${warp.preset}">${gd ? `<a:avLst>${gd}</a:avLst>` : '<a:avLst/>'}</a:prstTxWarp><a:noAutofit/></a:bodyPr>`,
    hidden: shape.hidden === true,
  };
}

const HYPERLINK = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink';
const SLIDE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide';
/**
 * Give every recorded shape block with a `link` its click link: an external hyperlink relationship in its slide's rels part and
 * a:hlinkClick in its p:cNvPr (the package writer links a text shape's runs, not the shape). `entries` is the package (part name to bytes).
 */
export function linkShapeBlocks(entries, records, {decode, encode}) {
  const linked = [...(records?.entries() ?? [])].filter(([, record]) => record.link || record.slide);
  if (!linked.length) return;
  const byName = new Map(linked);
  for (const part of Object.keys(entries).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path))) {
    let xml = decode(entries[part]);
    if (!linked.some(([name]) => xml.includes(`name="${escape(name)}"`))) continue;
    const relsPath = part.replace(/^ppt\/slides\//, 'ppt/slides/_rels/') + '.rels';
    let rels = entries[relsPath] ? decode(entries[relsPath]) : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    const taken = new Set([...rels.matchAll(/\bId="([^"]+)"/g)].map(match => match[1]));
    xml = xml.replace(/<p:cNvPr\b([^>]*?\bname="([^"]+)"[^>]*?)(\/?)>/g, (match, attributes, name, close) => {
      const record = byName.get(name.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
      if (!record) return match;
      let n = 1, rid;
      do rid = `rId${n++}`; while (taken.has(rid));
      taken.add(rid);
      // FR-03: a slide link is PowerPoint's own jump: a relationship to the slide part and the hlinksldjump action.
      rels = rels.replace('</Relationships>', record.slide
        ? `<Relationship Id="${rid}" Type="${SLIDE_REL}" Target="slide${record.slide}.xml"/></Relationships>`
        : `<Relationship Id="${rid}" Type="${HYPERLINK}" Target="${escape(record.link)}" TargetMode="External"/></Relationships>`);
      const link = record.slide ? `<a:hlinkClick r:id="${rid}" action="ppaction://hlinksldjump"/>` : `<a:hlinkClick r:id="${rid}"/>`;
      return close ? `<p:cNvPr${attributes}>${link}</p:cNvPr>` : `<p:cNvPr${attributes}>${link}`;
    });
    entries[part] = encode(xml);
    entries[relsPath] = encode(rels);
  }
}

/** Replace the parts the package writer wrote for every recorded shape block (`records`: Map of object name to shapeBlockRecord) in a slide part. */
export function writeShapeBlocks(xml, records) {
  if (!records?.size) return xml;
  return xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
    const name = shape.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
    const record = name !== undefined && records.get(name.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    if (!record) return shape;
    let next = shape.replace(/<p:spPr\b[^>]*\/>|<p:spPr\b[^>]*>[\s\S]*?<\/p:spPr>/, () => record.spPr);
    next = next.replace(/<p:style>[\s\S]*?<\/p:style>/, '');
    if (record.style) next = next.replace('</p:spPr>', () => `</p:spPr>${record.style}`);
    next = next.replace(/<a:bodyPr\b[^>]*\/>|<a:bodyPr\b[^>]*>[\s\S]*?<\/a:bodyPr>/, () => record.bodyPr);
    // No text: an empty body keeps the shape's text editable in PowerPoint at its anchor and insets.
    if (!/<p:txBody>/.test(next)) next = next.replace(/<\/p:sp>$/, () => `<p:txBody>${record.bodyPr}<a:lstStyle/><a:p><a:endParaRPr lang="en-US" dirty="0"/></a:p></p:txBody></p:sp>`);
    // A shape is a shape, not a text box: the package writer marks text frames txBox="1".
    // Text along a curve is a frame of its own beside its shape, so it stays one.
    if (!record.textBox) next = next.replace(/<p:cNvSpPr txBox="1"/, '<p:cNvSpPr');
    if (record.hidden) next = next.replace(/<p:cNvPr\b([^>]*?)(\/?)>/, (match, attributes, close) => /\bhidden=/.test(attributes) ? match : `<p:cNvPr${attributes} hidden="1"${close}>`);
    if (record.decorative) next = writeFrameAlt(next, '');
    else if (record.alt !== undefined && record.alt !== '') next = writeFrameAlt(next, record.alt);
    return next;
  });
}
