// SH-02: shape blocks in the SVG preview, drawn from core's ComposedItem.shape: the evaluated preset paths with their fill modes, every
// stroke property (dash, cap, join, compound bands, inside alignment, arrowheads, gradient), gradients and patterns, rotation and flip,
// text inside the shape, accessibility and links; and the picture stroke (renamed from border).
import assert from 'node:assert/strict';
import { composeSlide } from '@openpresentation/opf/composition';
import { toPdf, toSvg } from '../dist/index.js';
import { shadeColor, strokeElements, PRESET_DASHES } from '../dist/shapes.js';

const scheme = { dark1: '#101820', light1: '#FFFFFF', dark2: '#2A3440', light2: '#E8E4DC', accent1: '#1F5AA6', accent2: '#4A7A3A', accent3: '#B05A2A', accent4: '#7A4A9A', accent5: '#C0C8D0', accent6: '#5A8A9A', hyperlink: '#1F5AA6', followedHyperlink: '#7A4A9A' };
const deck = (blocks) => ({ name: 'Shapes', language: 'en-US', design: { colorScheme: scheme }, slides: [{ title: 'Shapes', blocks }] });
const svgOf = (blocks, options = {}) => toSvg(deck(blocks), 1, options);
const item = (blocks) => composeSlide(deck(blocks).slides[0], { presentation: deck(blocks) }).items.find((entry) => entry.field === 'shape');

// A chevron with text: its outline is core's evaluated preset path, filled with accent1 (the moderate style) and lined with accent1
// 50% darker, and its text is drawn.
{
  const composed = item([{ shape: 'chevron', text: 'Plan' }]);
  const svg = svgOf([{ shape: 'chevron', text: 'Plan' }]);
  assert.ok(svg.includes(`d="${composed.shape.paths[0].d}"`), 'the chevron path is core\'s');
  assert.match(svg, /fill="#1F5AA6"/);
  assert.match(svg, /stroke="#102D53"/);
  assert.match(svg, />Plan</);
}

// Path fill modes shade the fill as PowerPoint does (sRGB tint and shade).
assert.equal(shadeColor('#2874A6', 'lighten'), '#7EACCA');
assert.equal(shadeColor('#2874A6', 'lightenLess'), '#5390B8');
assert.equal(shadeColor('#2874A6', 'darkenLess'), '#205D85');
assert.equal(shadeColor('#2874A6', 'norm'), '#2874A6');
{
  const svg = svgOf([{ shape: { name: 'cylinder', fill: '#2874A6' } }]);
  assert.match(svg, /fill="#7EACCA"/, 'the can\'s top is the lighter fill');
}

// Strokes: preset dashes in line widths, custom dashes, caps and joins; compound and inside lines as masked bands; arrowheads.
{
  const svg = svgOf([{ shape: { name: 'rectangle', stroke: { color: 'accent2', width: 4, dash: 'longDashDot', cap: 'round', join: 'bevel' }, style: 'none' } }]);
  assert.match(svg, /stroke-dasharray="32 12 4 12"/);
  assert.match(svg, /stroke-linecap="round"/);
  assert.match(svg, /stroke-linejoin="bevel"/);
  assert.deepEqual(PRESET_DASHES.sysDashDot, [3, 1, 1, 1]);
  const custom = svgOf([{ shape: { name: 'rectangle', stroke: { color: 'accent2', width: 2, dash: [4, 2] }, style: 'none' } }]);
  assert.match(custom, /stroke-dasharray="8 4"/);
  const double = svgOf([{ shape: { name: 'rectangle', stroke: { color: 'accent2', width: 12, compound: 'double' }, style: 'none' } }]);
  assert.equal((double.match(/<mask /g) ?? []).length >= 2, true, 'one mask per band of a compound line');
  const inside = svgOf([{ shape: { name: 'rectangle', stroke: { color: 'accent2', width: 8, align: 'inside' }, style: 'none' } }]);
  assert.match(inside, /<clipPath/);
  const arrows = svgOf([{ shape: { name: 'arc', fill: 'none', stroke: { color: 'accent2', width: 4, start: { type: 'oval' }, end: { type: 'triangle', width: 'large' } } } }]);
  assert.match(arrows, /<ellipse[^>]*rx="6"[^>]*ry="6"/, 'a medium oval is 3 line widths');
  assert.match(arrows, /M0 0L-12 10L-12 -10Z/, 'a large-width, medium-length triangle');
  assert.match(arrows, /<mask /, 'the line stops under the triangle');
  // A picture's line takes the same vocabulary.
  const lines = strokeElements({ color: '#000000', width: 2, dash: 'dot', cap: 'flat', join: 'miter', miterLimit: 8, compound: 'single', align: 'center' }, 'M0 0H10V10H0Z', 'x',
    { box: { x: 0, y: 0, width: 10, height: 10 }, closed: true, helpers: { tag: (name, attrs, children = '') => `<${name} ${Object.entries(attrs).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}="${v}"`).join(' ')}>${children}</${name}>`, resolveColorRef: (value, fallback) => value ?? fallback, colors: { border: '#888888' } } });
  assert.match(lines.elements, /stroke-dasharray="2 6"/);
  // #1559: each straight side is its own subpath, so the dashes start again at every corner; a curved outline stays one line.
  assert.match(lines.elements, / d="M-1 0L10 0M10 -1L10 10M11 10L0 10M0 11L0 0"/);
  const ellipse = svgOf([{ shape: { name: 'ellipse', stroke: { color: 'accent2', width: 4, dash: 'dash' }, style: 'none' } }]);
  assert.equal(ellipse.match(/<path[^>]* d="([^"]*)"[^>]*stroke-dasharray|<path[^>]*stroke-dasharray[^>]* d="([^"]*)"/).slice(1).find(Boolean).split('M').length - 1, 1, 'one dash pattern around an ellipse');
}

// Coincident authored stops make a hard edge without blending into the next regular sample.
{
  const stops = [
    { color: 'accent1', position: 0 }, { color: 'accent1', position: 0.01 },
    { color: 'light2', position: 0.01 }, { color: 'light2', position: 1 },
  ];
  const edge = /offset="0\.01" stop-color="#1F5AA6"[^>]*><stop offset="0\.01" stop-color="#E8E4DC"/;
  for (const type of ['linear', 'radial', 'rectangle', 'shape']) {
    assert.match(svgOf([{ shape: { name: 'rectangle', fill: { gradient: { type, angle: 0, stops } } } }]), edge, type);
  }
  const surface = svgOf([{ text: 'Card', surface: { shape: 'rectangle', fill: { gradient: { angle: 0, stops } } } }]);
  assert.match(surface, edge);
  const pdf = Buffer.from(await toPdf(surface)).toString('latin1');
  const bounds = /\/Bounds\[([^\]]+)\]/.exec(pdf)?.[1].split(' ');
  assert.equal(bounds?.filter(offset => Number(offset) === 0.01).length, 1, 'PDF keeps one boundary at the hard edge');
}

// Fills: gradients sampled as PowerPoint mixes them, patterns, opacity, and lighter colors.
{
  const linear = svgOf([{ shape: { name: 'rectangle', fill: { gradient: { type: 'linear', angle: 0, stops: [{ color: '#000000', position: 0 }, { color: '#FFFFFF', position: 1 }] } } } }]);
  assert.match(linear, /<linearGradient/);
  // Halfway through, smoothstep in linear light is 50% light: sRGB #BCBCBC.
  assert.match(linear, /offset="0.5" stop-color="#BCBCBC"/);
  const radial = svgOf([{ shape: { name: 'ellipse', fill: { gradient: { type: 'radial', stops: [{ color: 'light1', position: 0 }, { color: 'accent1', position: 1 }] } } } }]);
  assert.match(radial, /<radialGradient/);
  const pattern = svgOf([{ shape: { name: 'rectangle', fill: { pattern: { preset: 'smGrid', foregroundColor: 'accent1', backgroundColor: 'light1' } } } }]);
  assert.match(pattern, /<pattern [^>]*width="8"/);
  // Any other set of stops mixes straight in sRGB: at 0.5 of a black-to-white gradient that ends at 0.9, #8E8E8E (0.5 / 0.9 of the way).
  const inner = svgOf([{ shape: { name: 'rectangle', fill: { gradient: { type: 'linear', angle: 0, stops: [{ color: '#000000', position: 0 }, { color: '#FFFFFF', position: 0.9 }] } } } }]);
  assert.match(inner, /offset="0.5" stop-color="#8E8E8E"/);
  const twoStops = { stops: [{ color: 'light1', position: 0 }, { color: 'accent1', position: 1 }] };
  // A rectangle gradient is a fan of linear gradients from the center of the bounds, clipped to the path and drawn without antialiasing.
  const rectangle = svgOf([{ shape: { name: 'rectangle', fill: { gradient: { type: 'rectangle', ...twoStops } } } }]);
  assert.match(rectangle, /<clipPath id="[^"]+-fill-0-clip"/);
  assert.match(rectangle, /shape-rendering="crispEdges"/);
  assert.equal((rectangle.match(/<linearGradient [^>]*id="[^"]+-fan-\d+"/g) ?? []).length, 4);
  // A shape gradient follows the outline, centered on the filled paths' bounds: an arc's drawn quarter, not its frame.
  const arc = item([{ shape: { name: 'arc', fill: { gradient: { type: 'shape', ...twoStops } } } }]).shape;
  assert.equal(arc.shapeGradient, 'outline');
  assert.ok(Math.abs(arc.gradientBox.width - arc.box.width / 2) < 1 && Math.abs(arc.gradientBox.x - (arc.box.x + arc.box.width / 2)) < 1);
  assert.ok(arc.paths[0].gradientOutline[0].length > 3);
  // PowerPoint draws the shape gradient of the arrows (and of a custom path) as its circle gradient.
  assert.equal(item([{ shape: { name: 'rightArrow', fill: { gradient: { type: 'shape', ...twoStops } } } }]).shape.shapeGradient, 'circle');
  assert.match(svgOf([{ shape: { name: 'rightArrow', fill: { gradient: { type: 'shape', ...twoStops } } } }]), /<radialGradient/);
  // The action buttons, bevel and cube shade every part along the whole outline: each part's contour polygon is the same.
  const cube = item([{ shape: { name: 'cube', fill: { gradient: { type: 'shape', ...twoStops } } } }]).shape;
  assert.deepEqual(cube.paths[0].gradientOutline, cube.paths[1].gradientOutline);
  const faded = svgOf([{ shape: { name: 'rectangle', fill: { color: 'accent1', lighten: 0.4 }, opacity: 0.5 } }]);
  assert.match(faded, /fill-opacity="0.5"/);
  assert.match(faded, /fill="#6199E1"/);
}

// Rotation and flip turn the outline about the frame's center; the text turns but is not mirrored.
{
  const svg = svgOf([{ shape: { name: 'rightArrow', rotate: 30, flip: 'horizontal' }, text: 'Go' }]);
  assert.match(svg, /transform="rotate\(30 [\d.]+ [\d.]+\) translate\([\d.]+ [\d.]+\) scale\(-1 1\)/);
  const vertical = svgOf([{ shape: { name: 'rectangle', aspectRatio: 0.5, textDirection: 'vertical' }, text: 'Up' }]);
  assert.match(vertical, /rotate\(90 /);
}

// Accessibility and links: alt names the shape, decorative hides it, a hidden shape is not drawn, a link wraps it.
{
  assert.match(svgOf([{ shape: { name: 'rectangle', alt: 'A box' } }]), /role="img"[^>]*aria-label="A box"|aria-label="A box"[^>]*role="img"/);
  const hidden = svgOf([{ shape: { name: 'star5', fill: '#ABCDEF' }, hidden: true }]);
  assert.ok(!hidden.includes('#ABCDEF'));
  assert.match(svgOf([{ shape: { name: 'rectangle', link: 'https://example.com' }, text: 'Go' }]), /<a href="https:\/\/example.com">/);
}

// A picture's stroke (renamed from border) draws along its preset mask with every stroke property.
{
  const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9V3iWggAAAAASUVORK5CYII=';
  const svg = svgOf([{ image: { src: photo, shape: 'hexagon', stroke: { color: 'accent1', width: 3, dash: 'dash' } } }]);
  assert.match(svg, /<clipPath[^>]*><path d="M[\d.]+ [\d.]+L/);
  assert.match(svg, /stroke-dasharray="12 9"/);
  assert.match(svg, /stroke="#1F5AA6"/);
  // A sketched picture line clips the picture to its sketched outline and strokes the sketched line.
  const sketched = svgOf([{ image: { src: photo, shape: 'hexagon', stroke: { color: 'accent1', width: 3, sketch: 'scribble' } } }]);
  assert.match(sketched, /<clipPath[^>]*><path d="M[\d.-]+ [\d.-]+C/);
  assert.match(sketched, /<path [^>]*d="M[\d.-]+ [\d.-]+C[^"]*"[^>]*stroke="#1F5AA6"|<path [^>]*stroke="#1F5AA6"[^>]*d="M[\d.-]+ [\d.-]+C/);
}

// A sketched shape is filled within, and stroked along, the sketched outline core computed (the one the PPTX stores).
{
  const blocks = [{ shape: { name: 'rectangle', fill: 'accent3', stroke: { color: 'accent1', width: 3, sketch: 'freehand' } } }];
  const { sketched } = item(blocks).shape.stroke;
  const svg = svgOf(blocks);
  assert.ok(svg.includes(`d="${sketched.fills[0]}"`));
  assert.ok(svg.includes(`d="${sketched.lines[0]}"`));
}

console.log('sh-02 shapes: ok');
