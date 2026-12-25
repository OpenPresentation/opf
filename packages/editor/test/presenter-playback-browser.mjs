import assert from 'node:assert/strict';
import { startPresenterPage } from './support/presenter-page.mjs';

// opf#1865: the editor presents with the web viewer's slideshow: views, timers, transitions, the overview and the pen work in it, and a deck that
// is edited while it shows is drawn again on the same slide. The slideshow itself is tested in the render package (test/playback-browser.mjs).
const app = await startPresenterPage();
const { page, errors } = app;
const picture = (color, alt) => ({ src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="${color}"/></svg>`)}`, alt });
try {
  const shown = () => page.evaluate(() => window.presenter.getSlide());
  const words = () => page.locator('.opf-presenter-slide').innerHTML();
  const start = (deck, at = 0) => page.evaluate(([value, index]) => {
    window.presenter?.destroy();
    window.changes = [];
    window.editor = window.opfPresent.createEditorSession({ name: 'Playback', design: { theme: 'studio', fontScheme: 'roboto' }, ...value }, { rejectInvalid: true, catalogs: [window.opfPresent.gallery] });
    window.presenter = window.opfPresent.createPresenter(document.getElementById('host'), { editor: window.editor, fonts: window.fonts, onSlideChange: (slide) => window.changes.push(slide) });
    return window.presenter.start(index);
  }, [deck, at]);

  await start({ slides: [
    { id: 'one', title: 'Views', views: [{ label: 'Plan', image: picture('teal', 'The plan') }, { label: 'Result', image: picture('navy', 'The result') }] },
    { id: 'two', title: 'Timed', text: 'Moves on', design: { advance: { on: 'time', after: 0.6 }, transition: { type: 'push', duration: 0.2 } } },
    { id: 'three', title: 'Last', text: 'Stays' },
  ] });
  assert.match(await words(), /The plan/);
  await page.getByRole('button', { name: 'Result' }).click();
  assert.match(await words(), /The result/, 'the view switch works, and the click does not move the slide');
  await page.keyboard.press('v');
  assert.match(await words(), /The plan/);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => window.presenter.getSlide() === 2, undefined, { timeout: 5000 });
  assert.deepEqual(await page.evaluate(() => window.changes), [1, 2], 'the host hears a slide that moved on by itself');

  await page.keyboard.press('o');
  assert.equal(await page.locator('.opf-presenter .overview .grid button').count(), 3);
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  assert.equal(await shown(), 0, 'the overview opens a slide');
  await page.keyboard.press('d');
  assert.equal(await page.getByRole('button', { name: 'Pen (D)' }).getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.presenter.isRunning()), true, 'Escape puts the pen away first');

  // The deck changes while it shows.
  const edit = (change) => page.evaluate((source) => { const next = structuredClone(window.editor.presentation); new Function('deck', source)(next); window.editor.replaceDocument(next); }, change);
  await edit(`deck.slides[0].title = 'New views'`);
  await page.waitForFunction(() => document.querySelector('.opf-presenter-slide svg').textContent.includes('New'));
  assert.equal(await shown(), 0);
  await edit(`deck.slides.splice(1, 2)`);
  await page.keyboard.press('ArrowRight');
  assert.equal(await shown(), 0, 'there is no next slide any more');
  await edit(`deck.slides[0].hidden = true`);
  await page.locator('.opf-presenter-cover').waitFor();
  assert.equal(await shown(), -1);
  await edit(`delete deck.slides[0].hidden`);
  await page.locator('.opf-presenter-slide svg').waitFor();
  assert.equal(await shown(), 0, 'a slide that is shown again is presented');

  // A hidden slide that a link opened stays through an edit, and is left behind with the next step.
  await start({ slides: [{ id: 'a', title: 'First', text: [{ text: 'Go', link: 'slide:more' }] }, { id: 'more', title: 'More', hidden: true }, { id: 'c', title: 'Closing' }] });
  await page.locator('.opf-presenter a[data-opf-slide-link="more"]').first().click();
  assert.equal(await shown(), 1);
  await edit(`deck.slides[1].title = 'Even more'`);
  await page.waitForFunction(() => document.querySelector('.opf-presenter-slide svg').textContent.includes('Even'));
  assert.equal(await shown(), 1);
  await page.keyboard.press('ArrowRight');
  assert.equal(await shown(), 2);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await shown(), 0, 'the hidden slide is not a step');

  if (process.argv[2]) { await page.mouse.move(500, 300); await page.waitForTimeout(300); await page.screenshot({ path: `${process.argv[2]}/editor-present.png` }); }
  await page.evaluate(() => window.presenter.destroy());
  assert.deepEqual(errors, []);
  console.log('presenter playback: the editor presents with the shared slideshow.');
} finally { await app.close(); }
