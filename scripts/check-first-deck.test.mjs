// RR-95: docs/first-deck must stay runnable. The deck validates with no findings, its local image exists, and the workspace
// CLI draws seven PNGs and a PPTX from it with no warnings, as its README says. DD-08: the deck is the starter of `opf create`
// filled in, so it keeps the starter's slides and layouts. Needs the built CLI (pnpm build).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const folder = path.join(root, 'docs', 'first-deck');
const cli = path.join(root, 'packages', 'cli', 'dist', 'index.js');
const skip = !existsSync(cli) && 'packages/cli/dist is not built';

const run = (args, cwd) => {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', timeout: 120_000 });
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : undefined, stderr: result.stderr };
};

test('the first deck has seven slides and its local image', () => {
  const deck = JSON.parse(readFileSync(path.join(folder, 'deck.opf.json'), 'utf8'));
  assert.equal(deck.slides.length, 7);
  const kinds = JSON.stringify(deck.slides);
  for (const kind of ['"items"', '"metric"', '"chart"', '"image"']) assert.ok(kinds.includes(kind), `${kind} is on a slide`);
  assert.ok(statSync(path.join(folder, 'assets', 'roastery.svg')).size > 0);
  assert.ok(readdirSync(folder).includes('README.md'));
});

test('the first deck validates, and converts to PNG and PPTX with no warnings', { skip }, () => {
  const validation = run(['validate', 'deck.opf.json'], folder);
  assert.equal(validation.status, 0, JSON.stringify(validation.report?.findings));
  assert.deepEqual(validation.report.findings, []);
  const out = mkdtempSync(path.join(tmpdir(), 'opf-first-deck-'));
  try {
    const png = run(['convert', 'deck.opf.json', path.join(out, 'slides', 'deck.png'), '--fail-on', 'warning'], folder);
    assert.equal(png.status, 0, png.stderr);
    assert.deepEqual(readdirSync(path.join(out, 'slides')).sort(), [1, 2, 3, 4, 5, 6, 7].map((n) => `deck-${n}.png`));
    const pptx = run(['convert', 'deck.opf.json', path.join(out, 'deck.pptx'), '--fail-on', 'warning'], folder);
    assert.equal(pptx.status, 0, pptx.stderr);
    assert.ok(statSync(path.join(out, 'deck.pptx')).size > 10_000);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// DD-08: the tutorial starts from `opf create`, and the folder's deck is that starter with its words replaced.
test('the first deck keeps the slides, layouts and theme of the starter that `opf create` writes', { skip }, () => {
  const created = spawnSync(process.execPath, [cli, 'create', '-'], { encoding: 'utf8', timeout: 120_000 });
  assert.equal(created.status, 0, created.stderr);
  const starter = JSON.parse(created.stdout);
  const deck = JSON.parse(readFileSync(path.join(folder, 'deck.opf.json'), 'utf8'));
  const shape = (document) => document.slides.map((slide) => [slide.id, slide.layout]);
  assert.deepEqual(shape(deck), shape(starter));
  assert.deepEqual(deck.design, starter.design);
  const readme = readFileSync(path.join(folder, 'README.md'), 'utf8');
  for (const [id, layout] of shape(starter)) assert.ok(readme.includes(`| \`${id}\` | \`${layout}\` |`), `the README's table lists ${id} on ${layout}`);
  assert.ok(readme.includes(starter.slides[0].title), 'the README quotes the starter cover title');
});

// What the README says doctor reports with the deck is what it reports: every format ready, the script-font check run and nothing missing.
test('the README describes what `opf doctor deck.opf.json` reports for the first deck', { skip }, () => {
  const readme = readFileSync(path.join(folder, 'README.md'), 'utf8');
  for (const phrase of ['Script fonts this deck needs: all installed.', 'Every format is ready for this deck.', 'scriptFonts: { checked, missing, reason? }', 'opf doctor deck.opf.json --format text'])
    assert.ok(readme.includes(phrase), phrase);
  assert.doesNotMatch(readme, /When every format shows/);
  const text = spawnSync(process.execPath, [cli, 'doctor', 'deck.opf.json', '--format', 'text'], { cwd: folder, encoding: 'utf8', timeout: 120_000 });
  assert.equal(text.status, 0, text.stderr);
  assert.ok(text.stdout.includes('Script fonts this deck needs: all installed.'), text.stdout);
  assert.ok(text.stdout.includes('Every format is ready for this deck.'), text.stdout);
  const { report } = run(['doctor', 'deck.opf.json'], folder);
  assert.deepEqual(report.scriptFonts, { checked: true, missing: [] });
});
