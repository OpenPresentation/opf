// opf#1828, part 3: a text box that has no place in a slide's layout grid (it lies over a chart, a picture or other text, or stands among
// too many labels) is an overlay shape at its exact position, with its text and formatting, and so is a picture that lies over another object
// (FR-24). Any other block stays one.
import {INHERITED} from './body-text-import.js';
import {drawsLook, placement, readShape, settleLayers, shapePadding, shapeText} from './shape-import.js';

const EMU = 9525; // per px
const FIELDS = new Set(['type', 'text', 'align']);
const PICTURE_FIELDS = new Set(['type', 'image', 'fit']);
const DIRECTIONS = {vert: 'vertical', eaVert: 'vertical', mongolianVert: 'vertical', vert270: 'vertical270', wordArtVert: 'stacked'};
const right = box => box.x + box.w, bottom = box => box.y + box.h;
const round = (value, digits = 6) => Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * The slide's blocks that can be overlay shapes, by index, with the order they are taken in: 0 plain text from one text box whose formatting is
 * known (`texts`, takeInherited), 1 a plain upright picture.
 */
export function mayFloat(slide, {sources, boxes, texts}) {
  const known = new Set((texts ?? []).map(text => text.block));
  return new Map((slide.blocks ?? []).flatMap((block, index) => {
    const keys = sources?.blocks[index]?.sources ?? [];
    if (block.type === 'image') return Object.keys(block).every(key => PICTURE_FIELDS.has(key)) && keys.length === 1 && keys[0].startsWith('pic:') && boxes.has(keys[0]) && !boxes.get(keys[0]).rotation ? [[index, 1]] : [];
    return block.type === 'text' && known.has(index) && Object.keys(block).every(key => FIELDS.has(key)) && keys.length === 1 && keys[0].startsWith('sp:') && boxes.has(keys[0]) ? [[index, 0]] : [];
  }));
}

const GENEROUS = {char: 0.62, line: 1.35}, CLOSE = {char: 0.54, line: 1.2}; // of the font size

/** An estimate of the room a text's runs take in px, broken at `width`. */
function roomFor(runs, width, {char: wide, line: tall}) {
  const lines = [{width: 0, size: 0}];
  for (const {text, fontSize = 18} of runs) text.split('\n').forEach((part, index) => {
    if (index) lines.push({width: 0, size: 0});
    const line = lines.at(-1), size = fontSize * 4 / 3;
    line.width += [...part].reduce((sum, char) => sum + (char.codePointAt(0) >= 0x2e80 ? 1 : wide), 0) * size;
    line.size = Math.max(line.size, size);
  });
  const word = Math.max(...runs.flatMap(({text, fontSize = 18, bold}) => text.split(/\s+/).map(part => part.length * fontSize * 4 / 3 * (bold ? wide * 1.12 : wide))));
  return {word, width: Math.max(...lines.map(line => line.width)), height: lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.width / Math.max(1, width))) * (line.size || 24) * tall, 0)};
}

/** The least room of the words of the block at `index` of the slide at a width, by a closer estimate (`texts`: takeInherited's), or undefined when its formatting is not known. */
export function textRoom(texts, slide, index, width) {
  const taken = (texts ?? []).filter(text => text.block === index);
  if (!taken.length) return undefined;
  // A list's blank entries, and the ones with all their formatting of their own, are not among the texts; a blank one is as tall as the entry before it.
  const own = [...taken];
  let size;
  for (const [at, item] of (slide.blocks[index].items ?? []).entries()) {
    const runs = taken.find(({path}) => path[1] === at)?.runs ?? (Array.isArray(item) ? item : typeof item === 'string' ? [{text: item, fontSize: size}] : undefined);
    if (runs && !taken.some(({path}) => path[1] === at)) own.push({runs});
    size = runs?.map(run => run.fontSize ?? run[INHERITED]?.style.fontSize).findLast(Boolean) ?? size;
  }
  const parts = own.map(({runs}) => roomFor(runs.map(run => ({text: run?.text ?? run, fontSize: run?.fontSize ?? run?.[INHERITED]?.style.fontSize})), width, CLOSE));
  return {width: Math.max(...parts.map(part => part.width)) + (own.length > 1 ? 48 : 0), height: parts.reduce((sum, part) => sum + part.height * (own.length > 1 ? 1.15 : 1), 0),
    start: own.every(({runs}) => runs.every(run => !run?.[INHERITED] || run[INHERITED].align === 'start'))};
}

/** The overlay entry of a text block, its box in the px of `size` (the slide), and whether it is behind the content that lies over it. */
export function overlayEntry(block, box, {size, scale, rtl, back}) {
  const align = block.align ?? 'start', {insets} = box;
  // Every run states its size: an overlay shape would otherwise choose one.
  const runs = (Array.isArray(block.text) ? block.text : [block.text]).map(run => (typeof run === 'string' ? {text: run} : run));
  const sized = runs.filter(run => run.fontSize !== undefined);
  const text = runs.map((run, index) => (run.fontSize !== undefined || !sized.length ? run : {...run, fontSize: (runs.slice(0, index).findLast(other => other.fontSize !== undefined) ?? sized[0]).fontSize}));
  // The box draws nothing, so it can be larger than the text box: text with faces a little wider than the file's then keeps its size instead of
  // shrinking. It grows where PowerPoint lets text run past its box: away from the edge the text stands on and, unwrapped or for a word wider than the box, from its side.
  let {x, y, w, h} = box;
  if (!box.rotation && !DIRECTIONS[box.vert]) {
    const need = roomFor(text, box.wrap ? w - insets.left - insets.right : Infinity, GENEROUS), left = align === 'center' ? 0.5 : (align === 'end') !== rtl ? 1 : 0;
    const wider = Math.max(0, (box.wrap ? need.word : need.width) + insets.left + insets.right - w), taller = Math.max(0, need.height + insets.top + insets.bottom - h);
    x -= wider * left; w += wider; y -= taller * ({middle: 0.5, bottom: 1}[box.anchor] ?? 0); h += taller;
  }
  const rotate = round(((box.rotation % 360) + 360) % 360, 3);
  return {
    x: round((rtl ? size.width - x - w : x) / size.width), y: round(y / size.height), width: round(w / size.width), height: round(h / size.height),
    shape: 'rect', style: 'none', text,
    ...(align !== 'center' ? {align} : {}), ...(box.anchor !== 'middle' ? {verticalAlign: box.anchor} : {}),
    ...(rotate ? {rotate} : {}), ...(DIRECTIONS[box.vert] ? {textDirection: DIRECTIONS[box.vert]} : {}),
    padding: shapePadding(Object.fromEntries(Object.entries(insets).map(([side, value]) => [side, round(value / scale, 4)])), rtl),
    ...(back ? {layer: 'back'} : {})
  };
}

/** The overlay entry of a picture block. */
const pictureEntry = (block, box, {size, rtl, back}) => ({
  x: round((rtl ? size.width - right(box) : box.x) / size.width), y: round(box.y / size.height), width: round(box.w / size.width), height: round(box.h / size.height),
  image: block.image, ...(block.fit && block.fit !== 'cover' ? {fit: block.fit} : {}), ...(back ? {layer: 'back'} : {})
});

const covers = (a, b) => {
  const across = Math.min(right(a), right(b)) - Math.max(a.x, b.x), down = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
  return across > 0 && down > 0 && across * down > 0.25 * Math.min(a.w * a.h, b.w * b.h);
};

/** A shape's text with the size and face of every run, its own or the one it takes from its layout, master and deck (`paragraphs`: the body reader's). */
export function sizedShapeText(paragraphs) {
  const sized = paragraphs?.map(paragraph => ({...paragraph, nativeFontScale: undefined, richText: !Array.isArray(paragraph.richText) ? paragraph.richText : paragraph.richText.map(run => {
    if (!run?.[INHERITED]) return run;
    const {[INHERITED]: {style}, ...own} = run, fontSize = own.fontSize ?? style.fontSize;
    return {...own, ...(fontSize !== undefined ? {fontSize} : {})};
  })}));
  return shapeText(sized, undefined, ['fontSize', 'fontFamily']);
}

/** On a slide that keeps its arrangement, the text of its shapes keeps its sizes too. */
export function keepShapeSizes(state) {
  for (const overlay of state?.overlays ?? []) if (overlay.index === undefined && overlay.entry.text !== undefined) overlay.entry.text = overlay.sizedText?.() ?? overlay.entry.text;
}

/**
 * The block that is the slide's background: a plain picture over the whole slide, behind everything else. `{index, background}` or undefined.
 * PowerPoint users place such a picture instead of setting a background; as a block it would leave no room for the content on it.
 */
export function pictureBackground(slide, {sources, boxes, size}) {
  const index = (slide.blocks ?? []).findIndex((block, at) => {
    const keys = sources.blocks[at]?.sources ?? [], box = boxes.get(keys[0]);
    if (block.type !== 'image' || keys.length !== 1 || !box || box.rotation || Object.keys(block).some(key => !['type', 'image', 'fit'].includes(key))) return false;
    if (box.x > size.width * 0.01 || box.y > size.height * 0.01 || right(box) < size.width * 0.99 || bottom(box) < size.height * 0.99) return false;
    return [...boxes.values()].every(other => other === box || other.z > box.z);
  });
  if (index < 0) return undefined;
  const {image} = slide.blocks[index], {src, alt, ...rest} = typeof image === 'string' ? {src: image} : image;
  return src === undefined || Object.keys(rest).length ? undefined : {index, background: {type: 'image', src, ...(alt ? {alt} : {}), fit: 'stretch', overlay: 'none'}};
}

/**
 * Turn the blocks at `indexes` into overlay shapes of the slide's import state (`context`), which joins them to the slide's other shapes in
 * their drawn order, and drop the block that became the background (`behind`). The remaining blocks move up, and so does everything the import still keeps by block index.
 */
export function floatText(slide, context, indexes, {boxes, size, rtl, behind}) {
  const leaving = behind === undefined ? indexes : [...indexes, behind];
  if (!leaving.length) return;
  const {signalSources: sources, shapeImport: state} = context, scale = Math.min(size.width, size.height) / 720, gone = new Set(leaving);
  const staying = [...sources.title, ...sources.subtitle, ...sources.blocks.flatMap((block, index) => (gone.has(index) ? [] : block.sources))].map(key => boxes.get(key)).filter(Boolean);
  // A shape between the content that stays and what leaves (a panel over the background picture, under a logo) can now be behind the content.
  settleLayers(staying.map(({x, y, w, h, z}) => ({z, frame: {x: x * EMU, y: y * EMU, cx: w * EMU, cy: h * EMU}})), {state, report: () => {}});
  for (const index of indexes) {
    const [key] = sources.blocks[index].sources, box = boxes.get(key);
    const nativeId = [...state.keys].find(([, value]) => value === key)?.[0];
    const over = staying.some(other => other.z > box.z && covers(box, other)), under = staying.some(other => other.z < box.z && covers(box, other));
    state.overlays.push({z: box.z, nativeId, name: state.names.get(nativeId) ?? 'text', entry: (slide.blocks[index].type === 'image' ? pictureEntry : overlayEntry)(slide.blocks[index], box, {size, scale, rtl, back: over && !under}), opaque: slide.blocks[index].type === 'image'});
    sources.roles.set(key, 'overlay');
  }
  if (behind !== undefined) sources.roles.set(sources.blocks[behind].sources[0], 'background');
  const moved = index => index - leaving.filter(other => other < index).length;
  slide.blocks = slide.blocks.filter((_, index) => !gone.has(index));
  sources.blocks = sources.blocks.filter((_, index) => !gone.has(index));
  context.inferredImageFits = (context.inferredImageFits ?? []).filter(index => !gone.has(index)).map(moved);
  if (!slide.blocks.length) delete slide.blocks;
}

/**
 * A placeholder's own frame (the fill, line and effects it has or inherits) is a shape behind its text: OPF's title, blocks and footer have none.
 * Added to the slide's import state, so the text's backdrop is known and the shape joins the others in their drawn order.
 */
export function placeholderFrames({signalSources: sources, shapeImport: state}, {boxes, size, rtl, mapping, format}) {
  const keys = new Set([...sources.title, ...sources.subtitle, ...sources.blocks.flatMap(block => block.sources), ...[...sources.roles].flatMap(([key, role]) => (role === 'furniture' ? [key] : []))]);
  const context = {width: size.width * EMU, height: size.height * EMU, scale: Math.min(size.width, size.height) / 720, rtl, mapping, format};
  for (const key of keys) {
    const box = boxes.get(key);
    if (!box?.frameProps || !drawsLook(box.frameProps).visible) continue;
    const frame = {x: box.x * EMU, y: box.y * EMU, cx: box.w * EMU, cy: box.h * EMU, rot: (box.rotation ?? 0) * 60000}, {fields} = readShape({props: box.frameProps, frame}, context);
    state.overlays.push({z: box.z - 0.5, name: key, entry: {...placement(frame, context), ...fields, decorative: true, layer: 'back'}, frame, opaque: false});
  }
}
