import assert from 'node:assert/strict';
import {validate} from '@openpresentation/opf';
import {toSvg} from './catalog-harness.mjs'; // FA-23: registers the gallery snapshot (the documents name gallery records)

// Named colors (positive, negative, neutral, highlight, related, muted) in the preview: text runs and chart colors resolve through the effective color scheme,
// with the defaults accent5, accent4, accent6, accent1 and muted as a tint of the text color through the color map. 'negative' is also a hex
// shorthand (#BAD); it is drawn as the scheme's negative color, never as #BBAADD.
const scheme = {accent1: '#112233', accent2: '#224466', accent3: '#336699', accent4: '#AA2200', accent5: '#118833', accent6: '#777777', dark1: '#101010', dark2: '#303030', light1: '#FAFAFA', light2: '#E0E0E0'};
const runs = ['positive', 'negative', 'neutral', 'highlight', 'related', 'muted'].map(color => ({text: `${color} `, color}));
const deck = (colorScheme, design = {}) => ({name: 'Named colors', design: {colorScheme, fontScheme: 'aptos', ...design}, slides: [
  {title: 'Named colors', subtitle: 'Runs', text: runs},
  {title: 'Chart', chart: {type: 'column', data: {columns: ['Quarter', 'Up', 'Down', 'Flat'], rows: [['Q1', 3, 2, 1], ['Q2', 4, 1, 1]]}, colors: ['positive', 'negative', 'neutral']}},
]});
const fills = svg => new Set([...svg.matchAll(/fill="(#[0-9A-Fa-f]{6})"/g)].map(([, hex]) => hex.toUpperCase()));

const source = deck(scheme);
assert.equal(validate(source, {only: ['format']}).valid, true, JSON.stringify(validate(source, {only: ['format']}).findings));
const text = fills(toSvg(source, 1));
for (const hex of ['#118833', '#AA2200', '#777777', '#112233']) assert.ok(text.has(hex), `run fill ${hex}: ${[...text]}`);
assert.ok(!text.has('#BBAADD'), 'negative is the named color, not the hex shorthand');
const chart = fills(toSvg(source, 2));
for (const hex of ['#118833', '#AA2200', '#777777']) assert.ok(chart.has(hex), `chart fill ${hex}: ${[...chart]}`);

// The scheme's own values win over the defaults.
const own = fills(toSvg(deck({...scheme, positive: '#2E7D4F', negative: 'accent2'}), 1));
assert.ok(own.has('#2E7D4F') && own.has('#224466') && !own.has('#118833'), [...own].join(' '));

// A deck that uses no name draws exactly as before when its scheme sets them.
const plain = {name: 'Plain', design: {colorScheme: scheme, fontScheme: 'aptos'}, slides: [{title: 'Plain', subtitle: 'Runs', text: [{text: 'slot ', color: 'accent5'}, 'plain']}]};
assert.equal(toSvg({...plain, design: {...plain.design, colorScheme: {...scheme, positive: '#2E7D4F', highlight: 'accent6', muted: 'dark2'}}}, 1), toSvg(plain, 1));

console.log('Named color preview checks passed: runs and chart colors, scheme values, the negative shorthand and unchanged plain decks.');
