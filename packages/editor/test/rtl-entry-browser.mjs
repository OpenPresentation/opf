import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';

// opf#1458: the inline input with right-to-left text. A Hebrew and an Arabic heading, start, center and end aligned: the input's glyphs
// stand on the drawn ones, a press places the caret at the pressed letter, and the arrow keys, Home, End and typing act on the drawn lines.
const faces = (await loadFonts({ pack: 'office' })).registry.embeddedFonts.filter((face) => face.family === 'Roboto' && [400, 700].includes(face.weight) && !face.italic);
const bundled = await build({stdin: {resolveDir: fileURLToPath(new URL('../', import.meta.url)), contents: `
  import {createEditorSession} from './dist/index.js';
  import {createCanvasEditor} from './dist/canvas.js';
  import {inputWrapWidth} from './dist/input-wrap.js';
  import { loadFonts } from '@openpresentation/opf-render/fonts-browser';
  import { gallery as defaultCatalog } from '@openpresentation/gallery';
  window.mountClickEntry = async ({deck, faces, options = {}}) => {
    window.cv?.destroy(); window.fonts?.dispose();
    window.events = {selects: [], errors: [], commits: [], cancels: []};
    window.fonts = await loadFonts({ faces: faces.map((face) => ({...face, data: Uint8Array.from(atob(face.dataUrl.split(',')[1]), (c) => c.charCodeAt(0))})), substitutionPolicy: 'visual', fallbackFamily: 'Roboto', scripts: ['Hebr', 'Arab'], scriptBaseUrl: 'http://fonts.test/script/', lazyFontsBaseUrl: 'http://fonts.test/lazy/' });
    window.editor = createEditorSession(deck, {rejectInvalid: true, catalogs: [defaultCatalog]});
    window.cv = createCanvasEditor(document.querySelector('#canvas'), {editor, fonts, ...options,
      onSelect: (event) => events.selects.push(event.path), onError: (error) => events.errors.push(error.message),
      onCommit: (event) => events.commits.push(event.path), onCancel: (event) => events.cancels.push(event.path)});
    await cv.ready;
  };
  // Client point of one rendered character of a traced text target: 'left' and 'right' click its two halves.
  window.charPoint = (path, needle, k = 0, side = 'left') => {
    const target = document.querySelector('[data-canvas-target][data-opf-path="' + path + '"]');
    const node = [...target.querySelectorAll('text,tspan')].find((n) => n.firstChild?.nodeType === 3 && n.textContent.includes(needle));
    if (!node) throw Error('No rendered line contains ' + JSON.stringify(needle));
    const index = node.textContent.indexOf(needle) + k, range = document.createRange();
    range.setStart(node.firstChild, index); range.setEnd(node.firstChild, index + 1);
    const box = range.getBoundingClientRect();
    return {x: box.left + box.width * (side === 'left' ? 0.25 : 0.75), y: box.top + box.height / 2, width: box.width, left: box.left, right: box.right, top: box.top, bottom: box.bottom};
  };
  window.inputWrapWidth = inputWrapWidth;
  // Client box of one character of the open input, from a hidden copy laid out like it (the browser places the input's own glyphs there).
  window.inputCharBox = (needle, k = 0) => {
    const input = document.activeElement, cs = getComputedStyle(input), rect = input.getBoundingClientRect(), mirror = document.createElement('div');
    for (const name of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textAlign', 'textRendering', 'fontKerning', 'tabSize', 'direction',
      'paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom', 'borderLeftWidth', 'borderRightWidth', 'borderTopWidth', 'borderBottomWidth', 'borderStyle', 'boxSizing'])
      mirror.style[name] = cs[name];
    Object.assign(mirror.style, {position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', margin: '0', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word'});
    mirror.textContent = input.value;
    document.body.append(mirror);
    const index = input.value.indexOf(needle) + k, range = document.createRange();
    range.setStart(mirror.firstChild, index); range.setEnd(mirror.firstChild, index + 1);
    const box = range.getBoundingClientRect();
    mirror.remove();
    return {left: box.left, right: box.right};
  };
  // The look of the open input, and the rows a plain greedy textarea of the same box would give a prefix of its text.
  window.inputLook = (greedyPrefix) => {
    const input = document.activeElement;
    if (!input || input.className !== 'opf-inline-input') return null;
    const cs = getComputedStyle(input), path = cv.editingPath, target = document.querySelector('[data-canvas-target][data-opf-path="' + path + '"]');
    const probe = document.createElement('textarea');
    Object.assign(probe.style, {position: 'absolute', visibility: 'hidden', margin: '0', padding: '0', border: '0', overflow: 'hidden', height: '1px', width: input.style.width,
      fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing});
    input.parentNode.append(probe);
    probe.value = greedyPrefix ?? input.value;
    const greedyRows = Math.round(probe.scrollHeight / parseFloat(cs.lineHeight));
    probe.remove();
    const anchors = [...target.querySelectorAll('text')].map((node) => node.getAttribute('text-anchor'));
    return {padLeft: parseFloat(cs.paddingLeft), padRight: parseFloat(cs.paddingRight), visible: cs.color !== 'rgba(0, 0, 0, 0)', targetOpacity: getComputedStyle(target).opacity,
      greedyRows, anchors, clipped: input.scrollHeight > input.clientHeight + 1, rows: Math.round(input.scrollHeight / parseFloat(cs.lineHeight)), drawnLines: anchors.length, width: parseFloat(input.style.width)};
  };
  window.inputState = () => {
    const input = document.activeElement;
    if (!input || !/^(opf-inline-input|opf-rich-input)$/.test(input.className)) return null;
    return {kind: input.className, start: input.selectionStart, end: input.selectionEnd, direction: input.selectionDirection, value: input.value, editing: cv.editingPath};
  };`}, bundle: true, platform: 'browser', format: 'iife', write: false, minify: true});


const headings = {
  he: {text: 'הפיילוט מתרחב לארבעה צוותים בחודש ינואר הקרוב', scheme: 'noto-sans-hebrew'},
  ar: {text: 'يتوسع المشروع التجريبي إلى أربعة فرق في شهر يناير القادم', scheme: 'noto-naskh-arabic'}
};
const browser = await chromium.launch({channel: process.platform === 'win32' ? 'msedge' : undefined});
const errors = [];
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 1200}});
  page.on('pageerror', (error) => errors.push(error.message));
  // The script faces from the installed packages, as a host serves them.
  await page.route('http://fonts.test/**', async (route) => {
    const file = route.request().url().replace('http://fonts.test/script/', '../node_modules/@expo-google-fonts/').replace('http://fonts.test/lazy/', '../../render/fonts/');
    await route.fulfill({body: await readFile(new URL(decodeURIComponent(file), import.meta.url)), contentType: 'font/ttf', headers: {'access-control-allow-origin': '*'}});
  });
  // A localhost page: the font loader checks each file's SHA-256, which needs a secure context.
  await page.route('http://localhost/', (route) => route.fulfill({contentType: 'text/html', body: '<!doctype html><div id="canvas" style="width:1000px;margin:20px"></div>'}));
  await page.goto('http://localhost/');
  await page.addScriptTag({content: bundled.outputFiles[0].text});
  for (const [language, {text, scheme}] of Object.entries(headings)) {
    const deck = {name: 'Right to left', language, design: {fontScheme: scheme}, slides: ['start', 'center', 'end'].map((align) => ({layout: 'statement', title: text, design: {title: {align}}}))};
    await page.evaluate((args) => mountClickEntry(args), {deck, faces, options: {}});
    for (const [index, align] of ['start', 'center', 'end'].entries()) {
      await page.evaluate((i) => cv.setSlide(i), index);
      const path = `slides.${index}.title`, where = `${language} ${align}`;
      const target = page.locator(`[data-canvas-target][data-opf-path="${path}"] text`);
      const drawnLines = () => target.evaluateAll((nodes) => nodes.map((node) => node.textContent.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim()));
      const paint = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const state = () => page.evaluate(() => inputState());
      const point = (needle, k, side) => page.evaluate((args) => charPoint(...args), [path, needle, k, side]);
      const lines = await drawnLines(), second = text.indexOf(lines[1]);
      assert.equal(lines.length, 2, `${where}: the fixture heading is drawn in two lines (saw ${JSON.stringify(lines)})`);
      const report = [];
      // The right half of a right-to-left letter is its start.
      const words = [lines[0].split(' ')[0], lines[0].split(' ')[1], lines[1].split(' ')[0], lines[1].split(' ').at(-1)];
      for (const word of words) for (const [k, side] of [[0, 'right'], [0, 'left'], [1, 'right'], [word.length - 1, 'left']]) {
        const at = await point(word, k, side);
        await page.mouse.click(at.x, at.y);
        const got = await state(), expected = text.indexOf(word) + k + (side === 'left' ? 1 : 0);
        if (got?.start !== expected || got.end !== expected) report.push(`press ${word}+${k} ${side}: ${got?.start} for ${expected}`);
      }
      for (const word of words) {
        const drawn = await point(word, 0), typed = await page.evaluate((args) => inputCharBox(...args), [word, 0]);
        if (Math.abs(typed.left - drawn.left) > 1.5 || Math.abs(typed.right - drawn.right) > 1.5) report.push(`glyph ${word}: input ${typed.left.toFixed(1)}-${typed.right.toFixed(1)}, drawn ${drawn.left.toFixed(1)}-${drawn.right.toFixed(1)}`);
      }
      const press = async (key, expected) => { await page.keyboard.press(key); const got = (await state()).start; if (got !== expected) report.push(`${key}: ${got} for ${expected}`); };
      const middle = await point(words[2], 1, 'right');
      await page.mouse.click(middle.x, middle.y);
      await press('ArrowLeft', second + 2);
      await press('ArrowRight', second + 1);
      await press('Home', second);
      await press('End', text.length);
      await page.keyboard.press('ArrowUp');
      // The end of the first line and the start of the second are the same offset.
      if ((await state()).start > second) report.push('ArrowUp stays on the second line');
      await page.keyboard.press('Control+End');
      await page.keyboard.type(` ${words[0]}`);
      await paint(); await paint();
      const typed = (await state()).value, after = await drawnLines();
      if (typed !== `${text} ${words[0]}`) report.push(`typed ${typed}`);
      if (after.join(' ') !== typed) report.push(`drawn after typing ${JSON.stringify(after)}`);
      await page.evaluate(() => cv.cancel());
      await paint();
      assert.deepEqual(report, [], where);
      assert.deepEqual(await page.evaluate(() => events.errors), [], where);
    }
  }
} finally { await browser.close(); }
assert.deepEqual(errors, []);
console.log('The inline input follows drawn Hebrew and Arabic headings, start, center and end aligned.');
