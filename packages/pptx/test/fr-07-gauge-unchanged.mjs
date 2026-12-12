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
// DD-07b re-pinned the two `.pptx-default` digests (the exports without a catalog): `studio` resolves nowhere there, so they draw on the
// engine defaults, which are studio's drawing fields now. The four drawn with the gallery registered are unchanged.
// FR-18 (0.38) re-pinned the two `.pptx` digests made with the default catalog: the archive embeds every gallery layout record as an
// OPF_LAYOUT_V1 tag, and cover, section, statement, closing, cover-split, section-picture and numbers now write their title rule as "above"
// (it was true); only those seven tag parts differ, each only in its record hash (previous: metrics d06908dc..., rtl ef09f78d...).
// The exports without a catalog and the SVGs did not move.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gallery} from '@openpresentation/gallery';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../dist/index.js';
import {metricsDeck} from './helpers/metrics-deck.mjs';

const BEFORE = {
  'metrics.pptx': '1e3139381aa7151b2cf92e85e917a7205d69acb5e1f14be927792b2c62a75ff8',
  'metrics.pptx-default': '3eb378e8f7c6ecb0bb08d4c5d7227612085f8c8cd9e534aea4d27c303ccd0222',
  'metrics.svg': 'c01d7d6eaaefa1e9108b55bba39bf3db6b5091d70ba6ac9ff03467c024caa1da',
  'rtl.pptx': 'aaef0805f2182ec0a09fe0e65d91beca2732adf74e947ac9bd280fff18ced842',
  'rtl.pptx-default': '5e7b5cb011a359507550b9966521f2ad35b660e6eaa2261a2cae5e2ac63036a1',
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
