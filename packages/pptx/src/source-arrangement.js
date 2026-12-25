// opf#1828: a slide made in PowerPoint keeps its own arrangement. The importer knows where every object it read was drawn; this module
// turns those boxes into an embedded layout record (`catalogs.custom.layouts.arrangement-N`) and pins each block to its region, so the
// blocks stay ordinary editable blocks and compose where they were.
//
// A layout is a grid of cuts that run all the way across their cell, so the record is found by cutting: the slide's content box is
// cut wherever no object is in the way, each part is cut again, and what is left empty becomes a `gap-N` region that keeps its room.
// Positions are whole steps of a grid over the content box, so edges that lined up in the file are one cut in the record and slides
// with the same arrangement share one record. A slide whose objects overlap has no such grid. The fewest text boxes that make room for one
// are set aside, to be drawn as overlay shapes at their exact place (floating-text.js); when that is not enough, `arrangeSlide` says why
// and changes nothing.
import {layoutFurniture, layoutTemplateIssues} from '@openpresentation/opf/composition';

const GRID_STEPS = [0.5, 1, 2]; // percent of the content box; a coarser grid has fewer distinct cuts (a record compiles to at most 12 x 12)
const MAX_DEPTH = 4; // region lists nest at most four levels
const DEFAULT_PADDING = 0.08;
const TOUCHING = 0.04; // boxes that overlap by at most this share of the slide are neighbors: they meet halfway
const TRIM = 0.35; // a text frame gives up to this share of its height or width to an object it runs under (frames are larger than their text)
const TEXT = new Set(['title', 'subtitle', 'text', 'list']);

const right = box => box.x + box.w, bottom = box => box.y + box.h;

/** The box an object's native shapes fill together, or undefined when one of them has none. */
function objectBox(sources, boxes, kind, size) {
  const found = (sources ?? []).map(key => boxes.get(key));
  if (!found.length || found.some(box => !box)) return undefined;
  const quarter = box => Math.abs(((box.rotation % 180) + 180) % 180 - 90) < 1;
  const drawn = found.map(box => {
    const turned = quarter(box) ? {...box, x: box.x + (box.w - box.h) / 2, y: box.y + (box.h - box.w) / 2, w: box.h, h: box.w} : box;
    // The region holds the text itself, which PowerPoint insets from the frame: at the sides, and at the edge its text stands on. The
    // room at the other edge stays, so a frame that fits its text in PowerPoint fits it here.
    const {insets} = turned;
    if (!insets || !TEXT.has(kind) || quarter(box) || turned.w <= insets.left + insets.right || turned.h <= insets.top + insets.bottom) return turned;
    const above = turned.anchor === 'top' ? insets.top : 0, below = turned.anchor === 'bottom' ? insets.bottom : 0;
    return {...turned, x: turned.x + insets.left, y: turned.y + above, w: turned.w - insets.left - insets.right, h: turned.h - above - below};
  });
  const x = Math.max(0, Math.min(...drawn.map(box => box.x))), y = Math.max(0, Math.min(...drawn.map(box => box.y)));
  const box = {x, y, w: Math.min(size.width, Math.max(...drawn.map(right))) - x, h: Math.min(size.height, Math.max(...drawn.map(bottom))) - y};
  return box.w > 0 && box.h > 0 ? {...box, anchor: TEXT.has(kind) ? found[0].anchor ?? 'top' : 'top', columns: found[0].columns ?? 1} : undefined;
}

/** Give up the empty part of a text frame that another object lies in: under text that stands at the top, over text at the foot, beside short lines. */
function vacate(text, other) {
  const need = text.room?.(text.w);
  if (!need) return false;
  if (text.anchor === 'top' && other.y - text.y >= need.height) { text.h = other.y - text.y; return true; }
  if (text.anchor === 'bottom' && bottom(text) - bottom(other) >= need.height) { text.h = bottom(text) - bottom(other); text.y = bottom(other); return true; }
  if (need.start && other.x - text.x >= need.width) { text.w = other.x - text.x; return true; }
  return false;
}

/** Whether a text frame trimmed to `box` would be too small for its text. */
const squeezes = (text, box) => text.room?.(box.w)?.height > box.h;

/**
 * Trim boxes that only just meet, or a text frame that runs a little under another object. Returns the first two objects that really overlap;
 * so do two of which one `floats` when a frame cut in height would be too low for its text (one cut at its side is text indented beside a picture).
 */
function separate(items, size, floats) {
  for (let i = 0; i < items.length; i += 1) for (let j = i + 1; j < items.length; j += 1) {
    const a = items[i], b = items[j];
    const across = Math.min(right(a), right(b)) - Math.max(a.x, b.x), down = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
    if (across <= 0 || down <= 0) continue;
    const cut = (at, length, total, amount) => {
      const [first, second] = a[at] + a[length] / 2 <= b[at] + b[length] / 2 ? [a, b] : [b, a];
      if (first[at] > second[at] || first[at] + first[length] > second[at] + second[length]) return false; // one lies within the other
      const room = item => TEXT.has(item.kind) && amount <= item[length] * TRIM;
      let share = amount / total <= TOUCHING ? 0.5 : undefined;
      if (share === undefined && (room(first) || room(second))) share = room(first) && room(second) ? 0.5 : room(first) ? 1 : 0;
      if (share === undefined || first[length] <= amount * share || second[length] <= amount * (1 - share)) return false;
      if (length === 'h' && [[first, share], [second, 1 - share]].some(([item, part]) => squeezes(item, {...item, [length]: item[length] - amount * part})) && (floats(first) || floats(second))) return false;
      first[length] -= amount * share;
      second[at] += amount * (1 - share);
      second[length] -= amount * (1 - share);
      return true;
    };
    const vertical = () => cut('y', 'h', size.height, down), horizontal = () => cut('x', 'w', size.width, across);
    if (!(down / size.height <= across / size.width ? vertical() || horizontal() : horizontal() || vertical()) && !vacate(a, b) && !vacate(b, a)) return [a, b];
  }
  return undefined;
}

/** Text taller than its frame runs past it in PowerPoint. The frame grows over that room where nothing else is, short of the footer. */
function grow(items, size) {
  for (const item of items) {
    const more = (item.room?.(item.w)?.height ?? 0) - item.h;
    if (more <= 0) continue;
    const beside = items.filter(other => other !== item && other.x < right(item) && right(other) > item.x);
    const free = {
      above: item.y - Math.max(size.height * 0.08, ...beside.filter(other => bottom(other) <= item.y + 0.5).map(bottom)),
      below: Math.min(size.height * 0.92, ...beside.filter(other => other.y >= bottom(item) - 0.5).map(other => other.y)) - bottom(item)
    };
    const share = {middle: 0.5, bottom: 1}[item.anchor] ?? 0;
    const up = Math.max(0, Math.min(free.above, more * share)), down = Math.max(0, Math.min(free.below, more * (1 - share)));
    item.y -= up;
    item.h += up + down;
  }
}

/** Cut `box` (grid units) into region entries that hold `items` at their places. Undefined when no straight cut separates them. */
function partition(items, box, names) {
  const axes = {column: ['y', 'h'], row: ['x', 'w']};
  const groupsAlong = direction => {
    const [at, length] = axes[direction], groups = [];
    for (const item of [...items].sort((a, b) => a[at] - b[at] || a.order - b.order)) {
      const last = groups.at(-1);
      if (last && item[at] < last.end) { last.items.push(item); last.end = Math.max(last.end, item[at] + item[length]); }
      else groups.push({items: [item], start: item[at], end: item[at] + item[length]});
    }
    return groups;
  };
  const split = (direction, depth) => {
    const [at, length] = axes[direction], groups = groupsAlong(direction), mark = names.count, end = box[at] + box[length];
    if (depth > MAX_DEPTH || (groups.length === 1 && groups[0].start === box[at] && groups[0].end === end)) return undefined;
    const regions = [];
    let cursor = box[at];
    const gap = to => { if (to > cursor) regions.push({name: `gap-${++names.count}`, size: to - cursor, max: 1, empty: 'keep'}); };
    for (const group of groups) {
      gap(group.start);
      const entry = partition(group.items, {...box, [at]: group.start, [length]: group.end - group.start}, names)(depth + 1);
      if (!entry) { names.count = mark; return undefined; }
      regions.push({...entry, size: group.end - group.start});
      cursor = group.end;
    }
    gap(end);
    return {direction, regions};
  };
  return depth => {
    const [only] = items;
    if (items.length === 1 && only.x === box.x && only.y === box.y && only.w === box.w && only.h === box.h) return {...only.region};
    // The direction that separates more objects first; the other when that one leads nowhere.
    const order = groupsAlong('row').length > groupsAlong('column').length ? ['row', 'column'] : ['column', 'row'];
    return split(order[0], depth) ?? split(order[1], depth);
  };
}

/** The composition of an arrangement's record. The header and footer are measured with it too: their size, and so their bands, follow its text floor. */
const layoutComposition = padding => ({gap: 0, padding, minFontSizePx: 8});

function record(items, frame, step, type) {
  const snap = value => Math.round(value / step) * step;
  const cells = items.map((item, order) => {
    const x = snap((item.x - frame.x) / frame.w * 100), y = snap((item.y - frame.y) / frame.h * 100);
    const cell = {...item, order, x, y, w: snap((right(item) - frame.x) / frame.w * 100) - x, h: snap((bottom(item) - frame.y) / frame.h * 100) - y};
    // A line of text thinner than one step still needs a cell.
    if (cell.w < step) { cell.w = step; cell.x = Math.min(cell.x, 100 - step); }
    if (cell.h < step) { cell.h = step; cell.y = Math.min(cell.y, 100 - step); }
    return cell;
  });
  const build = partition(cells, {x: 0, y: 0, w: 100, h: 100}, {count: 0});
  const root = build(1);
  if (!root) return undefined;
  // A lone object that fills the content box is a record of one region.
  const {direction, regions} = root.regions ? root : {direction: 'column', regions: [root]};
  const round = value => Math.round(value * 1e4) / 1e4;
  return {
    ...(type ? {type} : {}),
    design: {surface: 'none'},
    composition: layoutComposition(Object.fromEntries(Object.entries(frame.padding).map(([side, value]) => [side, round(value)]))),
    direction, regions
  };
}

/**
 * The layout record that draws a slide's objects where the file has them, and the region of each block:
 * `{record, regions, columns}` (the text columns of each block's shape), or `{reason}` when the slide cannot keep its arrangement.
 *
 * `sources` are the slide's recorded native sources, `boxes` the slide's `slideShapeBoxes`, `size` the slide in the same px, `core` the
 * slide's resolved core context (its header and footer), `type` the record's layout type, `rtl` whether the layout mirrors and `heights`
 * the least height of a heading, by name: PowerPoint draws a title taller than its frame past the frame, away from the edge it stands on.
 * `room(index, width)` is the least room of a text block's words, `{width, height, start}`, or undefined when it is not known.
 * `mayFloat` are the blocks that can be overlay shapes, by index, with the order they are set aside in (text before pictures); `floating` in the result those that are not in the record. The
 * block at `behind` is the slide's background and has no place in it either.
 */
export function arrangeSlide(slide, {mayFloat = new Map(), floating = [], behind, ...options}) {
  const aside = new Set(floating);
  for (;;) {
    const {move, ...result} = arrange(slide, {...options, aside, behind, mayFloat});
    if (result.record) return {...result, floating: [...aside].sort((a, b) => a - b)};
    if (move === undefined) return result;
    aside.add(move);
  }
}

/** One try, without the blocks set `aside`. A result without a record names the block whose moving aside could make room (`move`). */
function arrange(slide, {sources, boxes, size, core, type, rtl = false, heights = {}, aside, behind, mayFloat, room}) {
  const objects = [
    ...['title', 'subtitle'].filter(name => slide[name] !== undefined).map(name => ({name, kind: name, keys: sources?.[name]})),
    // An empty text box draws nothing and needs no place.
    ...(slide.blocks ?? []).flatMap((block, index) => aside.has(index) || index === behind || (block.type === 'text' && block.text === '') ? [] : [{name: `block-${index + 1}`, index, kind: block.type, keys: sources?.blocks[index]?.sources}])
  ];
  if (!objects.length) return {reason: 'it has no title or content'};
  const items = [];
  for (const {name, kind, keys, index} of objects) {
    const box = objectBox(keys, boxes, kind, size);
    if (!box) return {reason: 'an object has no position in the file or lies outside the slide'};
    const heading = name === 'title' || name === 'subtitle', more = (heights[name] ?? 0) - box.h;
    if (more > 0) {
      const foot = Math.min(size.height, bottom(box) + more * {top: 1, middle: 0.5, bottom: 0}[box.anchor]);
      box.y = Math.max(0, foot - box.h - more);
      box.h = foot - box.y;
    }
    items.push({...box, ...(rtl ? {x: size.width - right(box)} : {}), kind, ...(index !== undefined && TEXT.has(kind) && !rtl ? {room: width => room?.(index, width)} : {}), region: {name, anchor: {y: box.anchor}, ...(heading ? {} : {max: 1, empty: 'keep'})}});
  }
  // The smallest text box among some objects, else the smallest picture: moving a label out of the grid costs less than moving a paragraph.
  const indexOf = item => Number(/^block-(\d+)$/.exec(item.region.name)?.[1]) - 1;
  const smallest = found => found.map(item => ({area: item.w * item.h, index: indexOf(item)})).filter(item => mayFloat.has(item.index)).sort((a, b) => mayFloat.get(a.index) - mayFloat.get(b.index) || a.area - b.area)[0]?.index;
  const clash = separate(items, size, item => mayFloat.has(indexOf(item)));
  if (clash) return {reason: 'objects overlap', move: smallest(clash)};
  grow(items, size);

  // The content box: the default margins, or less where an object reaches further out. The header and footer keep their bands, which
  // follow the top and bottom margins; an object that reaches into a band pushes it toward the slide's edge.
  const short = Math.min(size.width, size.height);
  const margin = distance => Math.max(0, Math.min(DEFAULT_PADDING, distance / short));
  const padding = {
    top: margin(Math.min(...items.map(item => item.y))), bottom: margin(size.height - Math.max(...items.map(bottom))),
    start: margin(Math.min(...items.map(item => item.x))), end: margin(size.width - Math.max(...items.map(right)))
  };
  const frameOf = padding => {
    const furniture = layoutFurniture(core.slide, {...core.options, layout: {composition: layoutComposition(padding)}});
    const scale = size.height / core.options.height;
    const top = Math.max(padding.top * short, furniture.configured ? furniture.headerBottom * scale : 0);
    const foot = Math.min(size.height - padding.bottom * short, furniture.configured ? furniture.footerTop * scale : size.height);
    return {x: padding.start * short, y: top, w: size.width - (padding.start + padding.end) * short, h: foot - top, padding};
  };
  const over = frame => ({top: Math.max(0, frame.y - Math.min(...items.map(item => item.y))), bottom: Math.max(0, Math.max(...items.map(bottom)) - frame.y - frame.h)});
  let frame = frameOf(padding), excess = over(frame);
  if (excess.top > 0.5 || excess.bottom > 0.5) {
    if (excess.top > 0.5) padding.top = 0;
    if (excess.bottom > 0.5) padding.bottom = 0;
    frame = frameOf(padding);
  }
  for (const item of items) {
    const top = Math.max(item.y, frame.y), foot = Math.min(bottom(item), frame.y + frame.h), lost = item.h - (foot - top);
    if (foot - top <= 0 || (lost / size.height > TOUCHING && !(TEXT.has(item.kind) && lost <= item.h * TRIM))) return {reason: 'an object covers the header or footer', move: smallest([item])};
    item.y = top; item.h = foot - top;
  }

  const placed = (slide.blocks ?? []).map((_, index) => items.find(item => item.region.name === `block-${index + 1}`));
  for (const step of GRID_STEPS) {
    const found = record(items.map(item => ({...item})), frame, step, type);
    if (found && !layoutTemplateIssues(found).length) return {record: found, regions: placed.map(item => item?.region.name), columns: placed.map(item => item?.columns)};
  }
  return {reason: 'its arrangement does not fit a layout grid', move: smallest(items)};
}
