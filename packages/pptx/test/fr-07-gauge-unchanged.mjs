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
// FR-14 re-pinned the two catalog exports (coordinator decision 2026-12-04, vetoable by the owner): the gallery layout records write
// design.surface for design.contentBox, so only the ppt/tags/opfLayout*.xml parts of the nine renamed layouts differ, in their stored record
// hash (compared part by part with the export of origin/main 1559d1777: metrics d06908dc..., rtl ef09f78d...); the exports without a
// catalog and the SVGs are unchanged.
// DD-07b re-pinned the two `.pptx-default` digests (the exports without a catalog): `studio` resolves nowhere there, so they draw on the
// engine defaults, which are studio's drawing fields now. The four drawn with the gallery registered are unchanged.
// FR-15 anchor re-pinned the same two: the 16 layout records that wrote a string anchor now write { y: ... }, so their
// ppt/tags/opfLayout<n>.xml parts (the record and its hash) differ and no other part does; the rest are unchanged. Re-pinned again after
// merging main into FR-15 (2026-12-16): DD-09's six new records wrote string anchors too and are { y: ... } now. Re-pinned once more after
// merging main's FR-14 into FR-15 (2026-12-16): the layout records carry both FR-14's design.surface and FR-15's { y: ... } anchors, so
// their opfLayout tag parts differ from either side's pin.
// FR-17 re-pinned the two catalog exports (the standing 0.38.0 reseal yes, lead 2026-12-16, vetoable by the owner): the layout tags store a
// record's current key form (`align`), so only eleven ppt/tags/opfLayout*.xml parts differ, in their stored record hash (compared part by
// part with the export of origin/main bf894c8a7: metrics 4697d116..., rtl 8faf0fcb...); the exports without a catalog and the SVGs are unchanged.
// Re-pinned after merging main's FR-17, DD-45 and DD-47 into FR-15 (2026-12-16): the layout records carry both FR-17's align and FR-15's
// { y: ... } anchors, so 22 ppt/tags/opfLayout*.xml parts of each catalog export differ from main's, in their stored record hash only
// (compared part by part with the export of origin/main 306272bd4: metrics 66a0c25b..., rtl 6bb7b9b0...); the rest are unchanged.
// LH-200 re-pinned the two catalog exports (2026-12-17; the owner's standing re-record yes of 2026-12-08 for re-records that move only because
// gallery layout records changed): the gallery's four new layouts (Cover top, Cover middle, Chart under title, Section centered) are
// registered in every catalog export, the other layouts renumber (byte-identical by name; the slides keep their layouts by name), and Cover
// split and Section picture write ctrTitle over a subTitle placeholder (compared part by part with the export of origin/main c43d5bab6:
// metrics 06f593d4..., rtl da15434f...); the exports without a catalog and the SVGs are unchanged.
// Title keys re-pinned the two catalog exports (opf#1690, 2026-12-17; the standing 0.38.0 reseal yes and the owner's standing re-record yes of
// 2026-12-08 for re-records that move only because gallery layout records changed): the gallery layout records carry the title keys, so only
// the 20 ppt/tags/opfLayout*.xml parts of those records differ, each only in its stored record hash (compared part by part with the export of
// origin/main a1969ceeb: metrics b596fdc6..., rtl c16d8c55...); the exports without a catalog and the SVGs are unchanged.
// Named colors review (2026-12-18) re-pinned the four drawn with the gallery registered: a metric's sentiment draws in the color scheme's own
// positive, negative and neutral, so studio's positive arrows and values move from the engine green (#137337, #147739) to studio's positive (#3D6B4F,
// #3F6F51); the SVGs differ only in those fills (compared token by token with the preview of origin/main 48e71c348). The two exports without
// a catalog, which draw the engine defaults, are unchanged.
// The lone written anchor (FR-15, 2026-12-19; the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed) re-pinned the two catalog exports:
// the numbers layout record loses its anchor top, so only the one part ppt/tags/opfLayout34.xml differs, only in its stored record hash (065994123da14c7c to a67596e81922c904; compared part by part with the export of
// 6823199a8, the sized block anchor branch: metrics f33da8f7..., rtl 6ce61e8e...); the exports without a catalog and the SVGs are unchanged.
// OPF 0.38 batch 3 re-pinned the same two catalog exports (the standing 0.38.0 reseal yes): a gallery layout record says its `type` (FR-19), so
// six slide layout parts change their type (four cust to title, two cust to secHead) and 20 ppt/tags/opfLayout*.xml parts differ, each only in
// its stored record hash (the numbers layout's lone anchor among them); compared part by part with the export of origin/main d5c8f49cd (metrics
// e3bc5d2e..., rtl 8cbe1a4d...). The exports without a catalog and the SVGs are unchanged.
// The visual review's wider gap between columns re-pinned the two catalog exports: five ppt/slideLayouts parts (columns without cards)
// differ, only in the position and width of their column placeholders (compared part by part with the export of origin/main 2c6d2c097: metrics ece43dcb..., rtl 044c53fb...);
// the exports without a catalog and the SVGs are unchanged.
// opf#1593 re-pinned all six: the label and description of a slide's lone metric are drawn larger (label up to 40 px, description up to 28).
// The colors that follow PowerPoint's background styles (color-map-follow.mjs, 2026-12-28) re-pinned all six: grays, rules and tints are theme colors with
// transforms, a slide leaves a background that repeats the deck's to the master, and a metric's value is in the text color. As opened they draw the
// same colors, but for that value (92 example decks compared color by color and in PowerPoint with the previous export).
// White cards on the light2 variant re-pinned the two catalog exports: slideLayout11.xml and slideLayout16.xml (the light2 layouts) say bg2="lt1" in
// their overrideClrMapping, and no other part differs; the rest are unchanged.
// opf#922 re-pinned the right-to-left SVG: its isolate marks are embedding marks now, for Safari. With the old marks put back, the drawing is the
// previous one byte for byte (fc9f1406...).
// opf#1957 re-pinned the two catalog exports: the gallery has eight more layouts; the slides are the same byte for byte.
// opf#1959 to 1961 re-pinned the catalog exports: two more layouts, the look of the studio theme and the closing layout.
// opf#1556 and opf#1317 re-pinned the two SVGs (only the y of each text differs: PowerPoint's first baseline) and the export of the left-to-right
// deck in the default theme (the end-of-paragraph mark of a value in the heading face names that face); the rest are unchanged.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gallery} from '@openpresentation/gallery';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../dist/index.js';
import {metricsDeck} from './helpers/metrics-deck.mjs';

const BEFORE = {
  'metrics.pptx': '7d20dfd875ab2c7881da8490cfb54eeeec1aee95604adadccc64c8c42e7798dd',
  'metrics.pptx-default': 'e58d2129dd68ea925c42a279181fc8619983a9496d7f964355760d115d61b442',
  'metrics.svg': 'c6d7618b2b896b3337d1883244bc67a0944286fd0c72bfc98adf9a908e7c6953',
  'rtl.pptx': 'b7a061bf473d48c87cbe1e597bf448321a7d9ced5b5e6cdd9311b83f0be5ceee',
  'rtl.pptx-default': 'c350d1c9365293c90fc5030aafd67091d928d5e84b16f0a97be56789cbe5a3d6',
  'rtl.svg': '34115d4156e18f43ac6577c2af8fc0bf234bdee869cdbff9e8efc1b6c55ee315',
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
