// RR-28: the slideshow player. `present()` takes a deck over the screen (full-screen, keyboard and swipe driven) and can open a
// speaker view in a second window with the current and next slide, plain-text notes, a timer and the clock. Every window
// shows the renderer's own SVG; windows of one deck follow each other over a BroadcastChannel (same origin). Hidden
// slides are skipped. The audience window plays the slides' clips, timers and transitions (opf#1865); the speaker view only follows.
// No builds and no rich notes (opf#251): notes are plain text.
import { morphPlan, playMorph } from "./morph.js";
import { clipStep, revealSteps, showSteps, wordsOf } from "./reveal-steps.js";
import {
  DeckError, counterText, createCursor, createDeckStore, createSync, createTimer, deckChannelName, formatDuration, localIsoDate, newSurfaceId,
  linkAt, parseDeckDocument, plainText, presentableIndexes, prepareSlideSvg, sanitizeSvgTree, slideIndexById, slideLabel, stateWins, svgDimensions,
} from "./deck-runtime.js";
import { loadPreviewFonts } from "./preview-fonts.js";
import { mountLiveEmbeds } from "./live-embeds.js";
import { mountLiveClips, playableUrl } from "./live-clips.js";
import { createSlideClock } from "./slide-clock.js";
import { mountSlideTools } from "./slide-tools.js";
import { clipLength } from "@openpresentation/opf";
import { deckNames } from "./deck-names.js";

export { DeckError } from "./deck-runtime.js";

// A touch that moves at most this far (CSS pixels), for at most this long, is a tap; a click this soon after one is the same touch.
const TAP_SLOP = 10, TAP_MAX_MS = 600, CLICK_GUARD_MS = 450;
const AUDIENCE_CSS = `
:host { all: initial; color-scheme: inherit; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.player { position: fixed; inset: 0; z-index: 2147483000; background: #000; color: #fff; font: 15px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; outline: none; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; }
.player.idle { cursor: none; }
.stage { position: absolute; inset: 0; container-type: size; display: grid; place-items: center; }
.frame { width: min(100cqw, calc(100cqh * var(--ratio-n, 1.7778))); aspect-ratio: var(--ratio, 16 / 9); position: relative; }
.frame svg.opf-slide { display: block; width: 100%; height: 100%; }
.blank { position: absolute; inset: 0; }
.blank[hidden] { display: none; }
.blank.black { background: #000; }
.blank.white { background: #fff; }
.hud { position: absolute; left: 50%; bottom: max(12px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; align-items: center; justify-content: center; gap: 2px; width: max-content; max-width: calc(100% - 16px); padding: 4px; border-radius: 14px; background: rgb(20 22 26 / 0.88); border: 1px solid rgb(255 255 255 / 0.22); box-shadow: 0 6px 24px rgb(0 0 0 / 0.45); overflow: hidden; }
.hud button, .overview button.close { display: inline-grid; place-items: center; font: inherit; font-size: 14px; color: #fff; background: transparent; border: 0; border-radius: 10px; min-width: 44px; min-height: 44px; padding: 0 10px; cursor: pointer; flex: none; }
.hud button[hidden], .hud [hidden] { display: none; }
.hud button svg, .overview button.close svg { width: 20px; height: 20px; display: block; }
.hud button:hover, .overview button.close:hover { background: rgb(255 255 255 / 0.16); }
.hud button:focus-visible, .overview button:focus-visible { outline: 3px solid #fff; outline-offset: -3px; }
.hud button[aria-disabled="true"] { opacity: 0.4; cursor: default; }
.hud button[aria-pressed="true"] { background: #fff; color: #14161a; }
.hud .rule { flex: none; width: 1px; height: 24px; margin: 0 4px; background: rgb(255 255 255 / 0.25); }
.hud .views { display: flex; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.hud .views button { white-space: nowrap; padding: 0 12px; }
.hud .time { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: #8ab4ff; transform-origin: 0 50%; transform: scaleX(var(--done, 0)); }
.overview { position: absolute; inset: 0; background: #14161a; display: flex; flex-direction: column; touch-action: auto; }
.overview[hidden] { display: none; }
.overview header { display: flex; align-items: center; justify-content: space-between; padding: 8px 8px 8px 20px; }
.overview h2 { margin: 0; font-size: 17px; font-weight: 600; }
.overview .grid { flex: 1; overflow: auto; overscroll-behavior: contain; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 42vw), 1fr)); gap: 16px; align-content: start; padding: 8px 20px 24px; touch-action: pan-y; }
.overview .grid button { font: inherit; text-align: start; color: #e8eaed; background: transparent; border: 0; padding: 6px; border-radius: 10px; cursor: pointer; min-width: 0; }
.overview .grid button:hover { background: rgb(255 255 255 / 0.1); }
.overview .grid button[aria-current="true"] { background: #fff; color: #14161a; }
.overview .thumb { display: block; position: relative; aspect-ratio: var(--ratio, 16 / 9); background: #2a2e34; border-radius: 6px; overflow: hidden; }
.overview .thumb svg { display: block; width: 100%; height: 100%; }
.overview .name { display: block; margin-top: 6px; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 640px) { .hud .wide { display: none !important; } .hud .counter { min-width: 0; padding: 0 6px; } .hud { flex-wrap: wrap; } .hud .views { order: -1; flex: 1 0 100%; justify-content: center; } }
.leaving { position: absolute; inset: 0; pointer-events: none; }
.leaving svg.opf-slide { display: block; width: 100%; height: 100%; }
.hud .counter { min-width: 5em; text-align: center; font-variant-numeric: tabular-nums; }
.player.idle .hud:not(:focus-within) { opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) { .hud { transition: opacity 200ms; } }
.goto { position: absolute; top: 16px; right: 16px; padding: 8px 14px; border-radius: 6px; background: rgb(0 0 0 / 0.75); border: 1px solid rgb(255 255 255 / 0.5); font-size: 20px; }
.goto[hidden] { display: none; }
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
.msg { position: absolute; inset: 0; display: grid; place-items: center; padding: 24px; text-align: center; }
@media (forced-colors: active) {
  .hud { gap: 10px; padding: 8px; }
  .hud .views { gap: 10px; padding: 6px; }
  .hud button, .overview button.close, .overview .grid button { border: 1px solid ButtonText; }
  .hud button:focus-visible, .overview button:focus-visible { outline-color: Highlight; outline-offset: 2px; }
  .hud button[aria-pressed="true"], .overview .grid button[aria-current="true"] { background: Highlight; color: HighlightText; }
  .hud .rule { background: ButtonText; }
  .hud .time { background: Highlight; }
  .hud button[aria-disabled="true"] { opacity: 1; color: GrayText; border-color: GrayText; }
}
`;

const PRESENTER_CSS = `
* { box-sizing: border-box; }
[hidden] { display: none !important; }
html, body { height: 100%; margin: 0; }
body { background: #15171a; color: #f2f4f7; font: 15px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.pv { display: grid; grid-template-rows: auto 1fr auto; position: relative; height: 100vh; gap: 10px; padding: 12px; }
header, footer { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
header .grow { flex: 1 1 auto; }
.big { font-size: 22px; font-variant-numeric: tabular-nums; }
.muted { color: #aab2bd; }
.over { color: #ff8a80; }
main { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 12px; min-height: 0; }
.col { display: flex; flex-direction: column; gap: 10px; min-height: 0; min-width: 0; }
h2 { margin: 0 0 4px; font-size: 13px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: #aab2bd; }
.slidebox { position: relative; width: 100%; background: #000; border: 1px solid #3a3f47; border-radius: 6px; overflow: hidden; aspect-ratio: var(--ratio, 16 / 9); }
.slidebox svg.opf-slide { display: block; width: 100%; height: 100%; }
.slidebox .end { position: absolute; inset: 0; display: grid; place-items: center; color: #aab2bd; text-align: center; padding: 8px; }
.notes { flex: 1 1 auto; min-height: 0; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; background: #1d2024; border: 1px solid #3a3f47; border-radius: 6px; padding: 10px 12px; font-size: var(--notes-size, 20px); line-height: 1.45; }
.notes:focus-visible, button:focus-visible { outline: 3px solid #8ab4ff; outline-offset: 2px; }
button { font: inherit; color: inherit; background: #2a2e34; border: 1px solid #5b626c; border-radius: 6px; min-height: 36px; padding: 4px 12px; cursor: pointer; }
button:hover { background: #343941; }
button[aria-pressed="true"] { background: #3d5a99; }
button[aria-disabled="true"] { opacity: 0.45; cursor: default; }
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
@media (max-width: 760px) { main { grid-template-columns: 1fr; overflow: auto; } }
@media (forced-colors: active) {
  button, .notes, .slidebox { border-color: ButtonText; }
  button[aria-disabled="true"] { opacity: 1; color: GrayText; border-color: GrayText; }
}
`;

/** Document indexes in the presentation order, from the options. */
const sequenceOf = (document, options) => presentableIndexes(document, { includeHidden: options.includeHidden });

function drawInto(host, svg, doc, { aria } = {}) {
  const template = doc.createElement("template");
  template.innerHTML = prepareSlideSvg(svg);
  const node = template.content.firstElementChild;
  if (node) {
    sanitizeSvgTree(node);
    if (aria === "hidden") node.setAttribute("aria-hidden", "true");
    host.replaceChildren(node);
  }
  return svgDimensions(svg);
}

/** The show's styles for an element of the page, nested under it so they touch nothing else. Once for each document or shadow root. */
const shellStyles = new WeakSet();
function adoptShellStyles(win, doc, shell) {
  const scope = shell.getRootNode();
  shell.setAttribute("data-opf-show", "");
  if (shellStyles.has(scope)) return;
  shellStyles.add(scope);
  adoptStyles(win, doc, scope, `[data-opf-show] {${AUDIENCE_CSS}\n.player.inside { position: absolute; z-index: auto; }\nbutton { margin: 0; box-shadow: none; text-transform: none; letter-spacing: normal; }\n}`);
}

/** Adopt a stylesheet (not subject to a page's style-src for inline styles); a <style> element where that is unavailable. */
function adoptStyles(win, doc, node, css) {
  try {
    const sheet = new win.CSSStyleSheet();
    sheet.replaceSync(css);
    node.adoptedStyleSheets = [...node.adoptedStyleSheets, sheet];
  } catch {
    const style = doc.createElement("style");
    style.textContent = css;
    (node.head ?? node).append(style);
  }
}

function makeElement(doc) {
  return (tag, attributes = {}, ...children) => {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) if (value !== undefined) node.setAttribute(name, value);
    node.append(...children);
    return node;
  };
}

/** The icons of the controls, drawn on a 24 by 24 grid. */
const ICONS = {
  previous: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", play: "M8 5l11 7-11 7z", pause: "M8 5v14M16 5v14", overview: "M4 5h6v6H4zM14 5h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  laser: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21", pen: "M4 20l1-4L16.5 4.5l3 3L8 19z", erase: "M8.5 19L4 14.5 14 4.5l6 6L11.5 19zM8.5 19H20",
  speaker: "M3 5h18v11H3zM8 20h8M12 16v4", fullscreen: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5", exit: "M6 6l12 12M18 6L6 18",
};
function icon(doc, name) {
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg"), path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const [key, value] of [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"]]) svg.setAttribute(key, value);
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

/** The keys both windows understand. Returns an action, or undefined when the key is not ours. */
function keyAction(event, buffer) {
  if (event.ctrlKey || event.altKey || event.metaKey) return undefined;
  const key = event.key;
  if (/^[0-9]$/.test(key)) return { type: "digit", digit: key };
  switch (key) {
    case "ArrowRight": case "ArrowDown": case "PageDown": return { type: "next" };
    case "ArrowLeft": case "ArrowUp": case "PageUp": return { type: "previous" };
    case " ": return { type: event.shiftKey ? "previous" : "next" };
    case "Enter": return buffer ? { type: "commit" } : { type: "next" };
    case "Backspace": return buffer ? { type: "erase" } : { type: "previous" };
    case "Home": return { type: "first" };
    case "End": return { type: "last" };
    case "Escape": return buffer ? { type: "cancel" } : { type: "exit" };
    case "n": case "N": return { type: "next" };
    case "p": case "P": return { type: "previous" };
    case "b": case "B": case ".": return { type: "blank", mode: "black" };
    case "w": case "W": case ",": return { type: "blank", mode: "white" };
    case "s": case "S": return { type: "speaker" };
    case "f": case "F": return { type: "fullscreen" };
    case "k": case "K": return { type: "playback" };
    case "v": case "V": return { type: "view" };
    case "o": case "O": return { type: "overview" };
    case "l": case "L": return { type: "tool", tool: "laser" };
    case "d": case "D": return { type: "tool", tool: "pen" };
    case "e": case "E": return { type: "erase-ink" };
    default: return undefined;
  }
}

/**
 * One window's view of the show. A surface owns its own position and blank state, draws it through a `view`, and keeps the
 * other windows of the deck in step over the channel; nothing else links the audience window and the speaker view.
 */
class Surface {
  constructor({ role, doc, win, store, cursor, session, view, channelName }) {
    Object.assign(this, { role, doc, win, store, cursor, session, view });
    this.blank = "none";
    // opf#1865: the label of the view a viewer switched to on this slide; undefined shows the first.
    this.shown = undefined;
    this.digits = "";
    this.id = newSurfaceId();
    // The revision of the state this window shows (-1: nothing has been agreed yet) and whether it still waits for an answer to its hello.
    this.rev = -1;
    this.joining = false;
    // The opener's channel class serves every window of the show: one realm, one origin, whatever the popup's origin says.
    this.sync = createSync({
      name: channelName, id: this.id, BroadcastChannelImpl: session.win.BroadcastChannel,
      onState: (state) => this.receive(state),
      onTool: (draw) => this.view.tools?.receive(draw),
      onHello: () => { for (const draw of this.view.tools?.snapshot() ?? []) this.sync.tool(draw); },
      getState: () => this.state(),
    });
    this.keydown = (event) => this.onKey(event);
    this.digitTimer = undefined;
  }

  // LH-99: the page of a slide the export continues travels with the slide, so every window shows the same step.
  state() { return { index: this.cursor.index, page: this.cursor.page, step: this.cursor.step, blank: this.blank, shown: this.shown, rev: this.rev }; }

  /** Say hello: the other windows of the show answer with where it is, and this window takes the first answer. */
  join() { this.joining = true; this.sync.hello(); }

  /** A state from another window: the newcomer takes the first answer; after that the newer revision wins. */
  receive(state) {
    const adopt = (this.joining && state.reply) || stateWins(state, { rev: this.rev, from: this.id });
    if (!adopt) return;
    this.joining = false;
    this.rev = Math.max(this.rev, state.rev);
    this.apply(state, { broadcast: false });
  }

  /**
   * The slides this window steps through while the slide at `index` shows. A hidden slide is reached only by a link to it, as in PowerPoint:
   * it stands in its place among the others while it shows, and leaves again with the next move.
   */
  include(index) {
    this.presented ??= this.cursor.sequence;
    const { cursor, presented, store } = this;
    const wanted = presented.includes(index) ? presented : [...presented, index].sort((a, b) => a - b);
    if (cursor.total === wanted.length && cursor.sequence.every((value, at) => value === wanted[at])) return;
    const { page, step } = cursor, at = wanted.indexOf(cursor.index);
    this.cursor = createCursor(wanted, at < 0 ? Math.max(0, wanted.findIndex((value) => value > cursor.index) - 1) : at, { pagesOf: (value) => store.pages(value), stepsOf: (value, at) => store.steps(value, at) });
    this.cursor.set(this.cursor.position, page, step);
  }
  /** Move to a state. `broadcast` is false for a state that came from another window. */
  apply({ index, page, step, blank, shown }, { broadcast = true } = {}) {
    const before = { index: this.cursor.index, page: this.cursor.page, step: this.cursor.step };
    if (index !== undefined && this.store.document.slides[index]) this.include(index);
    if (index !== undefined) this.cursor.gotoIndex(index, page ?? 0, step ?? 0);
    const moved = this.cursor.index !== before.index || this.cursor.page !== before.page;
    // opf#250: a click that shows, or takes back, a part of the slide that stays.
    const stepped = !moved && this.cursor.step !== before.step;
    const blankChanged = blank !== undefined && blank !== this.blank;
    if (blankChanged) this.blank = blank;
    // A move opens the slide on its first view, unless the window that moved says which one it shows.
    const wanted = index === undefined && !moved ? (shown ?? this.shown) : shown;
    const viewChanged = wanted !== this.shown && !(moved && wanted === undefined);
    this.shown = wanted;
    if (!moved && !stepped && !blankChanged && !viewChanged) return false;
    if (broadcast) { this.rev += 1; this.joining = false; }
    if (moved || stepped) this.setDigits("");
    const forward = moved && this.cursor.index > before.index;
    this.view.render(this, { moved, forward, viewChanged, stepped, shows: stepped && this.cursor.step > before.step });
    this.session.notify(this, { moved, stepped, blankChanged, viewChanged });
    if (broadcast) {
      this.sync.post(this.state());
      // Without BroadcastChannel the windows of one show still follow each other directly.
      if (!this.sync.active) for (const peer of this.session.surfaces) if (peer !== this) { peer.rev = this.rev; peer.apply(this.state(), { broadcast: false }); }
    }
    return true;
  }

  /** A slide by its sequence position, on its first page (or `page`), before its first click (or after `step` of them). */
  navigate(position, page = 0, step = 0) {
    const sequence = this.cursor.sequence;
    const target = Math.min(Math.max(position, 0), sequence.length - 1);
    if (target === this.cursor.position && page === this.cursor.page && Math.min(step, this.cursor.steps) === this.cursor.step) return false;
    return this.apply({ index: sequence[target], page, step });
  }
  /** One step: a part of the slide that waits for a click (opf#250), the next or previous page of a continued slide (LH-99), else the next or previous slide. */
  step(delta) { const target = this.cursor.peek(delta); return target ? this.apply({ index: target.index, page: target.page, step: target.step }) : false; }
  next() { return this.step(1); }
  previous() { return this.step(-1); }
  first() { return this.navigate(0); }
  last() { const position = this.cursor.total - 1; return this.navigate(position, this.store.pages(this.cursor.sequence[position]) - 1, Infinity); }
  goto(number) { return this.navigate(number - 1); }
  /** opf#1865: show the view with this label, or the next one. Returns whether the slide has another view to show. */
  setView(label) {
    const labels = this.store.views(this.cursor.index);
    if (labels.length < 2) return false;
    const next = label ?? labels[(labels.indexOf(this.shown ?? labels[0]) + 1) % labels.length];
    return labels.includes(next) && next !== (this.shown ?? labels[0]) ? this.apply({ shown: next }) : false;
  }
  /** What this window draws over the slide, for the others. */
  sendTool(draw) {
    if (this.sync.active) this.sync.tool(draw);
    else for (const peer of this.session.surfaces) if (peer !== this) peer.view.tools?.receive(draw);
  }
  setBlank(mode) { return this.apply({ blank: this.blank === mode ? "none" : mode }); }
  /**
   * FR-03: the slide a `slide:<id>` link names, on its first page. A hidden slide is not in the sequence the show plays (`includeHidden`
   * puts it there), so a link to one goes nowhere; an unknown id goes nowhere too. Returns whether the show moved.
   */
  gotoSlideId(id) {
    const index = slideIndexById(this.store.document, id);
    return index < 0 || index === undefined ? false : this.apply({ index, page: 0 });
  }

  setDigits(value) {
    this.digits = value;
    this.win.clearTimeout(this.digitTimer);
    if (value) this.digitTimer = this.win.setTimeout(() => { this.digits = ""; this.view.renderDigits?.(this); }, 3000);
    this.view.renderDigits?.(this);
  }

  /** A navigating key shows the slide again if the screen was blanked. */
  onKey(event) {
    if (event.defaultPrevented) return;
    const target = event.composedPath?.()[0] ?? event.target;
    if (target?.closest?.("input, textarea, select")) return;
    const action = keyAction(event, this.digits);
    if (!action) return;
    // The overview has the keys while it is open; Escape puts a tool away before it ends the show.
    if (this.view.onOverviewKey?.(event, action)) return;
    if (action.type === "exit" && this.view.tools?.busy) { event.preventDefault(); this.view.tools.set("none"); return; }
    // A focused button handles its own Enter and Space, and a focused link its own Enter (a slide link then jumps, in the click handler).
    if (action.type === "next" && (event.key === "Enter" || event.key === " ") && target?.localName === "button") return;
    if (action.type === "next" && event.key === "Enter" && linkAt(target)) return;
    event.preventDefault();
    switch (action.type) {
      case "digit": this.setDigits((this.digits + action.digit).slice(0, 4)); break;
      case "erase": this.setDigits(this.digits.slice(0, -1)); break;
      case "cancel": this.setDigits(""); break;
      case "commit": { const number = Number.parseInt(this.digits, 10); this.setDigits(""); if (number >= 1) this.goto(number); break; }
      case "blank": this.setBlank(action.mode); break;
      case "exit": this.session.exit(this); break;
      case "speaker": this.session.openPresenterView(); break;
      case "fullscreen": this.session.toggleFullscreen(); break;
      case "playback": this.session.togglePlayback(); break;
      case "view": this.setView(); break;
      case "overview": this.session.toggleOverview(); break;
      case "tool": this.view.tools?.set(action.tool); break;
      case "erase-ink": this.view.tools?.clear(); break;
      default:
        this.setDigits("");
        if (this.blank !== "none") this.apply({ blank: "none" });
        else if (action.type === "next") this.next();
        else if (action.type === "previous") this.previous();
        else if (action.type === "first") this.first();
        else if (action.type === "last") this.last();
    }
  }

  dispose() {
    this.win.clearTimeout(this.digitTimer);
    this.sync.close();
    this.view.dispose?.();
  }
}

// --- the audience view: the full-screen overlay ---------------------------------------------------------------------------

/**
 * `shell`: an element of the host page that is the dialog itself (the editor's presenter): the show is drawn straight into it, under the class
 * names in `names`, and the host keeps the focus, the full screen and the rest of its page. `text` replaces the words of the controls.
 */
/** The bytes of a 3D model a deck names: what the host's stills were drawn from, the deck's own data, or a file a page may load. */
async function modelBytes(source, store, prepared) {
  const own = prepared?.bytes(source);
  if (own) return own;
  if (/^data:/i.test(source)) return Uint8Array.from(atob(source.slice(source.indexOf(",") + 1)), (char) => char.charCodeAt(0));
  const url = store.address?.(source) ?? playableUrl(source, store.baseUrl);
  if (!url) return null;
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) throw new Error(`The file did not load (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

function mountAudience({ doc, win, container, session, embeds, models, prepared, shell, names = {}, text = {} }) {
  const el = makeElement(doc);
  const host = shell ?? doc.createElement("div");
  if (!shell) host.setAttribute("data-opf-player", "");
  const root = shell ?? host.attachShadow({ mode: "open" });
  if (shell) adoptShellStyles(win, doc, shell); else adoptStyles(win, doc, root, AUDIENCE_CSS);
  const focused = () => (shell ? shell.getRootNode() : root).activeElement;
  const parts = {};
  parts.frame = el("div", { class: "frame" });
  parts.slide = el("section", { role: "group", "aria-roledescription": "slide" });
  parts.slide.style.cssText = "position:absolute;inset:0";
  parts.frame.append(parts.slide);
  parts.message = el("div", { class: "msg", role: "status" }, "Loading slides…");
  parts.stage = el("div", { class: "stage" }, parts.frame);
  parts.blank = el("div", { class: "blank", "aria-hidden": "true" });
  parts.blank.hidden = true;
  const control = (name, label, extra = {}) => el("button", { type: "button", "aria-label": label, title: label, ...extra }, icon(doc, name));
  parts.prev = control("previous", "Previous slide");
  parts.next = control("next", "Next slide");
  parts.overviewButton = control("overview", "All slides (O)");
  parts.laser = control("laser", "Laser pointer (L)", { "aria-pressed": "false", class: "wide" });
  parts.pen = control("pen", "Pen (D)", { "aria-pressed": "false", class: "wide" });
  parts.erase = control("erase", "Erase drawing (E)", { class: "wide" });
  parts.erase.hidden = true;
  parts.fullscreen = control("fullscreen", "Full screen (F)", { class: "wide" });
  parts.counterText = el("span", { "aria-hidden": "true" });
  parts.counter = el("span", { class: "counter" }, parts.counterText);
  parts.speaker = control("speaker", "Open speaker view (S)", { class: "wide" });
  parts.exit = control("exit", "Exit slideshow (Escape)");
  parts.playback = control("pause", "Pause (K)");
  parts.playback.hidden = true;
  parts.views = el("div", { class: "views", role: "group", "aria-label": "Views" });
  parts.views.hidden = true;
  parts.hud = el("div", { class: "hud", role: "group", "aria-label": "Slideshow controls" }, parts.prev, parts.counter, parts.next, parts.playback, parts.views, el("span", { class: "rule wide" }), parts.overviewButton, parts.laser, parts.pen, parts.erase, parts.speaker, parts.fullscreen, parts.exit);
  // The time left on a slide that moves on by itself.
  parts.time = el("span", { class: "time", "aria-hidden": "true" });
  parts.time.hidden = true;
  parts.hud.append(parts.time);
  parts.grid = el("div", { class: "grid" });
  parts.overviewClose = el("button", { type: "button", class: "close", "aria-label": "Close all slides" }, icon(doc, "exit"));
  parts.overview = el("div", { class: "overview", role: "group", "aria-label": "All slides" }, el("header", {}, el("h2", {}, "All slides"), parts.overviewClose), parts.grid);
  parts.overview.hidden = true;
  parts.goto = el("div", { class: "goto", role: "status" });
  parts.goto.hidden = true;
  parts.live = el("div", { class: "sr-only", role: "status", "aria-live": "polite", "aria-atomic": "true" });
  parts.root = el("div", { class: "player", role: "dialog", "aria-modal": "true", "aria-label": "Slideshow", tabindex: "-1" }, parts.stage, parts.blank, parts.message, parts.hud, parts.goto, parts.overview, parts.live);
  if (shell) {
    for (const name of ["role", "aria-modal", "aria-label", "tabindex"]) parts.root.removeAttribute(name);
    parts.root.classList.add("inside");
    for (const [part, name] of Object.entries(names)) parts[part].classList.add(name);
    if (text.exit) { parts.exit.setAttribute("aria-label", text.exit); parts.exit.title = text.exitTitle ?? text.exit; }
  }
  root.append(parts.root);
  const dialog = shell ?? parts.root;

  const clock = createSlideClock({ now: () => win.performance.now(), setTimeout: win.setTimeout.bind(win), clearTimeout: win.clearTimeout.bind(win) });
  const reduced = () => win.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  let motion, drawnKey, thumbs, arriving;
  const tools = mountSlideTools({ host: parts.frame, document: doc, send: (draw) => view.surface?.sendTool(draw), onchange: (tool) => { parts.laser.setAttribute("aria-pressed", String(tool === "laser")); parts.pen.setAttribute("aria-pressed", String(tool === "pen")); parts.erase.hidden = !tools?.drawn; } });
  const settle = () => { motion?.finish(); motion = undefined; arriving?.finish(); arriving = undefined; };
  const view = {
    clock, tools, clips: undefined, paused: false,
    host, parts, surface: undefined, idleTimer: undefined, start: undefined, previouslyInert: [], drawn: false, returnFocus: undefined,
    setName(name) { parts.root.setAttribute("aria-label", `Slideshow: ${name}`); },
    failed(message) { parts.message.setAttribute("role", "alert"); parts.message.hidden = false; parts.message.textContent = message; },
    render(surface, change = {}) {
      const { cursor, store } = surface;
      const info = store.info(cursor.index);
      const key = `${cursor.index}:${cursor.page}:${surface.shown ?? ""}`;
      // A blank screen covers the slide and stops what plays on it; the slide itself stays as it is.
      if (key === drawnKey && !change.redraw) { if (change.stepped) view.reveal(surface, change.shows); view.cover(surface); return; }
      let svg;
      try { svg = store.svg(cursor.index, cursor.page, surface.shown); } catch (error) { settle(); view.live?.destroy(); view.clips?.destroy(); view.clips = undefined; view.stage?.clear(); clock.stop(); parts.slide.replaceChildren(); drawnKey = undefined; view.failed(error.message); return; }
      parts.message.hidden = true;
      settle();
      // A 3D model that the next slide shows too stays on stage; another one leaves with its slide, as a picture.
      const transition = change.moved && change.forward && drawnKey !== undefined && surface.blank === "none" && !reduced() && cursor.page === 0 ? store.transition(cursor.index) : undefined, moves = transition !== undefined && transition.type !== "none";
      const carried = view.stage?.carries(svg) === true;
      const leaving = drawnKey === undefined ? [] : [parts.slide.firstElementChild, view.clips?.freeze(), carried ? undefined : view.stage?.freeze()].filter(Boolean);
      drawnKey = key;
      tools.show(key);
      parts.erase.hidden = !tools.drawn;
      view.live?.destroy();
      view.clips?.destroy();
      clock.stop();
      if (!carried) view.stage?.clear();
      const { width, height } = drawInto(parts.slide, svg, doc);
      view.afterClip = undefined;
      if (change.moved && view.paused) { view.paused = false; view.holds.delete("paused"); clock.release("paused"); }
      showSteps(parts.slide, revealSteps(svg), cursor.step);
      view.steps = revealSteps(svg);
      if (carried || !moves) view.showModels();
      view.clips = mountLiveClips({
        host: parts.slide, svg: parts.slide.firstElementChild, baseUrl: store.baseUrl, ...(store.address ? { resolve: store.address } : {}), document: doc, autoplay: false,
        onstate: () => view.showPlayback(), onend: (clip) => view.clipEnded(clip), onerror: (clip, message) => session.report("clip-failed", message, clip.path),
      });
      // FR-08: the pages the host allows (the `embeds` option) are shown live over their static form; none by default.
      view.live = mountLiveEmbeds({ host: parts.slide, svg: parts.slide.firstElementChild, embeds, document: doc });
      parts.frame.style.setProperty("--ratio", `${width} / ${height}`);
      parts.frame.style.setProperty("--ratio-n", String(width / height));
      const label = text.position?.(cursor.number, cursor.total, cursor.page + 1, cursor.pages) ?? slideLabel(info, cursor.number, cursor.total, cursor.page + 1, cursor.pages);
      parts.slide.setAttribute("aria-label", label);
      parts.counterText.textContent = counterText(cursor.number, cursor.total, cursor.page + 1, cursor.pages);
      view.showEnds(cursor);
      const labels = store.views(cursor.index), shown = surface.shown ?? labels[0];
      parts.views.hidden = labels.length < 2;
      // The switch keeps its buttons while the slide stays, so the pressed one keeps focus.
      if (parts.views.dataset.slide !== String(cursor.index)) {
        parts.views.dataset.slide = String(cursor.index);
        parts.views.replaceChildren(...(labels.length < 2 ? [] : labels.map((name) => { const button = el("button", { type: "button" }, name); button.addEventListener("click", () => view.surface?.setView(name)); return button; })));
      }
      [...parts.views.children].forEach((button, index) => button.setAttribute("aria-pressed", String(labels[index] === shown)));
      if (view.drawn || shell) parts.live.textContent = change.viewChanged && !change.moved ? `${shown} view` : label;
      view.drawn = true;
      view.cover(surface);
      // Pages of one continued slide follow each other with a cut.
      if (moves && leaving.length) view.arrive(transition, leaving, () => view.begin(surface));
      else view.begin(surface);
      this.renderDigits(surface);
      // The slides on both sides are drawn ahead, so a move shows at once.
      win.setTimeout(() => {
        if (session.closed || drawnKey !== key || surface.store !== store) return;
        for (const near of [cursor.peek(1), cursor.peek(-1)]) if (near) try { store.svg(near.index, near.page); } catch { /* shown (and reported) when reached */ }
      }, 20);
    },
    /** Bring the slide's 3D models to life over their pictures. The host's module (the `models` option) loads for the first of them. */
    showModels() {
      const svg = parts.slide.firstElementChild;
      if (!models || view.gone || !svg?.querySelector("[data-opf-model]")) return;
      if (view.stage) { view.stage.show(svg, parts.slide); return; }
      view.bringing ??= Promise.resolve(models()).then(({ createModelStage }) => {
        if (view.gone) return;
        view.stage = createModelStage({ document: doc, read: (source) => modelBytes(source, view.surface.store, prepared?.()), file: (source) => prepared?.()?.file(source), reduced, onerror: (path, message) => session.report("model-failed", message, path) });
        view.stage.hold(view.holds.size > 0);
        view.showModels();
      }).catch((error) => session.report("model-failed", `The 3D models are shown as pictures: ${error?.message ?? error}`));
    },
    showEnds(cursor) {
      parts.prev.setAttribute("aria-disabled", String(cursor.atStart));
      parts.next.setAttribute("aria-disabled", String(cursor.atEnd));
    },
    /** opf#250: a click on the slide that stays: what comes with it, or its going away again. A clip that arrives starts, and the clock counts the next step. */
    reveal(surface, shows) {
      const { cursor } = surface, before = new Set(view.clips?.clips.filter((entry) => shownNow(entry.area)));
      settle();
      arriving = showSteps(parts.slide, view.steps, cursor.step, { animate: shows && !reduced() && surface.blank === "none", rtl: rtl(surface) });
      if (shows) parts.live.textContent = wordsOf(arriving.parts);
      view.clips?.place();
      view.live?.place?.();
      view.stage?.step();
      for (const entry of view.clips?.clips ?? []) {
        const now = shownNow(entry.area);
        if (!now && entry.playing) entry.pause();
        else if (now && !before.has(entry) && !reduced() && entry.clip.play !== "click") entry.play();
      }
      if (view.holds.size) view.clips?.pause();
      view.showEnds(cursor);
      view.afterClip = undefined;
      clock.stop();
      view.schedule(surface, reduced());
      view.showPlayback();
    },
    /** Show or remove the blank screen; under one, clips and the slide's clock wait. */
    cover(surface) {
      const blank = surface.blank !== "none", was = !parts.blank.hidden;
      parts.blank.hidden = !blank;
      parts.blank.className = `blank ${surface.blank === "white" ? "white" : "black"}`;
      if (blank) parts.live.textContent = `${surface.blank === "white" ? "White" : "Black"} screen`;
      else if (was) parts.live.textContent = parts.slide.getAttribute("aria-label");
      view.hold("blank", blank);
    },
    /** Stop, or let go on, everything that runs on the slide, for one reason among several. */
    hold(reason, held) {
      if (held) { if (!view.holds.size) { view.clips?.pause(); view.stage?.hold(true); } view.holds.add(reason); clock.hold(reason); }
      else if (view.holds.delete(reason)) { clock.release(reason); if (!view.holds.size) { view.clips?.resume(); view.stage?.hold(false); } }
    },
    holds: new Set(),
    /** The slide arrives over the one that leaves; its clips and clock start when it is there. */
    arrive({ type, duration }, leaving, done) {
      const old = el("div", { class: "leaving", "aria-hidden": "true" });
      old.append(...leaving);
      const side = rtl(view.surface) ? -1 : 1, timing = { duration: duration * 1000, easing: "ease-in-out", fill: "both" };
      // A cover and a push come in over or beside the old slide; the others draw the new slide on top of it.
      parts.frame.insertBefore(old, parts.slide);
      // A morph moves the parts both slides show; the slide itself stands still.
      const glide = type === "morph" ? playMorph(morphPlan(old.querySelector("svg"), parts.slide.querySelector("svg")), timing) : [];
      const enter = { morph: [{ opacity: 1 }, { opacity: 1 }], fade: [{ opacity: 0 }, { opacity: 1 }], wipe: [{ clipPath: side > 0 ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)" }, { clipPath: "inset(0)" }], push: [{ transform: `translateX(${100 * side}%)` }, { transform: "none" }], cover: [{ transform: `translateX(${100 * side}%)` }, { transform: "none" }] }[type];
      const animations = [parts.slide.animate(enter, timing), ...glide];
      if (type === "push") animations.push(old.animate([{ transform: "none" }, { transform: `translateX(${-100 * side}%)` }], timing));
      parts.frame.style.overflow = "hidden";
      let ended = false;
      const finish = () => { if (ended) return; ended = true; for (const animation of animations) animation.cancel(); old.remove(); parts.frame.style.overflow = ""; };
      motion = { finish };
      animations[0].finished.then(() => { if (ended) return; finish(); motion = undefined; done(); }, () => {});
    },
    /** Start the slide: its clips that play by themselves, and its clock. */
    begin(surface) {
      const still = reduced();
      view.showModels();
      if (!still) for (const entry of view.clips.clips) if (entry.clip.play !== "click" && shownNow(entry.area)) entry.play();
      if (view.holds.size) view.clips.pause();
      view.schedule(surface, still);
      view.showPlayback();
    },
    /**
     * `design.advance`: a slide that moves on by time counts its `after` and `hold`, split evenly between the pages it continues on, as
     * the recorded timeline does. One that waits for its clip moves on when the clip ends. A viewer who switched the view is exploring:
     * the slide then waits for them, as does one whose clip does not load. The steps of a page (opf#250) share its time evenly; those that
     * come before the clip the slide waits for take none, so the clip plays whole.
     */
    schedule(surface, still) {
      const { on, after, hold } = surface.store.advance(surface.cursor.index);
      if (on === "click" || after === undefined || surface.shown !== undefined || !surface.cursor.peek(1)) return;
      const step = () => { if (!surface.next()) view.showPlayback(); };
      const { pages, steps, step: taken } = surface.cursor;
      if (typeof after === "number") { clock.start(((after + hold) * 1000) / pages / (steps + 1), step); return; }
      const first = view.clips.clips[0];
      if (!first) return;
      if (taken < steps && !shownNow(first.area)) { clock.start(0, step); return; }
      if (taken < steps || (still && steps)) {
        // Each state from the clip on lasts as long as the next.
        const before = clipStep(view.steps, first.area);
        const share = () => clock.start(clipLength(first.clip, first.video.duration) / (steps - before + 1) + (taken < steps ? 0 : hold * 1000), step);
        if (first.video.readyState >= 1) share();
        else first.video.addEventListener("loadedmetadata", () => { if (view.clips?.clips[0] === first && surface.cursor.step === taken && !clock.active) { share(); view.showPlayback(); } }, { once: true });
        return;
      }
      if (first.ended) { clock.start(hold * 1000, step); return; }
      view.afterClip = { entry: first, hold: hold * 1000, step };
      // Reduced motion keeps the schedule without the movement: the clip's length is counted instead of played.
      if (still) {
        const count = () => { if (view.afterClip?.entry === first && Number.isFinite(first.video.duration)) { view.afterClip = undefined; clock.start(clipLength(first.clip, first.video.duration) + hold * 1000, step); view.showPlayback(); } };
        if (first.video.readyState >= 1) count(); else first.video.addEventListener("loadedmetadata", count, { once: true });
      }
    },
    clipEnded(entry) {
      const waiting = view.afterClip;
      if (waiting?.entry !== entry) return;
      view.afterClip = undefined;
      clock.start(waiting.hold, waiting.step);
    },
    /** The Pause button shows while something runs, or is paused, on the slide. */
    showPlayback() {
      const running = view.clips?.playing || clock.active;
      parts.playback.hidden = !running && !view.paused;
      const label = `${view.paused ? "Play" : "Pause"} (K)`;
      if (parts.playback.getAttribute("aria-label") !== label) { parts.playback.replaceChildren(icon(doc, view.paused ? "play" : "pause")); parts.playback.setAttribute("aria-label", label); parts.playback.title = label; }
      parts.time.hidden = !clock.active;
      win.cancelAnimationFrame(view.timeFrame);
      const advance = () => { parts.time.style.setProperty("--done", String(clock.progress)); if (clock.running && !parts.root.classList.contains("idle")) view.timeFrame = win.requestAnimationFrame(advance); };
      if (clock.active) advance();
    },
    togglePlayback() {
      if (view.paused) { view.paused = false; view.hold("paused", false); }
      else if (view.clips?.playing || clock.active) { view.paused = true; view.hold("paused", true); }
      else if (!view.clips?.toggle()) return false;
      view.showPlayback();
      return true;
    },
    /** All slides at a glance; the show waits while they are open. */
    toggleOverview(open = parts.overview.hidden) {
      if (open === !parts.overview.hidden) return;
      parts.overview.hidden = !open;
      parts.stage.inert = open; parts.hud.inert = open;
      view.hold("overview", open);
      if (!open) { thumbs?.disconnect(); thumbs = undefined; dialog.focus({ preventScroll: true }); view.wake(); return; }
      const { cursor, store } = view.surface;
      // A slide is drawn when it comes into sight, so a long deck opens at once.
      thumbs = new win.IntersectionObserver((entries) => { for (const entry of entries) if (entry.isIntersecting) { thumbs?.unobserve(entry.target); try { drawInto(entry.target, store.svg(Number(entry.target.dataset.index), 0), doc, { aria: "hidden" }); } catch { /* the name stays */ } } }, { root: parts.grid, rootMargin: "200px" });
      parts.grid.replaceChildren(...cursor.sequence.map((index, position) => {
        const thumb = el("span", { class: "thumb", "data-index": String(index) }), info = store.info(index);
        const button = el("button", { type: "button", "aria-label": slideLabel(info, position + 1, cursor.total), "aria-current": index === cursor.index ? "true" : undefined }, thumb, el("span", { class: "name" }, `${position + 1}  ${info.title ?? ""}`));
        button.addEventListener("click", () => { view.toggleOverview(false); view.surface.goto(position + 1); });
        thumbs.observe(thumb);
        return button;
      }));
      const current = parts.grid.querySelector("[aria-current]");
      current?.scrollIntoView({ block: "center" });
      current?.focus({ preventScroll: true });
    },
    redrawThumbs(url) {
      for (const thumb of parts.grid.querySelectorAll(".thumb")) if ([...thumb.querySelectorAll("image")].some((image) => image.getAttribute("href") === url)) drawInto(thumb, view.surface.store.svg(Number(thumb.dataset.index), 0), doc, { aria: "hidden" });
    },
    onOverviewKey(event, action) {
      if (parts.overview.hidden) return false;
      const buttons = [...parts.grid.children], at = buttons.indexOf(focused());
      if (action.type === "overview" || action.type === "exit") { event.preventDefault(); view.toggleOverview(false); return true; }
      if (event.key === "Enter" || event.key === " ") return true; // the focused slide's own click opens it
      const columns = Math.max(1, buttons.filter((button) => button.offsetTop === buttons[0]?.offsetTop).length);
      const target = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + columns, ArrowUp: at - columns, Home: 0, End: buttons.length - 1 }[event.key];
      if (target !== undefined) { event.preventDefault(); buttons[Math.min(buttons.length - 1, Math.max(0, target))]?.focus(); }
      return true;
    },
    renderDigits(surface) {
      parts.goto.hidden = !surface.digits;
      parts.goto.textContent = surface.digits ? `Go to slide ${surface.digits}` : "";
    },
    wake() {
      parts.root.classList.remove("idle");
      if (shell) shell.dataset.chrome = "visible";
      win.clearTimeout(view.idleTimer);
      if (clock.running) view.showPlayback();
      view.idleTimer = win.setTimeout(() => { parts.root.classList.add("idle"); if (shell) shell.dataset.chrome = "hidden"; }, 2500);
    },
    attach(returnFocus) {
      view.returnFocus = returnFocus;
      container.append(host);
      // The rest of the page is inert (not focusable, not announced) while the dialog is open.
      let node = host;
      while (node && node !== doc.documentElement) {
        for (const sibling of Array.from(node.parentElement?.children ?? [])) {
          if (sibling !== node && !sibling.inert && sibling.localName !== "script" && sibling.localName !== "style") { sibling.inert = true; view.previouslyInert.push(sibling); }
        }
        node = node.parentElement;
      }
      dialog.focus({ preventScroll: true });
      view.wake();
    },
    dispose() {
      win.clearTimeout(view.idleTimer);
      doc.removeEventListener("visibilitychange", onVisibility);
      settle();
      clock.stop();
      win.cancelAnimationFrame(view.timeFrame);
      thumbs?.disconnect();
      tools.destroy();
      view.gone = true;
      view.stage?.destroy();
      view.live?.destroy();
      view.clips?.destroy();
      for (const node of view.previouslyInert) node.inert = false;
      view.previouslyInert = [];
      if (shell) { root.removeEventListener("error", onImageError, true); shell.removeEventListener("keydown", onTab); parts.root.remove(); } else host.remove();
      const target = view.returnFocus;
      if (target && target.isConnected) target.focus?.({ preventScroll: true });
    },
  };

  const shownNow = (area) => area.getClientRects().length > 0;
  const rtl = (surface) => /^(?:ar|he|iw|fa|ur|ps|sd|ug|yi|dv|ckb)(?:-|$)/i.test(String(surface?.store.document.language ?? ""));
  // A page in the background shows nobody the slide, so it does not move on by itself.
  const onVisibility = () => view.hold("hidden", doc.visibilityState === "hidden");
  doc.addEventListener("visibilitychange", onVisibility);
  // A picture whose address does not load is drawn as the placeholder.
  const onImageError = (event) => {
    if (event.target?.localName !== "image" || !view.surface) return;
    const url = event.target.getAttribute("href");
    if (view.surface.store.fail(url)) { session.report("asset-failed", `The picture at ${url} could not be loaded.`); view.render(view.surface, { redraw: true }); view.redrawThumbs(url); }
  };
  root.addEventListener("error", onImageError, true);
  parts.playback.addEventListener("click", () => view.togglePlayback());
  parts.overviewButton.addEventListener("click", () => view.toggleOverview(true));
  parts.overviewClose.addEventListener("click", () => view.toggleOverview(false));
  parts.laser.addEventListener("click", () => tools.set("laser"));
  parts.pen.addEventListener("click", () => tools.set("pen"));
  parts.erase.addEventListener("click", () => { tools.clear(); parts.pen.focus(); });
  parts.fullscreen.addEventListener("click", () => session.toggleFullscreen());
  parts.prev.addEventListener("click", () => view.surface?.previous());
  parts.next.addEventListener("click", () => view.surface?.next());
  parts.speaker.addEventListener("click", () => session.openPresenterView());
  parts.exit.addEventListener("click", () => session.close());
  parts.root.addEventListener("pointermove", () => view.wake());
  // Touch and pen: a swipe and a tap are both read when the finger lifts, because a busy browser can leave out the click it adds after a touch.
  // When that click does come it must not act again, on this slide or on what the next one has under the finger.
  let guardUntil = 0;
  const guard = () => { guardUntil = win.performance.now() + CLICK_GUARD_MS; }; // after the move: drawing a slide takes time too
  parts.root.addEventListener("pointerdown", (event) => {
    guardUntil = 0;
    view.start = tools.busy || !parts.overview.hidden ? undefined : { x: event.clientX, y: event.clientY, id: event.pointerId, at: win.performance.now() };
    view.wake();
  });
  parts.root.addEventListener("pointercancel", () => { view.start = undefined; });
  parts.root.addEventListener("pointerup", (event) => {
    const start = view.start; view.start = undefined;
    if (!start || start.id !== event.pointerId || !view.surface) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) >= Math.abs(dy) * 1.5) { if (dx < 0) view.surface.next(); else view.surface.previous(); guard(); }
    else if (event.pointerType !== "mouse" && Math.max(Math.abs(dx), Math.abs(dy)) <= TAP_SLOP && win.performance.now() - start.at <= TAP_MAX_MS && onSlide(event) && !linkUnder(event)) { press(event); guard(); }
  });
  parts.root.addEventListener("click", (event) => { if (win.performance.now() < guardUntil) { guardUntil = 0; event.preventDefault(); event.stopPropagation(); } }, true);
  parts.root.addEventListener("click", (event) => {
    if (!onSlide(event)) return;
    // FR-03: a slide link jumps to its slide; any other link is the browser's and does not move the show.
    const hit = linkUnder(event);
    if (hit) { if (hit.slide) { event.preventDefault(); view.surface.gotoSlideId(hit.slide); } return; }
    press(event);
  });
  // Keep Tab inside the dialog.
  dialog.addEventListener("keydown", onTab);
  return view;
  function onSlide(event) { return view.surface && !tools.busy && !event.composedPath().includes(parts.hud) && !event.composedPath().includes(parts.overview); }
  function linkUnder(event) { return view.surface.blank === "none" ? linkAt(event.composedPath()[0] ?? event.target) : undefined; }
  function press(event) {
    if (view.surface.blank !== "none") { view.surface.apply({ blank: "none" }); return; }
    const box = parts.root.getBoundingClientRect();
    if (event.clientX - box.left < box.width / 3) view.surface.previous(); else view.surface.next();
  }
  function onTab(event) {
    if (event.key !== "Tab") return;
    const buttons = [...parts.root.querySelectorAll("button")].filter((button) => (button.checkVisibility?.() ?? button.offsetParent !== null) && !button.closest("[inert]"));
    const at = buttons.indexOf(focused());
    if (event.shiftKey && at <= 0) { event.preventDefault(); buttons[buttons.length - 1].focus(); }
    else if (!event.shiftKey && at === buttons.length - 1) { event.preventDefault(); buttons[0].focus(); }
  }
}

// --- the speaker view ------------------------------------------------------------------------------------------------

/**
 * The speaker view's DOM. `target` is where it goes (a popup's body, or a shadow root) and `styleTarget` takes its styles;
 * `setTitle` names a popup window. Text from the deck (notes, section) is only ever set as text.
 */
function mountPresenter({ doc, win, name, session, now, duration, parent, target, styleTarget, setTitle }) {
  const el = makeElement(doc);
  if (setTitle) { doc.title = `Speaker view: ${name}`; doc.documentElement.lang = parent.documentElement.lang || "en"; }
  const parts = {};
  parts.position = el("span", { class: "big" });
  parts.section = el("span", { class: "muted" });
  parts.timer = el("span", { class: "big", role: "timer", "aria-label": "Elapsed time" });
  parts.target = el("span", { class: "muted" });
  parts.toggle = el("button", { type: "button" }, "Pause");
  parts.reset = el("button", { type: "button" }, "Reset timer");
  parts.clock = el("span", { class: "big", "aria-label": "Time of day" });
  parts.header = el("header", {}, parts.position, parts.section, el("span", { class: "grow" }), parts.timer, parts.target, parts.toggle, parts.reset, parts.clock);
  parts.currentBox = el("div", { class: "slidebox" });
  parts.currentSlide = el("div", { role: "group", "aria-roledescription": "slide" });
  parts.currentSlide.style.cssText = "position:absolute;inset:0";
  parts.currentBox.append(parts.currentSlide);
  parts.nextBox = el("div", { class: "slidebox" });
  parts.nextSlide = el("div", { "aria-hidden": "true" });
  parts.nextSlide.style.cssText = "position:absolute;inset:0";
  parts.end = el("div", { class: "end" }, "End of slideshow");
  parts.nextBox.append(parts.nextSlide, parts.end);
  parts.notes = el("div", { class: "notes", tabindex: "0", role: "region", "aria-label": "Speaker notes" });
  parts.left = el("div", { class: "col" }, el("div", {}, el("h2", {}, "Current slide"), parts.currentBox));
  parts.right = el("div", { class: "col" }, el("div", {}, el("h2", {}, "Next slide"), parts.nextBox), el("h2", {}, "Notes"), parts.notes);
  parts.main = el("main", {}, parts.left, parts.right);
  parts.prev = el("button", { type: "button" }, "◀ Previous");
  parts.next = el("button", { type: "button" }, "Next ▶");
  parts.black = el("button", { type: "button", "aria-pressed": "false", title: "Black screen (B)" }, "Black screen");
  parts.white = el("button", { type: "button", "aria-pressed": "false", title: "White screen (W)" }, "White screen");
  parts.laser = el("button", { type: "button", "aria-pressed": "false", title: "Laser pointer (L)" }, "Laser pointer");
  parts.pen = el("button", { type: "button", "aria-pressed": "false", title: "Pen (D)" }, "Pen");
  parts.erase = el("button", { type: "button", title: "Erase drawing (E)" }, "Erase");
  parts.smaller = el("button", { type: "button", "aria-label": "Smaller notes text" }, "A−");
  parts.larger = el("button", { type: "button", "aria-label": "Larger notes text" }, "A+");
  parts.goto = el("span", { class: "muted", role: "status" });
  parts.live = el("div", { class: "sr-only", role: "status", "aria-live": "polite", "aria-atomic": "true" });
  parts.grow = el("span", { class: "grow" });
  parts.footer = el("footer", {}, parts.prev, parts.next, parts.black, parts.white, parts.laser, parts.pen, parts.erase, parts.grow, parts.goto, parts.smaller, parts.larger);
  parts.heading = el("h1", { class: "sr-only" }, `Speaker view: ${name}`);
  parts.header.prepend(parts.heading);
  parts.root = el("div", { class: "pv" }, parts.header, parts.main, parts.footer, parts.live);
  target.replaceChildren(parts.root);
  adoptStyles(win, doc, styleTarget.getRootNode?.() ?? styleTarget, PRESENTER_CSS);

  const timer = createTimer(now);
  timer.start();
  const targetMs = Number.isFinite(duration) && duration > 0 ? duration * 60000 : undefined;
  const clockFormat = (() => { try { return new win.Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }); } catch { return undefined; } })();
  let fontSize = 20;
  const synced = new WeakSet();
  // Pointing and drawing on the current slide here shows on the audience's.
  const tools = mountSlideTools({ host: parts.currentBox, document: doc, send: (draw) => view.surface?.sendTool(draw), onchange: (tool) => { parts.laser.setAttribute("aria-pressed", String(tool === "laser")); parts.pen.setAttribute("aria-pressed", String(tool === "pen")); } });
  const view = {
    parts, tools, surface: undefined, drawn: false, interval: undefined, timer,
    // Fonts live in the document that loaded them; the speaker view's own document gets the same faces.
    syncFonts() {
      if (doc === parent) return;
      try { for (const face of parent.fonts) if (!synced.has(face)) { synced.add(face); doc.fonts.add(face); } } catch { /* the notes still read; slides draw with the next best font */ }
    },
    render(surface, change = {}) {
      view.syncFonts();
      const { cursor, store } = surface;
      const info = store.info(cursor.index);
      let svg;
      try { svg = store.svg(cursor.index, cursor.page, surface.shown); } catch (error) { parts.currentSlide.textContent = error.message; return; }
      const { width, height } = drawInto(parts.currentSlide, svg, doc);
      showSteps(parts.currentSlide, revealSteps(svg), cursor.step);
      tools.show(`${cursor.index}:${cursor.page}:${surface.shown ?? ""}`);
      parts.root.style.setProperty("--ratio", `${width} / ${height}`);
      const label = slideLabel(info, cursor.number, cursor.total, cursor.page + 1, cursor.pages);
      parts.currentSlide.setAttribute("aria-label", label);
      parts.position.textContent = `Slide ${cursor.number} of ${cursor.total}${cursor.pages > 1 ? `, page ${cursor.page + 1} of ${cursor.pages}` : ""}${cursor.steps ? `, click ${cursor.step} of ${cursor.steps}` : ""}`;
      parts.section.textContent = info.section ? `Section: ${info.section}` : "";
      // The next step: this slide after the next click (opf#250), the next page of a continued slide (LH-99), else the next slide.
      const next = cursor.peek(1);
      parts.end.hidden = next !== undefined;
      if (next) { try { const coming = store.svg(next.index, next.page, next.index === cursor.index ? surface.shown : undefined); drawInto(parts.nextSlide, coming, doc, { aria: "hidden" }); showSteps(parts.nextSlide, revealSteps(coming), next.step ?? 0); } catch { parts.nextSlide.replaceChildren(); } }
      else parts.nextSlide.replaceChildren();
      // Plain text only: notes are never parsed as markup.
      parts.notes.textContent = info.notes || "No notes for this slide.";
      parts.notes.style.color = info.notes ? "" : "#aab2bd";
      parts.notes.scrollTop = 0;
      parts.prev.setAttribute("aria-disabled", String(cursor.atStart));
      parts.next.setAttribute("aria-disabled", String(cursor.atEnd));
      parts.black.setAttribute("aria-pressed", String(surface.blank === "black"));
      parts.white.setAttribute("aria-pressed", String(surface.blank === "white"));
      if (view.drawn && !change.stepped) parts.live.textContent = label;
      view.drawn = true;
      this.renderDigits(surface);
      view.tick();
    },
    renderDigits(surface) { parts.goto.textContent = surface.digits ? `Go to slide ${surface.digits}` : ""; },
    tick() {
      const elapsed = timer.elapsed();
      parts.timer.textContent = formatDuration(elapsed);
      parts.timer.classList.toggle("over", targetMs !== undefined && elapsed > targetMs);
      parts.target.textContent = targetMs !== undefined ? `of ${formatDuration(targetMs)}` : "";
      parts.toggle.textContent = timer.running ? "Pause" : "Resume";
      const date = new Date(now());
      parts.clock.textContent = clockFormat ? clockFormat.format(date) : date.toTimeString().slice(0, 5);
    },
    dispose() { win.clearInterval(view.interval); tools.destroy(); },
  };
  view.interval = win.setInterval(() => view.tick(), 1000);
  parts.prev.addEventListener("click", () => view.surface?.previous());
  parts.next.addEventListener("click", () => view.surface?.next());
  parts.black.addEventListener("click", () => view.surface?.setBlank("black"));
  parts.white.addEventListener("click", () => view.surface?.setBlank("white"));
  parts.laser.addEventListener("click", () => tools.set("laser"));
  parts.pen.addEventListener("click", () => tools.set("pen"));
  parts.erase.addEventListener("click", () => tools.clear());
  parts.toggle.addEventListener("click", () => { timer.toggle(); view.tick(); });
  parts.reset.addEventListener("click", () => { timer.reset(); view.tick(); });
  const resize = (delta) => { fontSize = Math.min(48, Math.max(12, fontSize + delta)); parts.notes.style.setProperty("--notes-size", `${fontSize}px`); };
  parts.smaller.addEventListener("click", () => resize(-2));
  parts.larger.addEventListener("click", () => resize(2));
  return view;
}

// --- the session -------------------------------------------------------------------------------------------------------

/**
 * A running slideshow. It is an EventTarget: `slidechange` (detail `{ slide, total, index, id, title, notes, section }`),
 * `blank` (`{ mode }`), `presenterview` (`{ open }`) and `close` (`{ slide, index }`). Slide and blank changes made in the
 * speaker view reach it too, so the page sees one stream of events.
 */
export class PlayerSession extends EventTarget {
  constructor({ doc, win, now, abort }) {
    super();
    Object.assign(this, { doc, win, now, abort });
    this.surfaces = new Set();
    this.closed = false;
    this.presenter = undefined;
    this.enteredFullscreen = false;
    this.primary = undefined;
    this.audienceHost = undefined;
    // Leaving full screen without a key of ours (Escape: the browser keeps that key to itself) ends the show. A window of our own
    // taking focus, the speaker view, also leaves full screen in some browsers; that must not end it.
    this.keepUntil = 0;
    this.onFullscreen = () => {
      if (!this.enteredFullscreen || this.doc.fullscreenElement) return;
      this.enteredFullscreen = false;
      if (this.win.performance.now() < this.keepUntil) return;
      this.close();
    };
    // Escape while the deck is still loading ends the show; once it plays the surface handles every key.
    this.onEarlyKey = (event) => { if (event.key === "Escape" && !this.primary) this.close(); };
    /** Settles when the first slide is drawn (or the start failed). */
    this.ready = new Promise((resolve, reject) => { this.markReady = resolve; this.markFailed = reject; });
    this.ready.catch(() => {});
  }

  /** The 1-based number of the showing slide, in the sequence that plays (hidden slides are not counted). */
  get slide() { return this.primary?.cursor.number ?? 0; }
  get total() { return this.primary?.cursor.total ?? 0; }
  /** LH-99: the 1-based page of the showing slide, and how many pages it draws on (2 or more for a slide the export continues). */
  get page() { return this.primary ? this.primary.cursor.page + 1 : 0; }
  get pages() { return this.primary?.cursor.pages ?? 0; }
  /** opf#250: the clicks taken on the showing slide, and how many it takes to show everything (0 on a slide without `reveal`). */
  get step() { return this.primary?.cursor.step ?? 0; }
  get steps() { return this.primary?.cursor.steps ?? 0; }
  /** `"none"`, `"black"` or `"white"`. */
  get blankMode() { return this.primary?.blank ?? "none"; }
  /** Whether the speaker view window is open. */
  get presenterViewOpen() { return Boolean(this.presenter && !this.presenter.win.closed); }

  next() { return this.primary?.next() ?? false; }
  previous() { return this.primary?.previous() ?? false; }
  first() { return this.primary?.first() ?? false; }
  last() { return this.primary?.last() ?? false; }
  /** Show the slide with this 1-based number (clamped). */
  goto(number) { return this.primary?.goto(number) ?? false; }
  /** Black or white screen; `"none"` shows the slide again. */
  blank(mode = "black") { return this.primary?.apply({ blank: mode }) ?? false; }

  /** The labels of the showing slide's views (opf#1865), and the one that is shown; an empty list on a slide without `views`. */
  get views() { return this.primary?.store.views(this.primary.cursor.index) ?? []; }
  get view() { return this.primary?.shown ?? this.views[0]; }
  /** Show the view with this label. */
  setView(label) { return this.primary?.setView(label) ?? false; }
  /** Pause, or go on with, the clips and the timer of the showing slide. */
  togglePlayback() { return this.primary?.view.togglePlayback?.() ?? false; }

  /** Show or leave the overview of all slides. */
  toggleOverview() { this.primary?.view.toggleOverview?.(); }

  report(code, message, path) { if (!this.closed) this.dispatchEvent(new CustomEvent("diagnostic", { detail: { code, message, ...(path ? { path } : {}) } })); }

  notify(surface, { moved, stepped, blankChanged, viewChanged }) {
    if (this.closed || surface !== this.primary) return;
    if (moved) {
      const info = surface.store.info(surface.cursor.index);
      this.dispatchEvent(new CustomEvent("slidechange", { detail: { slide: surface.cursor.number, total: surface.cursor.total, index: info.index, page: surface.cursor.page + 1, pages: surface.cursor.pages, id: info.id, title: info.title, notes: info.notes, section: info.section } }));
    }
    if (stepped) this.dispatchEvent(new CustomEvent("stepchange", { detail: { step: this.step, steps: this.steps } }));
    if (viewChanged) this.dispatchEvent(new CustomEvent("viewchange", { detail: { view: this.view } }));
    if (blankChanged) this.dispatchEvent(new CustomEvent("blank", { detail: { mode: surface.blank } }));
  }

  /** The Escape key in a window: the speaker view closes by itself; in the audience window it ends the show. */
  exit(surface) {
    if (surface.role === "presenter" && this.primary.role === "audience") this.closePresenterView();
    else this.close();
  }

  toggleFullscreen() {
    if (this.shell) { this.shell.onfullscreen?.(); return; }
    if (!this.audienceHost) return;
    // Leaving full screen with the key keeps the show running; leaving it any other way (Escape) ends it.
    if (this.doc.fullscreenElement) { this.enteredFullscreen = false; this.doc.exitFullscreen?.()?.catch?.(() => {}); }
    else this.requestFullscreen();
  }

  requestFullscreen() {
    try {
      const result = this.audienceHost?.requestFullscreen?.();
      if (result?.then) result.then(() => { this.enteredFullscreen = true; }, () => {});
    } catch { /* the overlay still fills the window */ }
  }

  /**
   * Open the speaker view in a second window: the current and next slide, the plain-text notes, a timer and the clock, kept
   * in step with the show over a BroadcastChannel. Call it from a user gesture (a key press or a click), or the browser
   * blocks the window. Returns the window, or `null` when it was blocked.
   */
  openPresenterView() {
    if (this.closed || !this.primary) return null;
    if (this.presenterViewOpen) { this.presenter.win.focus(); return this.presenter.win; }
    this.keepUntil = this.win.performance.now() + 3000;
    const win = this.win.open("", `opf-deck-speaker-${this.channelName || "show"}`, "popup,width=1180,height=760");
    if (!win) return null;
    const doc = win.document;
    doc.open(); doc.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>'); doc.close();
    const view = mountPresenter({ doc, win, name: this.name, session: this, now: this.now, duration: this.duration, parent: this.doc, target: doc.body, styleTarget: doc.head, setTitle: true });
    const store = this.primary.store;
    const cursor = createCursor(this.primary.cursor.sequence, this.primary.cursor.position, { pagesOf: (index) => store.pages(index), stepsOf: (index, at) => store.steps(index, at) });
    cursor.set(this.primary.cursor.position, this.primary.cursor.page, this.primary.cursor.step);
    const surface = new Surface({ role: "presenter", doc, win, store, cursor, session: this, view, channelName: this.channelName });
    view.surface = surface;
    surface.presented = this.primary.presented;
    surface.blank = this.primary.blank;
    surface.shown = this.primary.shown;
    for (const draw of this.primary.view.tools?.snapshot() ?? []) surface.view.tools?.receive(draw);
    this.surfaces.add(surface);
    this.presenter = surface;
    doc.addEventListener("keydown", surface.keydown, true);
    surface.rev = this.primary.rev;
    view.render(surface);
    surface.join();
    const close = () => { if (this.presenter === surface) this.closePresenterView(); };
    win.addEventListener("pagehide", close, { once: true });
    this.win.addEventListener("pagehide", close, { once: true });
    this.dispatchEvent(new CustomEvent("presenterview", { detail: { open: true } }));
    return win;
  }

  closePresenterView() {
    const surface = this.presenter;
    if (!surface) return;
    this.presenter = undefined;
    this.surfaces.delete(surface);
    surface.doc.removeEventListener("keydown", surface.keydown, true);
    surface.dispose();
    try { if (!surface.win.closed) surface.win.close(); } catch { /* already gone */ }
    if (!this.closed) this.dispatchEvent(new CustomEvent("presenterview", { detail: { open: false } }));
  }

  /** End the slideshow: leave full screen, close the speaker view, give focus back. Fires `close`. Safe to call twice. */
  close() {
    if (this.closed) return;
    const slide = this.slide, index = this.primary?.cursor.index, page = this.page;
    this.closePresenterView();
    this.closed = true;
    this.doc.removeEventListener("fullscreenchange", this.onFullscreen);
    this.doc.removeEventListener("keydown", this.onEarlyKey, true);
    this.markFailed?.(new DeckError("closed", "The slideshow was closed before it started."));
    for (const surface of this.surfaces) { surface.doc.removeEventListener("keydown", surface.keydown, true); surface.dispose(); }
    this.surfaces.clear();
    this.abort?.abort();
    if (this.doc.fullscreenElement && this.enteredFullscreen) this.doc.exitFullscreen?.()?.catch?.(() => {});
    this.dispatchEvent(new CustomEvent("close", { detail: { slide, index, page } }));
  }
}

// One slideshow per document: pressing a Present button twice shows the same show.
const shows = new WeakMap();

const isNodeLike = (value) => value && typeof value === "object" && typeof value.nodeType === "number";

const sourceUrl = (source, doc) => (typeof source === "string" && !/^\s*\{/.test(source) ? new URL(source, doc.baseURI).href : isNodeLike(source) && source.src ? new URL(source.src, doc.baseURI).href : doc.baseURI);

async function readSource(source, signal) {
  if (typeof source === "string") {
    if (/^\s*\{/.test(source)) return parseDeckDocument(source);
    const response = await fetch(source, { signal, credentials: "same-origin" });
    if (!response.ok) throw new DeckError("fetch-failed", `The deck could not be loaded (${response.status}).`);
    return parseDeckDocument(await response.text());
  }
  if (isNodeLike(source)) {
    if (!source.document) throw new DeckError("not-ready", "The <opf-deck> has no document yet.");
    return parseDeckDocument(source.document);
  }
  return parseDeckDocument(source);
}

/**
 * Start a slideshow. `source` is an OPF document (an object or JSON text), the URL of one, or an `<opf-deck>` element. The
 * player covers the page at once (and asks for full screen), then resolves with the running session when the first slide is
 * drawn. Call it from a click or key handler: full screen and the speaker view both need a user gesture.
 *
 * Options: `fonts` (the self-hosted font root URL, or a browser fonts handle from `loadFonts`), `renderOptions` (extra `toSvg` options),
 * `startSlide` (1-based), `includeHidden`, `fullscreen` (default true), `presenterView` (open the speaker view too),
 * `role: "presenter"` (this window is the speaker view: for a second tab or window of your page), `channel` (name, or `false`
 * for no sync), `container`, `signal`, `now` (an injectable clock), `models` (what shows 3D models live: `() => import("@openpresentation/opf-render/live-models")`; pictures by default) and `embeds` (FR-08: `(src) => boolean`, which embedded pages
 * are shown live; none by default).
 */
export async function present(source, options = {}) {
  const container = options.container ?? globalThis.document?.body;
  if (!container) throw new DeckError("no-dom", "present() needs a browser document.");
  const doc = container.ownerDocument, win = doc.defaultView;
  const role = options.role === "presenter" ? "presenter" : "audience";
  const abort = new AbortController();
  if (options.signal) options.signal.addEventListener("abort", () => abort.abort(), { once: true });
  const running = role === "audience" ? shows.get(doc) : undefined;
  if (running && !running.closed) { await running.ready; return running; }
  const session = new PlayerSession({ doc, win, now: options.now ?? (() => Date.now()), abort });
  if (role === "audience") { shows.set(doc, session); session.addEventListener("close", () => { if (shows.get(doc) === session) shows.delete(doc); }); }

  // Cover the page and ask for full screen before awaiting anything: the click that called us must still count.
  let view, prepared;
  if (role === "audience") {
    view = mountAudience({ doc, win, container, session, embeds: options.embeds, models: options.models, prepared: () => prepared });
    session.audienceHost = view.host;
    view.attach(options.returnFocus ?? doc.activeElement);
    if (options.fullscreen !== false) session.requestFullscreen();
  }
  doc.addEventListener("keydown", session.onEarlyKey, true);
  doc.addEventListener("fullscreenchange", session.onFullscreen);
  const fail = (error) => { doc.removeEventListener("keydown", session.onEarlyKey, true); doc.removeEventListener("fullscreenchange", session.onFullscreen); session.markFailed(error); session.closed = true; if (shows.get(doc) === session) shows.delete(doc); session.abort.abort(); view?.dispose(); if (doc.fullscreenElement) doc.exitFullscreen?.()?.catch?.(() => {}); throw error; };

  let deck, store;
  try {
    deck = await readSource(source, abort.signal);
    const sequence = presentableIndexes(deck, { includeHidden: options.includeHidden });
    if (!sequence.length) throw new DeckError("no-slides", "The deck has no slides to present: every slide is hidden.");
    let fonts = options.fonts;
    if (typeof fonts === "string") { try { fonts = await loadPreviewFonts(fonts, { signal: abort.signal }); } catch { fonts = undefined; } }
    const date = options.renderOptions?.date ?? localIsoDate();
    const continuation = options.continuation !== false, baseUrl = options.baseUrl ?? sourceUrl(source, doc);
    // The pictures of the deck's 3D models, for the first look, the overview and the speaker view.
    if (options.models && !options.store && !options.renderOptions?.models && JSON.stringify(deck).includes('"model"')) {
      try { prepared = await (await options.models()).prepareModels(deck, { read: (source) => modelBytes(source, { baseUrl }) }); } catch (error) { session.report("model-failed", `The 3D models are not drawn: ${error?.message ?? error}`); }
      abort.signal.throwIfAborted?.();
    } else prepared = options.renderOptions?.models;
    const renderOptions = { ...options.renderOptions, ...(prepared ? { models: prepared } : {}) };
    store = options.store ?? createDeckStore({ document: deck, fonts, renderOptions, date, continuation, baseUrl });
    try { await store.ready(abort.signal); } catch (error) {
      if (!fonts || options.store) throw error;
      store = createDeckStore({ document: deck, renderOptions, date, continuation, baseUrl });
    }
    abort.signal.throwIfAborted?.();
    session.name = plainText(deckNames(deck).name) || "Presentation";
    session.duration = Number(deck.duration);
    session.channelName = options.channel === false ? "" : (options.channel ?? deckChannelName(deck));
    const drawn = store;
    const cursor = createCursor(sequence, Number.isInteger(options.startSlide) ? options.startSlide - 1 : 0, { pagesOf: (index) => drawn.pages(index), stepsOf: (index, at) => drawn.steps(index, at) });
    if (Number.isInteger(options.startPage)) cursor.set(cursor.position, options.startPage - 1);
    if (!view) {
      // The speaker view in this window (a second tab or window of the host page): its own shadow root over the page.
      const host = doc.createElement("div");
      host.setAttribute("data-opf-player", "");
      host.style.cssText = "position:fixed;inset:0;z-index:2147483000;overflow:auto;background:#15171a";
      const root = host.attachShadow({ mode: "open" });
      container.append(host);
      view = mountPresenter({ doc, win, name: session.name, session, now: session.now, duration: session.duration, parent: doc, target: root, styleTarget: root, setTitle: false });
      const dispose = view.dispose;
      view.dispose = () => { dispose(); host.remove(); };
    } else view.setName(session.name);
    const surface = new Surface({ role, doc, win, store, cursor, session, view, channelName: session.channelName });
    view.surface = surface;
    session.primary = surface;
    session.surfaces.add(surface);
  } catch (error) { return fail(error); }

  doc.removeEventListener("keydown", session.onEarlyKey, true);
  doc.addEventListener("keydown", session.primary.keydown, true);
  view.render(session.primary);
  session.primary.join();
  session.markReady(session);
  if (options.presenterView && role === "audience") session.openPresenterView();
  return session;
}

/**
 * The show inside an element of the host page: the editor's presenter. The host opens and closes `shell` (its dialog), gives it full screen and
 * focus, and hands it the key presses (`show.key(event)`); everything on the slide is the slideshow's own. `document` is the deck, `index` the
 * slide to open, `onclose` and `onfullscreen` the exit and the full screen buttons. Returns `{ session, key, replace, dispose }`.
 */
export function mountShow(shell, { document: deck, index = 0, page = 0, fonts, renderOptions = {}, date, continuation = true, baseUrl, includeHidden, embeds, models, channel = false, names, text, onclose, onfullscreen }) {
  const doc = shell.ownerDocument, win = doc.defaultView;
  const session = new PlayerSession({ doc, win, now: () => Date.now(), abort: undefined });
  session.shell = { onfullscreen };
  const store = (source) => createDeckStore({ document: source, fonts, renderOptions, date, continuation, baseUrl });
  const cursorOf = (drawn, at, pageOf, stepOf) => {
    const sequence = presentableIndexes(drawn.document, { includeHidden });
    if (!sequence.length) throw new DeckError("no-slides", "The deck has no slides to present: every slide is hidden.");
    const cursor = createCursor(sequence, Math.max(0, sequence.findIndex((value) => value >= at)), { pagesOf: (value) => drawn.pages(value), stepsOf: (value, at) => drawn.steps(value, at) });
    if (!sequence.some((value) => value >= at)) cursor.set(sequence.length - 1);
    cursor.set(cursor.position, pageOf, stepOf);
    return cursor;
  };
  const first = store(deck), cursor = cursorOf(first, index, page);
  const view = mountAudience({ doc, win, container: shell, session, embeds, models, prepared: () => renderOptions.models, shell, names, text });
  Object.assign(session, { name: plainText(deckNames(first.document).name) || "Presentation", duration: Number(first.document.duration), audienceHost: shell });
  session.channelName = channel === false ? "" : (channel ?? deckChannelName(first.document));
  const surface = new Surface({ role: "audience", doc, win, store: first, cursor, session, view, channelName: session.channelName });
  view.surface = surface;
  session.primary = surface;
  session.surfaces.add(surface);
  session.markReady(session);
  session.addEventListener("close", () => onclose?.());
  view.render(surface);
  view.wake();
  return {
    session,
    key: (event) => surface.onKey(event),
    /** The deck changed under the show: draw from the new one, on the same slide where there still is one. */
    replace(next) {
      const drawn = store(next), at = surface.cursor.index, { page: pageOf, step: stepOf } = surface.cursor;
      // A hidden slide that a link opened stays while it shows.
      const linked = Boolean(surface.presented && !surface.presented.includes(at) && drawn.document.slides[at]);
      const cursors = [...session.surfaces].map((window) => [window, cursorOf(drawn, at, pageOf, stepOf)]);
      for (const [window, moved] of cursors) {
        Object.assign(window, { store: drawn, presented: undefined, cursor: moved });
        if (linked) { window.include(at); window.cursor.gotoIndex(at, pageOf, stepOf); }
        if (window.shown !== undefined && !drawn.views(window.cursor.index).includes(window.shown)) window.shown = undefined;
        window.view.render(window, { redraw: true });
      }
    },
    dispose() { session.close(); },
  };
}
