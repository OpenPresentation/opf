// LH-200: layout records nest four levels of region lists (the record's own list is level 1). A board of cards that splits a
// column inside a row inside a column needs the fourth; a fifth stays a finding (`opf/layout-template`), never an internal error.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { composeSlide, layoutTemplate, layoutTemplateIssues, MAX_REGION_DEPTH, OPFLayoutTemplateError } from '../dist/composition.js';

// Level 1: the record's column (title, then the board). Level 2: a row (the lead beside the cards). Level 3: a column of the
// cards (one wide card over a pair). Level 4: the pair side by side.
const fourLevels = {
  name: 'Card board',
  direction: 'column',
  regions: [
    { name: 'title' },
    { direction: 'row', regions: [
      { name: 'lead', size: 2, accepts: ['text'], max: 1, anchor: { y: 'middle' } },
      { direction: 'column', size: 3, regions: [
        { name: 'wide', accepts: ['metric', 'text'], max: 1 },
        { direction: 'row', regions: [
          { name: 'left', accepts: ['metric', 'text'], max: 1 },
          { name: 'right', accepts: ['metric', 'text'], max: 1 },
        ] },
      ] },
    ] },
  ],
};
// The same board with the pair's right card split once more: a fifth level.
const fiveLevels = structuredClone(fourLevels);
fiveLevels.regions[1].regions[1].regions[1].regions[1] = { direction: 'column', regions: [{ name: 'right', accepts: ['metric', 'text'], max: 1 }, { name: 'below', accepts: ['text'], max: 1 }] };

const slide = {
  layout: 'board',
  title: 'Spring orders at the bakery',
  blocks: [
    { text: 'Three shops ordered more rye than last spring.', region: 'lead' },
    { metric: { value: '1,240', label: 'loaves a week' }, region: 'wide' },
    { metric: { value: '18%', label: 'more rye' }, region: 'left' },
    { metric: { value: '3', label: 'new shops' }, region: 'right' },
  ],
};
const deck = (record) => ({ name: 'Depth', slides: [slide], catalogs: { custom: { layouts: { board: record } } } });
const errors = (report) => report.findings.filter((finding) => finding.severity === 'error').map((finding) => `${finding.ruleId} ${finding.path}`);

test('the limit is four levels', () => {
  assert.equal(MAX_REGION_DEPTH, 4);
});

test('a four-level record validates and compiles', () => {
  assert.deepEqual(layoutTemplateIssues(fourLevels), []);
  assert.deepEqual(errors(validate(deck(fourLevels), { only: ['format', 'references'] })), []);
  const template = layoutTemplate(fourLevels);
  assert.deepEqual(template.regions.map((region) => region.name), ['lead', 'wide', 'left', 'right']);
});

test('a four-level record composes each block into its own cell', () => {
  const result = composeSlide(slide, { layout: fourLevels });
  const region = (name) => result.regions.find((entry) => entry.name === name);
  const [lead, wide, left, right] = ['lead', 'wide', 'left', 'right'].map(region);
  for (const entry of [lead, wide, left, right]) assert.equal(entry.content.length, 1, `${entry.name} holds its block`);
  // The lead stands beside the cards; the wide card spans the pair under it; the pair shares one row.
  assert.ok(lead.box.x + lead.box.width <= wide.box.x + 0.5, 'the lead is at the start of the board');
  assert.ok(wide.box.y + wide.box.height <= left.box.y + 0.5, 'the wide card is above the pair');
  assert.ok(Math.abs(left.box.y - right.box.y) < 0.5 && left.box.x + left.box.width <= right.box.x + 0.5, 'the pair is side by side');
  assert.ok(Math.abs(wide.box.x - left.box.x) < 0.5 && Math.abs(wide.box.x + wide.box.width - (right.box.x + right.box.width)) < 0.5, 'the wide card spans the pair');
  // The lead column and the cards column share the board 2 to 3.
  const share = lead.box.width / (lead.box.width + wide.box.width);
  assert.ok(Math.abs(share - 0.4) < 0.03, `the lead takes two fifths (${share.toFixed(3)})`);
});

test('a fifth level is the finding opf/layout-template, and the deck still validates without an internal error', () => {
  assert.deepEqual(layoutTemplateIssues(fiveLevels).map((issue) => `${issue.code} ${issue.path}`), ['layout-template /regions/1/regions/1/regions/1/regions/1/regions']);
  let report;
  assert.doesNotThrow(() => { report = validate(deck(fiveLevels), { only: ['format', 'references'] }); });
  const found = errors(report);
  assert.ok(found.some((entry) => entry.startsWith('opf/layout-template /catalogs/custom/layouts/board')), found.join('\n'));
  assert.ok(found.every((entry) => /^opf\/(layout-template|layout-region|catalog-record|region-unknown)\b/.test(entry)), found.join('\n'));
  // The full validate (every category) does not throw either.
  assert.doesNotThrow(() => validate(deck(fiveLevels)));
  // Composition refuses the record with the same issue, as the typed error docs/layout-templates.md names.
  assert.throws(() => composeSlide(slide, { layout: fiveLevels }), (error) => error instanceof OPFLayoutTemplateError && error.issues[0].path === '/regions/1/regions/1/regions/1/regions/1/regions');
});
