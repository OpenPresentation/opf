import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const evidenceDigest = (file) => file ? createHash('sha256').update(readFileSync(file)).digest('hex') : null;
const fingerprint = (dir) => evidenceDigest(path.join(dir, 'run.json'));
const receiptPath = (dir) => path.join(dir, 'execution.json');

export function writeExecution(dir, { release, files, blocked, baselineDigest, look }) {
  const receipt = { version: 2, release, files, blocked, baselineDigest, look, run: fingerprint(dir) };
  writeFileSync(receiptPath(dir), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
}

export function checkExecution(dir, run, { release, tier, baseline, baselineDigest, commit }) {
  const receipt = JSON.parse(readFileSync(receiptPath(dir), 'utf8'));
  if (receipt.version !== 2 || receipt.run !== fingerprint(dir)) throw new Error('execution.json is stale or does not match run.json');
  if (!release || release !== receipt.release || tier !== run.tier || baseline !== run.baseline || baselineDigest !== receipt.baselineDigest) {
    throw new Error('release, tier or baseline differs from the original run');
  }
  if (!commit || commit !== run.opf.commit) throw new Error('the checkout must be at the commit that produced the native run');
  if (!Array.isArray(receipt.blocked) || receipt.blocked.length) throw new Error(receipt.blocked?.[0] ?? 'execution status missing');
  if (!receipt.files?.length || JSON.stringify(receipt.files) !== JSON.stringify(run.files.map(({ id }) => id)) || new Set(receipt.files).size !== receipt.files.length) {
    throw new Error('the completed file list differs from the original execution plan');
  }
  if (!Array.isArray(receipt.look)) throw new Error('the original named slides are missing from execution.json');
  return receipt.look;
}

const nonemptyFile = (file) => {
  const info = statSync(file, { throwIfNoEntry: false });
  return info?.isFile() && info.size > 0;
};

/** Validate release evidence even when the classifier found nothing new. */
export function checkReleaseFiles({ runDir, run, results, exports, look }) {
  const decks = new Map();
  for (const [index, entry] of run.files.entries()) {
    const result = results[index];
    const file = result.file;
    if (entry.id !== file.id || entry.deck !== file.deck || entry.variant !== file.variant ||
        result.target !== run.target || result.opf.version !== run.opf.version || result.opf.commit !== run.opf.commit) {
      throw new Error(`${entry.id}: result identity differs from run.json`);
    }
    const exported = exports.get(entry.id);
    if (file.unchangedAfterRun !== true || !exported) {
      throw new Error(`${entry.id}: the unchanged exported input and its slide hashes are required`);
    }
    const count = exported.slides.length;
    if (!count || entry.open !== 'done' || result.verbs.open.status !== 'done' || entry.slideCount !== count ||
        result.slides.length !== count || result.slides.some((slide, position) => slide.index !== position + 1)) {
      throw new Error(`${entry.id}: the application slide inventory differs from the ${count}-slide export`);
    }
    if (!decks.has(file.deck)) decks.set(file.deck, []);
    decks.get(file.deck).push(count);
    const folder = path.dirname(path.join(runDir, entry.result));
    for (const slide of result.slides) {
      if (slide.hidden) continue;
      if (!slide.picture || !slide.compare?.preview || !Number.isFinite(slide.compare.score) ||
          !nonemptyFile(path.join(folder, slide.picture)) || !nonemptyFile(path.join(runDir, slide.compare.preview))) {
        throw new Error(`${entry.id} slide ${slide.index}: an application picture and its compared preview are required`);
      }
    }
  }
  for (const { deck, slide, reason } of look) {
    const counts = decks.get(deck);
    if (!counts || !Number.isSafeInteger(slide) || slide < 1 || counts.some((count) => slide > count)) {
      throw new Error(`${deck}#${slide} (${reason}): the named slide is not in the completed exports`);
    }
  }
}
