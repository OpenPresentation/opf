// OPF 0.38 title keys (opf#1690): design.title and design.subtitle style every slide's title and subtitle; design.titleSlide.{title, subtitle}
// styles a title slide's (a slide whose layout record's type is title or section) and wins there. Every design key and every field of a style object
// resolves on its own in one order: the slide, the layout record, the deck, the theme (a record's rule is a default, read last).
// The deck's and the theme's design.title.fontSize and .color never reach a title slide (the slide's own do); the other fields flow (TITLE_SLIDE_FLOW_FIELDS). FR-18's title rule is a
// field of the style objects (title-rule-default-title-slide-color.test.mjs has the record rule, the full rule and the title slide color). The released flat keys titleAlignment and
// titlePosition, and the 0.37 title region's boolean rule, are gone: `opf fix` moves them, and running it twice changes nothing more.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide, isTitleSlideLayout, layoutType, normalizeTitleRule, TITLE_SLIDE_FLOW_FIELDS, TITLE_SLIDE_OWN_FIELDS, resolveDesignHints, TAG_CHIP_INSET, TITLE_POSITIONS } from '../dist/composition.js';
import { embed, fix, renameRecordKeys, validate } from '../dist/index.js';

const title = (result) => result.items.find((item) => item.field === 'title');
const subtitle = (result) => result.items.find((item) => item.field === 'subtitle');
const list = { list: ['North grew twelve percent this year', 'South grew nine percent this year', 'East held its share all year'] };
const deck = (slides, extra = {}) => ({ name: 'Title keys', language: 'en-US', ...extra, slides });
const layout = (id, design) => ({ ...gallery.layouts[id], design: { ...gallery.layouts[id].design, ...design } });
// LH-200 added cover-top, cover-middle and section-centered, title slides too. The statement is titleOnly: no title slide.
const TITLE_SLIDES = ['cover', 'cover-top', 'cover-middle', 'cover-split', 'section', 'section-centered', 'section-picture', 'closing'];
const compose = (slide, options = {}) => composeSlide(slide, { slideIndex: 0, ...(slide.layout && gallery.layouts[slide.layout] ? { layout: gallery.layouts[slide.layout] } : {}), ...options });

test('a title slide is declared by its layout record: the eight gallery title slides say type title or section, every other gallery record does not', () => {
  const declared = Object.entries(gallery.layouts).filter(([, record]) => isTitleSlideLayout(record)).map(([id]) => id).sort();
  assert.deepEqual(declared, [...TITLE_SLIDES].sort());
  for (const id of TITLE_SLIDES) assert.equal(isTitleSlideLayout(gallery.layouts[id]), true, id);
  // No name list: a record named cover that does not say it is no title slide, and a custom record that says it is one.
  assert.equal(isTitleSlideLayout({ id: 'cover', regions: [{ name: 'title' }] }), false);
  assert.equal(isTitleSlideLayout({ id: 'lead', type: 'section', regions: [{ name: 'title' }] }), true);
  assert.equal(isTitleSlideLayout({ id: 'lead', type: 'titleOnly', regions: [{ name: 'title' }] }), false);
  assert.equal(layoutType({ id: 'lead', type: 'slide', regions: [] }), 'content');
  assert.equal(isTitleSlideLayout('cover'), false);
});

test('a slide without body content on a supporting layout stays a supporting slide (no content test)', () => {
  const presentation = { design: { titleSlide: { title: { fontSize: 72, align: 'center' } } } };
  for (const id of ['text', 'hero', 'quote']) {
    const result = compose({ layout: id, title: 'Questions?' }, { presentation });
    assert.equal(result.design.titleSlide, undefined, id);
    assert.equal(title(result).requestedSize, undefined, id);
  }
  // No layout at all: a supporting slide too.
  assert.equal(compose({ title: 'Questions?' }, { presentation }).design.titleSlide, undefined);
  // The cover with a list stays a title slide.
  assert.equal(compose({ layout: 'cover', title: 'Annual review', list: ['One', 'Two'] }, { presentation }).design.titleSlide, true);
});

test('a custom layout record with type section takes design.titleSlide', () => {
  const lead = { ...structuredClone(gallery.layouts.section), id: 'lead', type: 'section' };
  const presentation = { design: { titleSlide: { title: { fontSize: 66 } } } };
  assert.equal(title(composeSlide({ layout: 'custom:lead', title: 'Part two' }, { layout: lead, presentation, slideIndex: 0 })).requestedSize?.size, 66);
  const plain = { ...lead, type: 'content' };
  assert.equal(title(composeSlide({ layout: 'custom:lead', title: 'Part two' }, { layout: plain, presentation, slideIndex: 0 })).requestedSize, undefined);
});

test("no bleed: the deck's design.title.fontSize never reaches a title slide; design.titleSlide.title.fontSize sizes every title slide and no supporting slide", () => {
  assert.deepEqual([...TITLE_SLIDE_OWN_FIELDS], ['fontSize', 'color', 'hidden']);
  const small = { design: { title: { fontSize: 28 } } };
  for (const id of TITLE_SLIDES) assert.equal(title(compose({ layout: id, title: 'Revenue grew in every region' }, { presentation: small })).requestedSize, undefined, id);
  assert.equal(title(compose({ layout: 'text', title: 'Revenue grew', blocks: [list] }, { presentation: small })).requestedSize?.size, 28);
  const large = { design: { title: { fontSize: 28 }, titleSlide: { title: { fontSize: 72 } } } };
  for (const id of TITLE_SLIDES) assert.equal(title(compose({ layout: id, title: 'Revenue grew in every region' }, { presentation: large })).requestedSize?.size, 72, id);
  for (const id of ['text', 'two-column', 'chart']) assert.equal(title(compose({ layout: id, title: 'Revenue grew in every region', blocks: [list] }, { presentation: large })).requestedSize?.size, 28, id);
  // A slide's own design.title.fontSize does size its title slide title (2026-12-18), over the deck's design.titleSlide.title.fontSize.
  assert.equal(title(compose({ layout: 'cover', title: 'Annual review', design: { title: { fontSize: 30 } } })).requestedSize?.size, 30);
  assert.equal(title(compose({ layout: 'cover', title: 'Annual review', design: { title: { fontSize: 30 } } }, { presentation: large })).requestedSize?.size, 30);
});

test('the subtitle: design.titleSlide.subtitle on title slides, design.subtitle elsewhere, and its size does not bleed either', () => {
  const presentation = { design: { subtitle: { fontSize: 18 }, titleSlide: { subtitle: { fontSize: 28 } } } };
  assert.equal(subtitle(compose({ layout: 'cover', title: 'Annual review', subtitle: 'What we shipped' }, { presentation })).requestedSize?.size, 28);
  assert.equal(subtitle(compose({ layout: 'text', title: 'Revenue', subtitle: 'By region', blocks: [list] }, { presentation })).requestedSize?.size, 18);
  assert.equal(subtitle(compose({ layout: 'cover', title: 'Annual review', subtitle: 'What we shipped' }, { presentation: { design: { subtitle: { fontSize: 18 } } } })).requestedSize, undefined);
  // The slide's own design.subtitle.fontSize sizes its title slide subtitle.
  assert.equal(subtitle(compose({ layout: 'cover', title: 'Annual review', subtitle: 'What we shipped', design: { subtitle: { fontSize: 22 } } }, { presentation })).requestedSize?.size, 22);
});

test('every other field flows from design.title (design.subtitle) to a title slide unless design.titleSlide sets it', () => {
  assert.deepEqual([...TITLE_SLIDE_FLOW_FIELDS], ['fontWeight', 'letterSpacing', 'caps', 'align', 'rule']);
  const values = { fontWeight: 300, letterSpacing: 0.04, caps: 'small', align: 'center', rule: 'below' };
  const others = { fontWeight: 600, letterSpacing: -0.02, caps: 'all', align: 'end', rule: 'none' };
  const titleSlide = { type: 'title', regions: [{ name: 'title' }] };
  for (const field of TITLE_SLIDE_FLOW_FIELDS) {
    const flows = resolveDesignHints({ presentation: { design: { title: { [field]: values[field] }, subtitle: { [field]: values[field] } } }, layout: titleSlide, slideIndex: 0 });
    assert.equal(flows.title[field], values[field], `title.${field} flows`);
    assert.equal(flows.subtitle[field], values[field], `subtitle.${field} flows`);
    const own = resolveDesignHints({ presentation: { design: { title: { [field]: values[field] }, subtitle: { [field]: values[field] }, titleSlide: { title: { [field]: others[field] }, subtitle: { [field]: others[field] } } } }, layout: titleSlide, slideIndex: 0 });
    assert.equal(own.title[field], others[field], `titleSlide.title.${field} wins`);
    assert.equal(own.subtitle[field], others[field], `titleSlide.subtitle.${field} wins`);
    assert.equal(own.paths[`title.${field}`], `design.titleSlide.title.${field}`);
  }
  // position is design.title's alone; on a title slide it still comes from design.title.
  assert.equal(resolveDesignHints({ presentation: { design: { title: { position: 'start' } } }, layout: titleSlide }).title.position, 'start');
});

test('one cascade per field: the slide, the layout record, the deck, the theme', () => {
  const at = (options) => resolveDesignHints({ slideIndex: 0, ...options });
  const theme = { design: { title: { align: 'end', color: 'accent2', fontWeight: 600 }, surface: 'card' } };
  const presentation = { design: { title: { align: 'center', fontWeight: 300 }, surface: 'none', image: { fit: 'contain' } } };
  const record = { id: 'mine', design: { title: { align: 'start' }, surface: 'card' } };
  assert.deepEqual(at({ theme }).title, { align: 'end', color: 'accent2', fontWeight: 600 });
  const deckOver = at({ theme, presentation });
  assert.deepEqual(deckOver.title, { align: 'center', color: 'accent2', fontWeight: 300 });
  assert.equal(deckOver.surface, 'none');
  // The record sets one field of title and one plain key; the deck and the theme still answer the fields the record leaves out.
  const recordOver = at({ theme, presentation, layout: record });
  assert.deepEqual(recordOver.title, { align: 'start', color: 'accent2', fontWeight: 300 });
  assert.deepEqual([recordOver.sources['title.align'], recordOver.sources['title.fontWeight'], recordOver.sources['title.color']], ['layout', 'deck', 'theme']);
  assert.equal(recordOver.surface, 'card');
  assert.equal(recordOver.sources.surface, 'layout');
  assert.equal(recordOver.imageFit, 'contain');
  const slideOver = at({ theme, presentation, layout: record, slide: { design: { title: { align: 'end' }, surface: 'none' } } });
  assert.equal(slideOver.title.align, 'end');
  assert.equal(slideOver.paths['title.align'], 'slides.0.design.title.align');
  assert.equal(slideOver.surface, 'none');
  // On a title slide the levels keep their order: a slide's design.title field beats a deck's design.titleSlide.title field.
  const own = at({ presentation: { design: { titleSlide: { title: { fontWeight: 300 } } } }, layout: { type: 'title', regions: [] }, slide: { design: { title: { fontWeight: 800 } } } });
  assert.equal(own.title.fontWeight, 800);
});

test('a layout record and a slide override a field: the record beats the deck, the slide beats the record', () => {
  const presentation = { design: { title: { align: 'center' } } };
  const record = layout('section', { title: { align: 'end', rule: 'above' } });
  assert.equal(title(composeSlide({ layout: 'section', title: 'Part two' }, { layout: record, presentation, slideIndex: 0 })).alignment, 'right');
  assert.equal(title(composeSlide({ layout: 'section', title: 'Part two', design: { title: { align: 'start' } } }, { layout: record, presentation, slideIndex: 0 })).alignment, 'left');
  // A gallery record that sets no alignment lets the deck reach it.
  assert.equal(title(compose({ layout: 'cover', title: 'Annual review' }, { presentation })).alignment, 'center');
});

test('behavior change: a deck title.position "top" no longer overrides matrix, cycle and vertical-process, which set "start"', () => {
  const presentation = { design: { title: { position: 'top' } } };
  for (const id of ['matrix', 'cycle', 'vertical-process']) {
    assert.equal(gallery.layouts[id].design.title.position, 'start', id);
    const hints = resolveDesignHints({ presentation, layout: gallery.layouts[id], slideIndex: 0 });
    assert.equal(hints.title.position, 'start', id);
    assert.equal(hints.sources['title.position'], 'layout', id);
    // A slide that asks for top still gets it.
    assert.equal(resolveDesignHints({ presentation, layout: gallery.layouts[id], slide: { design: { title: { position: 'top' } } } }).title.position, 'top', id);
  }
  // On a supporting record that sets no position, the deck's value reaches it.
  assert.equal(resolveDesignHints({ presentation: { design: { title: { position: 'start' } } }, layout: gallery.layouts.text }).title.position, 'start');
  assert.deepEqual([...TITLE_POSITIONS], ['top', 'start', 'bottom']);
});

test("the title rule: above or below, its length, width, color and gap; a layout record's rule keeps LH-130's guard", () => {
  const above = composeSlide({ title: 'Revenue grew in every region', blocks: [list], design: { title: { rule: 'above' } } });
  assert.equal(above.titleRule.position, 'above');
  assert.ok(above.titleRule.box.y + above.titleRule.box.height <= title(above).box.y + 0.5);
  const below = composeSlide({ title: 'Revenue grew in every region', blocks: [list], design: { title: { rule: { position: 'below', length: 'full', width: 2, color: 'accent2' } } } });
  const item = title(below);
  assert.equal(below.titleRule.position, 'below');
  assert.equal(below.titleRule.color, 'accent2');
  assert.ok(below.titleRule.box.y >= item.box.y + item.box.height - 0.5);
  assert.ok(Math.abs(below.titleRule.box.width - item.box.width) < 1, `${below.titleRule.box.width} vs ${item.box.width}`);
  assert.ok(Math.abs(below.titleRule.box.height - 2) < 0.01);
  for (const block of below.items.filter((entry) => !['title', 'subtitle', 'tag'].includes(entry.field))) assert.ok(block.box.y >= below.titleRule.box.y + below.titleRule.box.height, block.path);
  // A tag takes the place of a rule above; "none" turns a record's rule off, from design.title or design.titleSlide.title.
  assert.equal(composeSlide({ tag: 'Q3', title: 'Revenue', blocks: [list], design: { title: { rule: 'above' } } }).titleRule, undefined);
  assert.equal(compose({ layout: 'section', title: 'Part two', design: { titleSlide: { title: { rule: 'none' } } } }).titleRule, undefined);
  assert.equal(compose({ layout: 'section', title: 'Part two', design: { title: { rule: 'none' } } }).titleRule, undefined);
  // The gallery's section draws its rule from its record (design.title.rule "above").
  assert.ok(compose({ layout: 'section', title: 'Part two' }).titleRule);
});

test('right to left: the rule and the alignment run from the start edge, which is the right', () => {
  const presentation = { language: 'ar', design: { title: { rule: 'above' } } };
  const result = composeSlide({ title: 'نما الدخل في كل منطقة', blocks: [{ list: ['الشمال', 'الجنوب'] }] }, { presentation, slideIndex: 0 });
  const item = title(result);
  assert.equal(result.direction, 'rtl');
  assert.ok(Math.abs(result.titleRule.box.x + result.titleRule.box.width - (item.box.x + item.box.width)) < 1, 'the rule stands at the right edge');
  const end = composeSlide({ title: 'نما الدخل', blocks: [{ list: ['الشمال'] }], design: { title: { align: 'end', rule: 'below' } } }, { presentation, slideIndex: 0 });
  assert.equal(title(end).alignment, 'right');
  assert.ok(Math.abs(end.titleRule.box.x - title(end).box.x) < 1, 'end is the left edge in a right-to-left deck');
});

test('design.subtitle: its own alignment and rule', () => {
  const result = composeSlide({ title: 'Annual review', subtitle: 'What we shipped this year', blocks: [list], design: { subtitle: { align: 'end', rule: 'below' } } });
  assert.equal(subtitle(result).alignment, 'right');
  assert.equal(title(result).alignment, 'left');
  assert.equal(result.subtitleRule.position, 'below');
  assert.equal(result.subtitleRule.path, 'slides.0.subtitle');
});

test("the title's and subtitle's weight, capitals and letter spacing reach the composed text style", () => {
  const result = composeSlide({ title: 'Revenue grew', subtitle: 'In every region', blocks: [list], design: { title: { fontWeight: 300, caps: 'all', letterSpacing: 0.05 }, subtitle: { fontWeight: 700 } } });
  const style = title(result).textStyle;
  assert.equal(style.requestedWeight ?? style.fontWeight, 300);
  assert.equal(style.caps, true, JSON.stringify(style));
  assert.ok(style.letterSpacing > 0, JSON.stringify(style));
  assert.equal(subtitle(result).textStyle.requestedWeight ?? subtitle(result).textStyle.fontWeight, 700);
});

test('the schema: the flat keys are gone, the style objects are closed, design.titleSlide.title takes no position', () => {
  const valid = (design) => validate(deck([{ title: 'T', list: ['a'], design }])).schemaValid;
  for (const key of ['titleAlignment', 'titlePosition', 'titleSize', 'titleRule', 'displayTitle']) assert.equal(valid({ [key]: 'start' }), false, key);
  assert.equal(valid({ title: { align: 'center', position: 'start', fontSize: 40, fontWeight: 600, color: 'accent1', letterSpacing: 0.02, caps: 'small', rule: { position: 'below', length: 80, width: 3, gap: 14.4 } } }), true);
  assert.equal(valid({ titleSlide: { title: { fontSize: 'auto', align: 'end', rule: 'none' }, subtitle: { fontSize: 28 } } }), true);
  assert.equal(valid({ titleSlide: { title: { position: 'start' } } }), false);
  assert.equal(valid({ titleSlide: { tag: { fontSize: 20 } } }), false);
  assert.equal(valid({ subtitle: { position: 'start' } }), false);
  assert.equal(valid({ title: { position: 'middle' } }), false);
  assert.equal(valid({ title: { align: 'left' } }), false);
  assert.equal(valid({ title: { rule: true } }), false);
  const findings = validate(deck([{ title: 'T', list: ['a'], design: { titleSlide: { title: { position: 'start' } } } }])).findings;
  assert.ok(findings.some((finding) => finding.severity === 'error' && finding.path.startsWith('/slides/0/design/titleSlide/title')), JSON.stringify(findings.map((finding) => finding.path)));
  // A layout record says titleSlide as a boolean.
  const record = validate(deck([{ layout: 'custom:lead', title: 'T' }], { catalogs: { custom: { layouts: { lead: { name: 'Lead', titleSlide: 'yes', regions: [{ name: 'title' }] } } } } }));
  assert.ok(record.findings.some((finding) => finding.ruleId === 'opf/catalog-record' && finding.path === '/catalogs/custom/layouts/lead/titleSlide'), JSON.stringify(record.findings.map((finding) => finding.path)));
});

test('opf fix moves design.titlePosition into design.title.position, and a second run changes nothing', () => {
  const before = deck([
    { title: 'Revenue', list: ['North', 'South'], design: { titlePosition: 'start', titleAlignment: 'center', align: 'start' } },
    { title: 'Costs', list: ['Rent'], design: { titlePosition: 'top', title: { position: 'start', color: 'accent1' } } },
  ], { design: { titlePosition: 'start' } });
  const once = fix(before);
  assert.deepEqual(once.document.design, { title: { position: 'start' } });
  assert.deepEqual(once.document.slides[0].design, { align: 'start', title: { position: 'start', align: 'center' } });
  // A field the object already sets keeps its value; the flat key is only removed.
  assert.deepEqual(once.document.slides[1].design, { title: { position: 'start', color: 'accent1' } });
  assert.ok(once.applied.length > 0 && once.applied.every((entry) => entry.fix === 'move-to-title'), JSON.stringify(once.applied.map((entry) => entry.fix)));
  assert.equal(once.report.schemaValid, true, JSON.stringify(once.findings.slice(0, 3)));
  const twice = fix(once.document);
  assert.deepEqual(twice.document, once.document);
  assert.deepEqual(twice.applied, []);
});

test("opf fix moves titleAlignment and the title region's rule; FR-19's titleSize and FR-18's flat titleRule were never released and have no rewrite", () => {
  const before = deck([{ title: 'Revenue', list: ['North'], design: { titleAlignment: 'center' } }], {
    catalogs: { custom: { layouts: { 'title-slide': { name: 'Title slide', regions: [{ name: 'title', rule: true }, { name: 'body' }] } } } },
  });
  const result = fix(before);
  assert.deepEqual(result.document.slides[0].design, { title: { align: 'center' } });
  assert.deepEqual(result.document.catalogs.custom.layouts['title-slide'], { name: 'Title slide', regions: [{ name: 'title' }, { name: 'body' }], design: { title: { rule: 'above' } } });
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
  assert.deepEqual(fix(result.document).applied, []);
  for (const key of ['titleSize', 'titleRule']) {
    const unreleased = fix(deck([{ title: 'T', list: ['a'], design: { [key]: 'below' } }]));
    assert.ok(!unreleased.applied.some((entry) => entry.fix === 'move-to-title'), key);
  }
});

test('#1706: a stale embedded 0.37 copy keeps its own values, so a record that has changed since does not redraw the deck', () => {
  const { type: _type, $schema: _schema, id: _id, ...record } = structuredClone(gallery.layouts.cover);
  assert.equal(record.design.variant, 'brand', 'the current cover is brand');
  // As 0.35 published it: no variant, and the title rule on the region.
  const old = { ...record, design: undefined, regions: record.regions.map((region) => region.name === 'title' ? { ...region, rule: true } : region) };
  delete old.design;
  const deck = { language: 'en-US', slides: [{ layout: 'cover', title: 'Opening' }], catalogs: { default: { source: 'https://www.pptx.gallery', layouts: { cover: old } } } };
  const result = fix(deck, { catalogs: [gallery] });
  const kept = result.document.catalogs.default.layouts.cover;
  assert.equal(kept.design.variant, undefined);
  assert.deepEqual([kept.type, kept.design.title], ['title', { rule: 'above' }]);
  assert.ok(result.applied.some((entry) => entry.fix === 'move-title-keys' && !entry.changesDrawing), JSON.stringify(result.applied));
  const embedded = embed(deck, { catalogs: [gallery] });
  assert.deepEqual([embedded.refreshed.map((entry) => [entry.id, entry.how, entry.changesDrawing]), embedded.document.catalogs.default.layouts.cover], [[['cover', 'kept', undefined]], kept]);
});

test('a stale embedded 0.37 copy of a gallery title slide takes the 0.38 keys and the type of its record', () => {
  const old = structuredClone(gallery.layouts.cover);
  delete old.id; delete old.$schema; delete old.type;
  old.design = { titleAlignment: 'start', align: 'start', variant: 'brand' };
  old.regions = old.regions.map((region) => region.name === 'title' ? { ...region, rule: true } : region);
  const result = fix(deck([{ layout: 'cover', title: 'Annual review' }], { catalogs: { default: { source: 'https://www.pptx.gallery', layouts: { cover: old } } } }), { catalogs: [gallery] });
  assert.equal(result.document.catalogs.default.layouts.cover.type, 'title');
  assert.deepEqual(result.document.catalogs.default.layouts.cover.design.title, { rule: 'above' });
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
});

test('renameRecordKeys moves the flat keys of a record a PowerPoint file stored before 0.38', () => {
  const stored = { design: { titleAlignment: 'center' }, slides: [{ title: 'T', design: { titlePosition: 'start' } }], catalogs: { custom: { layouts: { mine: { regions: [{ name: 'title', rule: true }] } } } } };
  assert.deepEqual(renameRecordKeys(stored), { design: { title: { align: 'center' } }, slides: [{ title: 'T', design: { title: { position: 'start' } } }], catalogs: { custom: { layouts: { mine: { regions: [{ name: 'title' }], design: { title: { rule: 'above' } } } } } } });
});

test("a layout record's titleAlignment start is removed, not moved: the deck's alignment still reaches its slides", () => {
  const record = { name: 'Plain', design: { titleAlignment: 'start', align: 'start' }, regions: [{ name: 'title' }, { name: 'body' }] };
  const before = deck([{ layout: 'custom:plain', title: 'Revenue', list: ['North'] }], { design: { titleAlignment: 'center' }, catalogs: { custom: { layouts: { plain: structuredClone(record), lead: { ...structuredClone(record), design: { titleAlignment: 'end' } } } } } });
  const result = fix(before);
  assert.deepEqual(result.document.catalogs.custom.layouts.plain.design, { align: 'start' });
  assert.deepEqual(result.document.catalogs.custom.layouts.lead.design, { title: { align: 'end' } }, 'any other value moves');
  assert.deepEqual(result.document.design, { title: { align: 'center' } });
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
  assert.equal(title(composeSlide(result.document.slides[0], { presentation: result.document })).alignment, 'center');
});

test('opf/title-slide-style-ignored: a slide sets design.titleSlide but its layout is no title slide', () => {
  const findings = (document) => validate(document, { catalogs: [gallery], only: ['opf/title-slide-style-ignored'] }).findings;
  const [finding, ...rest] = findings(deck([{ layout: 'text', title: 'Questions?', design: { titleSlide: { title: { fontSize: 60 } } } }]));
  assert.equal(rest.length, 0);
  assert.equal(finding.path, '/slides/0/design/titleSlide');
  assert.deepEqual(findings(deck([{ layout: 'cover', title: 'Annual review', design: { titleSlide: { title: { fontSize: 60 } } } }])), []);
});

test("an auto subtitle keeps its size while the slide has room: a 72 pt title slide title does not set it smaller (Fable's case)", () => {
  const long = 'Our regional teams grew revenue in every market this year';
  const sub = 'Annual review, fiscal year 2026';
  for (const id of ['cover', 'section', 'cover-split', 'closing']) {
    const plain = subtitle(compose({ layout: id, title: long, subtitle: sub }));
    const sized = compose({ layout: id, title: long, subtitle: sub }, { presentation: { design: { titleSlide: { title: { fontSize: 72 } } } } });
    assert.equal(title(sized).requestedSize.drawn, 72, id);
    // The build drew it at 21 pt here, smaller than the 24 pt a requested subtitle got under the same title.
    assert.equal(subtitle(sized).text.fontSize, plain.text.fontSize, id);
    assert.ok(subtitle(sized).text.fontSize * 0.75 >= 24, `${id}: ${subtitle(sized).text.fontSize * 0.75} pt`);
    const requested = subtitle(compose({ layout: id, title: long, subtitle: sub }, { presentation: { design: { titleSlide: { title: { fontSize: 72 }, subtitle: { fontSize: 24 } } } } }));
    assert.ok(subtitle(sized).text.fontSize >= requested.text.fontSize, id);
  }
});

test('without room an auto subtitle grows only as far as the slide holds it, and never sets the title smaller', () => {
  const long = 'Our regional teams grew revenue in every market this year and will grow again next year in every region we serve across the world';
  const sub = 'What we shipped, what we learned, where we grew and where we fell short, and the plan for the year ahead in every region we serve';
  const presentation = { design: { titleSlide: { title: { fontSize: 72 } } } };
  for (const id of ['cover', 'section']) {
    const result = compose({ layout: id, title: long, subtitle: sub }, { presentation });
    const alone = compose({ layout: id, title: long }, { presentation });
    const item = subtitle(result);
    assert.equal(title(result).requestedSize.drawn, title(alone).requestedSize.drawn, id);
    assert.ok(item.box.y + item.box.height <= result.contentBox.y + result.contentBox.height + 1, id);
    const roomy = subtitle(compose({ layout: id, title: 'Growth', subtitle: sub }, { presentation }));
    assert.ok(item.text.fontSize <= roomy.text.fontSize, `${id}: ${item.text.fontSize} vs ${roomy.text.fontSize}`);
  }
});

test("opf fix keeps a 0.37 deck titlePosition top on matrix, cycle and vertical-process: a slide override where the record says start", () => {
  const slides = [
    { layout: 'matrix', title: 'Where we play', list: ['Grow', 'Hold', 'Fix', 'Exit'] },
    { layout: 'cycle', title: 'How we plan', list: ['Plan', 'Build', 'Ship', 'Learn'] },
    { layout: 'vertical-process', title: 'How we hire', list: ['Screen', 'Interview', 'Offer'] },
    { layout: 'matrix', title: 'Kept', list: ['A', 'B'], design: { titlePosition: 'start' } },
    { layout: 'cycle', title: 'Kept too', list: ['A', 'B'], design: { title: { position: 'start', align: 'center' } } },
    { layout: 'text', title: 'No position on the record', list: ['North'] },
    { title: 'No layout', list: ['North'] },
    { layout: 'vertical-process', title: 'Has a design', list: ['A', 'B'], design: { align: 'center' } },
  ];
  const before = deck(slides, { design: { titlePosition: 'top' } });
  const once = fix(before, { catalogs: [gallery] });
  assert.deepEqual(once.document.design, { title: { position: 'top' } });
  for (const index of [0, 1, 2]) assert.deepEqual(once.document.slides[index].design, { title: { position: 'top' } }, `slide ${index}`);
  // A slide's own override is kept (the flat one moves into its design.title), and nothing is written where the record sets nothing.
  assert.deepEqual(once.document.slides[3].design, { title: { position: 'start' } });
  assert.deepEqual(once.document.slides[4].design, { title: { position: 'start', align: 'center' } });
  assert.equal(once.document.slides[5].design, undefined);
  assert.equal(once.document.slides[6].design, undefined);
  assert.deepEqual(once.document.slides[7].design, { align: 'center', title: { position: 'top' } });
  assert.equal(once.report.schemaValid, true, JSON.stringify(once.findings.slice(0, 3)));
  // One applied fix per kept value, each marked as changing the drawing (the 0.38 engine would draw the deck as written otherwise).
  const keeps = once.applied.filter((entry) => entry.fix === 'keep-design-keys');
  assert.deepEqual(keeps.map((entry) => entry.path), ['/slides/0/design/title/position', '/slides/1/design/title/position', '/slides/2/design/title/position', '/slides/7/design/title/position']);
  assert.ok(keeps.every((entry) => entry.changesDrawing && entry.ruleId === 'opf/design-precedence'));
  assert.match(keeps[0].title, /Keep the deck's design\.title\.position "top" on slide 1 \(its layout "matrix" sets "start"\)/);
  // Each slide draws as it did in 0.37: the title on top.
  for (const index of [0, 1, 2, 7]) assert.equal(resolveDesignHints({ presentation: once.document, slide: once.document.slides[index], layout: gallery.layouts[once.document.slides[index].layout], slideIndex: index }).title.position, 'top', `slide ${index}`);
  // A second run changes nothing.
  const twice = fix(once.document, { catalogs: [gallery] });
  assert.deepEqual(twice.document, once.document);
  assert.deepEqual(twice.applied, []);
  // A deck start on the same slides needs no override: those records already say start.
  const start = fix(deck(slides.slice(0, 3), { design: { titlePosition: 'start' } }), { catalogs: [gallery] });
  for (const slide of start.document.slides) assert.equal(slide.design, undefined);
});

test('opf fix: a deck start on a custom layout whose record says top gets the override; an embedded 0.37 record with a flat titlePosition counts', () => {
  const before = deck([
    { layout: 'custom:stacked', title: 'Revenue', list: ['North'] },
    { layout: 'custom:beside', title: 'Costs', list: ['Rent'] },
    { layout: 'custom:plain', title: 'Plain', list: ['Rent'] },
  ], {
    design: { titlePosition: 'start' },
    catalogs: { custom: { layouts: {
      stacked: { name: 'Stacked', design: { title: { position: 'top' } }, regions: [{ name: 'title' }, { name: 'body' }] },
      beside: { name: 'Beside', design: { titlePosition: 'top' }, regions: [{ name: 'title' }, { name: 'body' }] },
      plain: { name: 'Plain', regions: [{ name: 'title' }, { name: 'body' }] },
    } } },
  });
  const once = fix(before, { catalogs: [gallery] });
  assert.deepEqual(once.document.slides[0].design, { title: { position: 'start' } });
  assert.deepEqual(once.document.slides[1].design, { title: { position: 'start' } });
  assert.equal(once.document.slides[2].design, undefined);
  assert.deepEqual(once.document.catalogs.custom.layouts.beside.design, { title: { position: 'top' } });
  assert.equal(once.report.schemaValid, true, JSON.stringify(once.findings.slice(0, 3)));
  assert.deepEqual(fix(once.document, { catalogs: [gallery] }).document, once.document);
});

test('opf fix: a slide whose layout does not resolve is left alone, and fix.manual names it with the JSON to add', () => {
  const before = deck([
    { layout: 'acme:grid', title: 'Revenue', list: ['North'] },
    { layout: 'matrix', title: 'Where we play', list: ['Grow', 'Hold'] },
  ], { design: { titlePosition: 'top' }, catalogs: { acme: { source: 'https://example.com/acme' } } });
  const once = fix(before, { catalogs: [gallery] });
  assert.equal(once.document.slides[0].design, undefined);
  assert.deepEqual(once.document.slides[1].design, { title: { position: 'top' } });
  assert.deepEqual(once.manual.map((entry) => [entry.path, entry.layout, entry.keys]), [['/slides/0/layout', 'acme:grid', { 'title.position': 'top' }]]);
  assert.match(once.manual[0].help, /add \{"design":\{"title":\{"position":"top"\}\}\} to this slide/);
  assert.deepEqual(fix(once.document, { catalogs: [gallery] }).applied, []);
});

// Codex's review (2026-12-16, on the owner's delegation): a 0.37 theme's titlePosition is kept from the old effective value (slide, deck,
// theme, layout record) where the new cascade (slide, layout record, deck, theme) would draw the slide differently.
const themed = (themeDesign, slides, design = {}) => deck(slides, {
  design: { theme: 'custom:legacy', ...design },
  catalogs: { custom: { themes: { legacy: { name: 'Legacy', design: themeDesign } } } },
});
const matrixSlide = (extra = {}) => ({ layout: 'matrix', title: 'Where we play', list: ['Grow', 'Hold', 'Fix', 'Exit'], ...extra });
const fixed = (document) => fix(document, { catalogs: [gallery] });
const stable = (result) => { const again = fixed(result.document); assert.deepEqual(again.document, result.document); assert.deepEqual(again.applied, []); };

test("opf fix keeps a 0.37 theme titlePosition top on a matrix slide with a slide override", () => {
  const result = fixed(themed({ titlePosition: 'top' }, [matrixSlide(), { layout: 'text', title: 'Plain', list: ['A'] }]));
  assert.deepEqual(result.document.catalogs.custom.themes.legacy.design, { title: { position: 'top' } });
  assert.deepEqual(result.document.slides[0].design, { title: { position: 'top' } });
  assert.equal(result.document.slides[1].design, undefined);
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
  stable(result);
});

test('a theme top under a deck start: the deck wins, as it did, and the theme writes no override', () => {
  const result = fixed(themed({ titlePosition: 'top' }, [matrixSlide()], { titlePosition: 'start' }));
  assert.deepEqual(result.document.design, { theme: 'custom:legacy', title: { position: 'start' } });
  assert.equal(result.document.slides[0].design, undefined);
  stable(result);
});

test("a theme top with a slide's own start: the slide's start is kept", () => {
  const result = fixed(themed({ titlePosition: 'top' }, [matrixSlide({ design: { titlePosition: 'start' } })]));
  assert.deepEqual(result.document.slides[0].design, { title: { position: 'start' } });
  stable(result);
});

test('a theme start under a deck top on matrix: the deck top is kept on the slide', () => {
  const result = fixed(themed({ titlePosition: 'start' }, [matrixSlide()], { titlePosition: 'top' }));
  assert.deepEqual(result.document.slides[0].design, { title: { position: 'top' } });
  assert.deepEqual(result.document.catalogs.custom.themes.legacy.design, { title: { position: 'start' } });
  stable(result);
});

test('fix.manual: a layout or a theme that does not resolve is named with the JSON to add, never guessed, under the 0.37 gate only', () => {
  const external = { acme: { source: 'https://example.com/acme' } };
  // A layout that does not resolve under a 0.37 deck position (titlePosition marks the deck as written for 0.37).
  const layout = fixed(deck([{ layout: 'acme:grid', title: 'Revenue', list: ['North'] }], { design: { titlePosition: 'top' }, catalogs: external }));
  assert.equal(layout.document.slides[0].design, undefined);
  assert.deepEqual({ ...layout.manual[0], message: undefined, help: undefined }, { ruleId: 'opf/design-precedence', path: '/slides/0/layout', slide: 0, layout: 'acme:grid', keys: { 'title.position': 'top' }, message: undefined, help: undefined, patch: [{ op: 'add', path: '/slides/0/design', value: { title: { position: 'top' } } }] });
  // The moved deck carries no 0.37 key any more: a plain run is silent; --written-for 0.37 lists it again, and the finding has no safe fix.
  assert.deepEqual(fixed(layout.document).manual, []);
  assert.equal(fix(layout.document, { catalogs: [gallery], writtenFor: '0.37' }).manual.length, 1);
  // A theme that does not resolve, on a layout that sets a position: the record's value is the one at stake, and there is no patch.
  const theme = fix(deck([matrixSlide()], { design: { theme: 'acme:legacy' }, catalogs: external }), { catalogs: [gallery], writtenFor: '0.37' });
  assert.equal(theme.document.slides[0].design, undefined);
  assert.deepEqual(theme.manual.map((entry) => [entry.path, entry.theme, entry.keys['title.position'], entry.patch]), [['/design/theme', 'acme:legacy', 'start', []]]);
  // A 0.38 deck with a theme the validator cannot read hears nothing of it (it is not told "until 0.37" on every run).
  assert.deepEqual(validate(deck([matrixSlide()], { design: { theme: 'acme:legacy' }, catalogs: external }), { catalogs: [gallery], only: ['opf/design-precedence'] }).findings, []);
  // A resolved theme, or a slide that sets its own position, is decided: nothing to report.
  assert.deepEqual(fixed(themed({ title: { position: 'top' } }, [matrixSlide({ design: { title: { position: 'top' } } })])).manual, []);
});

test("titleAlignment goes through the same keep step: a 0.37 deck center over a custom record's end is kept on the slide", () => {
  const custom = (design) => ({ name: 'Wide', regions: [{ name: 'title' }, { name: 'body' }], design });
  for (const record of [custom({ title: { align: 'end' } }), custom({ titleAlignment: 'end' })]) {
    const result = fixed(deck([{ layout: 'mine:wide', title: 'Revenue', list: ['North'] }, { title: 'No layout', list: ['a'] }], { design: { titleAlignment: 'center' }, catalogs: { mine: { layouts: { wide: record } } } }));
    assert.deepEqual(result.document.design, { title: { align: 'center' } });
    assert.deepEqual(result.document.slides[0].design, { title: { align: 'center' } });
    assert.equal(result.document.slides[1].design, undefined);
    const keep = result.applied.find((entry) => entry.fix === 'keep-design-keys');
    assert.equal(keep.changesDrawing, true);
    assert.equal(title(composeSlide(result.document.slides[0], { presentation: result.document, layout: result.document.catalogs.mine.layouts.wide, slideIndex: 0 })).alignment, 'center');
    stable(result);
  }
});

test('the validator: position under design.titleSlide.title names design.title.position, an unknown position gets no guessed value', () => {
  const findingAt = (design, prefix) => validate(deck([{ title: 'T', list: ['a'], design }])).findings.find((finding) => finding.path.startsWith(prefix));
  const titleSlide = findingAt({ titleSlide: { title: { position: 'start' } } }, '/slides/0/design/titleSlide/title');
  assert.match(titleSlide.message, /design\.title\.position/);
  assert.match(titleSlide.help, /beside the body \(start\), under it \(bottom\) or above it \(top\)/);
  assert.ok(!titleSlide.fixes.some((entry) => entry.safe), 'a move to design.title.position changes supporting slides, so it is not safe');
  for (const value of ['end', 'beside', 'middle']) {
    const unknown = findingAt({ title: { position: value } }, '/slides/0/design/title/position');
    assert.ok(unknown, value);
    assert.deepEqual(unknown.fixes ?? [], [], value);
    assert.match(`${unknown.message} ${unknown.help ?? ''}`, /top/);
    assert.match(`${unknown.message} ${unknown.help ?? ''}`, /start/);
  }
});

test('a long title under start follows the fit rules of any title: it shrinks to the floor, then overflows with opf/text-overflow', () => {
  const words = 'Our regional teams grew revenue in every market this year because we focused on the accounts that mattered most and the products customers kept asking for';
  const at = (title) => composeSlide({ title, list: ['North', 'South', 'East', 'West'], design: { title: { position: 'start' } } }, { slideIndex: 0 });
  const item = title(at(words));
  assert.equal(words.split(' ').length, 26);
  assert.equal(item.text.fontSize, 27, 'a 26-word title in the start column fits at 27 px (20.25 pt)');
  assert.equal(item.text.overflow, false);
  const long = Array(4).fill(words).join(' and ');
  const crowded = title(at(long));
  assert.equal(crowded.text.fontSize, 16, 'the floor: the minimum font size');
  assert.equal(crowded.text.overflow, true);
  const findings = validate(deck([{ title: long, list: ['North', 'South', 'East', 'West'], design: { title: { position: 'start' } } }]), { catalogs: [gallery] }).findings;
  assert.ok(findings.some((finding) => finding.ruleId === 'opf/text-overflow' && finding.path === '/slides/0/title'));
});

// OPF 0.38 (F5): design.tag.chip, a Chip (shape, fill, color, or "none") inside the tag's style object.
test('design.tag.chip: a chip around the tag text at its aligned side; the text moves in by the inset and the group grows by it', () => {
  const at = (design, extra = {}) => composeSlide({ tag: 'Quarterly review', title: 'Revenue grew', list: ['North', 'South'], design, ...extra }, { slideIndex: 0 });
  const plain = at({}), chipped = at({ tag: { chip: {} } });
  const tagOf = (result) => result.items.find((item) => item.field === 'tag');
  assert.equal(plain.tagChip, undefined);
  const chip = chipped.tagChip, tag = tagOf(chipped), size = tag.text.fontSize, inset = { x: TAG_CHIP_INSET.x * size, y: TAG_CHIP_INSET.y * size };
  assert.deepEqual([chip.path, chip.shape], ['slides.0.tag', 'roundRect']);
  assert.ok(chip.outline.startsWith('M'));
  // The chip's start edge is where the plain tag's text started; its text moves in by the inset.
  assert.ok(Math.abs(chip.box.x - tagOf(plain).box.x) < 0.01);
  assert.ok(Math.abs(tag.box.x - (chip.box.x + inset.x)) < 0.01);
  assert.ok(Math.abs(chip.box.width - (tag.text.sourceLines[0].width + 2 * inset.x)) < 0.02);
  assert.ok(Math.abs(chip.box.y + inset.y - tag.box.y) < 0.02 && Math.abs(chip.box.height - (tag.box.height + 2 * inset.y)) < 0.02);
  // The title moves down by the two insets.
  assert.ok(Math.abs(title(chipped).box.y - title(plain).box.y - 2 * inset.y) < 0.02);
  // Centered tag: the chip is centered on the text; right to left: at the right edge.
  const centered = at({ tag: { chip: { shape: 'rectangle' } }, title: { align: 'center' } });
  assert.ok(Math.abs(centered.tagChip.box.x + centered.tagChip.box.width / 2 - (tagOf(centered).box.x + tagOf(centered).box.width / 2)) < 0.02);
  assert.equal(centered.tagChip.shape, 'rect');
  const rtl = composeSlide({ tag: 'סקירה רבעונית', title: 'ההכנסות גדלו', list: ['צפון'], design: { tag: { chip: {} } } }, { slideIndex: 0, presentation: { language: 'he' } });
  assert.ok(Math.abs(rtl.tagChip.box.x + rtl.tagChip.box.width - (tagOf(rtl).box.x + tagOf(rtl).box.width + inset.x)) < 0.05);
  // No tag, no chip; the author's fill and color pass through for the engines.
  assert.equal(at({ tag: { chip: {} } }, { tag: undefined }).tagChip, undefined);
  assert.deepEqual([at({ tag: { chip: { fill: 'light2', color: 'accent2' } } }).tagChip.fill, at({ tag: { chip: { fill: 'light2', color: 'accent2' } } }).tagChip.color], ['light2', 'accent2']);
});

test('design.tag.chip resolves on the one cascade, and the schema takes a Chip only', () => {
  const record = { id: 'l', regions: [{ name: 'title' }, { name: 'body', accepts: ['list'] }], design: { tag: { chip: { shape: 'rectangle' } } } };
  const hints = (slide, presentation = {}) => resolveDesignHints({ slide, layout: record, presentation: { design: presentation } });
  assert.deepEqual(hints({}, { tag: { chip: {} } }).tag.chip, { shape: 'rectangle' });
  assert.deepEqual(hints({ design: { tag: { chip: { fill: 'accent2' } } } }).tag.chip, { shape: 'rectangle', fill: 'accent2' }, 'A7: field by field, the record\'s shape under the slide\'s fill');
  assert.equal(hints({ design: { tag: { chip: { shape: 'blob' } } } }).tag.chip.shape, 'rectangle', 'an unknown preset is skipped');
  const report = (chip) => validate(deck([{ tag: 'Q3', title: 'T', list: ['a'], design: { tag: { chip } } }]));
  assert.equal(report({}).schemaValid, true);
  assert.equal(report({ shape: 'flowChartTerminator', fill: 'accent1', color: "light1" }).schemaValid, true);
  for (const chip of [{ size: 40 }, { shape: 'none' }]) assert.equal(report(chip).schemaValid, false, JSON.stringify(chip));
  // A4 (OPF 0.38): one Chip for the tag, a list number and an icon; "none" switches the tag's chip off.
  assert.equal(report('none').schemaValid, true);
  assert.equal(composeSlide({ tag: 'Q3', title: 'T', list: ['a'], design: { tag: { chip: 'none' } } }, { slideIndex: 0 }).tagChip, undefined);
  assert.equal(hints({ design: { tag: { chip: 'none' } } }).tag.chip, 'none');
});

test('A4: numbering[].chip and an icon chip take the same Chip; "none" draws no number chip', () => {
  const numbered = (chip) => deck([{ title: 'Steps', list: ['Plan', 'Write'], numbering: { chip } }]);
  for (const chip of [{}, 'none', { shape: 'roundedRectangle', fill: 'accent1', color: 'light1' }]) assert.equal(validate(numbered(chip)).schemaValid, true, JSON.stringify(chip));
  for (const chip of [{ shape: 'none' }, { size: 40 }]) assert.equal(validate(numbered(chip)).schemaValid, false, JSON.stringify(chip));
  const entries = (chip) => composeSlide({ title: 'Steps', list: ['Plan', 'Write'], numbering: { chip } }, { slideIndex: 0 }).items.find((item) => item.field === 'list').text.listEntries;
  assert.ok(entries({}).every((entry) => entry.numberChip));
  assert.ok(entries('none').every((entry) => !entry.numberChip));
  assert.equal(validate(deck([{ title: 'T', list: [{ text: 'a', icon: { name: 'lucide:zap', chip: { shape: 'none' } } }] }])).schemaValid, false, 'the shape is a preset; "none" is the chip itself');
});

// The lead's gating (release operator, 2026-12-16, vetoable; Fable review of opf#1690): validation always reports a deck or theme value
// a layout record now overrides; `fix` writes it on the slides only for a deck written for 0.37 (writtenFor, or a key only 0.37 wrote).
const keepFix = (document, options = {}) => fix(document, { catalogs: [gallery], writtenFor: '0.37', ...options });
const slideOn = (layout, extra = {}) => ({ layout, title: 'Revenue', list: ['North', 'South', 'East'], ...extra });

test('writtenFor 0.37 keeps a deck value on the slides whose record now beats it; a 0.38 deck is only told', () => {
  // align (FR-17's name for contentAlignment): metrics centers, numbers and metrics-beside start.
  const aligned = keepFix(deck([slideOn('metrics'), slideOn('numbers'), slideOn('metrics-beside'), slideOn('text')], { design: { align: 'start' } }));
  assert.deepEqual(aligned.document.slides.map((slide) => slide.design), [{ align: 'start' }, undefined, undefined, undefined]);
  const centered = keepFix(deck([slideOn('metrics'), slideOn('numbers'), slideOn('metrics-beside')], { design: { align: 'center' } }));
  assert.deepEqual(centered.document.slides.map((slide) => slide.design), [undefined, { align: 'center' }, { align: 'center' }]);
  assert.deepEqual(centered.applied.map((entry) => [entry.ruleId, entry.path, entry.changesDrawing]), [['opf/design-precedence', '/slides/1/design/align', true], ['opf/design-precedence', '/slides/2/design/align', true]]);
  assert.deepEqual(keepFix(centered.document).applied, []);
  // image.fit: image-beside sets contain, so a deck contain needs nothing and a deck cover is kept.
  const picture = (fit) => keepFix(deck([slideOn('image-beside', { list: undefined, image: 'data:image/png;base64,AAAA' })], { design: { image: { fit: fit } } }));
  assert.equal(picture('contain').document.slides[0].design, undefined);
  assert.deepEqual(picture('cover').document.slides[0].design, { image: { fit: 'cover' } });
  // listBullet over pillars and faq (the records' own none).
  const bullets = keepFix(deck([slideOn('pillars'), slideOn('faq')], { design: { list: { bullet: 'character' } } }));
  assert.deepEqual(bullets.document.slides.map((slide) => slide.design), [{ list: { bullet: 'character' } }, { list: { bullet: 'character' } }]);
  // surface over scorecard (a record's own card) and listStyle over list-beside (rows).
  const boxes = keepFix(deck([slideOn('scorecard'), slideOn('list-beside')], { design: { surface: 'none', list: { style: 'stack' } } }));
  assert.deepEqual(boxes.document.slides.map((slide) => slide.design), [{ surface: 'none' }, { list: { style: 'stack' } }]);
  // A 0.37 deck's contentBox (a 0.37 key, so plain fix keeps it) is kept as the surface it became, and the deck's key is renamed.
  const old = fix(deck([slideOn('scorecard')], { design: { contentBox: false } }), { catalogs: [gallery], maxRounds: 3 }).document;
  assert.deepEqual([old.design, old.slides[0].design], [{ surface: 'none' }, { surface: 'none' }]);
  // A slide's own value is kept; a slide with a design gets the key added beside its own.
  const own = keepFix(deck([slideOn('numbers', { design: { align: 'end' } }), slideOn('numbers', { design: { surface: 'card' } })], { design: { align: 'center' } }));
  assert.deepEqual(own.document.slides.map((slide) => slide.design), [{ align: 'end' }, { surface: 'card', align: 'center' }]);
  // An embedded theme's value beat the record in 0.37; the deck's beat the theme.
  const themedDeck = (design) => deck([slideOn('scorecard')], { design: { theme: 'custom:legacy', ...design }, catalogs: { custom: { themes: { legacy: { name: 'Legacy', design: { surface: 'none' } } } } } });
  assert.deepEqual(keepFix(themedDeck({})).document.slides[0].design, { surface: 'none' });
  assert.equal(keepFix(themedDeck({ surface: 'card' })).document.slides[0].design, undefined);
  // A 0.38 deck (no 0.37 key, no writtenFor, or writtenFor 0.38): untouched, and told once per key and value.
  const plain = deck([slideOn('numbers'), slideOn('metrics-beside')], { design: { align: 'center' } });
  for (const options of [{}, { writtenFor: '0.38' }]) assert.deepEqual(fix(plain, { catalogs: [gallery], ...options }).document, plain);
  // One info finding per deck key and record, listing its slides: two records here, so two.
  const findings = validate(plain, { catalogs: [gallery], only: ['opf/design-precedence'] }).findings;
  assert.equal(findings.length, 2);
  assert.deepEqual(findings.map((entry) => [entry.path, entry.severity]), [['/design/align', 'info'], ['/design/align', 'info']]);
  assert.equal(findings[0].message, "Layout `numbers` sets its own design.align (\"start\"), so the deck's design.align \"center\" does not reach slide 1. Write design.align on the slide to change it there.");
  assert.match(findings[0].help, /opf fix --written-for 0\.37/);
  assert.doesNotMatch(findings[0].message, /until/);
  assert.deepEqual(findings.map((finding) => finding.fixes.map((entry) => [entry.id, entry.safe, entry.changesDrawing, entry.patch])), [[['keep-design-keys', false, true, [{ op: 'add', path: '/slides/0/design', value: { align: 'center' } }]]], [['keep-design-keys', false, true, [{ op: 'add', path: '/slides/1/design', value: { align: 'center' } }]]]]);
  // A key only 0.37 wrote opens the gate without the flag.
  const marked = fix(deck([slideOn('numbers')], { design: { align: 'center', titleAlignment: 'center' } }), { catalogs: [gallery] });
  assert.deepEqual(marked.document.slides[0].design, { align: 'center' });
  assert.deepEqual(marked.document.design.title, { align: 'center' });
  stable(marked);
  assert.throws(() => fix(plain, { writtenFor: 'v1' }), /writtenFor must be an OPF version/);
});

test("the markers are an explicit list: a 0.38 cell verticalAlign (FR-15) or another renamed key's name never opens the gate", () => {
  const table = { table: { rows: [[{ text: 'a', style: { verticalAlign: 'middle' } }]] } };
  const shadowed = (slide) => deck([slideOn('numbers'), slide], { design: { align: 'center' } });
  for (const slide of [{ title: 'Table', blocks: [table] }, { title: 'Line', chart: { type: 'bar', line: ['x'] } }]) {
    const result = fix(shadowed(slide), { catalogs: [gallery] });
    assert.equal(result.document.slides[0].design, undefined, JSON.stringify(slide));
    assert.ok(!result.applied.some((entry) => entry.fix === 'keep-design-keys'));
  }
  for (const design of [{ titleAlignment: 'start' }, { titlePosition: 'top' }, { displayTitle: {} }, { titleSize: 40 }, { titleRule: 'below' }, { tag: { tracking: 0.1 } }, { contentAlignment: 'start' }]) {
    const result = fix(deck([slideOn('numbers'), { title: 'Marker', list: ['a'], design }], { design: { align: 'center' } }), { catalogs: [gallery] });
    assert.deepEqual(result.document.slides[0].design, { align: 'center' }, JSON.stringify(design));
  }
  // FR-14's 0.37 keys: a design's contentBox and a block's emphasis.
  for (const slide of [{ title: 'Marker', list: ['a'], design: { contentBox: true } }, { title: 'Marker', blocks: [{ text: 'a', emphasis: true }] }]) {
    const result = fix(deck([slideOn('numbers'), slide], { design: { align: 'center' } }), { catalogs: [gallery], maxRounds: 3 });
    assert.deepEqual(result.document.slides[0].design, { align: 'center' }, JSON.stringify(slide));
  }
});

// Fable's sweep (opf#1690 final review): one deck value of one key, on every gallery layout. In 0.37 the deck beat every record, so the
// value each slide drew was the deck's; after `fix` (writtenFor 0.37, or a 0.37 key) the 0.38 order gives each slide the same value.
test("Fable's sweep: every deck value of every shared key keeps its 0.37 effect on every gallery layout after the fix", () => {
  const VALUES = {
    align: ['start', 'center', 'end'], surface: ['card', 'none'], imageFit: ['cover', 'contain', 'stretch', 'auto'],
    listBullet: ['character', 'image', 'none'], listStyle: ['stack', 'rows'], mirror: [true, false],
    'title.align': ['start', 'center', 'end'], 'title.position': ['top', 'start'],
  };
  // The 0.37 spelling of a key: the flat title keys, contentBox for surface (FR-14) and contentAlignment for align (FR-17).
  const FLAT = { 'title.align': 'titleAlignment', 'title.position': 'titlePosition', surface: 'contentBox', align: 'contentAlignment' };
  const OLD_VALUE = { surface: (value) => value === 'card' };
  const ids = Object.keys(gallery.layouts);
  assert.ok(ids.length >= 40, String(ids.length));
  const read = (hints, key) => key.includes('.') ? hints[key.split('.')[0]]?.[key.split('.')[1]] : hints[key];
  let cases = 0;
  for (const [key, values] of Object.entries(VALUES)) for (const value of values) for (const variant of ['writtenFor', 'marker']) {
    // Cleanup B: a design writes imageFit at image.fit, listBullet at list.bullet and listStyle at list.style.
    const path = { imageFit: 'image.fit', listBullet: 'list.bullet', listStyle: 'list.style' }[key] ?? key;
    const nested = path.includes('.') ? { [path.split('.')[0]]: { [path.split('.')[1]]: value } } : { [path]: value };
    // The marker variant writes the 0.37 deck: a flat title key, contentBox or contentAlignment, or a plain key beside a slide that still carries one of its own.
    const design = variant === 'marker' && FLAT[key] ? { [FLAT[key]]: OLD_VALUE[key] ? OLD_VALUE[key](value) : value } : nested;
    const marker = variant === 'marker' && !FLAT[key] ? [{ title: 'Marker', list: ['a'], design: { titleAlignment: 'start' } }] : [];
    const before = deck([...ids.map((id) => ({ layout: id, title: 'Sweep' })), ...marker], { design });
    const result = fix(before, { catalogs: [gallery], maxRounds: 3, ...(variant === 'writtenFor' ? { writtenFor: '0.37' } : {}) });
    const after = result.document;
    ids.forEach((id, index) => {
      const record = gallery.layouts[id];
      const hints = resolveDesignHints({ slide: after.slides[index], layout: record, presentation: { design: after.design }, slideIndex: index, type: layoutType(record) });
      assert.deepEqual(read(hints, key), value, `${variant} ${key} ${JSON.stringify(value)} on ${id}`);
      cases += variant === 'writtenFor' ? 1 : 0;
    });
  }
  assert.equal(cases, 21 * ids.length);
});

test('TitleSlideTitleStyle keeps the keys of TitleStyle apart from position, width and hidden, which place the heading group', () => {
  const schema = JSON.parse(readFileSync(new URL('../../../spec/schemas/opf.schema.json', import.meta.url), 'utf8'));
  const keys = (name) => Object.keys(schema.$defs[name].properties).sort();
  assert.deepEqual(keys('TitleSlideTitleStyle'), keys('TitleStyle').filter((key) => !['position', 'width', 'hidden'].includes(key)));
});

// The four gallery layouts that carried contentBox: false since RR-20 (surface: "none" after FR-14) set no surface now. In the single
// order a record's value would block the deck, so the records drop it: a deck's design.surface "card" reaches their body blocks, as the
// deck's contentBox: true did in 0.37, and with no surface anywhere they draw without cards, as before.
test('comparison, process, faq and dashboard take the deck\'s cards and draw none without them', () => {
  const slides = {
    comparison: { title: 'Rent or buy the new tooling', blocks: [{ region: 'first', text: 'Renting costs less this year and keeps the old process as a fallback.' }, { region: 'second', text: 'Buying pays back in three years and ends the yearly renewals.' }] },
    process: { title: 'How a request moves', blocks: [{ text: 'Intake' }, { text: 'Review' }, { text: 'Approval' }, { text: 'Delivery' }] },
    faq: { title: 'Common questions', blocks: [{ text: 'Who owns the pilot? The operations team, for two quarters.' }, { text: 'What does it cost? Less than the current contract in year one.' }, { text: 'When do we decide? At the third-quarter review.' }, { text: 'Who is affected? Only the two pilot offices.' }] },
    dashboard: { title: 'Quarter at a glance', blocks: [{ region: 'lead', metric: { value: '42', label: 'New accounts' } }, { region: 'lead', metric: { value: '7%', label: 'Churn' } }, { region: 'body', table: { columns: ['Region', 'Sales'], rows: [['North', '120'], ['South', '95']] } }] },
  };
  for (const [id, slide] of Object.entries(slides)) {
    assert.equal(gallery.layouts[id].design?.surface, undefined, id);
    const cards = (presentation) => compose({ layout: id, ...slide }, { presentation }).items.filter((item) => item.path.startsWith('slides.0.blocks.')).map((item) => Boolean(item.frameBox));
    const carded = cards({ design: { surface: 'card' } });
    assert.equal(carded.length, slide.blocks.length, id);
    assert.ok(carded.every(Boolean), `${id}: every body block is on a card`);
    assert.ok(!cards({}).some(Boolean), `${id}: no cards without a surface`);
  }
});

test('A6 (OPF 0.38): a title rule\'s gap is in reference pixels, scaled to the slide; above 144 is refused', () => {
  // The space between the rule's foot and the title's box.
  const spaceAt = (gap) => { const result = composeSlide({ title: 'Revenue grew in every region', list: ['North'], design: { title: { rule: { position: 'above', gap } } } }, { slideIndex: 0 }); return title(result).box.y - (result.titleRule.box.y + result.titleRule.box.height); };
  assert.ok(Math.abs(spaceAt(36) - spaceAt(0) - 36) < 0.01, `36 reference px at 720: ${spaceAt(36) - spaceAt(0)}`);
  const report = (gap) => validate(deck([{ title: 'T', list: ['a'], design: { title: { rule: { position: 'below', gap } } } }]));
  assert.equal(report(144).schemaValid, true);
  assert.equal(report(145).schemaValid, false);
});

test('A7 (OPF 0.38): a title rule and the tag chip merge field by field over slide, layout record, deck and theme', () => {
  const record = { id: 'l', regions: [{ name: 'title' }, { name: 'body', accepts: ['list'] }], design: { title: { rule: { length: 'full', color: 'accent4' } }, tag: { chip: { shape: 'rectangle', color: 'accent3' } } } };
  const hints = (slide, presentation, theme = {}) => resolveDesignHints({ slide: { design: slide }, layout: record, presentation: { design: presentation }, theme: { design: theme } });
  // The rule: the slide's width, the deck's short form (its position), the theme's gap; the record's fields are defaults, read last.
  const rule = hints({ title: { rule: { width: 3 } } }, { title: { rule: 'below' } }, { title: { rule: { position: 'above', gap: 12, color: 'accent2' } } }).title.rule;
  assert.deepEqual(rule, { width: 3, position: 'below', gap: 12, color: 'accent2', length: 'full' });
  // "none" switches it off; a nearer level draws one again only by setting its position.
  assert.equal(hints({ title: { rule: { color: 'accent1' } } }, { title: { rule: 'none' } }).title.rule, 'none');
  assert.deepEqual(hints({ title: { rule: { position: 'above' } } }, { title: { rule: 'none' } }).title.rule, { position: 'above' });
  // A rule no level positions draws nothing; its object form needs no position.
  assert.equal(normalizeTitleRule(resolveDesignHints({ slide: { design: { title: { rule: { color: 'accent1' } } } } }).title.rule), undefined);
  assert.equal(validate(deck([{ title: 'T', list: ['a'], design: { title: { rule: { color: 'accent1' } } } }])).schemaValid, true);
  assert.equal(validate(deck([{ title: 'T', list: ['a'], design: { title: { rule: {} } } }])).schemaValid, false);
  // The tag chip: the slide's fill, the record's shape and color over the deck's, the theme's fill unused.
  const chip = hints({ tag: { chip: { fill: 'light2' } } }, { tag: { chip: { shape: 'ellipse', color: 'dark1' } } }, { tag: { chip: { fill: 'accent6' } } }).tag.chip;
  assert.deepEqual(chip, { shape: 'rectangle', fill: 'light2', color: 'accent3' });
  assert.equal(resolveDesignHints({ slide: { design: { tag: { chip: { fill: 'light2' } } } }, presentation: { design: { tag: { chip: 'none' } } } }).tag.chip, 'none', 'a fill does not draw a chip the deck switched off');
  assert.deepEqual(resolveDesignHints({ slide: { design: { tag: { chip: { shape: 'rectangle' } } } }, presentation: { design: { tag: { chip: 'none' } } } }).tag.chip, { shape: 'rectangle' });
  // The composed slide draws the merged rule: the deck's position with the slide's color.
  const composed = composeSlide({ title: 'Revenue grew', list: ['North'], design: { title: { rule: { color: 'accent3' } } } }, { slideIndex: 0, presentation: { design: { title: { rule: 'above' } } } });
  assert.deepEqual([composed.titleRule.position, composed.titleRule.color], ['above', 'accent3']);
});
