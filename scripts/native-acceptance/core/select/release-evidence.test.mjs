import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkExecution, checkReleaseFiles, evidenceDigest, writeExecution } from './execution.mjs';

test('the receipt keeps original look and rejects a changed baseline or checkout', (t) => {
  const runDir = mkdtempSync(path.join(tmpdir(), 'opf-release-receipt-'));
  t.after(() => rmSync(runDir, { recursive: true, force: true }));
  const run = { tier: 'candidate', baseline: '0.37.0', opf: { commit: 'abc1234' }, files: [{ id: 'a~default' }] };
  const baselineFile = path.join(runDir, 'baseline.json');
  writeFileSync(baselineFile, 'earlier baseline');
  writeFileSync(path.join(runDir, 'run.json'), JSON.stringify(run));
  const args = { release: '0.38.0', tier: run.tier, baseline: run.baseline, baselineDigest: evidenceDigest(baselineFile), commit: run.opf.commit };
  const look = [{ deck: 'a', slide: 2, reason: '--look' }];
  writeExecution(runDir, { release: args.release, baselineDigest: args.baselineDigest, files: ['a~default'], blocked: [], look });
  assert.deepEqual(checkExecution(runDir, run, args), look);
  writeFileSync(baselineFile, 'changed baseline');
  assert.throws(() => checkExecution(runDir, run, { ...args, baselineDigest: evidenceDigest(baselineFile) }), /baseline differs/);
  assert.throws(() => checkExecution(runDir, run, { ...args, commit: 'abc1235' }), /checkout must be at the commit/);
});

test('release completeness uses the export count, including hidden slides, and checks every visible pair', (t) => {
  const runDir = mkdtempSync(path.join(tmpdir(), 'opf-release-files-'));
  t.after(() => rmSync(runDir, { recursive: true, force: true }));
  const entry = { id: 'a~default', deck: 'a', variant: 'default', result: 'files/a~default/result.json', open: 'done', slideCount: 2 };
  const run = { target: 'keynote', opf: { version: '0.37.0', commit: 'abc1234' }, files: [entry] };
  const result = {
    target: run.target, opf: run.opf,
    file: { id: entry.id, deck: entry.deck, variant: entry.variant, unchangedAfterRun: true },
    verbs: { open: { status: 'done' } },
    slides: [{ index: 1, hidden: true }, { index: 2, picture: 'slide.png', compare: { preview: 'preview.png', score: 0 } }],
  };
  const exports = new Map([[entry.id, { slides: ['hash1', 'hash2'] }]]);
  const evidence = { runDir, run, results: [result], exports, look: [{ deck: 'a', slide: 2, reason: '--look' }] };
  mkdirSync(path.join(runDir, 'files/a~default'), { recursive: true });
  writeFileSync(path.join(runDir, 'files/a~default/slide.png'), 'native');
  writeFileSync(path.join(runDir, 'preview.png'), 'preview');
  assert.doesNotThrow(() => checkReleaseFiles(evidence));
  assert.throws(() => checkReleaseFiles({ ...evidence, exports: new Map() }), /unchanged exported input/);
  result.file.unchangedAfterRun = null;
  assert.throws(() => checkReleaseFiles(evidence), /unchanged exported input/);
  result.file.unchangedAfterRun = true;
  result.target = 'powerpoint';
  assert.throws(() => checkReleaseFiles(evidence), /identity differs/);
  result.target = run.target;
  const last = result.slides.pop();
  assert.throws(() => checkReleaseFiles(evidence), /slide inventory differs/);
  result.slides.push(last);
  assert.throws(() => checkReleaseFiles({ ...evidence, look: [{ deck: 'a', slide: 3, reason: '--look' }] }), /not in the completed exports/);
  rmSync(path.join(runDir, 'preview.png'));
  assert.throws(() => checkReleaseFiles(evidence), /compared preview are required/);
});
