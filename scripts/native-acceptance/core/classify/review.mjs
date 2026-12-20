import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { activeRecords, recordsNaming } from './classify.mjs';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const fileDigest = (file) => (file && existsSync(file) ? digest(readFileSync(file)) : null);

export function reviewCandidates({ runDir, run, results, classified, known, release, baselineFile, inputRoot }) {
  const records = activeRecords(known);
  const earlier = new Set(activeRecords(known, { knownBefore: release }).map((record) => record.id));
  const runDigest = fileDigest(path.join(runDir, 'run.json'));
  const baseline = fileDigest(baselineFile);
  const candidates = new Map();
  classified.files.forEach((file, position) => {
    if (![...file.slides, ...file.findings].some((item) => item.class === 'new')) return;
    const result = results[position];
    const entry = run.files[position];
    const resultPath = path.join(runDir, entry.result);
    const input = result.file.sha256;
    const localInput = fileDigest(inputRoot && path.join(inputRoot, result.file.path));
    const evidence = { release, candidate: run.opf, run: runDigest, target: run.target, baseline, result: fileDigest(resultPath), input, localInput };
    const identityMatches =
      entry.id === file.id &&
      result.target === run.target &&
      result.opf.version === run.opf.version &&
      result.opf.commit === run.opf.commit &&
      result.file.unchangedAfterRun !== false &&
      (!localInput || localInput === input);
    const add = (item, label, observation, matches, canReview) => {
      if (item.class !== 'new') return;
      const matched = records.filter((record) => matches.includes(record.id));
      const firstSeenDefect = matched.some((record) => record.whose !== 'application' && !earlier.has(record.id));
      const eligible = Boolean(release && run.opf.commit && identityMatches && canReview && !firstSeenDefect);
      const eligibleRecords = eligible ? matched.flatMap((record) => {
        if (record.whose === 'application') return [{ id: record.id, disposition: 'application-limit' }];
        if (earlier.has(record.id)) return [{ id: record.id, disposition: 'earlier-defect' }];
        return [];
      }) : [];
      const key = digest(JSON.stringify({ evidence, file: file.id, label, item, observation, matched }));
      if (candidates.has(key)) throw new Error('duplicate native review item');
      candidates.set(key, {
        item,
        detail: { key, file: file.id, ...label, ...item, noDefect: eligible && matched.length === 0, eligibleRecords, records: matched.map(({ id, whose, firstSeen }) => ({ id, whose, firstSeen })) },
      });
    };
    for (const slide of file.slides) {
      if (slide.class !== 'new') continue;
      const raw = result.slides.find(({ index }) => index === slide.index);
      const pictures = {
        native: fileDigest(raw?.picture && path.join(path.dirname(resultPath), raw.picture)),
        preview: fileDigest(raw?.compare?.preview && path.join(runDir, raw.compare.preview)),
      };
      add(slide, { slide: slide.index }, pictures, recordsNaming(records, file, slide.index), Number.isFinite(slide.score) && pictures.native && pictures.preview);
    }
    file.findings.forEach((finding, index) => {
      const reviewableWarning = finding.kind === 'warning' && (run.target !== 'keynote' || finding.known.length > 0);
      add(finding, { finding: finding.kind, index }, null, finding.known, reviewableWarning || finding.kind === 'outcomes');
    });
  });
  return candidates;
}

export function applyReview(classified, candidates, sidecar) {
  const approved = new Map();
  const decisions = sidecar?.decisions;
  if (!Array.isArray(decisions) || Object.keys(sidecar).length !== 1) throw new Error('native review must contain a decisions array');
  for (const decision of decisions) {
    const candidate = candidates.get(decision?.key);
    if (!candidate) throw new Error('native review contains a stale or unknown key');
    const { item, detail } = candidate;
    if (approved.has(item)) throw new Error('native review contains a duplicate decision');
    const { key, rationale, disposition, record } = decision;
    if (
      Object.keys(decision).some((field) => !['key', 'rationale', 'disposition', 'record'].includes(field)) ||
      typeof rationale !== 'string' ||
      rationale.trim().length < 24 ||
      (rationale.match(/\p{L}[\p{L}\p{N}-]*/gu) ?? []).length < 5
    ) throw new Error(`native review item ${key} needs a substantive rationale`);
    const recordMatches = detail.eligibleRecords.some((entry) => entry.id === record && entry.disposition === disposition);
    if (!(disposition === 'no-defect' ? detail.noDefect && record === undefined : recordMatches)) throw new Error(`native review item ${key} is ineligible for ${disposition}`);
    approved.set(item, { ...detail, rationale: rationale.trim(), disposition, ...(record ? { record } : {}) });
  }

  const counts = structuredClone(classified.counts);
  const apply = (item, tally, acceptedClass) => {
    const decision = approved.get(item);
    if (!decision) return item;
    tally.new -= 1;
    tally[acceptedClass] += 1;
    counts.new -= 1;
    return { ...item, class: acceptedClass, known: decision.record ? [decision.record] : [] };
  };
  const files = classified.files.map((file) => ({
    ...file,
    slides: file.slides.map((slide) => apply(slide, counts.slides, slide.score <= classified.settings.threshold && !approved.get(slide)?.record ? 'same' : 'known-present')),
    findings: file.findings.map((finding) => apply(finding, counts.findings, 'known-present')),
  }));
  return { classified: { ...classified, counts, files }, applied: [...approved.values()] };
}

/** A record documenting a defect first seen in this candidate cannot make it a reviewed baseline difference. */
export function flagCurrentDefects(classified, known, release) {
  const earlier = new Set(activeRecords(known, { knownBefore: release }).map((record) => record.id));
  const current = new Set(activeRecords(known).filter((record) => record.whose !== 'application' && !earlier.has(record.id)).map((record) => record.id));
  if (current.size === 0) return classified;
  const counts = structuredClone(classified.counts);
  const flag = (item, tally) => {
    if (item.class !== 'known-present' || !item.known.some((id) => current.has(id))) return item;
    tally['known-present'] -= 1;
    tally.new += 1;
    counts.new += 1;
    return { ...item, class: 'new', reasons: [...item.reasons, 'an open OPF defect was first seen in this release candidate'] };
  };
  const files = classified.files.map((file) => ({
    ...file,
    slides: file.slides.map((item) => flag(item, counts.slides)),
    findings: file.findings.map((item) => flag(item, counts.findings)),
  }));
  return { ...classified, counts, files };
}
