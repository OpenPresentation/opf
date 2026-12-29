// opf#1435: a filled deck keeps its variables and tokens and says where it came from; `refresh` brings in new values and a newer template.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OPFRefreshError, assertValid, deckNames, fill, refresh, resolveVariables } from '@openpresentation/opf';

const template = () => ({
  id: '0b2f7a52-6f0b-4e0e-9a53-3f6f4f1f7a10',
  name: 'Quarterly review',
  template: true,
  version: 7,
  variables: {
    client: { type: 'text' },
    saved: { type: 'number', format: '$#,##0' },
    hours: { type: 'number' },
    quarter: { type: 'text', value: 'Q3' },
    brand: '#0F6E56',
    note: { type: 'text', required: false },
  },
  slides: [
    { id: 'result', title: '{{client}} saved {{saved}} this quarter', blocks: [{ id: 'saved-block', metric: { value: 'var:saved', label: 'Saved in {{quarter}}' } }, { id: 'hours-block', metric: { value: 'var:hours', label: 'Hours of work removed' } }] },
    { id: 'next', title: 'What comes next', text: 'var:note', list: ['Second plant', 'Night shift'] },
  ],
});
const csv = 'client,saved,hours\nInitech,12000,90\nGlobex,48200,260\n';
const files = { madeFrom: { template: 'review.opf.json', data: 'clients.csv' } };
const globex = (data = csv, from = template()) => fill(from, data, files).decks.find((deck) => deck.record.client === 'Globex').presentation;
const refuses = (code, run) => assert.throws(run, (error) => error instanceof OPFRefreshError && error.code === code, code);

test('a filled deck keeps its tokens, has the values in its variables and says where it came from', () => {
  const deck = globex();
  assertValid(deck);
  assert.deepEqual(deck.madeFrom, { template: 'review.opf.json', templateVersion: 7, data: 'clients.csv', row: { client: 'Globex' } });
  assert.deepEqual(Object.keys(deck), ['name', 'madeFrom', 'variables', 'slides']);
  assert.equal(deck.variables.saved.value, 48200);
  assert.equal(deck.slides[0].title, '{{client}} saved {{saved}} this quarter');
  const flat = fill(template(), csv, { flatten: true }).decks[1].presentation;
  assert.equal(flat.slides[0].title, 'Globex saved $48,200 this quarter');
  assert.equal(flat.madeFrom, undefined);
  assert.equal(JSON.stringify(flat).includes('hours"'), false);
  assert.deepEqual(resolveVariables(deck).presentation.slides, flat.slides);
});

test('text that looks like a token, an escaped token, examples and a color give the same slides kept or flat', () => {
  const deck = { template: true, variables: { a: { type: 'text' }, b: { type: 'text', example: 'Sample' }, tint: { type: 'color' }, rich: { type: 'text' } }, slides: [{ title: '\\{{a}} is {{a}}', subtitle: '{{b}}', text: 'var:rich', design: { background: 'var:tint' } }] };
  const record = { a: '{{b}} and \\{{b}}', tint: '#102030', rich: [{ text: 'Bold', bold: true }] };
  const [kept, flat] = [{}, { flatten: true }].map((options) => fill(deck, record, { examples: true, ...options }).decks[0].presentation);
  assert.deepEqual(resolveVariables(kept).presentation.slides, flat.slides);
  assert.equal(flat.slides[0].title, '{{a}} is {{b}} and \\{{b}}');
  assert.equal(kept.variables.b.value, 'Sample');
});

test('the row is a column that differs in every line, never a number a refresh changes; else the position', () => {
  const rows = (data, options) => fill({ ...template(), variables: { saved: { type: 'number' }, client: { type: 'text' }, hours: { type: 'number', required: false } } }, data, { ...files, partial: true, ...options }).decks.map((deck) => deck.presentation.madeFrom.row);
  assert.deepEqual(rows('saved,client\n1,A\n2,B\n'), [{ client: 'A' }, { client: 'B' }]);
  assert.deepEqual(rows('saved,client,region\n1,A,North\n2,A,South\n'), [{ region: 'North' }, { region: 'South' }]);
  assert.deepEqual(rows('saved,client,account\n1,A,1001\n2,A,1002\n'), [{ account: '1001' }, { account: '1002' }]);
  assert.deepEqual(rows('saved,client\n1,A\n2,A\n'), [1, 2]);
  assert.deepEqual(rows('saved,client,region\n1,A,North\n2,B,South\n', { rowKey: 'region' }), [{ region: 'North' }, { region: 'South' }]);
  assert.throws(() => rows('saved,client\n1,A\n2,A\n', { rowKey: 'client' }), /cannot name the rows/);
  assert.equal(fill(template(), { client: 'Globex', saved: 1, hours: 2 }, files).decks[0].presentation.madeFrom.row, undefined);
});

test('new numbers come in and an edited title stays', () => {
  const deck = globex();
  deck.slides[0].title = '{{client}} saved {{saved}}, twice the plan';
  const before = structuredClone(deck);
  const result = refresh(deck, 'client,saved,hours\nGlobex,61500,310\nInitech,13000,95\n');
  assert.deepEqual(deck, before);
  assertValid(result.presentation);
  assert.equal(resolveVariables(result.presentation).presentation.slides[0].title, 'Globex saved $61,500, twice the plan');
  assert.deepEqual(result.changed, [{ id: 'saved', from: 48200, to: 61500 }, { id: 'hours', from: 260, to: 310 }]);
  assert.deepEqual(result.notGiven, ['quarter', 'brand', 'note']);
  assert.deepEqual(result.presentation.madeFrom, deck.madeFrom);
  assert.equal(result.complete, true);
});

test('keep: true protects a value and reports the one it did not use', () => {
  const deck = globex();
  Object.assign(deck.variables.hours, { value: 275, keep: true });
  assertValid(deck);
  const result = refresh(deck, 'client,saved,hours\nGlobex,61500,310\n');
  assert.equal(result.presentation.variables.hours.value, 275);
  assert.deepEqual(result.kept, [{ id: 'hours', value: 275, given: 310 }]);
  assert.deepEqual(result.changed.map((entry) => entry.id), ['saved']);
  // The same number in another form is no difference.
  assert.deepEqual(refresh(deck, 'client,saved,hours\nGlobex,61500,275\n').kept, []);
});

test('a row that is gone or no longer unique, and a deck without variables, are refused with the reason', () => {
  const deck = globex();
  refuses('row-not-found', () => refresh(deck, 'client,saved,hours\nInitech,1,2\n'));
  refuses('row-ambiguous', () => refresh(deck, 'client,saved,hours\nGlobex,1,2\nGlobex,3,4\n'));
  const { madeFrom: _madeFrom, ...unnamed } = deck;
  refuses('row-ambiguous', () => refresh(unnamed, csv));
  const { brand: _brand, ...rest } = template().variables;
  refuses('not-filled', () => refresh(fill({ ...template(), variables: rest }, csv, { flatten: true }).decks[0].presentation, csv));
  refuses('template-was-needed', () => refresh(deck, csv, { template: template() }));
});

test('a newer template is merged: its new slide and default arrive, the edits and the filled values stay', () => {
  const deck = globex();
  deck.id = '6b7f3f52-1f0b-4e0e-9a53-3f6f4f1f7a11';
  deck.slides[0].title = '{{client}} saved {{saved}}, twice the plan';
  deck.variables.hours.keep = true;
  const next = template();
  next.version = 8;
  next.variables.quarter.value = 'Q4';
  next.variables.saved.format = '$#,##0.0';
  next.slides[1].list.push('Spare parts');
  next.slides.push({ id: 'thanks', title: 'Thank you, {{client}}' });
  const result = refresh(deck, 'client,saved,hours\nGlobex,61500,310\n', { template: next, templateWas: template() });
  assert.equal(result.merge.clean, true, JSON.stringify(result.merge.conflicts));
  assertValid(result.presentation);
  assert.equal(result.presentation.id, deck.id);
  assert.equal(result.presentation.template, undefined);
  assert.equal(result.presentation.version, undefined);
  assert.equal(result.presentation.madeFrom.templateVersion, 8);
  const shown = resolveVariables(result.presentation).presentation.slides;
  assert.equal(shown[0].title, 'Globex saved $61,500.0, twice the plan');
  assert.equal(shown[0].blocks[0].metric.label, 'Saved in Q4');
  assert.equal(shown[1].list.length, 3);
  assert.equal(shown[2].title, 'Thank you, Globex');
  assert.deepEqual([result.presentation.variables.hours.value, result.presentation.variables.hours.keep], [260, true]);
});

test('the same words changed on both sides are a conflict that is always reported, and prefer picks the side shown', () => {
  const deck = globex();
  deck.slides[1].title = 'Next for Globex';
  const next = template();
  next.slides[1].title = 'What we do next year';
  const mine = refresh(deck, undefined, { template: next, templateWas: template() });
  assert.equal(mine.merge.conflicts.length, 1);
  assert.equal(mine.merge.conflicts[0].path, '/slides/1/title');
  assert.equal(mine.presentation.slides[1].title, 'Next for Globex');
  const theirs = refresh(deck, undefined, { template: next, templateWas: template(), prefer: 'theirs' });
  assert.equal(theirs.merge.conflicts.length, 1);
  assert.equal(theirs.presentation.slides[1].title, 'What we do next year');
});

test('a variable the template dropped stays while the deck still shows it', () => {
  const deck = globex();
  deck.slides[1].title = 'Next: {{hours}} hours';
  const next = template();
  delete next.variables.hours;
  next.slides[0].blocks.pop();
  const { presentation } = refresh(deck, undefined, { template: next, templateWas: template() });
  assert.equal(resolveVariables(presentation).presentation.slides[1].title, 'Next: 260 hours');
});

test('a metric linked to filled data shows the filled number, also in the deck that keeps its tokens', () => {
  const linked = {
    template: true,
    variables: { sales: { type: 'number' } },
    datasets: { sales: { columns: ['Month', 'Sales'], rows: [['Jan', 10], ['Feb', 'var:sales']] } },
    slides: [{ title: 'Sales', metric: { value: 0, label: 'February', data: { dataset: 'sales', field: 'Sales', aggregate: 'last' } } }],
  };
  const flat = fill(linked, { sales: 42 }, { flatten: true }).decks[0].presentation;
  const kept = fill(linked, { sales: 42 }).decks[0].presentation;
  assert.equal(kept.slides[0].metric.value, flat.slides[0].metric.value);
  assert.equal(kept.datasets.sales.rows[1][1], 'var:sales');
  assert.equal(String(refresh(kept, { sales: 50 }).presentation.slides[0].metric.value), '50');
});

test('a combined deck is flat, and a partly filled deck filled again still names the first template', () => {
  const combined = fill(template(), csv, { ...files, combine: true }).presentation;
  assert.equal(combined.madeFrom, undefined);
  assert.equal(combined.slides[2].title, 'Globex saved $48,200 this quarter');
  const partial = fill(template(), { client: 'Globex' }, { partial: true, madeFrom: { template: 'review.opf.json' } }).decks[0].presentation;
  assert.equal(partial.template, true);
  const done = fill(partial, { saved: 1, hours: 2 }, { madeFrom: { template: 'half.opf.json', data: 'b.json' } }).decks[0].presentation;
  assert.deepEqual(done.madeFrom, { template: 'review.opf.json', templateVersion: 7, data: 'b.json' });
  assert.equal(done.template, undefined);
});

test('the names of a filled deck read as a reader sees them', () => {
  const deck = { name: 'Review for {{client}}', filename: 'review-{{client}}', variables: { client: { type: 'text', value: 'Globex' } }, slides: [{ title: 'A' }] };
  assert.deepEqual(deckNames(deck), { name: 'Review for Globex', filename: 'review-Globex' });
  assert.deepEqual(deckNames({ ...deck, template: true, variables: { client: { type: 'text', example: 'Acme' } } }).name, 'Review for Acme');
  assert.deepEqual(deckNames({ ...deck, variables: { client: { type: 'text' } } }).name, 'Review for {{client}}');
  assert.deepEqual(deckNames({ name: 'Plain', slides: [] }), { name: 'Plain' });
  assert.deepEqual(deckNames(undefined), {});
});
