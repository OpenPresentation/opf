// FR-07, part 3 (supervisor's addition 1): a metric without a gauge draws and exports byte for byte as before the gauge. The digests below are
// the PowerPoint export (with the default catalog and without one) and the SVG preview of helpers/metrics-deck.mjs as 572449431 (the base of
// the gauge, before it) wrote them; the gauge's change was measured to leave every one equal. A later change that moves these bytes on
// purpose re-pins them in that change and says why. DD-01 re-pinned the four digests drawn with the gallery registered (its color schemes
// changed); the two without a catalog, which draw the engine default colors, are unchanged.
// DD-05 re-pinned the two `.pptx` digests made with the default catalog (metrics, rtl): the Cover slide layout part now carries the brand
// variant's color map, so the archive's ppt/slideLayouts/slideLayout2.xml and its tag part differ; the exports without a catalog and
// the SVGs, which draw no cover, are unchanged. With both DD-01 and DD-05, the two `.pptx` digests made with the default catalog are
// the ones pinned below.
// FR-14 re-pinned the same two digests (coordinator decision 2026-12-04, vetoable by the owner): the gallery layout records write
// design.surface for design.contentBox, so only the ppt/tags/opfLayout*.xml parts of the nine renamed layouts differ, in their stored record
// hash (compared part by part with the export of origin/main 6f55d5112); the exports without a catalog and the SVGs are unchanged.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gallery} from '@openpresentation/gallery';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../dist/index.js';
import {metricsDeck} from './helpers/metrics-deck.mjs';

const BEFORE = {
  'metrics.pptx': '109295429fe349f5185ed1fbc0a2d8b266acaafa613a11dbc7225a83c72bdcfb',
  'metrics.pptx-default': 'ab4cc25a072d16d005b497e13ab3485ae3c4d6e85a45bc52a5e1cd77c72604ea',
  'metrics.svg': 'e435bda920a9a62937b30070fb9b2a56efd09dcb89b5659df1f4ac38d67b51a7',
  'rtl.pptx': '3aace6325abc2cf9ef748590710639d063c885df828b500773c2965c66116fa1',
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
