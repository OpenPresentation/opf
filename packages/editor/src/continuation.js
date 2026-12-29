// LH-99: the export's continuation of overfull slides (core `continueOverfull`, LH-90) for the editor's hosts that draw slide by slide.
// The export draws a slide of two or more whole block units (eight timelines, five tables) that overflows at its readability floor
// as two or more pages; the editor keeps editing the source slide as written, and shows the split as a preview: the thumbnail is a
// stack with its page count, the canvas names the pages and previews each one read-only, and the presenter shows the pages as steps
// after their slide. Source slide indices never shift: selection, paths and slide numbers address the slides of the document.
import { blockUnits, continuationPages, continueOverfull } from "@openpresentation/opf/pagination";
import { isSessionSnapshot } from "./session-snapshots.js";

// A few recent answers, shared by every host of the page: the strip, the canvas and the presenter ask about the same deck with the
// same options, and an edit to a slide that cannot continue (no block units) leaves the answer as it was.
const recent = [];
const RECENT = 4;
const remember = (entry) => {
  recent.unshift(entry);
  recent.length = Math.min(recent.length, RECENT);
};
const sameList = (a = [], b = []) => a.length === b.length && a.every((value, index) => value === b[index]);
// DD-46: the key of a deck that cannot change, worked out once: a session snapshot's document, or (continuationOf is public) a deck whose
// slides are frozen too. The filmstrip asks once per card it draws, so a long deck of block units was scanned and written out as JSON once
// per visible card on every edit.
const frozenKeys = new WeakMap();
const frozenDeck = (deck) => isSessionSnapshot(deck) || (Object.isFrozen(deck) && Object.isFrozen(deck.slides) && deck.slides.every((slide) => !slide || typeof slide !== "object" || Object.isFrozen(slide)));

// The slides found not to continue, as written, by what else their breaks depend on: an edit of one slide measures that slide and no other.
const wholeSlides = [];
const wholeFor = (context, measurement, pictureSizes, catalogs, count) => {
  let entry = wholeSlides.find((item) => item.context === context && item.measurement === measurement && item.pictureSizes === pictureSizes && sameList(item.catalogs, catalogs));
  if (entry) wholeSlides.splice(wholeSlides.indexOf(entry), 1);
  else entry = { context, measurement, pictureSizes, catalogs: [...catalogs], slides: new Set() };
  // Texts of slides that were edited since are dropped now and then; what is still there is measured once more.
  if (entry.slides.size > 2 * count + 64) entry.slides.clear();
  wholeSlides.unshift(entry);
  wholeSlides.length = Math.min(wholeSlides.length, RECENT);
  return entry.slides;
};
// Whether a slide's breaks depend on nothing but the slide and the deck's own settings. A token can print the slide's place or the deck's
// size, a citation is numbered after the ones before it, and a deck that names no language takes it from the script of all its text.
const SHARED = /\{\{|"(?:cite|footnote)"/;
const NOT_LATIN = /[^\u0000-\u024f\u2000-\u2bff]/;
const standsAlone = (deck, text) => !SHARED.test(text) && (Boolean(deck.language) || !NOT_LATIN.test(text));

/**
 * The continuation of a deck: `{ presentation, pages, continued }`, where `pages[i]` lists the indices in `presentation` (the deck
 * the export draws) that draw source slide `i`, or `null` when no slide continues. `options`: `fonts` (the renderer's fonts handle
 * whose `textMeasurement` chooses the breaks, as the export's), `catalogs` (the catalogs the renderer draws with) and `date`.
 * Only slides of block units can continue, so a deck without one costs a scan of its slides. An answer is reused while the slides that
 * can continue are unchanged; `exact: true` asks for one computed from this very deck, for a host that draws every slide from
 * `presentation` (the presenter), not only the pages of a continued slide.
 */
export function continuationOf(deck, { fonts, catalogs = [], date, pictureSizes, exact = false } = {}) {
  const slides = Array.isArray(deck?.slides) ? deck.slides : [];
  const frozen = slides.length > 0 && frozenDeck(deck);
  let deckKey = frozen ? frozenKeys.get(deck) : undefined;
  if (deckKey === undefined) {
    const candidates = [];
    slides.forEach((slide, index) => { if (blockUnits(slide)) candidates.push(index); });
    // What the breaks depend on: the deck's own settings, the sections and slide count (slide variables, furniture), the candidate
    // slides as written (null: no slide can continue), the measurement and the catalogs.
    if (candidates.length) {
      const { slides: _slides, ...metadata } = deck;
      deckKey = JSON.stringify([metadata, slides.length, slides.map((slide) => slide?.section ?? null), candidates.map((index) => [index, slides[index]])]);
    } else deckKey = null;
    if (frozen) frozenKeys.set(deck, deckKey);
  }
  if (deckKey === null) return null;
  const key = `${deckKey.slice(0, -1)},${JSON.stringify(date ?? null)}]`;
  const measurement = fonts?.textMeasurement;
  const found = recent.find((entry) => entry.key === key && entry.measurement === measurement && entry.pictureSizes === pictureSizes && sameList(entry.catalogs, catalogs) && (!exact || entry.deck === deck));
  if (found) return found.result;
  // The breaks are measured with the faces the slides draw: until they load (the font gate), nothing is split and nothing is kept.
  try { if (fonts?.pending?.(deck, { catalogs })?.length) return null; } catch { return null; }
  let result = null;
  const { slides: _all, ...settings } = deck;
  const texts = slides.map((slide) => blockUnits(slide) ? JSON.stringify(slide) : "");
  const known = standsAlone(deck, JSON.stringify(deck)) ? wholeFor(JSON.stringify([settings, date ?? null]), measurement, pictureSizes, catalogs, slides.length) : undefined;
  const keep = (index) => known?.has(texts[index]) ?? false;
  if (known && texts.every((text, index) => !text || keep(index))) {
    remember({ key, deck, measurement, pictureSizes, catalogs: [...catalogs], result });
    return result;
  }
  try {
    const split = continueOverfull(deck, { catalogs, keep, ...(measurement ? { fonts: { textMeasurement: measurement } } : {}), ...(date ? { date } : {}), ...(pictureSizes ? { pictureSizes } : {}) });
    if (split.continued.length) result = { presentation: split.presentation, continued: split.continued, pages: continuationPages(split, slides.length) };
    if (known) {
      const continued = new Set(split.continued.map((entry) => entry.sourceSlideIndex));
      texts.forEach((text, index) => { if (text && !continued.has(index)) known.add(text); });
    }
  } catch { /* a deck the split cannot read is drawn as written; the canvas reports why */ }
  remember({ key, deck, measurement, pictureSizes, catalogs: [...catalogs], result });
  return result;
}

/** How many pages the export draws source slide `index` on (1 when it does not continue). */
export function pageCount(continuation, index) {
  return continuation?.pages[index]?.length ?? 1;
}

/** Forget the recent answers (after the fonts load: the measurement changed). */
export function clearContinuations() {
  recent.length = 0;
  wholeSlides.length = 0;
}
