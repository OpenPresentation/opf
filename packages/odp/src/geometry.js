// Outlines: an SVG path, rectangle, circle, line or polygon as absolute moves, lines and cubic curves, which
// OpenDocument's `svg:d` and `draw:enhanced-path` both hold and every reader draws the same way (no arcs).
import { apply } from './svg-tree.js';

const COUNT = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** An SVG arc as cubic curves (SVG 1.1 F.6.5, one curve per quarter turn). */
function arcCurves(x1, y1, rx, ry, turn, large, sweep, x2, y2) {
  if (!rx || !ry) return [['L', x2, y2]];
  if (x1 === x2 && y1 === y2) return [];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const phi = turn * Math.PI / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, px = cos * dx + sin * dy, py = -sin * dx + cos * dy;
  const size = px * px / (rx * rx) + py * py / (ry * ry);
  if (size > 1) { rx *= Math.sqrt(size); ry *= Math.sqrt(size); }
  const under = Math.max(0, (rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px) / (rx * rx * py * py + ry * ry * px * px));
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(under), cxp = factor * rx * py / ry, cyp = -factor * ry * px / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const start = Math.atan2((py - cyp) / ry, (px - cxp) / rx);
  let delta = Math.atan2((-py - cyp) / ry, (-px - cxp) / rx) - start;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9)), step = delta / steps, k = 4 / 3 * Math.tan(step / 4);
  const at = (a, da) => {
    const ux = Math.cos(a) - da * Math.sin(a), uy = Math.sin(a) + da * Math.cos(a);
    return [cx + rx * cos * ux - ry * sin * uy, cy + rx * sin * ux + ry * cos * uy];
  };
  return Array.from({ length: steps }, (_, i) => {
    const a = start + i * step, b = a + step;
    return ['C', ...at(a, k), ...at(b, -k), ...(i === steps - 1 ? [x2, y2] : at(b, 0))];
  });
}

/** An SVG path as absolute `M`, `L`, `C` and `Z` commands. */
export function pathCommands(d) {
  const tokens = String(d ?? '').match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
  const out = [];
  let x = 0, y = 0, startX = 0, startY = 0, i = 0, command = '', previous = '', controlX = 0, controlY = 0;
  while (i < tokens.length) {
    if (/^[a-z]$/i.test(tokens[i])) command = tokens[i++];
    const kind = command.toUpperCase(), relative = command !== kind, count = COUNT[kind];
    if (count === undefined) break;
    if (kind === 'Z') { out.push(['Z']); x = startX; y = startY; previous = 'Z'; continue; }
    const n = tokens.slice(i, i + count).map(Number);
    if (n.length < count) break;
    i += count;
    const ox = relative ? x : 0, oy = relative ? y : 0;
    if (kind === 'M') { x = ox + n[0]; y = oy + n[1]; startX = x; startY = y; out.push(['M', x, y]); command = relative ? 'l' : 'L'; }
    else if (kind === 'L') { x = ox + n[0]; y = oy + n[1]; out.push(['L', x, y]); }
    else if (kind === 'H') { x = ox + n[0]; out.push(['L', x, y]); }
    else if (kind === 'V') { y = oy + n[0]; out.push(['L', x, y]); }
    else if (kind === 'C' || kind === 'S') {
      const [c1x, c1y] = kind === 'C' ? [ox + n[0], oy + n[1]] : /[CS]/.test(previous) ? [2 * x - controlX, 2 * y - controlY] : [x, y];
      const rest = kind === 'C' ? n.slice(2) : n;
      controlX = ox + rest[0]; controlY = oy + rest[1]; x = ox + rest[2]; y = oy + rest[3];
      out.push(['C', c1x, c1y, controlX, controlY, x, y]);
    } else if (kind === 'Q' || kind === 'T') {
      const [qx, qy] = kind === 'Q' ? [ox + n[0], oy + n[1]] : /[QT]/.test(previous) ? [2 * x - controlX, 2 * y - controlY] : [x, y];
      const ex = ox + n[count - 2], ey = oy + n[count - 1];
      out.push(['C', x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), ex + 2 / 3 * (qx - ex), ey + 2 / 3 * (qy - ey), ex, ey]);
      controlX = qx; controlY = qy; x = ex; y = ey;
    } else if (kind === 'A') {
      const ex = ox + n[5], ey = oy + n[6];
      out.push(...arcCurves(x, y, n[0], n[1], n[2], Boolean(n[3]), Boolean(n[4]), ex, ey));
      x = ex; y = ey;
    }
    previous = kind;
  }
  return out;
}

const KAPPA = 0.5522847498;
function ellipseCommands(cx, cy, rx, ry) {
  const kx = rx * KAPPA, ky = ry * KAPPA;
  return [['M', cx - rx, cy], ['C', cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry], ['C', cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy],
    ['C', cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry], ['C', cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy], ['Z']];
}
function rectCommands(x, y, w, h, rx, ry) {
  if (!(rx > 0 && ry > 0)) return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
  const kx = rx * (1 - KAPPA), ky = ry * (1 - KAPPA), r = x + w, b = y + h;
  return [['M', x + rx, y], ['L', r - rx, y], ['C', r - kx, y, r, y + ky, r, y + ry], ['L', r, b - ry], ['C', r, b - ky, r - kx, b, r - rx, b],
    ['L', x + rx, b], ['C', x + kx, b, x, b - ky, x, b - ry], ['L', x, y + ry], ['C', x, y + ky, x + kx, y, x + rx, y], ['Z']];
}

const number = (node, key) => Number(node.attributes[key] ?? 0) || 0;
export const GEOMETRY = new Set(['rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path']);

/** What a drawn element outlines, in its own coordinates: `{ kind, commands, box }`. */
export function outlineOf(node) {
  const a = node.attributes;
  if (node.name === 'rect') {
    const rx = number(node, a.rx === undefined ? 'ry' : 'rx'), ry = number(node, a.ry === undefined ? 'rx' : 'ry');
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((key) => number(node, key));
    return { kind: 'rect', radius: Math.min(rx, width / 2, height / 2), even: rx === ry, commands: rectCommands(x, y, width, height, rx, ry) };
  }
  if (node.name === 'circle') return { kind: 'ellipse', commands: ellipseCommands(number(node, 'cx'), number(node, 'cy'), number(node, 'r'), number(node, 'r')) };
  if (node.name === 'ellipse') return { kind: 'ellipse', commands: ellipseCommands(number(node, 'cx'), number(node, 'cy'), number(node, 'rx'), number(node, 'ry')) };
  if (node.name === 'line') return { kind: 'line', commands: [['M', number(node, 'x1'), number(node, 'y1')], ['L', number(node, 'x2'), number(node, 'y2')]] };
  if (node.name === 'path') return { kind: 'path', commands: pathCommands(a.d) };
  const points = (a.points ?? '').split(/[\s,]+/).filter(Boolean).map(Number), commands = [];
  for (let i = 0; i + 1 < points.length; i += 2) commands.push([i ? 'L' : 'M', points[i], points[i + 1]]);
  if (node.name === 'polygon') commands.push(['Z']);
  return { kind: 'path', commands };
}

export const transformCommands = (commands, matrix) => commands.map(([name, ...values]) => {
  const out = [name];
  for (let i = 0; i < values.length; i += 2) out.push(...apply(matrix, values[i], values[i + 1]));
  return out;
});

/** The box an outline spans: its ends and the turning points of its curves. */
export function commandsBox(commands) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity, x = 0, y = 0;
  const add = (px, py) => { left = Math.min(left, px); right = Math.max(right, px); top = Math.min(top, py); bottom = Math.max(bottom, py); };
  const turns = (p0, p1, p2, p3) => {
    const a = -p0 + 3 * p1 - 3 * p2 + p3, b = 2 * (p0 - 2 * p1 + p2), c = p1 - p0, out = [];
    if (Math.abs(a) < 1e-9) { if (Math.abs(b) > 1e-9) out.push(-c / b); }
    else { const root = b * b - 4 * a * c; if (root >= 0) out.push((-b + Math.sqrt(root)) / (2 * a), (-b - Math.sqrt(root)) / (2 * a)); }
    return out.filter((t) => t > 0 && t < 1);
  };
  const point = (t, p0, p1, p2, p3) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
  for (const [name, ...n] of commands) {
    if (name === 'Z') continue;
    if (name === 'C') {
      for (const t of [...turns(x, n[0], n[2], n[4]), ...turns(y, n[1], n[3], n[5])]) add(point(t, x, n[0], n[2], n[4]), point(t, y, n[1], n[3], n[5]));
    }
    x = n[n.length - 2]; y = n[n.length - 1];
    add(x, y);
  }
  return Number.isFinite(left) ? { x: left, y: top, width: right - left, height: bottom - top } : undefined;
}

/** `svg:d` of an outline in a box, in whole units of a hundredth of a pixel from the box's corner. */
export const commandsData = (commands, box, separator = '') => commands.map(([name, ...values]) => name + separator + values.map((value, i) => Math.round((value - (i % 2 ? box.y : box.x)) * 100)).join(' ')).join(separator);

// ── Paths as a file wrote them ──────────────────────────────────────────────────────────────────────────
const PATH_ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0 };
/**
 * The box an SVG path's points (ends and control points) span, in its own units, or undefined for a path this reader
 * does not measure (an arc, a malformed one). The path itself is kept as written; OPF takes it with this box as viewBox.
 */
export function pathBox(d) {
  const tokens = String(d ?? '').match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
  if (!tokens?.length || !/^[Mm]$/.test(tokens[0])) return undefined;
  let x = 0, y = 0, startX = 0, startY = 0, command = '', i = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const add = (px, py) => { minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py); };
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) command = tokens[i++];
    const upper = command.toUpperCase(), relative = command !== upper, count = PATH_ARGS[upper];
    if (count === undefined) return undefined;
    if (upper === 'Z') { x = startX; y = startY; command = ''; continue; }
    const args = tokens.slice(i, i + count).map(Number);
    if (args.length < count || args.some((value) => !Number.isFinite(value))) return undefined;
    i += count;
    if (upper === 'H') { x = relative ? x + args[0] : args[0]; add(x, y); continue; }
    if (upper === 'V') { y = relative ? y + args[0] : args[0]; add(x, y); continue; }
    for (let k = 0; k < count; k += 2) add(relative ? x + args[k] : args[k], relative ? y + args[k + 1] : args[k + 1]);
    x = relative ? x + args[count - 2] : args[count - 2]; y = relative ? y + args[count - 1] : args[count - 1];
    if (upper === 'M') { startX = x; startY = y; command = relative ? 'l' : 'L'; }
  }
  return Number.isFinite(minX) ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : undefined;
}
