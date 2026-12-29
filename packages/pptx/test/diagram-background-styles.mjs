// Diagrams, gauges and cards on every background, in the preview and in the PowerPoint file: a node keeps the first accent with a light1
// outline that no color map re-points, a hierarchy's front cards are light1 with dark1 text, and a card on light2 is light1.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync, zipSync, strToU8} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {toSvg} from '@openpresentation/opf-render';
import {fromPptx, toPptx} from '../dist/index.js';

const scheme = {id: 'test', dark1: '#101820', light1: '#FEFDFB', dark2: '#1E3A4A', light2: '#ECE6DA', accent1: '#046B56', accent2: '#5A9A72', accent3: '#2F4F5F', accent4: '#C0392B', accent5: '#F39C12', accent6: '#8E44AD', hyperlink: '#0563C1', followedHyperlink: '#954F72'};
const entries = [{text: 'Pilot', level: 0}, {text: [{text: 'Good', color: 'positive'}, ' news'], level: 1}, {text: 'Evidence', level: 1}];
const deck = variant => ({name: 'Backgrounds', language: 'en-US', design: {colorScheme: scheme, variant}, slides: [
  {title: 'Tree', layout: 'hierarchy', blocks: [{list: entries}]},
  {title: 'Loop', layout: 'cycle', list: ['Plan', 'Build', 'Test']},
  {title: 'Gauge', metric: {label: 'Utilization', value: 0.72, format: '0%', gauge: {max: 1}}},
]});
const options = {catalogs: [gallery]};
// How many elements of an SVG have these attributes, in any order.
const drawn = (svg, attributes) => [...svg.matchAll(/<\w+\b[^>]*>/g)].filter(([tag]) => Object.entries(attributes).every(([key, value]) => tag.includes(` ${key}="${value}"`))).length;

for (const variant of ['light1', 'light2', 'dark2', 'dark1', 'accent1']) {
  const [tree, loop, gauge] = toSvg(deck(variant), options);
  assert.equal(drawn(tree, {fill: '#FEFDFB', stroke: '#046B56', 'fill-opacity': '0.9'}), 3, `${variant}: the front cards are light1 in the preview`);
  assert.ok(drawn(tree, {fill: '#101820'}) >= 1, `${variant}: with dark1 text`);
  assert.equal(drawn(loop, {fill: '#046B56', stroke: '#FEFDFB'}), 3, `${variant}: three nodes in the accent, outlined in light1`);
  assert.equal(drawn(gauge, {fill: '#046B56', stroke: '#FEFDFB'}), 1, `${variant}: the gauge's value arc too`);
  // The lines of a tree are the accent on a light slide and the text color where the accent is hard to see.
  const connector = variant.startsWith('light') ? '#046B56' : '#FEFDFB';
  assert.ok(drawn(tree, {fill: 'none', stroke: connector}) >= 1, `${variant}: the tree's lines`);

  const parts = unzipSync(await toPptx(deck(variant), options));
  const colors = Object.entries(parts).filter(([name]) => /diagrams\/colors\d+\.xml$/.test(name)).map(([, bytes]) => strFromU8(bytes));
  for (const xml of colors) {
    const label = name => xml.match(new RegExp(`<dgm:styleLbl name="${name}">.*?</dgm:styleLbl>`))?.[0];
    if (label('node1')) assert.match(label('node1'), /<dgm:fillClrLst[^>]*><a:schemeClr val="accent1"\/>.*<dgm:linClrLst[^>]*><a:schemeClr val="lt1"\/>.*<dgm:txFillClrLst[^>]*><a:schemeClr val="lt1"\/>/, `${variant}: the live diagram's node`);
  }
  // Drawn as shapes, the text on the front cards is the theme's dark1 on every background, never a fixed code.
  const tree1 = strFromU8(unzipSync(await toPptx(deck(variant), {...options, smartArt: 'shapes'}))['ppt/slides/slide1.xml']);
  assert.ok(!tree1.includes('101820'), `${variant}: no fixed code for the text on the cards`);
  assert.match(tree1, /<a:schemeClr val="(?:dk1|tx1)">?/, `${variant}: the card text is a theme color`);
  const back = await fromPptx(await toPptx(deck(variant), options), options);
  assert.deepEqual((back.slides[0].blocks?.[0].list ?? back.slides[0].list).map(entry => entry.text ?? entry), entries.map(entry => entry.text), `${variant}: the tree comes back with its color name and no color of the drawing`);
}

// A card on light2 is light1, in the slide's color map, and a file OPF wrote before (bg2 on lt2) still imports as light2.
const cards = {name: 'Cards', language: 'en-US', design: {colorScheme: scheme}, slides: [{title: 'Cards', design: {variant: 'light2'}, blocks: ['One', 'Two'].map(text => ({text, surface: 'card'}))}]};
assert.ok(drawn(toSvg(cards, options)[0], {fill: '#FEFDFB'}) >= 2, 'two light cards');
const parts = unzipSync(await toPptx(cards, options)), slide = strFromU8(parts['ppt/slides/slide1.xml']);
assert.match(slide, /<a:overrideClrMapping bg1="lt2" tx1="dk1" bg2="lt1" tx2="dk2"/);
for (const xml of [slide, slide.replace('bg2="lt1"', 'bg2="lt2"')]) {
  const back = await fromPptx(zipSync({...parts, 'ppt/slides/slide1.xml': strToU8(xml)}), options);
  assert.equal(back.slides[0].design?.variant, 'light2');
}
console.log('diagram background styles: ok');
