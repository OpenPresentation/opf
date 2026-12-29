// The runs of a quote's attribution, role and source, a metric's label and description and a timeline's event text and descriptions: written
// as native runs, and read back with their formatting, links, named colors, citations and footnotes, also after an edit in PowerPoint.
import assert from 'node:assert/strict';
import {unzipSync, zipSync} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';

const decode = bytes => new TextDecoder().decode(bytes), encode = text => new TextEncoder().encode(text);
const LINK = 'https://example.com/plan', SLIDE = 'ppt/slides/slide1.xml';
const SHORT = ['Growth ', {text: 'doubled', bold: true}, ' in ', {text: 'Europe', color: 'accent2'}];
const LONG = ['Led by the ', {text: 'annual plan', link: LINK}, ', which now makes up most of the new business in every region we sell in today.\n', {text: 'Second line', underline: true}];
const NOTED = ['Claim ', {text: 'proven', bold: true, cite: 'a'}, ' and ', {text: 'measured', underline: true, footnote: 'In May.'}];
const references = [{id: 'a', text: 'Annual report'}];
const design = {fontScheme: 'roboto'};
const PAYLOADS = {
  quote: value => ({quote: {text: 'Say it plainly.', attribution: value, role: 'Editor', source: value}}),
  'quote role': value => ({quote: {text: 'Say it plainly.', attribution: 'Ada', role: value}}),
  metric: value => ({metric: {value: 1500, unit: 'people', label: value, description: value, delta: 12, trend: 'up'}}),
  timeline: value => ({timeline: [{when: 'Q1', what: value, description: value}, {when: 'Q2', what: 'Plain', description: 'Text'}]}),
  'named timeline': value => ({timeline: {name: 'Plan', description: value, events: [{what: value, duration: 1}, {what: 'Later', duration: 3}]}}),
};
const deckOf = (payload, extra = {}) => ({design, ...extra, slides: [{title: 'Slide', ...payload}]});
const roundTrip = async (deck, edit) => {
  const diagnostics = [], fonts = await loadFonts();
  let bytes = await toPptx(deck, {fonts});
  if (edit) {
    const entries = unzipSync(bytes), before = decode(entries[SLIDE]), after = edit(before);
    assert.notEqual(after, before, 'the edit changed the slide');
    bytes = zipSync({...entries, [SLIDE]: encode(after)});
  }
  const presentation = await fromPptx(bytes, {fonts, onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
  return {slide: presentation.slides[0], presentation, codes: diagnostics.map(diagnostic => diagnostic.code), xml: decode(unzipSync(bytes)[SLIDE])};
};
let checks = 0;

for (const [name, payload] of Object.entries(PAYLOADS)) {
  const key = Object.keys(payload(''))[0];
  for (const value of name.startsWith('quote') ? [SHORT] : [SHORT, LONG]) {
    const {slide, xml, codes} = await roundTrip(deckOf(payload(value)));
    assert.deepEqual(slide[key], payload(value)[key], `${name}: the runs come back as written`);
    assert.ok(!codes.some(code => code.startsWith('invalid-')), `${name}: ${codes}`);
    if (value === SHORT) assert.match(xml, /<a:rPr[^>]* b="1"[^>]*>(?:(?!<\/a:rPr>).)*<\/a:rPr><a:t>doubled<\/a:t>/, `${name}: a bold run is a native bold run`);
    checks += 3;
  }
  const noted = await roundTrip(deckOf(payload(NOTED), {references}));
  assert.deepEqual(noted.slide[key], payload(NOTED)[key], `${name}: citations and footnotes come back`);
  assert.deepEqual(noted.presentation.references, references);
  checks += 2;
}

// The native text is authoritative: a word edited in PowerPoint keeps the formatting around it.
for (const [name, field] of [['quote', slide => slide.quote.attribution], ['metric', slide => slide.metric.label], ['timeline', slide => slide.timeline[0].what]]) {
  const {slide, codes} = await roundTrip(deckOf(PAYLOADS[name](SHORT)), xml => xml.replace('<a:t>doubled</a:t>', '<a:t>tripled</a:t>'));
  const value = field(slide);
  assert.deepEqual(value, ['Growth ', {text: 'tripled', bold: true}, ' in ', {text: 'Europe', color: 'accent2'}], `${name}: the edited word is bold`);
  assert.ok(!codes.some(code => code.startsWith('invalid-')), `${name}: ${codes}`);
  // Bold taken off in PowerPoint is taken off here: the word is in the regular face, lighter than the medium or semibold text around it.
  const plainer = await roundTrip(deckOf(PAYLOADS[name](['Growth ', {text: 'doubled', bold: true}])), xml => xml.replace(/(<a:rPr[^>]*) b="1"([^>]*>(?:(?!<\/a:rPr>).)*<\/a:rPr><a:t>doubled<\/a:t>)/, '$1 b="0"$2'));
  assert.deepEqual(field(plainer.slide), ['Growth ', {text: 'doubled', fontWeight: 400}], `${name}: the word is no longer bold`);
  checks += 3;
}

// A quote body with a named color is a valid quote (it was imported as loose text before).
{
  const quote = {text: ['Good ', {text: 'writing', color: 'accent2'}, ' is clear'], attribution: 'Ada'};
  assert.deepEqual((await roundTrip(deckOf({quote}))).slide.quote, quote);
  checks += 1;
}
console.log(`Styled quote, metric and timeline text passed: ${checks} checks.`);
