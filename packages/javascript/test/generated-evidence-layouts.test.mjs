import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { resolveSlideContext } from '../dist/index.js';
import { composeSlide } from '../dist/composition.js';
import { scenarioSpecs, embeddedDeckFor, loadCatalogs, playbook } from '../../../scripts/generate-example-suite.mjs';

const catalogs = await loadCatalogs();
const ROLE_LAYOUTS = new Set(['cover', 'section', 'statement', 'quote', 'closing']);

test('generated corpus decks follow the design standard playbook', () => {
  const themes = new Map();
  for (const [index, spec] of scenarioSpecs.entries()) {
    const { deck } = embeddedDeckFor(spec, index, catalogs);
    themes.set(deck.design.theme, (themes.get(deck.design.theme) ?? 0) + 1);
    assert.deepEqual(Object.keys(deck.design), ['theme'], `${spec.name}: the deck names only its theme`);
    assert.equal(deck.slides.length, playbook(index).length);
    assert.equal(deck.slides[0].layout, 'cover');
    assert.equal(deck.slides.at(-1).layout, 'closing');
    assert.ok(deck.slides.some(slide => slide.layout === 'section'), `${spec.name}: one divider`);
    assert.ok(deck.slides.some(slide => slide.layout === 'statement' || slide.layout === 'quote'), `${spec.name}: one statement or quote`);
    for (const [slideIndex, slide] of deck.slides.entries()) {
      assert.equal(slide.design, undefined, `${spec.name} slide ${slideIndex + 1}: no per-slide design`);
      if (slideIndex > 0) assert.notEqual(slide.layout, deck.slides[slideIndex - 1].layout, `${spec.name} slide ${slideIndex + 1}: no layout twice in a row`);
    }
    assert.ok(deck.slides.filter(slide => ROLE_LAYOUTS.has(slide.layout)).length >= 4, `${spec.name}: role layouts`);
  }
  assert.deepEqual([...themes.keys()].sort(), ['gazette', 'night', 'studio']);
  for (const [theme, count] of themes) assert.ok(count >= 33, `${theme} draws ${count} decks`);
});

test('generated chart slides keep the chart large and every block inside the slide', () => {
  let beside = 0, full = 0;
  for (const [index, spec] of scenarioSpecs.entries()) {
    const { deck } = embeddedDeckFor(spec, index, catalogs);
    for (const [slideIndex, slide] of deck.slides.entries()) {
      if (slide.layout !== 'chart-beside' && slide.layout !== 'chart') continue;
      const kinds = slide.blocks.map(block => Object.keys(block)[0]);
      if (slide.layout === 'chart-beside') { beside++; assert.deepEqual(kinds, ['chart', 'text']); } else full++;
      assert.match(JSON.stringify(slide.blocks), /"chart":{.*"alt":"/, `${spec.name} slide ${slideIndex + 1}: the chart has an alt`);
      const context = resolveSlideContext(deck, slideIndex, { catalogs: [gallery] });
      const geometry = composeSlide(slide, context.options);
      const chart = geometry.items.find(item => item.type === 'chart');
      assert.ok(chart, 'the chart is composed');
      assert.ok(chart.box.height >= geometry.height * 0.4, `${spec.name} slide ${slideIndex + 1}: chart height ${chart.box.height}`);
      for (const item of geometry.items) {
        assert.ok(item.box.x >= 0 && item.box.y >= 0 && item.box.x + item.box.width <= geometry.width + .01 && item.box.y + item.box.height <= geometry.height + .01, 'content stays in slide bounds');
      }
    }
  }
  assert.equal(beside, 80, 'chart-beside slides');
  assert.equal(full, 40, 'full-width chart slides');
});
