// PNG and PDF on an edge server (Cloudflare Workers and the like): the `toPng` and `toPdf` of Node (raster-output.js) without native
// modules, files or a DOM. The host gives what it has: the PNG engine as a WebAssembly module it imports, and the faces as bytes or
// through a `fetch` of its own (an assets binding). Nothing here reads the network by itself.
import { loadFonts as loadBrowserFonts } from "./fonts-browser.js";
import { measurePictures as measureWith } from "./measure-pictures.js";
import { sniffImage } from "./picture-format.js";
import { loadPreviewFonts as loadFontRoot } from "./preview-fonts.js";
import { rasterOutput } from "./raster-output.js";
import { OPFRenderError, toSvg } from "./svg.js";
export { loadRasterizer } from "./raster-wasm.js";
export { drawSlide, resolvePresentation, toSvg } from "./svg.js";

/**
 * The fonts handle, as `loadFonts` of `/fonts-browser` gives it and with its options, where there is no document: the faces are kept as
 * bytes for layout, PNG and PDF.
 */
export function loadFonts(options = {}) {
  return loadBrowserFonts({ document: noDocument, ...options });
}
/**
 * The same handle over a font root that `copyPreviewFonts` (`/preview-fonts-node`, the `opf-preview-fonts` command) filled: it starts with one
 * face and `ensure(deck)` reads the others a deck draws, each verified. `fetch` reads the root, such as an assets binding's.
 */
export function loadPreviewFonts(root, options = {}) {
  return loadFontRoot(root, { document: noDocument, ...options });
}
const noDocument = Object.freeze({
  fonts: Object.freeze({ add() {}, delete() {}, ready: Promise.resolve() }),
  defaultView: Object.freeze({ FontFace: class { async load() { return this; } } }),
});

const rasterizerOf = options => {
  if (typeof options.rasterizer?.draw === "function") return options.rasterizer;
  throw new OPFRenderError("rasterizer-missing", 'PNG output on an edge server needs options.rasterizer: `await loadRasterizer(wasm)`, with wasm imported from "@openpresentation/opf-render/raster.wasm". A vector PDF needs it for pictures and effects only.');
};
const facesOf = fonts => fonts?.registry?.exportFaces?.() ?? [];
const drawWith = (rasterizer, svg, { font: { fontFiles, defaultFontFamily }, ...options }) => rasterizer.draw(svg, { ...options, faces: fontFiles, defaultFontFamily });

export const { toPng, toPdf } = rasterOutput(options => ({
  async ready() { rasterizerOf(options); },
  async draw(svg, settings) { return drawWith(rasterizerOf(options), svg, settings); },
  fonts: { fontFiles: facesOf(options.fonts), fontDirs: [], useBundledFonts: false, loadSystemFonts: false },
  async bundledFonts() {
    throw new OPFRenderError("fonts-missing", "The slide has text and options.fonts holds no face to draw it with. Load one: loadFonts({ faces }), then fonts.ensure(deck).");
  },
  async picturePng(bytes, { webp }) {
    const { orientation } = sniffImage(bytes);
    return webp || (orientation >= 2 && orientation <= 8) ? rasterizerOf(options).picture(bytes, { orientation, encoded: true }).png : null;
  },
  imageCodec: {
    metadata: async bytes => sniffImage(bytes),
    async rgba(bytes, { orient }) {
      const { pixels, width, height } = rasterizerOf(options).picture(bytes, orient ? sniffImage(bytes) : {});
      return { data: pixels, info: { width, height } };
    },
  },
  async pdfLib() {
    if (options.pdfLib) return options.pdfLib;
    throw new OPFRenderError("converter-missing", 'A raster PDF (raster: true) needs pdf-lib: pass it as the pdfLib option (import * as pdfLib from "pdf-lib"). The default vector PDF needs nothing.', { package: "pdf-lib", range: "^1.17.1", install: "npm install pdf-lib@^1.17.1" });
  },
}));

/**
 * The `svgRasterizer` option of opf-pptx's `toPptx`: it draws the PNG that stands behind an SVG picture, a diagram or a chart picture, and
 * its `webpToPng` reads WebP pictures. `options` are `{ rasterizer, fonts }`.
 */
export function svgRasterizer(options) {
  const rasterizer = rasterizerOf(options);
  return Object.assign((svg, { scale = 1 } = {}) => toPng(svg, { ...options, scale, background: "rgba(0, 0, 0, 0)" }), {
    webpToPng: bytes => rasterizer.picture(bytes, { orientation: sniffImage(bytes).orientation, encoded: true }).png,
  });
}

/** `measurePictures` (the picture sampler of the automatic scrim) with the pictures read by `options.rasterizer`. */
export function measurePictures(deck, options = {}) {
  const rasterizer = rasterizerOf(options);
  const decode = async (bytes, mediaType, { maxSide }) => {
    const picture = mediaType === "image/svg+xml" ? rasterizer.draw(new TextDecoder().decode(bytes), { pixels: true }) : rasterizer.picture(bytes, sniffImage(bytes));
    return shrink(picture, maxSide);
  };
  return measureWith(deck, { ...options, decode: options.decode ?? decode });
}

/** The deck's 3D model files, read before `toSvg` draws them (its `models` option), with the pictures on them read by `options.rasterizer`. */
export async function prepareModels(deck, options = {}) {
  const rasterizer = rasterizerOf(options), { prepareModels: prepare } = await import("./models.js");
  return prepare(deck, { ...options, decode: options.decode ?? (async (bytes) => { const { pixels, width, height } = rasterizer.picture(bytes, sniffImage(bytes)); return { width, height, data: pixels }; }) });
}

/** RGBA pixels over white, each the average of the pixels it stands for, at most `maxSide` on the longest side. */
function shrink({ pixels, width, height }, maxSide) {
  const factor = Math.min(1, maxSide / Math.max(width, height));
  const across = Math.max(1, Math.round(width * factor)), down = Math.max(1, Math.round(height * factor));
  const sums = new Float32Array(across * down * 4), data = new Uint8Array(across * down * 3);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y * down / height) * across;
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4, to = (row + Math.floor(x * across / width)) * 4, alpha = pixels[from + 3] / 255;
      for (let channel = 0; channel < 3; channel++) sums[to + channel] += pixels[from + channel] * alpha + 255 * (1 - alpha);
      sums[to + 3]++;
    }
  }
  for (let index = 0; index < across * down; index++) for (let channel = 0; channel < 3; channel++) data[index * 3 + channel] = Math.round(sums[index * 4 + channel] / sums[index * 4 + 3]);
  return { data, width: across, height: down, channels: 3 };
}
