// opf#1945: the picture PowerPoint shows of a clip that has no preview: the preview's own placeholder, a play badge on the surface color with a
// thin border, drawn straight into a PNG. It holds no text (a font would have to be drawn), so the clip's name shows in the preview only.
import {strToU8, zlibSync} from 'fflate';

const rgb = hex => [0, 2, 4].map(at => Number.parseInt(hex.slice(at, at + 2), 16));

function chunk(type, data) {
  const out = new Uint8Array(data.length + 12), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(strToU8(type), 4);
  out.set(data, 8);
  let crc = ~0;
  for (let at = 4; at < data.length + 8; at++) { crc ^= out[at]; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  view.setUint32(data.length + 8, ~crc >>> 0);
  return out;
}

/** The PNG bytes of a `width` by `height` (reference pixels) placeholder; the colors are six-digit hex without `#`. */
export function clipPosterPng({width, height, surface, border, badge, play}) {
  const scale = Math.min(2, 1600 / Math.max(width, height)), w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const [ground, edge, disc, mark] = [surface, border, badge, play].map(rgb), raw = new Uint8Array(h * (1 + w * 3));
  // The badge is 72 px across as in the preview, and never more than half the picture; its triangle is 28 px on a side.
  const size = Math.min(72, Math.min(width, height) / 2) * scale, radius = size / 2, side = size * 28 / 72, line = Math.max(1, Math.round(scale));
  const cover = distance => Math.min(1, Math.max(0, distance + 0.5));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const framed = x < line || y < line || x >= w - line || y >= h - line;
    let color = framed ? edge : ground;
    const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2, inDisc = framed ? 0 : cover(radius - Math.hypot(dx, dy));
    if (inDisc > 0) {
      // The right-pointing triangle: left side at -side/2, tip at +side/2; the distance to its slanted sides is measured across them.
      const inMark = Math.min(cover(dx + side / 2), cover((side / 2 - dx - 2 * Math.abs(dy)) / Math.sqrt(5)));
      color = color.map((value, i) => { const under = value + (disc[i] - value) * inDisc; return Math.round(under + (mark[i] - under) * inMark); });
    }
    raw.set(color, y * (1 + w * 3) + 1 + x * 3);
  }
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, w); view.setUint32(4, h); head.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlibSync(raw, {level: 6})), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}
