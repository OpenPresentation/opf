/**
 * Intrinsic aspect ratio (width / height) of an image source, read without fetching: an embedded
 * `data:` URI (PNG, JPEG, GIF, WebP, SVG), or an `asset:<id>` reference to one in `assets`.
 * Any other source (a URL or file path) has the size the host read for it (`ComposeSlideOptions.pictureSizes`, opf#1777) while a slide
 * is composed with one, and is undefined otherwise.
 *
 * Only a bounded prefix of the payload is decoded (never the whole of a multi-megabyte logo): 64 KiB, which
 * holds every PNG, GIF and WebP header and the root `<svg>` tag of any real SVG, then 1 MiB for a JPEG whose
 * start-of-frame segment sits behind large EXIF or ICC data. A JPEG whose frame header is still not inside
 * 1 MiB, or an SVG whose root tag is not inside 64 KiB, has no readable proportions (undefined, so a square
 * box). Results are memoized per source string, so a deck's repeated header image is read once.
 */
type Dimensions = {width: number; height: number};

/** opf#1777: the pixel size of a picture core cannot read (a file path or a web address), as shown (EXIF-corrected), or undefined when the host could not read it. */
export type PictureSizes = (src: string) => { width: number; height: number; /** An SVG picture (its user-unit size), which `auto` never crops. */ svg?: boolean } | undefined;

let hostSizes: PictureSizes | undefined;
/** Run `compose` with the host's picture sizes: every reading of a picture's proportions inside it asks `sizes` for a source core cannot read. Composition is synchronous, so the reader never outlives the call. */
export function withPictureSizes<T>(sizes: PictureSizes | undefined, compose: () => T): T {
  const before = hostSizes;
  hostSizes = typeof sizes === 'function' ? sizes : undefined;
  try { return compose(); } finally { hostSizes = before; }
}
function hostSize(source: string): (Dimensions & { svg: boolean }) | undefined {
  const size = hostSizes?.(source);
  return size && Number.isFinite(size.width) && Number.isFinite(size.height) && size.width > 0 && size.height > 0 ? { width: size.width, height: size.height, svg: size.svg === true } : undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function sourceOf(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  return isRecord(value) && typeof value.src === 'string' ? value.src : undefined;
}

/** Bytes decoded for the first read, and for a JPEG whose frame header was not inside them. */
const PREFIX_BYTES = 64 * 1024, JPEG_PREFIX_BYTES = 1024 * 1024;

/** The media type and at most `limit` leading bytes of a data URI payload. */
function dataBytes(uri: string, limit: number): {type: string; bytes: Uint8Array} | undefined {
  const match = /^data:([^;,]*)((?:;[^;,]*)*),/i.exec(uri);
  if (!match) return undefined;
  const type = (match[1] ?? '').toLowerCase(), start = match[0].length;
  try {
    if (/;base64/i.test(match[2] ?? '')) {
      // Four base64 characters are three bytes; slice slightly more than needed so whitespace inside the prefix cannot starve it.
      const chars = Math.ceil(limit / 3) * 4, text = uri.slice(start, start + chars + chars / 8).replace(/\s+/g, '').slice(0, chars);
      return {type, bytes: Uint8Array.from(atob(text.slice(0, text.length - (text.length % 4))), char => char.charCodeAt(0))};
    }
    // Percent-encoded text: cut the prefix before a partial %XX escape so the decode cannot fail on the cut.
    const prefix = uri.slice(start, start + limit).replace(/%[0-9a-f]?$/i, '');
    return {type, bytes: new TextEncoder().encode(decodeURIComponent(prefix))};
  } catch { return undefined; }
}

const at = (b: Uint8Array, i: number) => b[i] ?? 0;
const u16be = (b: Uint8Array, i: number) => (at(b, i) << 8) | at(b, i + 1);
const u32be = (b: Uint8Array, i: number) => ((at(b, i) << 24) | (at(b, i + 1) << 16) | (at(b, i + 2) << 8) | at(b, i + 3)) >>> 0;
const u16le = (b: Uint8Array, i: number) => at(b, i) | (at(b, i + 1) << 8);
const u24le = (b: Uint8Array, i: number) => at(b, i) | (at(b, i + 1) << 8) | (at(b, i + 2) << 16);
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

/** The EXIF Orientation (1 to 8) of an APP1 segment whose payload runs from `start` to `end`, when it has one. */
function exifOrientation(b: Uint8Array, start: number, end: number): number | undefined {
  if (end > b.length || ascii(b, start, 4) !== 'Exif' || at(b, start + 4) !== 0) return undefined;
  const tiff = start + 6, little = ascii(b, tiff, 2) === 'II';
  if (!little && ascii(b, tiff, 2) !== 'MM') return undefined;
  const u16 = (index: number) => little ? u16le(b, index) : u16be(b, index);
  const u32 = (index: number) => little ? (u16le(b, index) | (u16le(b, index + 2) << 16)) >>> 0 : u32be(b, index);
  const directory = tiff + u32(tiff + 4);
  if (directory + 2 > end) return undefined;
  for (let entry = 0, count = u16(directory); entry < count && directory + 2 + entry * 12 + 12 <= end; entry++) {
    const at12 = directory + 2 + entry * 12;
    if (u16(at12) === 0x0112) { const value = u16(at12 + 8); return value >= 1 && value <= 8 ? value : undefined; }
  }
  return undefined;
}

function rasterDimensions(b: Uint8Array): Dimensions | undefined {
  if (b.length >= 24 && u32be(b, 0) === 0x89504e47 && ascii(b, 12, 4) === 'IHDR') return {width: u32be(b, 16), height: u32be(b, 20)};
  if (b.length >= 10 && (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a')) return {width: u16le(b, 6), height: u16le(b, 8)};
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2, orientation = 1;
    while (i + 9 < b.length) {
      if (at(b, i) !== 0xff) { i++; continue; }
      const marker = at(b, i + 1);
      if (marker === 0xff) { i++; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      if (marker === 0xe1) orientation = exifOrientation(b, i + 4, i + 2 + u16be(b, i + 2)) ?? orientation;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const height = u16be(b, i + 5), width = u16be(b, i + 7);
        // EXIF orientations 5 to 8 turn the picture a quarter: the proportions shown are the stored ones swapped (WI-3: a contained
        // picture's frame follows them).
        return orientation >= 5 ? {width: height, height: width} : {width, height};
      }
      i += 2 + u16be(b, i + 2);
    }
    return undefined;
  }
  if (b.length >= 30 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const chunk = ascii(b, 12, 4);
    if (chunk === 'VP8X') return {width: u24le(b, 24) + 1, height: u24le(b, 27) + 1};
    if (chunk === 'VP8L' && at(b, 20) === 0x2f) { const bits = u16le(b, 21) | (u16le(b, 23) << 16); return {width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1}; }
    if (chunk === 'VP8 ') return {width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff};
  }
  return undefined;
}

function svgDimensions(text: string): Dimensions | undefined {
  const root = /<svg\b([^>]*)>/i.exec(text)?.[1];
  if (root === undefined) return undefined;
  const attribute = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(root)?.[1];
  // Absolute SVG lengths share CSS's 96 px/in convention. Font-relative or percentage
  // dimensions cannot establish a ratio without a host viewport/font; use viewBox instead.
  const length = (value: string | undefined): number | undefined => {
    const match = value && /^\s*([0-9]+(?:\.[0-9]+)?|\.[0-9]+)\s*(?:(px|pt|in|cm|mm)\s*)?$/i.exec(value);
    if (!match) return undefined;
    const number = Number(match[1]);
    const unit = (match[2] ?? 'px').toLowerCase();
    const pixels = number * (unit === 'pt' ? 96 / 72 : unit === 'in' ? 96 : unit === 'cm' ? 96 / 2.54 : unit === 'mm' ? 96 / 25.4 : 1);
    return Number.isFinite(pixels) ? pixels : undefined;
  };
  const width = length(attribute('width')), height = length(attribute('height'));
  if (width && height) return {width, height};
  const box = attribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if (box && box.length === 4 && box.every(Number.isFinite)) { const [, , width = 0, height = 0] = box; if (width > 0 && height > 0) return {width, height}; }
  return undefined;
}

const cache = new Map<string, Dimensions | undefined>(), CACHE_ENTRIES = 64;

function readDimensions(source: string): Dimensions | undefined {
  const first = dataBytes(source, PREFIX_BYTES);
  if (!first) return undefined;
  let dimensions: Dimensions | undefined;
  if (first.type.startsWith('image/svg')) dimensions = svgDimensions(new TextDecoder().decode(first.bytes));
  else {
    dimensions = rasterDimensions(first.bytes);
    // A JPEG with a large EXIF/ICC segment: read more, once. Other formats carry their size in the first bytes.
    if (!dimensions && first.bytes.length >= 2 && first.bytes[0] === 0xff && first.bytes[1] === 0xd8) {
      const more = dataBytes(source, JPEG_PREFIX_BYTES);
      if (more) dimensions = rasterDimensions(more.bytes);
    }
  }
  return dimensions && dimensions.width > 0 && dimensions.height > 0 ? dimensions : undefined;
}

/** The pixel size of a picture whose size is readable (SVG: its user-unit size): an embedded one, or one the host read (`withPictureSizes`). */
export function intrinsicImageSize(value: unknown, assets?: unknown): (Dimensions & { svg: boolean }) | undefined {
  let source = sourceOf(value);
  let drawn: Dimensions | undefined;
  for (let hop = 0; source?.startsWith('asset:') && hop < 8; hop++) {
    const asset: unknown = isRecord(assets) ? assets[source.slice(6)] : undefined, drawing = isRecord(asset) ? asset.drawing : undefined;
    // An asset with a drawing (drawing.ts) has the drawing's proportions while its file is not read.
    if (isRecord(drawing) && typeof drawing.light === 'string') drawn ??= svgDimensions(drawing.light);
    source = sourceOf(asset);
  }
  if (!source || source.startsWith('asset:')) return undefined;
  if (!source.startsWith('data:')) return hostSize(source) ?? (drawn && { ...drawn, svg: true });
  if (!cache.has(source)) {
    if (cache.size >= CACHE_ENTRIES) cache.delete(cache.keys().next().value as string);
    cache.set(source, readDimensions(source));
  }
  const size = cache.get(source);
  return size ? { ...size, svg: /^data:image\/svg/i.test(source) } : undefined;
}

/** Width / height of an embedded image, following `asset:<id>` references through `assets`; undefined when unreadable. */
export function intrinsicImageAspect(value: unknown, assets?: unknown): number | undefined {
  const size = intrinsicImageSize(value, assets);
  return size ? size.width / size.height : undefined;
}

/** The leading bytes a size is read from: every header, and a photo's frame behind a large EXIF or ICC segment (a multiple of three, so base64 needs no padding inside). */
const SIZE_BYTES = 3 * 350_000;
function bytesUri(bytes: Uint8Array, mediaType: unknown): string {
  const head = bytes.subarray(0, SIZE_BYTES);
  let binary = '';
  for (let start = 0; start < head.length; start += 0x8000) binary += String.fromCharCode(...head.subarray(start, start + 0x8000));
  return `data:${typeof mediaType === 'string' && mediaType ? mediaType : 'application/octet-stream'};base64,${btoa(binary)}`;
}

/**
 * opf#1777: `pictureSizes` from a host's image resolver, the function the preview and the PPTX export are given: `resolve` returns a picture as a
 * data URI, or as bytes with their media type (`{ data, mediaType }`), and its size is read from the header. Any other answer (nothing, an
 * address, a promise) or a throw leaves the size unknown. Ask again after the host's pictures change: nothing is kept here but what
 * composition itself keeps for a data URI.
 */
export function pictureSizesFrom(resolve: (src: string, context: { asset: { src: string }; path: string }) => unknown): PictureSizes {
  return src => {
    let found: unknown;
    try { found = resolve(src, { asset: { src }, path: '' }); } catch { return undefined; }
    if (typeof found === 'string') return found.startsWith('data:') ? intrinsicImageSize(found) : undefined;
    if (!isRecord(found)) return undefined;
    if (found instanceof Uint8Array) return intrinsicImageSize(bytesUri(found, undefined));
    if (found.data instanceof Uint8Array) return intrinsicImageSize(bytesUri(found.data, found.mediaType));
    return typeof found.data === 'string' && found.data.startsWith('data:') ? intrinsicImageSize(found.data) : undefined;
  };
}
