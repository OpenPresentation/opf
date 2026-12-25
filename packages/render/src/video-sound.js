// opf#1865: the sound of a recorded deck: each clip's own, at its place on the timeline, at its speed with its pitch kept.

export const SAMPLE_RATE = 48000;

/**
 * `channels` (arrays of samples) played `speed` times as fast at the same pitch: overlapping windows of the input, each taken from where it
 * continues the one before it best (WSOLA).
 */
export function changeSpeed(channels, speed) {
  if (speed === 1 || !channels[0]?.length) return channels;
  const size = 1920, hop = size / 2, reach = 480, length = channels[0].length, out = Math.max(1, Math.round(length / speed));
  const fade = Float32Array.from({ length: size }, (_, at) => 0.5 - 0.5 * Math.cos((2 * Math.PI * at) / size));
  const mono = channels.length === 1 ? channels[0] : channels[0].map((value, at) => value + channels[1][at]);
  const result = channels.map(() => new Float32Array(out));
  for (let to = -hop, natural = 0; to < out; to += hop) {
    const ideal = Math.round(to * speed);
    let from = to > -hop ? ideal : to;
    if (to > -hop) {
      let best = -Infinity;
      for (let shift = -reach; shift <= reach; shift += 8) {
        let match = 0, energy = 1e-9;
        for (let at = 0; at < hop; at += 8) { const a = mono[natural + at] ?? 0, b = mono[ideal + shift + at] ?? 0; match += a * b; energy += b * b; }
        const score = match / Math.sqrt(energy);
        if (score > best) { best = score; from = ideal + shift; }
      }
    }
    for (const [index, channel] of channels.entries()) {
      const target = result[index];
      for (let at = Math.max(0, -to); at < size && to + at < out; at++) target[to + at] += (channel[from + at] ?? 0) * fade[at];
    }
    natural = from + hop;
  }
  return result;
}

/**
 * The mix from sample `from` on, `count` samples, two channels one after the other. A sound is `{ channels, start, end, loop }`, its times in
 * samples of the recording; a short fade at each cut keeps it from clicking.
 */
export function mix(sounds, from, count) {
  const out = new Float32Array(count * 2), edge = 240;
  for (const { channels, start, end, loop } of sounds) {
    const length = channels[0].length, stop = loop ? end : Math.min(end, start + length);
    if (!length || stop <= from || start >= from + count) continue;
    for (let side = 0; side < 2; side++) {
      const channel = channels[Math.min(side, channels.length - 1)];
      for (let at = Math.max(from, start); at < Math.min(from + count, stop); at++) {
        out[side * count + at - from] += channel[(at - start) % length] * Math.min(1, (at - start + 1) / edge, (stop - at) / edge);
      }
    }
  }
  for (let at = 0; at < out.length; at++) out[at] = Math.max(-1, Math.min(1, out[at]));
  return out;
}
