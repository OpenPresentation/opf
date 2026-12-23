// Build both checkouts first. From the repo root run
// node packages/pptx/scripts/benchmark-import-labels.mjs [path-to-main-checkout]
// With main supplied, compare every fixture and alternate timed imports of the same bytes.
import assert from 'node:assert/strict';
import {globSync, readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const baseline = process.argv[2] && resolve(process.argv[2]);

// Time the whole step, including chart discovery, without adding a production timing API.
async function importer(checkout) {
  const entry = pathToFileURL(join(checkout, 'packages/pptx/dist/index.js')).href;
  const hooks = registerHooks({
    load(url, context, next) {
      const result = next(url, context);
      if (url !== entry) return result;
      const source = result.source.toString();
      const call = 'settleDefaultLabels(imported, options);';
      assert.ok(source.includes(call), 'missing label settlement call');
      return {...result, source: source.replace(call, `{
        const start = performance.now();
        ${call}
        performance.measure('labels', {start});
      }`)};
    },
  });
  try {
    return await import(entry);
  } finally {
    hooks.deregister();
  }
}

async function read(api, bytes) {
  const diagnostics = [];
  const doc = await api.fromPptx(bytes, {onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
  return {doc, diagnostics};
}

const current = await importer(root);
const main = baseline && await importer(baseline);
if (main) {
  const files = globSync('**/*.[pP][pP][tT][xX]', {cwd: root, exclude: ['**/node_modules/**', '**/.git/**']});
  let compared = 0;
  for (const path of files) {
    const bytes = readFileSync(join(root, path));
    let expected;
    try {
      expected = await read(main, bytes);
    } catch (error) {
      console.log('Rejected on main', path, error.code);
      await assert.rejects(read(current, bytes), {code: error.code, message: error.message});
      continue;
    }
    assert.ok(JSON.stringify(await read(current, bytes)) === JSON.stringify(expected), path);
    compared++;
  }
  assert.ok(compared > 0);
  console.log(`Identical JSON and diagnostics for ${compared} imports out of ${files.length} PPTX files.`);
}

const slides = Array.from({length: 32}, (_, i) => ({
  title: 'Orders by region, period ' + (i + 1),
  blocks: [
    {type: 'chart', chart: {
      type: ['column', 'bar', 'stacked-bar', 'stacked-column'][i % 4], dataLabels: 'none',
      data: {columns: ['Region', 'Actual', 'Plan'], rows: Array.from({length: 4}, (_, j) => ['Region ' + (j + 1), 40 + i + j, 46 + j])},
    }},
    {type: 'table', table: {
      columns: ['Region', 'Revenue', 'Target', 'Change'],
      rows: Array.from({length: 8}, (_, j) => ['Region ' + (j + 1), String(1200 + i * 10 + j), String(1197 + j), String(i * 10 + 3)]),
    }},
  ],
}));
const bytes = await current.toPptx({slides}, {provenance: false, paginate: false});
const results = new Map(main ? [[main, []], [current, []]] : [[current, []]]);
let expected;
for (let run = 0; run < 4; run++) {
  for (const [api, samples] of results) {
    performance.clearMeasures('labels');
    const start = performance.now();
    const result = await read(api, bytes);
    const total = performance.now() - start;
    const [labels] = performance.getEntriesByName('labels');
    assert.ok(labels);
    assert.equal(result.doc.slides.length, slides.length);
    const json = JSON.stringify(result);
    expected ??= json;
    assert.ok(json === expected, 'benchmark import or diagnostics changed');
    if (run) samples.push({total, labels: labels.duration}); // skip warm-up
  }
}
for (const [api, samples] of results) {
  const median = key => samples.map(sample => sample[key]).sort((a, b) => a - b)[1];
  const total = median('total'), labels = median('labels');
  console.log(api === main ? 'main' : 'current', {totalMs: Math.round(total), labelsMs: Math.round(labels), percent: (100 * labels / total).toFixed(1)});
}
