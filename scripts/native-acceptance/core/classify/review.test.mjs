import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { applyReview, flagCurrentDefects, reviewCandidates } from './review.mjs';

function fixture(t) {
  const runDir = mkdtempSync(path.join(tmpdir(), 'opf-native-review-'));
  t.after(() => rmSync(runDir, { recursive: true, force: true }));
  const file = { id: 'deck~default', deck: 'deck', variant: 'default', path: 'deck.pptx', sha256: '0'.repeat(64) };
  const opf = { version: '0.37.0', commit: 'b'.repeat(40) };
  const run = { target: 'keynote', opf, files: [{ id: file.id, result: 'native/result.json' }] };
  const result = { file, opf, target: run.target, slides: [{ index: 1, picture: 'slide.png', compare: { preview: 'preview.png', score: 0.025 } }] };
  const slide = { index: 1, class: 'new', score: 0.025, known: [], reasons: ['named by a change'] };
  const finding = { kind: 'outcomes', class: 'new', known: [], text: 'shape outcome changed', reasons: ['shape.native 0 -> 1'] };
  const classified = {
    files: [{ ...file, slides: [slide], findings: [finding] }],
    settings: { threshold: 0.005 },
    counts: { new: 2, slides: { new: 1, same: 0, 'known-present': 0 }, findings: { new: 1, 'known-present': 0 } },
  };
  mkdirSync(path.join(runDir, 'native'));
  writeFileSync(path.join(runDir, 'run.json'), JSON.stringify(run));
  writeFileSync(path.join(runDir, run.files[0].result), JSON.stringify(result));
  writeFileSync(path.join(runDir, 'native/slide.png'), 'native picture bytes');
  writeFileSync(path.join(runDir, 'preview.png'), 'preview picture bytes');
  const known = { records: [] };
  return { runDir, run, results: [result], classified, known, release: '0.38.0' };
}

const rationale = 'The intentionally replaced shape is editable and matches the expected export.';
const decisions = (candidates) => [...candidates.keys()].map((key) => ({ key, disposition: 'no-defect', rationale }));

test('replay reviews both kinds of new items and retains the raw classification', (t) => {
  const evidence = fixture(t);
  const candidates = reviewCandidates(evidence);
  const [slide, finding] = decisions(candidates);
  const partial = applyReview(evidence.classified, candidates, { decisions: [slide] });
  assert.equal(partial.classified.counts.new, 1);
  assert.equal(partial.classified.files[0].slides[0].class, 'known-present');
  assert.equal(partial.classified.files[0].findings[0].class, 'new');
  const reviewed = applyReview(evidence.classified, candidates, { decisions: [slide, finding] });
  assert.equal(reviewed.classified.counts.new, 0);
  assert.equal(reviewed.classified.files[0].findings[0].class, 'known-present');
  assert.equal(reviewed.applied[0].rationale, rationale);
  assert.equal(evidence.classified.counts.new, 2);
  assert.throws(() => applyReview(evidence.classified, candidates, { decisions: [slide, slide] }), /duplicate/);
  assert.throws(() => applyReview(evidence.classified, candidates, { decisions: [{ ...slide, rationale: 'looks good' }] }), /rationale/);
  writeFileSync(path.join(evidence.runDir, 'preview.png'), 'new pixels');
  assert.throws(() => applyReview(evidence.classified, reviewCandidates(evidence), { decisions: [slide] }), /stale/);
  assert.throws(() => applyReview(evidence.classified, reviewCandidates({ ...evidence, release: '0.38.1' }), { decisions: [finding] }), /stale/);
});

test('named records require the right disposition and new defects cannot be accepted', (t) => {
  const evidence = fixture(t);
  const record = { id: 'kn-shape', status: 'open', whose: 'opf-file', where: [{ deck: 'deck', slide: 1 }], firstSeen: { opf: '0.37.0' } };
  evidence.known.records.push(record);
  const candidates = reviewCandidates(evidence);
  const [slide] = decisions(candidates);
  assert.throws(() => applyReview(evidence.classified, candidates, { decisions: [slide] }), /ineligible/);
  const earlier = { ...slide, record: record.id, disposition: 'earlier-defect' };
  assert.equal(applyReview(evidence.classified, candidates, { decisions: [earlier] }).classified.files[0].slides[0].known[0], record.id);
  record.firstSeen.opf = evidence.release;
  const current = reviewCandidates(evidence);
  const [currentSlide] = decisions(current);
  assert.throws(() => applyReview(evidence.classified, current, { decisions: [{ ...earlier, key: currentSlide.key }] }), /ineligible/);
});

test('a failed open stays ineligible even with a recorded rationale', (t) => {
  const evidence = fixture(t);
  evidence.classified.files[0].findings[0].kind = 'open';
  const candidates = reviewCandidates(evidence);
  const [, finding] = decisions(candidates);
  assert.throws(() => applyReview(evidence.classified, candidates, { decisions: [finding] }), /ineligible/);
});

test('a current-candidate OPF record cannot turn a finding into an earlier known difference', (t) => {
  const { classified, known, release } = fixture(t);
  const finding = classified.files[0].findings[0];
  finding.class = 'known-present';
  finding.known = ['kn-outcomes'];
  classified.counts.findings = { 'known-present': 1, new: 0 };
  classified.counts.new = 1;
  known.records.push({ id: 'kn-outcomes', status: 'open', whose: 'opf-importer', firstSeen: { opf: release } });
  const effective = flagCurrentDefects(classified, known, release);
  assert.equal(effective.files[0].findings[0].class, 'new');
  assert.equal(effective.counts.new, 2);
  assert.equal(finding.class, 'known-present');
});

test('a Keynote warning needs a known record before replay can accept it', (t) => {
  const evidence = fixture(t);
  evidence.classified.files[0].findings[0].kind = 'warning';
  const candidates = reviewCandidates(evidence);
  const [, finding] = decisions(candidates);
  assert.throws(() => applyReview(evidence.classified, candidates, { decisions: [finding] }), /ineligible/);
});
