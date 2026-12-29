// The one place that talks to the SVG rasterizer of Node (`resvg-napi`, the resvg crates). Everything else asks for `drawSvg`. A host
// without native modules draws with raster-wasm.js, the same resvg release as WebAssembly: move the two together.
import { isColorFamily, standInFamily } from "./color-fonts.js";
import { repairColorFont } from "./color-glyphs.js";
import { loadConverter } from "./converters.js";

// A font database per set of font files and family names: loading the files takes longer than drawing a slide. A deck uses one set,
// so a few are enough.
const DATABASES = 4;
const databases = new Map();

/**
 * Draws `svg` to PNG at `scale` over `background` (any CSS color), with the faces of `font`: `{ fontFiles, fontDirs,
 * loadSystemFonts, defaultFontFamily }`. The picture is the drawing's size times the scale, rounded to whole
 * pixels. Pictures come from `data:` URLs only: the drawing never reads a file. With `pixels` it gives the picture's RGBA bytes
 * (`{ pixels, width, height }`, the ones the PNG would hold) and writes no PNG. With `aside` drawing and
 * encoding run off the main thread, so several drawings run at once; a single one is sooner done without.
 */
export async function drawSvg(svg, { font, scale = 1, background, dpi = 96, pixels = false, aside = false }) {
  const { fontdb, guard, resvg, svgtypes, tiny_skia, usvg } = await loadConverter("resvg-napi");
  const { database, family } = fontDatabase(fontdb, font);
  const owned = [];
  const own = value => (owned.push(value), value);
  try {
    const tree = own(usvg.Tree.fromStr(svg, {
      dpi,
      fontdb: database,
      fontFamily: family,
      imageHrefResolver: own(new guard.ImageHrefResolver()),
    }));
    const size = own(tree.size());
    const width = Math.round(size.width() * scale), height = Math.round(size.height() * scale);
    const pixmap = own(new tiny_skia.Pixmap(width, height));
    const { red, green, blue, alpha } = own(svgtypes.Color.fromStr(background));
    pixmap.fill(own(tiny_skia.Color.fromRgba8(red, green, blue, alpha)));
    const transform = own(tiny_skia.Transform.fromScale(width / size.width(), height / size.height()));
    if (aside) await resvg.renderAsync(tree, transform, pixmap);
    else resvg.render(tree, transform, pixmap);
    return pixels ? { pixels: new Uint8Array(pixmap.takeDemultiplied()), width, height } : { png: new Uint8Array(aside ? await pixmap.encodePngAsync() : pixmap.encodePng()), width, height };
  } finally {
    for (const value of owned) value.dispose();
  }
}

function fontDatabase(fontdb, { fontFiles, fontDirs, loadSystemFonts, defaultFontFamily }) {
  const key = JSON.stringify([fontFiles, fontDirs, loadSystemFonts, defaultFontFamily]);
  let entry = databases.get(key);
  databases.delete(key);
  if (!entry) {
    const database = new fontdb.Database();
    if (loadSystemFonts) database.loadSystemFonts();
    const system = database.len();
    // A file that is missing or is no font is left out, as a folder scan leaves it out.
    for (const file of fontFiles) try { database.loadFontFile(file); } catch {}
    for (const directory of fontDirs) database.loadFontsDir(directory);
    repairColorFaces(database);
    const family = standInFamily(familyNames(database), defaultFontFamily, system);
    for (const generic of ["Serif", "SansSerif", "Cursive", "Fantasy", "Monospace"]) database[`set${generic}Family`](family);
    entry = { database, family };
    if (databases.size >= DATABASES) databases.delete(databases.keys().next().value);
  }
  databases.set(key, entry);
  return entry;
}

const familyNames = database => database.faces().map(face => {
  const names = face.families.map(([name]) => name);
  face.dispose();
  return names;
});

function repairColorFaces(database) {
  for (const face of database.faces()) {
    if (face.families.some(([name]) => isColorFamily(name))) {
      const repaired = repairColorFont(database.withFaceData(face.id)[0]);
      if (repaired) {
        database.removeFace(face.id);
        database.loadFontData(repaired);
      }
    }
    face.dispose();
  }
}
