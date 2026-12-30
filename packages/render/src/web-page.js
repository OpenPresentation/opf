// opf#1865: a deck as one web page that presents itself, offline. The slides are drawn here, with the export's fonts, so the page carries the
// drawings, their fonts and media and the slideshow (`web-page-player.js`, bundled into `web-page-runtime.js` by the build), and no renderer:
// it opens from a disk, makes no request and shows every slide as the export drew it.
import { deckNames, selectViews, slideAdvance, slideTransition } from "@openpresentation/opf";
import { continuationPages, continueOverfull } from "@openpresentation/opf/pagination";
import { parseDeckDocument, presentableIndexes, slideInfo, slideViewLabels, svgDimensions } from "./deck-runtime.js";
import { mapClipsOfMarkup, mapModelsOfMarkup } from "./clip-sources.js";
import { drawnFaces } from "./drawn-faces.js";
import { toSvg } from "./svg.js";
import { runtime, runtimeHash } from "./web-page-runtime.js";

const escapeHtml = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** JSON for a script element: nothing in it can end the element or start a comment. */
const scriptJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const FACE = /^@font-face\{font-family:"([^"]+)";font-weight:(\d+);font-style:(\w+);src:url\("([^"]+)"\)\}$/;
/** A data URI this long is stored once and named in the drawings, so a picture on every slide is in the page once. */
const SHARED_FROM = 1024;

/**
 * The page of `deck`: HTML text. `fonts` is the handle the slides are measured and drawn with, `renderOptions` more `toSvg` options (`imageResolver`,
 * `catalogs`, ...), `date` and `continuation` as in the other exports. `mediaResolver(source, { path, kind })` (`kind`: `"video"`, `"captions"` or `"model"`)
 * gives the address the page plays a clip from: a data URI, or a path beside the page. Without one, or where it answers nothing, the slide shows the
 * clip's picture; `onDiagnostic` hears it. Rejects a deck without a slide to show.
 */
export async function toWebPage(input, { fonts, renderOptions = {}, date, continuation = true, mediaResolver, onDiagnostic } = {}) {
  const deck = parseDeckDocument(input);
  if (!presentableIndexes(deck).length) throw new TypeError("The deck has no slides to present: every slide is hidden.");
  const catalogs = renderOptions.catalogs ?? [];
  let split;
  if (continuation !== false) {
    const result = continueOverfull(deck, { catalogs, ...(renderOptions.pictureSizes ? { pictureSizes: renderOptions.pictureSizes } : {}), ...(fonts?.textMeasurement ? { fonts: { textMeasurement: fonts.textMeasurement } } : {}), ...(date ? { date } : {}) });
    if (result.continued.length) split = { presentation: result.presentation, pages: continuationPages(result, deck.slides.length) };
  }
  const drawnDeck = split?.presentation ?? deck;
  const rules = new Set(), characters = new Map(), shared = new Map(), clips = new Map();
  const keep = (value) => {
    if (!shared.has(value)) shared.set(value, shared.size);
    return `opf-file:${shared.get(value)}`;
  };
  const draw = (output, view, index) => {
    // The slides share one set of font rules, cut below to the characters that are drawn anywhere.
    let svg = toSvg(view === undefined ? drawnDeck : selectViews(drawnDeck, { view }), output + 1, { ...renderOptions, live: true, reveals: true, fonts, subsetFonts: false, ...(date ? { date } : {}) });
    drawnFaces(svg, characters);
    svg = svg.replace(/<style>(@font-face[\s\S]*?)<\/style>/g, (_, css) => { for (const rule of css.split("\n")) rules.add(rule); return ""; });
    // The page numbers its clips: where the author keeps them is not the reader's business.
    const number = (source, kind) => {
      if (!clips.has(source)) clips.set(source, { name: `clip:${clips.size}`, path: `slides.${index}`, kind });
      return clips.get(source).name;
    };
    svg = mapClipsOfMarkup(svg, ({ preview, ...clip }) => ({ ...clip, src: number(clip.src, "video"), ...(typeof clip.captions === "string" ? { captions: number(clip.captions, "captions") } : {}) }));
    svg = mapModelsOfMarkup(svg, ({ preview, ...model }) => ({ ...model, src: number(model.src, "model") }));
    return svg.replace(/"(data:[^"]+)"/g, (whole, uri) => (uri.length < SHARED_FROM ? whole : `"${keep(uri)}"`));
  };
  const slides = deck.slides.map((slide, index) => {
    const outputs = split ? split.pages[index] : [index], labels = slideViewLabels(slide);
    const { title, hasTitle, notes, section, id, hidden } = slideInfo(deck, index);
    return {
      ...(id === undefined ? {} : { id }), ...(hidden ? { hidden } : {}), title, hasTitle, ...(notes ? { notes } : {}), ...(section === undefined ? {} : { section }),
      pages: outputs.map((output) => draw(output, undefined, index)),
      // The first view is the slide as it is drawn above; the others are drawn on each page of the slide.
      ...(labels.length > 1 ? { views: labels, others: labels.slice(1).map((label) => outputs.map((output) => draw(output, label, index))) } : {}),
      advance: slideAdvance(deck, index, { catalogs }), transition: slideTransition(deck, index, { catalogs }),
    };
  });
  const media = {}, WHAT = { video: "clip", captions: "captions file", model: "3D model" };
  for (const [source, { name, ...context }] of clips) {
    let address;
    try { address = await mediaResolver?.(source, context); } catch (error) { onDiagnostic?.({ code: "clip-not-embedded", path: context.path, message: `${error?.message ?? error} The page shows ${context.kind === "model" ? "a still picture of the model" : "the clip's picture"}.` }); continue; }
    if (address) media[name] = address;
    else onDiagnostic?.({ code: "clip-not-embedded", path: context.path, message: `The ${WHAT[context.kind]} "${source.length > 80 ? `${source.slice(0, 77)}...` : source}" is not in the page. ${context.kind !== "captions" ? "The page shows its picture." : "The clip plays without captions."}` });
  }
  const subsets = renderOptions.subsetFonts === false ? undefined : fonts?.subsets;
  const css = [...rules].map((rule) => {
    const face = FACE.exec(rule), points = face && characters.get(face[1].toLowerCase());
    if (!subsets || !points?.size) return rule;
    return rule.replace(face[4], subsets.subsetDataUrl({ family: face[1], weight: Number(face[2]), italic: face[3] === "italic", dataUrl: face[4] }, points));
  }).join("\n");
  const name = slideInfo({ slides: [{ title: deckNames(deck).name }] }, 0), title = name.hasTitle ? name.title : "Presentation", language = typeof deck.language === "string" ? deck.language : "en";
  const { width, height } = svgDimensions(slides[presentableIndexes(deck)[0]].pages[0]);
  const data = { name: title, language, ...(deck.duration === undefined ? {} : { duration: deck.duration }), slides, files: [...shared.keys()], media };
  // three.js comes along only for a deck with a model.
  const { modelsRuntime, modelsRuntimeHash } = [...clips.values()].some(({ name, kind }) => kind === "model" && media[name]) ? await import("./live-models-runtime.js") : {};
  // The page runs its own script and no other, and loads only what is in it or beside it.
  const policy = `default-src 'none'; script-src 'sha256-${runtimeHash}'${modelsRuntimeHash ? ` 'sha256-${modelsRuntimeHash}'` : ""}; style-src 'unsafe-inline'; font-src data:; img-src data: blob: file: 'self'; media-src data: blob: file: 'self'; connect-src data: blob:; base-uri 'none'; form-action 'none'`;
  return `<!doctype html>
<html lang="${escapeHtml(language)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="OpenPresentation Format (openpresentation.org)">
<title>${escapeHtml(title)}</title>
<style>
${css}
${PAGE_CSS}
</style>
</head>
<body style="--ratio:${width} / ${height};--ratio-n:${width / height}">
<main>
<h1>${escapeHtml(title)}</h1>
<div id="cover" aria-hidden="true"></div>
<button id="start" type="button">Present</button>
<noscript><p>This page needs JavaScript to show its slides.</p></noscript>
</main>
<script type="application/json" id="deck">${scriptJson(data)}</script>
${modelsRuntime ? `<script>${modelsRuntime}</script>\n` : ""}<script>${runtime}</script>
</body>
</html>
`;
}

const PAGE_CSS = `* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: #14161a; color: #f2f4f7; font: 16px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
main { min-height: 100%; display: grid; grid-template-rows: auto auto auto; align-content: center; justify-items: center; gap: 20px; padding: 24px; }
h1 { margin: 0; font-size: 20px; font-weight: 600; text-align: center; overflow-wrap: anywhere; }
#cover { width: min(100%, 960px, calc((100vh - 190px) * var(--ratio-n))); aspect-ratio: var(--ratio); background: #000; border-radius: 8px; overflow: hidden; }
#cover svg { display: block; width: 100%; height: 100%; }
#start { font: inherit; font-weight: 600; min-height: 48px; padding: 0 28px; border: 0; border-radius: 24px; background: #fff; color: #14161a; cursor: pointer; }
#start:focus-visible { outline: 3px solid #8ab4ff; outline-offset: 3px; }`;
