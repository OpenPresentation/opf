#!/usr/bin/env node
// Proves that a change of the file format changes no slide (docs/format-changes.md). Every deck of a checkout is drawn and exported by
// that checkout's own engines, and two such captures are compared: one of the base commit, one of the change with its decks rewritten.
//
//   node scripts/format-compare.mjs capture <directory>                     in each of the two built checkouts
//   node scripts/format-compare.mjs capture <directory> --files <capture>   also import the PowerPoint files another capture exported
//   node scripts/format-compare.mjs compare <before> <after> [--expect <file>]
//
// --only <text> takes the decks whose path contains the text. A capture holds every slide's drawing, every PowerPoint part and what the
// importer makes of the file. Three things are compared, all exactly:
//   slides   the SVG of every slide (embedded fonts and pictures by their hash);
//   export   every part of the PowerPoint file but ppt/tags/, the records in which the exporter keeps the deck's own OPF text;
//   import   the slides of the deck that comes back when the after checkout opens the file the before checkout wrote, against what the
//            before checkout made of the same file. This is what a person sees who opens an older file.
// The decks compared are those of the before capture; a deck the after capture lacks is a difference. `--expect` names the differences
// that were approved: a JSON object of deck path to the reason, checked both ways (an entry that no longer differs fails too).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { brotliCompressSync, constants } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 32);
const DECK = /\.opf\.(json|ya?ml|md)$/;
/** Decks that are not meant to convert: the conformance suite's refusals. */
const REFUSED = /(^|\/)invalid\//;

/** The decks of a list of tracked paths. */
export const decksOf = (paths, only = '') => paths.filter((name) => DECK.test(name) && !REFUSED.test(name) && name.includes(only)).sort();

/** An SVG without what is large and never moved by a format change: each embedded file stands as its hash. */
export function plainSvg(svg) {
  // Without a regular expression over the data: an embedded font of many megabytes overflows its stack.
  const [first, ...rest] = svg.split(';base64,');
  return rest.reduce((text, part) => {
    const end = part.search(/[^A-Za-z0-9+/=]/), data = end < 0 ? part : part.slice(0, end);
    return `${text};base64,${data.length < 200 ? data : hash(data)}${part.slice(data.length)}`;
  }, first);
}

/** Whether a part of a PowerPoint file is compared: not the exporter's own records, whose text follows the format. */
export const comparedPart = (name) => !name.startsWith('ppt/tags/');

/** The names whose values differ between two `{name: hash}` maps. */
export const changedNames = (before = {}, after = {}) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((name) => before[name] !== after[name]).sort();

/** What differs between two captures' indexes: `[{deck, kind, names}]`, by deck. A deck only the after capture has is new, not a difference. */
export function compareIndexes(before, after) {
  const found = [];
  for (const [deck, was] of Object.entries(before)) {
    const now = after[deck];
    if (!now) { found.push({ deck, kind: 'missing', names: [] }); continue; }
    // A deck the base commit refuses (a fixture kept in an old form) proves nothing either way.
    if (was.error) continue;
    if (now.error) { found.push({ deck, kind: 'error', names: [now.error] }); continue; }
    for (const kind of ['slides', 'export']) {
      const names = changedNames(was[kind], now[kind]);
      if (names.length) found.push({ deck, kind, names });
    }
    // The after capture opened the before capture's file (--files); without it there is nothing to compare.
    if (now.opened) {
      const names = changedNames(was.imported, now.opened);
      if (names.length) found.push({ deck, kind: 'import', names });
    }
  }
  return found;
}

/** Splits differences into the approved and the unexpected, and lists the approved entries that no longer differ. */
export function judge(differences, expected = {}) {
  const differing = new Set(differences.map(({ deck }) => deck));
  return {
    unexpected: differences.filter(({ deck }) => !Object.hasOwn(expected, deck)),
    approved: differences.filter(({ deck }) => Object.hasOwn(expected, deck)),
    stale: Object.keys(expected).filter((deck) => !differing.has(deck)),
  };
}

const pack = (text) => brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });
/** Keeps `text` once, by its hash, so that a difference can be read later (`brotli -dc`). */
function keep(directory, text) {
  const id = hash(text), file = path.join(directory, 'content', `${id}.br`);
  if (!existsSync(file)) writeFileSync(file, pack(text));
  return id;
}
const pptxFile = (directory, deck) => path.join(directory, 'pptx', `${hash(deck)}.pptx`);

async function worker({ directory, files }) {
  const load = async (name, entry) => {
    const home = path.join(root, 'packages', name), manifest = JSON.parse(readFileSync(path.join(home, 'package.json'), 'utf8'));
    const target = manifest.exports[entry];
    return import(pathToFileURL(path.join(home, typeof target === 'string' ? target : target.node ?? target.import ?? target.default)).href);
  };
  const engine = await load('javascript', './internal/engine'), { fromPptx } = await load('pptx', '.');
  const { unzipSync, strFromU8 } = await import(pathToFileURL(path.join(root, 'packages', 'pptx', 'node_modules', 'fflate', 'esm', 'index.mjs')).href);
  const catalogs = engine.defaultCatalogs(), short = (error) => String(error?.message ?? error).split('\n')[0].replaceAll(`${root}/`, '').slice(0, 300);

  const drawn = async (deck, assetDir) => {
    const plan = await engine.planConversion(deck, path.join(directory, 'deck.svg'), { assetDir }, true);
    return Object.fromEntries(plan.files.map(({ bytes }, index) => [index + 1, keep(directory, plainSvg(Buffer.from(bytes).toString('utf8')))]));
  };
  const imported = async (bytes, assetDir) => {
    try { return await drawn(await fromPptx(bytes, { catalogs }), assetDir); } catch (error) { return { error: short(error) }; }
  };
  const capture = async (deck) => {
    const file = path.join(root, deck), assetDir = path.dirname(file), entry = {};
    try {
      entry.slides = await drawn(file, assetDir);
      const { files: [{ bytes }] } = await engine.planConversion(file, path.join(directory, 'deck.pptx'), { assetDir }, true);
      writeFileSync(pptxFile(directory, deck), bytes);
      entry.export = Object.fromEntries(Object.entries(unzipSync(bytes)).filter(([name]) => comparedPart(name)).map(([name, part]) => [name, /\.(xml|rels)$/.test(name) ? keep(directory, strFromU8(part)) : hash(part)]));
      entry.imported = await imported(bytes, assetDir);
    } catch (error) {
      entry.error = short(error);
    }
    if (files && existsSync(pptxFile(files, deck))) entry.opened = await imported(readFileSync(pptxFile(files, deck)), assetDir);
    return entry;
  };
  parentPort.on('message', async (deck) => parentPort.postMessage({ deck, entry: await capture(deck) }));
  parentPort.postMessage({});
}

/**
 * Captures `decks` into `directory` on worker threads; resolves to the index. Each thread takes every nth deck, not the next one free, so
 * that a deck follows the same decks in both captures: an engine that keeps something from one deck to the next then keeps the same.
 */
function captureAll(decks, directory, files, jobs) {
  const index = {}, threads = Math.min(jobs, decks.length);
  return new Promise((resolve, reject) => {
    let running = threads;
    if (!running) resolve(index);
    for (let n = 0; n < threads; n += 1) {
      const queue = decks.filter((_, at) => at % threads === n);
      const thread = new Worker(fileURLToPath(import.meta.url), { workerData: { directory, files } });
      thread.on('message', ({ deck, entry }) => {
        if (deck) index[deck] = entry;
        const next = queue.shift();
        if (next) thread.postMessage(next);
        else thread.terminate().then(() => { running -= 1; if (!running) resolve(index); }, reject);
      });
      thread.on('error', reject);
    }
  });
}

const readIndex = (directory) => JSON.parse(readFileSync(path.join(directory, 'index.json'), 'utf8'));

async function main(argv) {
  const [command, ...rest] = argv, options = {}, places = [];
  for (let at = 0; at < rest.length; at += 1) {
    if (!rest[at].startsWith('--')) places.push(path.resolve(rest[at]));
    else if (['--files', '--only', '--expect'].includes(rest[at]) && rest[at + 1] !== undefined) {
      options[rest[at].slice(2)] = rest[at + 1];
      at += 1;
    }
    else throw new Error(`Unknown option ${rest[at]}.`);
  }
  if (command === 'capture' && places.length === 1) {
    const [directory] = places, files = options.files && path.resolve(options.files);
    const listed = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
    if (listed.status !== 0) throw new Error('git ls-files failed.');
    const decks = decksOf(listed.stdout.split('\0'), options.only);
    for (const part of ['content', 'pptx']) mkdirSync(path.join(directory, part), { recursive: true });
    const index = await captureAll(decks, directory, files, Number(process.env.OPF_FORMAT_COMPARE_JOBS) || availableParallelism());
    writeFileSync(path.join(directory, 'index.json'), `${JSON.stringify(Object.fromEntries(Object.entries(index).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`);
    const refused = Object.entries(index).filter(([, { error }]) => error);
    console.log(`format-compare: ${decks.length} decks, ${Object.values(index).reduce((sum, { slides }) => sum + Object.keys(slides ?? {}).length, 0)} slides captured in ${directory}; ${refused.length} decks do not convert.`);
    for (const [deck, { error }] of refused) console.log(`  ${deck}: ${error}`);
    return 0;
  }
  if (command === 'compare' && places.length === 2) {
    const [before, after] = places, was = readIndex(before);
    const { unexpected, approved, stale } = judge(compareIndexes(was, readIndex(after)), options.expect ? JSON.parse(readFileSync(path.resolve(options.expect), 'utf8')) : {});
    for (const { deck, kind, names } of unexpected) console.log(`${deck}: ${kind}${names.length ? ` ${names.slice(0, 8).join(', ')}${names.length > 8 ? ` and ${names.length - 8} more` : ''}` : ''}`);
    for (const deck of stale) console.log(`${deck}: listed in --expect but no longer different; remove it`);
    console.log(`format-compare: ${Object.keys(was).length} decks compared, ${new Set(unexpected.map(({ deck }) => deck)).size} differ unexpectedly, ${new Set(approved.map(({ deck }) => deck)).size} as approved.`);
    return unexpected.length || stale.length ? 1 : 0;
  }
  throw new Error('Usage: format-compare.mjs capture <directory> [--files <capture>] [--only <text>] | compare <before> <after> [--expect <file>]');
}

if (!isMainThread) await worker(workerData);
else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); } catch (error) { console.error(`format-compare: ${error.message}`); process.exitCode = 1; }
}
