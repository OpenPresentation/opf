// OPF 0.38 title keys (prototype): the title's settings are one object, design.title, with design.displayTitle for an opener's title
// (the opener layouts cover, cover-split, section, section-picture, closing and statement, and any slide without body content) and
// design.subtitle for the subtitle. Each resolves per field over the slide, the layout record, the deck and the theme, nearest first;
// on an opener design.displayTitle comes before design.title on each level. The flat keys titleAlignment, titlePosition, titleSize and
// titleRule, and the title region's boolean rule, are gone: `opf fix` moves them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide, resolveDesignHints, OPENER_LAYOUTS } from '../dist/composition.js';
import { fix, renameRecordKeys, validate } from '../dist/index.js';

const title = (result) => result.items.find((item) => item.field === 'title');
const subtitle = (result) => result.items.find((item) => item.field === 'subtitle');
const list = { items: ['North grew twelve percent this year', 'South grew nine percent this year', 'East held its share all year'] };
const deck = (slides, extra = {}) => ({ name: 'Title keys', language: 'en-US', ...extra, slides });
const layout = (id, design) => ({ ...gallery.layouts[id], design: { ...gallery.layouts[id].design, ...design } });

test('the opener layouts are the six gallery openers', () => {
  assert.deepEqual([...OPENER_LAYOUTS], ['cover', 'cover-split', 'section', 'section-picture', 'closing', 'statement']);
});

test('design.title resolves per field: the slide, then the layout record, then the deck, then the theme', () => {
  const at = (options) => resolveDesignHints({ slideIndex: 0, ...options });
  const theme = { design: { title: { align: 'end', color: 'accent2', fontWeight: 600 } } };
  const presentation = { design: { title: { align: 'center', fontWeight: 300 } } };
  const record = { id: 'text', design: { title: { align: 'start' } } };
  // The theme alone.
  assert.deepEqual(at({ theme }).title, { align: 'end', color: 'accent2', fontWeight: 600 });
  // The deck over the theme, per field.
  const deckOver = at({ theme, presentation });
  assert.deepEqual(deckOver.title, { align: 'center', color: 'accent2', fontWeight: 300 });
  assert.deepEqual([deckOver.sources['title.align'], deckOver.sources['title.color']], ['deck', 'theme']);
  // The layout record over the deck (the style objects only; contentAlignment keeps deck over layout).
  const layoutOver = at({ theme, presentation, layout: record });
  assert.equal(layoutOver.title.align, 'start');
  assert.equal(layoutOver.sources['title.align'], 'layout');
  assert.equal(layoutOver.title.fontWeight, 300);
  // The slide over everything.
  const slideOver = at({ theme, presentation, layout: record, slide: { design: { title: { align: 'end' } } } });
  assert.equal(slideOver.title.align, 'end');
  assert.equal(slideOver.paths['title.align'], 'slides.0.design.title.align');
});

test('on an opener design.displayTitle comes first on each level, and each field it leaves out falls back to design.title', () => {
  const presentation = { design: { title: { align: 'start', fontSize: 32, color: 'text1' }, displayTitle: { fontSize: 60 } } };
  const opener = resolveDesignHints({ presentation, slideIndex: 0, layout: { id: 'cover' } });
  assert.equal(opener.opener, true);
  assert.deepEqual(opener.title, { align: 'start', fontSize: 60, color: 'text1' });
  assert.equal(opener.paths['title.fontSize'], 'design.displayTitle.fontSize');
  // A supporting slide ignores design.displayTitle.
  const supporting = resolveDesignHints({ presentation, slideIndex: 0, layout: { id: 'text' } });
  assert.equal(supporting.opener, undefined);
  assert.equal(supporting.title.fontSize, 32);
  // Level-major: a slide's own design.title beats the deck's design.displayTitle on an opener.
  const own = resolveDesignHints({ presentation, slideIndex: 0, layout: { id: 'cover' }, slide: { design: { title: { fontSize: 40 } } } });
  assert.equal(own.title.fontSize, 40);
});

test('a slide without body content is an opener on any layout', () => {
  const presentation = { design: { displayTitle: { align: 'center' } } };
  const bare = title(composeSlide({ title: 'Revenue grew in every region' }, { presentation, slideIndex: 0 }));
  const withBody = title(composeSlide({ title: 'Revenue grew in every region', blocks: [list] }, { presentation, slideIndex: 0 }));
  assert.equal(bare.alignment, 'center');
  assert.equal(withBody.alignment, 'left');
});

test('design.displayTitle.fontSize sizes every opener title and leaves the supporting slides alone', () => {
  const presentation = { design: { displayTitle: { fontSize: 60 } } };
  for (const id of OPENER_LAYOUTS) {
    const item = title(composeSlide({ layout: id, title: 'Revenue grew in every region' }, { layout: gallery.layouts[id], presentation, slideIndex: 0 }));
    assert.equal(item.requestedSize?.size, 60, id);
  }
  for (const id of ['text', 'two-column', 'chart']) {
    const item = title(composeSlide({ layout: id, title: 'Revenue grew in every region', blocks: [list] }, { layout: gallery.layouts[id], presentation, slideIndex: 0 }));
    assert.equal(item.requestedSize, undefined, id);
  }
});

test('a layout record and a slide override a field: the record beats the deck, the slide beats the record', () => {
  const presentation = { design: { displayTitle: { align: 'center' } } };
  const record = layout('section', { displayTitle: { align: 'end', rule: 'above' } });
  const fromRecord = title(composeSlide({ layout: 'section', title: 'Part two' }, { layout: record, presentation, slideIndex: 0 }));
  assert.equal(fromRecord.alignment, 'right');
  const fromSlide = title(composeSlide({ layout: 'section', title: 'Part two', design: { displayTitle: { align: 'start' } } }, { layout: record, presentation, slideIndex: 0 }));
  assert.equal(fromSlide.alignment, 'left');
});

test('the title rule: above or below, its width, thickness, color and gap; a layout record\'s rule keeps LH-130\'s guard', () => {
  const above = composeSlide({ title: 'Revenue grew in every region', blocks: [list], design: { title: { rule: 'above' } } });
  assert.equal(above.titleRule.position, 'above');
  assert.ok(above.titleRule.box.y + above.titleRule.box.height <= title(above).box.y + 0.5);
  const below = composeSlide({ title: 'Revenue grew in every region', blocks: [list], design: { title: { rule: { position: 'below', width: 'full', thickness: 2, color: 'accent2' } } } });
  const item = title(below);
  assert.equal(below.titleRule.position, 'below');
  assert.equal(below.titleRule.color, 'accent2');
  assert.ok(below.titleRule.box.y >= item.box.y + item.box.height - 0.5);
  assert.ok(Math.abs(below.titleRule.box.width - item.box.width) < 1, `${below.titleRule.box.width} vs ${item.box.width}`);
  assert.ok(Math.abs(below.titleRule.box.height - 2) < 0.01);
  // The body starts under the rule.
  for (const block of below.items.filter((entry) => !['title', 'subtitle', 'tag'].includes(entry.field))) assert.ok(block.box.y >= below.titleRule.box.y + below.titleRule.box.height, block.path);
  // A tag takes the place of a rule above; "none" turns a rule off.
  assert.equal(composeSlide({ tag: 'Q3', title: 'Revenue', blocks: [list], design: { title: { rule: 'above' } } }).titleRule, undefined);
  assert.equal(composeSlide({ layout: 'section', title: 'Part two', design: { displayTitle: { rule: 'none' } } }, { layout: gallery.layouts.section }).titleRule, undefined);
  // The gallery's section draws its rule from its record (design.displayTitle.rule "above"); on numbers (design.title.rule) too.
  assert.ok(composeSlide({ layout: 'section', title: 'Part two' }, { layout: gallery.layouts.section }).titleRule);
});

test('design.subtitle: its own alignment and rule', () => {
  const result = composeSlide({ title: 'Annual review', subtitle: 'What we shipped this year', blocks: [list], design: { subtitle: { align: 'end', rule: 'below' } } });
  assert.equal(subtitle(result).alignment, 'right');
  assert.equal(title(result).alignment, 'left');
  assert.equal(result.subtitleRule.position, 'below');
  assert.equal(result.subtitleRule.path, 'slides.0.subtitle');
});

test('the title\'s and subtitle\'s weight, capitals and letter spacing reach the composed text style', () => {
  const result = composeSlide({ title: 'Revenue grew', subtitle: 'In every region', blocks: [list], design: { title: { fontWeight: 300, caps: 'all', letterSpacing: 0.05 }, subtitle: { fontWeight: 700 } } });
  const style = title(result).textStyle;
  assert.equal(style.requestedWeight ?? style.fontWeight, 300);
  assert.equal(style.caps, true, JSON.stringify(style));
  assert.ok((style.tracking ?? style.letterSpacing) > 0, JSON.stringify(style));
  const sub = subtitle(result).textStyle;
  assert.equal(sub.requestedWeight ?? sub.fontWeight, 700);
});

test('the schema: the flat keys are gone, the style objects are closed', () => {
  const valid = (design) => validate(deck([{ title: 'T', items: ['a'], design }])).schemaValid;
  for (const key of ['titleAlignment', 'titlePosition', 'titleSize', 'titleRule']) assert.equal(valid({ [key]: 'start' }), false, key);
  assert.equal(valid({ title: { align: 'center', position: 'start', fontSize: 40, fontWeight: 600, color: 'accent1', letterSpacing: 0.02, caps: 'small', rule: { position: 'below', width: 80, thickness: 3, gap: 0.02 } } }), true);
  assert.equal(valid({ displayTitle: { fontSize: 'auto', align: 'end', rule: 'none' } }), true);
  assert.equal(valid({ subtitle: { align: 'center', fontSize: 20, rule: 'above' } }), true);
  assert.equal(valid({ subtitle: { position: 'start' } }), false);
  assert.equal(valid({ title: { align: 'left' } }), false);
  assert.equal(valid({ title: { rule: true } }), false);
});

test('opf fix moves every flat key into its object, and the title region\'s rule into the record\'s design.title.rule', () => {
  const before = deck([
    { title: 'Annual review', design: { titleSize: 'display' } },
    { title: 'Revenue', items: ['North', 'South'], design: { titleAlignment: 'center', titlePosition: 'start', titleSize: 40, contentAlignment: 'start' } },
  ], {
    design: { titleAlignment: 'start', titleRule: 'below' },
    catalogs: { custom: { layouts: { opener: { name: 'Opener', regions: [{ name: 'title', rule: true }, { name: 'body' }] } } } },
  });
  const result = fix(before);
  assert.deepEqual(result.document.design, { title: { align: 'start', rule: 'below' } });
  assert.deepEqual(result.document.slides[0].design, { displayTitle: { fontSize: 56.25 } });
  assert.deepEqual(result.document.slides[1].design, { title: { align: 'center', position: 'start', fontSize: 40 }, contentAlignment: 'start' });
  assert.deepEqual(result.document.catalogs.custom.layouts.opener, { name: 'Opener', regions: [{ name: 'title' }, { name: 'body' }], design: { title: { rule: 'above' } } });
  assert.ok(result.applied.every((entry) => entry.fix === 'move-to-title'), JSON.stringify(result.applied.map((entry) => entry.fix)));
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
});

test('a stale embedded copy of a gallery layout is replaced with the current record', () => {
  const old = structuredClone(gallery.layouts.cover);
  delete old.id; delete old.$schema;
  old.design = { titleAlignment: 'start', contentAlignment: 'start', variant: 'brand' };
  old.regions = old.regions.map((region) => region.name === 'title' ? { ...region, rule: true } : region);
  const result = fix(deck([{ layout: 'cover', title: 'Annual review' }], { catalogs: { default: { source: 'https://www.pptx.gallery', layouts: { cover: old } } } }), { catalogs: [gallery] });
  assert.deepEqual(result.document.catalogs.default.layouts.cover.design.displayTitle, { rule: 'above' });
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
});

test('renameRecordKeys moves the flat keys of a record a PowerPoint file stored before 0.38', () => {
  const stored = { design: { titleAlignment: 'center' }, slides: [{ title: 'T', design: { titlePosition: 'start' } }], catalogs: { custom: { layouts: { mine: { regions: [{ name: 'title', rule: true }] } } } } };
  assert.deepEqual(renameRecordKeys(stored), { design: { title: { align: 'center' } }, slides: [{ title: 'T', design: { title: { position: 'start' } } }], catalogs: { custom: { layouts: { mine: { regions: [{ name: 'title' }], design: { title: { rule: 'above' } } } } } } });
});

test("a layout record's titleAlignment start is removed, not moved: the deck's alignment still reaches its slides", () => {
  // Until 0.37 a layout record's design was the lowest level, so its "start" (the engine default) never beat the deck. From 0.38 a
  // record's design.title stands above the deck: moving "start" there would turn a centered deck's slides on that layout to start.
  const record = { name: 'Plain', design: { titleAlignment: 'start', contentAlignment: 'start' }, regions: [{ name: 'title' }, { name: 'body' }] };
  const centered = { titleAlignment: 'center' };
  const before = deck([{ layout: 'custom:plain', title: 'Revenue', items: ['North'] }], { design: centered, catalogs: { custom: { layouts: { plain: structuredClone(record), lead: { ...structuredClone(record), design: { titleAlignment: 'end' } } } } } });
  const result = fix(before);
  assert.deepEqual(result.document.catalogs.custom.layouts.plain.design, { contentAlignment: 'start' });
  assert.deepEqual(result.document.catalogs.custom.layouts.lead.design, { title: { align: 'end' } }, 'any other value moves');
  assert.deepEqual(result.document.design, { title: { align: 'center' } }, "a deck's start-or-other value always moves");
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
  const title = composeSlide(result.document.slides[0], { presentation: result.document }).items.find((item) => item.field === 'title');
  assert.equal(title.alignment, 'center', 'the deck still centers the title, as it did in 0.37');
  assert.deepEqual(renameRecordKeys({ catalogs: { default: { layouts: { cover: { design: { titleAlignment: 'start' }, regions: [{ name: 'title', rule: true }] } } } } }).catalogs.default.layouts.cover, { design: { title: { rule: 'above' } }, regions: [{ name: 'title' }] });
});
