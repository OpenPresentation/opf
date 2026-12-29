// A PowerPoint file an earlier OPF release exported opens as the deck it was made from (fixtures/older-files). The importer reads the
// records such a file stores through the same rewrite step as `opf fix` (core's renameRecordKeys), so the old file must import as a fresh
// export of the fixed deck does. A setting that moved without an entry in core's tables fails here: its record no longer validates, and
// the importer falls back to loose shapes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fix, validate} from '@openpresentation/opf';
import {catalogs, fromPptx, toPptx} from './helpers/default-catalog.mjs';

const read = name => readFile(new URL(`fixtures/older-files/${name}`, import.meta.url));

/** What the release itself did not store, or stored as the look of the day: removed from both sides, with the reason. */
const NOT_STORED = {
  '0.37.1': deck => {
    delete deck.slides[0].chart.bars; // 0.37 drew its columns narrower than today's: the file keeps its own width.
    delete deck.slides[0].chart.dataLabels; // 0.37 kept the drawn labels only.
    delete deck.slides[2].design; // 0.37 did not record a slide's listStyle.
    delete deck.design.variant; // The default theme of 0.37 stood on its dark2 background.
  },
  '0.39.0': () => {},
};

for (const [version, unstored] of Object.entries(NOT_STORED)) {
  const diagnostics = [];
  const opened = await fromPptx(new Uint8Array(await read(`${version}.pptx`)), {onDiagnostic: ({code, message}) => diagnostics.push(`${code}: ${message}`)});
  assert.deepEqual(validate(opened, {catalogs}).findings.filter(({severity}) => severity === 'error').map(({path, message}) => `${path}: ${message}`), [], `${version}: the imported deck is valid`);
  assert.deepEqual(diagnostics.filter(line => /provenance|content-structure/.test(line)), [], `${version}: every stored record is read`);

  const source = fix(JSON.parse(await read(`${version}.opf.json`)), {catalogs});
  assert.equal(source.report.valid, true, `${version}: opf fix brings the deck to the current format`);
  const fresh = await fromPptx(await toPptx(source.document));
  for (const deck of [opened, fresh]) unstored(deck);
  assert.deepEqual(opened, fresh, `${version}: the old file opens as a fresh export of the same deck does`);
}
console.log('older-files-import: files saved by 0.37.1 and 0.39.0 open as the decks they were made from');
