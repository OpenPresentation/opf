// opf#1865: the exported web page, opened from a disk in a real browser: its own slides, fonts and clips, the slideshow's controls, no request
// to any network, and only its own script. The second page plays its clip from a file beside it, as an offline package does.
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {loadFonts} from '../dist/fonts-node.js';
import {toWebPage} from '../dist/web-page.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const media = path.resolve(root, '../../scripts/native-acceptance/qualification/decks/assets');
const clip = await readFile(path.join(media, 'arrival.mp4')), captions = await readFile(path.join(media, 'arrival.vtt'));
const still = `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#0b3954"/>${'<path d="M0 0h1v1z"/>'.repeat(60)}</svg>`).toString('base64')}`;
const deck = {
  name: 'Harbor </script><b>day</b>', language: 'en-US', design: {transition: {type: 'fade', duration: 0.2}}, assets: {still: {src: still, alt: 'The harbor'}},
  slides: [
    {id: 'views', title: 'Two views', notes: 'Greet </script> everyone', views: [{label: 'Film', video: {src: 'media/arrival.mp4', preview: 'asset:still', captions: 'media/arrival.vtt'}}, {label: 'Drawing', image: 'asset:still'}]},
    {id: 'timed', title: 'Moves on', text: 'By itself', design: {advance: {on: 'time', after: 0.6}}},
    {id: 'secret', title: 'Hidden', hidden: true, text: 'Only by link'},
    {id: 'last', title: 'Last', image: 'asset:still'},
  ],
};
const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const dataUri = (type, bytes) => `data:${type};base64,${bytes.toString('base64')}`;
const inside = await toWebPage(deck, {fonts, mediaResolver: (_, {kind}) => (kind === 'video' ? dataUri('video/mp4', clip) : dataUri('text/vtt', captions))});
const beside = await toWebPage(deck, {fonts, mediaResolver: (source, {kind}) => (kind === 'video' ? source : dataUri('text/vtt', captions))});
const heard = [];
const without = await toWebPage(deck, {fonts, onDiagnostic: diagnostic => heard.push(diagnostic.code)});

assert.equal(inside.split(still).length - 1, 1, 'a picture on several slides is in the page once');
assert.ok(!inside.includes('Harbor </script>') && !inside.includes('Greet </script>'), 'no text of the deck ends a script');
assert.deepEqual(heard, ['clip-not-embedded', 'clip-not-embedded'], 'a clip and captions that are left out are reported');
assert.equal(inside, await toWebPage(deck, {fonts, mediaResolver: (_, {kind}) => (kind === 'video' ? dataUri('video/mp4', clip) : dataUri('text/vtt', captions))}), 'the same deck gives the same page');
await assert.rejects(toWebPage({name: 'None', slides: [{title: 'A', hidden: true}]}, {fonts}), /no slides to present/);

const folder = await mkdtemp(path.join(os.tmpdir(), 'opf-web-page-'));
await mkdir(path.join(folder, 'media'));
await writeFile(path.join(folder, 'media/arrival.mp4'), clip);
const browser = await chromium.launch(process.env.OPF_TEST_BROWSER ? {executablePath: process.env.OPF_TEST_BROWSER} : {});
const shots = process.argv[2];
try {
  for (const [name, html] of Object.entries({inside, beside, without})) {
    const file = path.join(folder, `${name}.html`), problems = [], requests = [];
    await writeFile(file, html);
    const page = await browser.newPage({viewport: {width: 1000, height: 640}});
    page.on('pageerror', error => problems.push(String(error)));
    page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
    page.on('request', request => { if (/^(https?|wss?|ftp):/.test(request.url())) requests.push(request.url()); });
    await page.goto(pathToFileURL(file).href);
    assert.equal(await page.title(), 'Harbor </script><b>day</b>');
    assert.equal(await page.locator('#cover svg').count(), 1, `${name}: the first slide shows before the show`);
    if (shots) await page.screenshot({path: path.join(shots, `web-page-${name}-start.png`)});
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-opf-player]')?.shadowRoot.querySelector('svg'));
    const shadow = page.locator('[data-opf-player]');
    if (name === 'without') assert.equal(await shadow.locator('video').count(), 0, 'without the file the slide keeps the clip\'s picture');
    else {
      await page.waitForFunction(() => { const video = document.querySelector('[data-opf-player]').shadowRoot.querySelector('video'); return video && video.currentTime > 0.1 && video.videoWidth > 0; });
      const facts = await page.evaluate(() => { const video = document.querySelector('[data-opf-player]').shadowRoot.querySelector('video'); return {source: video.currentSrc, tracks: video.textTracks.length}; });
      assert.match(facts.source, name === 'inside' ? /^blob:/ : /^file:.*media\/arrival\.mp4$/);
      assert.equal(facts.tracks, 1);
    }
    if (shots) await page.screenshot({path: path.join(shots, `web-page-${name}-show.png`)});
    const family = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(face => face.status === 'loaded').length; });
    assert.ok(family > 0, `${name}: the page's own fonts are used`);
    await page.keyboard.press('v');
    await page.waitForFunction(() => /Drawing/.test(document.querySelector('[data-opf-player]').shadowRoot.querySelector('[aria-pressed="true"],[aria-checked="true"],[aria-selected="true"]')?.textContent ?? ''));
    await page.keyboard.press('ArrowRight');
    // The timed slide goes on by itself, past the hidden one.
    await page.waitForFunction(() => /Last/.test(document.querySelector('[data-opf-player]').shadowRoot.querySelector('[aria-live]')?.textContent ?? ''), undefined, {timeout: 5000});
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[data-opf-player]'));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'start', `${name}: focus returns to the button`);
    assert.deepEqual(requests, [], `${name}: nothing is requested`);
    assert.deepEqual(problems, [], `${name}: no error`);
    await page.close();
  }
} finally {
  await browser.close();
  await rm(folder, {recursive: true, force: true});
}
console.log('web-page-browser: the page plays from a disk, with its clips inside or beside it, and requests nothing.');
