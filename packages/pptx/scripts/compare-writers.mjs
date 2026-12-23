#!/usr/bin/env node
// Compares the files of OPF's package writer (src/package-writer.js and the writers of its charts, tables, shapes and pictures) with those
// of PptxGenJS, which wrote them before 0.38.1 and is a development dependency for this comparison (scripts/pptxgenjs-package.mjs).
//
//   node scripts/compare-writers.mjs [--shard i/n] [deck.json or folder ...]     (default: the repository's examples/; build first)
//
// Every deck is exported with both. The two files must be byte-identical; a difference is printed per part and the run exits with 1. The
// corrections that OPF's writers make are not differences to accept here: no example has one, and the tests of the writers cover them.
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {strFromU8, unzipSync} from 'fflate';
import {toPptx} from '../dist/index.js';
import {PACKAGE_WRITER} from '../dist/package-writer.js';
import {pptxgenjsPackage} from './pptxgenjs-package.mjs';

const equal = (a, b) => a !== undefined && b !== undefined && Buffer.compare(a, b) === 0;

/** The parts that differ between two packages, workbooks opened: `[{part, own, pptxgenjs}]`, each with the text around the first difference. */
export function packageDifferences(own, pptxgenjs, prefix = '') {
  const a = unzipSync(own), b = unzipSync(pptxgenjs), differences = [];
  for (const part of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    if (equal(a[part], b[part])) continue;
    if (a[part] && b[part] && part.endsWith('.xlsx')) {
      const inner = packageDifferences(a[part], b[part], `${prefix}${part}!`);
      differences.push(...inner.length ? inner : [{part: prefix + part, own: 'other ZIP bytes', pptxgenjs: 'other ZIP bytes'}]);
      continue;
    }
    const [x, y] = [a[part], b[part]].map(bytes => bytes && strFromU8(bytes));
    let at = 0;
    if (x !== undefined && y !== undefined) while (x[at] === y[at]) at += 1;
    const around = text => text === undefined ? 'missing' : text.slice(Math.max(0, at - 80), at + 120);
    differences.push({part: prefix + part, own: around(x), pptxgenjs: around(y)});
  }
  return differences;
}

/** Exports `deck` with both writers; the differences as `packageDifferences` gives them. */
export async function compareWriters(deck, options = {}) {
  const own = await toPptx(deck, options), pptxgenjs = await toPptx(deck, {...options, [PACKAGE_WRITER]: pptxgenjsPackage});
  return equal(own, pptxgenjs) ? [] : packageDifferences(own, pptxgenjs);
}

const root = fileURLToPath(new URL('../../../', import.meta.url));
const decksIn = path => statSync(path).isDirectory() ? readdirSync(path).sort().flatMap(name => decksIn(join(path, name))) : path.endsWith('.json') ? [path] : [];

async function main(args) {
  const shardAt = args.indexOf('--shard');
  const [shard, shards] = shardAt === -1 ? [0, 1] : args.splice(shardAt, 2)[1].split('/').map(Number);
  const paths = (args.length ? args : [join(root, 'examples')]).flatMap(decksIn).filter((_, index) => index % shards === shard);
  const {loadFonts} = await import('@openpresentation/opf-render/fonts-node');
  const fonts = await loadFonts({pack: 'office', fallbackFamily: 'Roboto', strictGlyphs: false});
  const picture = new Uint8Array(readFileSync(new URL('../test/fixtures/images/wide.png', import.meta.url)));
  let decks = 0, different = 0, failed = 0;
  for (const path of paths) {
    const deck = JSON.parse(readFileSync(path, 'utf8'));
    if (!Array.isArray(deck.slides)) continue;
    let differences;
    try { differences = await compareWriters(deck, {fonts, imageResolver: async () => picture}); }
    catch (error) { failed += 1; console.log(`NOT EXPORTED ${relative(root, path)}: ${error.code ?? ''} ${error.message}`); continue; }
    decks += 1;
    if (differences.length) {
      different += 1;
      console.log(`DIFFERENT ${relative(root, path)}`);
      for (const difference of differences) console.log(`  ${difference.part}\n    own: ${JSON.stringify(difference.own)}\n    PptxGenJS: ${JSON.stringify(difference.pptxgenjs)}`);
    }
  }
  console.log(`${decks} decks exported, ${failed} not exported: ${decks - different} byte-identical, ${different} different.`);
  if (different || failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
