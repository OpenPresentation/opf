// The length and size of an MP4 clip, read from its header.
const u32 = (bytes, at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
const typeAt = (bytes, at) => String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);

/** The boxes of an MP4 between two offsets: `{type, start, end}` of each one's content. */
function* boxes(bytes, from, to) {
  for (let at = from; at + 8 <= to; ) {
    let size = u32(bytes, at), head = 8;
    if (size === 1) {
      if (at + 16 > to) return;
      size = u32(bytes, at + 8) * 2 ** 32 + u32(bytes, at + 12); head = 16;
    } else if (size === 0) size = to - at;
    if (size < head || at + size > to) return;
    yield { type: typeAt(bytes, at), start: at + head, end: at + size };
    at += size;
  }
}
const child = (bytes, parent, type) => [...boxes(bytes, parent.start, parent.end)].find((box) => box.type === type);

/** The length in seconds and the picture's size of an MP4, or undefined when the bytes are no MP4 with a picture. */
export function readMp4(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16 || typeAt(bytes, 0) !== 'ftyp') return undefined;
  const moov = child(bytes, { start: 0, end: bytes.length }, 'moov'), header = moov && child(bytes, moov, 'mvhd');
  if (!header || header.end - header.start < 32) return undefined;
  const wide = bytes[header.start] === 1, at = header.start + (wide ? 20 : 12), scale = u32(bytes, at), length = wide ? u32(bytes, at + 4) * 2 ** 32 + u32(bytes, at + 8) : u32(bytes, at + 4);
  if (!(scale > 0 && length > 0)) return undefined;
  for (const track of [...boxes(bytes, moov.start, moov.end)].filter((box) => box.type === 'trak')) {
    const own = child(bytes, track, 'tkhd');
    if (!own || own.end - own.start < 84) continue;
    // 16.16 numbers at the end of the header; a quarter turn in the matrix before them swaps the sides.
    const width = u32(bytes, own.end - 8) / 65536, height = u32(bytes, own.end - 4) / 65536, turned = u32(bytes, own.end - 44) === 0;
    if (width > 0 && height > 0) return { seconds: length / scale, ...(turned ? { width: height, height: width } : { width, height }) };
  }
  return undefined;
}
