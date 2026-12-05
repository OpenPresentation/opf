// DD-01 (P0.6: no pure black, soft text): a chart exported in a tinted gallery color scheme writes no #000000 or #FFFFFF text color in its
// chart part, as the preview draws none (packages/render/test/dd-01-chart-text.mjs). `night` (a dark ground) is the reverse check.
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { toPptx } from '../dist/index.js';

const data = { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 12, 9], ['Q2', 15, 11], ['Q3', 9, 14], ['Q4', 17, 13]] };
const charts = [
  { type: 'column', alt: 'Sales by quarter.', data, legend: 'right' },
  { type: 'column', alt: 'Sales by quarter.', data, legend: 'right', bands: [{ to: 6, label: 'Low' }, { to: 12, label: 'Target' }, { to: 18 }] },
];
const designs = [
  { theme: 'classic', colorScheme: 'studio', variant: 'light1' },
  { theme: 'classic', colorScheme: 'gazette', variant: 'light1' },
  { theme: 'classic', colorScheme: 'slate-gray', variant: 'light1' },
  { theme: 'classic', colorScheme: 'night', variant: 'dark1' },
];
// The text colors of a chart part: the fills inside its text properties (c:txPr) and rich text (c:rich), as an sRGB value or a scheme slot
// (the export writes a scheme color as its slot, none of which is pure in a gallery scheme).
const textColors = (xml) => [...xml.matchAll(/<c:(txPr|rich)>([\s\S]*?)<\/c:\1>/g)].flatMap(([, , body]) => [...body.matchAll(/<a:(srgbClr|schemeClr) val="(\w+)"/g)].map(([, kind, value]) => kind === 'srgbClr' ? value.toUpperCase() : `scheme:${value}`));
let checks = 0;
for (const design of designs) for (const chart of charts) {
  const deck = { design: { fontScheme: 'roboto', ...design }, slides: [{ title: 'Sales', chart }] };
  const entries = unzipSync(await toPptx(deck, { seed: 1 }));
  const parts = Object.keys(entries).filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name));
  const name = `${design.colorScheme} ${chart.bands ? 'band labels' : 'axes and legend'}`;
  assert.ok(parts.length > 0, `${name}: a chart part`);
  const colors = parts.flatMap((part) => textColors(strFromU8(entries[part])));
  assert.ok(colors.length > 0, `${name}: the chart part writes text colors`);
  assert.deepEqual(colors.filter((value) => value === '000000' || value === 'FFFFFF'), [], `${name}: no pure black or white chart text`);
  checks += 3;
}
console.log(`dd-01 chart text (pptx): ${checks} checks`);
