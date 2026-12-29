// Restore the exact immutable inputs used by this checkout, including on forks.
// Use a private object database so fetching never deepens the user's repository.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const remote = 'https://github.com/OpenPresentation/opf.git';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Every lock pins its own source commit: a file goes into the lock whose commit holds its exact bytes.
export const LOCKS = ['assets.lock', 'assets-2026-12.lock'];

export function parseLock(text) {
  const [ref, ...lines] = text.trimEnd().split(/\r?\n/);
  if (!/^[a-f0-9]{40}$/.test(ref)) throw new Error('Expected a pinned source commit');
  const files = new Map();
  for (const line of lines) {
    const [hash, file] = line.split('  ');
    if (!/^[a-f0-9]{64}$/.test(hash) || !file || !/^(docs|examples|packages|scripts)\/[\w./-]+$/.test(file)
      || file.split('/').some(part => !part || part.startsWith('.')) || files.has(file)) throw new Error('Invalid asset record ' + line);
    files.set(file, hash);
  }
  return { ref, files };
}

function verify(bytes, hash, file) {
  if (sha256(bytes) !== hash) throw new Error('Asset checksum mismatch for ' + file + '. Preserve local edits elsewhere and remove this file before retrying.');
}

// `prefix` is the directory at `ref` that `directory` holds, when `files` are relative to it.
export function restore({ ref, files, prefix = '' }, directory, source = remote) {
  directory = path.resolve(directory);
  const missing = [];
  for (const [file, hash] of files) {
    if (path.resolve(directory, file) !== path.join(directory, file) || !path.resolve(directory, file).startsWith(directory + path.sep)) throw new Error("Asset outside checkout");
    const target = path.join(directory, file);
    for (let part = target; part !== path.resolve(directory); part = path.dirname(part)) {
      if (lstatSync(part, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Refusing asset symlink ' + part);
    }
    if (existsSync(target)) verify(readFileSync(target), hash, file);
    else missing.push(file);
  }
  if (!missing.length) return;
  console.log('Restoring ' + missing.length + ' inputs from OpenPresentation/opf@' + ref);
  const temp = mkdtempSync(path.join(tmpdir(), 'opf-inputs-'));
  try {
    const git = (args, options) => execFileSync('git', args, { cwd: temp, ...options });
    git(['init', '--quiet', '--bare']);
    git(['fetch', '--quiet', '--depth=1', '--no-tags', '--no-recurse-submodules', source, ref]);
    // Read blobs without checkout filters, archive attributes or line-ending conversions.
    const data = git(['cat-file', '--batch'], {
      input: missing.map(file => ref + ':' + prefix + file + '\n').join(''),
      maxBuffer: 160 * 1024 * 1024,
    });
    let offset = 0;
    for (const file of missing) {
      const end = data.indexOf(10, offset);
      const header = data.toString('ascii', offset, end);
      if (!/^[a-f0-9]+ blob \d+$/.test(header)) throw new Error('Missing asset ' + file);
      offset = end + 1 + Number(header.split(' ')[2]);
      const bytes = data.subarray(end + 1, offset);
      offset++;
      verify(bytes, files.get(file), file);
      const target = path.join(directory, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, bytes, { flag: 'wx' });
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

// Full reports have moved two directories below the root. Rebase their links
// from the source program directory, preserving anchors and external URLs.
export function reportLinks(markdown, original) {
  return markdown.replace(/\]\((?![a-z]+:|#|\/)([^)]+)\)/gi, (_, link) => {
    const target = path.posix.join(path.posix.dirname(original), link);
    return '](' + path.posix.relative('artifacts/trackers', target) + ')';
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fidelity = process.argv.includes('--fidelity');
  for (const name of LOCKS) {
    const lock = parseLock(readFileSync(new URL(name, import.meta.url), 'utf8'));
    if (fidelity) lock.files = new Map([...lock.files].filter(([file]) => file.startsWith('docs/')));
    restore(lock, root);
  }
  // Keep the existing local reader paths. Generate JSON in dependency order, without
  // refreshing the tracked Markdown summaries (CI must still catch stale summaries).
  for (const name of ['font', 'gallery']) {
    const { buildTracker, FILES, serialize, renderMarkdown } = await import('./build-' + name + '-tracker.mjs');
    const { tracker } = buildTracker();
    writeFileSync(path.join(root, FILES.json), serialize(tracker));
    mkdirSync(path.join(root, 'artifacts/trackers'), { recursive: true });
    const report = path.join(root, 'artifacts/trackers', name + '-tracker.md');
    writeFileSync(report, reportLinks(renderMarkdown(tracker), FILES.markdown));
  }
}
