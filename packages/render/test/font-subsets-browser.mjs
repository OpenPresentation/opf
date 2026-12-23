// RR-65: a browser draws an SVG whose embedded faces are glyph subsets exactly like the same SVG with whole faces. Every slide
// of a spread of core example decks (Latin, and the script faces embedded too) is screenshotted both ways in a real browser and
// must be pixel-identical; a subset the browser's font sanitizer refused would fall back to another font and differ.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
// DD-13: the generated gallery decks in their frozen 0.37 form (packages/integration/fixtures/corpus-0.37).
import { regressionExamples as examples } from '../../integration/fixtures/corpus-0.37/index.mjs';
import { loadFonts } from '../dist/fonts-node.js';
import { toSvg } from './catalog-harness.mjs'; // FA-23: registers the gallery snapshot (the examples name gallery records)

// A fixed set of decks (every 6th of the corpus when it was chosen), so adding an example never changes which decks are checked.
const sampledDecks = new Set([
  'gallery/business-functions/compliance-readiness-review.opf.json',
  'gallery/business-functions/engineering-capacity-planning.opf.json',
  'gallery/business-functions/model-governance-review.opf.json',
  'gallery/business-functions/revenue-forecast-inspection.opf.json',
  'gallery/business-functions/workplace-occupancy-reset.opf.json',
  'gallery/education/advising-retention-review.opf.json',
  'gallery/education/district-literacy-acceleration-plan.opf.json',
  'gallery/education/stem-lab-funding-proposal.opf.json',
  'gallery/government/grant-equity-review.opf.json',
  'gallery/government/tax-portal-modernization.opf.json',
  'gallery/industries/airline-disruption-recovery-review.opf.json',
  'gallery/industries/cold-chain-waste-reduction-review.opf.json',
  'gallery/industries/grid-resilience-capital-plan.opf.json',
  'gallery/industries/rural-broadband-expansion-proposal.opf.json',
  'gallery/industries/water-stewardship-grower-brief.opf.json',
  'gallery/presentation-types/customer-qbr-renewal-deck.opf.json',
  'gallery/presentation-types/policy-briefing-for-advisors.opf.json',
  'technical/catalog-overrides.opf.json',
  'technical/columns.opf.json',
  'technical/grid-spans.opf.json',
  'technical/metrics-quotes-timeline.opf.json',
  'technical/rows-chart.opf.json',
]);
const sampled = (file) => sampledDecks.has(file.replace(/^examples\//, ''));

const fonts = await loadFonts({ pack: 'office', substitutionPolicy: 'visual', scripts: 'all', embedScriptFonts: true });
const decks = examples.filter((example) => sampled(example.file) || /arabic|japanese|hindi|chinese|korean|thai|hebrew|rtl|cjk/i.test(example.file));
const browser = await chromium.launch({ channel: process.platform === 'win32' && !process.env.CI ? 'msedge' : undefined });
let slides = 0, faces = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const shot = async (svg) => {
    await page.setContent(`<!doctype html><style>body{margin:0}</style>${svg}`);
    await page.evaluate(() => document.fonts.ready);
    return page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 720 } });
  };
  // Neither scaler reference character is authored here. Small regular text exposed the macOS regression;
  // include fractional sizes, larger controls and all office weights/styles rather than relying on one cover slide.
  const sample = 'Revenue 12% — affine';
  assert.ok(!/[Xo]/.test(sample));
  for (const face of fonts.embeddedFonts.filter(face => ['Intos', 'Intos Display'].includes(face.family))) {
    const subset = fonts.subsets.subsetDataUrl(face, [...sample].map(character => character.codePointAt(0)));
    for (const size of [12, 14.4, 16, 25, 54]) {
      const svg = data => `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><style>@font-face{font-family:"${face.family}";font-weight:${face.weight};font-style:${face.italic ? 'italic' : 'normal'};src:url("${data}")}</style><text x="31.25" y="80.5" font-family="${face.family}" font-weight="${face.weight}" font-style="${face.italic ? 'italic' : 'normal'}" font-size="${size}">${sample}</text></svg>`;
      assert.ok((await shot(svg(subset))).equals(await shot(svg(face.dataUrl))), `${face.family} ${face.weight} ${face.italic ? 'italic' : 'normal'} ${size}px: unadjusted subset text matches the whole face`);
    }
  }
  // Color emoji (COLRv1 is cut apart from hb-subset) and the Thai vowel am, which a shaper splits in two.
  const special = { file: 'emoji and Thai', deck: { name: 'Emoji', slides: [{ title: 'Launch \u{1F680} day \u{1F469}\u200D\u{1F680} \u{1F1EB}\u{1F1F7}', items: ['Ship \u2705 on time', '\u{1F44D}\u{1F3FD} 1\uFE0F\u20E3', 'ภาษาไทย กำลัง'] }] } };
  for (const { file, deck } of [special, ...decks]) {
    const whole = toSvg(deck, { fonts, subsetFonts: false }), cut = toSvg(deck, { fonts });
    for (const [index, svg] of cut.entries()) {
      faces += (svg.match(/@font-face/g) ?? []).length;
      assert.ok(svg.length <= whole[index].length, `${file}#${index}: the subset SVG is not larger`);
      assert.ok((await shot(svg)).equals(await shot(whole[index])), `${file}#${index}: the browser draws the subset faces like the whole faces`);
      slides++;
    }
  }
} finally {
  await browser.close();
}
assert.ok(slides > 100 && faces > slides, `${slides} slides, ${faces} embedded faces`);
console.log(`Font subsets in the browser: ${slides} example slides (${faces} embedded faces) draw identically with subset and whole faces.`);
