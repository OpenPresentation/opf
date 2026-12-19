import assert from 'node:assert/strict';
import { colorContrast } from '@openpresentation/opf/composition';
import { toSvg, toPng } from './catalog-harness.mjs'; // FA-23: registers the gallery snapshot (the documents name gallery records)
import { toPdf } from '../dist/index.js';
import { loadFonts } from '../dist/fonts-node.js';
import { openPdf, pageText } from './pdf-helpers.mjs';

// The families OPF lays out itself (chord, circle packing, arc, tile map) render as the Mermaid families do: core's drawing painted in
// the slide's palette, plain colors with no CSS variables, named by the alt, in the body font, readable on light and dark slides.

const SOURCES = {
  chord: 'chord-beta\nDesign,Engineering,18\nEngineering,Support,9\nSupport,Design,6\nSales,Engineering,11',
  pack: 'pack-beta\n"Product"\n  "Search": 14\n  "Editor": 22\n"Platform"\n  "Storage": 12\n  "Billing": 6',
  arc: 'arc-beta\nnodes Plan, Design, Build, Launch\nPlan,Design\nDesign,Build\nPlan,Launch',
  tilemap: 'tilemap-beta\nNorth,2,1,12\nWest,1,2,30\nCenter,2,2,45\nEast,3,2,18\nSouth,2,3,7',
};
const deck = (slides, design = {}) => ({ language: 'en-US', design: { fontScheme: 'roboto', colorScheme: 'corporate-blue', ...design }, slides });
const slides = variant => Object.entries(SOURCES).map(([family, source]) => ({ title: family, design: { variant }, diagram: source }));
const ALTS = {
  chord: 'Chord diagram: Design, Engineering, Support, Sales',
  pack: 'Circle packing: Product, Search, Editor, Platform, Storage, Billing',
  arc: 'Arc diagram: Plan, Design, Build, Launch',
  tilemap: 'Tile map: North, West, Center, East, South',
};

// Each family is one named group of plain shapes and text, in the body font, the same bytes every time.
{
  const presentation = deck(slides('light1'));
  const svgs = toSvg(presentation);
  Object.keys(SOURCES).forEach((family, at) => {
    const svg = svgs[at];
    assert.ok(svg.includes(`<g aria-label="${ALTS[family]}" data-opf-diagram="${family}" role="img">`), `${family}: the derived alt names the group`);
    for (const leftover of ['var(--', 'color-mix', 'contrast-color', 'class="pele']) assert.ok(!svg.includes(leftover), `${family}: no ${leftover}`);
    assert.match(svg, /font-family="Roboto, sans-serif"/);
  });
  assert.ok(svgs[3].includes('>Center<') && svgs[3].includes('>45<'), 'a tile draws its label and value');
  assert.deepEqual(toSvg(presentation), svgs, 'deterministic');
}

// The text on a filled circle or tile keeps 4.5:1 on its fill, on a light and a dark slide.
for (const variant of ['light1', 'dark1']) {
  let checked = 0;
  for (const svg of toSvg(deck(slides(variant))).slice(1)) {
    const drawing = svg.slice(svg.indexOf('data-opf-diagram='));
    const pairs = [...drawing.matchAll(/<(?:rect|circle)[^>]* fill="(#[0-9A-Fa-f]{6})"[^>]*\/>(?:<\/g>)?\s*(?:<g[^>]*>)?\s*<text[^>]* fill="(#[0-9A-Fa-f]{6})"/g)];
    for (const [, fill, text] of pairs) { assert.ok(colorContrast(text, fill) >= 4.5, `${variant}: ${text} on ${fill}`); checked++; }
  }
  assert.ok(checked >= 8, `${variant}: ${checked} labels on fills`);
}

// An authored alt names the picture; a malformed source is the placeholder, named by its error.
{
  const svg = toSvg(deck([{ title: 'Tiles', diagram: { source: SOURCES.tilemap, alt: 'Center has the most.' } }]), 1);
  assert.match(svg, /aria-label="Center has the most\." data-opf-diagram="tilemap" role="img"/);
  const broken = toSvg(deck([{ title: 'Broken', diagram: 'chord-beta\nA,B,lots' }]), 1);
  assert.match(broken, /aria-label="Diagram unavailable: The value is a number: &quot;lots&quot;\." data-opf-diagram-status="unresolved" role="img"/);
}

// The PNG is deterministic, and the vector PDF keeps the labels as text.
{
  const presentation = deck(slides('light1'));
  const first = await toPng(presentation, 4, { width: 640 });
  assert.ok(first.length > 1000);
  assert.deepEqual(await toPng(presentation, 4, { width: 640 }), first);
  const fonts = await loadFonts({ pack: 'office', substitutionPolicy: 'visual' });
  const diagnostics = [];
  const doc = await openPdf(await toPdf(presentation, { fonts, onDiagnostic: diagnostic => diagnostics.push(diagnostic) }));
  assert.match(await pageText(doc, 1), /Design/);
  assert.match(await pageText(doc, 3), /Plan .*Launch/);
  assert.match(await pageText(doc, 4), /Center/);
  assert.ok(!diagnostics.some(diagnostic => /raster/i.test(`${diagnostic.code} ${diagnostic.reason ?? ''}`)), JSON.stringify(diagnostics));
}

console.log('diagram family rendering: ok');
