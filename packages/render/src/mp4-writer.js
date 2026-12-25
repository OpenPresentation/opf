// opf#1865: an MP4 file from encoded H.264 and AAC (or Opus) samples: the index first, so a player starts before the whole file has arrived.
// ISO/IEC 14496-12 (the boxes), -15 (`avcC`), -1 (`esds`), and the Opus mapping (`dOps`).
const MOVIE_SCALE = 1000;
const text = (value) => Uint8Array.from(value, (character) => character.charCodeAt(0));
const u8 = (...values) => Uint8Array.from(values);
const u16 = (value) => u8((value >>> 8) & 255, value & 255);
const u32 = (value) => u8((value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255);
const u64 = (value) => join([u32(Math.floor(value / 2 ** 32)), u32(value % 2 ** 32)]);
const zeros = (count) => new Uint8Array(count);

function join(parts) {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.length; }
  return all;
}
const box = (type, ...parts) => { const body = join(parts); return join([u32(body.length + 8), text(type), body]); };
const full = (type, version, flags, ...parts) => box(type, u8(version, (flags >>> 16) & 255, (flags >>> 8) & 255, flags & 255), ...parts);
/** 32-bit numbers, thousands of them. */
function table(numbers) {
  const bytes = new Uint8Array(numbers.length * 4), view = new DataView(bytes.buffer);
  numbers.forEach((value, index) => view.setUint32(index * 4, value >>> 0));
  return bytes;
}
/** Equal neighbors as `[count, value]` pairs. */
function runs(values) {
  const out = [];
  for (const value of values) if (out.length && out.at(-1)[1] === value) out.at(-1)[0]++; else out.push([1, value]);
  return out;
}
const MATRIX = join([u32(0x10000), zeros(12), u32(0x10000), zeros(12), u32(0x40000000)]);

/** An MPEG-4 descriptor: tag, length, content. */
const descriptor = (tag, ...parts) => { const body = join(parts), size = body.length; return join([u8(tag, 0x80 | (size >>> 21), 0x80 | ((size >>> 14) & 127), 0x80 | ((size >>> 7) & 127), size & 127), body]); };

function sampleEntry({ kind, codec, width, height, channels, sampleRate, description }) {
  const head = join([zeros(6), u16(1)]);
  if (kind === "video") return box("avc1", head, zeros(16), u16(width), u16(height), u32(0x480000), u32(0x480000), zeros(4), u16(1), zeros(32), u16(24), u16(0xffff), box("avcC", description));
  const sound = join([head, zeros(8), u16(channels), u16(16), zeros(4), u32(sampleRate * 0x10000)]);
  if (codec === "opus") {
    // `OpusHead` keeps its numbers little-endian; `dOps` has the same fields big-endian and starts at version 0.
    const head = description?.length >= 19 ? new DataView(description.buffer, description.byteOffset) : undefined;
    return box("Opus", sound, box("dOps", u8(0, channels), u16(head ? head.getUint16(10, true) : 312), u32(sampleRate), u16(0), u8(0)));
  }
  return box("mp4a", sound, full("esds", 0, 0, descriptor(3, u16(0), u8(0), descriptor(4, u8(0x40, 0x15), zeros(11), descriptor(5, description)), descriptor(6, u8(2)))));
}

/**
 * The file's parts, in order, for a `Blob`. A track is `{ kind: "video" | "audio", scale, samples, width, height, channels, sampleRate, codec,
 * description }`; a sample `{ data, time, duration, key }` in decoding order, its times in `scale` units per second.
 */
export function writeMp4(tracks) {
  // Half a second of each track in turn, so a player reads picture and sound together.
  const chunks = [];
  tracks.forEach((track, index) => {
    // Pictures may be stored in another order than they are shown: they decode at the sorted times and `ctts` has the difference.
    track.decode = track.samples.map((sample) => sample.time).sort((a, b) => a - b);
    let open;
    track.samples.forEach((sample, at) => {
      const start = track.decode[at] / track.scale;
      if (!open || start - open.start >= 0.5) chunks.push(open = { track: index, start, samples: [] });
      open.samples.push(sample);
    });
  });
  chunks.sort((a, b) => a.start - b.start || a.track - b.track);
  const size = chunks.reduce((sum, chunk) => sum + chunk.samples.reduce((total, sample) => total + sample.data.length, 0), 0);
  const wide = size > 0xf0000000;

  const moov = (base) => {
    const offsets = tracks.map(() => []);
    let at = base;
    for (const chunk of chunks) { offsets[chunk.track].push(at); for (const sample of chunk.samples) at += sample.data.length; }
    const lengthOf = (track) => track.samples.reduce((end, sample) => Math.max(end, sample.time + sample.duration), 0);
    const seconds = Math.max(...tracks.map((track) => lengthOf(track) / track.scale)), movie = Math.round(seconds * MOVIE_SCALE);
    return box("moov",
      full("mvhd", 1, 0, zeros(16), u32(MOVIE_SCALE), u64(movie), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(tracks.length + 1)),
      ...tracks.map((track, index) => {
        const video = track.kind === "video", { samples, decode } = track, length = lengthOf(track), own = chunks.filter((chunk) => chunk.track === index);
        const steps = runs(decode.map((time, at) => (at + 1 < decode.length ? decode[at + 1] : length) - time));
        const shifts = runs(samples.map((sample, at) => sample.time - decode[at])), shifted = shifts.some(([, shift]) => shift !== 0);
        const groups = [];
        own.forEach((chunk, at) => { if (groups.at(-1)?.[1] !== chunk.samples.length) groups.push([at + 1, chunk.samples.length, 1]); });
        const keys = samples.flatMap((sample, at) => (sample.key ? [at + 1] : []));
        return box("trak",
          full("tkhd", 1, 3, zeros(16), u32(index + 1), zeros(4), u64(Math.round((length / track.scale) * MOVIE_SCALE)), zeros(8), u16(0), u16(0), u16(video ? 0 : 0x100), u16(0), MATRIX, u32((video ? track.width : 0) * 0x10000), u32((video ? track.height : 0) * 0x10000)),
          box("mdia",
            full("mdhd", 1, 0, zeros(16), u32(track.scale), u64(length), u16(0x55c4), u16(0)), // 0x55c4: no language
            full("hdlr", 0, 0, zeros(4), text(video ? "vide" : "soun"), zeros(12), text(video ? "Slides\0" : "Sound\0")),
            box("minf", video ? full("vmhd", 0, 1, zeros(8)) : full("smhd", 0, 0, zeros(4)), box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))),
              box("stbl",
                full("stsd", 0, 0, u32(1), sampleEntry(track)),
                full("stts", 0, 0, u32(steps.length), table(steps.flat())),
                ...(shifted ? [full("ctts", 1, 0, u32(shifts.length), table(shifts.flat()))] : []),
                ...(video ? [full("stss", 0, 0, u32(keys.length), table(keys))] : []),
                full("stsc", 0, 0, u32(groups.length), table(groups.flat())),
                full("stsz", 0, 0, u32(0), u32(samples.length), table(samples.map((sample) => sample.data.length))),
                wide ? full("co64", 0, 0, u32(own.length), table(offsets[index].flatMap((offset) => [Math.floor(offset / 2 ** 32), offset % 2 ** 32]))) : full("stco", 0, 0, u32(own.length), table(offsets[index]))))));
      }));
  };
  const type = box("ftyp", text("isom"), u32(0x200), text("isomiso2avc1mp41"));
  const mdat = wide ? join([u32(1), text("mdat"), u64(size + 16)]) : join([u32(size + 8), text("mdat")]);
  const base = type.length + moov(0).length + mdat.length;
  return [type, moov(base), mdat, ...chunks.flatMap((chunk) => chunk.samples.map((sample) => sample.data))];
}
