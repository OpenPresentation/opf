// The building blocks of a Keynote Interchange Format document: points, colors, fills, strokes and places.
import { strToU8, zipSync } from 'fflate';
import { apply, IDENTITY } from './svg-tree.js';

/** Canvas pixels to points. */
export const pt = (value) => Number((value * 0.75).toFixed(3));
/** An object of the format, by the last part of its type identifier. */
export const typed = (type, value) => ({ type_identifier: `com.apple.apps.content-language.${type}`, ...value });

/** `#rrggbb` as a color. */
export function color(hex, alpha = 1) {
  const part = (at) => Number((Number.parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(4));
  return typed('color', { rgba: typed('color.rgba', { color_space: 'srgb', red: part(1), green: part(3), blue: part(5), alpha: Number(alpha.toFixed(3)) }) });
}
export const fill = (hex, alpha) => typed('fill', { color: color(hex, alpha) });
/** An object without a fill: the format has no word for it, and leaving it out takes the theme's. */
export const NO_FILL = fill('#ffffff', 0);

/** The nearest of Keynote's dashes to a drawn one. */
function pattern({ dash, cap, width }) {
  if (!dash) return 'solid';
  const on = dash[0] / width;
  if (cap === 'round' && on < 0.5) return 'round_dash';
  // Keynote's own dashes are short: its medium one is about twice as long as the line is wide.
  return on < 1.5 ? 'short_dash' : on < 3 ? 'medium_dash' : 'long_dash';
}
/** A drawn line's look; Keynote's thinnest line is a quarter of a point. */
export const stroke = (paint) => (paint?.stroked ? typed('stroke', { line: typed('stroke.line', { color: color(paint.stroke, paint.strokeOpacity), width: Math.max(0.25, pt(paint.width)), pattern: pattern(paint) }) }) : 'empty');

export const insets = (top, right, bottom, left) => typed('insets', { top: pt(Math.max(0, top)), right: pt(Math.max(0, right)), bottom: pt(Math.max(0, bottom)), left: pt(Math.max(0, left)) });

/** The box around a box that a matrix has moved and turned. */
export function around(box, matrix = IDENTITY) {
  const corners = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]].map(([x, y]) => apply(matrix, x, y));
  const xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
/** A box's place: its size before a turn, and the corner of the box around it after. */
export function geometry(box, matrix = IDENTITY, extra) {
  const outer = around(box, matrix), angle = -Math.atan2(matrix[1], matrix[0]) * 180 / Math.PI;
  return typed('geometry', {
    position: typed('position', { x: pt(outer.x), y: pt(outer.y) }), size: typed('size', { width: pt(Math.max(box.width, 0)), height: pt(Math.max(box.height, 0)) }),
    ...(Math.abs(angle) > 0.001 ? { angle: Number(((angle + 360) % 360).toFixed(3)) } : {}), ...extra,
  });
}

/** The document as a .keyx file. */
export function writePackage(presentation, media) {
  const files = { 'main.json': strToU8(JSON.stringify(presentation)), 'manifest.json': strToU8('{"package_version":"1.0"}'), 'presets.json': strToU8('[]') };
  for (const { path, data } of media) files[`Data/${mediaName(path)}`] = [data, { level: 0 }];
  // The same deck gives the same bytes.
  return zipSync(files, { level: 6, mtime: new Date(1980, 0, 1) });
}
export const mediaName = (path) => path.slice(path.lastIndexOf('/') + 1);
export const resource = ({ path }) => typed('resource', { indirect: typed('resource.indirect-resource', { identifier: mediaName(path), filename: mediaName(path) }) });
