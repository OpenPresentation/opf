// A cover keeps the place of its words. OPF composes a slide by itself: headings at the top, a lone heading in the middle. A slide whose
// title stands elsewhere, such as a cover with its title beside the subject of a picture, gets a layout record of its own
// (`catalogs.custom.layouts.arrangement-N`, as fromPptx writes them): rows down the slide, one frame in each, and the empty room between
// them as regions that keep it. The words stay the slide's title, subtitle and text.

/** Frames that run into one another by at most this share of the slide's height meet halfway. */
const TOUCHING = 0.08;
/** A title whose middle is below this share of the slide's height is not at the top. */
const LOW_TITLE = 0.3;
/** The most rows, or columns, of an OPF layout. */
const MAX_TRACKS = 12;
const SNAP = 0.012;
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

/** Frames in the groups they form along one direction: a group's frames overlap there, and frames that only touch are moved apart. */
function groupsOf(frames, [from, to]) {
  const groups = [];
  for (const frame of [...frames].sort((a, b) => a[from] + a[to] - b[from] - b[to])) {
    const last = groups[groups.length - 1], over = last ? last.to - frame[from] : 0;
    if (!last || over <= Math.min(TOUCHING, (last.to - last.from) / 2, (frame[to] - frame[from]) / 2)) {
      if (over > 0) {
        const middle = frame[from] + over / 2;
        for (const item of last.items) item[to] = Math.min(item[to], middle);
        last.to = frame[from] = middle;
      }
      groups.push({ from: frame[from], to: frame[to], items: [frame] });
    } else { last.items.push(frame); last.from = Math.min(last.from, frame[from]); last.to = Math.max(last.to, frame[to]); }
  }
  return groups;
}

/** Edges of frames that all but meet are one edge: the layout stays small. */
function snapped(frames) {
  for (const keys of [DOWN, ACROSS]) {
    let last = -1;
    for (const { frame, key } of frames.flatMap((frame) => keys.map((key) => ({ frame, key }))).sort((a, b) => a.frame[a.key] - b.frame[b.key])) {
      const other = keys[0] === key ? keys[1] : keys[0];
      if (frame[key] - last < SNAP && Math.abs(last - frame[other]) > SNAP) frame[key] = last;
      else last = frame[key];
    }
  }
  return frames;
}

/** Where regions cut the slide along one direction, from 0 to 1. OPF makes one grid of them all. */
function cuts(regions, along, direction, from = 0, to = 1) {
  const total = regions.reduce((sum, region) => sum + region.size, 0), found = [];
  let at = from;
  for (const region of regions) {
    const end = direction === along ? at + ((to - from) * region.size) / total : to;
    if (region.regions) found.push(...cuts(region.regions, along, region.direction, direction === along ? at : from, end));
    if (direction === along) { at = end; found.push(end); }
  }
  return found;
}
/** Whether OPF takes the grid that regions make. */
const small = (regions) => ['column', 'row'].every((along) => new Set(cuts(regions, along, 'column').map((cut) => Math.round(cut * 1e4))).size <= MAX_TRACKS);
const DOWN = ['from', 'to'], ACROSS = ['start', 'end'];

/** Regions that hold the frames where they stand: rows, then the columns of each row, and so on. Undefined for frames that cross one another. */
function regionsOf(frames, direction, gap, depth = 0) {
  if (depth > 4) return undefined;
  const keys = direction === 'column' ? DOWN : ACROSS, groups = groupsOf(frames, keys), other = direction === 'column' ? 'row' : 'column', spans = [];
  if (depth > 0 && frames.length > 1 && groups.length === 1) return undefined;
  for (const { from, to, items } of groups) {
    const [only] = items, crossKeys = direction === 'column' ? ACROSS : DOWN, whole = items.length === 1 && depth > 0 && share(only[crossKeys[0]]) <= 0 && share(only[crossKeys[1]]) >= 100;
    if (share(to - from) < 1) return undefined;
    if (whole) { spans.push({ from, to, region: only.region }); continue; }
    // What is inside a group is measured in the group.
    const inside = items.map((item) => ({ ...item, [keys[0]]: (item[keys[0]] - from) / (to - from), [keys[1]]: (item[keys[1]] - from) / (to - from) })), regions = regionsOf(inside, other, gap, depth + 1);
    if (!regions) return undefined;
    spans.push({ from, to, region: { direction: other, regions } });
  }
  return track(spans, gap);
}

/**
 * The layout record that keeps a slide's frames in place, or undefined when the slide's own composition will do or the frames cross one
 * another. `frames` are `{ name, box, anchor }` of every title, subtitle and block of the slide, in points. `keep`: the frames stand beside
 * a drawing, so their place counts wherever the title is.
 */
export function arrangement(frames, size, { rtl = false, keep = false } = {}) {
  const title = frames.find((frame) => frame.name === 'title');
  if ((!title && !keep) || frames.some((frame) => !frame.box)) return undefined;
  const only = Boolean(title) && frames.every((frame) => frame.name === 'title' || frame.name === 'subtitle');
  if (!only && !keep && title.box.y + title.box.height / 2 < size.height * LOW_TITLE) return undefined;
  const limit = (value) => Math.min(Math.max(value, 0), 1);
  const placed = frames.map(({ name, box, anchor }) => {
    const left = limit(box.x / size.width), right = limit((box.x + box.width) / size.width), heading = name === 'title' || name === 'subtitle';
    return { from: limit(box.y / size.height), to: limit((box.y + box.height) / size.height), start: rtl ? 1 - right : left, end: rtl ? 1 - left : right, region: { name, anchor: { y: anchor }, ...(heading ? {} : { max: 1, empty: 'keep' }) } };
  });
  if (placed.some((frame) => share(frame.to - frame.from) < 1 || share(frame.end - frame.start) < 1)) return undefined;
  let gaps = 0;
  const regions = regionsOf(snapped(placed), 'column', () => `gap-${gaps += 1}`);
  if (!regions || !small(regions)) return undefined;
  return { ...(only ? { type: 'title' } : {}), direction: 'column', composition: { gap: 0, padding: 0, minFontSizePx: 8 }, regions };
}
