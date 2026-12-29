// `toPng` and `toPdf` in Node: resvg-napi draws, sharp decodes pictures and the faces are font files.
import {loadConverter} from './converters.js';
import {drawSvg} from './raster-engine.js';
import {rasterOutput} from './raster-output.js';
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

// A WebP or a turned JPEG as an upright PNG, or null for a JPEG that is upright already.
export async function picturePng(bytes, {webp}) {
  const {default:sharp}=await loadConverter('sharp');
  const decoder=sharp(bytes,{limitInputPixels:40_000_000,animated:false,failOn:'warning'});
  if (!webp) {
    const {orientation}=await decoder.metadata();
    // Keep unoriented JPEGs on the existing resvg path, including their
    // original compressed bytes and established color/raster behavior.
    if (!(orientation >= 2 && orientation <= 8)) return null;
  }
  return decoder.autoOrient().toColourspace('srgb').ensureAlpha()
    .png({compressionLevel:9,adaptiveFiltering:false}).toBuffer();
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

function stringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string");
}

export const {toPng, toPdf} = rasterOutput(options => ({
  ready: () => loadConverter('resvg-napi'),
  draw: drawSvg,
  fonts: fontSettings(options),
  bundledFonts,
  picturePng,
  get imageCodec() { return sharpImageCodec(); },
  pdfLib: () => loadConverter('pdf-lib'),
}));
