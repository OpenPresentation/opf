// The PNG engine of hosts without native modules (Cloudflare Workers and other edge servers): the resvg release raster-engine.js draws
// with in Node, as one WebAssembly module (`raster.wasm`, built from ../wasm). The same SVG and faces give the same pixels.
import { isColorFamily, standInFamily } from "./color-fonts.js";
import { repairColorFont } from "./color-glyphs.js";
import { OPFRenderError } from "./svg.js";

/**
 * The rasterizer `toPng` and `toPdf` of `/export-edge` draw with, from `raster.wasm`: the compiled `WebAssembly.Module` a bundler's
 * `.wasm` import gives, or the file's bytes. Load it once and keep it: it holds the faces of the last drawing.
 */
export async function loadRasterizer(source) {
  if (!(source instanceof WebAssembly.Module || source instanceof ArrayBuffer || ArrayBuffer.isView(source))) {
    throw new OPFRenderError("invalid-rasterizer", 'loadRasterizer needs the module or the bytes of raster.wasm (import wasm from "@openpresentation/opf-render/raster.wasm").');
  }
  const module = source instanceof WebAssembly.Module ? source : await WebAssembly.compile(source);
  return new Rasterizer(module, await WebAssembly.instantiate(module, {}));
}

class Rasterizer {
  #module;
  #engine;
  #fonts;

  constructor(module, instance) {
    this.#module = module;
    this.#engine = instance?.exports;
  }

  /**
   * Draws `svg` to PNG at `scale` over `background` (any CSS color) with the faces of `faces` (`{ family, data }`), as `drawSvg` does
   * (raster-engine.js): `{ png, width, height }`, or with `pixels` `{ pixels, width, height }`, RGBA bytes.
   */
  draw(svg, { faces = [], defaultFontFamily = "Roboto", scale = 1, dpi = 96, background = "rgba(0, 0, 0, 0)", pixels = false } = {}) {
    return this.#run(engine => {
      const { database, family } = this.#database(engine, faces, defaultFontFamily);
      const { bytes, width, height } = result(engine, engine.draw(database, ...text(engine, svg), ...text(engine, family), ...text(engine, background), scale, dpi, pixels));
      return { [pixels ? "pixels" : "png"]: bytes, width, height };
    });
  }

  /** The RGBA bytes of a PNG, JPEG, WebP or GIF (its first frame), turned as its EXIF `orientation` says, or with `encoded` a PNG of them. */
  picture(bytes, { orientation = 1, encoded = false } = {}) {
    return this.#run(engine => {
      const { bytes: data, width, height } = result(engine, engine.picture(...give(engine, bytes), orientation, encoded));
      return { [encoded ? "png" : "pixels"]: data, width, height };
    });
  }

  // A drawing that runs out of memory, or a fault in the engine, stops the instance for good, so the next drawing gets a new one.
  #run(work) {
    this.#engine ??= new WebAssembly.Instance(this.#module, {}).exports;
    try {
      return work(this.#engine);
    } catch (error) {
      if (!(error instanceof WebAssembly.RuntimeError)) throw error;
      this.#engine = this.#fonts = undefined;
      throw new Error(`The PNG engine stopped (${error.message}). The drawing or its pictures may need more memory than there is.`, { cause: error });
    }
  }

  // One set of faces is kept, the last one used: an edge server has little memory, and a deck draws with one set.
  #database(engine, faces, defaultFontFamily) {
    const known = this.#fonts;
    if (known && known.defaultFontFamily === defaultFontFamily && known.data.length === faces.length && known.data.every((data, index) => data === faces[index].data)) return known;
    if (known) engine.fonts_free(known.database);
    this.#fonts = undefined;
    const database = engine.fonts_new(), names = [];
    const add = data => {
      engine.fonts_add(database, ...give(engine, data));
      while (names.length < engine.fonts_count(database)) names.push(decode(result(engine, engine.fonts_families(database, names.length)).bytes).split("\n"));
    };
    const repaired = [];
    for (const { data } of faces) {
      const index = names.length;
      add(data);
      const fixed = names[index]?.some(isColorFamily) ? repairColorFont(data) : null;
      if (!fixed) continue;
      repaired.push(fixed);
      engine.fonts_remove(database, index);
      names.splice(index, 1);
    }
    repaired.forEach(add);
    const family = standInFamily(names, defaultFontFamily);
    engine.fonts_generic(database, ...text(engine, family));
    this.#fonts = { database, family, defaultFontFamily, data: faces.map(face => face.data) };
    return this.#fonts;
  }
}

const encoder = new TextEncoder(), decoder = new TextDecoder();
const decode = bytes => decoder.decode(bytes);

/** Bytes copied into the engine, which frees them: the pointer and the length its functions take. */
function give(engine, bytes) {
  const pointer = engine.allocate(bytes.length) >>> 0;
  new Uint8Array(engine.memory.buffer, pointer, bytes.length).set(bytes);
  return [pointer, bytes.length];
}
const text = (engine, value) => give(engine, encoder.encode(value));

function result(engine, output) {
  const start = engine.result_bytes(output) >>> 0;
  const bytes = new Uint8Array(engine.memory.buffer, start, engine.result_length(output)).slice();
  const failed = engine.result_failed(output), width = engine.result_width(output), height = engine.result_height(output);
  engine.result_free(output);
  if (failed) throw new Error(decode(bytes));
  return { bytes, width, height };
}
