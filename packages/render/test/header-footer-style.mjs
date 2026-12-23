// FR-18: the preview draws design.footer's and design.header's text fields (fontSize, fontWeight, color, letterSpacing, caps) on every
// zone, a theme's too, and a deck without them draws its furniture exactly as before.
import assert from 'node:assert/strict';
import { toSvg } from './catalog-harness.mjs';

const svgOf = (deck) => { const svg = toSvg(deck, { trace: true }); return Array.isArray(svg) ? svg : [svg]; };
// The <text> elements a furniture part draws, by its path.
const texts = (svg, path) => [...svg.matchAll(new RegExp(`<text\\b[^>]*data-opf-path="${path.replaceAll('.', '\\.')}"[^>]*>`, 'g'))].map((match) => match[0]);
const attribute = (element, name) => element.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const zones = { start: { text: 'Harbor' }, end: { text: '{{slide.number}}' } };

{
  const [svg] = svgOf({ name: 'D', language: 'en-US', design: { theme: 'studio', footer: { fontSize: 15, fontWeight: 700, color: '#1F4E79', caps: 'all', letterSpacing: 0.1, ...zones } }, slides: [{ title: 'T' }] });
  for (const path of ['design.footer.start.text', 'design.footer.end.text']) {
    const [element] = texts(svg, path);
    assert.ok(element, path);
    assert.equal(attribute(element, 'font-size'), '20', '15 pt is 20 px');
    assert.equal(attribute(element, 'font-weight'), '700');
    assert.equal(attribute(element, 'fill'), '#1F4E79');
    assert.equal(attribute(element, 'letter-spacing'), '2', '0.1 em of 20 px');
  }
  assert.match(svg, />HARBO<tspan letter-spacing="0">R<\/tspan><\/text>/, 'drawn in capitals, no spacing after the last letter');
}

// A theme's design.footer reaches a deck that writes no style field; a slide's own field wins over it.
{
  const deck = {
    name: 'D', language: 'en-US',
    catalogs: { house: { source: 'pkg:@example/house', themes: { styled: { name: 'Styled', colorScheme: 'studio', fontScheme: 'figtree', design: { footer: { fontWeight: 600, color: '#8A3B12' } } } } } },
    design: { theme: 'house:styled', footer: zones },
    slides: [{ title: 'Theme' }, { title: 'Slide', design: { footer: { color: '#225522', ...zones } } }],
  };
  const [themed, own] = svgOf(deck);
  const [fromTheme] = texts(themed, 'design.footer.start.text'), [fromSlide] = texts(own, 'slides.1.design.footer.start.text');
  assert.deepEqual([attribute(fromTheme, 'fill'), attribute(fromTheme, 'font-weight')], ['#8A3B12', '600']);
  assert.deepEqual([attribute(fromSlide, 'fill'), attribute(fromSlide, 'font-weight')], ['#225522', '600']);
}

// Without the fields: the muted text color, weight 400, the floor's 16 px, no letter spacing.
{
  const [svg] = svgOf({ name: 'D', language: 'en-US', design: { theme: 'studio', footer: zones }, slides: [{ title: 'T' }] });
  const [element] = texts(svg, 'design.footer.start.text');
  assert.equal(attribute(element, 'font-size'), '16');
  assert.equal(attribute(element, 'font-weight'), '400');
  assert.equal(attribute(element, 'letter-spacing'), undefined);
  assert.match(element, />$/);
  assert.match(svg, />Harbor<\/text>/);
}
console.log('header-footer-style: ok');

{
  const quiet = {name: 'Quiet', direction: 'column', regions: [{name: 'body'}], design: {header: 'none', footer: 'none'}};
  const slide = {layout: 'house:quiet', blocks: [{text: 'Body', region: 'body'}]};
  const [hidden, visible, custom] = svgOf({
    name: 'Repeated text', language: 'en', design: {theme: 'studio', header: {start: {text: 'Top'}}, footer: zones},
    catalogs: {house: {source: 'pkg:@example/house', layouts: {quiet}}},
    slides: [slide, {title: 'Ordinary'}, {...slide, design: {footer: {center: {text: 'Local'}}}}],
  });
  assert.doesNotMatch(hidden, /data-opf-furniture-kind=/);
  assert.match(visible, /data-opf-furniture-kind="header"/);
  assert.match(visible, /data-opf-furniture-kind="footer"/);
  assert.doesNotMatch(custom, /data-opf-furniture-kind="header"/);
  assert.match(custom, /data-opf-furniture-kind="footer"/);
}
