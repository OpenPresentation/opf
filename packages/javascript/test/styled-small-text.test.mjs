// A quote's attribution, role and source, a metric's label and description and a timeline's event text and descriptions are a string or
// TextRun[], like every other text of a slide.
import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {stats, validate} from '../dist/index.js';
import {composeSlide} from '../dist/composition.js';
import {fromMarkdown, toMarkdown} from '../dist/markdown.js';
import {convertContent} from '../dist/convert.js';

const LINK = 'https://example.com/plan';
const SHORT = ['Growth ', {text: 'doubled', bold: true}];
const LONG = ['Led by ', {text: 'annual plans', italic: true}, ', which now make up most of the new business in every region we sell in.\n', {text: 'Second line', link: LINK}];
const plain = value => typeof value === 'string' ? value : value.map(run => typeof run === 'string' ? run : run.text).join('');
const FIELDS = {
  'quote.attribution': value => ({quote: {text: 'Say it', attribution: value}}),
  'quote.role': value => ({quote: {text: 'Say it', attribution: 'Ada', role: value}}),
  'quote.source': value => ({quote: {text: 'Say it', source: value}}),
  'metric.label': value => ({metric: {value: 42, label: value}}),
  'metric.description': value => ({metric: {value: 42, label: 'Growth', description: value}}),
  'timeline.0.what': value => ({timeline: [{when: 'Q1', what: value}, {what: 'Later'}]}),
  'timeline.0.description': value => ({timeline: [{when: 'Q1', what: 'Pilot', description: value}, {what: 'Later'}]}),
  'timeline.description': value => ({timeline: {name: 'Plan', description: value, events: [{what: 'Pilot'}, {what: 'Later'}]}}),
};
const at = (value, path) => path.split('.').reduce((owner, key) => owner?.[key], value);
const layoutOf = item => item.metricLayout ?? item.quoteLayout ?? item.timelineLayout;
const compose = (slide, deck = {}) => composeSlide(slide, {presentation: {...deck, slides: [slide]}, slideIndex: 0});
const partsOf = slide => compose(slide).items.flatMap(item => layoutOf(item)?.parts ?? []);
const errors = deck => validate(deck, {only: ['format', 'references']}).findings.filter(finding => finding.severity === 'error');

describe('runs in the small text of quotes, metrics and timelines', () => {
  for (const [field, payload] of Object.entries(FIELDS)) {
    test(`${field} takes runs, and its lines hold every character`, () => {
      for (const value of [SHORT, LONG]) {
        assert.deepEqual(errors({slides: [payload(value)]}), []);
        const part = partsOf(payload(value)).find(entry => entry.runs);
        assert.ok(part, 'a part is drawn from runs');
        assert.ok(plain(part.runs).replace(/\s+/g, ' ').includes(plain(value).replace(/\s+/g, ' ')));
        const drawn = part.fit.richLines.map(line => line.fragments.map(run => run.text).join('')).join(' ').replace(/\s+/g, ' ');
        assert.ok(drawn.includes(plain(value).replace(/\s+/g, ' ').split(', ')[0]), drawn);
      }
    });

    test(`${field} as one unformatted run is laid out like the string`, () => {
      const rows = value => partsOf(payload(value)).map(part => [part.role, part.fit?.fontSize, part.fit?.sourceLines?.length ?? part.fit?.richLines?.length, Math.round(part.box.y)]);
      assert.deepEqual(rows([plain(SHORT)]), rows(plain(SHORT)));
    });

    test(`${field} takes citations and footnotes`, () => {
      const slide = payload(['Claim', {text: ' proven', cite: 'a'}, {text: '', footnote: 'A note'}]);
      const deck = {references: [{id: 'a', text: 'Report'}]};
      assert.deepEqual(errors({...deck, slides: [slide]}), []);
      const composed = compose(slide, deck);
      assert.deepEqual(composed.footnotes.entries.map(entry => [entry.number, entry.kind]), [[1, 'reference'], [2, 'footnote']]);
      const part = composed.items.flatMap(item => layoutOf(item)?.parts ?? []).find(entry => entry.runs);
      assert.deepEqual(part.fit.richLines.flatMap(line => line.fragments).filter(run => /^\d$/.test(run.text)).map(run => run.text), ['1', '2']);
      assert.ok(errors({slides: [slide]}).some(finding => finding.ruleId === 'opf/cite-unknown-reference'));
    });

    test(`${field} is counted as words and kept by Markdown`, () => {
      const words = value => stats({slides: [payload(value)]}).words;
      assert.equal(JSON.stringify(words(SHORT)), JSON.stringify(words(plain(SHORT))));
      const deck = {slides: [payload(SHORT)]}, written = toMarkdown(deck);
      assert.equal(written.report.lossless, true);
      assert.deepEqual(at(fromMarkdown(written.markdown).presentation.slides[0], field), SHORT);
    });

    test(`${field}: an align on a run is reported, as it is in every text that is no paragraph`, () => {
      const {findings} = validate({slides: [payload([{text: 'A', align: 'end'}])]});
      assert.ok(findings.some(finding => finding.ruleId === 'opf/run-align-ignored'));
    });
  }

  test('a value, unit, change, date and timeline name stay plain text', () => {
    for (const slide of [{metric: {value: SHORT}}, {metric: {value: 1, unit: SHORT}}, {metric: {value: 1, delta: SHORT}}, {timeline: [{when: SHORT, what: 'a'}]}, {timeline: {name: SHORT, events: [{what: 'a'}]}}])
      assert.ok(errors({slides: [slide]}).length > 0, JSON.stringify(slide));
  });

  test('a quote footer joins the runs of its three fields', () => {
    const part = partsOf({quote: {text: 'Say it', attribution: SHORT, role: 'CTO', source: [{text: 'The Page', link: LINK}]}}).find(entry => entry.role === 'footer');
    assert.equal(plain(part.runs), 'Growth doubled\nCTO – The Page');
    assert.equal(part.runs.find(run => run.text === 'The Page').link, LINK);
  });

  test('conversions to text, list and table and back keep the formatting', () => {
    const metric = {metric: {value: 5, label: SHORT, description: LONG}};
    assert.deepEqual(convertContent(convertContent(metric, 'text').payload, 'metric').payload, metric);
    const timeline = {timeline: [{when: 'Q1', what: SHORT, description: LONG}, {what: 'Later'}]};
    for (const to of ['text', 'list', 'table']) {
      const there = convertContent(timeline, to), back = convertContent(there.payload, 'timeline');
      assert.deepEqual([there.lossless, back.lossless, back.payload], [true, true, timeline], to);
    }
    const table = {table: {columns: ['Label', 'Value'], rows: [[SHORT, 5]]}};
    assert.deepEqual(convertContent(table, 'metrics').payload.blocks[0].metric.label, SHORT);
  });
});
