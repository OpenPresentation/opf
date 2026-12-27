// NT-03: the known-differences data validates, its ids and references are well formed, and the skill table is generated from it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadKnown, markedText, renderSkillTable, replaceMarkedText, SKILL_FILE, validateKnown } from './known.mjs';

const known = loadKnown('keynote');
const { records } = known;

test('keynote.json validates against known.schema.json', () => {
  assert.deepEqual(validateKnown(known), []);
  assert.equal(known.target, 'keynote');
});

test('powerpoint.json validates: the records of the first reviewed PowerPoint run (NT-16, release tier, 2026-11-27)', () => {
  const powerpoint = loadKnown('powerpoint');
  assert.deepEqual(validateKnown(powerpoint), []);
  assert.equal(powerpoint.target, 'powerpoint');
  assert.ok(powerpoint.records.length > 0, 'the reviewed run left records');
  const ids = powerpoint.records.map((record) => record.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const record of powerpoint.records) {
    // PowerPoint's ids have their own prefix, so a record is never taken for Keynote's of the same difference.
    assert.match(record.id, /^kn-pp-[a-z0-9-]+$/, record.id);
    // A record names the slides it was seen on, or has a scope (an ambient difference such as the text offset, opf#1556).
    assert.ok(record.where.length > 0 || record.scope, `${record.id} names the slides it was seen on or has a scope`);
    // The export skill has a generated table for Keynote only (build-skill-table.mjs): no PowerPoint record claims a row yet.
    assert.equal(record.skill, false, `${record.id}: there is no PowerPoint table in the export skill yet`);
  }
  const keynote = new Set(records.map((record) => record.id));
  for (const id of ids) assert.ok(!keynote.has(id), `${id} is also a Keynote id`);
  assert.notDeepEqual(validateKnown({ ...powerpoint, target: 'powerpoint-mac' }), [], 'a target without a driver here is refused');
});

test('impress.json validates: the records of the first reviewed LibreOffice run (NT-06, release tier, 2026-12-27)', () => {
  const impress = loadKnown('impress');
  assert.equal(impress.target, 'impress');
  assert.ok(impress.records.length > 0, 'the reviewed run left records');
  const ids = impress.records.map((record) => record.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const record of impress.records) {
    // LibreOffice's ids have their own prefix, and the export skill has a generated table for Keynote only.
    assert.match(record.id, /^kn-lo-[a-z0-9-]+$/, record.id);
    assert.ok(record.where.length > 0 || record.scope, `${record.id} names the slides it was seen on or has a scope`);
    assert.equal(record.skill, false, `${record.id}: there is no LibreOffice table in the export skill yet`);
  }
});

test('ids are unique and stable in form; findings are not recorded twice', () => {
  const ids = records.map((record) => record.id);
  for (const id of ids) assert.match(id, /^kn-[a-z0-9-]+$/);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  const findings = records.flatMap((record) => (record.finding ? [record.finding] : []));
  assert.equal(new Set(findings).size, findings.length, 'one record per finding');
});

test('every place names a deck and a positive slide; only a scoped or unlocated record has none', () => {
  for (const record of records) {
    for (const place of record.where) {
      assert.ok(typeof place.deck === 'string' && place.deck.length > 0, `${record.id}: deck`);
      assert.ok(Number.isInteger(place.slide) && place.slide > 0, `${record.id}: slide ${place.slide}`);
    }
    if (record.where.length === 0) assert.ok(record.scope || record.located === false, `${record.id}: where is empty without scope or located: false`);
    if (record.located === false) assert.equal(record.where.length, 0, `${record.id}: located: false lists no place`);
  }
});

test('every issue is an OPF issue reference', () => {
  for (const record of records) if (record.issue !== null) assert.match(record.issue, /^OpenPresentation\/opf#[1-9]\d*$/, record.id);
});

test('the schema refuses a record without a place, scope or located: false', () => {
  const broken = structuredClone(known);
  broken.records[0].where = [];
  assert.notDeepEqual(validateKnown(broken), []);
  broken.records[0].located = false;
  assert.deepEqual(validateKnown(broken), []);
  broken.records[0].where = [{ deck: 'x', slide: 1 }];
  assert.notDeepEqual(validateKnown(broken), [], 'located: false with a place');
  broken.records[0].where = [{ deck: 'x', slide: 0 }];
  delete broken.records[0].located;
  assert.notDeepEqual(validateKnown(broken), [], 'slide 0');
});

test('the table between the markers in skills/opf-export/references/keynote.md is generated from the records', () => {
  const generated = renderSkillTable(records);
  assert.equal(markedText(readFileSync(SKILL_FILE, 'utf8'), 'keynote'), generated, 'run pnpm build:native-known');
  const rows = generated.split('\n').filter((line) => line.startsWith('| ') && !line.startsWith('| What') && !line.startsWith('| ---'));
  assert.equal(rows.length, records.filter((record) => record.skill).length);
  assert.match(generated, /^These rows were seen in Keynote [\d. and,]+, opening the PPTX export of OPF /);
});

test('an untried workaround says so in the table; tried and unrecorded ones do not', () => {
  const base = { ...records.find((record) => record.skill && record.workaround), skill: true };
  const row = (workaroundTried) => renderSkillTable([{ ...base, workaroundTried }]).split('\n').at(-1);
  assert.ok(row(false).endsWith(' (not yet tried in Keynote) |'), row(false));
  assert.ok(!row(true).includes('not yet tried') && !row(null).includes('not yet tried'));
  const broken = structuredClone(known);
  const target = broken.records.find((record) => record.workaround === null);
  target.workaroundTried = false;
  assert.notDeepEqual(validateKnown(broken), [], 'no workaround, nothing tried');
  delete target.workaroundTried;
  assert.notDeepEqual(validateKnown(broken), [], 'workaroundTried is required');
});

test('the 24 rows of the first Keynote round have no untried marker', () => {
  const old = records.filter((record) => record.skill && record.firstSeen.application === '15.1.1' && record.id !== 'kn-missing-fonts');
  assert.equal(old.length, 24);
  for (const record of old) assert.notEqual(record.workaroundTried, false, record.id);
});

test('replaceMarkedText rewrites only the text between the markers', () => {
  const text = 'before\n<!-- native-known:keynote:start -->\nold\n<!-- native-known:keynote:end -->\nafter\n';
  const next = replaceMarkedText(text, 'new');
  assert.equal(next, 'before\n<!-- native-known:keynote:start -->\nnew\n<!-- native-known:keynote:end -->\nafter\n');
  assert.equal(markedText(next), 'new');
  assert.throws(() => replaceMarkedText('no markers', 'new'));
});
