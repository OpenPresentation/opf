import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startWorkspacePage, deck } from './support/workspace-page.mjs';

// CE-22 in a real browser: the library browser (src/library-panel.js) on a bare page with the package stylesheet and the gallery catalog. Each kind
// with its picture, search, applying to the deck and to a slide as one undoable edit, the record in use, Undo, a source at a web address (slow,
// failing, tried again), suggestions, the keyboard, read-only, a tab of the Studio, a phone width, an axe pass, and destroy without leaks.
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const checks = [];
const mark = (name) => checks.push(name);
const app = await startWorkspacePage({
  bundle: { extraEntry: `import * as library from './src/library.js'; import * as panel from './src/library-panel.js'; window.opfLib = { ...library, ...panel };` },
  body: '<div id="host" style="height:800px;padding:16px;box-sizing:border-box;display:flex;flex-direction:column"></div>',
});
const { page, errors } = app;
const ev = (fn, arg) => page.evaluate(fn, arg);
const mount = (setup) => ev(async ({ source, setup }) => {
  window.t?.library.destroy();
  const { opfWs, opfLib } = window;
  const session = opfWs.createEditorSession(source, { catalogs: [opfWs.gallery] });
  const t = (window.t = { session, slide: 1, applied: [], status: [], asked: [] });
  t.library = opfLib.mountLibrary(document.querySelector('#host'), {
    editor: session,
    getSlideIndex: () => t.slide,
    onApply: ({ record, changed }) => t.applied.push([record.id, changed]),
    onStatus: (message) => t.status.push(message),
    ...(setup ? new Function('t', 'opfWs', 'opfLib', `return ${setup}`)(t, opfWs, opfLib) : {}),
  });
  await t.library.ready;
}, { source: deck(3), setup });
const doc = () => ev(() => window.t.session.presentation);
const kind = (name) => page.locator('.opf-library-kinds').getByRole('button', { name, exact: true });
const cards = page.locator('.opf-library-card');
const card = (name) => cards.filter({ has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }) });
const count = page.locator('.opf-library-count');
const note = page.locator('.opf-library-foot [role=status]');
const search = page.getByRole('searchbox', { name: 'Search the library' });
const target = page.getByRole('combobox', { name: 'Apply to' });

try {
  // ---- every kind, with a picture where the record has one --------------------------------------------------------------------------------
  await mount();
  const sizes = await ev(() => Object.fromEntries(Object.keys(window.opfLib.LIBRARY_KINDS).map((name) => [name, Object.keys(window.opfWs.gallery[name]).length])));
  const pictures = { Themes: '.opf-design-menu-thumb', Colors: '.opf-design-menu-swatches', Fonts: '.opf-library-type', Layouts: '.opf-design-menu-thumb[data-section=layout]' };
  for (const [index, name] of ['Themes', 'Colors', 'Fonts', 'Layouts', 'Narratives', 'Audiences', 'Purposes', 'Tones'].entries()) {
    await kind(name).click();
    const total = Object.values(sizes)[index];
    await page.waitForFunction((n) => document.querySelectorAll('.opf-library-card').length === n, total);
    assert.equal(await kind(name).getAttribute('aria-pressed'), 'true');
    assert.equal(await count.innerText(), `${total} results`);
    if (pictures[name]) assert.equal(await page.locator(`.opf-library-card > ${pictures[name]}`).count(), total, `${name}: a picture for each`);
    assert.equal(await target.isVisible(), index < 4, `${name}: a target only where a slide can have its own`);
    if (process.env.OPF_SHOTS) await page.screenshot({ path: `${process.env.OPF_SHOTS}/library-${name.toLowerCase()}.png` });
  }
  await kind('Themes').click();
  await card('Night').waitFor();
  assert.deepEqual(await card('Night').locator('.opf-design-menu-thumb').evaluate((node) => { const paint = (color) => Object.assign(document.createElement('i'), { style: `color:${color}` }).style.color; return [node.style.backgroundColor, node.firstElementChild.style.backgroundColor].map((color) => color === paint(window.opfWs.gallery.colorSchemes.night.dark1) ? 'dark1' : color === paint(window.opfWs.gallery.colorSchemes.night.light1) ? 'light1' : color); }), ['dark1', 'light1'], 'a dark theme is drawn dark');
  mark('kinds and pictures');

  // ---- applying -----------------------------------------------------------------------------------------------------------------------------
  assert.equal(await card('Studio').getAttribute('aria-pressed'), 'true', 'the theme in use is marked');
  await card('Studio').click();
  assert.equal(await ev(() => window.t.session.canUndo), false, 'choosing it again changes nothing');
  assert.equal(await note.innerText(), 'Studio is already in use.');
  await card('Night').click();
  assert.equal((await doc()).design.theme, 'night');
  assert.equal(await note.innerText(), 'Night applied to whole presentation.');
  assert.equal(await card('Night').getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  assert.equal((await doc()).design.theme, 'studio');
  assert.equal(await ev(() => window.t.session.canUndo), false, 'one step');
  await target.selectOption({ label: 'Slide 2' });
  await card('Gazette').click();
  assert.equal((await doc()).slides[1].design.theme, 'gazette');
  assert.equal((await doc()).design.theme, 'studio');
  await ev(() => window.t.session.applyPatch([{ op: 'replace', path: '/name', value: 'Renamed' }]));
  assert.equal(await page.getByRole('button', { name: 'Undo', exact: true }).isVisible(), false, 'a later edit retires its Undo');
  await kind('Layouts').click();
  await page.waitForFunction(() => document.querySelector('.opf-library-results').dataset.kind === 'layouts');
  assert.equal(await target.evaluate((node) => node.selectedOptions[0].textContent), 'Slide 2', 'a layout is always for a slide');
  const layout = await cards.nth(3).evaluate((node) => JSON.parse(node.dataset.key)[3]);
  await cards.nth(3).click();
  assert.equal((await doc()).slides[1].layout, layout);
  assert.deepEqual(await ev(() => window.t.applied.map(([, changed]) => changed)), [false, true, true, true]);
  mark('apply');

  // ---- search and the keyboard ----------------------------------------------------------------------------------------------------------------
  await kind('Themes').click();
  await card('Night').waitFor();
  await target.selectOption('deck');
  await search.fill('zzzz');
  assert.equal(await count.innerText(), 'Nothing matches “zzzz”.');
  await search.fill('night');
  assert.ok(await card('Night').isVisible());
  await search.fill('');
  await search.press('ArrowDown');
  assert.equal(await ev(() => document.activeElement.getAttribute('aria-pressed')), 'true', 'the arrow key goes to the record in use');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  assert.equal(await cards.nth(1).evaluate((node) => node === document.activeElement), true);
  assert.equal(await page.locator('.opf-library-card[tabindex="0"]').count(), 1, 'one Tab stop');
  const second = await cards.nth(1).locator('strong').innerText();
  await page.keyboard.press('Enter');
  assert.match(await note.innerText(), new RegExp(`^${second} `));
  assert.equal(await cards.nth(1).evaluate((node) => node === document.activeElement), true, 'focus stays on the choice');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  assert.equal(await search.evaluate((node) => node === document.activeElement), true);
  mark('search and keyboard');

  // ---- sources: the document, and an address that is slow, then fails, then answers -----------------------------------------------------------
  await mount(`{ sources: [opfLib.gallerySource([opfWs.gallery]), opfLib.documentSource(), opfLib.urlSource('https://orchard.example/catalog.json', { label: 'Orchard', fetch: () => new Promise((resolve, reject) => { t.answer = (body) => body ? resolve(new Response(JSON.stringify(body))) : reject(Error('Could not reach the library.')); }) })] }`);
  const from = page.getByRole('combobox', { name: 'From' });
  await from.selectOption({ label: 'This presentation' });
  await page.waitForFunction(() => document.querySelector('.opf-library-count').textContent === 'Nothing here yet.');
  await from.selectOption({ label: 'Orchard' });
  assert.equal(await count.innerText(), 'Loading…');
  await from.selectOption({ label: 'Gallery' });
  await card('Night').waitFor();
  await ev(() => window.t.answer());
  assert.ok(await card('Night').isVisible(), 'a late answer for another source is dropped');
  await from.selectOption({ label: 'Orchard' });
  await ev(() => window.t.answer());
  await page.getByRole('button', { name: 'Try again' }).waitFor();
  assert.equal(await count.innerText(), 'Could not reach the library.');
  await page.getByRole('button', { name: 'Try again' }).click();
  await ev(() => { const { gallery } = window.opfWs; window.t.answer({ source: 'https://orchard.example/', themes: { dusk: { ...gallery.themes.night, name: '<b>Dusk</b>', colorScheme: 'bark' } }, colorSchemes: { bark: { ...Object.values(gallery.colorSchemes)[0], light1: '#123456', dark1: '#123456' } } }); });
  await cards.first().waitFor();
  assert.equal(await cards.first().locator('strong').innerText(), '<b>Dusk</b>', 'a name is text');
  assert.equal(await cards.first().locator('.opf-design-menu-thumb').evaluate((node) => node.style.backgroundColor), 'rgb(18, 52, 86)', 'drawn in the scheme of its own catalog');
  await cards.first().click();
  assert.equal((await doc()).design.theme, 'orchard-example:dusk');
  assert.ok((await doc()).catalogs['orchard-example'].colorSchemes.bark);
  assert.equal(await cards.first().getAttribute('aria-pressed'), 'true');
  await from.selectOption({ label: 'This presentation' });
  await cards.first().waitFor();
  assert.equal(await cards.first().getAttribute('aria-pressed'), 'true', 'the same record in the document is in use too');
  assert.equal(await cards.first().locator('.opf-design-menu-thumb').evaluate((node) => node.style.backgroundColor), 'rgb(18, 52, 86)');
  mark('sources');

  // ---- suggestions are shown, never applied ---------------------------------------------------------------------------------------------------
  await mount(`{ suggest: async (request) => { t.asked.push([request.kind, request.query, request.records.length, request.slideIndex]); return t.fail ? Promise.reject(Error('No answer.')) : ['gazette', 'made-up', 'night', 'gazette']; } }`);
  await search.fill('for a newspaper');
  await page.getByRole('button', { name: 'Suggest', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.opf-library-count').textContent === '2 suggestions');
  assert.deepEqual(await cards.locator('strong').allInnerTexts(), ['Gazette', 'Night']);
  assert.deepEqual(await ev(() => window.t.asked), [['themes', 'for a newspaper', sizes.themes, undefined]]);
  assert.equal(await ev(() => window.t.session.canUndo), false);
  await search.fill('');
  assert.equal(await cards.count(), sizes.themes, 'a new search leaves the suggestions');
  await ev(() => { window.t.fail = true; });
  await page.getByRole('button', { name: 'Suggest', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.opf-library-count').textContent === 'No answer.');
  mark('suggest');

  // ---- a host's own pictures --------------------------------------------------------------------------------------------------------------------
  await mount(`{ kinds: ['layouts'], preview: (record) => record.id === 'cover' ? 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' : record.id === 'section' ? Object.assign(document.createElement('i'), { id: 'own' }) : undefined }`);
  assert.deepEqual(await cards.evaluateAll((nodes) => nodes.slice(0, 5).map((node) => node.firstElementChild.tagName)), ['IMG', 'SPAN', 'SPAN', 'SPAN', 'I']);
  assert.equal(await page.locator('.opf-library-kinds').isVisible(), false, 'one kind needs no switch');
  const splits = await card('Cover split').locator('.opf-design-menu-thumb-row').evaluate((node) => [...node.children].map((part) => Math.round(part.getBoundingClientRect().left)));
  assert.ok(splits[0] > splits[1], 'the picture of a mirrored layout is on the other side');
  mark('host pictures');

  // ---- read-only, accessibility, destroy -------------------------------------------------------------------------------------------------------
  await mount();
  await page.addScriptTag({ content: axeSource });
  for (const name of ['Themes', 'Fonts', 'Layouts', 'Tones']) {
    if (name !== 'Themes') await kind(name).click();
    await cards.first().waitFor();
    const found = await ev(async () => (await window.axe.run('.opf-library')).violations.map((violation) => [violation.id, violation.nodes[0].html]));
    assert.deepEqual(found, [], name);
  }
  await ev(() => window.t.library.setReadOnly(true));
  assert.equal(await cards.first().isDisabled(), true);
  const listeners = await ev(() => { window.t.library.destroy(); window.t.library.destroy(); window.t.session.applyPatch([{ op: 'replace', path: '/name', value: 'After' }]); return document.querySelectorAll('.opf-library').length; });
  assert.equal(listeners, 0);
  mark('read-only, axe and destroy');

  // ---- a tab of the Studio, wide and on a phone: no dialog ---------------------------------------------------------------------------------------
  const openStudio = (width) => ev(async ({ source, width }) => {
    window.ed?.destroy();
    document.querySelector('#host')?.remove();
    const host = Object.assign(document.createElement('div'), { id: 'host' });
    host.style.cssText = `width:${width}px;height:760px;position:relative`;
    document.body.append(host);
    const { opfWs, opfLib } = window;
    const ed = window.ed = opfWs.createOpfEditor(host, { fonts: window.fonts, catalogs: [opfWs.gallery], document: source, layout: 'studio', studio: { hostPanels: [{ id: 'library', label: 'Library', mount(element, editor) {
      const library = opfLib.mountLibrary(element, { editor: editor.session, getSlideIndex: () => editor.slideIndex });
      return library.destroy;
    } }] } });
    await ed.ready;
  }, { source: deck(3), width });
  await page.setViewportSize({ width: 1440, height: 800 });
  await openStudio(1400);
  await page.getByRole('tab', { name: 'Library' }).click();
  await card('Night').click();
  assert.equal(await ev(() => window.ed.session.presentation.design.theme), 'night');
  assert.equal(await page.locator('.opf-library').evaluate((node) => node.scrollWidth <= node.clientWidth), true, 'nothing is cut in the tab');
  if (process.env.OPF_SHOTS) await page.screenshot({ path: `${process.env.OPF_SHOTS}/library-studio.png` });
  await page.setViewportSize({ width: 390, height: 780 });
  await openStudio(380);
  await page.locator('.opf-studio-sheetbar').getByRole('button', { name: 'Design' }).click();
  await page.getByRole('tab', { name: 'Library' }).click();
  await kind('Colors').click();
  await cards.nth(2).waitFor();
  assert.equal(await page.locator('.opf-library').evaluate((node) => node.scrollWidth <= node.clientWidth), true, 'nothing is cut on a phone');
  if (process.env.OPF_SHOTS) await page.screenshot({ path: `${process.env.OPF_SHOTS}/library-phone.png` });
  const name = await cards.nth(2).evaluate((node) => JSON.parse(node.dataset.key)[3]);
  await cards.nth(2).click();
  assert.equal(await ev(() => window.ed.session.presentation.design.colorScheme), name);
  assert.equal(await page.locator('dialog, [aria-modal=true]').evaluateAll((nodes) => nodes.filter((node) => node.getClientRects().length).length), 0);
  await ev(() => window.ed.destroy());
  assert.equal(await page.locator('.opf-library').count(), 0);
  mark('a Studio tab');

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await app.close();
}
