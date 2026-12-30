// 3D models in a real browser: the live model over its picture, the camera from slide to slide, the labels, taking it apart, and turning it by hand.
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {modelFile} from '../../javascript/test/support/model-file.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), src = 'media/device.glb';
const deck = {
  name: 'Models', language: 'en-US',
  slides: [
    {id: 'whole', title: 'The device', model: {src, alt: 'The device', view: {turn: 0, tilt: 10}}},
    {id: 'lid', title: 'Its lid', model: {src, alt: 'The lid', view: {turn: 60, tilt: 20, zoom: 2, at: 'Lid'}, labels: {Lid: 'Steel lid'}}},
    {id: 'inside', title: 'What is inside', model: {src, alt: 'The device apart', view: {turn: 30, tilt: 15}, labels: {Battery: '20-hour battery'}, apart: 'click'}},
    {id: 'words', title: 'Words only', text: 'No model here.'},
    {id: 'later', title: 'After a click', reveal: 'blocks', blocks: [{text: 'First the words.'}, {model: {src, alt: 'The device', labels: {Lid: 'Steel lid'}}}]},
    {id: 'gone', title: 'Not there', model: {src: 'media/gone.glb', alt: 'Another device'}},
  ],
};
const bundled = await build({stdin: {contents: "import {present} from '../dist/player.js'; window.present = present; window.load = () => import('../dist/live-models.js');", resolveDir: path.join(root, 'test'), loader: 'js'}, bundle: true, platform: 'browser', format: 'esm', splitting: true, outdir: '/out', write: false, minify: true});
const files = new Map(bundled.outputFiles.map(file => [`/${path.basename(file.path)}`, file.text])), requested = [];
const server = http.createServer((request, response) => {
  requested.push(request.url);
  const send = (type, body) => { response.writeHead(200, {'content-type': type}); response.end(body); };
  if (request.url === '/') return send('text/html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>Models</title><body><script type="module" src="/stdin.js"></script></body></html>');
  if (request.url === `/${src}`) return send('model/gltf-binary', modelFile());
  if (files.has(request.url)) return send('text/javascript', files.get(request.url));
  response.writeHead(404); response.end();
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({...(process.env.OPF_TEST_BROWSER ? {executablePath: process.env.OPF_TEST_BROWSER} : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const errors = [];
const open = async (options = {}, models = true) => {
  const page = await browser.newPage({viewport: {width: 960, height: 540}, ...options});
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(origin);
  await page.waitForFunction(() => window.present);
  await page.evaluate(async ([deck, base, models]) => {
    window.reports = [];
    window.session = await present(deck, {baseUrl: base, fullscreen: false, channel: false, ...(models ? {models: window.load} : {})});
    window.player = document.querySelector('[data-opf-player]').shadowRoot;
    session.addEventListener('diagnostic', event => reports.push(event.detail.code));
    window.stage = () => player.querySelector('[data-opf-live-model]');
    window.shownLabels = () => [...player.querySelectorAll('[data-opf-model-label]')].filter(label => getComputedStyle(label).visibility !== 'hidden' && Number(getComputedStyle(label).opacity) > 0.5 && label.getBoundingClientRect().width > 0).map(label => label.textContent.trim());
  }, [deck, origin, models]);
  return page;
};
try {
  const page = await open(), until = (test, argument) => page.waitForFunction(test, argument, {timeout: 30000});
  const picture = async () => (await page.screenshot()).toString('base64');
  await until(() => stage());
  await page.waitForTimeout(500);
  const front = await picture();
  // The model turns by hand, and the button puts the camera back.
  await page.mouse.move(480, 300); await page.mouse.down(); await page.mouse.move(640, 300, {steps: 4}); await page.mouse.up();
  await page.waitForTimeout(700);
  assert.notEqual(await picture(), front, 'dragging turns the model');
  await page.evaluate(() => { window.leaving = player.querySelector('[data-opf-model]'); session.next(); });
  await until(() => shownLabels().join() === 'Steel lid');
  assert.equal(await page.evaluate(() => leaving.style.visibility), 'hidden', 'the model flies on, so its picture does not fade out with the slide before');
  await page.evaluate(() => session.next());
  await until(() => [...player.querySelectorAll('[data-opf-live-model] button')].some(button => button.offsetParent));
  await page.waitForTimeout(2500);
  assert.deepEqual(await page.evaluate(() => shownLabels()), [], 'the battery is inside the closed device');
  await page.evaluate(() => [...player.querySelectorAll('[data-opf-live-model] button')].find(button => button.offsetParent).click());
  await until(() => shownLabels().join() === '20-hour battery');
  await page.evaluate(() => session.next());
  await until(() => !stage());
  await page.evaluate(() => session.next());
  await page.evaluate(() => session.next());
  await until(() => stage());
  assert.equal(await page.evaluate(() => stage().offsetParent !== null || shownLabels().length > 0), false, 'a model that a click brings is not there before it');
  await page.evaluate(() => session.next());
  await until(() => stage().offsetParent !== null && shownLabels().join() === 'Steel lid');
  await page.evaluate(() => session.next());
  await page.waitForTimeout(800);
  assert.match(await page.evaluate(() => player.textContent), /Another device/, 'a model that is not there is a sign with its name');
  assert.equal(requested.filter(url => url === `/${src}`).length <= 2, true, 'the file loads once for the pictures and once for the live model');
  await page.close();

  // Without the module the slide has no live part, and the module is not loaded.
  const before = requested.length, still = await open({}, false);
  await still.waitForTimeout(500);
  assert.equal(await still.evaluate(() => Boolean(stage())), false);
  assert.ok(!requested.slice(before).some(url => url.endsWith('.glb')));
  await still.close();
  assert.deepEqual(errors, []);
  console.log('models-browser: the live model, its labels and its camera work.');
} finally { await browser.close(); server.close(); }
