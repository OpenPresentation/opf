// opf#2065: text on a see-through background. A dark variant the design names lies under the background; without one the page's white does,
// and the text takes the color that reads on what the slide shows.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { toSvg } from '../dist/svg.js';

const rgb = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const luminance = (channels) => channels.map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
const mix = (over, under, opacity) => rgb(over).map((value, index) => value * opacity + rgb(under)[index] * (1 - opacity));
const contrast = (hex, ground) => { const [a, b] = [luminance(rgb(hex)), luminance(ground)]; return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
const scheme = gallery.colorSchemes['forest-green'];
const slide = (background, variant) => toSvg({ name: 'x', design: { colorScheme: 'forest-green', ...(variant ? { variant } : {}), background }, slides: [{ title: 'T', text: 'b' }] }, 1, { catalogs: [gallery] });
const rects = (svg) => [...svg.matchAll(/<rect\b[^>]*width="1280"[^>]*>/g)].map(([rect]) => ({ fill: /fill="([^"]+)"/.exec(rect)[1], opacity: Number(/opacity="([^"]+)"/.exec(rect)?.[1] ?? 1) }));
const text = (svg) => /<text\b[^>]*fill="([^"]+)"/.exec(svg)?.[1] ?? /<tspan\b[^>]*fill="([^"]+)"/.exec(svg)[1];
const upper = (value) => value.toUpperCase();

const named = slide({ color: 'accent2', opacity: 0.25 }, 'dark1');
assert.deepEqual(rects(named).slice(0, 2), [{ fill: upper(scheme.dark1), opacity: 1 }, { fill: upper(scheme.accent2), opacity: 0.25 }]);
assert.equal(upper(text(named)), upper(scheme.light1));
assert.ok(contrast(text(named), mix(scheme.accent2, scheme.dark1, 0.25)) >= 4.5);

for (const background of [
  { opacity: 0.4, gradient: { type: 'linear', angle: 45, stops: [{ color: 'accent1', position: 0 }, { color: 'accent3', position: 1 }] } },
  { opacity: 0.4, pattern: { preset: 'diagStripe', foregroundColor: 'accent2', backgroundColor: 'dark2' } },
]) assert.deepEqual(rects(slide(background, 'dark1'))[0], { fill: upper(scheme.dark1), opacity: 1 });

// No variant: a dark color at 20% is a pale slide, so its text is dark, and nothing is drawn under it.
const pale = slide({ color: 'dark1', opacity: 0.2 });
assert.deepEqual(rects(pale)[0], { fill: upper(scheme.dark1), opacity: 0.2 });
assert.ok(contrast(text(pale), mix(scheme.dark1, '#FFFFFF', 0.2)) >= 4.5);
// A light variant and a full color stay as they were.
assert.deepEqual(rects(slide({ color: 'accent2', opacity: 0.25 }, 'light1'))[0], { fill: upper(scheme.accent2), opacity: 0.25 });
assert.deepEqual(rects(slide({ color: 'accent2' }, 'dark1'))[0], { fill: upper(scheme.accent2), opacity: 1 });
console.log('see-through-background: ok');
