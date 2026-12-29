// RR-28: the part of the slideshow player and the <opf-deck> element that has no DOM of its own. It reads an OPF document,
// decides which slides play (hidden ones do not), renders each slide once with the renderer's own SVG output (toSvg:
// there is no second layout engine) behind a face-level font gate, and synchronizes windows over a BroadcastChannel.
// Nothing here fetches anything but the font files the host's font root serves.
import { resolveSlideVariables, selectViews, slideAdvance, slideTransition, viewsOf } from "@openpresentation/opf";
import { playableUrl } from "./live-clips.js";
import { continuationPages, continueOverfull } from "@openpresentation/opf/pagination";
import { revealSteps } from "./reveal-steps.js";
import { toSvg } from "./svg.js";

/** Error raised for a deck that cannot be read, rendered or loaded. */
export class DeckError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "DeckError";
    this.code = code;
    if (options?.source) this.details = {source: options.source, status: options.status, contentType: options.contentType};
  }
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** Plain text of a title, text or notes value (a string, a run or an array of runs). Never markup. */
export function plainText(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(plainText).join("");
  if (isObject(value) && typeof value.text === "string") return value.text;
  return "";
}

/** Read a deck: an OPF object, or a JSON string. Throws a DeckError (`invalid-document`) for anything else. */
export function parseDeckDocument(input) {
  let value = input;
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch (cause) { throw new DeckError("invalid-document", "The deck is not valid JSON.", { cause }); }
  }
  if (!isObject(value) || !Array.isArray(value.slides)) throw new DeckError("invalid-document", "The deck is not an OPF document: it needs a slides array.");
  return value;
}

/** The view labels of a slide, those of its blocks included, each once. */
export function slideViewLabels(slide) {
  const labels = new Set();
  const walk = (payload, depth) => {
    for (const view of viewsOf(payload)) labels.add(view.label);
    if (depth < 32 && Array.isArray(payload?.blocks)) for (const block of payload.blocks) walk(block, depth + 1);
  };
  walk(slide, 0);
  return [...labels];
}

/**
 * The slides that play, as indexes into `document.slides`. A hidden slide is skipped unless `includeHidden` is set, so the
 * counter, number-and-Enter and the `slide` attribute all count the same sequence.
 */
export function presentableIndexes(document, { includeHidden = false } = {}) {
  const slides = Array.isArray(document?.slides) ? document.slides : [];
  const indexes = [];
  slides.forEach((slide, index) => { if (includeHidden || !(isObject(slide) && slide.hidden === true)) indexes.push(index); });
  return indexes;
}

/** Facts about one slide for a counter, a label, a thumbnail or the speaker view. `notes` is plain text only. */
export function slideInfo(document, index) {
  const authored = isObject(document?.slides?.[index]) ? document.slides[index] : {};
  // FA-31: the strings a counter, label or speaker view shows hold this slide's number, section and the deck's slide count, as the drawn slide does.
  const { title: shownTitle, subtitle, tag, notes, section } = resolveSlideVariables({ title: authored.title, subtitle: authored.subtitle, tag: authored.tag, notes: authored.notes, section: authored.section }, { slideNumber: Math.max(1, index + 1), slideCount: Math.max(1, document?.slides?.length ?? 1) });
  const slide = { ...authored, title: shownTitle, subtitle, tag, notes, section };
  const title = plainText(slide.title).trim() || plainText(slide.subtitle).trim() || plainText(slide.tag).trim();
  return {
    index,
    id: typeof slide.id === "string" ? slide.id : undefined,
    title: title || `Slide ${index + 1}`,
    hasTitle: Boolean(title),
    notes: plainText(slide.notes),
    section: typeof slide.section === "string" ? slide.section : undefined,
    hidden: slide.hidden === true,
  };
}

/**
 * "Slide 3 of 8: Revenue grew" (the accessible name of a slide). LH-99: a slide that continues on further pages adds the page,
 * "Slide 3 of 8, page 2 of 2: Revenue grew" (`page` counts from 1).
 */
export function slideLabel(info, position, total, page = 1, pages = 1) {
  return `Slide ${position} of ${total}${pages > 1 ? `, page ${page} of ${pages}` : ""}${info.hasTitle ? `: ${info.title}` : ""}`;
}

/** LH-99: the counter text, "3 / 8", or "3 / 8 · 2/2" on the second page of a slide that continues on two. */
export function counterText(position, total, page = 1, pages = 1) {
  return `${position} / ${total}${pages > 1 ? ` · ${page}/${pages}` : ""}`;
}

/**
 * FR-03: the link an event target sits in. `slide` is the id of a `slide:<id>` link (the renderer marks its anchor with `data-opf-slide-link`),
 * `link` is the anchor, and a target in no link gives undefined. A player or presenter jumps to a slide link itself and leaves every other link to the browser.
 */
export function linkAt(target) {
  const anchor = target && typeof target.closest === "function" ? target.closest("a[href]") : null;
  if (!anchor) return undefined;
  const slide = anchor.getAttribute("data-opf-slide-link");
  return { link: anchor, ...(slide ? { slide } : {}) };
}

/** FR-03: the document index of the slide with this id, or -1 (the id of a slide link names a slide of the deck). */
export function slideIndexById(document, id) {
  const slides = Array.isArray(document?.slides) ? document.slides : [];
  return slides.findIndex((slide) => isObject(slide) && slide.id === id);
}

/** Whole numbers only: "3", " 3 " and 3 are slide 3; "", "3.5", "x" and 0 are not slide numbers. */
export function parseSlideNumber(value) {
  if (typeof value === "number") return Number.isInteger(value) ? value : undefined;
  if (typeof value !== "string" || !/^\s*\d+\s*$/.test(value)) return undefined;
  return Number.parseInt(value, 10);
}

/**
 * A position in a sequence of slides. Positions are 0-based here; the public `slide` number is position + 1.
 *
 * LH-99: `pagesOf(index)` (default: one page each) is how many pages the slide at a document index draws on (a slide the export
 * continues draws on two or more). The pages are sub-steps of their slide: `next` and `previous` step through them, while the
 * position, the slide number, `goto` and `gotoIndex` keep addressing source slides, and moving to another slide starts on its
 * first page (`previous` from a slide's first page goes to the last page of the slide before, as reading backwards does).
 *
 * opf#250: `stepsOf(index, page)` (default 0) is how many clicks a page takes to show everything. `next` takes them before it moves on, and
 * `previous` takes them back; a page reached backwards shows everything already.
 */
export function createCursor(sequence, position = 0, { pagesOf, stepsOf } = {}) {
  let list = sequence.slice();
  let at = 0, page = 0, step = 0;
  const clamp = (value) => (list.length ? Math.min(Math.max(Math.trunc(value), 0), list.length - 1) : 0);
  const count = (position) => { const value = list.length && pagesOf ? Math.trunc(Number(pagesOf(list[position]))) : 1; return value >= 1 ? value : 1; };
  const clicks = (position, page) => { const value = list.length && stepsOf ? Math.trunc(Number(stepsOf(list[position], page))) : 0; return value > 0 ? value : 0; };
  const clampPage = (value, position) => Math.min(Math.max(Math.trunc(Number(value) || 0), 0), count(position) - 1);
  at = clamp(position);
  const move = (nextAt, nextPage = 0, nextStep = 0) => {
    const before = [at, page, step];
    at = clamp(nextAt);
    page = clampPage(nextPage, at);
    step = nextStep > 0 ? Math.min(nextStep, clicks(at, page)) : 0;
    return at !== before[0] || page !== before[1] || step !== before[2];
  };
  return {
    get total() { return list.length; },
    get position() { return at; },
    get number() { return list.length ? at + 1 : 0; },
    get index() { return list.length ? list[at] : -1; },
    get sequence() { return list.slice(); },
    /** The 0-based page of the showing slide, and how many pages it draws on. */
    get page() { return page; },
    get pages() { return count(at); },
    /** The clicks taken on the showing page, and how many it takes to show everything. */
    get step() { return step; },
    get steps() { return clicks(at, page); },
    /** Whether no step comes before or after this one. */
    get atStart() { return at === 0 && page === 0 && step === 0; },
    get atEnd() { return !list.length || (at === list.length - 1 && page === count(at) - 1 && step === clicks(at, page)); },
    /** The slide at a sequence position, on its first page (or the given one), before its first click (or after the given number; Infinity: everything). */
    set(next, nextPage = 0, nextStep = 0) { return move(next, nextPage, nextStep); },
    /** The `{ position, index, page, step }` one step away (+1 or -1), or undefined past either end; `step` only where it is not 0. Moves nothing. */
    peek(direction) {
      if (!list.length) return undefined;
      const to = (position, page, clicksTaken) => ({ position, index: list[position], page, ...(clicksTaken ? { step: clicksTaken } : {}) });
      if (direction > 0) {
        if (step < clicks(at, page)) return to(at, page, step + 1);
        if (page + 1 < count(at)) return { position: at, index: list[at], page: page + 1 };
        return at + 1 < list.length ? { position: at + 1, index: list[at + 1], page: 0 } : undefined;
      }
      if (step > 0) return to(at, page, step - 1);
      if (page > 0) return to(at, page - 1, clicks(at, page - 1));
      return at > 0 ? to(at - 1, count(at - 1) - 1, clicks(at - 1, count(at - 1) - 1)) : undefined;
    },
    /** Go to the 1-based slide number (clamped to the sequence), on its first page. */
    goto(number) { return this.set(number - 1); },
    next() { const target = this.peek(1); return target ? move(target.position, target.page, target.step) : false; },
    previous() { const target = this.peek(-1); return target ? move(target.position, target.page, target.step) : false; },
    first() { return this.set(0); },
    /** The last step: the last page of the last slide, with everything shown. */
    last() { return this.set(list.length - 1, list.length ? count(list.length - 1) - 1 : 0, Infinity); },
    /** Go to the slide at a document index, or the nearest one after it that plays, on the given page (default the first). */
    gotoIndex(index, nextPage = 0, nextStep = 0) {
      const found = list.findIndex((candidate) => candidate >= index);
      return move(found === -1 ? list.length - 1 : found, nextPage, nextStep);
    },
    reset(nextSequence, keepIndex) {
      list = nextSequence.slice();
      const found = keepIndex === undefined ? -1 : list.findIndex((candidate) => candidate >= keepIndex);
      at = clamp(found === -1 ? (keepIndex === undefined ? at : list.length - 1) : found);
      page = clampPage(page, at);
      step = Math.min(step, clicks(at, page));
    },
  };
}

// --- SVG preparation -----------------------------------------------------------------------------------------------

/** The slide's own size from its root `viewBox`. */
export function svgDimensions(svg) {
  const match = /^<svg\b[^>]*\sviewBox="([\d.\s-]+)"/.exec(svg);
  const parts = match ? match[1].trim().split(/\s+/).map(Number) : [];
  const width = parts[2] > 0 ? parts[2] : 1280, height = parts[3] > 0 ? parts[3] : 720;
  return { width, height };
}

/**
 * The renderer's SVG made responsive and readable: the fixed `width` and `height` go (the viewBox scales it), and the root's
 * labeled-container attributes (`role="group"`, `aria-roledescription="slide"`, `aria-label`) go too, because the slide section or figure around it
 * carries the one accessible name, so a slide is announced once. The slide's own text nodes reach a screen reader in document order,
 * which is the reading order (tag, title, content, footnotes, then header and footer) the renderer paints; purely decorative drawing
 * keeps its `aria-hidden`.
 * `idPrefix` renames the ids the slide defines (gradients, patterns, clip paths) so a thumbnail of a slide and the slide
 * itself never share an id in one tree.
 */
export function prepareSlideSvg(svg, { idPrefix } = {}) {
  const match = /^<svg\b[^>]*>/.exec(svg);
  if (!match) return svg;
  let root = match[0].replace(/\s(?:width|height|role|aria-roledescription|aria-label)="[^"]*"/g, "");
  root = root.replace(/^<svg\b/, '<svg class="opf-slide" preserveAspectRatio="xMidYMid meet" focusable="false"');
  let rest = svg.slice(match[0].length);
  if (idPrefix) {
    rest = rest.replace(/\bid="opf-/g, `id="${idPrefix}opf-`).replace(/url\(#opf-/g, `url(#${idPrefix}opf-`).replace(/href="#opf-/g, `href="#${idPrefix}opf-`);
  }
  return root + rest;
}

const UNSAFE_ELEMENTS = new Set(["script", "foreignobject", "iframe", "object", "embed", "animate", "set", "animatetransform", "animatemotion"]);

/**
 * Defense in depth for a parsed slide: the renderer escapes everything it writes, but a player may be pointed at a deck
 * nobody reviewed, so scripts, event handlers, foreign content and SMIL animation never reach the page.
 */
export function sanitizeSvgTree(root) {
  const doomed = [];
  const walk = (node) => {
    for (const child of Array.from(node.children ?? [])) {
      if (UNSAFE_ELEMENTS.has(child.localName.toLowerCase())) { doomed.push(child); continue; }
      for (const attribute of Array.from(child.attributes)) {
        const name = attribute.name.toLowerCase();
        if (name.startsWith("on")) child.removeAttribute(attribute.name);
        else if ((name === "href" || name === "xlink:href") && /^\s*(?:javascript|vbscript):/i.test(attribute.value)) child.removeAttribute(attribute.name);
      }
      walk(child);
    }
  };
  walk(root);
  for (const node of doomed) node.remove();
  return root;
}

const RTL_LANGUAGES = new Set(["ar", "he", "fa", "ur", "ps", "sd", "ug", "yi", "dv", "ckb", "iw"]);

/** Whether a deck's language (a BCP-47 tag such as `ar` or `he-IL`) is written right to left. Anything else, including a catalog id, is not. */
export function isRtlLanguage(language) {
  return typeof language === "string" && RTL_LANGUAGES.has(language.trim().toLowerCase().split(/[-_]/)[0]);
}

/** Today's local calendar date, ISO `YYYY-MM-DD`, for `date: true` header and footer furniture. The renderer reads no clock. */
export function localIsoDate(now = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// --- font gate -----------------------------------------------------------------------------------------------------

/**
 * The gate every render goes through: nothing draws a document before the faces it needs are loaded. `fonts` is a browser
 * fonts handle (`loadFonts` from `/fonts-browser`); one without `pending` and `ensure` gates nothing. Face level: only the
 * vendored and script faces the document draws are fetched, each hash-verified by the registry behind the handle.
 */
export function createFontGate(fonts) {
  // A document that does not resolve has nothing to load here: the renderer reports it when it draws.
  const pending = (document, options) => { try { return fonts?.pending?.(document, options) ?? []; } catch { return []; } };
  return {
    pending,
    async ensure(document, { signal, renderOptions } = {}) {
      if (!pending(document, renderOptions).length) return;
      try { await fonts.ensure(document, { ...renderOptions, signal }); } catch (cause) {
        if (signal?.aborted) throw cause;
        throw new DeckError("fonts-unavailable", `Fonts for this deck could not be loaded: ${cause?.message ?? cause}`, { cause });
      }
      const left = pending(document, renderOptions);
      if (left.length) throw new DeckError("fonts-unavailable", `Fonts for this deck did not finish loading: ${left.join(", ")}.`);
    },
  };
}

// --- slide store ---------------------------------------------------------------------------------------------------

/**
 * One deck's rendering, shared by the element, the full-screen player and the speaker view: font loading once, each slide
 * rendered once by `toSvg` and kept, so moving between slides never draws twice and every surface shows the same markup.
 *
 * `fonts` is a browser fonts handle (or nothing: layout then uses estimated widths and the visitor's system sans-serif).
 */
export function createDeckStore({ document, fonts, renderOptions = {}, date, continuation = true, baseUrl } = {}) {
  const deck = parseDeckDocument(document);
  const gate = fonts ? createFontGate(fonts) : undefined;
  const cache = new Map();
  const diagnostics = [];
  // LH-99: the export's continuation (`continueOverfull`, LH-90), computed once with the measurement the slides draw with. Undefined
  // until asked; null when no slide continues (or `continuation` is false), so such a deck draws exactly as before.
  let plan;
  const continued = () => {
    if (plan !== undefined) return plan;
    plan = null;
    if (continuation === false) return plan;
    try {
      // The catalogs the renderer draws with, and no others: core's Node entry would register the gallery for `catalogs: undefined`.
      const result = continueOverfull(deck, {
        catalogs: renderOptions.catalogs ?? [],
        ...(fonts?.textMeasurement ? { fonts: { textMeasurement: fonts.textMeasurement } } : {}),
        ...((renderOptions.date ?? date) !== undefined ? { date: renderOptions.date ?? date } : {}),
        ...(renderOptions.pictureSizes ? { pictureSizes: renderOptions.pictureSizes } : {}),
        ...(renderOptions.strictReferences === true ? { strictReferences: true } : {}),
      });
      if (result.continued.length) plan = { presentation: result.presentation, continued: result.continued, pages: continuationPages(result, deck.slides.length) };
    } catch { /* a deck the split cannot read draws as written; drawing it reports why */ }
    return plan;
  };
  // opf#1865: a slide is drawn for a page, so files beside the deck and at https addresses are loaded by the browser. A picture that
  // did not load (`failed`) is drawn as the placeholder from then on.
  const failed = new Set();
  const address = (source, context) => {
    const own = renderOptions.imageResolver?.(source, context);
    if (own !== undefined && own !== null) return own;
    const url = playableUrl(source, baseUrl);
    return failed.has(url ?? source) ? "" : url;
  };
  const catalogs = { catalogs: renderOptions.catalogs ?? [] };
  const options = () => ({
    live: true,
    reveals: true,
    ...renderOptions,
    imageResolver: address,
    // Inline slides use the page's own faces (the registry added them to the document), so only the measurement is passed: nothing is embedded.
    ...(fonts?.textMeasurement ? { fonts: { textMeasurement: fonts.textMeasurement } } : {}),
    ...(renderOptions.date === undefined && date !== undefined ? { date } : {}),
    onDiagnostic(diagnostic) { diagnostics.push(diagnostic); renderOptions.onDiagnostic?.(diagnostic); },
  });
  let validated = false, ready;
  const store = {
    document: deck,
    diagnostics,
    /** Load the faces the deck draws. Resolves once; a failed load can be retried by calling it again. */
    ready(signal) {
      if (!gate) return Promise.resolve();
      ready ??= gate.ensure(deck, { signal, renderOptions: renderOptions }).catch((error) => { ready = undefined; throw error; });
      return ready;
    },
    /**
     * LH-99: how many pages the slide at a document index draws on (after `ready()`): 1, or 2 and more for a slide the export
     * continues (LH-90). The pages are sub-steps of their source slide; no source index shifts.
     */
    pages(index) { return continued()?.pages[index]?.length ?? 1; },
    /** LH-99: the slides the export continues (`continueOverfull`'s `continued`, output indices of the whole continued deck). */
    get continued() { return continued()?.continued ?? []; },
    /**
     * The renderer's SVG for the slide at a document index (after `ready()`), on its 0-based `page`. Rendered once. A continued
     * deck draws every slide from the export's deck, so each page, and its slide number, is the page the PDF and the PPTX draw.
     */
    svg(index, page = 0, view) {
      const split = continued();
      const pages = split?.pages[index];
      const at = pages ? Math.min(Math.max(Math.trunc(Number(page) || 0), 0), pages.length - 1) : 0;
      const key = view === undefined ? `${index}:${at}` : `${index}:${at}:${view}`;
      let svg = cache.get(key);
      if (svg === undefined) {
        try {
          const shown = (presentation) => (view === undefined ? presentation : selectViews(presentation, { view }));
          svg = split && pages ? toSvg(shown(split.presentation), pages[at] + 1, { ...options(), validate: !validated }) : toSvg(shown(deck), index + 1, { ...options(), validate: !validated });
        } catch (cause) {
          if (cause instanceof DeckError) throw cause;
          // A document the schema rejects says where: the first finding's path and message.
          const finding = cause?.code === "invalid-opf" ? cause.findings?.[0] : undefined;
          const where = finding ? ` (${finding.path || "/"}: ${finding.message})` : "";
          throw new DeckError(cause?.code === "invalid-opf" ? "invalid-document" : "render-failed", `${cause?.message ?? "The slide could not be drawn."}${where}`, { cause });
        }
        validated = true;
        cache.set(key, svg);
      }
      return svg;
    },
    /** opf#250: how many clicks a page takes to show everything it draws. */
    steps(index, page = 0) { try { return revealSteps(store.svg(index, page)).length; } catch { return 0; } },
    info(index) { return slideInfo(deck, index); },
    baseUrl,
    /** The labels a viewer can switch between on a slide, in source order; empty when it has no `views`. The first is shown first. */
    views(index) { return slideViewLabels(deck.slides[index]); },
    /** When the slide moves on and how it arrives (core `slideAdvance`, `slideTransition`), from the slide, its layout record, the deck or the theme. */
    advance(index) { return slideAdvance(deck, index, catalogs); },
    transition(index) { return slideTransition(deck, index, catalogs); },
    /** A picture's address did not load: draw its placeholder instead. Returns whether that is news. */
    fail(url) {
      if (!url || /^data:/i.test(url) || failed.has(url)) return false;
      failed.add(url); cache.clear();
      return true;
    },
    /** Forget every drawn slide and the continuation (after the fonts or options change). */
    invalidate() { cache.clear(); plan = undefined; },
  };
  return store;
}

// --- cross-window sync -----------------------------------------------------------------------------------------------

export const SYNC_VERSION = 1;

/** FNV-1a over a string: a short stable key (not a security measure). */
function fnv(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
  return hash.toString(16).padStart(8, "0");
}

/** The default channel name of a deck: windows playing the same deck (same origin) hear each other, wherever each loaded it from. */
export function deckChannelName(document) {
  const slides = Array.isArray(document?.slides) ? document.slides : [];
  const identity = [document?.name ?? "", slides.length, ...slides.slice(0, 64).map((slide, index) => slide?.id ?? index)].join("|");
  return `opf-deck:${fnv(identity)}`;
}

/**
 * Whether a state from another window beats this window's own. Every state carries a revision (a logical clock: a window
 * that changes the show adds one to the highest revision it has seen), and the window id breaks a tie, so two windows that
 * change the show at the same moment settle on the same state instead of swapping them.
 */
export function stateWins(remote, local) {
  return remote.rev > local.rev || (remote.rev === local.rev && String(remote.from) > String(local.from));
}

/**
 * A BroadcastChannel carrying the one thing windows share: which slide is showing and whether the screen is blanked.
 * Messages are `{ v, type: "state" | "hello" | "tool", from, rev, index, page, step?, blank, view?, reply? }` (`step`: the clicks taken on the page, `view`: the label a viewer switched to). A window ignores its own messages and keeps
 * a state only when it wins (`stateWins`); a new window says hello and the others answer with their state (`reply`), which
 * the newcomer takes. Malformed or foreign messages are ignored. Without BroadcastChannel it does nothing (`active` is false).
 */
export function createSync({ name, id, onState, onTool = () => {}, onHello = () => {}, BroadcastChannelImpl = globalThis.BroadcastChannel, getState }) {
  if (typeof BroadcastChannelImpl !== "function" || !name) return { active: false, post() {}, tool() {}, hello() {}, close() {} };
  const channel = new BroadcastChannelImpl(name);
  // LH-99: `page` (0-based) is the page of a slide the export continues; a message without one (an older window) means the first.
  const send = (state, reply) => channel.postMessage({ v: SYNC_VERSION, type: "state", from: id, rev: state.rev, index: state.index, page: state.page ?? 0, ...(state.step ? { step: state.step } : {}), blank: state.blank, ...(state.shown !== undefined ? { view: state.shown } : {}), ...(reply ? { reply: true } : {}) });
  channel.onmessage = (event) => {
    const message = event.data;
    if (!isObject(message) || message.v !== SYNC_VERSION || message.from === id) return;
    if (message.type === "state" && Number.isInteger(message.index) && Number.isInteger(message.rev) && ["none", "black", "white"].includes(message.blank)) onState({ index: message.index, ...(message.step > 0 && Number.isInteger(message.step) ? { step: message.step } : {}), ...(typeof message.view === "string" ? { shown: message.view } : {}), page: Number.isInteger(message.page) && message.page >= 0 ? message.page : 0, blank: message.blank, rev: message.rev, from: String(message.from), reply: message.reply === true });
    else if (message.type === "hello") { const state = getState?.(); if (state) send(state, true); onHello(); }
    // What a presenter draws over the slide (slide-tools.js checks its shape).
    else if (message.type === "tool" && isObject(message.draw)) onTool(message.draw);
  };
  return {
    active: true,
    post: (state) => send(state, false),
    tool(draw) { channel.postMessage({ v: SYNC_VERSION, type: "tool", from: id, draw }); },
    hello() { channel.postMessage({ v: SYNC_VERSION, type: "hello", from: id }); },
    close() { channel.onmessage = null; channel.close(); },
  };
}

let counter = 0;
/** A window-local id for sync messages. */
export function newSurfaceId() { counter += 1; return `${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`; }

// --- time ---------------------------------------------------------------------------------------------------------

/** `1:05` or `1:02:03` for a number of milliseconds (negative values show a leading minus). */
export function formatDuration(milliseconds) {
  const sign = milliseconds < 0 ? "-" : "";
  const total = Math.floor(Math.abs(milliseconds) / 1000);
  const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60), seconds = total % 60;
  const two = (value) => String(value).padStart(2, "0");
  return hours ? `${sign}${hours}:${two(minutes)}:${two(seconds)}` : `${sign}${minutes}:${two(seconds)}`;
}

/** A stopwatch the speaker view reads. `now` is injectable so tests are exact. */
export function createTimer(now = () => Date.now()) {
  let started, elapsed = 0;
  return {
    get running() { return started !== undefined; },
    elapsed() { return elapsed + (started === undefined ? 0 : now() - started); },
    start() { if (started === undefined) started = now(); },
    pause() { if (started !== undefined) { elapsed += now() - started; started = undefined; } },
    toggle() { if (started === undefined) this.start(); else this.pause(); },
    reset() { elapsed = 0; started = started === undefined ? undefined : now(); },
  };
}
