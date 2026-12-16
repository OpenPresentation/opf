import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gallery } from '@openpresentation/gallery';
import { galleryIconSets as gallerySets } from '@openpresentation/gallery/icon-sets';
import { createEditorSession } from '../src/index.js';
import { iconTargetForSelection, loadIconSets, readIcon, removeIcon, setIcon } from '../src/icon-options.js';
import { composeSlideGeometry } from '../src/slide-adapter.js';
import { slideScene } from '../src/slide-scene.js';
import { duplicateSlides } from '../src/slides.js';
import { prepareDimensionSwitch } from '../src/switches.js';

// FR-16: a slide's composition padding per side, its headingGap and its heading mark (`icon` on a slide) survive every edit: a patch
// elsewhere on the slide, the composition setter, a layout switch, duplication, undo and redo. The mark is set and removed through the
// icon options with the slide (or its tag, title or subtitle) as the target; an invalid padding is refused.
const galleryIconSets = gallerySets();
const deck = () => ({
  slides: [
    {
      id: 'cover',
      tag: 'Field study',
      title: 'Mapping the commute',
      subtitle: 'Twelve weeks of rider interviews',
      composition: { padding: { top: 0.05, bottom: 0, start: 0.07, end: 0.07 }, headingGap: 0.04 },
      blocks: [{ text: 'One' }, { text: 'Two' }],
    },
    { id: 'plain', title: 'No mark yet', items: ['Alpha', 'Beta'] },
  ],
});
const editor = createEditorSession(deck(), { catalogs: [gallery, galleryIconSets] });
assert.equal(editor.validation.valid, true, 'a per-side padding and a heading gap are valid');

// --- the target: the slide, its tag, title or subtitle; not its body
for (const path of ['slides.1', 'slides.1.title', 'slides.0.tag', 'slides.0.subtitle']) {
  const slide = path.split('.').slice(0, 2).join('.');
  assert.deepEqual(iconTargetForSelection(editor.presentation, path), { target: 'slide', path: slide }, path);
}
assert.equal(iconTargetForSelection(editor.presentation, 'slides.0.blocks.0'), undefined, 'a text block is not the heading');
assert.equal(iconTargetForSelection(editor.presentation, 'slides.0.composition'), undefined, 'the composition is not the heading');
assert.deepEqual(readIcon(editor.presentation, 'slides.1.title'), { target: 'slide', path: 'slides.1', icon: undefined, scalar: false, nested: false });

// --- set, change and remove the mark: one patch on /slides/N/icon each
const baseline = structuredClone(editor.presentation);
const set = setIcon(editor, 'slides.1.title', 'lucide:compass');
assert.deepEqual(set.patches, [{ op: 'add', path: '/slides/1/icon', value: 'lucide:compass' }]);
assert.equal(set.target, 'slide');
assert.equal(editor.presentation.slides[1].icon, 'lucide:compass');
assert.deepEqual(setIcon(editor, 'slides.1', 'tabler:rocket').patches, [{ op: 'replace', path: '/slides/1/icon', value: 'tabler:rocket' }]);
setIcon(editor, 'slides.0.tag', 'lucide:map-pin');
assert.equal(editor.validation.valid, true);

// --- the keys survive edits elsewhere
editor.set('slides.0.title', 'Mapping the morning commute');
editor.set('slides.0.blocks.1.text', 'Two, revised');
const cover = () => editor.presentation.slides[0];
assert.deepEqual(cover().composition, { padding: { top: 0.05, bottom: 0, start: 0.07, end: 0.07 }, headingGap: 0.04 });
assert.equal(cover().icon, 'lucide:map-pin');
// the composition setter keeps one side's change to that side
editor.setComposition(0, { ...cover().composition, padding: { ...cover().composition.padding, bottom: 0.02 } });
assert.deepEqual(cover().composition.padding, { top: 0.05, bottom: 0.02, start: 0.07, end: 0.07 });
assert.equal(cover().composition.headingGap, 0.04);
// a number padding and an object padding are both accepted; an unknown side or a side over 0.2 is refused
editor.setComposition(1, { padding: 0.06, headingGap: 0 });
assert.deepEqual(editor.presentation.slides[1].composition, { padding: 0.06, headingGap: 0 });
assert.throws(() => editor.setComposition(1, { padding: { top: 0.3 } }));
assert.throws(() => editor.setComposition(1, { padding: { left: 0.05 } }), 'the sides are logical: left is not one');
assert.throws(() => editor.setComposition(1, { headingGap: 0.5 }));
assert.deepEqual(editor.presentation.slides[1].composition, { padding: 0.06, headingGap: 0 }, 'a refused change leaves the slide as it was');

// --- duplication copies the keys
duplicateSlides(editor, [0]);
assert.deepEqual(editor.presentation.slides[1].composition, cover().composition);
assert.equal(editor.presentation.slides[1].icon, 'lucide:map-pin');

// --- a layout switch keeps the slide's own composition and mark
const switched = prepareDimensionSwitch(editor.presentation, 'layouts', 'two-column', { slideIndex: 0, catalogs: editor.catalogs });
assert.deepEqual(switched.presentation.slides[0].composition, cover().composition);
assert.equal(switched.presentation.slides[0].icon, 'lucide:map-pin');

// --- the composed slide draws the mark without a chip and the body under the heading gap
await loadIconSets(editor);
const composed = editor.composeSlide(0);
const mark = composed.icons.find((icon) => icon.path === 'slides.0.icon');
assert.ok(mark, 'the mark is composed');
assert.equal(mark.mark, true);
assert.equal(mark.chip.radius, 0);

// --- removal, undo and redo
const removed = removeIcon(editor, 'slides.0.title');
assert.deepEqual(removed.patches, [{ op: 'remove', path: '/slides/0/icon' }]);
assert.equal(cover().icon, undefined);
editor.undo();
assert.equal(cover().icon, 'lucide:map-pin', 'undo gives the mark back');
while (editor.canUndo) editor.undo();
assert.deepEqual(editor.presentation, baseline, 'undo takes every change back');
while (editor.canRedo) editor.redo();
assert.equal(cover().icon, undefined);
assert.deepEqual(cover().composition.padding, { top: 0.05, bottom: 0.02, start: 0.07, end: 0.07 });

// --- the scene keeps the padding as written: logical sides (start, end), never physical ones, in a right-to-left deck too
const rtlDeck = {
  language: 'ar',
  slides: [{ title: 'نتائج الربع', composition: { padding: { start: 0.15, end: 0.02 } }, blocks: [{ text: 'نص' }, { text: 'نص آخر' }] }],
};
const rtlScene = slideScene(rtlDeck, 0, { geometry: composeSlideGeometry(rtlDeck, 0, { catalogs: [gallery] }) });
const rtlPadding = rtlScene.containerOf(rtlScene.slideKey).padding;
assert.deepEqual(rtlPadding, { start: 0.15, end: 0.02 }, 'the container holds composition.padding exactly as written');
assert.equal(rtlPadding.start, 0.15);
for (const side of ['left', 'right']) assert.equal(Object.hasOwn(rtlPadding, side), false, `no physical ${side} side`);
// The declaration says the same: the container's padding is core's CompositionPadding (top, bottom, start, end).
const declaration = readFileSync(new URL('../src/slide-scene.d.ts', import.meta.url), 'utf8');
assert.match(declaration, /^\s*padding: number \| CompositionPadding;$/m);
assert.match(declaration, /import type \{[^}]*\bCompositionPadding\b[^}]*\} from "@openpresentation\/opf\/composition";/);
const core = readFileSync(new URL('../../javascript/src/composition.ts', import.meta.url), 'utf8');
assert.match(core, /export interface CompositionPadding \{ top\?: number; bottom\?: number; start\?: number; end\?: number \}/);
console.log('fr-16 heading: editor ok');
