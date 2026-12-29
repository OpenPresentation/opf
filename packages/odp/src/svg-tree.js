// Reads the renderer's SVG of one slide into a small tree: each element with its attributes, the presentation
// attributes it inherits, and the transform it is drawn under. toOdp writes OpenDocument objects from this tree, so an
// .odp has every object where OPF's own drawing has it.
import { parseXml } from '@rgrove/parse-xml';

/** Attributes a child takes from its parents. `opacity` is not inherited: it multiplies. */
const INHERITED = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
  'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'text-decoration', 'direction', 'lang'];

const TEXT = new Set(['text', 'tspan', 'title', 'desc', 'style']);

export const IDENTITY = [1, 0, 0, 1, 0, 0];
/** The matrix of `a` applied after `b` (SVG order: the parent's transform is `a`). */
export const multiply = (a, b) => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
export const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** An SVG `transform` value as a matrix. */
export function matrixOf(value) {
  let matrix = IDENTITY;
  for (const [, name, list] of String(value ?? '').matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const n = list.split(/[\s,]+/).filter(Boolean).map(Number);
    let next = IDENTITY;
    if (name === 'matrix' && n.length === 6) next = n;
    else if (name === 'translate') next = [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0];
    else if (name === 'scale') next = [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0];
    else if (name === 'rotate') {
      const angle = (n[0] ?? 0) * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle), x = n[1] ?? 0, y = n[2] ?? 0;
      next = [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y];
    } else if (name === 'skewX') next = [1, 0, Math.tan((n[0] ?? 0) * Math.PI / 180), 1, 0, 0];
    else if (name === 'skewY') next = [1, Math.tan((n[0] ?? 0) * Math.PI / 180), 0, 1, 0, 0];
    matrix = multiply(matrix, next);
  }
  return matrix;
}

/** `{ root, source, defs }`: the drawn tree, the SVG's text and its definitions by id. */
export function readSlideSvg(svg) {
  const parsed = parseXml(svg, { includeOffsets: true }).root;
  const definitions = new Map();
  const visit = (node, inherited, matrix, opacity, parent) => {
    const attributes = node.attributes, style = { ...inherited };
    for (const key of INHERITED) if (attributes[key] !== undefined) style[key] = attributes[key];
    let own = attributes.transform ? multiply(matrix, matrixOf(attributes.transform)) : matrix;
    // A drawing inside the slide's (a cropped picture) has its own origin.
    if (node.name === 'svg' && parent) own = multiply(own, [1, 0, 0, 1, Number(attributes.x ?? 0), Number(attributes.y ?? 0)]);
    const out = {
      name: node.name, attributes, style, matrix: own, opacity: opacity * (attributes.opacity === undefined ? 1 : Number(attributes.opacity)),
      parent, start: node.start, end: node.end, children: [],
    };
    if (attributes.id) definitions.set(attributes.id, out);
    for (const child of node.children) {
      if (child.type === 'element') out.children.push(visit(child, style, own, out.opacity, out));
      // The line breaks between the renderer's elements draw nothing; only text elements hold characters.
      else if ((child.type === 'text' || child.type === 'cdata') && (TEXT.has(node.name) || (node.name === 'a' && TEXT.has(parent?.name)))) out.children.push({ name: '#text', text: child.text, children: [], attributes: {} });
    }
    return out;
  };
  const root = visit(parsed, {}, IDENTITY, 1, undefined);
  return { root, source: svg, definitions };
}

export const textOf = (node) => (node.name === '#text' ? node.text : node.children.map(textOf).join(''));
export function* descendants(node) {
  for (const child of node.children) { yield child; yield* descendants(child); }
}

/** `#abc` or `#aabbcc` as six lower-case digits, or undefined. */
export function color(value) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value ?? '')?.[1];
  if (!hex) return undefined;
  return `#${hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex}`.toLowerCase();
}
