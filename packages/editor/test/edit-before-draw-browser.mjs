// A text opened for editing while its slide's fonts are still loading is edited on the slide, once the slide is drawn: never in the
// properties panel. Adding a slide from the "+" menu does this when the new slide needs a face the deck did not (a list after a title slide).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import { buildStyles } from '../scripts/build-styles.mjs';

const faces = (await loadFonts({ pack: 'office' })).registry.embeddedFonts.filter((face) => face.family === 'Roboto' && [400, 700].includes(face.weight) && !face.italic);
const bundled = await build({ stdin: { resolveDir: fileURLToPath(new URL('../', import.meta.url)), contents: `
  import { createCanvasEditor } from './src/canvas.js';
  import { createEditorSession } from './src/index.js';
  import { createOpfEditor } from './src/workspace.js';
  import { gallery } from '@openpresentation/gallery';
  import { loadFonts } from '@openpresentation/opf-render/fonts-browser';
  window.opf = { createCanvasEditor, createEditorSession, createOpfEditor, gallery, loadFonts };
` }, bundle: true, platform: 'browser', format: 'iife', write: false, minify: true, logLevel: 'error' });
const { css } = await buildStyles(new URL('../src/styles/', import.meta.url));
const renderPackage = new URL('../', import.meta.resolve('@openpresentation/opf-render/fonts-node'));

const browser = await chromium.launch({ channel: process.platform === 'win32' && !process.env.CI ? 'msedge' : undefined });
const errors = [];
// Every page holds its lazily loaded faces back until `release()`, so the wait is as long as the test needs.
async function open(mount, deck) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  let hold = false, release = () => {}, gate = Promise.resolve();
  await page.route('https://opf.test/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body class="opf-ui" style="margin:0"><div id="host" style="height:780px"></div><input id="elsewhere"></body>' });
    if (hold) await gate;
    try { return await route.fulfill({ body: await readFile(new URL(`.${pathname}`, renderPackage)) }); } catch { return route.fulfill({ status: 404, body: '' }); }
  });
  await page.goto('https://opf.test/');
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: bundled.outputFiles[0].text });
  const block = () => { hold = true; gate = new Promise((resolve) => { release = () => { hold = false; resolve(); }; }); };
  if (mount === 'canvas') block();
  await page.evaluate(async ({ faces, deck, mount }) => {
    const { createCanvasEditor, createEditorSession, createOpfEditor, gallery, loadFonts } = window.opf;
    const fonts = await loadFonts({ faces: faces.map((face) => ({ ...face, data: Uint8Array.from(atob(face.dataUrl.split(',')[1]), (c) => c.charCodeAt(0)) })), substitutionPolicy: 'visual', fallbackFamily: 'Roboto', lazyFontsBaseUrl: 'https://opf.test/' });
    const host = document.getElementById('host');
    if (mount === 'canvas') {
      const editor = createEditorSession(deck, { rejectInvalid: true, catalogs: [gallery] });
      window.canvas = createCanvasEditor(host, { editor, fonts });
    } else window.workspace = createOpfEditor(host, { document: deck, catalogs: [gallery], fonts, layout: 'full', slideActions: 'starters', canvas: { titleEnterCommits: true } });
  }, { faces, deck, mount });
  return {
    page, block, release: () => release(),
    drawn: () => page.locator('.opf-canvas-preview > svg').waitFor(),
    state: () => page.evaluate(() => {
      const input = document.querySelector('.opf-inline-input');
      return { panel: !!document.querySelector('form[aria-label="Content properties"]'), loading: !!document.querySelector('.opf-canvas-fonts'), inline: input ? input.value : null, focused: !!input && document.activeElement === input, selected: input ? input.value.slice(input.selectionStart, input.selectionEnd) : null };
    }),
  };
}
const design = { theme: 'studio' };
const deck = { name: 'Wait', design, slides: [{ id: 'a', title: 'Quarterly review' }, { id: 'b', title: 'Second' }] };
const waiting = { panel: false, loading: true, inline: null, focused: false, selected: null };

try {
  // The canvas itself, opened and asked to edit before its first drawing.
  const cases = {
    async 'opens in place once drawn'({ page, release, drawn, state }) {
      await page.evaluate(() => window.canvas.beginEdit('slides.0.title'));
      assert.deepEqual(await state(), waiting);
      release(); await drawn();
      assert.deepEqual(await state(), { panel: false, loading: false, inline: 'Quarterly review', focused: true, selected: 'Quarterly review' });
    },
    async 'keeps what was typed during the wait'({ page, release, drawn, state }) {
      await page.evaluate(() => window.canvas.beginEdit('slides.0.title'));
      await page.keyboard.type('Plam'); await page.keyboard.press('Backspace'); await page.keyboard.type('n');
      release(); await drawn();
      assert.equal((await state()).inline, 'Plan');
      await page.keyboard.type(' B');
      await page.evaluate(() => window.canvas.commit());
      assert.equal(await page.evaluate(() => window.canvas.editor.get('slides.0.title')), 'Plan B');
    },
    async 'Escape gives the edit up'({ page, release, drawn, state }) {
      await page.evaluate(() => window.canvas.beginEdit('slides.0.title'));
      await page.keyboard.press('Escape');
      release(); await drawn();
      assert.equal((await state()).inline, null);
    },
    async 'does not take the focus back from another field'({ page, release, drawn, state }) {
      await page.evaluate(() => window.canvas.beginEdit('slides.0.title'));
      await page.locator('#elsewhere').focus();
      release(); await drawn();
      assert.equal((await state()).inline, null);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'elsewhere');
    },
    async 'is dropped when another slide is shown or the text changed'({ page, release, drawn, state }) {
      await page.evaluate(() => { window.canvas.beginEdit('slides.0.title'); window.canvas.setSlide(1); });
      await page.evaluate(() => { window.canvas.beginEdit('slides.1.title'); window.canvas.editor.set('slides.1.title', 'Changed'); });
      release(); await drawn();
      assert.equal((await state()).inline, null);
    },
  };
  const added = async () => {
    const view = await open('workspace', { ...deck, slides: [deck.slides[0]] });
    await view.drawn();
    view.block();
    await view.page.locator('.opf-thumbs-add').click();
    await view.page.getByRole('menuitem', { name: 'Bullets' }).click();
    assert.deepEqual(await view.state(), waiting, 'added slide: waits for its fonts');
    view.release();
    await view.page.locator('.opf-inline-input').waitFor();
    assert.deepEqual(await view.state(), { panel: false, loading: false, inline: 'New slide', focused: true, selected: 'New slide' }, 'added slide: its title is edited on the slide');
    await view.page.close();
  };
  await Promise.all([added(), ...Object.entries(cases).map(async ([name, run]) => {
    const view = await open('canvas', deck);
    try { await run(view); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
    await view.page.close();
  })]);
  assert.deepEqual(errors, []);
  console.log(`edit before draw: ${Object.keys(cases).length + 1} cases pass`);
} finally {
  await browser.close();
}
