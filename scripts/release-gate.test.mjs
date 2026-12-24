// scripts/release-gate.mjs: which earlier run lets a release skip its slow gate. Nothing here touches GitHub.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { GATE_FAMILIES, GATE_WORKFLOWS, findEvidence, main, refusal } from './release-gate.mjs';

const SHA = 'a'.repeat(40);
const now = Date.parse('2026-12-23T12:00:00Z');
const run = (extra = {}) => ({ id: 1, head_sha: SHA, event: 'workflow_dispatch', status: 'completed', conclusion: 'success', created_at: '2026-12-23T02:00:00Z', html_url: 'https://github.com/o/r/actions/runs/1', ...extra });
const jobs = (prefix = '', conclusion = 'success') => GATE_FAMILIES.map((name) => ({ name: `${prefix}${name}`, conclusion }));
const why = (runExtra, list = jobs()) => refusal({ run: run(runExtra), jobs: list, sha: SHA, now });

test('evidence: a Nightly, or a dry run whose gate ran, that passed as a whole on this commit in the last 48 hours', () => {
  assert.equal(why(), null);
  assert.equal(why({ event: 'schedule' }), null);
  assert.equal(why({}, [...jobs('gate / '), { name: 'commit and tag', conclusion: 'skipped' }]), null);
});

test('everything else runs the gate', () => {
  assert.match(why({ head_sha: 'b'.repeat(40) }), /another commit/u);
  assert.match(why({ event: 'pull_request' }), /started by/u);
  assert.match(why({ conclusion: 'failure' }), /failure/u);
  assert.match(why({ status: 'in_progress', conclusion: null }), /in_progress/u);
  assert.match(why({ created_at: '2026-12-21T11:00:00Z' }), /older/u);
  assert.match(why({ created_at: '2026-12-24T11:00:00Z' }), /older/u);
  assert.match(why({ created_at: undefined }), /older/u);
  assert.match(why({}, []), /did not run/u);
  assert.match(why({}, [{ name: 'gate', conclusion: 'skipped' }, { name: 'plan', conclusion: 'success' }]), /did not run/u, 'a dry run that skipped or reused the gate is no evidence itself');
  for (const [index, family] of GATE_FAMILIES.entries()) {
    assert.match(why({}, jobs().toSpliced(index, 1)), /did not run/u, family);
    assert.match(why({}, [...jobs(), { name: `${family} x`, conclusion: 'cancelled' }]), /cancelled/u, family);
  }
});

test('every family is a job of nightly.yml, with its matrix written out', () => {
  const nightly = readFileSync(new URL('../.github/workflows/nightly.yml', import.meta.url), 'utf8');
  const names = [...nightly.matchAll(/^ {4}name: (.+)$/gmu)].map((match) => match[1].replace('${{ matrix.os }}', '*').replace('Node ${{ matrix.node }}', 'Node *'));
  for (const family of GATE_FAMILIES) {
    const generic = family.replace(/\((windows|macos)$/u, '(*').replace(/^Node \d+ /u, 'Node * ');
    assert.ok(names.some((name) => name.startsWith(generic)), `nightly.yml has a job "${family}"`);
  }
  // A new job of nightly.yml is a gate until someone lists it here as report-only.
  const advisory = ['plan', 'report', 'Platform residual', 'LibreOffice qualification', 'Output comparison', 'Flake measurement'];
  for (const name of names) assert.ok(advisory.some((entry) => name.startsWith(entry)) || GATE_FAMILIES.some((family) => name.startsWith(family.replace(/\((windows|macos)$/u, '(*').replace(/^Node \d+ /u, 'Node * '))), `"${name}" is in GATE_FAMILIES`);
});

test('the search reads both workflows and every page of jobs, and an API error only means "not found"', () => {
  const asked = [];
  const many = [...Array.from({ length: 100 }, (_, index) => ({ name: `other ${index}`, conclusion: 'success' })), ...jobs('gate / ')];
  const api = (url) => {
    asked.push(url);
    if (url.includes(GATE_WORKFLOWS[0])) throw new Error('HTTP 502');
    if (url.includes('/workflows/')) return { workflow_runs: [run({ id: 7, created_at: '2026-01-01T00:00:00Z' }), run({ id: 8 })] };
    const page = Number(/&page=(\d+)/u.exec(url)[1]);
    return { total_count: many.length, jobs: many.slice((page - 1) * 100, page * 100) };
  };
  assert.equal(findEvidence({ repo: 'o/r', sha: SHA, api, now })?.id, 8);
  assert.ok(asked[0].includes(`head_sha=${SHA}`));
  assert.equal(findEvidence({ repo: 'o/r', sha: SHA, api: () => { throw new Error('down'); }, now }), null);
});

test('the output is the run or empty; wrong usage is refused', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'opf-gate-'));
  try {
    const output = path.join(dir, 'output');
    main(['--repo', 'o/r', '--sha', SHA], { GITHUB_OUTPUT: output }, () => ({ workflow_runs: [] }));
    assert.equal(readFileSync(output, 'utf8'), 'gate-run=\n');
    assert.throws(() => main(['--repo', 'o/r', '--sha', 'main'], {}, () => ({})), /usage/u);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
