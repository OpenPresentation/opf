import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';

// Real-browser check of the text entry gestures: a single press on editable text enters editing with the caret at the
// pressed character (PowerPoint / Google Slides), a press-drag selects a range, keyboard entry selects all, and
// `textEntry: "dblclick"` keeps the older gesture but still places the caret at the pointer.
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
    window.fonts = await loadFonts({ faces: faces.map((face) => ({...face, data: Uint8Array.from(atob(face.dataUrl.split(',')[1]), (c) => c.charCodeAt(0))})), substitutionPolicy: 'visual', fallbackFamily: 'Roboto' });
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

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP0cAAAAASUVORK5CYII=';
const wrapped = 'Wrapped subtitle  with double spaces and a tab\tinside and a long tail that must wrap over several lines of the subtitle placeholder because it is long, really long, so very long indeed';
const bullet = 'This is a fairly long bullet that will need to wrap across several lines of the placeholder because it is long, indeed and more words follow to reach a third line';
// A heading's lines are balanced (WI-4): "teams in" fits the first line and is drawn on the second.
const balanced = 'Scale the pilot to four teams in January.';
// Balanced lines for which no single wrap width gives the drawn breaks: the second line is too long for the first to take its first word and the first too short to
// hold what the third needs (core's balancer does not promise a width exists).
const unfit = 'Scale review more growth migration, platform strategy: we every security planning readiness review readiness customers security.';
const design = {fontScheme: 'roboto', footer: {center: {text: 'Confidential footer'}}};
const deck = {design, slides: [
  {title: 'Quarterly review of everything', subtitle: wrapped},
  {title: 'Centered heading here', subtitle: 'Short', design: {title: { align: 'center' }}},
  {title: 'Right aligned heading', design: {title: { align: 'end' }}},
  {title: 'Bullets', items: [bullet, 'Second bullet']},
  {title: 'Rich', text: [{text: 'Hello ', bold: true}, {text: 'world again', underline: true}]},
  {title: 'CRLF', text: 'line one\r\nline two\r\n\r\nline four  spaced'},
  {title: 'Media', composition: {mode: 'grid', columns: 2}, blocks: [
    {image: {src: png, alt: 'Sample image'}},
    {chart: {type: 'column', data: {columns: ['Quarter', 'Revenue'], rows: [['Q1', 12], ['Q2', 18]]}}},
    {text: 'Left placeholder text'},
    {text: 'Right placeholder text'},
  ]},
  {title: 'Numbers', blocks: [{table: {columns: ['Name', 'Amount'], rows: [['alpha', 12], ['beta', 18]]}}]},
  {layout: 'statement', title: balanced},
  {layout: 'statement', title: balanced, design: {title: { align: 'center' }}},
  {layout: 'statement', title: balanced, design: {title: { align: 'end' }}},
  {layout: 'statement', title: unfit},
  {layout: 'statement', title: 'Pneumonoultramicroscopicsilicovolcanoconiosis and Supercalifragilisticexpialidocious words'},
]};

const browser = await chromium.launch({channel: process.platform === 'win32' ? 'msedge' : undefined});
const errors = [], checks = [];
const done = (name) => checks.push(name);
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 1200}});
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setContent('<div id="canvas" style="width:1000px;margin:20px"></div>');
  await page.addScriptTag({content: bundled.outputFiles[0].text});
  const mount = async (options, value = deck) => { await page.evaluate((args) => mountClickEntry(args), {deck: value, faces, options}); };
  const slide = async (index) => { await page.evaluate((i) => cv.setSlide(i), index); };
  const paint = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const point = (path, needle, k, side) => page.evaluate((args) => charPoint(...args), [path, needle, k, side]);
  const state = () => page.evaluate(() => inputState());
  const value = (path) => page.evaluate((p) => editor.get(p), path);
  const flat = (text) => (typeof text === 'string' ? text : text.map((run) => run.text).join('')).replace(/\r\n|\r/g, '\n');
  const target = (path) => page.locator(`[data-canvas-target][data-opf-path="${path}"]`);
  const discard = async () => { await page.evaluate(() => cv.cancel()); await paint(); };
  // One press on a character half must leave a collapsed caret at that boundary of the input value.
  async function pressAt(path, needle, k, side, expectedIn) {
    const source = flat(await value(path)), expected = source.indexOf(needle) + k + (side === 'right' ? 1 : 0);
    assert.equal(source.indexOf(needle), source.lastIndexOf(needle), `fixture needle ${needle} must be unique`);
    const at = await point(path, needle, k, side);
    await page.mouse.click(at.x, at.y);
    const got = await state();
    assert.ok(got, `${path}: a press must focus the inline input`);
    assert.equal(got.editing, path);
    assert.equal(got.start, got.end, `${path} ${JSON.stringify(needle)}+${k} ${side}: pointer entry must not select a range (saw ${got.start}-${got.end} of ${got.value.length})`);
    assert.equal(got.start, expectedIn ?? expected, `${path} ${JSON.stringify(needle)}+${k} ${side}`);
    return got;
  }

  // 1. Single click: caret at the clicked character, box selected, onSelect fired, hover outline kept.
  await mount();
  await slide(0);
  {
    const hover = await point('slides.0.title', 'Quarterly', 2);
    await page.mouse.move(hover.x, hover.y);
    const stroke = await target('slides.0.title').locator(':scope > rect.opf-selection').evaluate((node) => getComputedStyle(node).stroke);
    assert.notEqual(stroke, 'rgba(0, 0, 0, 0)', 'hover keeps the outline highlight');
    assert.notEqual(stroke, 'none');
    for (const side of ['left', 'right']) {
      for (const [needle, k] of [['Quarterly', 0], ['review', 3], ['everything', 9]]) {
        await pressAt('slides.0.title', needle, k, side);
        await discard();
      }
    }
    await pressAt('slides.0.title', 'Quarterly', 0, 'left');
    assert.ok(await target('slides.0.title').evaluate((node) => node.hasAttribute('data-canvas-selected')), 'the box is selected while editing');
    assert.deepEqual(await page.evaluate(() => events.selects.slice(-1)), ['slides.0.title']);
    assert.equal(await page.evaluate(() => cv.editingPath), 'slides.0.title');
    await discard();
    done('title: one click puts a collapsed caret at the clicked glyph half (left and right halves, start, middle, end)');
  }

  // 2. Wrapped subtitle with double spaces and a tab: every line, both halves.
  await slide(0);
  for (const [needle, k] of [['Wrapped', 0], ['double', 2], ['spaces', 5], ['inside', 0], ['tail', 1], ['placeholder', 4], ['very long', 3], ['indeed', 5]]) {
    for (const side of ['left', 'right']) {
      await pressAt('slides.0.subtitle', needle, k, side);
      await discard();
    }
  }
  {
    // Glyphs after collapsed/double spaces and after the tab keep their exact source offset.
    const spaced = flat(wrapped);
    const at = await point('slides.0.subtitle', 'with double', 0, 'left');
    await page.mouse.click(at.x, at.y);
    assert.equal((await state()).start, spaced.indexOf('with double'));
    await discard();
    // Past the right end of a wrapped line and below the last line: the nearest line end / end of text.
    const line = await point('slides.0.subtitle', 'Wrapped', 0);
    const frame = await target('slides.0.subtitle').boundingBox();
    await page.mouse.click(frame.x + frame.width - 3, line.y);
    const first = await state();
    assert.equal(first.start, first.end);
    // The subtitle is balanced (WI-4): its first line ends before "several", not after "lines" as the greedy wrap did.
    assert.ok(first.start >= spaced.indexOf('several') - 1 && first.start <= spaced.indexOf('several') + 1, 'a click right of a wrapped line lands at that line end');
    await discard();
    const last = await point('slides.0.subtitle', 'indeed', 5, 'right');
    await page.mouse.click(frame.x + frame.width - 3, frame.y + frame.height - 2);
    assert.equal((await state()).start, spaced.length, 'a click below the last line lands at the end');
    await discard();
    done('wrapped subtitle: double spaces, tab, wrapped lines and clicks outside the glyphs map to exact source offsets');
  }

  // 3. Wrapped bullet, third line.
  await slide(3);
  for (const [needle, k] of [['This', 1], ['across', 2], ['reach', 0], ['third', 2]]) {
    for (const side of ['left', 'right']) {
      await pressAt('slides.3.items.0', needle, k, side);
      await discard();
    }
  }
  done('bullets: a wrapped list item maps line by line');

  // 4. Centered and right-aligned text.
  await slide(1);
  for (const side of ['left', 'right']) { await pressAt('slides.1.title', 'Centered', 3, side); await discard(); await pressAt('slides.1.title', 'here', 3, side); await discard(); }
  await slide(2);
  for (const side of ['left', 'right']) { await pressAt('slides.2.title', 'Right', 0, side); await discard(); await pressAt('slides.2.title', 'heading', 6, side); await discard(); }
  done('centered and right-aligned titles');

  // 5. Footer furniture.
  await slide(0);
  for (const side of ['left', 'right']) { await pressAt('design.footer.center.text', 'Confidential', 5, side); await discard(); }
  done('footer furniture text');

  // 6. CRLF source: offsets are input (LF) offsets and typing keeps the source line endings.
  await slide(5);
  for (const [needle, k] of [['line two', 0], ['line four', 5], ['spaced', 2]]) {
    for (const side of ['left', 'right']) { await pressAt('slides.5.text', needle, k, side); await discard(); }
  }
  {
    const at = await point('slides.5.text', 'line two', 5, 'left');
    await page.mouse.click(at.x, at.y);
    await page.keyboard.type('X');
    await page.evaluate(() => cv.commit());
    assert.equal(await value('slides.5.text'), 'line one\r\nline Xtwo\r\n\r\nline four  spaced');
    await page.evaluate(() => editor.undo());
    done('CRLF source: LF input offsets, typing after a click keeps the original line endings');
  }

  // 7. Rich text: same single-click caret through the rich input's own pointer mapping.
  await slide(4);
  for (const [needle, k] of [['Hello', 1], ['world', 2], ['again', 4]]) {
    for (const side of ['left', 'right']) {
      const source = flat(await value('slides.4.text')), expected = source.indexOf(needle) + k + (side === 'right' ? 1 : 0);
      const at = await point('slides.4.text', needle, k, side);
      await page.mouse.click(at.x, at.y);
      const got = await state();
      assert.equal(got.kind, 'opf-rich-input');
      assert.equal(got.start, got.end, 'rich text pointer entry must not select all');
      assert.equal(got.start, expected, `rich ${needle}+${k} ${side}`);
      assert.equal(await page.locator('.opf-rich-caret').count(), 1);
      await discard();
    }
  }
  {
    const at = await point('slides.4.text', 'world', 2);
    await page.mouse.click(at.x, at.y);
    await page.mouse.click(at.x, at.y);
    const word = await state();
    assert.equal(word.value.slice(word.start, word.end), 'world', 'a double click in rich text selects the word');
    await page.mouse.click(at.x, at.y);
    const paragraph = await state();
    assert.equal(paragraph.value.slice(paragraph.start, paragraph.end), 'Hello world again', 'a triple click selects the paragraph');
    await discard();
    done('rich text: caret at the click, no select-all, double-click selects a word');
  }

  // 8. Press-drag selects from the press point to the release point; nothing moves.
  await slide(0);
  {
    const before = JSON.stringify(await page.evaluate(() => editor.presentation));
    const a = await point('slides.0.subtitle', 'Wrapped', 0, 'left'), b = await point('slides.0.subtitle', 'double', 2, 'right');
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, {steps: 4});
    await page.mouse.move(b.x, b.y, {steps: 4});
    await page.mouse.up();
    const forward = await state();
    const source = flat(wrapped);
    assert.deepEqual([forward.start, forward.end, forward.direction], [source.indexOf('Wrapped'), source.indexOf('double') + 3, 'forward']);
    assert.equal(await page.evaluate(() => document.activeElement.className), 'opf-inline-input', 'the input keeps focus after the drag');
    await page.keyboard.type('Z');
    await page.evaluate(() => cv.commit());
    assert.equal(await value('slides.0.subtitle'), `Z${wrapped.slice(source.indexOf('double') + 3)}`);
    await page.evaluate(() => editor.undo());
    // Reverse drag across lines is backward; the second press also works from inside an editing input.
    const c = await point('slides.0.subtitle', 'very long', 3, 'right'), d = await point('slides.0.subtitle', 'tail', 1, 'left');
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(d.x, d.y, {steps: 12});
    await page.mouse.up();
    const backward = await state();
    assert.deepEqual([backward.start, backward.end, backward.direction], [source.indexOf('tail') + 1, source.indexOf('very long') + 4, 'backward']);
    await discard();
    assert.equal(JSON.stringify(await page.evaluate(() => editor.presentation)), before, 'a text drag never changes or moves the document');
    done('press-drag selects a forward, backward and multi-line range without moving anything');
  }

  // 9. While editing: native double-click selects a word, triple-click a paragraph, clicks move the caret.
  await slide(5);
  {
    const first = await point('slides.5.text', 'line two', 1, 'left');
    await page.mouse.click(first.x, first.y);
    const inside = await point('slides.5.text', 'line four', 6, 'left');
    await page.mouse.click(inside.x, inside.y);
    assert.equal((await state()).start, flat(await value('slides.5.text')).indexOf('line four') + 6, 'a click inside the editing text moves the caret');
    await page.mouse.dblclick(inside.x, inside.y);
    const word = await state();
    assert.equal(word.value.slice(word.start, word.end).trim(), 'four', 'a double click selects the word');
    // LH-181: the CRLF text's first line is a run-in heading (LH-63), drawn bold as runs; a double click on it selects its word too.
    assert.equal(await target('slides.5.text').locator('text').first().getAttribute('font-weight'), '700', 'the first line is drawn as a bold run-in heading');
    const heading = await point('slides.5.text', 'line one', 6, 'left');
    await page.mouse.dblclick(heading.x, heading.y);
    const headingWord = await state();
    assert.equal(headingWord.value.slice(headingWord.start, headingWord.end).trim(), 'one', 'a double click on the run-in heading selects its word');
    await page.mouse.click(inside.x, inside.y, {clickCount: 3});
    const paragraph = await state();
    assert.equal(paragraph.value.slice(paragraph.start, paragraph.end).replace(/\n$/, ''), 'line four  spaced', 'a triple click selects the paragraph');
    await discard();
    done('while editing: double-click selects a word, triple-click a paragraph, clicks move the caret');
  }

  // 10. Another text target commits the edit and enters with the caret in one click; invalid edits refuse.
  await slide(0);
  {
    await pressAt('slides.0.title', 'Quarterly', 0, 'left');
    await page.keyboard.type('New ');
    const at = await point('slides.0.subtitle', 'tail', 2, 'right');
    await page.mouse.click(at.x, at.y);
    assert.equal(await value('slides.0.title'), 'New Quarterly review of everything', 'the first edit commits');
    const got = await state();
    assert.equal(got.editing, 'slides.0.subtitle');
    assert.equal(got.start, got.end);
    assert.equal(got.start, flat(wrapped).indexOf('tail') + 3);
    await discard();
    await page.evaluate(() => editor.undo());
    await slide(7);
    const cell = 'slides.7.blocks.0.table.rows.0.1';
    const at1 = await point(cell, '12', 0, 'left');
    await page.mouse.click(at1.x, at1.y);
    await page.keyboard.press('ControlOrMeta+a');
    const selectedNumber = await state();
    assert.deepEqual([selectedNumber.start, selectedNumber.end], [0, selectedNumber.value.length], 'select the whole number before testing an empty edit');
    await page.keyboard.press('Delete');
    await paint();
    assert.equal((await state()).value, '', 'the refusal test submits an empty numeric edit');
    const other = await point('slides.7.blocks.0.table.rows.1.0', 'beta', 1, 'left');
    await page.mouse.click(other.x, other.y);
    assert.equal(await page.evaluate(() => cv.editingPath), cell, 'an invalid number edit refuses to commit and stays');
    assert.equal(await value(cell), 12);
    assert.ok((await page.evaluate(() => events.errors)).length > 0, 'the refusal is reported');
    await discard();
    done('clicking another text target commits then enters at the click; an invalid edit refuses');
  }

  // 11. Keyboard entry selects everything; Escape leaves editing with the box still selected.
  await slide(0);
  for (const key of ['Enter', ' ', 'F2']) {
    await target('slides.0.title').focus();
    await page.keyboard.press(key);
    const got = await state();
    assert.equal(got.editing, 'slides.0.title');
    assert.deepEqual([got.start, got.end], [0, got.value.length], `${JSON.stringify(key)} selects all text`);
    await page.keyboard.press('Escape');
    await paint();
    assert.equal(await page.evaluate(() => cv.editingPath), null);
    assert.ok(await target('slides.0.title').evaluate((node) => node.hasAttribute('data-canvas-selected')), 'Escape keeps the box selected');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-opf-path')), 'slides.0.title', 'focus returns to the box');
  }
  await slide(4);
  await target('slides.4.text').focus();
  await page.keyboard.press('F2');
  {
    const got = await state();
    assert.deepEqual([got.kind, got.start, got.end], ['opf-rich-input', 0, got.value.length], 'keyboard entry selects all rich text');
    await page.keyboard.press('Escape');
  }
  done('Enter, Space and F2 select all; Escape keeps the box selected');

  // 12. Non-text targets keep select / double-click behaviour.
  await slide(6);
  for (const path of ['slides.6.blocks.0.image', 'slides.6.blocks.1.chart']) {
    const node = target(path);
    await node.click();
    assert.equal(await page.evaluate(() => cv.editingPath), null, `${path}: a single click only selects`);
    assert.equal(await page.evaluate(() => events.selects.at(-1)), path);
    assert.ok(await node.evaluate((n) => n.hasAttribute('data-canvas-selected')));
    assert.equal(await page.locator('form[aria-label="Content properties"]').count(), 0);
    await node.dblclick();
    assert.equal(await page.locator('form[aria-label="Content properties"]').count(), 1, `${path}: a double click opens properties`);
    await page.evaluate(() => cv.cancel());
  }
  done('images and charts: click selects, double-click opens properties');

  // 13. Layout handles keep working (and text presses beside them still edit).
  await mount({layoutEditing: true});
  await slide(6);
  {
    const handle = page.locator('[role="separator"]').first();
    const box = await handle.boundingBox();
    assert.ok(box, 'a layout handle is present');
    const start = await page.evaluate(() => JSON.stringify(editor.get('slides.6.composition')));
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, {steps: 6});
    await page.mouse.up();
    await paint();
    assert.notEqual(await page.evaluate(() => JSON.stringify(editor.get('slides.6.composition'))), start, 'dragging a layout handle resizes the tracks');
    assert.equal(await page.evaluate(() => cv.editingPath), null, 'a handle drag does not enter text editing');
    const left = await point('slides.6.blocks.2.text', 'Left', 1, 'left');
    await page.mouse.click(left.x, left.y);
    assert.equal((await state()).editing, 'slides.6.blocks.2.text');
    await discard();
    done('layout handles still drag and text beside them still edits');
  }

  // 14. textEntry: "dblclick" keeps the old gesture, but places the caret at the point.
  await mount({textEntry: 'dblclick'});
  await slide(0);
  {
    const at = await point('slides.0.title', 'review', 3, 'right');
    await page.mouse.click(at.x, at.y);
    assert.equal(await state(), null, 'a single click only selects in dblclick mode');
    assert.equal(await page.evaluate(() => events.selects.at(-1)), 'slides.0.title');
    await page.mouse.dblclick(at.x, at.y);
    const got = await state();
    assert.equal(got.editing, 'slides.0.title');
    assert.equal(got.start, got.end, 'dblclick mode does not select all');
    assert.equal(got.start, flat(await value('slides.0.title')).indexOf('review') + 4);
    await page.keyboard.press('Escape');
    await target('slides.0.title').focus();
    await page.keyboard.press('Enter');
    const all = await state();
    assert.deepEqual([all.start, all.end], [0, all.value.length]);
    await discard();
    assert.equal(await page.evaluate(async () => { try { document.body.append(Object.assign(document.createElement('div'), {id: 'x'})); const {createCanvasEditor} = window; return typeof createCanvasEditor; } catch (error) { return error.message; } }), 'undefined');
    done('textEntry "dblclick": click selects, double-click places the caret, Enter selects all');
  }

  // 15. Irregular output falls back to the textarea layout instead of guessing from glyph indexes.
  await mount();
  await slide(0);
  {
    await page.evaluate(() => {
      for (const node of document.querySelectorAll('[data-opf-path="slides.0.subtitle"] text')) for (const name of ['data-opf-source-start', 'data-opf-source-end', 'data-opf-source-next-start']) node.removeAttribute(name);
    });
    for (const [needle, k, side] of [['Wrapped', 3, 'left'], ['tail', 1, 'right'], ['placeholder', 4, 'left']]) {
      const got = await pressAt('slides.0.subtitle', needle, k, side);
      assert.equal(got.start, flat(wrapped).indexOf(needle) + k + (side === 'right' ? 1 : 0));
      await discard();
    }
    done('untraced text falls back to the positioned textarea layout');
  }

  // 16. Other buttons never enter editing.
  await slide(0);
  {
    const at = await point('slides.0.title', 'Quarterly', 1);
    await page.mouse.click(at.x, at.y, {button: 'right'});
    assert.equal(await state(), null);
    assert.equal(await page.evaluate(() => cv.editingPath), null);
    done('a secondary button does not enter editing');
  }

  // RR-25: reveal(path) shows the slide the path is on and selects the nearest content the canvas can select.
  await mount();
  await slide(0);
  {
    const selected = await page.evaluate(() => cv.reveal('slides.3.items.1'));
    assert.match(selected, /^slides.3.items/, 'a list item selects its list');
    assert.equal(await page.evaluate(() => cv.slideIndex), 3, 'reveal shows the slide');
    assert.ok(await target(selected).evaluate((node) => node.hasAttribute('data-canvas-selected')));
    assert.equal(await page.evaluate(() => cv.reveal('slides.0.notes')), null, 'notes are not on the canvas');
    assert.equal(await page.evaluate(() => cv.slideIndex), 0);
    done('reveal shows the slide and selects the nearest target');
  }

  // A balanced heading: the input breaks its lines where the slide does, so a press on the input, Home and End, and text typed
  // into it all act on the drawn lines. (The input wraps greedily on its own: "January." alone on its second line, where a press
  // on the drawn "January" fell past the end of the text and the caret stopped after "in".)
  await mount();
  for (const index of [8, 9, 10]) {
    await slide(index);
    const path = `slides.${index}.title`, second = balanced.indexOf('teams');
    assert.deepEqual(await target(path).locator('text').evaluateAll((nodes) => nodes.map((node) => node.textContent.trim())),
      ['Scale the pilot to four', 'teams in January.'], 'the fixture heading is drawn in balanced lines');
    await pressAt(path, 'January', 3, 'left');
    {
      // The fix is exercised: the input took side padding by the alignment, and a plain greedy wrap of the same box would have put "teams in" on the first row.
      const look = await page.evaluate(() => inputLook('Scale the pilot to four teams in'));
      const anchor = index === 8 ? 'start' : index === 9 ? 'middle' : 'end';
      assert.ok(look.anchors.length > 1 && look.anchors.every((value) => value === anchor), `slide ${index} draws its heading with text-anchor ${anchor} (saw ${look.anchors})`);
      assert.equal(look.greedyRows, 1, 'a greedy wrap of the same box keeps "teams in" on the first row');
      assert.ok(look.padLeft + look.padRight > 1, `the input narrowed its lines with side padding (saw ${look.padLeft} and ${look.padRight})`);
      if (index === 8) assert.ok(look.padLeft === 0 && look.padRight > 0, 'start aligned: the spare room is on the right');
      if (index === 9) assert.ok(look.padLeft > 0 && Math.abs(look.padLeft - look.padRight) < 0.5, 'centered: the spare room is shared');
      if (index === 10) assert.ok(look.padRight === 0 && look.padLeft > 0, 'end aligned: the spare room is on the left');
      assert.equal(look.visible, false, 'the input text stays transparent over the drawn glyphs');
    }
    // The second and later presses land on the input itself, which is over the glyphs while it is edited.
    // The first drawn line ends in the space that hangs at its wrap: the drawing hangs it as the browser's textarea does, so the input's first line is on the
    // drawn glyphs for the start, centered and end aligned heading alike, and the presses on both lines are checked for all three.
    for (const [needle, k, side] of [['January', 5, 'right'], ['teams', 2, 'left'], ['four', 1, 'right'], ['Scale', 0, 'left'], ['January', 0, 'left'], ['.', 0, 'right']])
      await pressAt(path, needle, k, side);
    for (const [needle, k] of [['Scale', 0], ['four', 3], ['teams', 0], ['.', 0]]) {
      const drawn = await point(path, needle, k), typed = await page.evaluate((args) => inputCharBox(...args), [needle, k]);
      assert.ok(Math.abs(typed.left - drawn.left) < 1.5 && Math.abs(typed.right - drawn.right) < 1.5,
        `slide ${index}: the input's ${JSON.stringify(needle)}+${k} is on the drawn glyph (input ${typed.left.toFixed(1)}-${typed.right.toFixed(1)}, drawn ${drawn.left.toFixed(1)}-${drawn.right.toFixed(1)})`);
    }
    await pressAt(path, 'January', 3, 'left');
    await page.keyboard.press('ArrowRight');
    assert.equal((await state()).start, balanced.indexOf('January') + 4, 'the caret moves through the second drawn line');
    await page.keyboard.press('Home');
    assert.equal((await state()).start, second, 'Home is the start of the drawn line');
    await page.keyboard.press('End');
    assert.equal((await state()).start, balanced.length, 'End is the end of the drawn line');
    await page.keyboard.press('ArrowUp');
    assert.ok((await state()).start < second, 'ArrowUp reaches the first drawn line');
    // Typing redraws the slide; the input follows the new lines.
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' Then review the result with every team lead.');
    await paint(); await paint();
    const lines = await target(path).locator('text').evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
    assert.ok(lines.length > 1, 'the longer heading still wraps');
    const typed = flat(await page.evaluate(() => document.activeElement.value));
    for (const line of lines.slice(1)) {
      const word = line.split(' ')[0], at = await point(path, line, 0, 'left');
      await page.mouse.click(at.x, at.y);
      assert.equal((await state()).start, typed.indexOf(line), `a press on ${JSON.stringify(word)} is the start of its drawn line`);
      await page.keyboard.press('Home');
      assert.equal((await state()).start, typed.indexOf(line), `${JSON.stringify(word)} starts a line of the input too`);
    }
    await discard();
  }
  done('balanced heading: presses on the input, Home, End and typed text follow the drawn lines (start, center and end aligned)');

  // A heading no wrap width reproduces (`null`): while it is edited the input shows its own text and the drawn heading is hidden; the two come back
  // after Escape and after a commit, and the state does not flip while text is typed.
  await mount();
  {
    await slide(11);
    const path = 'slides.11.title', box = target(path);
    assert.equal(await box.locator('text').count(), 3, 'the fixture heading is drawn in three lines');
    for (const finish of ['Escape', 'commit']) {
      await box.focus(); await page.keyboard.press('Enter');
      const open = await page.evaluate(() => inputLook());
      assert.equal(open.visible, true, 'no width gives the drawn breaks: the input shows its own text');
      assert.equal(open.targetOpacity, '0', 'and the drawn heading is hidden while it is edited');
      assert.equal(open.padLeft + open.padRight, 0);
      await page.keyboard.press('Control+End');
      for (const char of ' and then some more words to come, with a few more after them') {
        await page.keyboard.type(char);
        await paint();
        const now = await page.evaluate(() => inputLook());
        assert.ok(now.visible && now.targetOpacity === '0' && now.padLeft + now.padRight === 0, 'the input keeps its own text for the rest of the edit (no flip per keystroke)');
        assert.equal(now.clipped, false, 'rows the input needs beyond the drawn ones are not clipped');
      }
      if (finish === 'Escape') await page.keyboard.press('Escape'); else await page.evaluate(() => cv.commit());
      await paint();
      assert.equal(await page.evaluate(() => document.querySelector('.opf-inline-input')), null, `the input is gone after ${finish}`);
      assert.equal(await box.evaluate((node) => getComputedStyle(node).opacity), '1', `the drawn heading is back after ${finish}`);
      if (finish === 'commit') await page.evaluate(() => editor.undo());
    }
    done('unfit heading: own text shown and drawing hidden while edited, no flip per keystroke, no clipped rows, both restored after Escape and a commit');
  }

  // A heading that breaks inside a word too long for the box: the input breaks it where the slide does.
  await mount();
  {
    await slide(12);
    const path = 'slides.12.title', box = target(path), typed = 'Pneumonoultramicroscopicsilicovolcanoconiosis and Supercalifragilisticexpialidocious words';
    const lines = await box.locator('text').evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
    assert.ok(lines.length > 1 && lines[0].length < typed.indexOf(' '), 'the long word is broken across drawn lines');
    await box.focus(); await page.keyboard.press('Enter');
    for (const line of lines.slice(1)) {
      const at = await point(path, line, 0, 'left');
      await page.mouse.click(at.x, at.y);
      assert.equal((await state()).start, typed.indexOf(line), `a press on ${JSON.stringify(line.slice(0, 8))} is the start of its drawn line`);
      await page.keyboard.press('Home');
      assert.equal((await state()).start, typed.indexOf(line), 'and Home agrees');
    }
    await discard();
    done('a word broken across lines: the input breaks it where the slide does');
  }

  // The search itself: a box narrower than the widest drawn line (the input grows to hold it), and a transform above the input (client pixels are not CSS pixels:
  // no answer, the old behavior stays).
  await mount();
  {
    await slide(8);
    const path = 'slides.8.title';
    await pressAt(path, 'January', 3, 'left');
    const run = (width) => page.evaluate((w) => {
      const input = document.activeElement, target = document.querySelector('[data-canvas-target][data-opf-path="' + cv.editingPath + '"]');
      return inputWrapWidth({doc: document, win: window, input, target, path: cv.editingPath, source: input.value, width: w});
    }, width);
    const roomy = await run(900);
    assert.ok(roomy && roomy.width > 100 && roomy.width < 900, 'a box wider than the drawn lines is narrowed to the drawn breaks');
    const narrow = await run(60);
    assert.ok(narrow && narrow.width > 60, `a box narrower than the widest drawn line grows to hold it (saw ${JSON.stringify(narrow)})`);
    await page.evaluate(() => { document.querySelector('#canvas').style.transform = 'scale(0.5)'; });
    assert.equal(await run(900), undefined, 'under a transform there is no answer');
    await page.evaluate(() => { document.querySelector('#canvas').style.transform = ''; });
    assert.ok(await run(900), 'and the answer is back without it');
    await discard();
    done('wrap search: narrower box grows to the widest line, no answer under a transform');
  }

  // 17. Touch: a tap enters at the tapped character; a touch drag (scroll) does not.
  const touch = await browser.newContext({hasTouch: true, viewport: {width: 1440, height: 1200}});
  {
    const tap = await touch.newPage();
    tap.on('pageerror', (error) => errors.push(error.message));
    await tap.setContent('<div id="canvas" style="width:1000px;margin:20px"></div>');
    await tap.addScriptTag({content: bundled.outputFiles[0].text});
    await tap.evaluate((args) => mountClickEntry(args), {deck, faces, options: {}});
    const at = await tap.evaluate(() => charPoint('slides.0.title', 'review', 3, 'right'));
    await tap.touchscreen.tap(at.x, at.y);
    const got = await tap.evaluate(() => inputState());
    assert.ok(got);
    assert.equal(got.start, got.end);
    assert.equal(got.start, 'Quarterly review of everything'.indexOf('review') + 4, 'a tap places the caret at the tapped character');
    await tap.close();
    done('touch: a tap enters at the tapped character');
  }
  await touch.close();

  assert.deepEqual(errors, []);
  console.log(`Click entry: ${checks.length} browser workflows passed.\n - ${checks.join('\n - ')}`);
} finally {
  await browser.close();
}
