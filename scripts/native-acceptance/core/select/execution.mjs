import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const fingerprint = (dir) => createHash('sha256').update(readFileSync(path.join(dir, 'run.json'))).digest('hex');
const receiptPath = (dir) => path.join(dir, 'execution.json');

export function writeExecution(dir, { release, files, blocked }) {
  const receipt = { version: 1, release, files, blocked, run: fingerprint(dir) };
  writeFileSync(receiptPath(dir), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
}

export function checkExecution(dir, run, { release, tier, baseline }) {
  const receipt = JSON.parse(readFileSync(receiptPath(dir), 'utf8'));
  if (receipt.version !== 1 || receipt.run !== fingerprint(dir)) throw new Error('execution.json does not match run.json');
  if (!release || release !== receipt.release || tier !== run.tier || baseline !== run.baseline || !run.opf.commit) {
    throw new Error('release, tier or baseline differs from the original run, or its commit is missing');
  }
  if (!Array.isArray(receipt.blocked) || receipt.blocked.length) throw new Error(receipt.blocked?.[0] ?? 'execution status missing');
  if (!receipt.files?.length || JSON.stringify(receipt.files) !== JSON.stringify(run.files.map(({ id }) => id))) {
    throw new Error('the completed file list differs from the original execution plan');
  }
}
