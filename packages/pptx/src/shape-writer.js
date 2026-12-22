// OPF's own writer for shapes and text boxes (p:sp). It replaces the output of the vendored PptxGenJS fork: the fork still gives every
// object its place in the slide, its id and the relationships of its links, from a stand-in shape, and `attachOwnShapes` puts this
// writer's shape in its place before any other rewrite of the slide.
//
// A shape is written whole by one writer. `shapeWriterPlan` and `textWriterPlan` name the reason a shape is not covered, and
// test/shape-writer.mjs and scripts/compare-writers.mjs report every shape the fork still writes. The XML is byte-identical to the
// fork's (pptxgenjs-plus 4.3.4, MIT, vendor/pptxgenjs/LICENSE) after src/vendor-compat.js, its white space included, so the change of
// writer changes no exported file and every later rewrite in index.js finds the text it expects.
import {PARAGRAPH_OPTIONS, RUN_OPTIONS, hasOnly, isColor, isFlag, isHex, isLength, isLink, isPercent, isSize, isText, linkXml, paragraphsXml, solidFillXml, unknownOption} from './text-writer.js';
import {escapeXmlText as escape} from './xml-text.js';

/** Internal option of toPptx for the comparison tools, not public API; as CHART_WRITER (chart-writer.js), with `{shape, covered, reason}`. */
export const SHAPE_WRITER = Symbol.for('@openpresentation/opf-pptx/shape-writer');

const EMU_PER_INCH = 914400, EMU_PER_POINT = 12700;
export const emu = value => Math.round(value * EMU_PER_INCH);
const points = value => Math.round(value * EMU_PER_POINT);
const degrees = value => Math.round((value > 360 ? value - 360 : value) * 60000);

// The fork reads a length of 100 or more as EMU.
export const isPlace = value => Number.isFinite(value) && Math.abs(value) < 100, isExtent = value => isLength(value) && value < 100;
const isAngle = value => Number.isFinite(value) && Math.abs(value) <= 720;
const oneOf = (...values) => value => values.includes(value);
const isFillColor = value => isColor(value) || (hasOnly(value, 'baseColor', 'lumMod', 'lumOff') && isColor(value.baseColor) && !isHex(value.baseColor) && [value.lumMod, value.lumOff].every(part => part === undefined || Number.isFinite(part)));
const isFill = value => value?.type === 'none' ? hasOnly(value, 'type') : hasOnly(value, 'type', 'color', 'transparency') && oneOf(undefined, 'solid')(value.type) && isFillColor(value.color) && (value.transparency === undefined || isPercent(value.transparency));
const DASHES = ['solid', 'dash', 'dashDot', 'lgDash', 'lgDashDot', 'lgDashDotDot', 'sysDash', 'sysDashDot', 'sysDashDotDot', 'sysDot', 'dot'], ARROWS = ['none', 'triangle', 'arrow', 'diamond', 'oval', 'stealth'];
const LINE = {
  type: oneOf('solid', 'none'), color: isColor, transparency: isPercent, width: isLength, dashType: oneOf(...DASHES), cap: oneOf('flat', 'sq', 'rnd'),
  join: oneOf('round', 'bevel', 'miter'), beginArrowType: oneOf(...ARROWS), endArrowType: oneOf(...ARROWS),
};
const isLine = value => value !== null && typeof value === 'object' && unknownOption(value, LINE) === undefined;
const isPoint = point => point !== null && typeof point === 'object' && (point.close === true ? hasOnly(point, 'close')
  : Number.isFinite(point.x) && Number.isFinite(point.y) && (point.curve === undefined ? hasOnly(point, 'x', 'y', 'moveTo') : hasOnly(point, 'x', 'y', 'curve') && point.curve.type === 'cubic' && ['x1', 'y1', 'x2', 'y2'].every(key => Number.isFinite(point.curve[key]))));

const BOX = {
  objectName: value => isText(value) && value !== '', x: isPlace, y: isPlace, w: isExtent, h: isExtent, fill: isFill, line: isLine, rotate: isAngle, flipH: isFlag, flipV: isFlag,
  rectRadius: isLength, angleRange: value => Array.isArray(value) && value.length === 2 && value.every(isAngle), arcThicknessRatio: isLength,
};
const SHAPE_OPTIONS = {
  ...BOX, hyperlink: isLink, pathW: isSize, pathH: isSize, paths: value => Array.isArray(value) && value.every(path => Array.isArray(path) && path.every(isPoint)),
  // One path in inches, in the shape's own box, in place of `paths`.
  points: value => Array.isArray(value) && value.every(point => isPoint(point) && (point.close || (point.curve === undefined && isPlace(point.x) && isPlace(point.y)))),
  // The fork writes no description on a shape.
  altText: isText,
};
const FRAME = {
  isTextBox: isFlag, wrap: isFlag, fit: oneOf('none'), valign: oneOf('top', 'middle', 'bottom'),
  // In points; the fork reads a margin under a point as inches.
  margin: value => value === 0 || (isLength(value) && value >= 1),
};
const {hyperlink: _link, ...TEXT} = RUN_OPTIONS;
const TEXT_OPTIONS = {...BOX, ...FRAME, ...TEXT, ...PARAGRAPH_OPTIONS, shape: isText};
// A run may carry its text box's options too; the fork reads none of them from a run.
const ignored = Object.fromEntries(Object.keys({...BOX, ...FRAME}).map(key => [key, () => true]));
const RUN = {...ignored, ...RUN_OPTIONS, ...PARAGRAPH_OPTIONS};

const missingOption = (options, ...keys) => keys.find(key => options[key] === undefined);
const PRESET = /^[a-zA-Z0-9]+$/;

/** What the writer needs to write a shape without text, or why it does not: `{plan}` or `{reason}`. Takes the arguments of `addShape`. */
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
  // Copied, because the fork writes into the options it is given. The text's color goes to every run without one, a link's too.
  const runs = Array.isArray(text) ? (text.length ? text : [{text: ''}]).map(({text: value, options: style}) => ({text: value, options: {...style, color: style?.color || options.color}})) : text;
  return {plan: {shape, options: {...options, line: options.line ?? {}}, text: runs}};
}

function geometryXml(shape, {rectRadius, angleRange, arcThicknessRatio, paths, pathW, pathH}, width, height) {
  if (shape !== 'custGeom') {
    const adjustments = rectRadius !== undefined ? `<a:gd name="adj" fmla="val ${Math.round(rectRadius * EMU_PER_INCH * 100000 / Math.min(width, height))}"/>`
      : !angleRange ? '' : angleRange.map((angle, index) => `<a:gd name="adj${index + 1}" fmla="val ${degrees(angle)}" />`).join('') + (arcThicknessRatio ? `<a:gd name="adj3" fmla="val ${Math.round(arcThicknessRatio * 50000)}" />` : '');
    return `<a:prstGeom prst="${shape}"><a:avLst>${adjustments}</a:avLst></a:prstGeom>`;
  }
  const at = (x, y) => `<a:pt x="${Math.round(x)}" y="${Math.round(y)}" />`;
  const step = ({x, y, moveTo, close, curve}, index) => close ? '<a:close />' : curve ? `<a:cubicBezTo>${at(curve.x1, curve.y1)}${at(curve.x2, curve.y2)}${at(x, y)}</a:cubicBezTo>` : moveTo || index === 0 ? `<a:moveTo>${at(x, y)}</a:moveTo>` : `<a:lnTo>${at(x, y)}</a:lnTo>`;
  return `<a:custGeom><a:avLst /><a:gdLst></a:gdLst><a:ahLst /><a:cxnLst></a:cxnLst><a:rect l="l" t="t" r="r" b="b" /><a:pathLst>${paths.map(path => `<a:path w="${Math.round(pathW)}" h="${Math.round(pathH)}">${path.map(step).join('')}</a:path>`).join('')}</a:pathLst></a:custGeom>`;
}

const fillXml = fill => !fill || fill.type === 'none' ? '<a:noFill/>' : solidFillXml(fill.color, fill.transparency);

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

const STAND_IN = 'OPF stand-in ';
export const standInName = number => `${STAND_IN}${number}`;

/** Puts OPF's own shapes (`shapes`: from a stand-in's name to the function that writes the shape with an id) in the place of their stand-ins, in one slide's XML; takes each out of `shapes`. */
export function attachOwnShapes(xml, shapes) {
  return xml.replace(/<p:sp><p:nvSpPr><p:cNvPr id="(\d+)" name="(OPF stand-in \d+)"[\s\S]*?<\/p:sp>/g, (standIn, id, name) => {
    const write = shapes.get(name);
    if (!write) return standIn;
    shapes.delete(name);
    return write(id);
  });
}
