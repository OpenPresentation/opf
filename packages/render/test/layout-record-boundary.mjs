// V3: the renderer's boundary check refuses a document whose embedded layout record cannot be composed (a reserved region name, a size
// outside 0 to 100, region lists nested five deep) as invalid-opf with core's findings and their paths, in `toSvg` and in the deck handle, instead
// of failing in composition with OPFLayoutTemplateError. A document with a valid custom layout still draws.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { toSvg, OPFRenderError } from '../dist/index.js';

const body = { name: 'main', accepts: ['text'] };
const deckWith = (regions) => ({ name: 'Probe', language: 'en-US', slides: [{ layout: 'probe', title: 'Probe', blocks: [{ type: 'text', text: 'Body' }] }],
  catalogs: { custom: { layouts: { probe: { name: 'Probe', direction: 'row', regions } } } } });
const nest = (depth) => depth === 0 ? [{ ...body, name: 'leaf' }] : [{ direction: depth % 2 ? 'column' : 'row', regions: [...nest(depth - 1), { ...body, name: `side${depth}` }] }];

const invalid = [
  ['a reserved region name', [{ name: 'title' }, { name: 'top', accepts: ['text'] }], '/catalogs/custom/layouts/probe/regions/1/name'],
  ['a size above 100', [{ name: 'title' }, { ...body, size: 150 }], '/catalogs/custom/layouts/probe/regions/1/size'],
  ['a size of 0', [{ name: 'title' }, { ...body, size: 0 }], '/catalogs/custom/layouts/probe/regions/1/size'],
  ['a fifth nesting level', [{ name: 'title' }, ...nest(4)], '/catalogs/custom/layouts/probe/regions/1/regions/0/regions/0/regions/0/regions'],
];
for (const [label, regions, path] of invalid) {
  assert.throws(() => toSvg(deckWith(regions), { catalogs: [gallery] }),
    (error) => error instanceof OPFRenderError && error.code === 'invalid-opf' && error.findings.some((finding) => finding.path === path && /^opf\/layout-(?:template|region)$/.test(finding.ruleId))
      && error.details.report.valid === false && error.details.report.findings.every((finding) => finding.category === 'format' || finding.path.startsWith('/catalogs/custom/layouts/')),
    label);
}
// A valid record, four levels deep included, still draws.
assert.ok(toSvg(deckWith([{ name: 'title' }, ...nest(3)]), 1, { catalogs: [gallery] }).startsWith('<svg'));
// An invalid record that no slide uses is still the document's own and is refused: the same findings validate reports.
assert.throws(() => toSvg({ ...deckWith([{ name: 'title' }, { name: 'top', accepts: ['text'] }]), slides: [{ title: 'Unrelated' }] }, { catalogs: [gallery] }),
  (error) => error instanceof OPFRenderError && error.code === 'invalid-opf');
console.log('layout-record-boundary: ok');
