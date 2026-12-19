import assert from 'node:assert/strict';
import {validate} from '@openpresentation/opf';
import {resolvePresentation, toSvg} from './catalog-harness.mjs'; // FA-23: registers the gallery snapshot (the documents name gallery records)

// Named colors (positive, negative, neutral, highlight, muted) in the preview: text runs and chart colors resolve through the effective color scheme,
// with the defaults: positive and negative the engine's green and red for the slide's ground, neutral the secondary text color (textSecondary),
// highlight the primary role (accent1 here) and muted a faint tint of the text color through the color map. 'negative' is also a hex
// shorthand (#BAD); it is drawn as the scheme's negative color, never as #BBAADD.
const scheme = {accent1: '#112233', accent2: '#224466', accent3: '#336699', accent4: '#AA2200', accent5: '#118833', accent6: '#777777', dark1: '#101010', dark2: '#303030', light1: '#FAFAFA', light2: '#E0E0E0'};
const runs = ['positive', 'negative', 'neutral', 'highlight', 'muted'].map(color => ({text: `${color} `, color}));
const deck = (colorScheme, design = {}) => ({name: 'Named colors', design: {colorScheme, fontScheme: 'aptos', ...design}, slides: [
  {title: 'Named colors', subtitle: 'Runs', text: runs},
  {title: 'Chart', chart: {type: 'column', data: {columns: ['Quarter', 'Up', 'Down', 'Flat'], rows: [['Q1', 3, 2, 1], ['Q2', 4, 1, 1]]}, colors: ['positive', 'negative', 'neutral']}},
]});
const fills = svg => new Set([...svg.matchAll(/fill="(#[0-9A-Fa-f]{6})"/g)].map(([, hex]) => hex.toUpperCase()));

const source = deck(scheme);
assert.equal(validate(source, {only: ['format']}).valid, true, JSON.stringify(validate(source, {only: ['format']}).findings));
const text = fills(toSvg(source, 1));
for (const hex of ['#15803D', '#B91C1C', '#303030', '#112233']) assert.ok(text.has(hex), `run fill ${hex}: ${[...text]}`);
assert.ok(!text.has('#BBAADD'), 'negative is the named color, not the hex shorthand');
const chart = fills(toSvg(source, 2));
for (const hex of ['#15803D', '#B91C1C', '#303030']) assert.ok(chart.has(hex), `chart fill ${hex}: ${[...chart]}`);

// The scheme's own values win over the defaults.
const own = fills(toSvg(deck({...scheme, positive: '#2E7D4F', negative: 'accent2'}), 1));
assert.ok(own.has('#2E7D4F') && own.has('#224466') && !own.has('#118833'), [...own].join(' '));

// A deck that uses no name draws exactly as before when its scheme sets them.
const plain = {name: 'Plain', design: {colorScheme: scheme, fontScheme: 'aptos'}, slides: [{title: 'Plain', subtitle: 'Runs', text: [{text: 'slot ', color: 'accent5'}, 'plain']}]};
assert.equal(toSvg({...plain, design: {...plain.design, colorScheme: {...scheme, positive: '#2E7D4F', highlight: 'accent6', muted: 'dark2'}}}, 1), toSvg(plain, 1));

console.log('Named color preview checks passed: runs and chart colors, scheme values, the negative shorthand and unchanged plain decks.');

// A record's named color that names another named color is ignored (it takes its default) and reported.
{
  const diagnostics = [];
  const embedded = {name: 'Ignored', catalogs: {custom: {colorSchemes: {brand: {name: 'Brand', ...scheme, positive: 'negative'}}}}, design: {colorScheme: 'brand', fontScheme: 'aptos'}, slides: [{title: 'One', subtitle: 'Runs', text: [{text: 'positive ', color: 'positive'}]}]};
  const svg = toSvg(embedded, 1, {onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
  assert.ok(fills(svg).has('#15803D'), 'the ignored value takes the default green');
  assert.deepEqual(diagnostics.filter(diagnostic => diagnostic.code === 'named-color-ignored').map(({severity, path, name, value}) => ({severity, path, name, value})), [{severity: 'warning', path: 'design.colorScheme', name: 'positive', value: 'negative'}]);
}

// 0.38: chart.highlight and a table's highlighted rows start from the scheme's highlight, and a chart's other marks take the scheme's own muted.
{
  const {tableHighlightColor} = await import('@openpresentation/opf/composition');
  const own = {...scheme, highlight: 'accent3', muted: '#C8C8C8'};
  const document = {name: 'Highlights', design: {colorScheme: own, fontScheme: 'aptos'}, slides: [
    {title: 'Chart', chart: {type: 'column', data: {columns: ['Quarter', 'North', 'South'], rows: [['Q1', 3, 2], ['Q2', 4, 1]]}, highlight: {series: ['North']}}},
    {title: 'Table', table: {columns: ['Region', 'Q1'], rows: [['North', 3], ['South', 2]], highlight: {rows: ['North']}}},
  ]};
  const chartFills = fills(toSvg(document, 1));
  assert.ok(chartFills.has('#336699') && chartFills.has('#C8C8C8') && !chartFills.has('#112233'), `highlight accent3 and the scheme muted: ${[...chartFills]}`);
  const background = resolvePresentation(document).slides[1].design.colors.background;
  const text = resolvePresentation(document).slides[1].design.colors.text;
  assert.ok(fills(toSvg(document, 2)).has(tableHighlightColor(background, '#336699', text)), 'the table tint mixes toward the scheme highlight');
}

// The default highlight is the primary role, so a variant that reorders the accents highlights in its own primary (here accent3), as a
// scheme that names that slot does, and never in the scheme's accent1.
{
  const variant = {background: 'light2', accents: ['accent3', 'accent2', 'accent1', 'accent4', 'accent5', 'accent6']};
  const chartDeck = colorScheme => ({name: 'Variant', design: {colorScheme, fontScheme: 'aptos', variant}, slides: [
    {title: 'Chart', chart: {type: 'column', data: {columns: ['Quarter', 'North', 'South'], rows: [['Q1', 3, 2], ['Q2', 4, 1]]}, highlight: {series: ['North']}}},
  ]});
  const byDefault = toSvg(chartDeck(scheme), 1);
  assert.equal(byDefault, toSvg(chartDeck({...scheme, highlight: 'accent3'}), 1), 'the default highlight is the variant primary');
  assert.equal(byDefault, toSvg(chartDeck({...scheme, highlight: 'primary'}), 1));
  assert.notEqual(byDefault, toSvg(chartDeck({...scheme, highlight: 'accent1'}), 1), 'accent1 is not the primary on this variant');
}
