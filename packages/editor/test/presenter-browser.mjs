import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startPresenterPage } from './support/presenter-page.mjs';

// RR-98: the presenter (src/presenter.js) in a real browser, on a bare host page with the real module, the real CSS and the renderer's browser fonts
// handle. Covers start, the Fullscreen API and the overlay fallback, every key, the click zones, swipes, the counter, hidden slides, onExit and
// onSlideChange, focus, the dialog and live-region semantics, preloading, the fonts gate, the letterbox, destroy and no network. The Present button
// is in test/present-button-browser.mjs.
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const checks = [];
const mark = (name) => checks.push(name);
const app = await startPresenterPage({ hasTouch: true });
const { page, context, errors, requests } = app;
try {
  const shown = () => page.evaluate(() => window.presenter.getSlide());
  const counter = () => page.locator('.opf-presenter-counter').textContent();
  const live = () => page.locator('.opf-presenter-live').textContent();
  const log = () => page.evaluate(() => structuredClone(window.log));
  const title = () => page.evaluate(() => [...document.querySelectorAll('.opf-presenter-slide svg text')][0]?.textContent.trim());
  // The shown slide once it is `index`: touch events reach the page a little later on a slow machine.
  const shownBecomes = async (index, message) => {
    await page.waitForFunction((wanted) => window.presenter.getSlide() === wanted, index, { timeout: 3000 }).catch(() => {});
    assert.equal(await shown(), index, `${message}; input seen by the page: ${JSON.stringify(await page.evaluate(() => window.inputLog?.slice(-12)))}`);
  };
  const press = async (key, times = 1) => { for (let i = 0; i < times; i++) await page.keyboard.press(key); };
  // Mount a presenter on `count` slides with the slides in `hidden` hidden; every callback is logged in the page.
  const mount = (count, hidden = [], extra = '{}') => page.evaluate(([n, h, extraSource]) => {
    window.presenter?.destroy();
    window.log = { exits: [], changes: [] };
    window.editor = window.makeEditor(n, h);
    const extra = new Function(`return (${extraSource})`)();
    window.presenter = window.opfPresent.createPresenter(document.getElementById('host'), {
      editor: window.editor, fonts: window.fonts,
      onExit: (index) => window.log.exits.push(index), onSlideChange: (index) => window.log.changes.push(index), ...extra,
    });
  }, [count, hidden, extra]);
  // The page behind a full screen element takes no focus, so the opener can be focused once full screen has ended.
  const fullscreenOver = () => page.waitForFunction(() => !document.fullscreenElement);
  // The browser answers an exit (its `fullscreenchange`) after `fullscreenElement` is already null: a presentation started before that event
  // reads it as the visitor leaving. The exit promises are tracked below; the event comes before the one for the exit settles.
  const exitsAnswered = () => page.waitForFunction(() => window.realExitsPending === 0);
  const open = async (index) => {
    await fullscreenOver();
    await exitsAnswered();
    await page.locator('#opener').focus();
    return page.evaluate((i) => window.presenter.start(i), index);
  };

  await page.evaluate(() => { window.realRequest = Element.prototype.requestFullscreen; window.realWebkit = Element.prototype.webkitRequestFullscreen; });
  // The real exits asked for and not answered yet. A browser can answer an exit well after `fullscreenElement` is null (macOS CI, 2026-10-26: one
  // still pending through the scripted section below, whose dropped real event left it unseen, so it took the scripted Esc for itself).
  await page.evaluate(() => {
    const exit = Document.prototype.exitFullscreen;
    window.realExitsPending = 0;
    window.trackedExit = function () {
      window.realExitsPending++;
      const done = () => { window.realExitsPending--; };
      const answer = Promise.resolve(exit.call(this));
      answer.then(done, done);
      return answer;
    };
    Document.prototype.exitFullscreen = window.trackedExit;
  });
  const realFullscreen = () => page.evaluate(() => { Element.prototype.requestFullscreen = window.realRequest; Element.prototype.webkitRequestFullscreen = window.realWebkit; });

  // ---- structure, start and the dialog semantics ----------------------------------------------------------------------------------------
  await mount(5, [1, 4]);
  const root = page.locator('.opf-presenter');
  assert.equal(await root.isHidden(), true, 'nothing shows until start()');
  assert.equal(await page.locator('#host > .opf-presenter').count(), 1, 'the element is mounted in the container');
  assert.equal(await root.getAttribute('role'), 'dialog');
  assert.equal(await root.getAttribute('aria-modal'), 'true');
  assert.equal(await root.getAttribute('aria-label'), 'Presentation');
  assert.equal(await page.evaluate(() => window.presenter.element === document.querySelector('.opf-presenter')), true, 'element is the root');
  assert.equal(await page.evaluate(() => Object.keys(window.presenter).sort().join()), 'destroy,element,getPage,getSlide,goTo,isRunning,next,previous,start,stop');
  assert.equal(await shown(), -1, 'no slide is shown before start()');
  assert.deepEqual(await page.evaluate(() => window.svgCalls ?? []), [], 'nothing is drawn until start()');
  mark('hidden until start, role=dialog aria-modal with a label');

  const mode = await open(0);
  assert.equal(mode, 'fullscreen', 'the browser gave the element full screen');
  assert.equal(await page.evaluate(() => document.fullscreenElement === window.presenter.element), true, 'the Fullscreen API is used on the presenter\'s own element');
  assert.equal(await root.getAttribute('data-mode'), 'fullscreen');
  assert.equal(await root.isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement === window.presenter.element), true, 'focus moves into the dialog on start');
  assert.equal(await title(), 'Slide 1', 'the first slide is drawn');
  assert.equal(await live(), 'Slide 1 of 3', 'the live region announces the position among the shown slides');
  assert.equal(await page.locator('.opf-presenter-live').getAttribute('aria-live'), 'polite');
  assert.equal(await page.locator('.opf-presenter-live').getAttribute('role'), 'status');
  assert.equal(await page.evaluate(() => window.presenter.isRunning()), true);
  mark('start() goes full screen on its own element, focuses the dialog, draws slide 1 and announces it');

  // The slide fills the viewport and is letterboxed on black.
  const slideBox = () => page.evaluate(() => { const box = document.querySelector('.opf-presenter-slide svg > rect').getBoundingClientRect(); return { x: box.x, y: box.y, width: box.width, height: box.height }; });
  const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1, `${message}: ${actual} is not ${expected}`);
  let box = await slideBox();
  near(box.width, 1000, 'a wide window fills the width'); near(box.height, 562.5, 'at 16:9'); near(box.y, 18.75, 'with equal bars above and below');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.opf-presenter')).backgroundColor), 'rgb(0, 0, 0)', 'the bars are black');
  mark('the slide fills the viewport and letterboxes on black');

  // ---- keys ---------------------------------------------------------------------------------------------------------------------------------
  assert.equal(await counter(), '1 / 3', 'hidden slides are not counted');
  for (const key of ['ArrowRight', ' ', 'PageDown', 'Enter']) {
    await page.evaluate(() => window.presenter.goTo(0));
    await press(key);
    assert.equal(await shown(), 2, `${JSON.stringify(key)} goes forward, over the hidden slide`);
  }
  for (const key of ['ArrowLeft', 'PageUp', 'Backspace']) {
    await page.evaluate(() => window.presenter.goTo(3));
    await press(key);
    assert.equal(await shown(), 2, `${key} goes back`);
  }
  await press('Home');
  assert.equal(await shown(), 0, 'Home goes to the first slide');
  await press('End');
  assert.equal(await shown(), 3, 'End goes to the last slide that is not hidden');
  assert.equal(await counter(), '3 / 3');
  assert.equal(await live(), 'Slide 3 of 3');
  await press('ArrowRight');
  assert.equal(await shown(), 3, 'forward stops at the last slide');
  await press('Home');
  await press('ArrowLeft');
  assert.equal(await shown(), 0, 'back stops at the first slide');
  assert.equal(await title(), 'Slide 1');
  await press('ArrowRight');
  assert.equal(await title(), 'Slide 3', 'the hidden slide 2 is skipped, as the exports skip it');
  assert.equal(await live(), 'Slide 2 of 3');
  await press('End');
  assert.equal(await title(), 'Slide 4', 'the hidden last slide is skipped too');
  assert.deepEqual(await page.evaluate(() => [window.presenter.next(), window.presenter.previous(), window.presenter.goTo(0), window.presenter.goTo(0)]), [false, true, true, false], 'next, previous and goTo report whether the slide changed');
  mark('Right, Space, PageDown and Enter go forward; Left, PageUp and Backspace go back; Home and End jump; hidden slides are skipped');

  // goTo(hidden) shows the next slide that is not hidden; includeHidden shows everything.
  await page.evaluate(() => window.presenter.goTo(4));
  assert.equal(await shown(), 3, 'goTo past the last visible slide shows the last one');
  await page.evaluate(() => window.presenter.goTo(1));
  assert.equal(await shown(), 2, 'goTo a hidden slide shows the next one that is not hidden');
  const before = await log();
  assert.deepEqual(before.changes.slice(0, 1), [2], 'onSlideChange reports deck indexes');
  mark('goTo snaps to a slide that is not hidden, and onSlideChange reports deck indexes');

  // Keys are the presenter's while it is open: the host page does not see them.
  await page.evaluate(() => { window.hostKeys = 0; document.body.addEventListener('keydown', () => { window.hostKeys++; }); });
  await press('ArrowRight');
  assert.equal(await page.evaluate(() => window.hostKeys), 0, 'a handled key does not reach the host page');
  await press('F7');
  assert.equal(await page.evaluate(() => window.hostKeys), 1, 'a key the presenter does not use still does');
  // Modified keys are the browser's.
  await page.evaluate(() => window.presenter.goTo(0));
  await page.keyboard.press('Control+ArrowRight');
  await page.keyboard.press('Alt+ArrowRight');
  assert.equal(await shown(), 0, 'Ctrl and Alt combinations are left alone');
  mark('handled keys stay inside the presenter; modified keys are left to the browser');

  // ---- click zones --------------------------------------------------------------------------------------------------------------------
  await page.evaluate(() => window.presenter.goTo(0));
  await page.mouse.click(700, 300);
  assert.equal(await shown(), 2, 'a click advances');
  await page.mouse.click(500, 300);
  assert.equal(await shown(), 3, 'a click in the middle third advances');
  await page.mouse.click(100, 300);
  assert.equal(await shown(), 2, 'a click on the left third goes back');
  await page.mouse.click(332, 300);
  assert.equal(await shown(), 0, 'the left third ends at one third of the width');
  await page.mouse.click(334, 300);
  assert.equal(await shown(), 2, 'and the next pixel advances');
  mark('click advances, a click on the left third goes back');

  // ---- touch: swipes and taps ---------------------------------------------------------------------------------------------------------
  await page.evaluate(() => {
    window.inputLog = [];
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) document.addEventListener(type, (event) => window.inputLog.push(`${type}:${event.pointerType ?? 'mouse'}@${Math.round(event.clientX)}`), true);
  });
  const cdp = await context.newCDPSession(page);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (fromX, toX, y = 300, toY = y) => {
    await touch('touchStart', fromX, y);
    for (let step = 1; step <= 6; step++) await touch('touchMove', fromX + ((toX - fromX) * step) / 6, y + ((toY - y) * step) / 6);
    await touch('touchEnd');
    await page.waitForTimeout(60);
  };
  await page.evaluate(() => window.presenter.goTo(0));
  await swipe(700, 300);
  await shownBecomes(2, 'swiping left goes forward');
  await swipe(300, 700);
  await shownBecomes(0, 'swiping right goes back');
  await swipe(500, 540, 300);
  assert.equal(await shown(), 0, 'a short drag is not a swipe');
  await swipe(400, 700, 100, 520);
  assert.equal(await shown(), 0, 'a mostly vertical drag is not a swipe');
  await swipe(700, 300);
  await shownBecomes(2, 'a swipe moves once');
  await page.waitForTimeout(700);
  assert.equal(await shown(), 2, 'and the touch does not also click');
  // A tap is a click: the same zones.
  await touch('touchStart', 800, 300); await touch('touchEnd');
  await shownBecomes(3, 'a tap on the right advances');
  await touch('touchStart', 80, 300); await touch('touchEnd');
  await shownBecomes(2, 'a tap on the left third goes back');
  // A busy browser can leave out the click it adds after a touch: the tap counts without it, and once with it.
  await page.waitForTimeout(700);
  const bare = await page.evaluate(() => {
    const slide = document.querySelector('.opf-presenter-slide'), at = { clientX: 80, clientY: 300, bubbles: true, composed: true, cancelable: true };
    const tap = () => { for (const type of ['pointerdown', 'pointerup']) slide.dispatchEvent(new PointerEvent(type, { ...at, pointerId: 9, pointerType: 'touch' })); };
    window.presenter.goTo(3); tap();
    const alone = window.presenter.getSlide();
    window.presenter.goTo(3); tap(); slide.dispatchEvent(new MouseEvent('click', at));
    return [alone, window.presenter.getSlide()];
  });
  assert.deepEqual(bare, [2, 2], 'a tap moves once, with or without the click of the browser');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.opf-presenter')).touchAction), 'none', 'the browser does not scroll or zoom under a swipe');
  mark('swipe left and right move on touch; short or vertical drags and taps behave');

  // ---- the counter --------------------------------------------------------------------------------------------------------------------
  await page.evaluate(() => window.presenter.goTo(0));
  await page.mouse.move(10, 10); // park the pointer, then wait for the counter to hide
  await page.waitForFunction(() => document.querySelector('.opf-presenter').dataset.chrome === 'hidden', undefined, { timeout: 4000 });
  const opacity = () => page.evaluate(() => getComputedStyle(document.querySelector('.opf-presenter .hud')).opacity);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.opf-presenter .hud')).opacity === '0'); // the fade is 120ms
  assert.equal(await page.locator('.opf-presenter-counter').getAttribute('aria-hidden'), 'true', 'the live region announces; the counter is only for the eyes');
  assert.equal(await opacity(), '0', 'the counter is hidden until the pointer moves');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.opf-presenter .player')).cursor), 'none', 'the cursor hides with it');
  await page.mouse.move(400, 300); await page.mouse.move(420, 310);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.opf-presenter .hud')).opacity === '1');
  assert.equal(await counter(), '1 / 3', 'the counter reads as in the web viewer');
  await page.waitForTimeout(1200);
  assert.equal(await opacity(), '1', 'still shown before the time is up');
  await page.mouse.move(430, 320); // moving again restarts the time
  await page.waitForTimeout(1200);
  assert.equal(await opacity(), '1', 'a new move restarts the timer');
  await page.waitForFunction(() => document.querySelector('.opf-presenter').dataset.chrome === 'hidden', undefined, { timeout: 4000 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.opf-presenter .hud')).opacity === '0');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.opf-presenter .player')).cursor), 'none');
  await page.evaluate(() => window.presenter.goTo(3));
  assert.equal(await counter(), '3 / 3', 'the counter text follows the slide while hidden');
  assert.equal(await opacity(), '0', 'moving slides by key does not show it');
  mark('the counter shows on pointer move, hides after a moment, and the cursor hides with it');

  // ---- preloading ---------------------------------------------------------------------------------------------------------------------
  await page.evaluate(() => window.presenter.stop());
  await page.evaluate(() => { window.svgCalls = []; window.log.exits = []; });
  await open(2);
  await page.waitForTimeout(200);
  const drawn = await page.evaluate(() => window.svgCalls.flatMap((call) => call.slides.map((n) => n - 1)));
  assert.ok(drawn.includes(0) && drawn.includes(3), `the neighbors of the shown slide were drawn ahead (${drawn})`);
  assert.ok(!drawn.includes(1) && !drawn.includes(4), 'hidden slides are not drawn');
  await page.evaluate(() => window.presenter.stop());
  await page.evaluate(() => { window.svgCalls = []; });
  await open(0);
  await page.waitForTimeout(200);
  assert.deepEqual(await page.evaluate(() => window.svgCalls.flatMap((call) => call.slides.map((n) => n - 1))), [0, 2], 'the first slide and the next one that is not hidden');
  const instant = await page.evaluate(() => {
    window.svgCalls = [];
    window.presenter.goTo(2);
    return { calls: window.svgCalls.length, hasSvg: [...document.querySelectorAll('.opf-presenter-slide svg text')][0]?.textContent.trim() === 'Slide 3' };
  });
  assert.equal(instant.calls, 0, 'advancing to a preloaded slide draws nothing');
  assert.equal(instant.hasSvg, true);
  await page.waitForTimeout(200);
  assert.deepEqual(await page.evaluate(() => window.svgCalls.flatMap((call) => call.slides.map((n) => n - 1))), [3], 'and the new neighbor is drawn in the background');
  await page.evaluate(() => window.presenter.stop());
  await page.evaluate(() => { window.log.exits = []; });
  await open(3);
  mark('the next and previous slides are drawn ahead, so advancing draws nothing');

  // ---- exit: Esc, the button, stop(), leaving full screen, destroy ----------------------------------------------------------------------
  const focusReturned = () => page.waitForFunction(() => document.activeElement?.id === 'opener', undefined, { timeout: 3000 }); // once full screen has ended
  const exits = async () => (await log()).exits;
  await press('End');
  await press('Escape');
  assert.deepEqual(await exits(), [3], 'Esc calls onExit with the deck index of the slide it showed');
  assert.equal(await root.isHidden(), true);
  await focusReturned();
  assert.equal(await page.evaluate(() => document.fullscreenElement === null), true, 'and full screen ends');
  assert.equal(await page.evaluate(() => window.presenter.isRunning()), false);
  mark('Esc exits with onExit(index), returns focus to the opener and leaves full screen');

  await open(2);
  assert.equal(await shown(), 2);
  await page.mouse.move(500, 300);
  const closeButton = page.getByRole('button', { name: 'Exit presentation' });
  assert.equal(await closeButton.getAttribute('title'), 'Exit (Esc)');
  await closeButton.click();
  assert.deepEqual(await exits(), [3, 2], 'the exit button calls onExit too, and does not also move a slide');
  await focusReturned();

  await open(3);
  await page.evaluate(() => window.presenter.stop());
  await page.evaluate(() => window.presenter.stop());
  assert.deepEqual(await exits(), [3, 2, 3], 'stop() calls onExit once, and stopping a stopped presenter does nothing');

  // Closing before the browser answered the full screen request (a quick Esc, the close button, F5 then Esc) must not leave the page in full
  // screen behind a hidden presenter: the request resolves after stop() saw no full screen to leave, so the presenter gives the screen back then.
  await fullscreenOver();
  await page.locator('#opener').focus();
  const early = await page.evaluate(async () => {
    const answer = window.presenter.start(0);
    window.presenter.stop();
    return { answer: await answer, running: window.presenter.isRunning() };
  });
  assert.deepEqual(early, { answer: 'overlay', running: false }, 'stop() before the browser answered: the start resolves as overlay and nothing runs');
  await page.waitForFunction(() => !document.fullscreenElement, undefined, { timeout: 5000 }); // never stays full screen behind the hidden presenter
  await page.waitForTimeout(300); // a late full screen would show up here
  assert.equal(await page.evaluate(() => document.fullscreenElement), null, 'full screen did not start after the presentation was closed');
  assert.equal(await root.isHidden(), true);
  await focusReturned();
  assert.deepEqual(await exits(), [3, 2, 3, 0], 'and onExit was called once for it');
  assert.equal(await page.evaluate(() => window.presenter.isRunning()), false);

  // The browser ends full screen with Esc (that key never reaches the page) or the host exits it: the presentation ends with it.
  await open(0);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.fullscreenElement === window.presenter.element), true);
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !window.presenter.isRunning());
  assert.deepEqual(await exits(), [3, 2, 3, 0, 2], 'leaving full screen ends the presentation with onExit(index)');
  await focusReturned();

  await open(0);
  await page.evaluate(() => window.presenter.destroy());
  assert.deepEqual(await exits(), [3, 2, 3, 0, 2, 0], 'destroy() while open exits first');
  assert.equal(await page.locator('.opf-presenter').count(), 0, 'and removes the element');
  mark('every way out calls onExit(index): Esc, the button, stop(), leaving full screen, destroy()');

  // ---- a late exit from an earlier presenter does not end a newer presentation ----------------------------------------------------------
  // Full screen belongs to the document. A presenter closed before the browser answered its full screen request exits full screen when that
  // request resolves, which can be after a newer presenter took full screen: the browser then ends the newer one's full screen too. The
  // newer presentation did not ask for that, so it must not end; it carries on (full screen if it kept it, else as the overlay).
  for (const wait of [0, 5, 10, 25, 60]) {
    await page.evaluate(() => {
      window.lateLog = [];
      const make = (name) => window.opfPresent.createPresenter(document.getElementById('host'), { editor: window.makeEditor(3), fonts: window.fonts, onExit: () => window.lateLog.push(name) });
      window.first = make('first');
      window.second = make('second');
      document.getElementById('opener').focus();
    });
    await page.evaluate(() => { window.firstStart = window.first.start(0); });
    await page.evaluate(() => { window.first.stop(); });
    if (wait) await page.waitForTimeout(wait);
    await page.evaluate(() => { document.getElementById('opener').focus(); return window.second.start(0); });
    await page.waitForTimeout(600); // the first one's late exit has run by now
    assert.equal(await page.evaluate(() => window.second.isRunning()), true, `a late exit of the first presenter (${wait} ms before the second started) did not end the second presentation`);
    assert.deepEqual(await page.evaluate(() => window.lateLog), ['first'], 'and the second presenter never called onExit');
    const mode = await page.locator('.opf-presenter:not([hidden])').getAttribute('data-mode');
    assert.equal(mode, await page.evaluate(() => (document.fullscreenElement === window.second.element ? 'fullscreen' : 'overlay')), 'its mode says whether it still has full screen');
    await page.evaluate(() => window.second.stop());
    assert.deepEqual(await page.evaluate(() => window.lateLog), ['first', 'second'], 'and it ends normally when the user closes it');
    await page.evaluate(() => { window.first.destroy(); window.second.destroy(); });
  }
  mark('an exit an earlier presenter asked for late does not end the next presentation');

  // ---- the same race, made deterministic ----------------------------------------------------------------------------------------------
  // A scripted Fullscreen API: nothing is answered until the test answers it, so the order the browser answers in is the test's choice. `fs.grant(n)`
  // answers the n-th request (the element becomes full screen, `fullscreenchange` fires, the promise resolves), `fs.refuse(n)` rejects it,
  // `fs.finishExit(n)` answers the n-th exit (full screen ends, as the browser does for whatever is full screen then) and `fs.userExit()` is Esc.
  await fullscreenOver();
  // Full screen is over once the browser answered every real exit too: an exit still pending would be one the presenters wait to see an event for,
  // and the scripted section drops the real event, so it would read the scripted user's exit as that one.
  await page.waitForFunction(() => window.realExitsPending === 0);
  await page.evaluate(() => {
    // The real browser may still report an earlier exit: only the scripted events reach the presenters here.
    window.dropRealEvents = (event) => { if (event.isTrusted) event.stopImmediatePropagation(); };
    document.addEventListener('fullscreenchange', window.dropRealEvents, true);
    const state = { element: null, requests: [], exits: [] };
    const change = () => document.dispatchEvent(new Event('fullscreenchange'));
    const nth = (list, n) => { const item = list[n]; if (!item || item.done) throw new Error(`no pending call ${n}`); item.done = true; return item; };
    window.fs = {
      requests: state.requests, exits: state.exits,
      grant(n) { const item = nth(state.requests, n); state.element = item.element; change(); item.resolve(); },
      refuse(n) { nth(state.requests, n).reject(new TypeError('Fullscreen is not allowed here.')); },
      finishExit(n, { event = true } = {}) { const item = nth(state.exits, n); state.element = null; if (event) change(); item.resolve(); },
      rejectExit(n) { nth(state.exits, n).reject(new TypeError('Not in full screen.')); },
      userExit() { state.element = null; change(); },
    };
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => state.element });
    Element.prototype.requestFullscreen = function () { return new Promise((resolve, reject) => state.requests.push({ element: this, resolve, reject })); };
    Document.prototype.exitFullscreen = function () { return new Promise((resolve, reject) => state.exits.push({ resolve, reject })); };
    window.pair = (names = ['first', 'second']) => {
      window.lateLog = [];
      const [a, b] = names.map((name) => window.opfPresent.createPresenter(document.getElementById('host'), { editor: window.makeEditor(3), fonts: window.fonts, onExit: () => window.lateLog.push(name) }));
      window.first = a; window.second = b;
    };
    window.settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  });
  const scripted = (source) => page.evaluate(`(async () => { ${source} })()`);
  const cleanUp = () => page.evaluate(() => { window.first?.destroy(); window.second?.destroy(); window.first = window.second = undefined; window.fs.requests.length = 0; window.fs.exits.length = 0; window.fs.userExit(); });

  // The closed presenter's request is answered after the next presenter asked: the next request replaces the full screen element, so the closed
  // one must not ask to exit (that exit would run after the new request and end the new presentation's full screen).
  await scripted(`pair(); first.start(0); first.stop(); window.secondStart = second.start(0);`);
  await scripted(`fs.grant(0); await settle();`);
  assert.equal(await page.evaluate(() => window.fs.exits.length), 0, 'a closed presenter whose request a newer one has overtaken asks for no exit');
  const kept = await scripted(`fs.grant(1); const mode = await secondStart; await settle(); return { mode, running: second.isRunning(), full: document.fullscreenElement === second.element, attr: second.element.dataset.mode, exits: fs.exits.length, log: lateLog.slice() };`);
  assert.deepEqual(kept, { mode: 'fullscreen', running: true, full: true, attr: 'fullscreen', exits: 0, log: ['first'] }, 'the newer presenter keeps full screen');
  await scripted(`fs.userExit(); await settle();`);
  assert.deepEqual(await page.evaluate(() => ({ running: window.second.isRunning(), log: window.lateLog })), { running: false, log: ['first', 'second'] }, 'and the user leaving full screen still ends it');
  await cleanUp();

  // The newer request is refused: the screen the closed presenter's element holds is given back, once, and the newer presentation is the overlay.
  await scripted(`pair(); first.start(0); first.stop(); window.secondStart = second.start(0); fs.grant(0); await settle();`);
  const refused = await scripted(`fs.refuse(1); const mode = await secondStart; await settle(); return { mode, exits: fs.exits.length, running: second.isRunning() };`);
  assert.deepEqual(refused, { mode: 'overlay', exits: 1, running: true }, 'a refused newer request gives back the full screen the closed presenter left behind');
  await scripted(`fs.finishExit(0); await settle();`);
  assert.deepEqual(await page.evaluate(() => ({ fullscreen: document.fullscreenElement, running: window.second.isRunning(), log: window.lateLog })), { fullscreen: null, running: true, log: ['first'] }, 'and the overlay carries on');
  await cleanUp();

  // The exit the closed presenter asked for runs after the newer presentation took full screen (the browser did not know the order): it is not the
  // user leaving, the presentation carries on as the overlay, and it ends normally.
  await scripted(`pair(); first.start(0); fs.grant(0); await settle(); first.stop(); window.secondStart = second.start(0); fs.grant(1); await secondStart;`);
  await scripted(`fs.finishExit(0); await settle();`);
  assert.deepEqual(await page.evaluate(() => ({ running: window.second.isRunning(), mode: window.second.element.dataset.mode, log: window.lateLog })), { running: true, mode: 'overlay', log: ['first'] }, 'a late exit of the closed presenter does not end the newer one');
  await scripted(`second.stop();`);
  assert.deepEqual(await page.evaluate(() => window.lateLog), ['first', 'second']);
  await cleanUp();

  // An exit answered with its event after its promise (as Chrome does) or the other way round is the presenter's own either way, and the next
  // time the user leaves full screen is theirs, however soon: the earlier exit is not waited for any longer.
  // A third order: the exit settles and its event never comes (the browser merged it with the next request's change), so the next presentation's
  // own full screen is the first change a presenter sees (the closed one is destroyed, as a host that mounts a new presenter does), and the exit
  // is no longer waited for.
  for (const order of ['event first', 'promise first', 'no event']) {
    const outcome = await scripted(`pair(); first.start(0); fs.grant(0); await settle(); first.stop();
      ${order === 'event first' ? 'fs.finishExit(0);' : order === 'promise first' ? 'fs.finishExit(0, { event: false }); await settle(); document.dispatchEvent(new Event("fullscreenchange"));' : 'fs.finishExit(0, { event: false }); first.destroy();'}
      await settle();
      second.start(0); fs.grant(1); await settle();
      const before = second.isRunning();
      fs.userExit(); await settle();
      return { before, after: second.isRunning(), log: lateLog.slice() };`);
    assert.deepEqual(outcome, { before: true, after: false, log: ['first', 'second'] }, `the user leaving full screen right after an earlier presenter's exit ends the presentation (${order})`);
    await cleanUp();
  }

  // An exit that is refused (full screen was already over) still gives focus back to the opener.
  const focus = await scripted(`pair(); const opener = document.getElementById('opener'); opener.focus(); first.start(0); fs.grant(0); await settle();
    first.stop(); document.activeElement.blur(); fs.rejectExit(0); await settle(); fs.userExit(); await settle();
    return document.activeElement === opener;`);
  assert.equal(focus, true, 'focus goes back to the opener even when the exit was refused');
  await cleanUp();

  // Full screen refused or unavailable (iPhone Safari has no API for a div) never leaves a stuck state: the overlay runs, and a later start still asks.
  const unavailable = await scripted(`pair(); const original = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = undefined;
    const mode = await first.start(0); const running = first.isRunning(); first.stop();
    Element.prototype.requestFullscreen = original;
    const again = first.start(0); fs.grant(0); const second = await again; first.stop(); fs.finishExit(0); await settle();
    return { mode, running, second, exits: fs.exits.length };`);
  assert.deepEqual(unavailable, { mode: 'overlay', running: true, second: 'fullscreen', exits: 1 }, 'no Fullscreen API: the overlay, and a later start goes full screen');
  await cleanUp();
  await page.evaluate(() => { delete document.fullscreenElement; document.removeEventListener('fullscreenchange', window.dropRealEvents, true); });
  await realFullscreen();
  await page.evaluate(() => { Document.prototype.exitFullscreen = window.trackedExit; });
  mark('a closed presenter\'s late full screen request or exit never ends or shrinks the next presentation (scripted browser answers)');

  // ---- axe: the open dialog with its counter and exit button shown --------------------------------------------------------------------
  await mount(3);
  await open(0);
  await page.mouse.move(500, 300); await page.mouse.move(520, 310);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.opf-presenter .hud')).opacity === '1');
  await page.addScriptTag({ content: axeSource });
  const axe = await page.evaluate(() => window.axe.run({ include: [['.opf-presenter']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } }));
  assert.deepEqual(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`), [], 'axe: the presenter dialog');
  await page.evaluate(() => window.presenter.stop());
  await page.evaluate(() => { window.log.exits = []; });
  mark('axe finds no violation in the presenter dialog');

  // ---- the overlay fallback -----------------------------------------------------------------------------------------------------------
  await mount(4);
  await page.evaluate(() => { Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('Fullscreen is not allowed here.')); });
  assert.equal(await open(1), 'overlay', 'a refused full screen gives the overlay');
  assert.equal(await root.getAttribute('data-mode'), 'overlay');
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  const overlay = await page.evaluate(() => { const element = window.presenter.element, box = element.getBoundingClientRect(); return { position: getComputedStyle(element).position, width: box.width, height: box.height, x: box.x, y: box.y, z: getComputedStyle(element).zIndex, covers: document.elementFromPoint(500, 300)?.closest('.opf-presenter') === element }; });
  assert.deepEqual({ ...overlay }, { position: 'fixed', width: 1000, height: 600, x: 0, y: 0, z: '2000', covers: true }, 'the overlay is fixed and covers the window');
  assert.equal(await title(), 'Slide 2');
  await page.setViewportSize({ width: 600, height: 1000 });
  box = await slideBox();
  near(box.width, 600, 'a tall window fills the width'); near(box.height, 337.5, 'at 16:9'); near(box.y, (1000 - 337.5) / 2, 'centered');
  await page.setViewportSize({ width: 1000, height: 600 });
  await press('ArrowRight');
  assert.equal(await title(), 'Slide 3', 'the overlay navigates like full screen');
  await press('Escape');
  assert.deepEqual(await exits(), [2], 'Esc exits the overlay');
  await focusReturned();
  // A browser without the API at all.
  await page.evaluate(() => { Element.prototype.requestFullscreen = undefined; Element.prototype.webkitRequestFullscreen = undefined; });
  assert.equal(await open(0), 'overlay', 'no Fullscreen API: the overlay');
  await page.evaluate(() => window.presenter.stop());
  await realFullscreen();
  mark('the fixed overlay is the fallback when full screen is refused or missing, and letterboxes a tall window');

  // ---- focus --------------------------------------------------------------------------------------------------------------------------
  await mount(3);
  await page.evaluate(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error('no')); });
  await open(0);
  const focusedControl = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  await page.keyboard.press('Tab');
  assert.equal(await focusedControl(), 'Previous slide', 'Tab reaches the controls');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.opf-presenter .hud')).opacity === '1', undefined, { timeout: 2000 }); // they show while one has focus
  await page.keyboard.press('Shift+Tab');
  assert.equal(await focusedControl(), 'Exit presentation', 'Tab stays inside the dialog');
  await page.keyboard.press('Tab');
  assert.equal(await focusedControl(), 'Previous slide');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  assert.deepEqual(await exits(), [0], 'Enter on the exit button exits (it does not advance)');
  await open(0);
  await page.evaluate(() => document.getElementById('field').focus());
  assert.equal(await page.evaluate(() => document.activeElement === window.presenter.element), true, 'the page behind cannot take focus');
  await page.evaluate(() => window.presenter.stop());
  await realFullscreen();
  mark('focus is trapped in the dialog and the exit button is keyboard reachable');

  // ---- onSlideChange and the start index ----------------------------------------------------------------------------------------------
  await mount(5, [0, 1], '{ slideIndex: 1 }');
  assert.equal(await open(undefined), 'fullscreen');
  assert.equal(await shown(), 2, 'a hidden start slide opens the next one that is not hidden');
  assert.deepEqual((await log()).changes, [2], 'and the host is told which one');
  await press('ArrowRight');
  assert.deepEqual((await log()).changes, [2, 3]);
  await page.evaluate(() => window.presenter.start(4));
  assert.equal(await shown(), 4, 'start() while open goes to that slide');
  await page.evaluate(() => window.presenter.stop());
  await mount(3);
  await open(1);
  assert.deepEqual((await log()).changes, [], 'a slide that opens as asked is not a change');
  await page.evaluate(() => window.presenter.stop());
  await page.evaluate(() => window.presenter.start(99));
  assert.equal(await shown(), 2, 'a slide past the end opens the last one');
  await page.evaluate(() => window.presenter.stop());
  mark('start() takes slideIndex; a hidden or out-of-range start opens the nearest slide that is shown');

  // A deck where every slide is hidden has nothing to present.
  await mount(2, [0, 1]);
  await open(0);
  assert.match(await page.locator('.opf-presenter-message').innerText(), /No visible slides/);
  assert.equal(await shown(), -1);
  assert.equal(await page.locator('.opf-presenter-counter').count(), 0);
  await press('ArrowRight');
  await press('Escape');
  assert.deepEqual(await exits(), [-1], 'with nothing shown, onExit says -1');
  await mount(2, [0, 1], '{ includeHidden: true }');
  await open(0);
  assert.equal(await title(), 'Slide 1', 'includeHidden presents hidden slides too');
  await page.evaluate(() => window.presenter.stop());
  mark('a deck with only hidden slides says so; includeHidden presents them');

  // ---- the fonts gate and a plain presentation ----------------------------------------------------------------------------------------
  await mount(2, [], `{ fonts: (() => { const handle = Object.assign(Object.create(window.fonts), {
      pending: () => (window.fontsReleased ? [] : ['Fake Sans 400']),
      ensure: () => new Promise((resolve) => { window.releaseFonts = () => { window.fontsReleased = true; resolve(); }; }),
    }); return handle; })() }`);
  await page.evaluate(() => { window.fontsReleased = false; });
  await open(0);
  assert.equal(await page.locator('.opf-presenter-message').innerText(), 'Loading fonts…', 'the faces a deck needs load before it draws');
  assert.equal(await page.locator('.opf-presenter-slide svg').count(), 0);
  await page.evaluate(() => window.releaseFonts());
  await page.locator('.opf-presenter-slide svg').waitFor();
  assert.equal(await title(), 'Slide 1');
  assert.equal(await page.locator('.opf-presenter-message').isHidden(), true);
  await page.evaluate(() => window.presenter.stop());
  // A presentation object instead of a session; a function that returns it.
  await page.evaluate(() => {
    window.presenter.destroy();
    window.plain = window.makeDeck(3, [2], 'Plain');
    window.presenter = window.opfPresent.createPresenter(document.getElementById('host'), { presentation: () => window.plain, fonts: window.fonts, renderOptions: { catalogs: [window.opfPresent.gallery] }, labels: { dialog: 'Deck', position: (n, total) => `${n}/${total}` } });
  });
  await open(0);
  assert.equal(await root.getAttribute('aria-label'), 'Deck', 'labels can be replaced');
  assert.equal(await live(), '1/2');
  assert.equal(await title(), 'Slide 1');
  await press('End');
  assert.equal(await title(), 'Slide 2', 'a plain presentation works like a session');
  await page.evaluate(() => window.presenter.stop());
  assert.equal(await page.evaluate(() => { try { window.opfPresent.createPresenter(document.body, {}); return 'created'; } catch (error) { return error.constructor.name; } }), 'TypeError', 'a presenter needs a deck');
  mark('the fonts gate shows "Loading fonts…" until the faces are in; a plain presentation works');

  // ---- touch density ------------------------------------------------------------------------------------------------------------------
  await mount(2, [], '{ density: "touch" }');
  await open(0);
  assert.deepEqual(await page.locator('.opf-presenter-close').evaluate((node) => { const box = node.getBoundingClientRect(); return [box.width, box.height]; }), [44, 44], 'touch density makes the exit button 44px under a coarse pointer (this page has touch)');
  await page.evaluate(() => window.presenter.stop());
  await mount(2);
  await open(0);
  assert.deepEqual(await page.locator('.opf-presenter-close').evaluate((node) => { const box = node.getBoundingClientRect(); return [box.width, box.height]; }), [44, 44], 'and so does the coarse pointer alone: it is never under 44px for a finger');
  await page.evaluate(() => window.presenter.stop());
  mark('the exit button is 44px under a coarse pointer, at either density (32px or 40px with a mouse)');

  // ---- no network, no errors ----------------------------------------------------------------------------------------------------------
  assert.deepEqual(requests, [], 'presenting makes no network request');
  assert.deepEqual(errors, [], 'no page errors or console errors');
  mark('no network request and no console error');
  console.log(`presenter: ${checks.length} checks passed\n- ${checks.join('\n- ')}`);
} catch (error) {
  console.error('presenter checks so far:\n- ' + checks.join('\n- '));
  console.error({ errors, requests });
  throw error;
} finally {
  await app.close();
}
