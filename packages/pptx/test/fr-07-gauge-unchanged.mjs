// FR-07, part 3 (supervisor's addition 1): a metric without a gauge draws and exports byte for byte as before the gauge. The digests below are
// the PowerPoint export (with the default catalog and without one) and the SVG preview of helpers/metrics-deck.mjs as 572449431 (the base of
// the gauge, before it) wrote them; the gauge's change was measured to leave every one equal. A later change that moves these bytes on
// purpose re-pins them in that change and says why. DD-01 re-pinned the four digests drawn with the gallery registered (its color schemes
// changed); the two without a catalog, which draw the engine default colors, are unchanged.
// DD-05 re-pinned the two `.pptx` digests made with the default catalog (metrics, rtl): the Cover slide layout part now carries the brand
// variant's color map, so the archive's ppt/slideLayouts/slideLayout2.xml and its tag part differ; the exports without a catalog and
// the SVGs, which draw no cover, are unchanged. With both DD-01 and DD-05, the two `.pptx` digests made with the default catalog are
// the ones pinned below.
// DD-09 re-pinned the same two `.pptx` digests (owner's yes to resealing, 2026-12-04): the gallery gained six layout records (list-beside,
// metrics-beside, cover-split, section-picture, agenda-beside, numbers), and an export with a catalog registered writes every layout of the
// catalog as a native slide layout (RR-81), so six more slideLayout and opfLayout tag parts are written and the later ones renumber. The
// export with those six records removed from the gallery reproduces the previous digests byte for byte (metrics 63e06919..., rtl
// 16b1ce67...); the exports without a catalog and the SVGs are unchanged.
// FR-18 (0.38) re-pinned the same two: the archive embeds every gallery layout record as an OPF_LAYOUT_V1 tag, and cover, section,
// statement, closing, cover-split, section-picture and numbers now write their title rule as "above" (it was true); only those seven tag
// parts differ, each only in its record hash (previous: metrics 79d790cf..., rtl c6ebb0c2...). The exports without a catalog and the SVGs did not move.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gallery} from '@openpresentation/gallery';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../dist/index.js';
import {metricsDeck} from './helpers/metrics-deck.mjs';

const BEFORE = {
  'metrics.pptx': '78a1d8ea77728df3b6e61a3e75c852e1a7d2aba614dafb5ed7471e087541cdb1',
  'metrics.pptx-default': 'ab4cc25a072d16d005b497e13ab3485ae3c4d6e85a45bc52a5e1cd77c72604ea',
  'metrics.svg': 'e435bda920a9a62937b30070fb9b2a56efd09dcb89b5659df1f4ac38d67b51a7',
  'rtl.pptx': '098caf188b95a73e7f171eb2d3878de7ce5b1e6cb7926bd45ea6ddc4032f0b44',
  'rtl.pptx-default': 'd4dfb308a1ae682ed7b4858c095ad8c10267273c6a326bb224300ac760268330',
  'rtl.svg': '88e7fc944a9266d0364370c357aa90454cfc7e5fd85beb4fc575ee38f724c12f',
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const now = {};
for (const [name, deck] of Object.entries(metricsDeck)) {
  now[`${name}.pptx`] = sha(await toPptx(structuredClone(deck), {catalogs: [gallery]}));
  now[`${name}.pptx-default`] = sha(await toPptx(structuredClone(deck)));
  now[`${name}.svg`] = sha(toSvg(structuredClone(deck), {catalogs: [gallery]}).join('\n'));
}
assert.deepEqual(now, BEFORE, 'a deck of metrics without a gauge exports and draws the bytes it did before the gauge');
console.log('fr-07 gauge unchanged: ok');
