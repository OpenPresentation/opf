import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkExecution, writeExecution } from './execution.mjs';

const release = '0.38.0';
const options = { release, tier: 'candidate', baseline: '0.37.0', commit: 'candidate', baselineDigest: 'baseline-bytes' };

function setup(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'opf-execution-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = { tier: options.tier, baseline: options.baseline, opf: { commit: 'candidate' }, files: [{ id: 'one' }] };
  writeFileSync(path.join(dir, 'run.json'), JSON.stringify(run));
  return { dir, run };
}

test('completed release evidence can be replayed only against its original scope', (t) => {
  const { dir, run } = setup(t);
  assert.throws(() => checkExecution(dir, run, options), { code: 'ENOENT' });
  writeExecution(dir, { release, baselineDigest: options.baselineDigest, look: [], files: ['one'], blocked: [] });
  assert.doesNotThrow(() => checkExecution(dir, run, options));
  assert.throws(() => checkExecution(dir, run, { ...options, tier: 'release' }), /differs/);
  assert.throws(() => checkExecution(dir, run, { ...options, release: '0.38.1' }), /differs/);
  writeFileSync(path.join(dir, 'run.json'), '{}');
  assert.throws(() => checkExecution(dir, run, options), /does not match/);
});

test('a stopped driver stays blocked even when each recorded file finished', (t) => {
  const { dir, run } = setup(t);
  writeExecution(dir, { release, baselineDigest: options.baselineDigest, look: [], files: ['one'], blocked: ['driver stopped'] });
  assert.throws(() => checkExecution(dir, run, options), /driver stopped/);
});

test('a clean prefix cannot stand in for the whole plan', (t) => {
  const { dir, run } = setup(t);
  writeExecution(dir, { release, baselineDigest: options.baselineDigest, look: [], files: ['one', 'two'], blocked: [] });
  assert.throws(() => checkExecution(dir, run, options), /file list differs/);
});
