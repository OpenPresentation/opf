// A deck may name a font the font policy has no row for, as an imported PowerPoint file does: it converts, says what stood in, and a PPTX keeps the name.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { convert } from '../dist/index.js';
const { strFromU8, unzipSync } = createRequire(createRequire(import.meta.url).resolve('@openpresentation/opf-pptx'))('fflate');

const deck = {
  design: { fontScheme: { heading: 'Tw Cen MT', body: 'Tw Cen MT' } },
  slides: [{ title: 'Own font', text: [{ text: 'One word ' }, { text: 'in another', fontFamily: 'Proxima Nova' }, { text: ' 😀' }] }],
};
const notes = (result) => result.findings.filter((finding) => finding.ruleId === 'fonts/font-substituted').map((finding) => [finding.requested, finding.resolved]);
const expected = [['Proxima Nova', ['Arimo']], ['Tw Cen MT', ['Arimo']]];

test('a font OPF does not know is drawn with a stand-in and kept in the PPTX', async () => {
  const pptx = await convert(deck, { format: 'pptx' });
  assert.deepEqual(notes(pptx).sort(), expected);
  const parts = unzipSync(pptx.files[0].bytes);
  assert.match(strFromU8(parts['ppt/theme/theme1.xml']), /<a:latin typeface="Tw Cen MT"/);
  assert.match(strFromU8(parts['ppt/slides/slide1.xml']), /<a:latin typeface="Proxima Nova"/);
});

test('a deck that needs no stand-in reports none', async () => {
  assert.deepEqual(notes(await convert({ slides: [{ title: 'Own font', text: 'One word 😀' }] }, { format: 'pptx' })), []);
});
