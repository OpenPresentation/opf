// OPF 0.38 title keys (opf#1690): design.title and design.subtitle style every slide's title and subtitle; design.opener.{title, subtitle}
// styles an opener's (a slide whose layout record says opener: true) and wins there. Every design key and every field of a style object
// resolves on its own in one order: the slide, the layout record, the deck, the theme. design.title.fontSize never reaches an opener; the
// other fields flow (OPENER_FLOW_FIELDS). FR-18's title rule is a field of the style objects. The released flat keys titleAlignment and
// titlePosition, and the 0.37 title region's boolean rule, are gone: `opf fix` moves them, and running it twice changes nothing more.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide, isOpenerLayout, OPENER_FLOW_FIELDS, OPENER_OWN_FIELDS, resolveDesignHints, TAG_CHIP_INSET, TITLE_POSITIONS } from '../dist/composition.js';
import { fix, renameRecordKeys, validate } from '../dist/index.js';

const title = (result) => result.items.find((item) => item.field === 'title');
const subtitle = (result) => result.items.find((item) => item.field === 'subtitle');
const list = { items: ['North grew twelve percent this year', 'South grew nine percent this year', 'East held its share all year'] };
const deck = (slides, extra = {}) => ({ name: 'Title keys', language: 'en-US', ...extra, slides });
const layout = (id, design) => ({ ...gallery.layouts[id], design: { ...gallery.layouts[id].design, ...design } });
const OPENERS = ['cover', 'cover-split', 'section', 'section-picture', 'closing', 'statement'];
const compose = (slide, options = {}) => composeSlide(slide, { slideIndex: 0, ...(slide.layout && gallery.layouts[slide.layout] ? { layout: gallery.layouts[slide.layout] } : {}), ...options });

test('an opener is declared by its layout record: the six gallery openers say opener: true, every other gallery record does not', () => {
  const declared = Object.entries(gallery.layouts).filter(([, record]) => record.opener === true).map(([id]) => id).sort();
  assert.deepEqual(declared, [...OPENERS].sort());
  for (const id of OPENERS) assert.equal(isOpenerLayout(gallery.layouts[id]), true, id);
  // No name list: a record named cover that does not say it is no opener, and a custom record that says it is one.
  assert.equal(isOpenerLayout({ id: 'cover', regions: [{ name: 'title' }] }), false);
  assert.equal(isOpenerLayout({ id: 'lead', opener: true, regions: [{ name: 'title' }] }), true);
  assert.equal(isOpenerLayout('cover'), false);
});

test('a slide without body content on a supporting layout stays a supporting slide (no content test)', () => {
  const presentation = { design: { opener: { title: { fontSize: 72, align: 'center' } } } };
  for (const id of ['text', 'hero', 'quote']) {
    const result = compose({ layout: id, title: 'Questions?' }, { presentation });
    assert.equal(result.design.opener, undefined, id);
    assert.equal(title(result).requestedSize, undefined, id);
  }
  // No layout at all: a supporting slide too.
  assert.equal(compose({ title: 'Questions?' }, { presentation }).design.opener, undefined);
  // The cover with a list stays an opener.
  assert.equal(compose({ layout: 'cover', title: 'Annual review', items: ['One', 'Two'] }, { presentation }).design.opener, true);
});

test('a custom layout record with opener: true takes design.opener', () => {
  const lead = { ...structuredClone(gallery.layouts.section), id: 'lead', opener: true };
  const presentation = { design: { opener: { title: { fontSize: 66 } } } };
  assert.equal(title(composeSlide({ layout: 'custom:lead', title: 'Part two' }, { layout: lead, presentation, slideIndex: 0 })).requestedSize?.size, 66);
  const plain = { ...lead, opener: false };
  assert.equal(title(composeSlide({ layout: 'custom:lead', title: 'Part two' }, { layout: plain, presentation, slideIndex: 0 })).requestedSize, undefined);
});

test('no bleed: design.title.fontSize never reaches an opener; design.opener.title.fontSize sizes every opener and no supporting slide', () => {
  assert.deepEqual([...OPENER_OWN_FIELDS], ['fontSize']);
  const small = { design: { title: { fontSize: 28 } } };
  for (const id of OPENERS) assert.equal(title(compose({ layout: id, title: 'Revenue grew in every region' }, { presentation: small })).requestedSize, undefined, id);
  assert.equal(title(compose({ layout: 'text', title: 'Revenue grew', blocks: [list] }, { presentation: small })).requestedSize?.size, 28);
  const large = { design: { title: { fontSize: 28 }, opener: { title: { fontSize: 72 } } } };
  for (const id of OPENERS) assert.equal(title(compose({ layout: id, title: 'Revenue grew in every region' }, { presentation: large })).requestedSize?.size, 72, id);
  for (const id of ['text', 'two-column', 'chart']) assert.equal(title(compose({ layout: id, title: 'Revenue grew in every region', blocks: [list] }, { presentation: large })).requestedSize?.size, 28, id);
  // Not even from a nearer level: a slide's own design.title.fontSize does not size its opener title.
  assert.equal(title(compose({ layout: 'cover', title: 'Annual review', design: { title: { fontSize: 30 } } })).requestedSize, undefined);
});

test('the subtitle: design.opener.subtitle on openers, design.subtitle elsewhere, and its size does not bleed either', () => {
  const presentation = { design: { subtitle: { fontSize: 18 }, opener: { subtitle: { fontSize: 28 } } } };
  assert.equal(subtitle(compose({ layout: 'cover', title: 'Annual review', subtitle: 'What we shipped' }, { presentation })).requestedSize?.size, 28);
  assert.equal(subtitle(compose({ layout: 'text', title: 'Revenue', subtitle: 'By region', blocks: [list] }, { presentation })).requestedSize?.size, 18);
  assert.equal(subtitle(compose({ layout: 'cover', title: 'Annual review', subtitle: 'What we shipped' }, { presentation: { design: { subtitle: { fontSize: 18 } } } })).requestedSize, undefined);
});

test('every other field flows from design.title (design.subtitle) to an opener unless design.opener sets it', () => {
  assert.deepEqual([...OPENER_FLOW_FIELDS], ['fontWeight', 'color', 'letterSpacing', 'caps', 'align', 'rule']);
  const values = { fontWeight: 300, color: 'accent2', letterSpacing: 0.04, caps: 'small', align: 'center', rule: 'below' };
  const others = { fontWeight: 600, color: 'accent3', letterSpacing: -0.02, caps: 'all', align: 'end', rule: 'none' };
  const opener = { opener: true, regions: [{ name: 'title' }] };
  for (const field of OPENER_FLOW_FIELDS) {
    const flows = resolveDesignHints({ presentation: { design: { title: { [field]: values[field] }, subtitle: { [field]: values[field] } } }, layout: opener, slideIndex: 0 });
    assert.equal(flows.title[field], values[field], `title.${field} flows`);
    assert.equal(flows.subtitle[field], values[field], `subtitle.${field} flows`);
    const own = resolveDesignHints({ presentation: { design: { title: { [field]: values[field] }, subtitle: { [field]: values[field] }, opener: { title: { [field]: others[field] }, subtitle: { [field]: others[field] } } } }, layout: opener, slideIndex: 0 });
    assert.equal(own.title[field], others[field], `opener.title.${field} wins`);
    assert.equal(own.subtitle[field], others[field], `opener.subtitle.${field} wins`);
    assert.equal(own.paths[`title.${field}`], `design.opener.title.${field}`);
  }
  // position is design.title's alone; on an opener it still comes from design.title.
  assert.equal(resolveDesignHints({ presentation: { design: { title: { position: 'start' } } }, layout: opener }).title.position, 'start');
});

test('one cascade per field: the slide, the layout record, the deck, the theme', () => {
  const at = (options) => resolveDesignHints({ slideIndex: 0, ...options });
  const theme = { design: { title: { align: 'end', color: 'accent2', fontWeight: 600 }, contentBox: true } };
  const presentation = { design: { title: { align: 'center', fontWeight: 300 }, contentBox: false, imageFit: 'contain' } };
  const record = { id: 'mine', design: { title: { align: 'start' }, contentBox: true } };
  assert.deepEqual(at({ theme }).title, { align: 'end', color: 'accent2', fontWeight: 600 });
  const deckOver = at({ theme, presentation });
  assert.deepEqual(deckOver.title, { align: 'center', color: 'accent2', fontWeight: 300 });
  assert.equal(deckOver.contentBox, false);
  // The record sets one field of title and one plain key; the deck and the theme still answer the fields the record leaves out.
  const recordOver = at({ theme, presentation, layout: record });
  assert.deepEqual(recordOver.title, { align: 'start', color: 'accent2', fontWeight: 300 });
  assert.deepEqual([recordOver.sources['title.align'], recordOver.sources['title.fontWeight'], recordOver.sources['title.color']], ['layout', 'deck', 'theme']);
  assert.equal(recordOver.contentBox, true);
  assert.equal(recordOver.sources.contentBox, 'layout');
  assert.equal(recordOver.imageFit, 'contain');
  const slideOver = at({ theme, presentation, layout: record, slide: { design: { title: { align: 'end' }, contentBox: false } } });
  assert.equal(slideOver.title.align, 'end');
  assert.equal(slideOver.paths['title.align'], 'slides.0.design.title.align');
  assert.equal(slideOver.contentBox, false);
  // On an opener the levels keep their order: a slide's design.title field beats a deck's design.opener.title field.
  const own = at({ presentation: { design: { opener: { title: { color: 'accent4' } } } }, layout: { opener: true, regions: [] }, slide: { design: { title: { color: 'accent5' } } } });
  assert.equal(own.title.color, 'accent5');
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
  assert.deepEqual([...TITLE_POSITIONS], ['top', 'start']);
});

test("the title rule: above or below, its width, thickness, color and gap; a layout record's rule keeps LH-130's guard", () => {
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
  for (const block of below.items.filter((entry) => !['title', 'subtitle', 'tag'].includes(entry.field))) assert.ok(block.box.y >= below.titleRule.box.y + below.titleRule.box.height, block.path);
  // A tag takes the place of a rule above; "none" turns a record's rule off, from design.title or design.opener.title.
  assert.equal(composeSlide({ tag: 'Q3', title: 'Revenue', blocks: [list], design: { title: { rule: 'above' } } }).titleRule, undefined);
  assert.equal(compose({ layout: 'section', title: 'Part two', design: { opener: { title: { rule: 'none' } } } }).titleRule, undefined);
  assert.equal(compose({ layout: 'section', title: 'Part two', design: { title: { rule: 'none' } } }).titleRule, undefined);
  // The gallery's section draws its rule from its record (design.title.rule "above").
  assert.ok(compose({ layout: 'section', title: 'Part two' }).titleRule);
});

test('right to left: the rule and the alignment run from the start edge, which is the right', () => {
  const presentation = { language: 'ar', design: { title: { rule: 'above' } } };
  const result = composeSlide({ title: 'نما الدخل في كل منطقة', blocks: [{ items: ['الشمال', 'الجنوب'] }] }, { presentation, slideIndex: 0 });
  const item = title(result);
  assert.equal(result.direction, 'rtl');
  assert.ok(Math.abs(result.titleRule.box.x + result.titleRule.box.width - (item.box.x + item.box.width)) < 1, 'the rule stands at the right edge');
  const end = composeSlide({ title: 'نما الدخل', blocks: [{ items: ['الشمال'] }], design: { title: { align: 'end', rule: 'below' } } }, { presentation, slideIndex: 0 });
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

test('the schema: the flat keys are gone, the style objects are closed, design.opener.title takes no position', () => {
  const valid = (design) => validate(deck([{ title: 'T', items: ['a'], design }])).schemaValid;
  for (const key of ['titleAlignment', 'titlePosition', 'titleSize', 'titleRule', 'displayTitle']) assert.equal(valid({ [key]: 'start' }), false, key);
  assert.equal(valid({ title: { align: 'center', position: 'start', fontSize: 40, fontWeight: 600, color: 'accent1', letterSpacing: 0.02, caps: 'small', rule: { position: 'below', width: 80, thickness: 3, gap: 0.02 } } }), true);
  assert.equal(valid({ opener: { title: { fontSize: 'auto', align: 'end', rule: 'none' }, subtitle: { fontSize: 28 } } }), true);
  assert.equal(valid({ opener: { title: { position: 'start' } } }), false);
  assert.equal(valid({ opener: { tag: { fontSize: 20 } } }), false);
  assert.equal(valid({ subtitle: { position: 'start' } }), false);
  assert.equal(valid({ title: { position: 'middle' } }), false);
  assert.equal(valid({ title: { align: 'left' } }), false);
  assert.equal(valid({ title: { rule: true } }), false);
  const findings = validate(deck([{ title: 'T', items: ['a'], design: { opener: { title: { position: 'start' } } } }])).findings;
  assert.ok(findings.some((finding) => finding.severity === 'error' && finding.path.startsWith('/slides/0/design/opener/title')), JSON.stringify(findings.map((finding) => finding.path)));
  // A layout record says opener as a boolean.
  const record = validate(deck([{ layout: 'custom:lead', title: 'T' }], { catalogs: { custom: { layouts: { lead: { name: 'Lead', opener: 'yes', regions: [{ name: 'title' }] } } } } }));
  assert.ok(record.findings.some((finding) => finding.ruleId === 'opf/catalog-record' && finding.path === '/catalogs/custom/layouts/lead/opener'), JSON.stringify(record.findings.map((finding) => finding.path)));
});

test('opf fix moves design.titlePosition into design.title.position, and a second run changes nothing', () => {
  const before = deck([
    { title: 'Revenue', items: ['North', 'South'], design: { titlePosition: 'start', titleAlignment: 'center', contentAlignment: 'start' } },
    { title: 'Costs', items: ['Rent'], design: { titlePosition: 'top', title: { position: 'start', color: 'accent1' } } },
  ], { design: { titlePosition: 'start' } });
  const once = fix(before);
  assert.deepEqual(once.document.design, { title: { position: 'start' } });
  assert.deepEqual(once.document.slides[0].design, { contentAlignment: 'start', title: { position: 'start', align: 'center' } });
  // A field the object already sets keeps its value; the flat key is only removed.
  assert.deepEqual(once.document.slides[1].design, { title: { position: 'start', color: 'accent1' } });
  assert.ok(once.applied.length > 0 && once.applied.every((entry) => entry.fix === 'move-to-title'), JSON.stringify(once.applied.map((entry) => entry.fix)));
  assert.equal(once.report.schemaValid, true, JSON.stringify(once.findings.slice(0, 3)));
  const twice = fix(once.document);
  assert.deepEqual(twice.document, once.document);
  assert.deepEqual(twice.applied, []);
});

test("opf fix moves titleAlignment and the title region's rule; FR-19's titleSize and FR-18's flat titleRule were never released and have no rewrite", () => {
  const before = deck([{ title: 'Revenue', items: ['North'], design: { titleAlignment: 'center' } }], {
    catalogs: { custom: { layouts: { opener: { name: 'Opener', regions: [{ name: 'title', rule: true }, { name: 'body' }] } } } },
  });
  const result = fix(before);
  assert.deepEqual(result.document.slides[0].design, { title: { align: 'center' } });
  assert.deepEqual(result.document.catalogs.custom.layouts.opener, { name: 'Opener', regions: [{ name: 'title' }, { name: 'body' }], design: { title: { rule: 'above' } } });
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
  assert.deepEqual(fix(result.document).applied, []);
  for (const key of ['titleSize', 'titleRule']) {
    const unreleased = fix(deck([{ title: 'T', items: ['a'], design: { [key]: 'below' } }]));
    assert.ok(!unreleased.applied.some((entry) => entry.fix === 'move-to-title'), key);
  }
});

test('a stale embedded 0.37 copy of a gallery opener is replaced with the current record, which says opener: true', () => {
  const old = structuredClone(gallery.layouts.cover);
  delete old.id; delete old.$schema; delete old.opener;
  old.design = { titleAlignment: 'start', contentAlignment: 'start', variant: 'brand' };
  old.regions = old.regions.map((region) => region.name === 'title' ? { ...region, rule: true } : region);
  const result = fix(deck([{ layout: 'cover', title: 'Annual review' }], { catalogs: { default: { source: 'https://www.pptx.gallery', layouts: { cover: old } } } }), { catalogs: [gallery] });
  assert.equal(result.document.catalogs.default.layouts.cover.opener, true);
  assert.deepEqual(result.document.catalogs.default.layouts.cover.design.title, { rule: 'above' });
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
});

test('renameRecordKeys moves the flat keys of a record a PowerPoint file stored before 0.38', () => {
  const stored = { design: { titleAlignment: 'center' }, slides: [{ title: 'T', design: { titlePosition: 'start' } }], catalogs: { custom: { layouts: { mine: { regions: [{ name: 'title', rule: true }] } } } } };
  assert.deepEqual(renameRecordKeys(stored), { design: { title: { align: 'center' } }, slides: [{ title: 'T', design: { title: { position: 'start' } } }], catalogs: { custom: { layouts: { mine: { regions: [{ name: 'title' }], design: { title: { rule: 'above' } } } } } } });
});

test("a layout record's titleAlignment start is removed, not moved: the deck's alignment still reaches its slides", () => {
  const record = { name: 'Plain', design: { titleAlignment: 'start', contentAlignment: 'start' }, regions: [{ name: 'title' }, { name: 'body' }] };
  const before = deck([{ layout: 'custom:plain', title: 'Revenue', items: ['North'] }], { design: { titleAlignment: 'center' }, catalogs: { custom: { layouts: { plain: structuredClone(record), lead: { ...structuredClone(record), design: { titleAlignment: 'end' } } } } } });
  const result = fix(before);
  assert.deepEqual(result.document.catalogs.custom.layouts.plain.design, { contentAlignment: 'start' });
  assert.deepEqual(result.document.catalogs.custom.layouts.lead.design, { title: { align: 'end' } }, 'any other value moves');
  assert.deepEqual(result.document.design, { title: { align: 'center' } });
  assert.equal(result.report.schemaValid, true, JSON.stringify(result.findings.slice(0, 3)));
  assert.equal(title(composeSlide(result.document.slides[0], { presentation: result.document })).alignment, 'center');
});

test('opf/opener-style-ignored: a slide sets design.opener but its layout is no opener', () => {
  const findings = (document) => validate(document, { catalogs: [gallery], only: ['opf/opener-style-ignored'] }).findings;
  const [finding, ...rest] = findings(deck([{ layout: 'text', title: 'Questions?', design: { opener: { title: { fontSize: 60 } } } }]));
  assert.equal(rest.length, 0);
  assert.equal(finding.path, '/slides/0/design/opener');
  assert.deepEqual(findings(deck([{ layout: 'cover', title: 'Annual review', design: { opener: { title: { fontSize: 60 } } } }])), []);
});

test("an auto subtitle keeps its size while the slide has room: a 72 pt opener title does not set it smaller (Fable's case)", () => {
  const long = 'Our regional teams grew revenue in every market this year';
  const sub = 'Annual review, fiscal year 2026';
  for (const id of ['cover', 'section', 'cover-split', 'statement', 'closing']) {
    const plain = subtitle(compose({ layout: id, title: long, subtitle: sub }));
    const sized = compose({ layout: id, title: long, subtitle: sub }, { presentation: { design: { opener: { title: { fontSize: 72 } } } } });
    assert.equal(title(sized).requestedSize.drawn, 72, id);
    // The build drew it at 21 pt here, smaller than the 24 pt a requested subtitle got under the same title.
    assert.equal(subtitle(sized).text.fontSize, plain.text.fontSize, id);
    assert.ok(subtitle(sized).text.fontSize * 0.75 >= 24, `${id}: ${subtitle(sized).text.fontSize * 0.75} pt`);
    const requested = subtitle(compose({ layout: id, title: long, subtitle: sub }, { presentation: { design: { opener: { title: { fontSize: 72 }, subtitle: { fontSize: 24 } } } } }));
    assert.ok(subtitle(sized).text.fontSize >= requested.text.fontSize, id);
  }
});

test('without room an auto subtitle grows only as far as the slide holds it, and never sets the title smaller', () => {
  const long = 'Our regional teams grew revenue in every market this year and will grow again next year in every region we serve across the world';
  const sub = 'What we shipped, what we learned, where we grew and where we fell short, and the plan for the year ahead in every region we serve';
  const presentation = { design: { opener: { title: { fontSize: 72 } } } };
  for (const id of ['cover', 'statement']) {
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
    { layout: 'matrix', title: 'Where we play', items: ['Grow', 'Hold', 'Fix', 'Exit'] },
    { layout: 'cycle', title: 'How we plan', items: ['Plan', 'Build', 'Ship', 'Learn'] },
    { layout: 'vertical-process', title: 'How we hire', items: ['Screen', 'Interview', 'Offer'] },
    { layout: 'matrix', title: 'Kept', items: ['A', 'B'], design: { titlePosition: 'start' } },
    { layout: 'cycle', title: 'Kept too', items: ['A', 'B'], design: { title: { position: 'start', align: 'center' } } },
    { layout: 'text', title: 'No position on the record', items: ['North'] },
    { title: 'No layout', items: ['North'] },
    { layout: 'vertical-process', title: 'Has a design', items: ['A', 'B'], design: { contentAlignment: 'center' } },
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
  assert.deepEqual(once.document.slides[7].design, { contentAlignment: 'center', title: { position: 'top' } });
  assert.equal(once.report.schemaValid, true, JSON.stringify(once.findings.slice(0, 3)));
  const deckFix = once.applied.find((entry) => entry.path === '/design/titlePosition');
  assert.match(deckFix.title, /keep it on 4 slides/);
  assert.equal(deckFix.changesDrawing, false);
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
    { layout: 'custom:stacked', title: 'Revenue', items: ['North'] },
    { layout: 'custom:beside', title: 'Costs', items: ['Rent'] },
    { layout: 'custom:plain', title: 'Plain', items: ['Rent'] },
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

test('opf fix: a slide whose layout does not resolve is left alone, and the fix names it with the JSON to add', () => {
  const before = deck([
    { layout: 'acme:grid', title: 'Revenue', items: ['North'] },
    { layout: 'matrix', title: 'Where we play', items: ['Grow', 'Hold'] },
  ], { design: { titlePosition: 'top' }, catalogs: { acme: { source: 'https://example.com/acme' } } });
  const once = fix(before, { catalogs: [gallery] });
  assert.equal(once.document.slides[0].design, undefined);
  assert.deepEqual(once.document.slides[1].design, { title: { position: 'top' } });
  const deckFix = once.applied.find((entry) => entry.path === '/design/titlePosition');
  assert.match(deckFix.title, /slide 1's layout "acme:grid" does not resolve: if it sets another design\.title\.position, add "design": \{"title": \{"position": "top"\}\} to \/slides\/0/);
  assert.equal(deckFix.changesDrawing, true);
  assert.deepEqual(fix(once.document, { catalogs: [gallery] }).applied, []);
});

// Codex's review (2026-12-16, on the owner's delegation): a 0.37 theme's titlePosition is kept from the old effective value (slide, deck,
// theme, layout record) where the new cascade (slide, layout record, deck, theme) would draw the slide differently.
const themed = (themeDesign, slides, design = {}) => deck(slides, {
  design: { theme: 'custom:legacy', ...design },
  catalogs: { custom: { themes: { legacy: { name: 'Legacy', design: themeDesign } } } },
});
const matrixSlide = (extra = {}) => ({ layout: 'matrix', title: 'Where we play', items: ['Grow', 'Hold', 'Fix', 'Exit'], ...extra });
const fixed = (document) => fix(document, { catalogs: [gallery] });
const stable = (result) => { const again = fixed(result.document); assert.deepEqual(again.document, result.document); assert.deepEqual(again.applied, []); };

test("opf fix keeps a 0.37 theme titlePosition top on a matrix slide with a slide override", () => {
  const result = fixed(themed({ titlePosition: 'top' }, [matrixSlide(), { layout: 'text', title: 'Plain', items: ['A'] }]));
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

test('opf/title-position-unresolved and fix.manual: a layout or a theme that does not resolve is named with the JSON to add, never guessed', () => {
  // A layout that does not resolve under a deck position.
  const layout = fixed(deck([{ layout: 'acme:grid', title: 'Revenue', items: ['North'] }], { design: { titlePosition: 'top' }, catalogs: { acme: { source: 'https://example.com/acme' } } }));
  assert.equal(layout.document.slides[0].design, undefined);
  assert.equal(layout.manual.length, 1);
  assert.deepEqual({ ...layout.manual[0], message: undefined, help: undefined }, { ruleId: 'opf/title-position-unresolved', path: '/slides/0/layout', slide: 0, layout: 'acme:grid', position: 'top', message: undefined, help: undefined, patch: [{ op: 'add', path: '/slides/0/design', value: { title: { position: 'top' } } }] });
  assert.match(layout.manual[0].help, /add \{"design":\{"title":\{"position":"top"\}\}\} to this slide/);
  // It stays visible: a second fix lists it again, and validate reports it (info).
  assert.equal(fixed(layout.document).manual.length, 1);
  const [finding] = validate(layout.document, { catalogs: [gallery], only: ['opf/title-position-unresolved'] }).findings;
  assert.equal(finding.severity, 'info');
  assert.equal(finding.fixes[0].safe, false);
  // A theme that does not resolve, on a layout that sets a position: the other value is the one at stake.
  const theme = fixed(deck([matrixSlide()], { design: { theme: 'acme:legacy' }, catalogs: { acme: { source: 'https://example.com/acme' } } }));
  assert.equal(theme.document.slides[0].design, undefined);
  assert.deepEqual(theme.manual.map((entry) => [entry.path, entry.theme, entry.position]), [['/design/theme', 'acme:legacy', 'top']]);
  stable(theme);
  // A resolved theme, or a slide that sets its own position, is decided: nothing to report.
  assert.deepEqual(fixed(themed({ title: { position: 'top' } }, [matrixSlide({ design: { title: { position: 'top' } } })])).manual, []);
  assert.deepEqual(validate(deck([matrixSlide()], { design: { theme: 'studio' } }), { catalogs: [gallery], only: ['opf/title-position-unresolved'] }).findings, []);
});

test('the validator: position under design.opener.title names design.title.position, an unknown position gets no guessed value', () => {
  const findingAt = (design, prefix) => validate(deck([{ title: 'T', items: ['a'], design }])).findings.find((finding) => finding.path.startsWith(prefix));
  const opener = findingAt({ opener: { title: { position: 'start' } } }, '/slides/0/design/opener/title');
  assert.match(opener.message, /design\.title\.position/);
  assert.match(opener.help, /beside the body \(start\) or above it \(top\)/);
  assert.ok(!opener.fixes.some((entry) => entry.safe), 'a move to design.title.position changes supporting slides, so it is not safe');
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
  const at = (title) => composeSlide({ title, items: ['North', 'South', 'East', 'West'], design: { title: { position: 'start' } } }, { slideIndex: 0 });
  const item = title(at(words));
  assert.equal(words.split(' ').length, 26);
  assert.equal(item.text.fontSize, 27, 'a 26-word title in the start column fits at 27 px (20.25 pt)');
  assert.equal(item.text.overflow, false);
  const long = Array(4).fill(words).join(' and ');
  const crowded = title(at(long));
  assert.equal(crowded.text.fontSize, 16, 'the floor: the minimum font size');
  assert.equal(crowded.text.overflow, true);
  const findings = validate(deck([{ title: long, items: ['North', 'South', 'East', 'West'], design: { title: { position: 'start' } } }]), { catalogs: [gallery] }).findings;
  assert.ok(findings.some((finding) => finding.ruleId === 'opf/text-overflow' && finding.path === '/slides/0/title'));
});

// OPF 0.38 (F5): design.tag.chip, a NumberChip-like chip (shape, fill, color) inside the tag's style object.
test('design.tag.chip: a chip around the tag text at its aligned side; the text moves in by the inset and the group grows by it', () => {
  const at = (design, extra = {}) => composeSlide({ tag: 'Quarterly review', title: 'Revenue grew', items: ['North', 'South'], design, ...extra }, { slideIndex: 0 });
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
  const centered = at({ tag: { chip: { shape: 'rect' } }, title: { align: 'center' } });
  assert.ok(Math.abs(centered.tagChip.box.x + centered.tagChip.box.width / 2 - (tagOf(centered).box.x + tagOf(centered).box.width / 2)) < 0.02);
  assert.equal(centered.tagChip.shape, 'rect');
  const rtl = composeSlide({ tag: 'סקירה רבעונית', title: 'ההכנסות גדלו', items: ['צפון'], design: { tag: { chip: {} } } }, { slideIndex: 0, presentation: { language: 'he' } });
  assert.ok(Math.abs(rtl.tagChip.box.x + rtl.tagChip.box.width - (tagOf(rtl).box.x + tagOf(rtl).box.width + inset.x)) < 0.05);
  // No tag, no chip; the author's fill and color pass through for the engines.
  assert.equal(at({ tag: { chip: {} } }, { tag: undefined }).tagChip, undefined);
  assert.deepEqual([at({ tag: { chip: { fill: 'light2', color: 'accent2' } } }).tagChip.fill, at({ tag: { chip: { fill: 'light2', color: 'accent2' } } }).tagChip.color], ['light2', 'accent2']);
});

test('design.tag.chip resolves as one value on the one cascade, and the schema takes a NumberChip-like object only', () => {
  const record = { id: 'l', regions: [{ name: 'title' }, { name: 'body', accepts: ['list'] }], design: { tag: { chip: { shape: 'rect' } } } };
  const hints = (slide, presentation = {}) => resolveDesignHints({ slide, layout: record, presentation: { design: presentation } });
  assert.deepEqual(hints({}, { tag: { chip: {} } }).tag.chip, { shape: 'rect' });
  assert.deepEqual(hints({ design: { tag: { chip: { fill: 'accent2' } } } }).tag.chip, { fill: 'accent2' });
  assert.equal(hints({ design: { tag: { chip: { shape: 'blob' } } } }).tag.chip.shape, 'rect', 'an unknown preset is skipped');
  const report = (chip) => validate(deck([{ tag: 'Q3', title: 'T', items: ['a'], design: { tag: { chip } } }]));
  assert.equal(report({}).schemaValid, true);
  assert.equal(report({ shape: "flowChartTerminator", fill: "accent1", color: "light1" }).schemaValid, true);
  for (const chip of [{ size: 40 }, { shape: 'none' }, 'none']) assert.equal(report(chip).schemaValid, false, JSON.stringify(chip));
});

// Codex's ruling, applied to every shared design key (coordinator, 2026-12-16): a 0.37 deck must not silently lose an explicit choice
// when the 0.38 order lets a layout record beat the deck or the theme. The legacy fix writes the old value on the slide.
const legacyFix = (document, options = {}) => fix(document, { catalogs: [gallery], legacy: true, ...options });
const slideOn = (layout, extra = {}) => ({ layout, title: 'Revenue', items: ['North', 'South', 'East'], ...extra });

test('the legacy fix keeps a 0.37 deck value on the slides whose record now beats it, and runs only for a 0.37 deck', () => {
  // contentAlignment (FR-17: align): metrics centers, numbers and metrics-beside start.
  const aligned = legacyFix(deck([slideOn('metrics'), slideOn('numbers'), slideOn('metrics-beside'), slideOn('text')], { design: { contentAlignment: 'start' } }));
  assert.deepEqual(aligned.document.slides.map((slide) => slide.design), [{ contentAlignment: 'start' }, undefined, undefined, undefined]);
  const centered = legacyFix(deck([slideOn('metrics'), slideOn('numbers'), slideOn('metrics-beside')], { design: { contentAlignment: 'center' } }));
  assert.deepEqual(centered.document.slides.map((slide) => slide.design), [undefined, { contentAlignment: 'center' }, { contentAlignment: 'center' }]);
  assert.equal(centered.applied[0].ruleId, 'opf/design-precedence');
  stable(centered);
  assert.deepEqual(legacyFix(centered.document).applied, []);
  // imageFit: image-beside sets contain, so a deck contain needs nothing and a deck cover is kept.
  const picture = (fit) => legacyFix(deck([slideOn('image-beside', { items: undefined, image: 'data:image/png;base64,AAAA' })], { design: { imageFit: fit } }));
  assert.equal(picture('contain').document.slides[0].design, undefined);
  assert.deepEqual(picture('cover').document.slides[0].design, { imageFit: 'cover' });
  // listBullet over pillars (the record's own none): the deck's character is kept on the slide.
  const bullets = legacyFix(deck([slideOn('pillars'), slideOn('faq')], { design: { listBullet: 'character' } }));
  assert.deepEqual(bullets.document.slides.map((slide) => slide.design), [{ listBullet: 'character' }, { listBullet: 'character' }]);
  stable(bullets);
  // contentBox over scorecard (a record's own true) and listStyle over list-beside (rows).
  const boxes = legacyFix(deck([slideOn('scorecard'), slideOn('list-beside')], { design: { contentBox: false, listStyle: 'stack' } }));
  assert.deepEqual(boxes.document.slides.map((slide) => slide.design), [{ contentBox: false }, { listStyle: 'stack' }]);
  // A slide's own value is kept; a slide with a design gets the key added beside its own.
  const own = legacyFix(deck([slideOn('numbers', { design: { contentAlignment: 'end' } }), slideOn('numbers', { design: { contentBox: true } })], { design: { contentAlignment: 'center' } }));
  assert.deepEqual(own.document.slides.map((slide) => slide.design), [{ contentAlignment: 'end' }, { contentBox: true, contentAlignment: 'center' }]);
  stable(own);
  // An embedded theme's value beat the record in 0.37; the deck's beat the theme.
  const themedDeck = (design) => deck([slideOn('scorecard')], { design: { theme: 'custom:legacy', ...design }, catalogs: { custom: { themes: { legacy: { name: 'Legacy', design: { contentBox: false } } } } } });
  assert.deepEqual(legacyFix(themedDeck({})).document.slides[0].design, { contentBox: false });
  assert.equal(legacyFix(themedDeck({ contentBox: true })).document.slides[0].design, undefined);
  // The gate: a 0.38 deck (no removed key, no --legacy) is not touched; a removed 0.37 key opens it without the flag.
  const plain = deck([slideOn('numbers')], { design: { contentAlignment: 'center' } });
  assert.equal(fix(plain, { catalogs: [gallery] }).document.slides[0].design, undefined);
  const marked = fix(deck([slideOn('numbers')], { design: { contentAlignment: 'center', titleAlignment: 'center' } }), { catalogs: [gallery] });
  assert.deepEqual(marked.document.slides[0].design, { contentAlignment: 'center' });
  assert.deepEqual(marked.document.design.title, { align: 'center' });
  stable(marked);
});

test('opf/design-precedence: a layout or theme that does not resolve is listed with the JSON to add, never guessed', () => {
  const external = { acme: { source: 'https://example.com/acme' } };
  const layout = legacyFix(deck([slideOn('acme:grid')], { design: { contentBox: true, imageFit: 'cover' }, catalogs: external }));
  assert.equal(layout.document.slides[0].design, undefined);
  const step = layout.manual.find((entry) => entry.ruleId === 'opf/design-precedence');
  assert.deepEqual([step.path, step.layout, step.patch], ['/slides/0/layout', 'acme:grid', [{ op: 'add', path: '/slides/0/design', value: { contentBox: true, imageFit: 'cover' } }]]);
  assert.match(step.help, /add \{"design":\{"contentBox":true,"imageFit":"cover"\}\} to this slide/);
  const [finding] = validate(layout.document, { catalogs: [gallery], only: ['opf/design-precedence'] }).findings;
  assert.equal(finding.severity, 'info');
  assert.equal(finding.fixes[0].safe, false);
  stable(layout);
  const theme = legacyFix(deck([slideOn('scorecard')], { design: { theme: 'acme:legacy' }, catalogs: external }));
  assert.equal(theme.document.slides[0].design, undefined);
  assert.deepEqual(theme.manual.filter((entry) => entry.ruleId === 'opf/design-precedence').map((entry) => [entry.path, entry.theme]), [['/design/theme', 'acme:legacy']]);
  stable(theme);
  // Resolved: nothing to report.
  assert.deepEqual(validate(deck([slideOn('scorecard')], { design: { contentBox: false } }), { catalogs: [gallery], only: ['opf/design-precedence'] }).findings, []);
});
