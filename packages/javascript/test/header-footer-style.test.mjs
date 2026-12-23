// FR-18 (OPF 0.38, the owner's decision of 2026-12-19): design.footer and design.header take design.tag's text fields (fontSize,
// fontWeight, color, letterSpacing, caps) beside their zones. The schema, the cascade (slide, layout record, deck, theme, engine default,
// field by field), composition of the furniture text parts, the size warning, and a deck without the fields composing as before.
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSlide, resolveDesignHints } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const zones = { start: { text: 'Harbor Survey' }, end: { text: '{{slide.number}}' } };
const deck = (design = {}, slides = [{ title: 'Moorings', items: ['East pier'] }]) => ({ name: 'Footer style', language: 'en-US', design: { footer: { ...zones }, ...design }, slides });
const errors = (document) => validate(document).findings.filter((finding) => finding.severity === 'error').map((finding) => `${finding.ruleId} ${finding.path}`);
const footerParts = (document, index = 0, options = {}) => composeSlide(document.slides[index], { presentation: document, slideIndex: index, ...options }).furniture.parts.filter((part) => part.kind === 'footer');

test('the schema accepts the five text fields beside the zones, on a footer and a header', () => {
  const document = deck({ footer: { fontSize: 9, fontWeight: 600, color: 'textSecondary', caps: 'all', letterSpacing: 0.08, ...zones }, header: { fontWeight: 700, color: '#1F4E79', start: { text: 'Draft' } } });
  assert.deepEqual(errors(document), []);
});

test('the schema rejects a wrong type, a value out of range, align and a field a footer does not take', () => {
  const bad = (footer) => errors(deck({ footer: { ...zones, ...footer } }));
  assert.deepEqual(bad({ fontSize: 'small' }), ['opf/schema /design/footer/fontSize']);
  assert.deepEqual(bad({ fontSize: 'auto' }), ['opf/schema /design/footer/fontSize']);
  assert.deepEqual(bad({ fontWeight: 650 }), ['opf/schema /design/footer/fontWeight']);
  assert.deepEqual(bad({ caps: 'upper' }), ['opf/schema /design/footer/caps']);
  assert.deepEqual(bad({ letterSpacing: 1 }), ['opf/schema /design/footer/letterSpacing']);
  assert.deepEqual(bad({ align: 'center' }), ['opf/schema /design/footer/align']);
  assert.deepEqual(bad({ rule: 'above' }), ['opf/schema /design/footer/rule']);
});

test('resolveDesignHints resolves each field on its own: slide, layout record, deck, theme', () => {
  const hints = resolveDesignHints({
    slide: { design: { footer: { fontSize: 14 } } },
    layout: { design: { footer: { caps: 'small', fontSize: 20 } } },
    presentation: { design: { footer: { color: 'primary', caps: 'all', fontWeight: 600, ...zones } } },
    theme: { design: { footer: { letterSpacing: 0.1, fontWeight: 300, color: 'accent2' }, header: { fontWeight: 700 } } },
    slideIndex: 2,
  });
  assert.deepEqual(hints.footer, { fontSize: 14, fontWeight: 600, color: 'primary', letterSpacing: 0.1, caps: 'small' });
  assert.deepEqual(hints.header, { fontWeight: 700 });
  assert.deepEqual([hints.sources['footer.fontSize'], hints.sources['footer.caps'], hints.sources['footer.color'], hints.sources['footer.letterSpacing']], ['slide', 'layout', 'deck', 'theme']);
  assert.equal(hints.paths['footer.fontSize'], 'slides.2.design.footer.fontSize');
  assert.equal(hints.paths['footer.color'], 'design.footer.color');
  // A false footer sets no field, and nothing is set when no level writes one.
  assert.deepEqual(resolveDesignHints({ slide: { design: { footer: 'none' } }, presentation: { design: { footer: { caps: 'all' } } } }).footer, { caps: 'all' });
  assert.equal(resolveDesignHints({ presentation: { design: { footer: zones } } }).footer, undefined);
});

test('composition applies the fields to every zone, the slide number and the date included', () => {
  const footer = { fontSize: 15, fontWeight: 700, color: 'accent2', caps: 'all', letterSpacing: 0.1, start: { date: true }, center: { text: 'Harbor' }, end: { text: '{{slide.number}}' } };
  const parts = footerParts(deck({ footer }), 0, { date: '2026-12-18' });
  assert.equal(parts.length, 3);
  for (const part of parts) {
    assert.equal(part.fit.fontSize, 20, '15 pt is 20 reference px');
    assert.equal(part.requestedFontSize, 20);
    assert.equal(part.style.fontWeight, 700);
    assert.equal(part.style.requestedWeight, 700);
    assert.equal(part.style.caps, true);
    assert.equal(part.style.letterSpacing, 0.1);
    assert.equal(part.color, 'accent2');
  }
  assert.deepEqual(parts.find((part) => part.field === 'date').fields?.[0]?.type, 'date');
  assert.deepEqual(parts.find((part) => part.zone === 'end').fields, [{ type: 'slideNumber', start: 0, end: 1 }]);
  // caps small is small capitals; a header takes its own style, not the footer's.
  const small = composeSlide({ title: 'T', design: { header: { caps: 'small', start: { text: 'Draft' } } } }, { presentation: deck({ footer: { ...zones, caps: 'all' } }), slideIndex: 0 }).furniture.parts;
  assert.equal(small.find((part) => part.kind === 'header').style.smallCaps, true);
  assert.equal(small.find((part) => part.kind === 'header').style.caps, undefined);
  assert.equal(small.find((part) => part.kind === 'footer').style.caps, true);
});

test('the cascade in composition: slide over layout record over deck over theme, field by field, and the zones stay whole', () => {
  const document = deck({ footer: { fontWeight: 600, color: 'primary', caps: 'all', ...zones } }, [
    { title: 'Own', items: ['a'], design: { footer: { caps: 'none', center: { text: 'Local' } } } },
    { title: 'Inherited', items: ['b'] },
  ]);
  const themeDesign = { footer: { letterSpacing: 0.05, fontWeight: 300 } };
  const [own] = footerParts(document, 0, { themeDesign });
  assert.equal(own.text, 'Local', "the slide's zones replace the deck's");
  assert.equal(own.style.fontWeight, 600, "the deck's weight beats the theme's");
  assert.equal(own.style.caps, undefined, "the slide's caps none beats the deck's all");
  assert.equal(own.style.letterSpacing, 0.05, "the theme's letter spacing fills the field nobody nearer sets");
  assert.equal(own.color, 'primary');
  const recordParts = footerParts(document, 1, { themeDesign, layout: { design: { footer: { fontWeight: 800 } } } });
  assert.deepEqual(recordParts.map((part) => part.style.fontWeight), [800, 800], "a layout record's weight beats the deck's");
});

test('a size under the floor is drawn at the floor and warned; a lowered floor draws it', () => {
  const small = deck({ footer: { fontSize: 9, ...zones } });
  assert.deepEqual(footerParts(small).map((part) => part.fit.fontSize), [16, 16]);
  const found = validate(small).findings.filter((finding) => finding.ruleId === 'opf/header-footer-size-raised');
  assert.deepEqual(found.map((finding) => [finding.severity, finding.path]), [['warning', '/design/footer/fontSize']]);
  assert.match(found[0].message, /footer's fontSize of 9 pt is under the readability floor of 16 px \(12 pt\)/);
  const lowered = deck({ footer: { fontSize: 9, ...zones } }, [{ title: 'Small', items: ['a'], composition: { minFontSizePx: 12 } }]);
  assert.deepEqual(footerParts(lowered).map((part) => part.fit.fontSize), [12, 12]);
  assert.deepEqual(validate(lowered).findings.filter((finding) => finding.ruleId === 'opf/header-footer-size-raised'), []);
  // A slide that draws no footer is not warned about.
  const off = deck({ footer: { fontSize: 9, ...zones } }, [{ title: 'Off', design: { footer: 'none' } }]);
  assert.deepEqual(validate(off).findings.filter((finding) => finding.ruleId === 'opf/header-footer-size-raised'), []);
});

test('letter spacing is dropped over a joining script, as a run\'s is', () => {
  const [part] = footerParts(deck({ footer: { letterSpacing: 0.1, start: { text: 'مرحبا بكم' } } }));
  assert.equal(part.style.letterSpacing, undefined);
});

test('a deck that writes none of the fields composes its furniture as before', () => {
  const plain = deck({}, [{ title: 'Plain', items: ['a'] }]);
  const parts = footerParts(plain);
  for (const part of parts) {
    assert.equal(part.fit.fontSize, 16);
    assert.deepEqual(Object.keys(part.style).sort(), ['fontFamily', 'fontWeight', 'italic', 'path']);
    assert.equal(part.style.fontWeight, 400);
    assert.equal('color' in part, false);
  }
  const geometry = composeSlide(plain.slides[0], { presentation: plain, slideIndex: 0 });
  assert.equal(geometry.design.footer, undefined);
  assert.equal(geometry.design.header, undefined);
});

test("a theme's and a layout record's design.footer take 'none' or text fields, never zones", () => {
  const theme = (footer) => ({ name: 'House', colorScheme: 'studio', fontScheme: 'figtree', design: { footer } });
  const withTheme = (footer) => ({ ...deck({ theme: 'house:footer-theme' }), catalogs: { house: { source: 'pkg:@example/house', themes: { 'footer-theme': theme(footer) } } } });
  const themeErrors = (footer) => validate(withTheme(footer)).findings.filter((finding) => finding.severity === 'error' && finding.path.startsWith('/catalogs/')).map((finding) => finding.path);
  assert.deepEqual(themeErrors('none'), []);
  assert.deepEqual(themeErrors(false), ['/catalogs/house/themes/footer-theme/design/footer']);
  assert.deepEqual(themeErrors({ fontWeight: 600, color: 'primary', caps: 'all' }), []);
  assert.deepEqual(themeErrors({ start: { text: 'Zone' } }), ['/catalogs/house/themes/footer-theme/design/footer/start']);
  const layout = (footer) => ({ name: 'Plain', direction: 'column', regions: [{ name: 'body' }], design: { footer } });
  const withLayout = (footer) => ({ ...deck({}, [{ layout: 'house:plain', items: ['a'] }]), catalogs: { house: { source: 'pkg:@example/house', layouts: { plain: layout(footer) } } } });
  const layoutErrors = (footer) => validate(withLayout(footer)).findings.filter((finding) => finding.severity === 'error' && /\/design\/footer/.test(finding.path)).map((finding) => finding.path);
  assert.deepEqual(layoutErrors('none'), []);
  assert.deepEqual(layoutErrors('hidden'), ['/catalogs/house/layouts/plain/design/footer']);
  assert.deepEqual(layoutErrors({ fontSize: 14 }), []);
  assert.deepEqual(layoutErrors({ end: { text: 'Zone' } }), ['/catalogs/house/layouts/plain/design/footer/end']);
});

test('a slide footer that names only text fields keeps the deck zones and restyles them; one that names a zone replaces them', () => {
  const document = deck({}, [
    { title: 'Moorings', items: ['East pier'], design: { footer: { caps: 'all', fontWeight: 600 } } },
    { title: 'Tides', items: ['Neap'], design: { footer: { start: { text: 'Appendix' } } } },
  ]);
  assert.deepEqual(errors(document), []);
  const styled = footerParts(document, 0).filter((part) => part.type === 'text').map((part) => part.text);
  assert.ok(styled.some((text) => /harbor survey/i.test(text)), `deck zones kept: ${styled.join(' | ')}`);
  const replaced = footerParts(document, 1).filter((part) => part.type === 'text').map((part) => part.text);
  assert.deepEqual(replaced, ['Appendix']);
});

test('a layout can hide each inherited part independently, while slide zones win over a layout', () => {
  for (const kind of ['header', 'footer']) {
    const other = kind === 'header' ? 'footer' : 'header';
    const inline = { name: 'Plain', direction: 'column', regions: [{name: 'body'}], design: { [kind]: 'none' } };
    const theme = { name: 'House', colorScheme: 'studio', fontScheme: 'figtree', design: { [other]: 'none' } };
    const catalogs = { house: { source: 'pkg:@example/house', layouts: { plain: inline }, themes: { quiet: theme } } };
    const design = { theme: 'house:quiet', [kind]: { ...zones, fontSize: 8 }, [other]: { center: { text: 'Keep' } } };
    const base = { layout: 'house:plain', blocks: [{ text: 'Example', region: 'body' }] };
    const document = { ...deck(design, [base]), catalogs };
    const invalid = errors(document).filter(path => path.includes('/catalogs/'));
    assert.deepEqual(invalid, []);
    const parts = (slide) => composeSlide(slide, { presentation: document, layout: inline, themeDesign: theme.design }).furniture.parts;
    assert.deepEqual(parts(base).map(p => [p.kind, p.text]), [[other, 'Keep']]);
    const styled = { ...base, design: { [kind]: { caps: 'all' } } };
    assert.deepEqual(parts(styled).map(p => p.kind), [other]);
    assert.deepEqual(validate(document).findings.filter(f => f.ruleId === 'opf/header-footer-size-raised'), []);
    const own = { ...base, design: { [kind]: { center: { text: 'Local' } }, [other]: 'none' } };
    assert.deepEqual(parts(own).map(p => [p.kind, p.text]), [[kind, 'Local']]);
    const visible = { ...document, slides: [base, own] };
    assert.deepEqual(validate(visible).findings.filter(f => f.ruleId === 'opf/header-footer-size-raised').map(f => f.path), ['/design/' + kind + '/fontSize']);
  }
});
