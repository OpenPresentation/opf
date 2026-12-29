// OPF's writer for shapes and text boxes (p:sp). src/package-writer.js gives every shape its id and numbers its links. `shapeWriterPlan`
// and `textWriterPlan` check every option and value and name what the writer does not know. The XML, white space included, is that of
// PptxGenJS (pptxgenjs-plus 4.3.4, MIT; see DEPENDENCY-NOTES.md), which wrote shapes before: the later rewrites in index.js find the text
// they expect. PptxGenJS read a length of 100 inches or more as EMU, so a shape far off the slide landed in its corner; here it stays off.
import {PARAGRAPH_OPTIONS, RUN_OPTIONS, colorXml, hasOnly, isColor, isFlag, isHex, isLength, isLink, isPercent, isSize, isText, linkXml, paragraphsXml, solidFillXml, unknownOption} from './text-writer.js';
import {escapeXmlText as escape} from './xml-text.js';

const EMU_PER_INCH = 914400, EMU_PER_POINT = 12700;
export const emu = value => Math.round(value * EMU_PER_INCH);
const points = value => Math.round(value * EMU_PER_POINT);
const degrees = value => Math.round((value > 360 ? value - 360 : value) * 60000);

export const isPlace = value => Number.isFinite(value), isExtent = value => isLength(value);
const isAngle = value => Number.isFinite(value) && Math.abs(value) <= 720;
const oneOf = (...values) => value => values.includes(value);
const isFillColor = value => isColor(value) || (hasOnly(value, 'baseColor', 'satMod', 'lumMod', 'lumOff') && isColor(value.baseColor) && !isHex(value.baseColor) && [value.satMod, value.lumMod, value.lumOff].every(part => part === undefined || Number.isFinite(part)));
const isStop = stop => hasOnly(stop, 'position', 'color', 'transparency') && Number.isFinite(stop.position) && isColor(stop.color) && isPercent(stop.transparency);
const isFill = value => value?.type === 'gradient' ? hasOnly(value, 'type', 'angle', 'stops') && Number.isFinite(value.angle) && value.stops.length > 1 && value.stops.every(isStop) : value?.type === 'none' ? hasOnly(value, 'type') : hasOnly(value, 'type', 'color', 'transparency') && oneOf(undefined, 'solid')(value.type) && isFillColor(value.color) && (value.transparency === undefined || isPercent(value.transparency));
const DASHES = ['solid', 'dash', 'dashDot', 'lgDash', 'lgDashDot', 'lgDashDotDot', 'sysDash', 'sysDashDot', 'sysDashDotDot', 'sysDot', 'dot'], ARROWS = ['none', 'triangle', 'arrow', 'diamond', 'oval', 'stealth'];
const LINE = {
  type: oneOf('solid', 'none'), color: isFillColor, transparency: isPercent, width: isLength, dashType: oneOf(...DASHES), cap: oneOf('flat', 'sq', 'rnd'),
  join: oneOf('round', 'bevel', 'miter'), beginArrowType: oneOf(...ARROWS), endArrowType: oneOf(...ARROWS),
};
const isLine = value => value !== null && typeof value === 'object' && unknownOption(value, LINE) === undefined;
const isPoint = point => point !== null && typeof point === 'object' && (point.close === true ? hasOnly(point, 'close')
  : point.circle !== undefined ? hasOnly(point, 'x', 'y', 'circle') && [point.x, point.y].every(Number.isFinite) && isSize(point.circle)
  : Number.isFinite(point.x) && Number.isFinite(point.y) && (point.curve === undefined ? hasOnly(point, 'x', 'y', 'moveTo') : hasOnly(point, 'x', 'y', 'curve') && point.curve.type === 'cubic' && ['x1', 'y1', 'x2', 'y2'].every(key => Number.isFinite(point.curve[key]))));

const BOX = {
  objectName: value => isText(value) && value !== '', x: isPlace, y: isPlace, w: isExtent, h: isExtent, fill: isFill, line: isLine, rotate: isAngle, flipH: isFlag, flipV: isFlag,
  rectRadius: isLength, adjust: value => value !== null && typeof value === 'object' && Object.entries(value).every(([name, entry]) => /^adj\d?$/.test(name) && Number.isSafeInteger(entry)), angleRange: value => Array.isArray(value) && value.length === 2 && value.every(isAngle), arcThicknessRatio: isLength,
};
const SHAPE_OPTIONS = {
  ...BOX, hyperlink: isLink, pathW: isSize, pathH: isSize, paths: value => Array.isArray(value) && value.every(path => Array.isArray(path) && path.every(isPoint)),
  // One path in inches, in the shape's own box, in place of `paths`.
  points: value => Array.isArray(value) && value.every(point => isPoint(point) && (point.close || (point.curve === undefined && isPlace(point.x) && isPlace(point.y)))),
  // Not written: index.js adds the description of a shape that has one.
  altText: isText,
};
const FRAME = {
  isTextBox: isFlag, wrap: isFlag, fit: oneOf('none'), valign: oneOf('top', 'middle', 'bottom'),
  // In points.
  margin: isLength,
};
const {hyperlink: _link, ...TEXT} = RUN_OPTIONS;
const TEXT_OPTIONS = {...BOX, ...FRAME, ...TEXT, ...PARAGRAPH_OPTIONS, shape: isText};
// A run may carry its text box's options too; none of them applies to a run.
const ignored = Object.fromEntries(Object.keys({...BOX, ...FRAME}).map(key => [key, () => true]));
const RUN = {...ignored, ...RUN_OPTIONS, ...PARAGRAPH_OPTIONS};

const missingOption = (options, ...keys) => keys.find(key => options[key] === undefined);
const PRESET = /^[a-zA-Z0-9]+$/;

/** What the writer needs to write a shape without text, or why it cannot: `{plan}` or `{reason}`. Takes the arguments of `addShape`. */
export function shapeWriterPlan(shape, options = {}) {
  if (!isText(shape) || !PRESET.test(shape)) return {reason: 'shape name'};
  const unknown = unknownOption(options, SHAPE_OPTIONS);
  if (unknown) return {reason: unknown};
  if (shape === 'custGeom' && options.points && !options.paths && !options.pathW && !options.pathH) {
    const paths = [options.points.map(({x, y, ...rest}) => rest.close ? rest : {...rest, x: emu(x), y: emu(y)})];
    options = {...options, points: undefined, paths, pathW: emu(options.w), pathH: emu(options.h)};
  }
  const missing = missingOption(options, 'objectName', 'x', 'y', 'w', 'h', ...(shape === 'custGeom' ? ['paths', 'pathW', 'pathH'] : []));
  if (missing) return {reason: `no option ${missing}`};
  const {line} = options;
  // A shape's outline has every property; one that is none has only those given.
  const outline = !line || line.type === 'none' ? line ?? {type: 'none'} : {...line, color: line.color || '333333', width: line.width || 1, dashType: line.dashType || 'solid'};
  return {plan: {shape, options: {...options, line: outline}}};
}

/** As shapeWriterPlan for a shape with text; takes the arguments of `addText`. */
export function textWriterPlan(text, options = {}) {
  const unknown = unknownOption(options, TEXT_OPTIONS);
  if (unknown) return {reason: unknown};
  const missing = missingOption(options, 'objectName', 'x', 'y', 'w', 'h', 'color', 'fontFace', 'fontSize', 'margin');
  if (missing) return {reason: `no option ${missing}`};
  const {shape = 'rect'} = options;
  if (!PRESET.test(shape) || shape === 'custGeom' || shape === 'line') return {reason: 'shape name'};
  if (Array.isArray(text) ? text.some(run => !hasOnly(run, 'text', 'options') || !isText(run.text)) : !isText(text)) return {reason: 'text of another form'};
  const run = Array.isArray(text) && text.map(({options: style}) => unknownOption(style, RUN)).find(Boolean);
  if (run) return {reason: `run ${run}`};
  // The text's color goes to every run without one, a link's too.
  const runs = Array.isArray(text) ? (text.length ? text : [{text: ''}]).map(({text: value, options: style}) => ({text: value, options: {...style, color: style?.color || options.color}})) : text;
  return {plan: {shape, options: {...options, line: options.line ?? {}}, text: runs}};
}

function geometryXml(shape, {rectRadius, adjust, angleRange, arcThicknessRatio, paths, pathW, pathH}, width, height) {
  if (shape !== 'custGeom') {
    const adjustments = rectRadius !== undefined ? `<a:gd name="adj" fmla="val ${Math.round(rectRadius * EMU_PER_INCH * 100000 / Math.min(width, height))}"/>`
      : adjust ? Object.entries(adjust).map(([name, value]) => `<a:gd name="${name}" fmla="val ${value}"/>`).join('')
      : !angleRange ? '' : angleRange.map((angle, index) => `<a:gd name="adj${index + 1}" fmla="val ${degrees(angle)}" />`).join('') + (arcThicknessRatio ? `<a:gd name="adj3" fmla="val ${Math.round(arcThicknessRatio * 50000)}" />` : '');
    return `<a:prstGeom prst="${shape}"><a:avLst>${adjustments}</a:avLst></a:prstGeom>`;
  }
  const at = (x, y) => `<a:pt x="${Math.round(x)}" y="${Math.round(y)}" />`;
  // A whole circle around its point, as two halves.
  const circleXml = (x, y, radius) => `<a:moveTo>${at(x + radius, y)}</a:moveTo>${[0, 10800000].map(from => `<a:arcTo wR="${Math.round(radius)}" hR="${Math.round(radius)}" stAng="${from}" swAng="10800000"/>`).join('')}<a:close />`;
  const step = ({x, y, moveTo, close, curve, circle}, index) => close ? '<a:close />' : circle ? circleXml(x, y, circle) : curve ? `<a:cubicBezTo>${at(curve.x1, curve.y1)}${at(curve.x2, curve.y2)}${at(x, y)}</a:cubicBezTo>` : moveTo || index === 0 ? `<a:moveTo>${at(x, y)}</a:moveTo>` : `<a:lnTo>${at(x, y)}</a:lnTo>`;
  return `<a:custGeom><a:avLst /><a:gdLst></a:gdLst><a:ahLst /><a:cxnLst></a:cxnLst><a:rect l="l" t="t" r="r" b="b" /><a:pathLst>${paths.map(path => `<a:path w="${Math.round(pathW)}" h="${Math.round(pathH)}">${path.map(step).join('')}</a:path>`).join('')}</a:pathLst></a:custGeom>`;
}

// Along its angle, from corner to corner of the shape's box.
const gradientXml = ({angle, stops}) => `<a:gradFill rotWithShape="1"><a:gsLst>${stops.map(stop => `<a:gs pos="${Math.round(stop.position * 100000)}">${colorXml(stop.color, stop.transparency)}</a:gs>`).join('')}</a:gsLst><a:lin ang="${Math.round(angle * 60000) % 21600000}" scaled="0"/></a:gradFill>`;
const fillXml = fill => fill?.type === 'gradient' ? gradientXml(fill) : !fill || fill.type === 'none' ? '<a:noFill/>' : solidFillXml(fill.color, fill.transparency);

function outlineXml({type, color, transparency, width, cap, dashType, join, beginArrowType, endArrowType}) {
  const end = (tag, value) => value ? `<a:${tag} type="${value}"/>` : '';
  return `<a:ln${width ? ` w="${points(width)}"` : ''}${cap ? ` cap="${cap}"` : ''}>${type !== 'none' && color ? solidFillXml(color, transparency) : ''}${dashType ? `<a:prstDash val="${dashType}"/>` : ''}${join ? `<a:${join}${join === 'miter' ? ' lim="800000"' : ''}/>` : ''}${end('headEnd', beginArrowType)}${end('tailEnd', endArrowType)}</a:ln>`;
}

const ANCHOR = {top: 't', middle: 'ctr', bottom: 'b'};
function textBodyXml(text, options, relationshipOf) {
  const inset = points(options.margin);
  const body = `<a:bodyPr wrap="${options.wrap === false ? 'none' : 'square'}" lIns="${inset}" tIns="${inset}" rIns="${inset}" bIns="${inset}" rtlCol="${options.rtlMode ? 1 : 0}" anchor="${ANCHOR[options.valign ?? 'middle']}"></a:bodyPr>`;
  return `<p:txBody>${body}${options.h === 0 && options.align ? '<a:lstStyle><a:lvl1pPr algn="l"/></a:lstStyle>' : '<a:lstStyle/>'}${paragraphsXml(text, options, relationshipOf)}</p:txBody>`;
}

/** The shape of a plan with the slide's `id` for it. `relationshipOf(hyperlink)` gives the slide's relationship number of a link. */
export function shapeXml({shape, options, text}, id, relationshipOf) {
  const {objectName, hyperlink, rotate} = options, [x, y, width, height] = [options.x, options.y, options.w, options.h].map(emu);
  const name = `id="${id}" name="${escape(objectName)}"`;
  return `<p:sp><p:nvSpPr>${hyperlink ? `<p:cNvPr ${name}>${linkXml(hyperlink, relationshipOf(hyperlink))}</p:cNvPr>` : `<p:cNvPr ${name}/>`}<p:cNvSpPr${options.isTextBox ? ' txBox="1"' : ''}/><p:nvPr></p:nvPr></p:nvSpPr>`
    + `<p:spPr><a:xfrm${options.flipH ? ' flipH="1"' : ''}${options.flipV ? ' flipV="1"' : ''}${rotate ? ` rot="${degrees(rotate)}"` : ''}><a:off x="${x}" y="${y}"/><a:ext cx="${width}" cy="${height}"/></a:xfrm>`
    + `${geometryXml(shape, options, width, height)}${fillXml(options.fill)}${outlineXml(options.line)}</p:spPr>${text === undefined ? '' : textBodyXml(text, options, relationshipOf)}</p:sp>`;
}
