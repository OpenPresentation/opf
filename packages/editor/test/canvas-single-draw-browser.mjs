// One redraw of the canvas composes its slide once: a keystroke draws the slide once and places the text input from that drawing, saving a
// text edit shows the drawing that checked it, and a resize composes nothing. The renderer's entry points are counted, so no runner's speed
// matters (the font check before a draw lays the edited slide out by itself; it is not counted here). What is shown stays what a clean draw of the document gives.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';

const faces = (await loadFonts({ pack: 'office' })).registry.embeddedFonts.filter((face) => face.family === 'Roboto' && [400, 700].includes(face.weight) && !face.italic);
// Every entry of the renderer that composes a slide, counted where the canvas calls it, and every check of the whole deck (core's `validate`).
const counted = { name: 'count-draws', setup(builder) {
  builder.onResolve({ filter: /^@openpresentation\/opf-render\/svg$/ }, (args) => (args.pluginData?.real ? undefined : { path: 'counted-svg', namespace: 'counted' }));
  builder.onLoad({ filter: /.*/, namespace: 'counted' }, () => ({ resolveDir: fileURLToPath(new URL('../', import.meta.url)), contents: `
    import * as real from 'real-svg';
    export * from 'real-svg';
    const count = (name) => (...args) => { (window.draws ??= []).push(name); if (name === 'drawSlide' && window.refuse) throw Object.assign(new Error('OPF validation failed.'), { code: 'invalid-opf', findings: [{ severity: 'error', message: window.refuse }] }); return real[name](...args); };
    export const toSvg = count('toSvg'), drawSlide = count('drawSlide'), resolvePresentation = count('resolvePresentation');
  ` }));
  builder.onResolve({ filter: /^@openpresentation\/opf$/ }, (args) => (args.pluginData?.real ? undefined : { path: 'counted-core', namespace: 'core' }));
  builder.onLoad({ filter: /.*/, namespace: 'core' }, () => ({ resolveDir: fileURLToPath(new URL('../', import.meta.url)), contents: `
    import * as real from 'real-core';
    export * from 'real-core';
    export const validate = (...args) => { window.deckChecks = (window.deckChecks ?? 0) + 1; return real.validate(...args); };
  ` }));
  builder.onResolve({ filter: /^real-core$/ }, (args) => builder.resolve('@openpresentation/opf', { resolveDir: args.resolveDir, kind: args.kind, pluginData: { real: true } }));
  builder.onResolve({ filter: /^real-svg$/ }, (args) => builder.resolve('@openpresentation/opf-render/svg', { resolveDir: args.resolveDir, kind: args.kind, pluginData: { real: true } }));
} };
const bundled = await build({ plugins: [counted], stdin: { resolveDir: fileURLToPath(new URL('../', import.meta.url)), contents: `
  import { createEditorSession } from './dist/index.js';
  import { createCanvasEditor } from './dist/canvas.js';
  import { loadFonts } from '@openpresentation/opf-render/fonts-browser';
  import { gallery } from '@openpresentation/gallery';
  window.mount = async ({ deck, session = {} }) => {
    window.cv?.destroy();
    window.errors = [];
    window.editor = createEditorSession(deck, { rejectInvalid: true, catalogs: [gallery], ...session });
    window.cv = createCanvasEditor(document.querySelector('#canvas'), { editor, fonts, onError: (error) => errors.push(error.message), onRender: (event) => { window.shown = event; } });
    await cv.ready;
  };
  window.start = async (faces) => {
    window.fonts = await loadFonts({ faces: faces.map((face) => ({ ...face, data: Uint8Array.from(atob(face.dataUrl.split(',')[1]), (c) => c.charCodeAt(0)) })), substitutionPolicy: 'visual', fallbackFamily: 'Roboto' });
  };
` }, bundle: true, platform: 'browser', format: 'iife', write: false, conditions: ['browser'], logLevel: 'error' });

const rows = Array.from({ length: 6 }, (_, row) => [`Region ${row + 1}`, String(row * 7), String(row * 11)]);
const deck = { name: 'Single draw', language: 'en-US', design: { theme: 'studio', fontScheme: 'roboto' }, slides: [
  { id: 'one', title: 'Results by region', table: { columns: ['Region', 'Q1', 'Q2'], rows } },
  { id: 'two', title: 'Second slide', text: 'Words to edit' },
  { id: 'three', title: 'Rich text', text: [{ text: 'Bold', bold: true }, { text: ' and plain' }] },
] };
const browser = await chromium.launch({ channel: process.platform === 'win32' && !process.env.CI ? 'msedge' : undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
  await page.setContent('<!doctype html><meta charset="utf-8"><body style="margin:0"><div id="canvas" style="width:900px"></div></body>');
  await page.addScriptTag({ content: bundled.outputFiles[0].text });
  await page.evaluate((list) => window.start(list), faces);
  const frame = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const draws = async (act) => { await frame(); await page.evaluate(() => { window.draws = []; window.deckChecks = 0; }); await act(); await frame(); return page.evaluate(() => window.draws); };
  // The input's box and the geometry the canvas reports, now and after a clean draw of the same document.
  const place = () => page.evaluate(() => { const box = document.querySelector('.opf-inline-input')?.getBoundingClientRect(); return { box: box && [box.x, box.y, box.width, box.height], geometry: JSON.stringify(shown.geometry), slide: document.querySelector('.opf-canvas-preview svg').outerHTML }; });

  for (const { slide, path, text } of [
    { slide: 0, path: 'slides.0.title', text: ' x' },
    { slide: 0, path: 'slides.0.table.rows.2.0', text: ' x' },
    { slide: 1, path: 'slides.1.text', text: ' x' },
    { slide: 2, path: 'slides.2.text', text: ' x' },
  ]) {
    await page.evaluate((options) => window.mount(options), { deck });
    await page.evaluate((index) => cv.setSlide(index), slide);
    assert.deepEqual(await draws(() => page.evaluate((target) => cv.beginEdit(target), path)), [], `${path}: opening the editor composes nothing`);
    assert.equal(await page.evaluate(() => cv.editingPath), path);
    await page.keyboard.press('End');
    for (const key of text) {
      assert.deepEqual(await draws(() => page.keyboard.press(key === ' ' ? 'Space' : key)), ['drawSlide'], `${path}: a keystroke draws the slide once`);
      assert.equal(await page.evaluate(() => window.deckChecks), 2, `${path}: a keystroke checks the deck twice, for its fonts and for its drawing`);
    }
    assert.deepEqual(await draws(() => page.evaluate(() => { document.querySelector('#canvas').style.width = '800px'; })), [], `${path}: a resize composes nothing`);
    await page.evaluate(() => { document.querySelector('#canvas').style.width = '900px'; });
    await frame();
    const typed = await place();
    await page.evaluate(() => cv.render(shown.presentation));
    assert.deepEqual(await place(), typed, `${path}: the input and the slide are where a clean draw puts them`);
    assert.deepEqual(await draws(() => page.evaluate(() => cv.commit())), ['drawSlide'], `${path}: saving draws the slide once`);
    const saved = await place();
    assert.match(JSON.stringify(await page.evaluate((target) => editor.get(target), path)), / x/, `${path}: the text was saved`);
    await page.evaluate(() => cv.render());
    const clean = await place();
    assert.equal(saved.geometry, clean.geometry, `${path}: the saved slide's geometry is a clean draw's`);
    assert.equal(saved.slide, clean.slide, `${path}: the saved slide is a clean draw's`);
    assert.deepEqual(await page.evaluate(() => window.errors), []);
  }

  // A draft the renderer refuses is reported in the words of its first finding; the last good drawing stays, and the edit cannot be saved.
  await page.evaluate((options) => window.mount(options), { deck });
  await page.evaluate(() => cv.beginEdit('slides.0.title'));
  const before = await place();
  await page.evaluate(() => { window.refuse = 'A title like this is refused.'; });
  await page.keyboard.press('End');
  await page.keyboard.press('x');
  await frame();
  assert.equal(await page.evaluate(() => cv.commit()), false);
  assert.deepEqual(await page.evaluate(() => [...new Set(window.errors)]), ['A title like this is refused.']);
  assert.equal((await place()).slide, before.slide);
  await page.evaluate(() => { window.refuse = null; });
  assert.deepEqual(await draws(() => page.evaluate(() => cv.commit())), ['drawSlide'], 'and it can be saved once it is accepted');
  assert.equal(await page.evaluate(() => editor.get('slides.0.title')), 'Results by regionx');

  // Undo and a slide change draw once too.
  assert.deepEqual(await draws(() => page.evaluate(() => editor.undo())), ['drawSlide'], 'undo');
  assert.deepEqual(await draws(() => page.evaluate(() => cv.setSlide(1))), ['drawSlide'], 'a slide change');

  // A session that changes more than the edit (here the deck's name follows its opening title) is drawn as it is, not as it was checked.
  await page.evaluate((options) => window.mount(options), { deck: { ...deck, slides: [{ id: 'one', title: 'Opening', text: 'Words' }] }, session: { nameFromOpeningTitle: true } });
  await page.evaluate(() => cv.beginEdit('slides.0.title'));
  await page.keyboard.press('End');
  await page.keyboard.press('x');
  assert.deepEqual(await draws(() => page.evaluate(() => cv.commit())), ['drawSlide', 'drawSlide'], 'a renamed deck is drawn again');
  assert.equal(await page.evaluate(() => editor.presentation.name), 'Openingx');
  assert.equal(await page.evaluate(() => shown.presentation.name), 'Openingx');
  assert.deepEqual(await page.evaluate(() => window.errors), []);
  console.log('canvas single draw browser: typing, saving, resizing, undo and slide changes compose the slide at most once');
} finally {
  await browser.close();
}
