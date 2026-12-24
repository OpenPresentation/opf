import {prepareRasterImages} from './raster-images.js';
import {OPFRenderError,packageName,toSvg} from './svg.js';
import {slideArguments,slideSources} from './slide-sources.js';
import {separateLigatures} from './font-compatibility.js';
import {addMonochromeFallback,outlineFontFiles,separateFadedColorText} from './color-fonts.js';
import {dropScriptTextLength,pinScriptClusters} from './raster-text.js';
import {outlineRasterMarkers} from './raster-markers.js';
import {isConverterMissing,loadConverter} from './converters.js';
import {drawSvg} from './raster-engine.js';
const DEFAULT_DIMENSIONS = { width: 1280, height: 720 };
const DEFAULT_RASTER_SCALE = 1;
// As many as Node's thread pool has threads by default.
const DRAWINGS_AT_ONCE = 4;
const DEFAULT_RASTER_BACKGROUND = "#FFFFFF";
let bundledFontsCache=null;

// The faces a raster or PDF conversion draws with (RR-74: one `fonts`). The fonts handle (`loadFonts()` from `/fonts-node`) gives its
// `fontFiles`, whether the bundled base faces are added (`useBundledFonts`, default true; a Node handle already holds its own, so it
// says false) and whether system fonts load (`loadSystemFonts`, default false). Font folders (a path or a list of paths) add every
// face in them to the bundled base faces. Without either the bundled base faces draw.
function fontSettings(options) {
  const fonts = options.fonts ?? {};
  if (typeof fonts === "string" || Array.isArray(fonts)) return { fontFiles: [], fontDirs: stringArray([fonts].flat()), useBundledFonts: true, loadSystemFonts: false };
  return { fontFiles: stringArray(fonts.fontFiles), fontDirs: [], useBundledFonts: fonts.useBundledFonts !== false, loadSystemFonts: fonts.loadSystemFonts === true };
}

/**
 * PNG (RR-73): a deck drawn with `toSvg` (`toPng(deck)` gives one PNG per slide, `toPng(deck, 3)` the third slide's PNG,
 * `toPng(deck, "1-3")` those slides'), or SVG the renderer drew (one SVG gives one PNG, a list a list). `fonts` is the handle
 * `loadFonts()` returns, so the preview and the PNG draw with the same faces, or font folders for SVG input. Without either the
 * bundled base faces draw.
 */
export async function toPng(source, slides, options) {
  ({ slides, options } = slideArguments(slides, options));
  const { svgs, one } = slideSources(source, slides, options, toSvg);
  // The slides are prepared one after the other and drawn several at a time, off the main thread. An earlier slide's error comes first.
  const drawings = [];
  try {
    for (const svg of svgs) {
      if (drawings.length >= DRAWINGS_AT_ONCE) await drawings[drawings.length - DRAWINGS_AT_ONCE];
      const draw = await prepareDrawing(svg, options, { aside: svgs.length > 1 }), drawing = draw();
      drawing.catch(() => {});
      drawings.push(drawing);
    }
  } catch (error) {
    for (const drawing of drawings) await drawing;
    throw error;
  }
  const pngs = [];
  for (const drawing of drawings) pngs.push((await drawing).png);
  return one ? pngs[0] : pngs;
}

/**
 * One PDF (RR-73), a page per slide, of a deck drawn with `toSvg` (all slides, or a selection: `toPdf(deck, "2-4")`) or of SVG
 * slides the renderer drew. Vector by default (selectable text in embedded subsets); `raster: true` draws each slide as an image.
 * `fonts` is as for `toPng`.
 */
export async function toPdf(source, slides, options) {
  ({ slides, options } = slideArguments(slides, options));
  const pdfInputs = slideSources(source, slides, options, toSvg).svgs;
  if (!pdfInputs.length) {
    throw new OPFRenderError("empty-pdf", "toPdf needs at least one slide.");
  }
  if (options.raster !== undefined && typeof options.raster !== "boolean") {
    throw new OPFRenderError("invalid-conversion-option", "raster must be true or false.", { option: "raster", value: options.raster });
  }
  if (options.raster !== true) return vectorPdf(pdfInputs, options);

  const { PDFDocument } = await loadPdfLib();
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setCreator(packageName);
  pdf.setProducer(packageName);

  for (const input of pdfInputs) {
    const svg = normalizeSvgInput(input);
    const pageSize = svgPageSize(svg);
    const rendered = await rasterizeSvg(svg, options, {strictMarker:options.strict===true});
    const image = await pdf.embedPng(rendered.png);
    const page = pdf.addPage([pageSize.width, pageSize.height]);
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: pageSize.width,
      height: pageSize.height
    });
  }

  return pdf.save({ addDefaultPage: false, useObjectStreams: false });
}

async function vectorPdf(inputs, options) {
  const settings = fontSettings(options);
  if (settings.loadSystemFonts) {
    throw new OPFRenderError("pdf-system-fonts-unsupported", 'Vector PDF output embeds only the font files you supply: so fonts.loadSystemFonts does not apply. Pass a fonts handle with fontFiles, or font folders, or use raster: true.', { option: "fonts.loadSystemFonts" });
  }
  const scale = positiveNumber(options.rasterFallbackScale, "rasterFallbackScale", 2);
  const fontFiles = [
    ...(settings.useBundledFonts ? await bundledFontFiles() : []),
    ...settings.fontFiles
  ];
  // opf-render#188: the runs are shaped by HarfBuzz, as the browser shapes them, through the fonts handle's shaper (or that of
  // the bundled handle the conversion draws with); fontkit shapes them when neither has one.
  const shape = options.fonts?.outlines?.shape ?? (settings.useBundledFonts ? (await bundledFonts()).outlines?.shape : undefined);
  const svgs = [];
  for (const input of inputs) svgs.push(await prepareRasterImages(normalizeSvgInput(input)));
  const {svgsToVectorPdf} = await import("./pdf-vector.js");
  return svgsToVectorPdf(svgs, {
    fontFiles,
    fontDirs: settings.fontDirs,
    shape,
    defaultFontFamily: options.defaultFontFamily ?? "Roboto",
    sansSerifFamily: options.sansSerifFamily ?? options.defaultFontFamily ?? "Roboto",
    monospaceFamily: options.monospaceFamily ?? "Roboto Mono",
    serifFamily: options.serifFamily,
    background: options.background,
    metadata: options.metadata,
    tagged: options.tagged,
    compress: options.compress,
    strict: options.strict === true,
    rasterFallbackScale: scale,
    onDiagnostic: typeof options.onDiagnostic === "function" ? options.onDiagnostic : undefined,
    signal: options.signal,
    imageCodec: sharpImageCodec(),
    onProgress: typeof options.onProgress === "function" ? options.onProgress : undefined,
    producer: packageName,
    ErrorClass: OPFRenderError,
    rasterize: (svg, factor) => rasterizeSvg(svg, { ...options, scale: factor, background: "rgba(0, 0, 0, 0)" }, {strictMarker:options.strict===true,pixels:true})
  });
}

// The picture decoder of the Node vector export (the browser entry passes a canvas one). sharp loads on first use.
function sharpImageCodec() {
  let loaded;
  const sharp = () => (loaded ??= loadConverter("sharp").then((module) => module.default));
  return {
    metadata: async (bytes) => (await sharp())(bytes, { limitInputPixels: 40_000_000, animated: false }).metadata(),
    rgba: async (bytes, { orient }) => {
      const decoder = (await sharp())(bytes, orient ? { limitInputPixels: 40_000_000, animated: false } : undefined);
      return (orient ? decoder.autoOrient().toColourspace("srgb") : decoder).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    },
  };
}

const TEXT = /<text\b/;
const rasterizeSvg = async (svg, options, settings) => (await prepareDrawing(svg, options, settings))();

/** Everything a drawing of `svgInput` needs, as a function that draws it. `pixels` and `aside`: see drawSvg. */
async function prepareDrawing(svgInput, options, {strictMarker=false,pixels=false,aside=false}={}) {
  // First, so a missing rasterizer is what a lean install hears about, not the fonts it would need next.
  await loadConverter("resvg-napi");
  const scale = positiveNumber(options.scale, "scale", DEFAULT_RASTER_SCALE);
  const settings = fontSettings(options);
  const fontFiles = [
    ...(settings.useBundledFonts ? await bundledFontFiles() : []),
    ...settings.fontFiles
  ];
  const font = {
    loadSystemFonts: settings.loadSystemFonts,
    fontFiles,
    fontDirs: settings.fontDirs,
    defaultFontFamily: options.defaultFontFamily ?? "Roboto",
    sansSerifFamily: options.sansSerifFamily ?? options.defaultFontFamily ?? "Roboto",
    monospaceFamily: options.monospaceFamily ?? "Roboto Mono"
  };
  // The steps that read glyph outlines work without the color faces, which have none (color-fonts.js).
  const outlineFont = { ...font, fontFiles: outlineFontFiles(fontFiles) };
  const dpi = positiveNumber(options.dpi, "dpi", 96);

  // opf-render#189: Korean graphemes are pinned at HarfBuzz's pens (the browser's shaper) through the fonts handle's shaper,
  // or that of the bundled handle the conversion draws with; at fontkit's when neither has one.
  const shape = options.fonts?.outlines?.shape ?? (settings.useBundledFonts ? (await bundledFonts()).outlines?.shape : undefined);
  const pinning = { ...outlineFont, shape };
  const prepareText = async text => dropScriptTextLength(await pinScriptClusters(text, pinning));
  // An SVG used as an image draws its text with the slide's fonts, so its text is prepared the same way.
  let hasText = false;
  const nestedSvg = text => {
    hasText ||= TEXT.test(text);
    return prepareText(separateLigatures(addMonochromeFallback(separateFadedColorText(text))));
  };
  // FF-31: resvg ignores the SVG's ligature properties, so separate the letters a Gelasio ligature would join.
  // FF-45: a color family (Noto Color Emoji) draws with its monochrome stand-in when only that is loaded.
  // FF-44: resvg shapes Korean without its language, so pin each grapheme, and misreads the width of complex scripts (raster-text.js).
  const prepared=separateLigatures(addMonochromeFallback(separateFadedColorText(await prepareRasterImages(normalizeSvgInput(svgInput), { nestedSvg }))));
  const markers=await outlineRasterMarkers(prepared,{font:outlineFont,shape,report:options.onDiagnostic,strict:strictMarker,fail:(code,message)=>new OPFRenderError(code,message)});
  const svg = await prepareText(markers);
  // A handle prepares the faces of the deck's own text, so a deck that is one SVG picture has none, and the picture's words would be lost:
  // the bundled base faces draw them.
  if ((hasText || TEXT.test(svg)) && !outlineFont.fontFiles.length && !font.fontDirs.length && !font.loadSystemFonts) font.fontFiles = [...await bundledFontFiles(), ...fontFiles];

  return async () => {
    try {
      return await drawSvg(svg, { font, scale, dpi, background: options.background ?? DEFAULT_RASTER_BACKGROUND, pixels, aside });
    } catch (error) {
      if (isConverterMissing(error)) throw error;
      throw new OPFRenderError("png-render-failed", "SVG to PNG conversion failed.", {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  };
}

const loadPdfLib = () => loadConverter("pdf-lib");

async function bundledFontFiles() {
  return (await bundledFonts()).fontFiles;
}

// The bundled base handle (`loadFonts()`), loaded once: its font files, and its shaper for the vector PDF.
function bundledFonts() {
  if (!bundledFontsCache) {
    bundledFontsCache = import('./fonts-node.js').then(({loadFonts}) => loadFonts()).catch(error => {
      bundledFontsCache = null;
      throw error;
    });
  }
  return bundledFontsCache;
}

function normalizeSvgInput(value) {
  if (typeof value === "string") return value;
  if (value instanceof Uint8Array) return new TextDecoder().decode(value);
  throw new OPFRenderError("invalid-svg-input", "SVG input must be a string or Uint8Array.");
}

function positiveNumber(value, name, fallback) {
  if (value === undefined || value === null) return fallback;
  const number = Number(value);
  if (Number.isFinite(number) && number > 0) return number;
  throw new OPFRenderError("invalid-conversion-option", `${name} must be a positive finite number.`, {
    option: name,
    value
  });
}

function stringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string");
}

function svgPageSize(svg) {
  const attrs = svgRootAttrs(svg);
  const viewBox = parseViewBox(attrs.viewBox);
  return {
    width: positiveDimension(parseSvgLength(attrs.width) ?? viewBox?.width, DEFAULT_DIMENSIONS.width),
    height: positiveDimension(parseSvgLength(attrs.height) ?? viewBox?.height, DEFAULT_DIMENSIONS.height)
  };
}

function svgRootAttrs(svg) {
  const match = svg.match(/<svg\s+([^>]*?)>/i);
  if (!match) {
    throw new OPFRenderError("invalid-svg", "SVG input must contain a root <svg> element.");
  }

  const attrs = {};
  const attrPattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const attr of match[1].matchAll(attrPattern)) {
    attrs[attr[1]] = attr[2] ?? attr[3] ?? "";
  }
  return attrs;
}

function parseViewBox(value) {
  if (typeof value !== "string") return null;
  const parts = value.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return null;
  return { width: parts[2], height: parts[3] };
}

function parseSvgLength(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const match = String(value).trim().match(/^-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const number = Number(match[0]);
  return Number.isFinite(number) ? number : null;
}

function positiveDimension(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
