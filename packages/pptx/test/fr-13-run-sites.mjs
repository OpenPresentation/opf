// FR-13: a run's fontWeight, letterSpacing and caps at every place a TextRun goes (the tag, title, subtitle and text of a slide, a block's text,
// list entries and their descriptions, bullets, a footnote, a reference, a quote, a table header and cell, a caption, and a text variable
// used whole), drawn by the preview and written by the PPTX export: capitals, letter spacing and the weight's face in the SVG, and
// cap="all", spc and b="1" (weight 600 of a family with no named 600 face) on the native run (a quote's opening mark shares its first run).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toSvg, toPptx} from './helpers/default-catalog.mjs';

const deck = JSON.parse(readFileSync(new URL('./fixtures/fr-13-run-sites.opf.json', import.meta.url), 'utf8'));
assert.equal(validate(deck).valid, true);
const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const sites = ['Tag', 'Heading', 'Standfirst', 'Text', 'Variable', 'Reference', 'Block', 'Footnote', 'Item', 'Entry', 'Description', 'Bullet', 'Quote', 'Header', 'Cell', 'Caption'];

// The preview: each site's word is drawn in capitals, with letter spacing, at weight 600 or the face drawn for it (700 here).
const texts = deck.slides.flatMap((_, index) => [...toSvg(structuredClone(deck), index + 1, {fonts}).matchAll(/<text\b([^>]*)>((?:(?!<\/text>)[\s\S])*?)<\/text>/g)]);
for (const site of sites) {
  const upper = site.toUpperCase();
  const drawn = texts.filter(([, , body]) => body.replace(/<[^>]*>/g, '').includes(upper));
  assert.ok(drawn.length, `${site}: drawn in capitals`);
  // The run's own attributes are on its tspan when it shares a line with other runs, else on the text element.
  const own = drawn.map(([, attributes, body]) => {
    const tspan = [...body.matchAll(/<tspan\b([^>]*)>([^<]*)/g)].find(([, , text]) => upper.startsWith(text) && text.length > 1);
    return `${attributes} ${tspan?.[1] ?? ''}`;
  });
  assert.ok(own.some(attributes => /letter-spacing="[1-9]/.test(attributes)), `${site}: letter spacing in the preview`);
  assert.ok(own.some(attributes => /font-weight="[67]00"/.test(attributes)), `${site}: weight 600 (or its drawn 700 face) in the preview: ${own.join(' | ')}`);
}

// The PPTX: the run of each site's word carries cap="all", spc and b="1".
const files = unzipSync(await toPptx(structuredClone(deck), {fonts}));
const xml = Object.entries(files).filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, data]) => new TextDecoder().decode(data)).join('\n');
const runs = [...xml.matchAll(/<a:rPr\b([^>]*)>(?:(?!<\/a:rPr>)[\s\S])*?<\/a:rPr><a:t>([^<]*)<\/a:t>/g)];
for (const site of sites) {
  const written = runs.filter(([, , text]) => text.replace(/[“”]/g, '') === site).map(([, attributes]) => attributes);
  assert.ok(written.length, `${site}: written as its own run`);
  for (const attributes of written) {
    assert.match(attributes, /\bcap="all"/, `${site}: cap="all"`);
    assert.match(attributes, /\bspc="[1-9]\d*"/, `${site}: spc`);
    assert.match(attributes, /\bb="1"/, `${site}: weight 600 is bold`);
  }
}

console.log(JSON.stringify({test: 'fr-13-run-sites', passed: true}));
