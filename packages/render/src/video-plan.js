// opf#1865: what a recording needs of a deck: each slide drawn, with its own fonts and pictures inside, and its timing. Made where the fonts are
// (Node or a browser) and recorded in a browser (`recordVideo`).
import { selectViews, slideAdvance, slideTransition } from "@openpresentation/opf";
import { continuationPages, continueOverfull } from "@openpresentation/opf/pagination";
import { mapClipsOfMarkup } from "./clip-sources.js";
import { parseDeckDocument, presentableIndexes, svgDimensions } from "./deck-runtime.js";
import { toSvg } from "./svg.js";

/**
 * `{ plan, media }`: `plan` is JSON for `recordVideo`, `media` the clips and captions files it names: `Map<source, { name, path, kind }>`. Hidden
 * slides are not in a recording, and a slide with views shows its first. Options as in `toWebPage`.
 */
export function planVideo(input, { fonts, renderOptions = {}, date, continuation = true } = {}) {
  const source = parseDeckDocument(input);
  if (!presentableIndexes(source).length) throw new TypeError("The deck has no slides to record: every slide is hidden.");
  const deck = selectViews(source), catalogs = renderOptions.catalogs ?? [], media = new Map();
  let drawn = deck, pages = deck.slides.map((_, index) => [index]);
  if (continuation !== false) {
    const result = continueOverfull(deck, { catalogs, ...(renderOptions.pictureSizes ? { pictureSizes: renderOptions.pictureSizes } : {}), ...(fonts?.textMeasurement ? { fonts: { textMeasurement: fonts.textMeasurement } } : {}), ...(date ? { date } : {}) });
    if (result.continued.length) { drawn = result.presentation; pages = continuationPages(result, deck.slides.length); }
  }
  const slides = deck.slides.map((slide, index) => {
    if (slide.hidden === true) return { hidden: true, pages: [], advance: { on: "click" }, transition: { type: "none", duration: 0 } };
    const number = (file, kind) => {
      if (!media.has(file)) media.set(file, { name: `clip:${media.size}`, path: `slides.${index}`, kind });
      return media.get(file).name;
    };
    return {
      pages: pages[index].map((output) => mapClipsOfMarkup(toSvg(drawn, output + 1, { ...renderOptions, live: true, reveals: true, fonts, ...(date ? { date } : {}) }),
        ({ preview, ...clip }) => ({ ...clip, src: number(clip.src, "video"), ...(typeof clip.captions === "string" ? { captions: number(clip.captions, "captions") } : {}) }))),
      advance: slideAdvance(deck, index, { catalogs }), transition: slideTransition(deck, index, { catalogs }),
    };
  });
  const { width, height } = svgDimensions(slides.find((slide) => !slide.hidden).pages[0]);
  return { plan: { language: typeof deck.language === "string" ? deck.language : "en", width, height, slides }, media };
}
