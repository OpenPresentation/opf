#!/usr/bin/env node
// Compares OPF's own writers (src/chart-writer.js, src/table-writer.js, src/shape-writer.js, src/picture-writer.js
// and src/package-writer.js around them) with the vendored fork's on whole exported files.
//
//   node scripts/compare-writers.mjs [--shard i/n] [deck.json or folder ...]     (default: the repository's examples/; build first)
//
// Every deck is exported as shipped and again with everything left to the fork. The two files must be byte-identical; a difference is
// printed per part and the run exits with 1. The report also counts the packages, charts, tables, shapes and pictures by writer, with the
// reason for each one that OPF does not cover, so none is left out silently.
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {strFromU8, unzipSync} from 'fflate';
import {toPptx} from '../dist/index.js';
import {CHART_WRITER} from '../dist/chart-writer.js';
import {PACKAGE_WRITER} from '../dist/package-writer.js';
import {PICTURE_WRITER} from '../dist/picture-writer.js';
import {SHAPE_WRITER} from '../dist/shape-writer.js';
import {TABLE_WRITER} from '../dist/table-writer.js';

const WRITERS = {chart: CHART_WRITER, table: TABLE_WRITER, shape: SHAPE_WRITER, picture: PICTURE_WRITER, package: PACKAGE_WRITER};

const equal = (a, b) => a !== undefined && b !== undefined && Buffer.compare(a, b) === 0;

/** The parts that differ between two packages, workbooks opened: `[{part, own, vendor}]`, each with the text around the first difference. */
export function packageDifferences(own, vendor, prefix = '') {
  const a = unzipSync(own), b = unzipSync(vendor), differences = [];
  for (const part of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    if (equal(a[part], b[part])) continue;
    if (a[part] && b[part] && part.endsWith('.xlsx')) {
      const inner = packageDifferences(a[part], b[part], `${prefix}${part}!`);
      differences.push(...inner.length ? inner : [{part: prefix + part, own: 'other ZIP bytes', vendor: 'other ZIP bytes'}]);
      continue;
    }
    const [x, y] = [a[part], b[part]].map(bytes => bytes && strFromU8(bytes));
    let at = 0;
    if (x !== undefined && y !== undefined) while (x[at] === y[at]) at += 1;
    const around = text => text === undefined ? 'missing' : text.slice(Math.max(0, at - 80), at + 120);
    differences.push({part: prefix + part, own: around(x), vendor: around(y)});
  }
  return differences;
}

/**
 * Exports `deck` with both writers: `{objects, differences}`; `objects` holds one `{kind, name, covered, reason}` per classic
 * chart, table, shape and picture and one for the package. With `only`, a deck in which OPF covers none of that kind is not
 * compared.
 */
export async function compareWriters(deck, options = {}, only) {
  const objects = [];
  const own = await toPptx(deck, {...options, ...Object.fromEntries(Object.entries(WRITERS).map(([kind, option]) => [option, {mode: 'own', report: ({[kind]: name, ...event}) => objects.push({kind, name, ...event})}]))});
  const compared = only ? [only] : Object.keys(WRITERS);
  if (!objects.some(({kind, covered}) => covered && compared.includes(kind))) return {objects, differences: []};
  const vendor = await toPptx(deck, {...options, ...Object.fromEntries(compared.map(kind => [WRITERS[kind], {mode: 'vendor'}]))});
  return {objects, differences: equal(own, vendor) ? [] : packageDifferences(own, vendor)};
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
  const counts = Object.fromEntries(Object.keys(WRITERS).map(kind => [kind, {own: 0, reasons: new Map()}]));
  let decks = 0, compared = 0, different = 0, failed = 0;
  for (const path of paths) {
    const deck = JSON.parse(readFileSync(path, 'utf8'));
    if (!Array.isArray(deck.slides)) continue;
    let result;
    try { result = await compareWriters(deck, {fonts, imageResolver: async () => picture}); }
    catch (error) { failed += 1; console.log(`NOT EXPORTED ${relative(root, path)}: ${error.code ?? ''} ${error.message}`); continue; }
    decks += 1;
    if (result.objects.some(({covered}) => covered)) compared += 1;
    for (const {kind, covered, reason} of result.objects) {
      if (covered) counts[kind].own += 1;
      else counts[kind].reasons.set(reason, (counts[kind].reasons.get(reason) ?? 0) + 1);
    }
    if (result.differences.length) {
      different += 1;
      console.log(`DIFFERENT ${relative(root, path)}`);
      for (const difference of result.differences) console.log(`  ${difference.part}\n    own:  ${JSON.stringify(difference.own)}\n    fork: ${JSON.stringify(difference.vendor)}`);
    }
  }
  console.log(`${decks} decks exported, ${failed} not exported. ${compared} have an object OPF writes itself: ${compared - different} byte-identical, ${different} different.`);
  for (const [kind, {own, reasons}] of Object.entries(counts)) {
    const vendor = [...reasons.values()].reduce((sum, count) => sum + count, 0);
    console.log(`${own + vendor} ${{chart: 'classic charts', table: 'tables', shape: 'shapes and text boxes', picture: 'pictures', package: 'packages'}[kind]}: ${own} written by OPF, ${vendor} by the fork.`);
    for (const [reason, count] of [...reasons].sort((x, y) => y[1] - x[1])) console.log(`  ${count} ${reason}`);
  }
  if (different || failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
