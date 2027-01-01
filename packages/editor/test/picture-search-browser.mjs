import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Add content, Image in a real browser, on the built playground (npm run build:playground): a search asks the host's picture service for the
// words alone, a click copies the picture into the deck as one undoable step, a failed search says so, and the deck saves to PowerPoint with
// the SVG drawing and its bitmap. The picture service is answered by this test; nothing leaves the machine.
const root = fileURLToPath(new URL('../artifacts/playground/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf' };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
    const target = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    const relative = path.relative(root, target);
    if (relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403).end(); return; }
    const body = await readFile(target);
    res.writeHead(200, { 'Content-Type': types[path.extname(target)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" width="300" height="200"><rect x="20" y="20" width="260" height="160" fill="#006b54"/></svg>';
const found = { total: 2, pictures: ['team-meeting', 'desk-work'].map(name => ({ name: `opf-graphics:${name}`, title: name === 'team-meeting' ? 'Team meeting' : 'Working at a desk', library: 'OPF Graphics', gallery: 'graphics', license: 'CC0-1.0', use: 'Free, also for client work', file: `https://media.opf.gallery/opf-graphics/${name}.svg` })) };
const source = { name: 'Plan', design: { theme: 'studio' }, slides: [{ title: 'One meeting a week', list: ['Risks first', 'One owner'] }] };

let browser;
try {
  browser = await chromium.launch({ channel: process.platform === 'win32' && !process.env.CI ? 'msedge' : undefined });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [], asked = [], other = [];
  let down = false;
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  await page.route(url => !['127.0.0.1'].includes(url.hostname) && url.protocol === 'https:', route => {
    const url = new URL(route.request().url()), headers = { 'access-control-allow-origin': '*' };
    if (url.pathname === '/api/pictures') {
      asked.push(url.search);
      return down ? route.fulfill({ status: 503, headers, body: '' }) : route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(found) });
    }
    if (url.hostname === 'media.opf.gallery') return route.fulfill({ status: 200, headers, contentType: 'image/svg+xml', body: SVG });
    other.push(url.href);
    return route.abort();
  });
  await page.addInitScript(deck => { globalThis.OPF_EDITOR_HOST = { persistence: false, document: deck }; }, source);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
  await page.waitForSelector('#preview svg [data-opf-path="slides.0.title"]', { timeout: 60000 });
  const deck = () => page.evaluate(() => structuredClone(globalThis.opfEditor.session.presentation));
  const waitDeck = (text, there) => page.waitForFunction(([value, wanted]) => JSON.stringify(globalThis.opfEditor.session.presentation).includes(value) === wanted, [text, there], { timeout: 30000 });
  const panel = page.getByRole('dialog', { name: 'Add content' });
  const search = page.getByRole('searchbox', { name: 'Search pictures' }), pictures = page.getByRole('group', { name: 'Pictures', exact: true });
  const open = async () => { await page.click('#insert-content'); await panel.getByLabel('Content type').selectOption('image'); };

  // Nothing is asked before a search, and only an image has one.
  await page.click('#insert-content');
  assert.equal(await search.isHidden(), true);
  await panel.getByLabel('Content type').selectOption('image');
  assert.equal(await search.isVisible(), true);
  assert.deepEqual(asked, []);

  await search.fill('meeting');
  await pictures.getByRole('button').first().waitFor();
  assert.deepEqual(asked, ['?q=meeting&limit=48']);
  assert.equal(await pictures.getByRole('button').count(), 2);
  await pictures.getByRole('button', { name: 'Team meeting. OPF Graphics, CC0-1.0. Free, also for client work' }).click();
  await waitDeck('asset:team-meeting', true);
  const added = await deck();
  assert.match(added.assets['team-meeting'].src, /^data:image\/svg\+xml;base64,/);
  assert.equal(await panel.count(), 0, 'the panel closes');
  await page.waitForFunction(() => !/Image unavailable/.test(document.querySelector('#preview svg')?.textContent ?? '') && document.querySelector('#preview svg image'));

  // The deck saves to PowerPoint: the drawing and the bitmap for readers without SVG.
  await page.locator('#export-menu button').first().click();
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: /^PowerPoint/ }).or(page.getByRole('menuitem', { name: /^PowerPoint/ })).first().click()]);
  const file = (await readFile(await download.path())).toString('latin1');
  assert.match(file, /ppt\/media\/[^\/]*\.svg/);
  assert.match(file, /ppt\/media\/[^\/]*\.png/);
  await page.keyboard.press('Escape');

  await page.click('#undo');
  await waitDeck('team-meeting', false);
  assert.deepEqual(await deck(), source);

  // A search that is down says so, and the panel still takes an address.
  down = true;
  await open();
  await search.fill('desk');
  await page.getByText('The picture search did not answer. Try again in a moment.').waitFor();
  assert.equal(await panel.getByLabel('Media URL or asset reference').isVisible(), true);

  assert.deepEqual(other, []);
  assert.deepEqual(errors, []);
  console.log('Picture search (browser) passed.');
} finally {
  await browser?.close();
  server.close();
}
