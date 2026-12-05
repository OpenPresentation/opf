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
// DD-07 re-pinned all six again: the gallery retired the `classic` theme, so helpers/metrics-deck.mjs names `studio` (its own colors and
// fonts with the gallery registered; without a catalog the theme id is still part of the exported document, so those bytes move too).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gallery} from '@openpresentation/gallery';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../dist/index.js';
import {metricsDeck} from './helpers/metrics-deck.mjs';

const BEFORE = {
  'metrics.pptx': '8e1c62d1f0ef3543e93190807ef0eb65f3e4612bdb4b435cde014040d65a1214',
  'metrics.pptx-default': '476eb8ae5b785ad664f20e35e1cea439a4eb1d5192a8520f87a89116046458af',
  'metrics.svg': 'c01d7d6eaaefa1e9108b55bba39bf3db6b5091d70ba6ac9ff03467c024caa1da',
  'rtl.pptx': 'aa0ea1c0e903fb78c241d1f8fefe671a78ff0c6508649448b86363dcc350f240',
  'rtl.pptx-default': '195b767af3bf9cff1b0e11587684e8351432b88e5b94f18183d1220b1ee2b0a6',
  'rtl.svg': 'e1a9bb3661acee3a1fb673227de1792f5ae31b86ce29a5f399470a4398b9bacb',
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
