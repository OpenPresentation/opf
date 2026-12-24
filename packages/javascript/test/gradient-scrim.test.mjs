import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartSeriesLabelColor, chartTextBackdrop, chartTextColor, colorContrast, composeSlide, slideChartBackdrop } from '../dist/composition.js';
import { resolveSlideContext } from '../dist/index.js';

// opf#1783: a chart on a gradient no text color reads on gets the automatic scrim a chart on a picture has.
const chart = { type: 'column', data: { columns: ['Season', 'Riders'], rows: [['Spring', 420], ['Winter', 300]] } };
const gradient = (from, to) => ({ type: 'gradient', gradient: { angle: 0, stops: [{ color: from, position: 0 }, { color: to, position: 1 }] } });
const compose = (slide, design = {}) => {
  const context = resolveSlideContext({ name: 'Riders', language: 'en-US', design: { theme: 'studio', ...design }, slides: [{ title: 'Ferry riders', ...slide }] }, 0);
  return { result: composeSlide(context.slide, context.options), roles: context.options.roles };
};
const stops = [{ color: '#FFFFFF', position: 0 }, { color: '#0B1B33', position: 1 }];

test('a chart on a light-to-dark gradient reads through one scrim, on light and dark slides', () => {
  for (const variant of ['light1', 'dark1']) {
    const { result, roles } = compose({ chart, design: { variant, background: gradient('#FFFFFF', '#0B1B33') } });
    assert.equal(result.backgroundScrims.length, 1, variant);
    const [scrim] = result.backgroundScrims, box = result.items.find((item) => item.field === 'chart').box;
    assert.equal(scrim.basis, 'known');
    assert.equal(scrim.path, 'slides.0.design.background');
    assert.ok(scrim.opacity > 0 && scrim.opacity < 0.8, `the lowest opacity that reads, ${scrim.opacity}`);
    assert.ok(scrim.text.y <= box.y && scrim.text.y + scrim.text.height >= box.y + box.height, 'the whole chart is covered');
    const backdrop = chartTextBackdrop({}, slideChartBackdrop({ kind: 'gradient', stops }), result.backgroundScrims);
    const text = chartTextColor(roles.background, backdrop, roles.neutrals.chartText.hex, roles.text);
    for (const color of backdrop) assert.ok(colorContrast(text, color) >= 4.5, `${variant}: ${text} on ${color}`);
  }
});

test('a deck background counts too, and nothing else gets a scrim', () => {
  const wide = gradient('#FFFFFF', '#0B1B33');
  assert.equal(compose({ chart }, { background: wide }).result.backgroundScrims.length, 1);
  assert.equal(compose({ chart, design: { background: gradient('#FFFFFF', '#E5E9F0') } }).result.backgroundScrims, undefined, 'a light gradient');
  assert.equal(compose({ chart: { ...chart, colorContrast: 'as-written' }, design: { background: wide } }).result.backgroundScrims, undefined, 'as written');
  assert.equal(compose({ chart, design: { background: wide, surface: 'card' } }).result.backgroundScrims, undefined, 'on a card');
  assert.equal(compose({ text: 'No chart here', design: { background: wide } }).result.backgroundScrims, undefined, 'no chart');
});

test("a chart's text on a picture's scrim is measured through it; its marks and a picture surface are not", () => {
  const scrims = [{ form: 'panel', color: '#29343C', opacity: 1 }, { form: 'band', color: '#29343C', opacity: 0.7 }];
  const backdrop = chartTextBackdrop({}, 'unmeasurable', scrims);
  assert.equal(backdrop.length, 2);
  assert.ok(backdrop.every((color) => colorContrast(chartTextColor('#29343C', backdrop, '#C7B489', '#F8F5EF'), color) >= 4.5));
  assert.equal(chartTextBackdrop({ blockSurface: 0 }, 'unmeasurable', scrims), 'unmeasurable');
  assert.equal(chartTextBackdrop({}, 'unmeasurable', undefined), 'unmeasurable');
  assert.equal(slideChartBackdrop({ kind: 'picture' }), 'unmeasurable');
});

test('a series name reads on every color under the chart, in the hue of its line', () => {
  for (const variant of ['light1', 'dark1']) {
    const { result, roles } = compose({ chart: { ...chart, type: 'line' }, design: { variant, background: gradient('#FFFFFF', '#0B1B33') } });
    const backdrop = chartTextBackdrop({}, slideChartBackdrop({ kind: 'gradient', stops }), result.backgroundScrims);
    for (const series of ['#0A7F64', '#5B9E74', '#F2B705']) {
      const name = chartSeriesLabelColor(roles.background, series, backdrop);
      for (const color of backdrop) assert.ok(colorContrast(name, color) >= 4.5, `${variant}: ${name} on ${color}`);
    }
  }
  assert.equal(chartSeriesLabelColor('#FFFFFF', '#0A4D3C', ['#FFFFFF', '#C8CCD2']), '#0A4D3C', 'a color that reads stays');
  const one = chartSeriesLabelColor('#FFFFFF', '#5B9E74');
  for (const backdrop of [undefined, 'unmeasurable', ['#FFFFFF']]) assert.equal(chartSeriesLabelColor('#FFFFFF', '#5B9E74', backdrop), one);
  // No shade reads on white and on black: the best weakest contrast, never worse than the series color.
  const best = chartSeriesLabelColor('#FFFFFF', '#F2E205', ['#FFFFFF', '#000000']), low = (color) => Math.min(colorContrast(color, '#FFFFFF'), colorContrast(color, '#000000'));
  assert.ok(low(best) > low('#F2E205'));
});
