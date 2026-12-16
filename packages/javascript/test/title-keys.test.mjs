// OPF 0.38 title keys (opf#1690): design.title and design.subtitle style every slide's title and subtitle; design.opener.{title, subtitle}
// styles an opener's (a slide whose layout record says opener: true) and wins there. Every design key and every field of a style object
// resolves on its own in one order: the slide, the layout record, the deck, the theme. design.title.fontSize never reaches an opener; the
// other fields flow (OPENER_FLOW_FIELDS). FR-18's title rule is a field of the style objects. The released flat keys titleAlignment and
// titlePosition, and the 0.37 title region's boolean rule, are gone: `opf fix` moves them, and running it twice changes nothing more.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide, isOpenerLayout, OPENER_FLOW_FIELDS, OPENER_OWN_FIELDS, resolveDesignHints, TITLE_POSITIONS } from '../dist/composition.js';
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
  assert.ok((style.tracking ?? style.letterSpacing) > 0, JSON.stringify(style));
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
  assert.match(deckFix.title, /slide 1 \(layout "acme:grid" does not resolve: if it sets another position, add "design": \{"title": \{"position": "top"\}\} to \/slides\/0\)/);
  assert.equal(deckFix.changesDrawing, true);
  assert.deepEqual(fix(once.document, { catalogs: [gallery] }).applied, []);
});
