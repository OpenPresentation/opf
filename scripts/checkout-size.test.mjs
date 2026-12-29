import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkoutLimit, fileLimit, measure, shallowSize } from './check-checkout-size.mjs';
import { LOCKS, parseLock, reportLinks, restore } from './fetch-assets.mjs';

function scratch(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'opf-budget-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('count metadata toward total, exempt only exact paths from the single file cap', t => {
  const dir = scratch(t);
  mkdirSync(path.join(dir, '.git'));
  const file = path.join(dir, 'data');
  const pack = path.join(dir, '.git/pack');
  for (const name of [file, pack]) writeFileSync(name, '');
  truncateSync(file, fileLimit);
  truncateSync(pack, checkoutLimit - fileLimit);
  assert.equal(measure(dir).problems.length, 0);
  truncateSync(file, fileLimit + 1);
  assert.equal(measure(dir).problems.length, 2);
  assert.equal(measure(dir, new Set(['data'])).problems.length, 1);
});

test('detached HEAD, history and untracked files, pinned binary restore and offline integrity checks', t => {
  const dir = scratch(t);
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q');
  const file = 'examples/data.bin';
  const data = Buffer.from([0, 10, 13, 255]);
  mkdirSync(path.join(dir, 'examples'));
  writeFileSync(path.join(dir, file), data);
  git('add', '.');
  const commit = () => git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', 'fixture');
  commit();
  const ref = git('rev-parse', 'HEAD');
  const hash = createHash('sha256').update(data).digest('hex');
  const lock = parseLock(ref + '\n' + hash + '  ' + file);
  assert.throws(() => parseLock(ref + '\n' + hash + '  examples/../outside'));
  writeFileSync(path.join(dir, file), 'x');
  git('add', '.');
  commit();
  git('switch', '--detach', '-q');
  writeFileSync(path.join(dir, 'scratch'), 'untracked');
  const result = shallowSize(dir);
  assert.equal(result.tree, 1);
  assert.ok(result.metadata > 0);
  const dest = scratch(t);
  restore(lock, dest, dir);
  assert.deepEqual(readFileSync(path.join(dest, file)), data);
  restore(lock, dest, 'offline');
  writeFileSync(path.join(dest, file), 'changed');
  assert.throws(() => restore(lock, dest, 'offline'), /checksum mismatch/);
  assert.equal(readFileSync(path.join(dest, file), 'utf8'), 'changed');
});

test('every locked file is in one lock, is ignored and is not tracked', () => {
  const cwd = path.resolve(import.meta.dirname, '..');
  const files = LOCKS.flatMap(name => [...parseLock(readFileSync(path.join(import.meta.dirname, name), 'utf8')).files.keys()]);
  assert.equal(new Set(files).size, files.length);
  const input = files.join('\n');
  const ignored = execFileSync('git', ['check-ignore', '--no-index', '--stdin'], { cwd, input, encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(files.filter(file => !ignored.includes(file)), []);
  const tracked = new Set(execFileSync('git', ['ls-files'], { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).split('\n'));
  assert.deepEqual(files.filter(file => tracked.has(file)), []);
});

test('full reports preserve local and external destinations from their new location', () => {
  const md = '[audit](inputs/results.json) [doc](readme.md#summary) [top](#top) [site](https://example.org)';
  assert.equal(reportLinks(md, 'docs/a/report.md'), '[audit](../../docs/a/inputs/results.json) [doc](../../docs/a/readme.md#summary) [top](#top) [site](https://example.org)');
});
