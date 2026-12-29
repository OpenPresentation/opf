// opf#250 in a real browser: a slide whose parts wait for a click, in the slideshow (keys, going back, the speaker view, reduced motion, a slide
// that moves by itself, a clip that arrives), on the embedded element, in the exported web page and in a recording.
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdir, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {loadFonts} from '../dist/fonts-node.js';
import {toVideo} from '../dist/video-node.js';
import {toWebPage} from '../dist/web-page.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2];
if (shots) await mkdir(shots, {recursive: true});
const clip = await readFile(path.resolve(root, '../../scripts/native-acceptance/qualification/decks/assets/arrival.mp4'));
const deck = {
  name: 'Steps', language: 'en-US', design: {transition: 'none'},
  slides: [
    {id: 'points', title: 'Three points', list: ['First point', 'Second point', 'Third point'], reveal: 'items'},
    {id: 'plain', title: 'No steps', text: 'Everything at once'},
    {id: 'order', title: 'Own order', blocks: [{text: 'Comes last', reveal: {step: 2, effect: 'wipe'}}, {text: 'Comes first', reveal: {step: 1, effect: 'appear'}}]},
    {id: 'chart', title: 'One series at a time', chart: {type: 'bar', data: {columns: ['Year', 'North', 'South'], rows: [['2024', 4, 6], ['2025', 5, 9]]}}, reveal: {by: 'series', effect: 'wipe'}},
    {id: 'timed', title: 'By itself', list: ['One', 'Two'], reveal: 'items', design: {advance: {on: 'time', after: 1.8}}},
    {id: 'film', title: 'A film', blocks: [{text: 'Watch this'}, {video: {src: 'arrival.mp4', title: 'Arrival', muted: true}, reveal: {step: 1}}]},
    {id: 'end', title: 'End'},
  ],
};
const bundle = await build({stdin: {contents: "import '../dist/element-define.js'; import {present} from '../dist/player.js'; window.present = present;", resolveDir: path.join(root, 'test'), loader: 'js'}, bundle: true, platform: 'browser', format: 'iife', write: false, logLevel: 'error'});
const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const webPage = await toWebPage({...deck, slides: deck.slides.filter(slide => slide.id !== 'film')}, {fonts});
const served = {
  '/': ['text/html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>Steps</title><body><opf-deck src="/deck.opf.json" thumbnails></opf-deck><script src="/page.js"></script></body></html>'],
  '/page.js': ['text/javascript', bundle.outputFiles[0].text], '/deck.opf.json': ['application/json', JSON.stringify(deck)], '/arrival.mp4': ['video/mp4', clip], '/export.html': ['text/html', webPage],
};
const server = http.createServer((request, response) => {
  const found = served[request.url];
  if (!found) { response.writeHead(404); response.end(); return; }
  response.writeHead(200, {'content-type': found[0], 'content-length': Buffer.byteLength(found[1])}); response.end(found[1]);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const executablePath = process.env.OPF_TEST_BROWSER ?? chromium.executablePath();
const browser = await chromium.launch({executablePath}), errors = [];
const open = async (options = {}) => {
  const page = await browser.newPage({viewport: {width: 1000, height: 640}, ...options});
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(origin);
  await page.waitForFunction(() => document.querySelector('opf-deck').total > 0);
  return page;
};
const show = (page, startSlide = 1) => page.evaluate(async startSlide => {
  window.log = [];
  const element = document.querySelector('opf-deck'), session = window.session = await present(element.document, {baseUrl: element.base, fullscreen: false, startSlide});
  window.player = document.querySelector('[data-opf-player]').shadowRoot;
  for (const type of ['slidechange', 'stepchange']) session.addEventListener(type, event => window.log.push([type, type === 'stepchange' ? event.detail.step : event.detail.slide, performance.now()]));
}, startSlide);
/** The words of the slide a viewer sees: waiting parts are not drawn. */
const words = (page, selector = 'section[aria-roledescription="slide"]') => page.evaluate(selector => [...window.player.querySelectorAll(`${selector} text`)].filter(node => node.getClientRects().length && !node.closest('[aria-hidden="true"]')).map(node => node.textContent.trim()).filter(Boolean).join(' '), selector);
const at = page => page.evaluate(() => [window.session.slide, window.session.step, window.session.steps]);
const press = async (page, key, times = 1) => { for (let time = 0; time < times; time++) await page.keyboard.press(key); };
try {
  let page = await open();
  assert.equal(await page.evaluate(() => [...document.querySelector('opf-deck').shadowRoot.querySelectorAll('.slide text')].filter(node => node.getClientRects().length).length), 7, 'an embedded slide and its thumbnails show the finished slide');

  // ---- a click shows the next point, and only then the next slide; going back lands on the finished slide
  await show(page);
  assert.deepEqual([await at(page), await words(page)], [[1, 0, 3], 'Three points']);
  await press(page, 'ArrowRight');
  assert.deepEqual([await at(page), await words(page)], [[1, 1, 3], 'Three points First point']);
  assert.equal(await page.evaluate(() => window.player.querySelector('section[aria-roledescription="slide"]').getAnimations({subtree: true}).length > 0), true, 'the point fades in');
  assert.match(await page.evaluate(() => window.player.querySelector('[aria-live]').textContent), /First point/, 'a reader hears the point that came');
  if (shots) { await page.waitForTimeout(600); await page.screenshot({path: path.join(shots, 'step-1.png')}); }
  await press(page, 'ArrowRight', 3);
  assert.deepEqual(await at(page), [2, 0, 0]);
  await press(page, 'ArrowLeft');
  assert.deepEqual([await at(page), await words(page)], [[1, 3, 3], 'Three points First point Second point Third point']);
  assert.equal(await page.evaluate(() => window.player.querySelector('section[aria-roledescription="slide"]').getAnimations({subtree: true}).length), 0, 'nothing moves on the way back');
  await press(page, 'ArrowLeft', 2);
  assert.deepEqual([await at(page), await words(page)], [[1, 1, 3], 'Three points First point']);
  await page.keyboard.press('b'); await page.keyboard.press('b');
  assert.deepEqual(await at(page), [1, 1, 3], 'a blank screen keeps the step');
  assert.deepEqual(await page.evaluate(() => window.log.filter(([type]) => type === 'slidechange').map(([, slide]) => slide)), [2, 1], 'a step is not a change of slide');

  // ---- the speaker view: the slide as the audience sees it, what the next click brings, and both windows in step
  const [speaker] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('s')]);
  speaker.on('pageerror', error => errors.push(String(error)));
  await speaker.waitForFunction(() => document.querySelectorAll('svg text').length > 3 || document.querySelector('[data-opf-player], [data-opf-presenter]')?.shadowRoot?.querySelectorAll('svg text').length > 3);
  const seen = () => speaker.evaluate(() => { const root = document.querySelector('[data-opf-player], [data-opf-presenter]')?.shadowRoot ?? document; return [...root.querySelectorAll('svg')].filter(svg => svg.querySelector('text')).slice(0, 2).map(svg => [...svg.querySelectorAll('text')].filter(node => node.getClientRects().length && node.getAttribute('aria-hidden') !== 'true').map(node => node.textContent.trim()).filter(Boolean).join(' ')); });
  assert.deepEqual(await seen(), ['Three points First point', 'Three points First point Second point']);
  if (shots) await speaker.screenshot({path: path.join(shots, 'speaker.png')});
  await speaker.keyboard.press('ArrowRight');
  await page.waitForFunction(() => window.session.step === 2);
  assert.deepEqual((await seen())[0], 'Three points First point Second point');
  await speaker.close();

  // ---- an order of its own, a wipe, and a chart that grows by series
  await page.evaluate(() => window.session.goto(3));
  assert.equal(await words(page), 'Own order');
  await press(page, 'ArrowRight');
  assert.equal(await words(page), 'Own order Comes first');
  assert.equal(await page.evaluate(() => window.player.querySelector('section[aria-roledescription="slide"]').getAnimations({subtree: true}).length), 0, 'appear has no movement');
  await press(page, 'ArrowRight');
  assert.equal(await words(page), 'Own order Comes last Comes first');
  assert.ok(await page.evaluate(() => window.player.querySelector('section[aria-roledescription="slide"]').getAnimations({subtree: true})[0].effect.getKeyframes().some(frame => frame.clipPath)), 'the last block wipes in');
  await page.evaluate(() => window.session.goto(4));
  const bars = () => page.evaluate(() => [...window.player.querySelectorAll('section[aria-roledescription="slide"] [data-opf-reveal]')].filter(node => node.getClientRects().length).length);
  assert.deepEqual([await at(page), await bars()], [[4, 0, 2], 0]);
  if (shots) await page.screenshot({path: path.join(shots, 'chart-0.png')});
  await press(page, 'ArrowRight');
  assert.ok(await bars() > 0);
  if (shots) { await page.waitForTimeout(600); await page.screenshot({path: path.join(shots, 'chart-1.png')}); }
  await press(page, 'ArrowRight', 2);

  // ---- a slide that moves by itself: its steps share its time evenly
  await page.waitForFunction(() => window.session.slide === 6, undefined, {timeout: 8000});
  const moves = await page.evaluate(() => window.log.slice(window.log.findLastIndex(([type, value]) => type === 'slidechange' && value === 5)).slice(0, 4).map(([type, value, time], index, all) => [type, value, time - all[0][2]]));
  assert.deepEqual(moves.map(([type, value]) => [type, value]), [['slidechange', 5], ['stepchange', 1], ['stepchange', 2], ['slidechange', 6]]);
  for (const [index, wanted] of [[1, 600], [2, 1200], [3, 1800]]) assert.ok(Math.abs(moves[index][2] - wanted) < 250, `${moves[index]}, wanted ${wanted}`);

  // ---- a clip that waits starts when it arrives, over its own place
  const film = () => page.evaluate(() => { const box = window.player.querySelector('[data-opf-live-clip]').getBoundingClientRect(), video = window.player.querySelector('video'); return {wide: box.width > 100, paused: video.paused}; });
  assert.deepEqual(await film(), {wide: false, paused: true});
  await press(page, 'ArrowRight');
  await page.waitForFunction(() => window.player.querySelector('video').currentTime > 0.1);
  assert.deepEqual(await film(), {wide: true, paused: false});
  await page.close();

  // ---- a viewer who asks for less motion sees the points appear
  page = await open({reducedMotion: 'reduce'});
  await show(page);
  await press(page, 'ArrowRight');
  assert.deepEqual([await words(page), await page.evaluate(() => window.player.querySelector('section[aria-roledescription="slide"]').getAnimations({subtree: true}).length)], ['Three points First point', 0]);
  await page.close();

  // ---- the exported web page: finished on the page, one step at a time in its slideshow
  page = await browser.newPage({viewport: {width: 1000, height: 640}});
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(`${origin}/export.html`);
  assert.match(await page.evaluate(() => [...document.querySelectorAll('#cover text')].filter(node => node.getClientRects().length).map(node => node.textContent).join(' ')), /Third point/);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-opf-player]')?.shadowRoot.querySelector('section[aria-roledescription="slide"] svg'));
  await page.evaluate(() => { window.player = document.querySelector('[data-opf-player]').shadowRoot; });
  assert.equal(await words(page), 'Three points');
  await press(page, 'ArrowRight', 2);
  assert.equal(await words(page), 'Three points First point Second point');
  await page.close();
  assert.deepEqual(errors, []);

  // ---- a recording: the same shares of the slide's time, and a clip that waits is whole
  const boxes = ['#ff0000', '#0000ff'].map((fill, index) => ({shape: {name: 'rectangle', fill}, reveal: {step: index + 1, effect: index ? 'wipe' : 'fade'}}));
  const recorded = {name: 'Recorded', design: {transition: 'none'}, slides: [
    {blocks: boxes, design: {advance: {on: 'time', after: 3}}},
    {title: 'Film', blocks: [{text: 'Watch', reveal: {step: 1}}, {video: {src: 'arrival.mp4', trim: {to: 1}, muted: true}, reveal: {step: 2}}], design: {advance: {on: 'time', after: 'video', hold: 0.5}}},
  ]};
  const {bytes, duration} = await toVideo(recorded, {fonts, browser: executablePath, height: 360, mediaResolver: () => clip});
  assert.equal(duration, 4.5);
  served['/recorded.mp4'] = ['video/mp4', Buffer.from(bytes)];
  page = await browser.newPage();
  await page.goto(origin);
  const colors = await page.evaluate(async times => {
    const video = document.createElement('video'); video.muted = true; video.src = URL.createObjectURL(await (await fetch('/recorded.mp4')).blob());
    await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(video.error); });
    const canvas = new OffscreenCanvas(640, 360), context = canvas.getContext('2d', {willReadFrequently: true}), read = {};
    for (const time of times) {
      await new Promise(resolve => { video.onseeked = resolve; video.currentTime = time; });
      context.drawImage(video, 0, 0, 640, 360);
      const {data} = context.getImageData(0, 0, 640, 360), count = {red: 0, pale: 0, blue: 0};
      for (let index = 0; index < data.length; index += 4) { const [r, g, b] = data.subarray(index, index + 3); if (r > 200 && g < 60 && b < 60) count.red++; else if (r > 200 && g > 70 && g < 240 && Math.abs(g - b) < 30) count.pale++; if (b > 200 && r < 60 && g < 60) count.blue++; }
      read[time] = count;
    }
    return read;
  }, [0.5, 1.12, 1.8, 2.26, 2.9]);
  if (process.env.REVEALS_DUMP) console.log(colors);
  assert.deepEqual([colors[0.5].red, colors[0.5].blue], [0, 0], 'nothing has come yet');
  assert.ok(colors[1.12].pale > 10000 && colors[1.12].red < 100, 'the first box fades in');
  assert.ok(colors[1.8].red > 10000 && colors[1.8].blue === 0);
  assert.ok(colors[2.26].blue > colors[2.9].blue * 0.3 && colors[2.26].blue < colors[2.9].blue * 0.8, 'the second box is uncovered from one side');
} finally {
  await browser.close();
  server.close();
}
console.log('reveals-browser: parts come one click at a time, in the slideshow, the web page and a recording.');
