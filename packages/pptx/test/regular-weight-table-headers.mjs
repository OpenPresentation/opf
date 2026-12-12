// Engine defect P4 / E7: a table header cell with `bold: false` is regular in the preview and in the export (b="0", firstRow kept).
import assert from 'node:assert/strict';
import test from 'node:test';
import {unzipSync, strFromU8} from 'fflate';
import {toPptx, fromPptx, toSvg} from './helpers/default-catalog.mjs';

const options = {seed: 38, timestamp: '2026-12-04T00:00:00Z', zipDate: '2026-12-04T00:00:00Z'};
const slideXml = (entries, index) => strFromU8(entries[`ppt/slides/slide${index + 1}.xml`]);
const shapesOf = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
const runProperties = shape => [...shape.matchAll(/<a:rPr\b[^>]*>/g)].map(([properties]) => properties);
const weights = (properties, attribute = 'b') => properties.map(item => item.match(new RegExp(`\\s${attribute}="([01])"`))?.[1]);

/** The font weight of the text element whose content begins with `word`, read from its own opening tag. */
const weightOf = (svg, word) => [...(svg.match(new RegExp(`<(?:tspan|text)\\b[^>]*>${word}`)) ?? [''])[0].matchAll(/font-weight="(\d+)"/g)].at(-1)?.[1];

const deck = {name: 'Regular header', language: 'en-US', slides: [
  {title: 'Regular header', table: {columns: [{value: 'Region', style: {bold: false}}, {value: 'Revenue', style: {bold: false}}], rows: [['North', '12'], ['South', '9']]}},
  {title: 'Bold header', table: {columns: ['Region', 'Revenue'], rows: [['North', '12']]}},
  {title: 'One regular header', table: {columns: [{value: 'Region', style: {bold: false}}, 'Revenue'], rows: [['North', '12']]}}]};

test('P4 / E7: a table header cell with bold: false is regular in the preview and the export, and firstRow stays', async () => {
  const svgs = toSvg(deck);
  const [regular, bold, one] = (Array.isArray(svgs) ? svgs : [svgs]).map(String);
  assert.deepEqual([weightOf(regular, 'Region'), weightOf(regular, 'Revenue')], ['400', '400']);
  assert.deepEqual([weightOf(bold, 'Region'), weightOf(bold, 'Revenue')], ['700', '700']);
  assert.deepEqual([weightOf(one, 'Region'), weightOf(one, 'Revenue')], ['400', '700'], 'one regular header cell beside a bold one');
  const entries = unzipSync(new Uint8Array(await toPptx(deck, options)));
  const headerWeights = index => {
    const xml = slideXml(entries, index), firstRow = xml.match(/<a:tr\b[\s\S]*?<\/a:tr>/)[0];
    assert.match(xml, /<a:tblPr firstRow="1"\/>/);
    return [...firstRow.matchAll(/<a:tc\b[\s\S]*?<\/a:tc>/g)].map(([cell]) => weights(runProperties(cell))[0]);
  };
  assert.deepEqual(headerWeights(0), ['0', '0']);
  assert.deepEqual(headerWeights(1), ['1', '1']);
  assert.deepEqual(headerWeights(2), ['0', '1']);
  // A body row is untouched (no weight stated, no table style to bold it).
  assert.deepEqual(weights(runProperties(slideXml(entries, 0).match(/<a:tr\b[\s\S]*?<\/a:tr>/g)[1])), [undefined, undefined]);
  // Imported, the regular header cells stay regular and the bold ones are not marked.
  for (const provenance of ['full', false]) {
    const imported = await fromPptx(new Uint8Array(await toPptx(deck, {...options, provenance})));
    const header = index => JSON.stringify(imported.slides[index].table?.columns ?? imported.slides[index].blocks?.[0]?.table?.columns);
    assert.match(header(0), /"bold":false/, `${provenance}: a regular header cell stays regular`);
    assert.doesNotMatch(header(1), /"bold":false/, `${provenance}: a default header cell adds nothing`);
  }
});
