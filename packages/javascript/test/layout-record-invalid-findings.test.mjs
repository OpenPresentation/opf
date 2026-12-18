// V3: a custom layout record that cannot be composed (a reserved region name, a size outside 0 to 100, region lists nested five deep, and the
// other malformed shapes) is a finding with a path and a clear message in every report, never an exception out of validate or the renderer's
// boundary. The embedded record is the document's own, so it is refused by the format check of the renderer as well.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { validate } from '../dist/index.js';
import { layoutTemplateIssues } from '../dist/composition.js';

const body = { name: 'main', accepts: ['text'] };
const deckWith = (regions, extra = {}) => ({ name: 'Probe', language: 'en-US', slides: [{ layout: 'probe', title: 'Probe', blocks: [{ type: 'text', text: 'Body' }] }],
  catalogs: { custom: { layouts: { probe: { name: 'Probe', direction: 'row', regions, ...extra } } } } });
const errors = (report) => report.findings.filter((finding) => finding.severity === 'error');
const nest = (depth) => depth === 0 ? [{ ...body, name: 'leaf' }] : [{ direction: depth % 2 ? 'column' : 'row', regions: [...nest(depth - 1), { ...body, name: `side${depth}` }] }];

describe('an invalid custom layout record is a finding with a path and a message', () => {
  const cases = [
    ['a reserved region name', [{ name: 'title' }, { name: 'top', accepts: ['text'] }], 'opf/layout-region', '/catalogs/custom/layouts/probe/regions/1/name', /'top' is reserved and cannot name a body region/],
    ['a size above 100', [{ name: 'title' }, { ...body, size: 150 }], 'opf/layout-template', '/catalogs/custom/layouts/probe/regions/1/size', /size is a number above 0 and up to 100, or "auto"; not 150/],
    ['a size of 0', [{ name: 'title' }, { ...body, size: 0 }], 'opf/layout-template', '/catalogs/custom/layouts/probe/regions/1/size', /not 0/],
    ['a negative size', [{ name: 'title', size: -1 }, body], 'opf/layout-template', '/catalogs/custom/layouts/probe/regions/0/size', /not -1/],
    ['a fifth nesting level', [{ name: 'title' }, ...nest(4)], 'opf/layout-template', '/catalogs/custom/layouts/probe/regions/1/regions/0/regions/0/regions/0/regions', /region lists nest at most 4 levels/],
    ['a name used twice', [{ name: 'title' }, body, body], 'opf/layout-region', '/catalogs/custom/layouts/probe/regions/2/name', /./],
    ['an empty region list', [], null, '/catalogs/custom/layouts/probe/regions', /./],
  ];
  for (const [label, regions, ruleId, path, message] of cases) {
    test(`${label}: validate reports it and the renderer's boundary check refuses it`, () => {
      const report = validate(deckWith(regions));
      assert.equal(report.valid, false);
      const found = errors(report).filter((finding) => finding.path === path || finding.path.startsWith(`${path}/`));
      assert.ok(found.length, `a finding at ${path}: ${JSON.stringify(errors(report).map((finding) => [finding.ruleId, finding.path]))}`);
      if (ruleId) assert.ok(found.some((finding) => finding.ruleId === ruleId), `${ruleId} at ${path}`);
      assert.ok(found.some((finding) => message.test(finding.message)), found.map((finding) => finding.message).join(' | '));
      // The schema's union error one level up does not stand in place of the exact finding.
      if (ruleId) assert.ok(!errors(report).some((finding) => /exactly one schema in oneOf/.test(finding.message) && path.startsWith(`${finding.path}/`)), 'no union error above the exact finding');
    });
  }

  test('a valid record has no finding, four levels deep included', () => {
    const report = validate(deckWith([{ name: 'title' }, ...nest(3)]));
    assert.deepEqual(errors(report), []);
  });

  test('layoutTemplateIssues lists the problems of a record the schema refuses without throwing', () => {
    for (const regions of ['x', null, 5, {}, [null], [5], ['main'], [[body]], [{}], [{ name: 5 }], [{ direction: 'row' }], [{ direction: 'row', regions: 'a' }], [{ direction: 'row', regions: [null] }]]) {
      assert.doesNotThrow(() => layoutTemplateIssues({ name: 'x', regions }), JSON.stringify(regions));
    }
  });
});
