// Chart text follows a theme font change (opf#chart-theme-fonts). FF-08 wrote the deck's body face into every chart text element by
// name, so after Design > Variants > Fonts in PowerPoint the slides took the new fonts and the chart labels, axes and legends kept the
// old one. Every chart text element of a classic chart, a chartex chart and its style part now names the theme's body slot (+mn-lt, and
// +mn-ea and +mn-cs where FF-08 repeated the face), so the whole slide restyles; the deck imports and renders as authored.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';
import {checkTypefaces, inventoryTypefaces} from '../dist/index.js';

// A representative deck: a column chart with data labels in a quoted-text number format, a bar chart with a legend, and a waterfall
// (a chartex part with its style part), under a custom font scheme.
const deck = {design: {fontScheme: {heading: 'Montserrat', body: 'Work Sans'}}, slides: [
  {title: 'Profit by quarter', chart: {type: 'column', dataLabels: 'all',
    data: {columns: ['Quarter', {name: 'Profit', format: '$#,##0"K"'}], rows: [['Q1', -18], ['Q2', 27], ['Q3', 31], ['Q4', 12]]}}},
  {title: 'Revenue by region', chart: {type: 'bar',
    data: {columns: ['Region', 'Plan', 'Actual'], rows: [['North', 40, 44], ['South', 32, 29], ['West', 25, 30]]}}},
  {title: 'Profit bridge', chart: {type: 'waterfall', data: {columns: ['Step', 'Change'], rows: [['Start', 100], ['Price', 20], ['Cost', -35], ['Volume', 15]]}}}
]};
// The waterfall as a native chartex part; without a rasterizer its classic chart stays the fallback (no picture to draw).
const svgRasterizer = async () => { throw Object.assign(new Error('no rasterizer'), {code: 'svg-rasterizer-unavailable'}); };
const bytes = new Uint8Array(await toPptx(deck, {seed: 7, timestamp: '2026-12-17T00:00:00Z', zipDate: '2026-12-17T00:00:00Z', chartex: 'native', svgRasterizer}));
const entries = unzipSync(bytes);
const text = path => strFromU8(entries[path]);
const chartParts = Object.keys(entries).filter(path => /^ppt\/charts\/(?:chart|chartEx|style)\d+\.xml$/.test(path));
assert.ok(chartParts.some(path => /chart\d+\.xml$/.test(path)) && chartParts.some(path => /chartEx\d+\.xml$/.test(path)) && chartParts.some(path => /style\d+\.xml$/.test(path)), 'classic, chartex and style parts are exported');

// 1. No chart text names the body face; every latin slot is a theme reference, the script slots name theme slots too.
for (const path of chartParts) {
  const xml = text(path);
  assert.doesNotMatch(xml, /typeface="Work Sans"/, `${path}: no chart text names the body face`);
  const latin = [...xml.matchAll(/<a:latin typeface="([^"]*)"/g)].map(([, face]) => face);
  assert.ok(latin.length > 0, `${path}: chart text has fonts`);
  assert.ok(latin.every(face => face === '+mn-lt'), `${path}: every chart text names the body slot (${[...new Set(latin)]})`);
  for (const [, slot, face] of xml.matchAll(/<a:(ea|cs) typeface="([^"]*)"/g)) assert.equal(face, `+mn-${slot}`, `${path}: ${slot} names its slot`);
}

// 2. The package check: every reference resolves to a chosen family through the theme of the chart's slide, Fonts Used is unchanged.
const check = checkTypefaces(bytes, {families: ['Montserrat', 'Work Sans']});
assert.deepEqual(check.violations, [], 'the package names only the chosen families');
assert.ok(check.inventory.typefaces.some(entry => entry.part.startsWith('ppt/charts/') && entry.typeface === '+mn-lt' && entry.resolved === 'Work Sans'), 'chart references resolve to the body face');

// 3. Changing the theme fonts (PowerPoint's Design > Variants > Fonts rewrites the theme part): every chart text resolves to the new
// body face, and the import returns the new faces as the deck's font scheme with the charts' data, types and formats unchanged.
const changed = zipSync(Object.fromEntries(Object.entries(entries).map(([path, data]) => [path, /^ppt\/theme\/theme\d+\.xml$/.test(path)
  ? strToU8(strFromU8(data).replace(/(<a:majorFont><a:latin typeface=")[^"]*"/, '$1Georgia"').replace(/(<a:minorFont><a:latin typeface=")[^"]*"/, '$1Courier New"'))
  : data])));
const resolvedLatin = inventoryTypefaces(changed).typefaces.filter(entry => entry.part.startsWith('ppt/charts/') && entry.element === 'latin').map(entry => entry.resolved ?? entry.typeface);
assert.ok(resolvedLatin.length > 0 && resolvedLatin.every(face => face === 'Courier New'), `every chart text takes the new body face (${[...new Set(resolvedLatin)]})`);
const original = await fromPptx(bytes), restyled = await fromPptx(changed);
const charts = document => document.slides.map(slide => slide.chart ?? slide.blocks?.find(block => block.chart)?.chart);
assert.deepEqual(original.design.fontScheme, deck.design.fontScheme, 'the font scheme round trips');
assert.deepEqual(restyled.design.fontScheme, {heading: 'Georgia', body: 'Courier New'}, 'the new theme faces are the deck font scheme');
assert.deepEqual(charts(restyled), charts(original), 'the charts import as authored');
assert.deepEqual(charts(original).map(chart => chart?.type), deck.slides.map(slide => slide.chart.type), 'chart types round trip');
assert.deepEqual(charts(original)[0].data, deck.slides[0].chart.data, 'chart data and its number format round trip');

// 4. FR-20: the quoted text of a number format reaches PowerPoint as Excel quoted text, never as an escaped quote (`$18"K"`).
const column = text('ppt/charts/chart1.xml');
const codes = [...column.matchAll(/<c:numFmt formatCode="([^"]*)"/g)].map(([, code]) => code.replace(/&quot;/g, '"'));
assert.ok(codes.length > 0 && codes.every(code => !code.includes('\\"')), `no escaped quote in the chart's number formats (${codes})`);
assert.ok(codes.some(code => /"K"$/.test(code)), `the K suffix is Excel quoted text (${codes})`);
