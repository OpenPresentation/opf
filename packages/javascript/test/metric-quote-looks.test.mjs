// OPF 0.40 (opf#1953): a gauge's styles, a metric's color and order, rules between blocks, and a quote's marks, logo and order.
import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from '../dist/index.js';
import { composeSlide, layoutMetric, layoutQuote, metricGaugeCount, metricGaugeDrawing } from '../dist/composition.js';

const LOGO = { src: `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"><rect width="240" height="60"/></svg>').toString('base64')}`, alt: 'Acme logo' };
const compose = (slide, deck = {}) => { const document = { name: 'T', language: 'en', ...deck, slides: [slide] }; return composeSlide(slide, { presentation: document, slideIndex: 0 }); };
const metrics = composed => composed.items.filter(item => item.metricLayout).map(item => item.metricLayout);
const part = (layout, role) => layout.parts.find(entry => entry.role === role);
const colors = { surface: '#FFFFFF', text: '#111111', primary: '#005BBB', muted: '#666666' };
const box = { x: 0, y: 0, width: 400, height: 400 };
const metric = (gauge, more = {}) => ({ value: 72, label: 'Uptime', unit: '%', ...more, gauge: { max: 100, ...gauge } });

test('the default style, order and marks named are the ones a block has without them', () => {
  const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(compose({ title: 'A', ...a }).items[1].box)), JSON.parse(JSON.stringify(compose({ title: 'A', ...b }).items[1].box)));
  same({ metric: metric({}) }, { metric: metric({ style: 'arc' }, { order: 'value-first' }) });
  same({ quote: { text: 'Good.', attribution: 'Ann' } }, { quote: { text: 'Good.', attribution: 'Ann', marks: 'inline', order: 'quote-first' } });
});

test('a ring holds the value in its middle and prints no ends', () => {
  const [layout] = metrics(compose({ title: 'A', metric: metric({ style: 'ring' }) })), { gauge } = layout, value = part(layout, 'value');
  assert.equal(gauge.style, 'ring');
  assert.deepEqual(gauge.ends, []);
  assert.ok(Math.abs(value.linePositions[0].baseline - .36 * value.fit.fontSize - gauge.center.y) < 1);
  assert.ok(part(layout, 'label').box.y >= gauge.box.y + gauge.box.height);
  assert.deepEqual(metricGaugeDrawing(gauge, colors).arcs.map(arc => [arc.part, arc.shape ?? 'blockArc']), [['gauge track', 'donut'], ['gauge value', 'blockArc']]);
  const full = metrics(compose({ title: 'A', metric: { value: 100, gauge: { max: 100, style: 'ring' } } }))[0];
  assert.equal(metricGaugeDrawing(full.gauge, colors).arcs.at(-1).shape, 'donut', 'a full turn is a whole ring');
});

test('a bar has round ends without bands, and square bands under a thinner value', () => {
  const plain = metrics(compose({ title: 'A', metric: metric({ style: 'bar' }) }))[0], arcs = metricGaugeDrawing(plain.gauge, colors).arcs;
  assert.deepEqual(arcs.map(arc => arc.shape), ['roundRect', 'roundRect']);
  assert.ok(Math.abs(arcs[1].frame.width / arcs[0].frame.width - .72) < .001);
  assert.deepEqual(plain.gauge.ends.map(end => end.text), ['0', '100']);
  const banded = metrics(compose({ title: 'A', metric: metric({ style: 'bar', target: 80, bands: [{ to: 50 }, { to: 100 }] }) }))[0], drawing = metricGaugeDrawing(banded.gauge, colors);
  assert.deepEqual(drawing.arcs.map(arc => arc.shape), ['rect', 'rect', 'rect']);
  assert.ok(drawing.arcs[2].frame.height < drawing.arcs[0].frame.height);
  assert.ok(drawing.target);
  const rtl = metricGaugeDrawing(metrics(compose({ title: 'A', metric: metric({ style: 'bar' }) }, { language: 'ar' }))[0].gauge, colors).arcs;
  assert.ok(rtl[1].frame.x > rtl[0].frame.x, 'a right-to-left bar fills from the right');
});

test('icons are one a unit up to fifty, else ten', () => {
  assert.deepEqual(metricGaugeCount({ min: 0, max: 10, value: 7 }), { count: 10, filled: 7 });
  assert.deepEqual(metricGaugeCount({ min: 0, max: 50, value: 12 }), { count: 50, filled: 12 });
  assert.deepEqual(metricGaugeCount({ min: 0, max: 100, value: 72 }), { count: 10, filled: 7 });
  assert.deepEqual(metricGaugeCount({ min: 0, max: 1, value: .5 }), { count: 1, filled: 1 });
  const { gauge } = metrics(compose({ title: 'A', metric: { value: 3, gauge: { max: 8, style: 'icons' } } }))[0], arcs = metricGaugeDrawing(gauge, colors).arcs;
  assert.equal(arcs.length, 8);
  assert.equal(new Set(arcs.map(arc => arc.part)).size, 8);
  assert.deepEqual(arcs.map(arc => arc.role === 'value'), [true, true, true, false, false, false, false, false]);
  // The document's own icon is drawn as the slide's icons, one for each square.
  const composed = compose({ title: 'A', metric: { value: 3, color: 'negative', gauge: { max: 8, style: 'icons', icon: 'dot' } } }, { icons: { dot: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4H20V20H4Z"/></svg>' } });
  const icons = (composed.icons ?? []).filter(icon => icon.path === 'slides.0.metric.gauge.icon');
  assert.deepEqual(icons.map(icon => icon.index), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(new Set(icons.map(icon => icon.colors.glyph.hex)).size, 2);
  assert.deepEqual(metricGaugeDrawing(metrics(composed)[0].gauge, colors).arcs, []);
});

test('a gauge without room falls back to a plain metric', () => {
  for (const style of ['ring', 'bar', 'icons']) {
    const layout = layoutMetric({ value: 72, label: 'Uptime' }, { x: 0, y: 0, width: 60, height: 60 }, { gauge: { style, min: 0, max: 100, value: 72, bands: [], ends: ['0', '100'] } });
    assert.equal(layout.gauge, undefined, style);
    assert.equal(layout.gaugeDropped, true, style);
  }
});

test('different gauges side by side set their labels on one line', () => {
  const layouts = metrics(compose({ title: 'A', blocks: ['ring', 'bar', 'icons'].map(style => ({ metric: metric({ style }) })) }));
  const lines = layouts.map(layout => part(layout, 'label').linePositions[0].baseline);
  assert.ok(Math.max(...lines) - Math.min(...lines) < .1, String(lines));
  // The gauge moves with its text.
  assert.ok(layouts.every(layout => layout.gauge.box.y + layout.gauge.box.height <= part(layout, 'label').box.y + .1));
});

test('label-first puts the label over the value or its gauge', () => {
  for (const gauge of [undefined, { max: 100 }, { max: 100, style: 'ring' }, { max: 100, style: 'bar' }, { max: 100, style: 'icons' }]) {
    const layout = metrics(compose({ title: 'A', metric: { value: 72, label: 'Uptime', order: 'label-first', ...(gauge ? { gauge } : {}) } }))[0], label = part(layout, 'label'), foot = label.box.y + label.fit.lines.length * label.fit.lineHeight;
    assert.equal(layout.overflow, false);
    assert.ok(foot <= part(layout, 'value').box.y + 1, JSON.stringify(gauge));
    assert.equal(!!layout.gauge, !!gauge);
    if (gauge) assert.ok(foot <= layout.gauge.box.y + 1);
  }
});

test('rules between blocks: upright side by side, across between rows', () => {
  const blocks = ['a', 'b', 'c'].map(label => ({ metric: { value: 1, label } }));
  const row = compose({ title: 'A', blocks: [{ rule: 'between', composition: { mode: 'row' }, blocks }] }).blockRules;
  assert.deepEqual(row.map(rule => [rule.position, rule.upright]), [['between', true], ['between', true]]);
  assert.ok(row.every(rule => rule.box.height > 10 * rule.box.width));
  const column = compose({ title: 'A', blocks: [{ rule: { position: 'between', width: 2 }, composition: { mode: 'column' }, blocks }] }).blockRules;
  assert.equal(column.length, 2);
  assert.ok(column.every(rule => !rule.upright && rule.box.width > 10 * rule.box.height));
  const alone = compose({ title: 'A', blocks: [{ rule: 'between', blocks: [{ text: 'One' }] }] });
  assert.equal(alone.blockRules, undefined);
  assert.ok(alone.diagnostics.some(entry => entry.code === 'rule-not-drawn'));
});

test('a quote without marks, under a large one, with a logo and its credit first', () => {
  const quote = { text: 'We cut two days to one hour.', attribution: 'Ann Lee', role: 'COO' }, lay = more => layoutQuote({ ...quote, ...more }, box, { language: 'en' });
  const body = layout => layout.parts.find(entry => entry.role === 'body'), footer = layout => layout.parts.find(entry => entry.role === 'footer');
  assert.match(body(lay({})).text, /^“.*”$/);
  assert.equal(body(lay({ marks: 'none' })).text, quote.text);
  const large = lay({ marks: 'large' });
  assert.equal(body(large).text, quote.text);
  assert.equal(large.mark.text, '“');
  assert.ok(large.mark.fit.fontSize > 1.5 * body(large).fit.fontSize);
  const logo = layoutQuote({ ...quote, logo: LOGO }, box, { language: 'en', logoAspect: 4 });
  assert.ok(Math.abs(logo.logo.box.width / logo.logo.box.height - 4) < 1e-6);
  assert.ok(body(logo).box.y < logo.logo.box.y && logo.logo.box.y + logo.logo.box.height <= footer(logo).box.y);
  const first = lay({ logo: LOGO, order: 'credit-first', marks: 'large' });
  assert.ok(first.logo.box.y < footer(first).box.y && footer(first).box.y < first.mark.box.y + first.mark.box.height && footer(first).box.y < body(first).box.y);
  for (const layout of [large, logo, first]) assert.equal(layout.overflow, false);
  assert.equal(layoutQuote({ ...quote, logo: LOGO, marks: 'large' }, { ...box, height: 60 }, { language: 'en' }).overflow, true, 'a cell too low is reported');
  const drawn = compose({ title: 'A', quote: { ...quote, logo: LOGO } }).items.find(item => item.quoteLayout).quoteLayout.logo.box;
  assert.ok(Math.abs(drawn.width / drawn.height - 4) < .01, 'the logo keeps its own proportions');
});

test('the format accepts the keys, and the rules read them', () => {
  const findings = block => validate({ name: 'T', language: 'en', slides: [{ title: 'A', ...block }] }).findings.map(finding => finding.ruleId);
  assert.deepEqual(findings({ metric: metric({ style: 'ring' }, { color: 'positive', order: 'label-first' }) }), []);
  assert.deepEqual(findings({ quote: { text: 'Good.', logo: LOGO, marks: 'large', order: 'credit-first' } }), []);
  assert.ok(findings({ metric: metric({ style: 'pie' }) }).includes('opf/schema'));
  assert.ok(findings({ quote: { text: 'Good.', marks: 'big' } }).includes('opf/schema'));
  assert.ok(findings({ metric: metric({ style: 'icons', icon: 'nope:zzz' }) }).includes('opf/icon-unknown'));
  assert.ok(findings({ metric: { value: 1, color: '#FEFEFE' } }).includes('opf/text-contrast'));
  assert.ok(findings({ quote: { text: 'Good.', logo: { src: LOGO.src } } }).includes('opf/missing-alt-text'));
});

test('a large mark and a logo do not keep a lone quote small, nor at the top of the slide', () => {
  const size = more => { const composed = compose({ title: 'A', quote: { text: ['Say it ', { text: 'plainly', bold: true }, ', and say it once.'], attribution: [{ text: 'Ann Lee', bold: true }], role: 'Editor', source: 'Yearbook', ...more } }), item = composed.items.find(entry => entry.quoteLayout); return { size: part(item.quoteLayout, 'body').fit.fontSize, bounds: item.quoteLayout.bounds, height: composed.height ?? 720 }; };
  const plain = size({});
  for (const more of [{ marks: 'large' }, { logo: LOGO }, { marks: 'large', logo: LOGO }, { marks: 'large', logo: LOGO, order: 'credit-first' }]) {
    const styled = size(more);
    assert.equal(styled.size, plain.size, JSON.stringify(Object.keys(more)));
    assert.ok(styled.bounds.y > 160, `${styled.bounds.y}: in the middle of the body`);
  }
});
