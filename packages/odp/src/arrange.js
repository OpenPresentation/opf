// A cover keeps the place of its words. OPF composes a slide by itself: headings at the top, a lone heading in the middle. A slide whose
// title stands elsewhere, such as a cover with its title beside the subject of a picture, gets a layout record of its own
// (`catalogs.custom.layouts.arrangement-N`, as fromPptx writes them): rows down the slide, one frame in each, and the empty room between
// them as regions that keep it. The words stay the slide's title, subtitle and text.

/** Frames that run into one another by at most this share of the slide's height meet halfway. */
const TOUCHING = 0.08;
/** A title whose middle is below this share of the slide's height is not at the top. */
const LOW_TITLE = 0.3;
const share = (value) => Math.round(value * 1000) / 10;

/** The sizes of a list of regions along one direction, with the empty room between them. `spans` are `{ from, to, region }` from 0 to 1. */
function track(spans, gap) {
  const regions = [];
  let at = 0;
  const room = (to) => { if (share(to - at) > 0) regions.push({ name: gap(), size: share(to - at), max: 1, empty: 'keep' }); };
  for (const { from, to, region } of spans) {
    room(from);
    regions.push({ ...region, size: share(to - from) });
    at = to;
  }
  room(1);
  return regions;
}

/**
 * The layout record that keeps a slide's frames in place, or undefined when the slide's own composition will do or the frames do not stand
 * one below another. `frames` are `{ name, box, anchor }` of every title, subtitle and block of the slide, in points.
 */
export function arrangement(frames, size, { rtl = false } = {}) {
  const title = frames.find((frame) => frame.name === 'title');
  if (!title || frames.some((frame) => !frame.box)) return undefined;
  const only = frames.every((frame) => frame.name === 'title' || frame.name === 'subtitle');
  if (!only && title.box.y + title.box.height / 2 < size.height * LOW_TITLE) return undefined;
  const limit = (value) => Math.min(Math.max(value, 0), 1);
  const rows = frames.map(({ name, box, anchor }) => {
    const left = limit(box.x / size.width), right = limit((box.x + box.width) / size.width);
    return { name, anchor, from: limit(box.y / size.height), to: limit((box.y + box.height) / size.height), start: rtl ? 1 - right : left, end: rtl ? 1 - left : right };
  }).sort((a, b) => a.from + a.to - b.from - b.to);
  for (let i = 1; i < rows.length; i++) {
    const over = rows[i - 1].to - rows[i].from;
    if (over <= 0) continue;
    if (over > TOUCHING) return undefined;
    rows[i - 1].to = rows[i].from += over / 2;
  }
  if (rows.some((row) => share(row.to - row.from) < 1 || share(row.end - row.start) < 1)) return undefined;
  let gaps = 0;
  const gap = () => `gap-${gaps += 1}`;
  const spans = rows.map(({ name, anchor, from, to, start, end }) => {
    const heading = name === 'title' || name === 'subtitle';
    return { from, to, region: { direction: 'row', regions: track([{ from: start, to: end, region: { name, anchor: { y: anchor }, ...(heading ? {} : { max: 1, empty: 'keep' }) } }], gap) } };
  });
  return { ...(only ? { type: 'title' } : {}), direction: 'column', composition: { gap: 0, padding: 0, minFontSizePx: 8 }, regions: track(spans, gap) };
}
