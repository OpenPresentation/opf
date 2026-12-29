// RR-98: the presenter and the Present button. `createPresenter` shows the deck full screen (the Fullscreen API on its own element, with a fixed
// overlay when the browser refuses). opf#1865: the slideshow itself is the viewer's (`mountShow` of the renderer's player), so a deck presents the
// same from the editor and from a web page: clips, views, timers, transitions, the overview, the pointer and the pen. This module owns what belongs
// to the editor: the dialog, its focus and full screen, the fonts a deck still needs, and the deck changing while it shows. `createPresentButton`
// is the icon-only trigger and `bindPresentShortcut` binds F5. Styles in src/styles/presenter.css (`opf-presenter*`, `opf-present-button`).
import { withPictureSizes } from "./picture-sizes.js";
import { mountShow } from "@openpresentation/opf-render/player";
import { mergeCatalogs } from "./catalogs.js";
import { el, icon } from "./export-dom.js";
import { whenFontsReady } from "./font-gate.js";
import { normalizeIcons, resolveIcon } from "./icons.js";

// Full screen belongs to the document, not to one presenter, and the browser answers a request later than it was made. Two things follow, and
// both are kept per document so that presenters (any number can be mounted) see the same facts.
// 1. An exit a presenter asked for can run after a newer presenter took full screen, and the browser then ends that one's full screen too.
//    A presenter whose request resolved after it was closed therefore leaves full screen only when no newer request is in flight (that request
//    replaces it); otherwise it marks its element abandoned, and the newer presenter gives the screen back if its own request does not get it.
// 2. The `fullscreenchange` an exit answers must not read as the user leaving. The exits presenters asked for are listed until their event is
//    seen and the exit has settled, in whichever order those two happen. An event that finds the screen taken by an element drops the exits that
//    already settled, since events arrive in the order of the changes: a later exit event is the user's, however soon it follows.
const documentStates = new WeakMap(); // Document -> { requests (counted), inFlight (their numbers, until answered), exits, abandoned (elements) }
const attributedEvents = new WeakMap(); // fullscreenchange Event -> whether it answered an exit a presenter asked for
function stateOf(doc) {
  let state = documentStates.get(doc);
  if (!state) documentStates.set(doc, state = { requests: 0, inFlight: new Set(), exits: new Set(), abandoned: new WeakSet() });
  return state;
}
function noteExit(doc) {
  const { exits } = stateOf(doc);
  const exit = { settled: false, seen: false };
  exits.add(exit);
  return {
    // The browser reports an exit with an event; when none came (the exit was refused, or two exits became one event) it is not waited for.
    settle: (done) => { if (!done || exit.seen) exits.delete(exit); else exit.settled = true; },
  };
}
function forgetSettledExits(doc) {
  const { exits } = stateOf(doc);
  for (const exit of exits) if (exit.settled) exits.delete(exit);
}
function answersAnExit(doc, event) {
  if (attributedEvents.has(event)) return attributedEvents.get(event);
  const { exits } = stateOf(doc);
  let ours = false;
  if (doc.fullscreenElement) {
    forgetSettledExits(doc);
  } else {
    const exit = [...exits].find((candidate) => !candidate.seen);
    if (exit) { ours = true; if (exit.settled) exits.delete(exit); else exit.seen = true; }
  }
  attributedEvents.set(event, ours);
  return ours;
}

const DEFAULT_LABELS = {
  /** The accessible name of the presenter dialog. */
  dialog: "Presentation",
  exit: "Exit presentation",
  exitTitle: "Exit (Esc)",
  /** What the live region announces, for example "Slide 3 of 12". */
  position: (position, count) => `Slide ${position} of ${count}`,
  /** LH-99: added after the position on a page of a slide the export continues, for example ", page 2 of 2". */
  page: (page, count) => `, page ${page} of ${count}`,
  loading: "Loading fonts…",
  empty: "No visible slides to present. Unhide a slide first.",
};

/** The slides a presentation shows: the deck's indexes without the hidden ones, as the exports select them (`slidesToConvert`). */
function visibleIndices(deck, includeHidden) {
  const list = Array.isArray(deck?.slides) ? deck.slides : [];
  const found = [];
  list.forEach((slide, index) => { if (includeHidden || slide?.hidden !== true) found.push(index); });
  return found;
}

const clampIndex = (deck, wanted) => Math.max(0, Math.min((Array.isArray(deck?.slides) ? deck.slides.length : 1) - 1, Math.trunc(Number(wanted) || 0)));

/**
 * Mount the presenter in `container` (it stays hidden until `start`).
 *
 * Options: `editor` (an editor session) or `presentation` (an OPF object, or a function returning the current one), `fonts` (the renderer's fonts
 * handle the canvas uses), `renderOptions` (extra `toSvg` options, such as `catalogs`; slides are drawn with `text: "system"`, `trace: false` and
 * their `{{variables}}` resolved), `slideIndex` (the slide `start()` shows, 0-based), `onExit(index)` (the presenter closed, on the slide it showed),
 * `onSlideChange(index)` (the shown slide changed), `embeds` (FR-08: `(src) => boolean`, the embedded pages shown live in a sandboxed frame; default none, and a page of the presenting page's own origin never), `density` (`"comfortable"` or `"touch"`), `includeHidden` (default false) and `labels`. Indexes are always positions in the deck, hidden slides included.
 *
 * LH-99: a slide the export continues on further pages (LH-90) shows those pages as steps after it (`continuation: false` draws every slide
 * as written): `next` and `previous` step through them, `goTo(index)` and every index stay source slides, `getPage()` is the 0-based page
 * shown and `onPageChange(index, page)` hears every page step.
 *
 * Returns `{ element, start(slideIndex?), stop(), next(), previous(), goTo(index), getSlide(), getPage(), isRunning(), destroy() }`.
 */
export function createPresenter(container, options = {}) {
  if (!container?.ownerDocument) throw new TypeError("A DOM container is required.");
  const { editor } = options;
  const source = options.presentation;
  if (!editor && source === undefined) throw new TypeError("createPresenter needs an editor session or a presentation.");
  if (editor && typeof editor.subscribe !== "function") throw new TypeError("createPresenter needs an editor session.");
  const doc = container.ownerDocument;
  const win = doc.defaultView;
  const labels = { ...DEFAULT_LABELS, ...(options.labels ?? {}) };
  const density = options.density === "touch" ? "touch" : "comfortable";
  const includeHidden = options.includeHidden === true;

  // The snapshot is cached between edits, so reading it on every move is cheap.
  const deckNow = () => (editor ? (editor.snapshot?.().presentation ?? editor.presentation) : typeof source === "function" ? source() : source);
  const resolveOptions = () => withPictureSizes({ ...(options.renderOptions ?? {}), catalogs: mergeCatalogs(editor?.catalogs, options.renderOptions?.catalogs) });

  let active = false, destroyed = false, opener = null, enteredFullscreen = false, returnTo = null, pendingRequests = 0;
  // The running show, the deck object it draws, and the slide and page the host was last told about.
  let show, shownDeck, current = -1, currentPage = 0, renderToken = 0, wantedIndex = 0, unsubscribe;

  // ---- the DOM ----------------------------------------------------------------------------------------------------------------------------
  // The cover stands in while there is no slide to show: the fonts load, or every slide is hidden.
  const message = el(doc, "p", { class: "opf-presenter-message", role: "status" });
  const coverClose = el(doc, "button", { type: "button", class: "opf-presenter-close", "aria-label": labels.exit, title: labels.exitTitle }, icon(doc, "X", 18));
  const cover = el(doc, "div", { class: "opf-presenter-cover" }, message, coverClose);
  const root = el(doc, "div", {
    class: "opf-presenter opf-ui", role: "dialog", "aria-modal": "true", "aria-label": labels.dialog, tabindex: "-1", hidden: true,
    "data-density": density, "data-mode": "overlay", "data-chrome": "hidden",
  });
  container.append(root);
  coverClose.addEventListener("click", () => stop());

  // ---- slides -----------------------------------------------------------------------------------------------------------------------------
  /** The slide to show for a requested index: that slide, else the next one that is not hidden, else the last one before it. -1: none. */
  function resolve(deck, wanted) {
    const shown = visibleIndices(deck, includeHidden);
    if (!shown.length) return -1;
    const target = clampIndex(deck, wanted);
    return shown.find((index) => index >= target) ?? shown[shown.length - 1];
  }
  function endShow() {
    const ending = show;
    show = undefined;
    ending?.dispose();
  }
  function showMessage(text) {
    endShow();
    message.textContent = text;
    if (!cover.isConnected) root.append(cover);
  }
  /** Tell the host which slide and page show, when they changed. */
  function moved(index, page, notify = true) {
    const changed = index !== current, pageChanged = changed || page !== currentPage;
    current = index;
    currentPage = page;
    if (index < 0 || !notify) return;
    if (changed) options.onSlideChange?.(index);
    if (pageChanged) options.onPageChange?.(index, page);
  }
  /** Where the running show is; a deck that changed under it can have moved it. */
  const settle = () => { if (show) { const { cursor } = show.session.primary; moved(cursor.index, cursor.page); } };

  /** Show the deck as it is now, on slide `index`, once the faces it needs are loaded (a deck in loaded faces shows at once). */
  function open(index) {
    const token = ++renderToken, deck = deckNow(), renderOptions = resolveOptions();
    shownDeck = deck;
    if (index < 0) { moved(-1, 0); showMessage(labels.empty); return; }
    whenFontsReady(options.fonts, deck, {
      renderOptions,
      isCurrent: () => active && token === renderToken,
      loading: () => showMessage(labels.loading),
      failed: (error) => showMessage(error?.message ?? "Preview unavailable"),
      ready: () => {
        try {
          if (show) { show.replace(deck); settle(); return; }
          cover.remove();
          show = mountShow(root, {
            document: deck, index, fonts: options.fonts, renderOptions: { ...renderOptions, text: "system", trace: false }, date: options.renderOptions?.date,
            continuation: options.continuation !== false, baseUrl: options.baseUrl ?? doc.baseURI, includeHidden,
            ...(typeof options.embeds === "function" ? { embeds: options.embeds } : {}),
            ...(typeof options.models === "function" ? { models: options.models } : {}),
            names: { slide: "opf-presenter-slide", message: "opf-presenter-message", counterText: "opf-presenter-counter", exit: "opf-presenter-close", live: "opf-presenter-live" },
            text: { exit: labels.exit, exitTitle: labels.exitTitle, position: (position, count, page, pages) => `${labels.position(position, count)}${pages > 1 ? labels.page(page, pages) : ""}` },
            onclose: () => { if (show) stop(); },
            onfullscreen: toggleFullscreen,
          });
          show.session.addEventListener("slidechange", settle);
        } catch (error) { showMessage(error?.message ?? "Preview unavailable"); }
      },
    });
  }
  /** Take in a deck that changed since it was drawn: the show stays on its slide. */
  function refresh() {
    if (!active || deckNow() === shownDeck) return;
    const deck = deckNow(), at = current < 0 ? wantedIndex : current;
    // A hidden slide that a link opened stays while it shows, unless nothing is left to present.
    const index = resolve(deck, at);
    if (!show && index >= 0) moved(index, 0, current >= 0);
    open(index);
  }
  function goTo(wanted) {
    refresh();
    const index = resolve(deckNow(), wanted);
    if (index < 0) return false;
    if (show) return show.session.primary.apply({ index, page: 0 });
    const changed = index !== current;
    moved(index, 0);
    if (changed) open(index);
    return changed;
  }
  function move(step) {
    if (!active) return false;
    refresh();
    return show ? (step > 0 ? show.session.next() : show.session.previous()) : false;
  }

  // ---- full screen ------------------------------------------------------------------------------------------------------------------------
  // The element is always a fixed overlay; the Fullscreen API only makes the browser give the screen to it. When the browser refuses (no
  // user gesture, an iframe without `allow="fullscreen"`, iPhone Safari), the overlay is the presentation.
  function enterFullscreen() {
    const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
    if (typeof request !== "function" || doc.fullscreenEnabled === false) return Promise.resolve("overlay");
    const state = stateOf(doc);
    const ticket = ++state.requests;
    state.inFlight.add(ticket);
    pendingRequests++;
    state.abandoned.delete(root);
    const answered = () => { state.inFlight.delete(ticket); pendingRequests--; };
    let attempt;
    try { attempt = Promise.resolve(request.call(root, { navigationUI: "hide" })); } catch (error) { attempt = Promise.reject(error); }
    return attempt.then(
      () => {
        answered();
        if (doc.fullscreenElement !== root) return reclaimAbandoned();
        if (!active) {
          // stop() ran while the request was pending (a quick Esc or close), so it saw no full screen to leave: give the screen back now, or the
          // page stays full screen behind a hidden presenter. Not when a newer request is still in flight: it replaces this element, and an exit asked
          // for now would run after it and end the newer presenter's full screen.
          if ([...state.inFlight].some((newer) => newer > ticket)) state.abandoned.add(root); else leaveFullscreen();
          return "overlay";
        }
        enteredFullscreen = true;
        root.dataset.mode = "fullscreen";
        return "fullscreen";
      },
      () => { answered(); return reclaimAbandoned(); },
    );
  }
  // This presenter did not get the screen (refused, or taken by another element): if an earlier, closed presenter's element still holds it
  // because that presenter left the exit to this request, give it back.
  function reclaimAbandoned() {
    const holder = doc.fullscreenElement, { abandoned } = stateOf(doc);
    if (holder && holder !== root && abandoned.has(holder)) { abandoned.delete(holder); leaveFullscreen(); } else if (!active) restoreFocus();
    return "overlay";
  }
  // Ask the browser to leave full screen; onFullscreenChange then sees that the event answers an exit asked for (by this presenter or an earlier
  // one) and does not read it as the user's. Focus goes back to the element that opened the presentation once the exit is done (or refused: the
  // screen was already gone), because the page behind a full screen element takes no focus until then.
  function leaveFullscreen() {
    const exit = noteExit(doc);
    Promise.resolve(doc.exitFullscreen?.()).then(() => { exit.settle(true); restoreFocus(); }, () => { exit.settle(false); restoreFocus(); });
  }
  // Only when nobody took focus since (focus still inside the hidden presenter, on the exit button after a click, counts as nobody: the browser
  // moves it to the body only at its next render, which can come after the `fullscreenchange` that ends the exit): the host may move it in `onExit`. While the screen is still full screen the page behind takes no focus, and
  // a browser reports the end of an exit's promise before the end of full screen; so the element is kept until the `fullscreenchange` that ends it (and while a request of this presenter is unanswered: it may still take the screen).
  function restoreFocus() {
    const now = doc.activeElement;
    if (returnTo?.isConnected && typeof returnTo.focus === "function" && (!now || now === doc.body || root.contains(now))) returnTo.focus({ preventScroll: true });
    if (!doc.fullscreenElement && !pendingRequests) returnTo = null;
  }
  // The browser takes full screen away with Esc (that key never reaches the page) or the host exits it: the presentation ends with it.
  function onFullscreenChange(event) {
    if (doc.fullscreenElement === root) {
      // Our own full screen. An exit that settled without an event of its own (a browser merges an exit and the next request into one change) will
      // never be answered: events come in the order of the changes, so a later exit event is the user's and must not be read as that exit.
      forgetSettledExits(doc);
      return;
    }
    if (!active && !doc.fullscreenElement) restoreFocus();
    if (answersAnExit(doc, event)) {
      // An exit that a presenter asked for finished: ours from stop(), or an earlier presenter's that ran after this one took full screen. A
      // presentation still running carries on as the overlay.
      if (active && enteredFullscreen) { enteredFullscreen = false; root.dataset.mode = "overlay"; }
      return;
    }
    if (!active || !enteredFullscreen) return;
    // Opening the speaker view takes the focus, and in some browsers full screen with it: the show goes on over the page.
    if (show && win.performance.now() < show.session.keepUntil) { enteredFullscreen = false; root.dataset.mode = "overlay"; return; }
    stop();
  }

  /** The full screen control: leaving with it keeps the show running over the page. */
  function toggleFullscreen() {
    if (doc.fullscreenElement !== root) { enterFullscreen(); return; }
    enteredFullscreen = false;
    root.dataset.mode = "overlay";
    leaveFullscreen();
  }

  // ---- input ------------------------------------------------------------------------------------------------------------------------------
  // The keys are the show's while it is open; a key it does not use, and one held with Ctrl, Alt or Meta, goes on to the page and the browser.
  function onKeydown(event) {
    if (!active || event.isComposing) return;
    refresh();
    if (show) show.key(event);
    else if (event.key === "Escape") { event.preventDefault(); stop(); }
    if (event.defaultPrevented) event.stopPropagation();
  }
  // Focus stays inside the dialog: the page behind it is not reachable while it is open.
  function onFocusin(event) {
    if (active && !root.contains(event.target)) root.focus({ preventScroll: true });
  }
  // Always listening: the exit that stop() asks for arrives after stop() returned.
  doc.addEventListener("fullscreenchange", onFullscreenChange);
  doc.addEventListener("webkitfullscreenchange", onFullscreenChange);

  // ---- start and stop ---------------------------------------------------------------------------------------------------------------------
  function start(slideIndex) {
    if (destroyed) return Promise.resolve("overlay");
    const wanted = slideIndex ?? options.slideIndex ?? 0;
    if (active) { goTo(wanted); return Promise.resolve(root.dataset.mode); }
    active = true;
    returnTo = null;
    opener = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
    wantedIndex = wanted;
    root.hidden = false;
    root.dataset.mode = "overlay";
    root.dataset.chrome = "hidden";
    doc.addEventListener("keydown", onKeydown, true);
    doc.addEventListener("focusin", onFocusin, true);
    // Full screen must be requested inside the user's gesture, so before anything is drawn.
    const entering = enterFullscreen();
    root.focus({ preventScroll: true });
    const deck = deckNow(), index = resolve(deck, wanted);
    current = index;
    currentPage = 0;
    unsubscribe = editor?.subscribe(() => refresh());
    open(index);
    // The host asked for a slide that is hidden: tell it which slide the presentation really opened on.
    if (index >= 0 && index !== clampIndex(deck, wanted)) options.onSlideChange?.(index);
    return entering;
  }
  function stop() {
    if (!active) return;
    const index = current;
    active = false;
    enteredFullscreen = false;
    renderToken++;
    unsubscribe?.();
    unsubscribe = undefined;
    doc.removeEventListener("keydown", onKeydown, true);
    doc.removeEventListener("focusin", onFocusin, true);
    const fullscreen = doc.fullscreenElement === root;
    root.hidden = true;
    endShow();
    cover.remove();
    shownDeck = undefined;
    returnTo = opener;
    opener = null;
    restoreFocus();
    if (fullscreen) leaveFullscreen();
    // The deck index the presentation ended on (-1 when no slide was shown: there was nothing to present).
    options.onExit?.(index);
  }

  return {
    element: root,
    /** Open the presentation on `slideIndex` (default: the `slideIndex` option). Resolves `"fullscreen"` or `"overlay"` once the browser answered. */
    start,
    /** Close the presentation. `onExit(index)` is called with the slide it showed. */
    stop,
    /** Show the next slide that is not hidden. Returns false at the end. */
    next: () => move(1),
    /** Show the previous slide that is not hidden. Returns false at the start. */
    previous: () => move(-1),
    /** Show a slide by its deck index; a hidden slide shows the next one that is not hidden. Returns false when the slide did not change. */
    goTo: (index) => (active ? goTo(index) : false),
    /** The deck index of the shown slide (-1 when stopped or empty). */
    getSlide: () => (active ? current : -1),
    /** LH-99: the 0-based page shown of a slide the export continues (0 for every other slide, and when stopped). */
    getPage: () => (active && current >= 0 ? currentPage : 0),
    isRunning: () => active,
    destroy() {
      if (destroyed) return;
      stop();
      destroyed = true;
      doc.removeEventListener("fullscreenchange", onFullscreenChange);
      doc.removeEventListener("webkitfullscreenchange", onFullscreenChange);
      root.remove();
    },
  };
}

// ---- the Present button ---------------------------------------------------------------------------------------------------------------------

/** True when a key press belongs to something else: typing, an editor, a menu or a dialog. */
function isInteractiveTarget(target) {
  if (!target || typeof target.closest !== "function") return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest('[contenteditable=""],[contenteditable="true"],.cm-editor,[role="textbox"],[role="combobox"],[role="listbox"],[role="menu"],[role="slider"],[role="spinbutton"],dialog[open],[role="dialog"]'));
}

/**
 * Mount the Present button in `container`: an icon-only button (Lucide Presentation) named "Present", titled "Present (F5)".
 *
 * Options: `onPresent(event)`, `disabled` (`true`, or a string that says why and is the title), `density` (`"comfortable"` 32px, or `"touch"` 40px)
 * `label` (the accessible name, default "Present") and `variant` (`"quiet"`, the default: a transparent icon button like the toolbar's undo and redo,
 * or `"primary"`: the filled accent look of the Export trigger) and `icons` (`{ present }`, see `src/icons.js`). A disabled button stays focusable (`aria-disabled`) and does nothing.
 *
 * Returns `{ element, setDisabled(reason), setDensity(density), setVariant(variant), destroy() }`.
 */
export function createPresentButton(container, options = {}) {
  if (!container?.ownerDocument) throw new TypeError("A DOM container is required.");
  const doc = container.ownerDocument;
  const label = options.label ?? "Present";
  const icons = normalizeIcons(options.icons, ["present"], "createPresentButton icons");
  const glyph = resolveIcon(doc, icons.present, null, { name: "present", size: 16 }) ?? icon(doc, "Presentation", 16);
  glyph.setAttribute("data-opf-icon", "present");
  let disabledReason = options.disabled === true ? "Nothing to present." : typeof options.disabled === "string" && options.disabled ? options.disabled : undefined;
  let destroyed = false;
  const button = el(doc, "button", {
    type: "button", class: "opf-present-button opf-ui", "aria-label": label, title: "Present (F5)", "aria-keyshortcuts": "F5",
    "data-density": options.density === "touch" ? "touch" : "comfortable", "data-variant": options.variant === "primary" ? "primary" : "quiet",
  }, glyph);
  const paint = () => {
    if (disabledReason) { button.setAttribute("aria-disabled", "true"); button.title = disabledReason; }
    else { button.removeAttribute("aria-disabled"); button.title = "Present (F5)"; }
  };
  button.addEventListener("click", (event) => {
    if (destroyed || disabledReason) return;
    options.onPresent?.(event);
  });
  paint();
  container.append(button);
  return {
    element: button,
    /** `true` disables with a default reason, a string with your own (it becomes the title), `false` enables. */
    setDisabled(reason) {
      disabledReason = reason === true ? "Nothing to present." : typeof reason === "string" && reason ? reason : undefined;
      paint();
    },
    setDensity(next) { button.dataset.density = next === "touch" ? "touch" : "comfortable"; },
    setVariant(next) { button.dataset.variant = next === "primary" ? "primary" : "quiet"; },
    destroy() { destroyed = true; button.remove(); },
  };
}

/**
 * F5 starts the presentation (`onPresent(event)`), and the browser's reload is suppressed when it does. `target` defaults to the document. F5 is
 * ignored while typing in inputs, selects and editors (CodeMirror, contenteditable), in menus and in dialogs, and with Ctrl, Alt, Meta or Shift held.
 * Returns a function that removes the listener.
 */
export function bindPresentShortcut(target, onPresent) {
  if (typeof onPresent !== "function") throw new TypeError("bindPresentShortcut needs onPresent().");
  const doc = target?.ownerDocument ?? target?.document ?? (typeof document === "undefined" ? undefined : document);
  const handler = (event) => {
    if (event.key !== "F5" || event.defaultPrevented || event.repeat || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (isInteractiveTarget(event.target) || isInteractiveTarget(doc?.activeElement)) return;
    event.preventDefault();
    onPresent(event);
  };
  const listener = target ?? doc;
  listener.addEventListener("keydown", handler);
  return () => listener.removeEventListener("keydown", handler);
}
