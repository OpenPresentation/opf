// OPF 0.40 (opf#1953): a gauge's styles, a metric's color and order, rules between blocks and a quote's marks, logo and order as native,
// editable PowerPoint shapes, read back unchanged and after an edit.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4H20V20H4Z"/></svg>';
const LOGO = {src: `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"><rect width="240" height="60" fill="#0F766E"/></svg>').toString('base64')}`, alt: 'Acme logo'};
const metric = (gauge, more = {}) => ({value: 72, label: 'Uptime', unit: '%', ...more, gauge: {max: 100, ...gauge}});
const quote = {text: 'We cut two days to one hour.', attribution: 'Ann Lee', role: 'COO, Acme'};
const slides = {
  ring: {metric: metric({style: 'ring', target: 80, bands: [{to: 50, color: 'accent2'}, {to: 100}]})},
  full: {metric: metric({style: 'ring'}, {value: 100})},
  bar: {metric: metric({style: 'bar'}, {color: 'negative'})},
  circles: {metric: {value: 4, label: 'Teams', gauge: {max: 10, style: 'icons'}}},
  icons: {metric: {value: 7, label: 'Teams', gauge: {max: 10, style: 'icons', icon: 'mark'}}},
  order: {metric: metric({style: 'ring'}, {order: 'label-first', color: '#B45309'})},
  between: {blocks: [{rule: 'between', composition: {mode: 'row'}, blocks: ['a', 'b', 'c'].map(label => ({metric: {value: 1, label}}))}]},
  none: {quote: {...quote, marks: 'none'}},
  large: {quote: {...quote, marks: 'large'}},
  logo: {quote: {...quote, logo: LOGO}},
  credit: {quote: {...quote, logo: LOGO, marks: 'large', order: 'credit-first'}},
};
const names = Object.keys(slides), at = name => names.indexOf(name);
const deck = {name: 'Looks', language: 'en', icons: {mark: ICON}, slides: names.map(name => ({title: `The ${name} slide`, ...slides[name]}))};
const files = unzipSync(await toPptx(deck)), part = name => `ppt/slides/slide${at(name) + 1}.xml`, slide = name => strFromU8(files[part(name)]);
const shapes = (name, match) => [...slide(name).matchAll(/<p:(sp|pic|cxnSp)>[\s\S]*?<\/p:\1>/g)].map(found => found[0]).filter(shape => match.test(/<p:cNvPr\b[^>]*name="([^"]*)"/.exec(shape)[1]));
const presets = list => list.map(shape => /prst="(\w+)"/.exec(shape)[1]);
const nameOf = shape => /<p:cNvPr\b[^>]*name="([^"]*)"/.exec(shape)[1];

// Native presets, one shape a part, each with its own name.
assert.deepEqual(presets(shapes('ring', /gauge/)), ['blockArc', 'blockArc', 'blockArc', 'line']);
assert.deepEqual(presets(shapes('full', /gauge/)), ['donut', 'donut']);
assert.match(shapes('full', /gauge value/)[0], /<a:gd name="adj" fmla="val 11000"\/>/);
assert.deepEqual(presets(shapes('bar', /gauge (?:track|value)/)), ['roundRect', 'roundRect']);
assert.deepEqual(presets(shapes('circles', /gauge icon/)), Array(10).fill('ellipse'));
const glyphs = shapes('icons', /^OPF icon /);
assert.equal(glyphs.length, 10);
for (const name of names) { const all = shapes(name, /./).map(nameOf); assert.equal(new Set(all).size, all.length, `${name}: every shape has its own name`); }
// The color of the value is the one written; the filled part of the gauge has it too.
const valueColor = /<a:srgbClr val="B45309"\/>/;
assert.match(shapes('order', /gauge value/)[0], valueColor);
assert.ok(shapes('order', /value line/).some(shape => valueColor.test(shape)), 'the value');
// Upright lines between three blocks.
const rules = shapes('between', /^OPF block rule /);
assert.equal(rules.length, 2);
for (const rule of rules) assert.match(rule, /<a:ext cx="0" cy="[1-9]\d+"\/>/);
// The quote: no marks in the text, one text box for the large one, the logo a whole picture.
assert.match(slide('none'), /<a:t>We cut /);
assert.doesNotMatch(slide('none'), /[“”]/);
assert.match(slide('large'), /<a:t>“<\/a:t>/);
assert.match(slide('large'), /<a:t>We cut /);
assert.doesNotMatch(slide('large'), /”/);
const [logo] = shapes('logo', /^OPF quote logo /);
assert.match(logo, /descr="Acme logo"/);
assert.doesNotMatch(logo, /srcRect/);
const [, cx, cy] = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(logo);
assert.ok(Math.abs(cx / cy - 4) < .01, 'the logo keeps its proportions');

const blockOf = (imported, name) => { const found = imported.slides[at(name)]; return found.metric !== undefined || found.quote !== undefined ? found : found.blocks.find(block => block.metric !== undefined || block.quote !== undefined) ?? found; };
// Unchanged, every slide comes back as written.
const back = await fromPptx(zipSync(files));
for (const name of names) {
  if (name === 'between') assert.deepEqual(back.slides[at(name)].blocks[0].rule, 'between');
  else assert.deepEqual(blockOf(back, name)[slides[name].metric ? 'metric' : 'quote'], slides[name].metric ?? slides[name].quote, name);
}

const edited = async (name, change) => {
  const xml = slide(name), next = change(xml), notes = [];
  assert.notEqual(next, xml, `the ${name} edit changes the slide`);
  const imported = await fromPptx(zipSync({...files, [part(name)]: strToU8(next)}), {onDiagnostic: note => notes.push(note.code)});
  return {block: blockOf(imported, name), slide: imported.slides[at(name)], notes};
};
const without = (xml, name) => xml.replace(/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g, shape => nameOf(shape) === name ? '' : shape);
const within = (xml, name, change) => xml.replace(/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g, shape => nameOf(shape) === name ? change(shape) : shape);

// A word edited in PowerPoint: the gauge, its color and its order stay.
for (const name of ['ring', 'full', 'bar', 'circles', 'icons', 'order']) {
  const word = slides[name].metric.label, {block} = await edited(name, xml => xml.replace(`<a:t>${word}</a:t>`, '<a:t>Changed</a:t>'));
  assert.deepEqual(block.metric, {...slides[name].metric, label: 'Changed'}, name);
}
// A bar made longer says another number, so the gauge is not brought back and its shapes stay.
const longer = await edited('bar', xml => within(xml, nameOf(shapes('bar', /gauge value/)[0]), shape => shape.replace(/(<a:ext cx=")(\d+)/, (_match, head, width) => `${head}${Math.round(width * 1.2)}`)));
assert.equal(longer.block.metric.gauge, undefined);
assert.ok(longer.notes.includes('metric-gauge-not-restored'));
assert.ok(JSON.stringify(longer.slide).includes('roundedRectangle'));
// A recolored circle and a deleted one do the same.
const circle = nameOf(shapes('circles', /gauge icon 5/)[0]);
assert.equal((await edited('circles', xml => without(xml, circle))).block.metric.gauge, undefined);
// A ring moved in PowerPoint is still the ring.
const ringName = nameOf(shapes('full', /gauge value/)[0]);
assert.deepEqual((await edited('full', xml => within(xml, ringName, shape => shape.replace(/<a:off x="(\d+)"/, (_match, x) => `<a:off x="${Number(x) + 12700}"`)))).block.metric.gauge, slides.full.metric.gauge);

// A quote's words edited: its marks, logo and order stay.
for (const name of ['none', 'large', 'logo', 'credit']) {
  const {block} = await edited(name, xml => xml.replace('two days', 'six days'));
  const {logo: kept, ...rest} = block.quote, {logo: written, ...expected} = slides[name].quote;
  assert.deepEqual(rest, {...expected, text: 'We cut six days to one hour.'}, name);
  assert.equal(kept?.alt, written?.alt, name);
}
const lost = await edited('logo', xml => without(xml, nameOf(logo)));
assert.equal(lost.block.quote.logo, undefined);
assert.equal(lost.block.quote.text, quote.text);
assert.ok(lost.notes.includes('quote-logo-missing'));
console.log('metric and quote looks passed: native shapes, the round trip, and edits.');
