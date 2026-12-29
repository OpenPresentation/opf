// A background that is a drawing in the deck's colors (core `backgroundImage.drawing`, an asset's `drawing`): its marks as native shapes.
//
// Each mark is one freeform (a:custGeom) filled and stroked in theme colors: an accent stays that accent, and a mark in the slide's text or
// background color is written as tx1 or bg1, so a change of color scheme or of background style (Design > Variants) in PowerPoint
// recolors the drawing with the slide. The shapes stand behind everything and move to the slide master or a layout (master-furniture.js),
// where they cannot be picked up by accident. Import knows them by name: the deck's record gives the background back.
import {parseDrawing} from '@openpresentation/opf/composition';
import {schemeColorValue} from './theme-colors.js';

const EMU = 9525, CAPS = {round: 'rnd', square: 'sq', butt: 'flat'};
const NAME = /^OPF background drawing(?: slides\.\d+)? \d+$/;
/** The name of a drawing's shape: on its slide, and on the master or layout it moves to (no `slide`). */
export const drawingShapeName = (index, slide) => `OPF background drawing ${slide === undefined ? '' : `slides.${slide} `}${index}`;
export const isDrawingShape = name => NAME.test(String(name));

/**
 * The native marks of a picture background, or undefined when it is drawn as a picture: it has no drawing, or a setting (opacity, recolor,
 * alt text) that applies to the picture as a whole.
 */
export function nativeDrawing(background) {
  if (!background?.drawing || background.recolor || (background.opacity ?? 1) < 1 || background.alt) return undefined;
  return parseDrawing(background.drawing.svg);
}

/** The least box around a path, its curves included: SVG lays a gradient over it, and PowerPoint over the shape. */
function pathBox(commands) {
  const xs = [], ys = [];
  let last = [0, 0], start = last;
  for (const [kind, ...values] of commands) {
    if (kind === 'Z') { last = start; continue; }
    const end = values.slice(-2);
    if (kind === 'C') for (const [axis, into] of [[0, xs], [1, ys]]) {
      const [p0, p1, p2, p3] = [last[axis], values[axis], values[2 + axis], values[4 + axis]];
      const a = 3 * (p3 - 3 * p2 + 3 * p1 - p0), b = 6 * (p2 - 2 * p1 + p0), c = 3 * (p1 - p0), root = Math.sqrt(Math.max(0, b * b - 4 * a * c));
      for (const t of Math.abs(a) < 1e-9 ? [-c / b] : [(-b + root) / (2 * a), (-b - root) / (2 * a)]) if (t > 0 && t < 1) into.push((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3);
    }
    if (kind === 'M') start = end;
    xs.push(end[0]); ys.push(end[1]);
    last = end;
  }
  const x = Math.min(...xs), y = Math.min(...ys);
  return {x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y};
}

/**
 * An SVG gradient over a box as DrawingML's: the angle whose lines of equal color are SVG's once the box is stretched, and the stops along
 * the run from corner to corner that PowerPoint gives that angle.
 */
export function boxGradient({from, to, stops}, {width, height}) {
  const run = [to[0] - from[0], to[1] - from[1]], length = run[0] ** 2 + run[1] ** 2 || 1;
  const across = [run[0] / width, run[1] / height], angle = (Math.atan2(across[1], across[0]) * 180 / Math.PI + 360) % 360;
  const at = (x, y) => ((x - from[0]) * run[0] + (y - from[1]) * run[1]) / length;
  const first = at(run[0] < 0 ? 1 : 0, run[1] < 0 ? 1 : 0), last = at(run[0] < 0 ? 0 : 1, run[1] < 0 ? 0 : 1);
  return {angle, stops: stops.map(stop => ({...stop, position: Math.max(0, Math.min(1, (stop.position - first) / (last - first || 1)))}))};
}

/** Draw the marks behind everything else on the slide; returns their names in paint order. */
export function addBackgroundDrawing(slide, drawing, background, slideIndex, context) {
  const place = background.picture.image, scale = place.width / drawing.width, {colors} = background.drawing;
  const color = name => schemeColorValue(name, colors[name], context, {vendor: true}) ?? colors[name].slice(1);
  const paint = ({color: name, opacity}) => ({color: color(name), transparency: Math.round((1 - opacity) * 100000) / 1000});
  return drawing.marks.map(({commands, fill, stroke}, index) => {
    // A gradient is laid over the mark's own box; the other marks keep the drawing's, which a line across the slide cannot leave empty.
    const box = fill?.stops ? pathBox(commands) : {x: 0, y: 0, width: drawing.width, height: drawing.height}, objectName = drawingShapeName(index, slideIndex);
    const x = value => Math.round((value - box.x) * scale * EMU), y = value => Math.round((value - box.y) * scale * EMU), points = [];
    let start;
    commands.forEach(([kind, ...values], at) => {
      if (kind === 'Z') { points.push({close: true}); return; }
      const [endX, endY] = values.slice(-2), end = {x: x(endX), y: y(endY)};
      // PowerPoint drops a path that draws on after a close without a move.
      if (kind !== 'M' && commands[at - 1]?.[0] === 'Z') points.push(start);
      if (kind === 'M') points.push(start = {...end, moveTo: true});
      else points.push(kind === 'C' ? {...end, curve: {type: 'cubic', x1: x(values[0]), y1: y(values[1]), x2: x(values[2]), y2: y(values[3])}} : end);
    });
    const gradient = fill?.stops ? boxGradient(fill, box) : undefined;
    slide.addShape('custGeom', {
      x: (place.x + box.x * scale) / 96, y: (place.y + box.y * scale) / 96, w: box.width * scale / 96, h: box.height * scale / 96,
      pathW: Math.round(box.width * scale * EMU), pathH: Math.round(box.height * scale * EMU), paths: [points], objectName,
      fill: gradient ? {type: 'gradient', angle: gradient.angle, stops: gradient.stops.map(stop => ({position: stop.position, ...paint(stop)}))} : fill ? paint(fill) : {type: 'none'},
      line: stroke ? {...paint(stroke), width: stroke.width * scale * .75, cap: CAPS[stroke.cap], join: stroke.join} : {type: 'none'},
    });
    return objectName;
  });
}

/** How many shapes of a background drawing a slide shows: its own, its layout's and its master's. `relationships(path)` gives a part's by id. */
export function shownDrawingShapes(entries, slidePath, relationships) {
  const decoder = new TextDecoder(), kinds = ['/slideLayout', '/slideMaster'];
  let count = 0;
  for (let path = slidePath, level = 0; path && entries[path]; level += 1) {
    const xml = decoder.decode(entries[path]);
    for (const [, name] of xml.matchAll(/<p:cNvPr\b[^>]*\bname="([^"]*)"/g)) if (isDrawingShape(name)) count += 1;
    if (level === kinds.length || /<p:(?:sld|sldLayout)\b[^>]*\bshowMasterSp="(?:0|false)"/.test(xml)) break;
    path = [...relationships(path).values()].find(rel => rel.type.endsWith(kinds[level]))?.path;
  }
  return count;
}
