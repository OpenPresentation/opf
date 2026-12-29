import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';

// Opening a text on the slide must not move it: with the boxes and the caret hidden, the slide has the same pixels before the click,
// while the text is open and after Escape, for every kind of text (a metric and code used to be swapped for the browser's own text, about
// a pixel off). The box around the text keeps its place and size too, and the caret is on the drawn characters.
const faces = (await loadFonts({pack: 'office'})).registry.embeddedFonts.filter((face) => /^Roboto/.test(face.family) && !face.italic);
const bundled = await build({stdin: {resolveDir: fileURLToPath(new URL('../', import.meta.url)), contents: `
  import {createEditorSession} from './dist/index.js';
  import {createCanvasEditor} from './dist/canvas.js';
  import {loadFonts} from '@openpresentation/opf-render/fonts-browser';
  import {gallery} from '@openpresentation/gallery';
  window.mount = async (deck, faces) => {
    window.errors = [];
    const fonts = await loadFonts({faces: faces.map((face) => ({...face, data: Uint8Array.from(atob(face.dataUrl.split(',')[1]), (c) => c.charCodeAt(0))})), substitutionPolicy: 'visual', fallbackFamily: 'Roboto'});
    window.session = createEditorSession(deck, {catalogs: [gallery]});
    window.canvas = createCanvasEditor(document.querySelector('#canvas'), {editor: session, fonts, onError: (error) => errors.push(error.message)});
    await canvas.ready;
  };
  window.targetOf = (path) => document.querySelector('[data-canvas-target][data-opf-path="' + path + '"]');
  window.boxOf = (path) => { const box = targetOf(path).querySelector(':scope > .opf-selection').getBoundingClientRect(); return [box.x, box.y, box.width, box.height]; };
  // The largest distance between a drawn character and where the open input has it.
  window.caretDrift = (path) => {
    const input = document.querySelector('.opf-inline-input'), css = getComputedStyle(input), at = input.getBoundingClientRect(), copy = document.createElement('div');
    for (const name of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'textAlign', 'textRendering', 'tabSize', 'direction', 'paddingLeft', 'paddingRight', 'boxSizing']) copy.style[name] = css[name];
    Object.assign(copy.style, {position: 'fixed', left: at.left + 'px', top: at.top + 'px', width: at.width + 'px', whiteSpace: css.whiteSpace, overflowWrap: 'break-word', visibility: 'hidden'});
    copy.textContent = input.value; document.body.append(copy);
    const box = (node, index) => { const range = document.createRange(); range.setStart(node, index); range.setEnd(node, index + 1); return range.getBoundingClientRect(); };
    let drift = 0, count = 0;
    for (const span of targetOf(path).querySelectorAll('tspan[data-opf-text-start]')) for (let k = 0; k < span.textContent.length; k++) {
      if (!span.textContent[k].trim()) continue;
      drift = Math.max(drift, Math.abs(box(span.firstChild, k).left - box(copy.firstChild, Number(span.dataset.opfTextStart) + k).left)); count++;
    }
    copy.remove();
    return {drift, count};
  };`}, bundle: true, platform: 'browser', format: 'iife', write: false, minify: true, logLevel: 'error'});

const list = 'slides.0.blocks.0.list', number = 'slides.0.blocks.1.metric';
const deck = {name: 'Stays put', design: {fontScheme: 'roboto'}, slides: [
  {title: 'This slide is yours to write', blocks: [{list: ['Click a line and type', 'Press Enter for a new line', 'Change the number too']}, {metric: {value: '24%', label: 'more orders than last year'}}]},
  {title: 'Numbers', blocks: [{metric: {value: 42, unit: 'ms', delta: '+12%', label: 'to open a file', description: 'Measured on the slowest of our test machines, with every font already loaded'}}, {metric: {value: 1250000, format: 'short', label: 'files'}}]},
  {title: 'Code', blocks: [{code: {language: 'js', filename: 'total.js', source: 'const total = 12;\n\n\treturn total;'}}, {table: {columns: ['Name', 'Count'], rows: [['North', '12']]}}]},
]};
const browser = await chromium.launch({channel: process.platform === 'win32' ? 'msedge' : undefined});
try {
  const page = await browser.newPage({viewport: {width: 1040, height: 640}}), failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.setContent('<style>body{margin:20px}.quiet .opf-inline-input{caret-color:transparent!important}.quiet .opf-selection{opacity:0!important}.quiet .opf-canvas-overlay button{visibility:hidden}</style><div id="canvas" style="width:1000px"></div>');
  await page.addScriptTag({content: bundled.outputFiles[0].text});
  await page.evaluate(([deck, faces]) => mount(deck, faces), [deck, faces]);
  const picture = async () => (await page.locator('#canvas').screenshot()).toString('base64');
  // The largest difference of a color channel between two pictures. A browser may round an edge pixel by a step or two between two paints;
  // text a tenth of a pixel off differs by far more.
  const changed = (before, after) => page.evaluate(async (pictures) => {
    const [a, b] = await Promise.all(pictures.map(async (data) => {
      const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
      const sheet = Object.assign(document.createElement('canvas'), {width: image.width, height: image.height}), context = sheet.getContext('2d');
      context.drawImage(image, 0, 0); return context.getImageData(0, 0, image.width, image.height).data;
    }));
    let most = a.length === b.length ? 0 : 255;
    for (let k = 0; k < Math.min(a.length, b.length); k++) most = Math.max(most, Math.abs(a[k] - b[k]));
    return most;
  }, [before, after]);
  const center = (path) => page.evaluate((path) => { const box = targetOf(path).querySelector('text').getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; }, path);
  const quiet = (on) => page.evaluate((on) => document.body.classList.toggle('quiet', on), on);
  const color = () => page.locator('.opf-inline-input').evaluate((node) => getComputedStyle(node).color);

  let checked = 0;
  for (let slide = 0; slide < deck.slides.length; slide++) {
    await page.evaluate((slide) => canvas.setSlide(slide), slide);
    const paths = await page.evaluate(() => [...document.querySelectorAll('[data-canvas-target]')].filter((node) => node.querySelector('text') && !node.querySelector('[data-canvas-target]')).map((node) => node.dataset.opfPath));
    for (const path of paths) {
      // A formatted number opens as the number itself, so its text does change.
      if (path === 'slides.1.blocks.1.metric.value') continue;
      await quiet(true); await page.mouse.move(1, 1);
      const before = await picture(), box = await page.evaluate((path) => boxOf(path), path);
      await page.mouse.click(...await center(path)); await page.mouse.move(1, 1);
      assert.equal(await page.evaluate(() => canvas.editingPath), path);
      assert.ok(await changed(before, await picture()) <= 8, `${path}: the slide looks the same while the text is open (${await changed(before, await picture())} of 255)`);
      assert.deepEqual(await page.evaluate((path) => boxOf(path), path), box, `${path}: the box keeps its place and size`);
      const caret = await page.evaluate((path) => caretDrift(path), path);
      if (/metric|code/.test(path)) assert.ok(caret.count > 0, `${path}: compared characters`);
      assert.ok(caret.drift < 1.5, `${path}: the caret is on the drawn characters (${caret.drift}px)`);
      await page.keyboard.press('Escape');
      assert.ok(await changed(before, await picture()) <= 8, `${path}: the slide looks the same after the text closes`);
      checked++;
    }
  }
  assert.ok(checked >= 14, `${checked} texts checked`);

  // One box at a time: the pointer on a line of a list shows the line's box, not the list's as well; the lines are rows of one width.
  await quiet(false); await page.evaluate(() => canvas.setSlide(0));
  await page.mouse.move(...await center(`${list}.1`));
  const stroke = (path) => page.evaluate((path) => getComputedStyle(targetOf(path).querySelector(':scope > .opf-selection')).stroke, path);
  const none = ['none', 'transparent', 'rgba(0, 0, 0, 0)'];
  assert.ok(!none.includes(await stroke(`${list}.1`)));
  assert.ok(none.includes(await stroke(list)), 'the list around the line shows no box');
  const rows = await page.evaluate((list) => [0, 1, 2].map((line) => boxOf(`${list}.${line}`)), list);
  for (const row of rows) assert.ok(Math.abs(row[0] - rows[0][0]) < 0.5 && Math.abs(row[2] - rows[0][2]) < 0.5, 'the lines share one left edge and one width');

  // Typing in a number shows on the slide; a number that is not one yet shows in the input, and Escape brings the number back.
  await page.mouse.click(...await center(`${number}.value`)); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('31%');
  await page.waitForFunction((path) => targetOf(path).textContent === '31%', `${number}.value`);
  assert.equal(await color(), 'rgba(0, 0, 0, 0)', 'the drawn number is the one seen');
  await page.keyboard.press('ControlOrMeta+Enter');
  assert.equal(await page.evaluate((path) => session.get(path), `${number}.value`), '31%');
  await page.evaluate(() => canvas.setSlide(1));
  await page.mouse.click(...await center('slides.1.blocks.0.metric.value')); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('-');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.opf-inline-input')).color !== 'rgba(0, 0, 0, 0)');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => targetOf('slides.1.blocks.0.metric.value').textContent), '42');
  // The formatted number shows itself, in its own box only.
  const formatted = 'slides.1.blocks.1.metric.value';
  await page.mouse.click(...await center(formatted));
  assert.notEqual(await color(), 'rgba(0, 0, 0, 0)');
  assert.ok(none.includes(await stroke(formatted)), 'the input draws the box');
  await page.keyboard.press('Escape');
  assert.deepEqual(failures, []);
  console.log(`Text stays put: ${checked} texts keep every pixel, their box and their caret when they open and close.`);
} finally { await browser.close(); }
