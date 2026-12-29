// What the bytes of a picture say about it, read without decoding it.

/** Format, the EXIF orientation of a JPEG or WebP, and for a JPEG its size and component count: the facts the PDF writer needs to pass a JPEG through. */
export function sniffImage(bytes) {
  const b = bytes;
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { format: "png" };
  if (b.length > 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return { format: "webp", orientation: webpOrientation(b) };
  if (b.length > 6 && ascii(b, 0, 3) === "GIF") return { format: "gif" };
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return { format: undefined };
  let orientation, width, height, channels;
  let adobe = false;
  for (let position = 2; position + 4 <= b.length;) {
    if (b[position] !== 0xff) { position++; continue; }
    const marker = b[position + 1];
    if (marker === 0xff) { position++; continue; }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { position += 2; continue; }
    if (marker === 0xd9 || marker === 0xda) break;
    const length = (b[position + 2] << 8) | b[position + 3];
    const start = position + 4;
    if (marker === 0xe1 && ascii(b, start, start + 4) === "Exif") orientation = exifOrientation(b, start + 6, position + 2 + length) ?? orientation;
    if (marker === 0xee && ascii(b, start, start + 5) === "Adobe") adobe = true;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      height = (b[start + 1] << 8) | b[start + 2]; width = (b[start + 3] << 8) | b[start + 4]; channels = b[start + 5];
    }
    position += 2 + length;
  }
  return { format: "jpeg", width, height, channels, orientation, space: channels === 4 || adobe ? "cmyk" : "srgb" };
}

function webpOrientation(b) {
  for (let at = 12; at + 8 <= b.length;) {
    const length = (b[at + 4] | (b[at + 5] << 8) | (b[at + 6] << 16) | (b[at + 7] << 24)) >>> 0, start = at + 8;
    // The chunk holds the TIFF data, with or without the header a JPEG puts before it.
    if (ascii(b, at, at + 4) === "EXIF") return exifOrientation(b, ascii(b, start, start + 4) === "Exif" ? start + 6 : start, Math.min(b.length, start + length));
    at = start + length + (length & 1);
  }
  return undefined;
}

function exifOrientation(b, tiff, end) {
  if (tiff + 8 > end) return undefined;
  const little = ascii(b, tiff, tiff + 2) === "II";
  const u16 = (at) => (little ? b[at] | (b[at + 1] << 8) : (b[at] << 8) | b[at + 1]);
  const u32 = (at) => (little ? (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0 : ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0);
  const directory = tiff + u32(tiff + 4);
  if (directory + 2 > end) return undefined;
  const entries = u16(directory);
  for (let index = 0; index < entries; index++) {
    const entry = directory + 2 + index * 12;
    if (entry + 12 > end) break;
    if (u16(entry) === 0x0112) return u16(entry + 8);
  }
  return undefined;
}

const ascii = (bytes, from, to) => String.fromCharCode(...bytes.subarray(from, to));
