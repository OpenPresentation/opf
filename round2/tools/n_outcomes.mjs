// What every exported object became in PowerPoint's own copy, with the repository's round-trip rules
// (scripts/native-acceptance/core/roundtrip/outcomes.mjs), without writing into the run directory.
//
//   node n_outcomes.mjs <repo checkout> <run dir> <inputs dir> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, run, inputs, out] = process.argv.slice(2);
const { objectOutcomes, countOutcomes } = await import(pathToFileURL(path.join(repo, 'scripts/native-acceptance/core/roundtrip/outcomes.mjs')).href);
const runJson = JSON.parse(readFileSync(path.join(run, 'run.json'), 'utf8'));
const files = [];
const records = [];
for (const file of runJson.files) {
  const result = JSON.parse(readFileSync(path.join(run, file.result), 'utf8'));
  const exported = path.join(inputs, result.file.path);
  const copy = path.join(path.dirname(path.join(run, file.result)), 'resaved.pptx');
  const o = objectOutcomes(exported, copy, { target: 'powerpoint' });
  for (const r of o.objects) records.push({ ...r, file: file.id, row: r.empty ? 'text (empty box)' : r.kind });
  files.push({ id: file.id, deck: result.file.path.split('/')[0], objects: o.objects, slides: o.slides, added: o.added });
}
const counts = countOutcomes(records, 'row');
const labels = countOutcomes(records, 'label');
writeFileSync(out, `${JSON.stringify({ counts, labels, files }, null, 1)}\n`);
console.log(JSON.stringify(counts, null, 1));
