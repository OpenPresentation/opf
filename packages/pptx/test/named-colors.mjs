import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';
import {validate} from '@openpresentation/opf';

// Named colors (positive, negative, neutral, highlight, related, muted) in the PPTX export: PowerPoint has no field for the name, so the export writes the color
// it resolves to, as the theme slot (a:schemeClr) when the name points at a slot and as srgbClr otherwise. The editable round trip restores a
// text run's name while it still resolves to the run's color.
const dec = new TextDecoder();
const EXPORT = {timestamp: '2026-01-01T00:00:00Z', seed: 1, date: '2026-12-16'};
const scheme = {accent1: '#112233', accent2: '#224466', accent3: '#336699', accent4: '#AA2200', accent5: '#118833', accent6: '#777777', dark1: '#101010', dark2: '#303030', light1: '#FAFAFA', light2: '#E0E0E0'};
const runs = [{text: 'positive ', color: 'positive'}, {text: 'negative ', color: 'negative'}, {text: 'neutral ', color: 'neutral'}, {text: 'highlight ', color: 'highlight'}, {text: 'muted ', color: 'muted'}, {text: 'plain'}];
const deck = colorScheme => ({name: 'Named colors', design: {colorScheme}, slides: [{title: 'Named colors', subtitle: 'Runs', text: runs}]});
const slideXml = bytes => dec.decode(unzipSync(bytes)['ppt/slides/slide1.xml']);
const runFill = (xml, word) => {
  const at = xml.indexOf(`<a:t>${word}`);
  assert.ok(at > 0, word);
  const props = xml.slice(xml.lastIndexOf('<a:rPr', at), at);
  return /<a:schemeClr val="(\w+)"/.exec(props)?.[1] ?? /<a:srgbClr val="(\w+)"/.exec(props)?.[1];
};
const colors = imported => imported.slides[0].text.filter(run => typeof run === 'object' && run.color).map(run => [run.text.trim(), run.color]);

assert.equal(validate(deck(scheme), {only: ['format']}).valid, true);

// Defaults: positive and negative are the engine's green and red for the slide's ground (#FAFAFA here: the light pair), written as literals;
// neutral is the secondary text color and highlight the primary role (accent1 here), written as their theme slots.
const defaults = await toPptx(deck(scheme), EXPORT);
let xml = slideXml(defaults);
assert.equal(runFill(xml, 'positive'), '15803D');
assert.equal(runFill(xml, 'negative'), 'B91C1C');
assert.equal(runFill(xml, 'neutral'), 'tx2');
assert.equal(runFill(xml, 'highlight'), 'accent1');
assert.match(runFill(xml, 'muted'), /^(?:bg1|tx1|lt1|dk1)$/, 'muted has no slot of its own: it is written as a transform of the text or background (color-map-follow.mjs)');

// A scheme's own values: a hex is written as itself, a slot as that slot.
const own = await toPptx(deck({...scheme, positive: '#2E7D4F', negative: 'accent2', muted: 'dark2'}), EXPORT);
xml = slideXml(own);
assert.equal(runFill(xml, 'positive'), '2E7D4F');
assert.equal(runFill(xml, 'negative'), 'accent2');

// The editable round trip keeps every name and the plain run.
for (const bytes of [defaults, own]) {
  const imported = await fromPptx(bytes);
  assert.equal(validate(imported, {only: ['format']}).valid, true);
  assert.deepEqual(colors(imported), [['positive', 'positive'], ['negative', 'negative'], ['neutral', 'neutral'], ['highlight', 'highlight'], ['muted', 'muted']]);
}

// Chart colors take the names too: each series is written as the color or slot its name resolves to.
const chartBytes = await toPptx({name: 'Chart', design: {colorScheme: scheme}, slides: [{title: 'Chart', chart: {type: 'column', data: {columns: ['Quarter', 'Up', 'Down', 'Flat'], rows: [['Q1', 3, 2, 1]]}, colors: ['positive', 'negative', 'neutral']}}]}, EXPORT);
const chartParts = unzipSync(chartBytes);
const chartXml = dec.decode(chartParts[Object.keys(chartParts).find(name => /charts\/chart\d+\.xml$/.test(name))]);
assert.deepEqual([...chartXml.matchAll(/<c:ser>[\s\S]*?<c:spPr><a:solidFill><a:(?:schemeClr|srgbClr) val="(\w+)"\/>/g)].map(match => match[1]), ['15803D', 'B91C1C', 'tx2']);

console.log('Named color checks passed: theme slots and hex values in the export, and the names restored on import.');

// A record's named color that names another named color is ignored (it takes its default) and reported, once per path.
{
  const diagnostics = [];
  const embedded = {name: 'Ignored', catalogs: {custom: {colorSchemes: {brand: {name: 'Brand', ...scheme, positive: 'negative'}}}}, design: {colorScheme: 'brand'}, slides: [{title: 'One', subtitle: 'Runs', text: [{text: 'positive ', color: 'positive'}]}, {title: 'Two'}]};
  const bytes = await toPptx(embedded, {...EXPORT, onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
  assert.equal(runFill(slideXml(bytes), 'positive'), '15803D', 'the ignored value takes the default green');
  assert.deepEqual(diagnostics.filter(diagnostic => diagnostic.code === 'named-color-ignored').map(({severity, path, name, value}) => ({severity, path, name, value})), [{severity: 'warning', path: 'design.colorScheme', name: 'positive', value: 'negative'}]);
}

// A record with two ignored named colors reports both, once each over two slides (they share the record's path), and a strict export
// does not refuse it: the warning is not an unresolved reference.
{
  const deck = {name: 'Two ignored', catalogs: {custom: {colorSchemes: {brand: {name: 'Brand', ...scheme, positive: 'negative', muted: 'var:quiet'}}}}, design: {colorScheme: 'brand'}, slides: [{title: 'One'}, {title: 'Two'}]};
  for (const strictReferences of [false, true]) {
    const diagnostics = [];
    await toPptx(structuredClone(deck), {...EXPORT, strictReferences, onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
    assert.deepEqual(diagnostics.filter(diagnostic => diagnostic.code === 'named-color-ignored').map(({path, name, value}) => ({path, name, value})), [
      {path: 'design.colorScheme', name: 'positive', value: 'negative'},
      {path: 'design.colorScheme', name: 'muted', value: 'var:quiet'},
    ], `two warnings, strictReferences: ${strictReferences}`);
  }
}

// 0.38: chart.highlight starts from the scheme's highlight (written as its slot) and the other marks take the scheme's own muted.
{
  const own = {...scheme, highlight: 'accent3', muted: '#C8C8C8'};
  const bytes = await toPptx({name: 'Highlight', design: {colorScheme: own}, slides: [{title: 'Chart', chart: {type: 'column', data: {columns: ['Quarter', 'North', 'South'], rows: [['Q1', 3, 2]]}, highlight: {series: ['North']}}}]}, EXPORT);
  const parts = unzipSync(bytes);
  const xml = dec.decode(parts[Object.keys(parts).find(name => /charts\/chart\d+\.xml$/.test(name))]);
  assert.deepEqual([...xml.matchAll(/<c:ser>[\s\S]*?<c:spPr><a:solidFill><a:(schemeClr|srgbClr) val="(\w+)"\/>/g)].map(match => match[2]), ['accent3', 'C8C8C8']);
}
