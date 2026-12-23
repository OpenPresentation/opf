// opf#1865 in a real browser: files beside the deck, clips, the view switch, timers and transitions of the slideshow.
// The deck and its files come from a local server; another origin that is not https stands for an address a page must not load.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const media = path.resolve(root, '../../scripts/native-acceptance/qualification/decks/assets');
const clip = await readFile(path.join(media, 'arrival.mp4')), captions = await readFile(path.join(media, 'arrival.vtt'));
const picture = color => `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="${color}"/></svg>`;
const deck = {
  name: 'Playback', language: 'en-US', design: {transition: {type: 'fade', duration: 0.3}},
  assets: {still: {src: 'media/still.svg', alt: 'Still'}, arrival: {src: 'media/arrival.mp4', alt: 'A ship arrives'}},
  slides: [
    {id: 'views', title: 'Two views', views: [{label: 'Film', video: {src: 'asset:arrival', preview: 'asset:still', captions: 'media/arrival.vtt'}}, {label: 'Drawing', image: 'media/drawing.svg'}], design: {advance: {on: 'click-or-time', after: 'video', hold: 0.2}}},
    {id: 'timed', title: 'Timed', text: 'Moves on by itself', design: {advance: {on: 'time', after: 0.8}, transition: 'push'}},
    {id: 'trim', title: 'Trimmed', video: {src: 'media/arrival.mp4', title: 'Part', trim: {from: 0.5, to: 1.5}, speed: 2, play: 'click', muted: true}},
    {id: 'gone', title: 'Files that are not there', blocks: [{image: {src: 'media/none.png', alt: 'Gone'}}, {video: {src: 'media/none.mp4', title: 'No clip'}}]},
    {id: 'last', title: 'Last', image: {src: 'http://127.0.0.1:1/elsewhere.png', alt: 'Elsewhere'}},
  ],
};
const bundle = await build({stdin: {contents: "import '../dist/element-define.js'; import {present} from '../dist/player.js'; window.present = present;", resolveDir: path.join(root, 'test'), loader: 'js'}, bundle: true, platform: 'browser', format: 'iife', write: false, minify: true});
const requested = [];
const server = http.createServer((request, response) => {
  requested.push(request.url);
  const send = (type, body) => { response.writeHead(200, {'content-type': type, 'content-length': Buffer.byteLength(body)}); response.end(body); };
  if (request.url === '/') return send('text/html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>Playback</title><body><opf-deck src="/decks/deck.opf.json" present thumbnails></opf-deck><script src="/page.js"></script></body></html>');
  if (request.url === '/page.js') return send('text/javascript', bundle.outputFiles[0].text);
  if (request.url === '/decks/deck.opf.json') return send('application/json', JSON.stringify(deck));
  if (request.url === '/decks/media/still.svg') return send('image/svg+xml', picture('#0b3954'));
  if (request.url === '/decks/media/drawing.svg') return send('image/svg+xml', picture('#ff5a5f'));
  if (request.url === '/decks/media/arrival.vtt') return send('text/vtt', captions);
  if (request.url === '/decks/media/arrival.mp4') {
    const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? '');
    const from = range ? Number(range[1]) : 0, to = range && range[2] ? Number(range[2]) : clip.length - 1;
    response.writeHead(range ? 206 : 200, {'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(range ? {'content-range': `bytes ${from}-${to}/${clip.length}`} : {})});
    return response.end(clip.subarray(from, to + 1));
  }
  response.writeHead(404); response.end();
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
// OPF_TEST_BROWSER: the path of another Chrome, where the pinned one is not installed. It has to play H.264 (Chrome for Testing does).
const browser = await chromium.launch(process.env.OPF_TEST_BROWSER ? {executablePath: process.env.OPF_TEST_BROWSER} : {});
const errors = [];
const open = async (options = {}) => {
  const page = await browser.newPage({viewport: {width: 1000, height: 640}, ...options});
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(origin);
  await page.waitForFunction(() => document.querySelector('opf-deck').total > 0);
  return page;
};
const show = (page, startSlide = 1) => page.evaluate(async startSlide => {
  window.log = []; const deck = document.querySelector('opf-deck'); const session = window.session = await present(deck.document, {baseUrl: deck.base, fullscreen: false, channel: false, startSlide});
  window.player = document.querySelector('[data-opf-player]').shadowRoot;
  const t0 = performance.now(); for (const type of ['slidechange', 'viewchange', 'diagnostic', 'blank']) session.addEventListener(type, event => window.log.push({type, at: performance.now() - t0, ...event.detail}));
}, startSlide);
const video = page => page.evaluate(() => { const node = window.player.querySelector('video'); return node && {time: node.currentTime, paused: node.paused, shown: node.style.opacity, tracks: node.textTracks.length, rate: node.playbackRate, muted: node.muted}; });
try {
  const probe = await browser.newPage();
  assert.ok(await probe.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"')), 'the browser plays H.264');
  await probe.close();
  // The viewer: the preview beside the deck is linked at its own address, and a clip is not fetched before the show.
  let page = await open();
  assert.equal(await page.evaluate(() => document.querySelector('opf-deck').shadowRoot.querySelector('.slide image').getAttribute('href')), `${origin}/decks/media/still.svg`);
  assert.ok(!requested.includes('/decks/media/arrival.mp4'), 'the page does not load a clip nobody plays');

  // The clip plays by itself, shows its captions, and the slide moves on at its end plus the hold; the timed slide then moves on too.
  await show(page);
  await page.waitForFunction(() => window.player.querySelector('video')?.currentTime > 0.3);
  const playing = await video(page);
  assert.deepEqual([playing.paused, playing.shown, playing.tracks], [false, '1', 1]);
  // Pause stops the clip and the show; it goes on from there.
  await page.keyboard.press('k');
  const held = await video(page); await page.waitForTimeout(400);
  assert.ok(held.paused && Math.abs((await video(page)).time - held.time) < 0.05, 'paused');
  await page.keyboard.press('b'); await page.keyboard.press('b');
  assert.ok((await video(page)).paused, 'a blank screen that ends does not undo the pause');
  await page.keyboard.press('k');
  await page.waitForFunction(() => window.session.slide === 3, undefined, {timeout: 8000});
  const moves = await page.evaluate(() => window.log.filter(entry => entry.type === 'slidechange').map(entry => [entry.slide, entry.at]));
  assert.deepEqual(moves.map(([slide]) => slide), [2, 3]);
  const stay = moves[1][1] - moves[0][1];
  assert.ok(stay >= 1050 && stay < 1900, `a push of 0.3 s, then 0.8 s: ${stay}`);
  // A trimmed clip that waits for a click plays its part at its speed and stops there.
  const button = page.locator('[data-opf-live-clip] button').first();
  assert.equal(await button.getAttribute('aria-label'), 'Play: Part');
  await button.click();
  await page.waitForFunction(() => window.player.querySelector('[data-opf-live-clip] button').getAttribute('aria-label') === 'Play again: Part', undefined, {timeout: 3000});
  const ended = await video(page);
  assert.ok(ended.time >= 1.45 && ended.time < 1.75 && ended.rate === 2 && ended.muted, JSON.stringify(ended));
  assert.equal(await page.evaluate(() => window.session.slide), 3, 'a press on the clip does not change the slide');
  // Files that do not load leave the drawing in place and say so.
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => window.log.filter(entry => entry.type === 'diagnostic').length >= 2);
  assert.deepEqual((await page.evaluate(() => window.log.filter(entry => entry.type === 'diagnostic').map(entry => entry.code))).sort(), ['asset-failed', 'clip-failed']);
  // The slide says that its video did not play, and a press there still moves the show on.
  assert.deepEqual(await page.locator('[data-opf-clip-failed]').evaluateAll(notes => notes.map(note => [note.textContent, note.parentElement.querySelector('video'), getComputedStyle(note.parentElement).pointerEvents])), [['This video can’t play here', null, 'none']]);
  assert.ok(await page.evaluate(() => Boolean(window.player.querySelector('[data-opf-asset-status="unresolved"]'))));
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => window.player.querySelectorAll('.frame section image').length), 0, 'an address on another site that is not https is not loaded');
  await page.close();

  // The view switch: the title stays, the clip goes, the slide waits for the viewer, and a move resets it.
  page = await open();
  await show(page);
  await page.waitForFunction(() => window.player.querySelector('video')?.currentTime > 0.1);
  const title = () => page.evaluate(() => { const box = [...window.player.querySelectorAll('.frame section text')].find(node => node.textContent.includes('Two views')).getBoundingClientRect(); return [box.x, box.y].map(Math.round); });
  const before = await title();
  await page.locator('.hud .views button', {hasText: 'Drawing'}).click();
  assert.deepEqual([await title(), await video(page), await page.evaluate(() => window.session.view)], [before, null, 'Drawing']);
  assert.equal(await page.evaluate(() => window.player.querySelector('.frame section image').getAttribute('href')), `${origin}/decks/media/drawing.svg`);
  await page.waitForTimeout(2600);
  assert.equal(await page.evaluate(() => window.session.slide), 1, 'a slide the viewer explores does not move on');
  await page.keyboard.press('v');
  assert.equal(await page.evaluate(() => window.session.view), 'Film');
  await page.close();

  // The pen and the laser pointer draw over the slide and do not move the show; every slide keeps its own drawing.
  page = await open();
  await show(page, 3);
  const strokes = () => page.evaluate(() => window.player.querySelectorAll('.frame polyline').length);
  const drag = async () => { await page.mouse.move(200, 200); await page.mouse.down(); await page.mouse.move(300, 260, {steps: 4}); await page.mouse.up(); };
  await page.keyboard.press('d'); await drag();
  assert.deepEqual([await strokes(), await page.evaluate(() => window.session.slide)], [1, 3], 'a stroke is drawn and the slide stays');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.session.closed), false, 'Escape puts the pen away before it ends the show');
  await page.keyboard.press('ArrowRight'); assert.equal(await strokes(), 0);
  await page.keyboard.press('ArrowLeft'); assert.equal(await strokes(), 1);
  await page.keyboard.press('e'); assert.equal(await strokes(), 0);
  await page.keyboard.press('l'); await page.mouse.move(400, 300);
  assert.equal(await page.evaluate(() => window.player.querySelector('[data-laser]').hidden), false);
  await page.keyboard.press('l');
  // The overview: arrow keys, Enter opens the slide, and focus returns to the show.
  await page.keyboard.press('o');
  await page.waitForFunction(() => window.player.querySelectorAll('.thumb svg').length === 5);
  await page.waitForFunction(() => window.player.querySelectorAll('.thumb')[3].querySelector('[data-opf-asset-status="unresolved"]'));
  assert.equal(await page.evaluate(() => window.player.activeElement.getAttribute('aria-current')), 'true');
  await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => [window.session.slide, window.player.querySelector('.overview').hidden]), [2, true]);
  await page.close();
  // A phone: every control fits the screen and is big enough to touch.
  page = await open({viewport: {width: 375, height: 667}, hasTouch: true});
  await show(page);
  const boxes = await page.evaluate(() => [...window.player.querySelectorAll('.hud button')].filter(node => node.checkVisibility()).map(node => { const box = node.getBoundingClientRect(); return [node.getAttribute('aria-label') ?? node.textContent, box.left, box.right, box.width, box.height]; }));
  for (const [name, left, right, width, height] of boxes) assert.ok(left >= 0 && right <= 375 && width >= 43 && height >= 43, `${name}: ${[left, right, width, height]}`);
  assert.ok(await page.evaluate(() => window.player.querySelector('.hud').getBoundingClientRect().height) < 110, 'one row of controls and one of views');
  if (process.argv[2]) { await page.waitForTimeout(400); await page.screenshot({path: path.join(process.argv[2], 'phone.png')}); }
  await page.close();
  if (process.argv[2]) {
    page = await open({deviceScaleFactor: 2}); await show(page); await page.waitForTimeout(600);
    await page.mouse.move(500, 300); await page.screenshot({path: path.join(process.argv[2], 'controls.png')});
    await page.keyboard.press('o'); await page.waitForTimeout(300); await page.screenshot({path: path.join(process.argv[2], 'overview.png')});
    await page.close();
  }

  // Reduced motion: no clip plays and no slide slides in, on the same schedule.
  page = await open({reducedMotion: 'reduce'});
  await show(page);
  await page.waitForTimeout(700);
  assert.ok((await video(page)).paused);
  await page.waitForFunction(() => window.session.slide === 2, undefined, {timeout: 4000});
  const at = await page.evaluate(() => window.log.find(entry => entry.type === 'slidechange').at);
  assert.ok(at > 1900 && at < 3000, `the clip's 2 s and the hold: ${at}`);
  assert.equal(await page.evaluate(() => window.player.querySelector('.leaving')), null);
  await page.close();
  assert.deepEqual(errors, []);
  console.log('playback-browser: files beside the deck, clips, views, timers and transitions behave.');
} finally { await browser.close(); server.close(); }
