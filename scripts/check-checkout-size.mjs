// Measure a real depth-one checkout. The runner can have full history, a partial
// clone or a detached merge commit. None of its caches belong in this budget.
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 2026-12-23 (owner): raised from 90,000,000 when main alone measured 89,672,417, so that ordinary pull requests fit.
// 2026-12-24 (owner): raised from 92,000,000 when main alone measured 91,942,931; pull requests 1868 and 1887 need about 93,500,000.
export const checkoutLimit = 96_000_000;
export const fileLimit = 5_000_000;
// Exceptions must name one exact path and explain why it belongs in Git.
// All bytes, including exceptions, still count toward the checkout budget.
const allowed = new Set();

export function measure(root, exceptions = allowed) {
  let tree = 0;
  let metadata = 0;
  const problems = [];
  function visit(directory) {
    for (const name of readdirSync(path.join(root, directory))) {
      const file = directory ? directory + '/' + name : name;
      const info = lstatSync(path.join(root, file));
      if (info.isDirectory()) visit(file);
      else if (file.startsWith('.git/')) metadata += info.size;
      else {
        tree += info.size;
        if (info.size > fileLimit && !exceptions.has(file)) problems.push(file + ' exceeds ' + fileLimit + ' bytes (' + info.size + ')');
      }
    }
  }
  visit('');
  const total = tree + metadata;
  if (total > checkoutLimit) problems.push('Depth-1 clone exceeds ' + checkoutLimit + ' bytes (' + total + ')');
  return { tree, metadata, total, problems };
}

export function shallowSize(repo) {
  const temp = mkdtempSync(path.join(tmpdir(), 'opf-depth-'));
  try {
    // Local clones otherwise hardlink the entire object database and ignore depth.
    execFileSync('git', ['clone', '--quiet', '--no-local', '--depth', '1', '--', repo, temp]);
    const head = cwd => execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
    if (head(temp) !== head(repo)) throw new Error('The shallow checkout did not select the CI commit');
    return measure(temp);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = shallowSize(fileURLToPath(new URL('../', import.meta.url)));
  console.log('Checkout bytes', result);
  if (result.problems.length) process.exitCode = 1;
}
