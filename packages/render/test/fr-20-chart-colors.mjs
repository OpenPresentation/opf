import assert from 'node:assert/strict';
import { chartColorForBackdrop, chartColorForFill, colorContrast, isDarkColor, slideChartBackdrop } from '@openpresentation/opf/composition';
import { resolvePresentation, toSvg } from './catalog-harness.mjs';

// FR-20: chart colors in the preview. Authored colors are drawn as written unless colorContrast is "adjust"; colorBy: category gives each
// bar of a one-series chart its own color; highlight.color and highlight.mutedColor are the two highlight fills; E5 defects are fixed.

const attributesOf = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const PASTELS = ['#F4C2C2', '#C9E4CA', '#C6D8F0', '#F6E3B4'];
const data = { columns: ['Shelf', 'Loans'], rows: [['Atlases', 14], ['Poetry', 22], ['Cookbooks', 37], ['Mysteries', 45]] };
const WHITE = { background: { type: 'solid', color: '#FFFFFF' } };
const deck = (chart, design = WHITE) => ({ design, slides: [{ title: 'Chart', chart: { type: 'column', data, dataLabels: 'none', ...chart } }] });
const render = (chart, design) => toSvg(deck(chart, design), 1, { trace: true });
function barFills(svg) {
  return [...svg.matchAll(/<(rect|path)\b([^>]*)\/>/g)]
    .map(([, , attrs]) => attributesOf(attrs))
    .filter((mark) => /^slides\.0\.chart\.data\.rows\.\d+\.\d+$/.test(mark['data-opf-path'] ?? ''))
    .map((mark) => mark.fill?.toUpperCase());
}
let checks = 0;

// 1. As written by default; adjust shades to 3:1 against the slide.
{
  const written = barFills(render({ colors: [PASTELS[0]] }));
  assert.deepEqual([...new Set(written)], [PASTELS[0]], 'a pastel series is drawn as written');
  const adjusted = barFills(render({ colors: [PASTELS[0]], colorContrast: 'adjust' }));
  // The shade is placed among the deck's other series colors (core chartPaletteForFill), so it is a 3:1 shade, not always chartColorForFill's.
  assert.equal(new Set(adjusted).size, 1);
  assert.notEqual(adjusted[0], PASTELS[0]);
  assert.ok(colorContrast(adjusted[0], '#FFFFFF') >= 3, `adjust draws a 3:1 shade (${adjusted[0]})`);
  checks += 2;
}

// 2. colorBy: category, one color per bar.
{
  assert.deepEqual(barFills(render({ colors: PASTELS, colorBy: 'category' })), PASTELS, 'each bar in its category color');
  assert.equal(new Set(barFills(render({ colors: PASTELS }))).size, 1, 'without colorBy one series is one color');
  const svg = render({ colors: PASTELS, colorBy: 'category', legend: 'bottom' });
  for (const name of ['Atlases', 'Mysteries']) assert.ok(svg.includes(`>${name}<`), `the legend names ${name}`);
  checks += 3;
}

// 3. highlight.color and highlight.mutedColor.
{
  const fills = barFills(render({ highlight: { categories: ['Cookbooks'], color: '#E07A5F', mutedColor: '#D9D4CC' } }));
  assert.deepEqual(fills, ['#D9D4CC', '#D9D4CC', '#E07A5F', '#D9D4CC'], 'the highlighted bar and the muted rest as written');
  checks += 1;
}

// 4. E5: number format literals print without their quotes or backslash.
{
  const labelled = (format) => toSvg(deck({ dataLabels: 'all', data: { columns: [{ name: 'Shelf' }, { name: 'Loans', format }], rows: data.rows } }), 1);
  const quoted = labelled('$#,##0"m"');
  assert.ok(quoted.includes('$45m'), 'a quoted suffix prints as text');
  assert.ok(!/\$45&quot;m|\$45"m/.test(quoted), 'the quotes are not printed');
  const escaped = labelled('0\\k');
  assert.ok(escaped.includes('45k') && !escaped.includes('45\\k'), 'an escaped suffix prints without its backslash');
  checks += 2;
}

// 5. E5: a funnel takes chart.colors per bar; one entry or none keeps one color.
{
  const stages = { columns: ['Stage', 'People'], rows: [['Visit', 900], ['Trial', 400], ['Buy', 120]] };
  const funnel = (colors) => barFills(toSvg(deck({ type: 'funnel', data: stages, ...(colors ? { colors } : {}) }), 1, { trace: true }));
  assert.deepEqual(funnel(['#2A9D8F', '#E9C46A', '#E76F51']), ['#2A9D8F', '#E9C46A', '#E76F51'], 'each bar in its entry');
  assert.deepEqual(funnel(['#2A9D8F', '#E9C46A']), ['#2A9D8F', '#E9C46A', '#2A9D8F'], 'past the last entry, the first color');
  assert.deepEqual(funnel(['#2A9D8F']), ['#2A9D8F', '#2A9D8F', '#2A9D8F'], 'one entry, one color');
  assert.equal(new Set(funnel()).size, 1, 'no colors, one color');
  checks += 4;
}

// 6. E5: a line break the author wrote in a category label starts a new line, under columns and beside bars.
{
  const rows = [['Atlases\nand maps', 14], ['Poetry', 22], ['Cook\r\nbooks', 30]];
  for (const type of ['column', 'bar']) {
    const svg = toSvg(deck({ type, data: { columns: ['Shelf', 'Loans'], rows } }), 1, { trace: true });
    const lines = (row) => [...svg.matchAll(new RegExp(`<text\\b[^>]*data-opf-path="slides\\.0\\.chart\\.data\\.rows\\.${row}\\.0"[^>]*>([\\s\\S]*?)</text>`, 'g'))].map((match) => match[1].replace(/<[^>]+>/g, ''));
    assert.deepEqual(lines(0), ['Atlases', 'and maps'], `${type}: two lines`);
    assert.deepEqual(lines(2), ['Cook', 'books'], `${type}: a CRLF break too`);
    assert.deepEqual(lines(1), ['Poetry'], `${type}: a label without a break stays one line`);
  }
  checks += 2;
}

// 7. E5: a series color with alpha is drawn with it: '#FFFFFF00' is an invisible series, never a gray one, with or without adjust.
{
  const span = { columns: ['Stage', 'Offset', 'Span'], rows: [['Plan', 10, 5], ['Build', 12, 8]] };
  const paints = (chart) => [...render({ type: 'stacked-bar', data: span, ...chart }).matchAll(/<rect\b([^>]*)\/>/g)]
    .map(([, attrs]) => attributesOf(attrs)).filter((mark) => /^slides\.0\.chart\.data\.rows\.0\.\d$/.test(mark['data-opf-path'] ?? ''))
    .map((mark) => mark.fill);
  for (const colorContrast of [undefined, 'adjust']) {
    assert.deepEqual(paints({ colors: ['#FFFFFF00', '#33669980'], ...(colorContrast ? { colorContrast } : {}) }), ['#FFFFFF00', '#33669980'], `the alpha is kept (${colorContrast ?? 'as-written'})`);
  }
  const line = render({ type: 'line', data: span, colors: ['#FFFFFF00'] });
  assert.ok(/<polyline\b[^>]*stroke="#FFFFFF00"/.test(line), 'a line series: its stroke too');
  checks += 3;
}

// 8. A dark-variant slide: adjust shades against the dark ground the slide draws (the variant's background), as the validator measures it.
{
  const dark = { variant: 'dark1' };
  const ground = resolvePresentation(deck({}, dark)).slides[0].design.backgroundColor;
  assert.ok(ground && isDarkColor(ground), `a dark ground (${ground})`);
  const near = '#2A3340';
  assert.deepEqual([...new Set(barFills(render({ colors: [near] }, dark)))], [near], 'as written on the dark ground');
  const lifted = [...new Set(barFills(render({ colors: [near], colorContrast: 'adjust' }, dark)))];
  assert.equal(lifted.length, 1);
  assert.ok(colorContrast(near, ground) < 3 && colorContrast(lifted[0], ground) >= 3, `adjust lifts it to 3:1 against the dark ground (${lifted[0]} on ${ground})`);
  checks += 3;
}

// 9. FR-20 (owner, 2026-12-19): on a gradient surface, adjust shades each authored color to 3:1 against every stop (not only against the stop
// where the card's text reads worst); on a picture without a whole-frame scrim, whose colors are unknown, it draws the color as written.
{
  const stops = ['#F8F5EF', '#29343C'];
  const surfaceDeck = (surface, colorContrast) => ({ design: { variant: 'light1' }, slides: [{ title: 'Chart', blocks: [{ surface: { ...surface, padding: 24 }, chart: { type: 'column', data: { columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]] }, dataLabels: 'none', colors: ['#FDE68A', '#FBCFE8'], ...(colorContrast ? { colorContrast } : {}) } }] }] });
  const fillsOf = (svg) => [...new Set([...svg.matchAll(/<(rect|path)\b([^>]*)\/>/g)].map(([, , attrs]) => attributesOf(attrs)).filter((mark) => /^slides\.0\.blocks\.0\.chart\.data\.rows\.\d+\.\d+$/.test(mark['data-opf-path'] ?? '')).map((mark) => mark.fill?.toUpperCase()))];
  const gradient = { fill: { gradient: { type: 'linear', angle: 0, stops: [{ color: stops[0], position: 0 }, { color: stops[1], position: 1 }] } } };
  const shaded = fillsOf(toSvg(surfaceDeck(gradient, 'adjust'), 1, { trace: true }));
  assert.equal(shaded.length, 2, 'two series');
  for (const color of shaded) for (const stop of stops) assert.ok(colorContrast(color, stop) >= 3, `adjust reaches 3:1 on every stop (${color} on ${stop})`);
  assert.deepEqual(fillsOf(toSvg(surfaceDeck(gradient), 1, { trace: true })), ['#FDE68A', '#FBCFE8'], 'as written by default');
  const picture = { image: { src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', alt: 'A picture' } };
  assert.deepEqual(fillsOf(toSvg(surfaceDeck(picture, 'adjust'), 1, { trace: true })), ['#FDE68A', '#FBCFE8'], 'adjust leaves the colors as written on a picture it cannot measure');
  checks += 3;
}

// 10. FR-20 (release lead, 2026-12-19): a chart on a slide gradient draws its text (axis labels, legend, a small chart's value labels) in a
// color that reads on every stop (core chartTextColor), not the one chosen for the light background color the variant names.
{
  const stops = ['#1F2933', '#46525E'];
  const document = { design: { variant: 'light1', background: { type: 'gradient', gradient: { angle: 0, stops: stops.map((color, index) => ({ color, position: index })) } } }, slides: [{ title: 'Chart', chart: { type: 'column', legend: 'bottom', data: { columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]] } } }] };
  const svg = toSvg(document, 1, { trace: true });
  const fills = [...new Set([...svg.matchAll(/<text\b([^>]*)>/g)].map(([, attrs]) => attributesOf(attrs)).filter((text) => /^slides\.0\.chart\./.test(text['data-opf-path'] ?? '')).map((text) => text.fill?.toUpperCase()))];
  assert.ok(fills.length > 0, 'the chart draws text');
  for (const fill of fills) for (const stop of stops) assert.ok(colorContrast(fill, stop) >= 4.5, `chart text ${fill} reads on ${stop}`);
  checks += 2;
}

// 11. FR-20 (schema review H1/M2): a chart directly on the slide stands on every color of the slide background: on a slide gradient adjust
// shades against every stop and the blends between them (core slideChartBackdrop), on a slide picture without a whole-frame overlay it draws
// the colors as written.
{
  const stops = ['#F8F5EF', '#29343C'];
  const onSlide = (background, colorContrast) => ({ design: { variant: 'light1', background }, slides: [{ title: 'Chart', chart: { type: 'column', data: { columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]] }, dataLabels: 'none', colors: ['#FDE68A', '#FBCFE8'], ...(colorContrast ? { colorContrast } : {}) } }] });
  const fillsOf = (svg) => [...new Set([...svg.matchAll(/<(rect|path)\b([^>]*)\/>/g)].map(([, , attrs]) => attributesOf(attrs)).filter((mark) => /^slides\.0\.chart\.data\.rows\.\d+\.\d+$/.test(mark['data-opf-path'] ?? '')).map((mark) => mark.fill?.toUpperCase()))];
  const gradient = { type: 'gradient', gradient: { angle: 0, stops: stops.map((color, position) => ({ color, position })) } };
  const backdrop = slideChartBackdrop({ kind: 'gradient', stops: stops.map((color, position) => ({ color, position })) });
  assert.deepEqual(fillsOf(toSvg(onSlide(gradient, 'adjust'), 1, { trace: true })), [...new Set(['#FDE68A', '#FBCFE8'].map((color) => chartColorForBackdrop(backdrop, color).toUpperCase()))], 'adjust shades against every color of the slide gradient');
  const picture = { type: 'image', src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', fit: 'cover' };
  assert.deepEqual(fillsOf(toSvg(onSlide(picture, 'adjust'), 1, { trace: true })), ['#FDE68A', '#FBCFE8'], 'adjust keeps the colors as written on a slide picture it cannot measure');
  // No shade reaches 3:1 on every color of a light-to-dark gradient: the two series stay as written and apart (release lead, 2026-12-19).
  assert.deepEqual(fillsOf(toSvg(onSlide(gradient, 'adjust'), 1, { trace: true })), ['#FDE68A', '#FBCFE8'], 'two series on a light-to-dark slide gradient stay distinct');
  const sand = { type: 'gradient', gradient: { angle: 0, stops: [{ color: '#F8F5EF', position: 0 }, { color: '#C9C2B4', position: 1 }] } };
  const sandShades = fillsOf(toSvg(onSlide(sand, 'adjust'), 1, { trace: true }));
  assert.equal(sandShades.length, 2);
  assert.ok(sandShades.every((color) => !['#FDE68A', '#FBCFE8'].includes(color)), 'where a shade holds it is drawn');
  checks += 4;
}

console.log(`fr-20 chart colors (preview): ${checks} checks passed`);
