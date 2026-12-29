// The one design order of the title keys (opf#1690) with FR-17's align, on the sealed chartex fallback deck `world-category`, which is in
// its 0.37 form (deck design.contentAlignment "center"). In 0.37 the deck beat every layout record, so every slide drew centered; from
// 0.38 a layout record's align beats the deck's (slide, layout record, deck, theme), and statement and the other records that set
// align "start" would draw start. contentAlignment is a key only 0.37 wrote, so plain `opf fix` keeps the 0.37 drawing as
// `opf fix --written-for 0.37` does (keep-design-keys: the deck's value written on those slides), and renames the deck's key to align. A
// deck that already says align (the 0.38 spelling) is a 0.38 deck: `opf fix` leaves the new order, and validation reports the deck's align
// once per record that beats it (opf/design-precedence, info), listing that record's slides. The fixture is read, never changed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gallery} from '@openpresentation/gallery';
import {fix, validate} from '@openpresentation/opf';
import {layoutType, resolveDesignHints} from '@openpresentation/opf/composition';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/chartex-fallback-main.json', import.meta.url), 'utf8'));
const sealed = fixture.decks['world-category'];
assert.deepEqual(sealed.design, {fontScheme: 'calibri', contentAlignment: 'center'}, 'the sealed deck is in its 0.37 form');

// The gallery records that set align: statement, the title slides (but closing, which follows its deck and theme: opf#1961) and the beside layouts say start, metrics says center.
const aligned = Object.keys(gallery.layouts).filter(id => gallery.layouts[id].design?.align !== undefined);
for (const id of ['statement', 'cover', 'section']) assert.equal(gallery.layouts[id].design.align, 'start', id);
const starts = aligned.filter(id => gallery.layouts[id].design.align !== 'center');
assert.ok(starts.length >= 8 && starts.length < aligned.length, aligned.join(', '));

// The sealed deck's own chart slide, then one slide on each of those records.
const deck = design => ({...structuredClone(sealed), design, slides: [...structuredClone(sealed.slides), ...aligned.map((id, index) => ({id: `s${index}`, layout: id, title: '見出し', text: '本文'}))]});
const drawn = document => document.slides.map((slide, index) => {
  const record = typeof slide.layout === 'string' ? gallery.layouts[slide.layout] : undefined;
  return resolveDesignHints({slide, layout: record, presentation: document, slideIndex: index, type: layoutType(record)}).align;
});
const options = {catalogs: [gallery], maxRounds: 3};
const keeps = result => result.applied.filter(entry => entry.fix === 'keep-design-keys');
const startPaths = starts.map(id => `/slides/${1 + aligned.indexOf(id)}/design/align`);

// Before any fix the 0.38 engine reads no contentAlignment: the records win (the title slides and beside layouts draw start) and the chart
// slide takes the engine default.
const old = deck(structuredClone(sealed.design));
assert.deepEqual(drawn(old), [undefined, ...aligned.map(id => gallery.layouts[id].design.align)]);

// `opf fix --written-for 0.37`: every slide draws centered again, from an align override on each slide whose record says start.
const kept = fix(old, {...options, writtenFor: '0.37'});
assert.deepEqual(kept.document.design, {fontScheme: 'calibri', align: 'center'}, 'the deck key is renamed');
assert.ok(drawn(kept.document).every(value => value === 'center'), JSON.stringify(drawn(kept.document)));
assert.deepEqual(keeps(kept).map(entry => entry.path), startPaths);
assert.ok(keeps(kept).every(entry => entry.ruleId === 'opf/design-precedence' && entry.changesDrawing === true));
kept.document.slides.forEach((slide, index) => assert.deepEqual(slide.design, startPaths.includes(`/slides/${index}/design/align`) ? {align: 'center'} : undefined, `slide ${index}`));
// A second run changes nothing.
const again = fix(kept.document, {...options, writtenFor: '0.37'});
assert.deepEqual(again.document, kept.document);
assert.deepEqual(again.applied, []);

// Plain `opf fix` on the deck as written: contentAlignment is a 0.37 marker, so it keeps the same drawing.
const plainOld = fix(old, options);
assert.deepEqual(plainOld.document, kept.document);
assert.deepEqual(keeps(plainOld).map(entry => entry.path), startPaths);
assert.deepEqual(fix(plainOld.document, options).applied, []);

// The 0.38 spelling (align "center"): plain `opf fix` leaves the new order, so those records draw start, and says so once per record (info).
const current = deck({fontScheme: 'calibri', align: 'center'});
const left = fix(current, options);
assert.deepEqual(keeps(left), []);
assert.deepEqual(left.document.slides.map(slide => slide.design), current.slides.map(() => undefined));
assert.deepEqual(drawn(left.document), ['center', ...aligned.map(id => gallery.layouts[id].design.align)]);
const findings = validate(left.document, {catalogs: [gallery], only: ['opf/design-precedence']}).findings;
const beaten = [...new Set(startPaths.map(entry => left.document.slides[Number(entry.split('/')[2])].layout))];
assert.deepEqual(findings.map(finding => finding.measured.layouts).sort(), [...beaten].sort());
for (const finding of findings) {
  assert.deepEqual([finding.path, finding.severity], ['/design/align', 'info']);
  assert.deepEqual(finding.fixes.map(entry => [entry.id, entry.safe, entry.changesDrawing]), [['keep-design-keys', false, true]]);
}
// A second run changes nothing either.
const leftAgain = fix(left.document, options);
assert.deepEqual(leftAgain.document, left.document);
assert.deepEqual(leftAgain.applied, []);
console.log(`title keys with FR-17's align on world-category: ${starts.length} slides kept centered for 0.37, the 0.38 spelling left to the records`);
