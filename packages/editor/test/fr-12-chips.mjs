import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { createEditorSession } from '../src/index.js';
import { ICON_CHIP_SHAPES, readIcon, removeIcon, setIcon, setIconChip } from '../src/icon-options.js';
import { numberingState, numberingValue } from '../src/numbering.js';

// FR-12 in the editor: an icon's chip is set, changed and removed as one undoable step each and read back by readIcon; a chip on an
// entry without an icon, and a chip that would not validate, are refused; removing an icon takes its chip with it. Numbering per level keeps `none`, `color` and `chip`; every FR-12 key
// survives an unrelated patch.
const deck = () => ({
  slides: [
    { id: 'list', title: 'Why us', design: { icon: { chip: { shape: 'roundedRectangle' } } }, blocks: [{ list: [{ text: 'Fast', icon: 'lucide:zap' }, 'Safe'], icon: { chip: { fill: 'accent2' } } }] },
    { id: 'steps', title: 'Steps', list: ['Plan', { text: 'Draft', level: 1 }], numbering: [{ suffix: 'none', color: 'accent1', chip: { shape: 'ellipse' } }, 'none'],
      design: { list: { bullet: { character: '▪', color: 'accent2', size: 1.5 } } },
      shapes: [{ shape: 'ellipse', icon: { name: 'lucide:calendar', color: 'accent1' }, x: 0.8, y: 0.1, width: 0.1, height: 0.1 }] },
  ],
});
const editor = createEditorSession(deck(), { catalogs: [gallery] });
const baseline = structuredClone(editor.presentation);
let checks = 0;

assert.deepEqual(ICON_CHIP_SHAPES.map(option => option.value), ['ellipse', 'roundedRectangle', 'rectangle', 'none']);
const set = setIconChip(editor, 'slides.0.blocks.0.list.0', { shape: 'none', size: 56 });
assert.equal(set.changed, true);
assert.deepEqual(editor.presentation.slides[0].blocks[0].list[0].icon, { name: 'lucide:zap', size: 56, chip: 'none' });
assert.equal(readIcon(editor.presentation, 'slides.0.blocks.0.list.0').chip, 'none');
assert.equal(readIcon(editor.presentation, 'slides.0.blocks.0.list.0').size, 56);
assert.equal(readIcon(editor.presentation, 'slides.0.blocks.0.list.0').icon, 'lucide:zap');
assert.equal(setIconChip(editor, 'slides.0.blocks.0.list.0', { shape: 'none', size: 56 }).changed, false, 'nothing to do when it already has it');
// "none" sets only the chip and keeps the size; a chip with a fill replaces it.
setIconChip(editor, 'slides.0.blocks.0.list.0', { fill: 'accent3' });
assert.deepEqual(editor.presentation.slides[0].blocks[0].list[0].icon, { name: 'lucide:zap', chip: { fill: 'accent3' } });
setIconChip(editor, 'slides.0.blocks.0.list.0', 'none');
assert.deepEqual(editor.presentation.slides[0].blocks[0].list[0].icon, { name: 'lucide:zap', chip: 'none' });
// An entry without an icon takes no chip: it would draw behind nothing (the schema's dependentRequired).
assert.throws(() => setIconChip(editor, 'slides.0.blocks.0.list.1', { fill: 'accent3' }), /chip draws behind an icon/);
assert.equal(editor.presentation.slides[0].blocks[0].list[1], 'Safe');
// Removal.
setIconChip(editor, 'slides.0.blocks.0.list.0', null);
assert.equal(editor.presentation.slides[0].blocks[0].list[0].icon, 'lucide:zap');
// Renaming an icon keeps its look.
setIconChip(editor, 'slides.0.blocks.0.list.0', { shape: 'rectangle', size: 40 });
setIcon(editor, 'slides.0.blocks.0.list.0', 'lucide:rocket');
assert.deepEqual(editor.presentation.slides[0].blocks[0].list[0].icon, { name: 'lucide:rocket', size: 40, chip: { shape: 'rectangle' } });
// A chip the schema refuses.
assert.throws(() => setIconChip(editor, 'slides.0.blocks.0.list.0', { radius: 4 }));
// Removing an icon removes its chip in the same step.
setIconChip(editor, 'slides.0.blocks.0.list.0', { shape: 'rectangle' });
removeIcon(editor, 'slides.0.blocks.0.list.0');
assert.deepEqual(editor.presentation.slides[0].blocks[0].list[0], { text: 'Fast' });
checks += 10;
// Every step one undo.
let steps = 0;
while (editor.canUndo) { editor.undo(); steps++; }
assert.equal(steps, 8);
assert.deepEqual(editor.presentation, baseline, 'undo takes every chip back');
checks += 2;

// Numbering per level.
const state = numberingState(baseline, 'slides.1.list.1'), levels = state.levels;
assert.equal(levels[1].none, true);
assert.equal(levels[0].suffix, 'none');
assert.deepEqual(levels[0].chip, { shape: 'ellipse' });
assert.equal(levels[0].color, 'accent1');
assert.deepEqual(numberingValue(levels), [{ color: 'accent1', chip: { shape: 'ellipse' } }, 'none'], 'the levels write back in the shortest form: a chip\'s number has no suffix by default');
assert.throws(() => numberingValue([{ none: true }]), 'a lone none is no numbering');
assert.throws(() => numberingValue([{ none: true }, { none: true }]), 'nor is every level none');
assert.deepEqual(state.markers.map((marker) => marker.text), ['1'], 'the unnumbered entry has no marker');
assert.equal(state.entry.marker, undefined, 'the selected unnumbered entry has none');
checks += 9;

// Every FR-12 key survives a patch elsewhere on its slide.
editor.applyPatch([{ op: 'replace', path: '/slides/1/title', value: 'Order' }]);
const after = editor.presentation;
assert.deepEqual(after.slides[0].design.icon, baseline.slides[0].design.icon);
assert.deepEqual(after.slides[0].blocks[0].icon, baseline.slides[0].blocks[0].icon);
assert.deepEqual(after.slides[1].numbering, baseline.slides[1].numbering);
assert.deepEqual(after.slides[1].design.list, baseline.slides[1].design.list);
assert.deepEqual(after.slides[1].shapes[0], baseline.slides[1].shapes[0]);
checks += 5;
console.log(`FR-12 editor chips and numbering: ${checks} checks (set, change, remove, refuse and undo a chip; numbering levels; keys survive patches).`);
