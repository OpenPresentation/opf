// The Studio at 1,000 slides (#1966): opening, selecting, editing and reviewing stay inside a limit.
//
// Two judgments, as in startup-perf-browser.mjs. The work counts do not depend on the machine: an edit of one slide analyzes one slide for its
// fonts, draws one card of the slide list again and copies nothing else. The times are the median of a few rounds. Measured on a 4-core cloud machine
// before this work and after it: first slide 67 s and 18 s, a title edit 4.6 s and 0.7 s, the review after it 17 s and 1.7 s, adding a slide 17 s
// and 1 s. The limits lie between the two, and a CI runner gets twice the time.
import assert from 'node:assert/strict';
import { startStudioPage } from './support/studio-page.mjs';
import { largeDeck, playgroundDeck } from './support/startup-decks.mjs';
import { median } from './support/block-budget.mjs';

const SLIDES = 1000, scale = Number(process.env.OPF_LONG_DECK_SCALE ?? (process.env.CI ? 2 : 1));
const LIMITS = { open: 30000, select: 60, edit: 1500, review: 3500, add: 2500 };
const deck = largeDeck(await playgroundDeck(), SLIDES);
const app = await startStudioPage();
const { page, errors } = app;
page.setDefaultTimeout(150000);
try {
  const found = await page.evaluate(async (document) => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    const timed = async (run) => { const start = performance.now(); run(); await frame(); return performance.now() - start; };
    const middle = document.slides.length / 2, times = { select: [], edit: [], review: [], add: [] };
    const started = performance.now(), ed = window.ed = window.opfWs.createOpfEditor(window.makeHost(), { ...window.base(), document, layout: 'studio' });
    await ed.ready;
    times.open = [performance.now() - started];
    await ed.review.whenIdle();
    ed.setSlide(middle);
    await frame();
    await ed.review.whenIdle();
    for (let round = 0; round < 9; round += 1) times.select.push(await timed(() => ed.select([`/slides/@slide-${middle + 1}${round % 2 ? '' : '/title'}`])));
    const cards = () => [...window.document.querySelectorAll('.slide-card')], work = [];
    for (let round = 0; round < 3; round += 1) {
      const before = new Set(cards()), stats = { ...window.fonts.analysisStats }, start = performance.now();
      times.edit.push(await timed(() => ed.session.set(`/slides/${middle}/title`, `Edited title ${round}`)));
      await ed.review.whenIdle();
      times.review.push(performance.now() - start);
      work.push({ cards: cards().filter((card) => !before.has(card)).length, slides: window.fonts.analysisStats.slides - stats.slides, designs: window.fonts.analysisStats.designs - stats.designs });
    }
    times.add.push(await timed(() => ed.session.applyPatch([{ op: 'add', path: `/slides/${middle}`, value: { id: 'added', title: 'Added' } }])));
    return { times, work, count: cards().length };
  }, deck);
  const results = Object.fromEntries(Object.entries(found.times).map(([name, values]) => [name, Math.round(median(values))]));
  console.log(`1,000 slides: ${JSON.stringify(results)}; work per edit: ${JSON.stringify(found.work)}`);
  assert.equal(found.count, SLIDES + 1);
  // The edited card, and the ones whose thumbnail a scroll filled since the list was drawn last.
  for (const work of found.work) {
    assert.ok(work.cards < 60, `an edit of one slide drew ${work.cards} of ${SLIDES} cards again`);
    assert.ok(work.slides <= 1 && work.designs <= 1, `an edit of one slide analyzed ${work.slides} slides and ${work.designs} designs for their fonts`);
  }
  for (const [name, limit] of Object.entries(LIMITS)) assert.ok(results[name] <= limit * scale, `${name} at ${SLIDES} slides took ${results[name]} ms, over ${limit * scale} ms`);
  assert.deepEqual(errors, []);
  console.log('long-deck-browser: ok');
} finally { await app.close(); }
