import {sourceRunStyles, validateSourceRunStyles, restoreSourceRunStyles} from './source-run-styles.js';
import {isReveal} from './reveals.js';
import {BLOCK_SIZE_KEY, gridCells, isGridCell, normalizeBlockRule} from '@openpresentation/opf/composition';
// Content topology (spec-gap closure P1): the structure of a slide's content
// survives a PPTX round trip through the OPF_SLIDE_V1 record.
//
// PowerPoint has no native counterpart for OPF's content structure: nested
// groups, a root payload (`text`, `list` ...) versus `blocks`, a block's
// `region` (a layout region, or a cell of the slide grid such as `top:start`),
// block ids, block extensions and group composition. Import rebuilds flat blocks from the native shapes in reading
// order. The topology record stores the structure and the reference-pixel box
// of every leaf, taken from the same `composeSlide` geometry the exporter draws
// from. Import matches each imported block to the smallest stored leaf whose
// box contains the block's native bounds and rebuilds the authored form. The
// record holds ids, extensions, composition and boxes only: never text, images
// or payload values, which the native shapes supply.
//
// Record (stored as `content` in OPF_SLIDE_V1, `full` mode only):
//
//   Topology = {form: 'root', field, box?}                 // one root payload on the slide
//            | {form: 'root', fields: [{field, box?}]}     // root shorthand with several payloads
//            | {form: 'blocks', blocks: Node[]}
//            | {form: 'regions', regions: {[key]: Node}}   // 0.34 and earlier: key = a slide key that named a cell (`top:start`);
//                                                             // import rebuilds it as blocks whose `region` names the cell (OPF 0.35)
//   Node     = {t: 'group', id?, ext?, lock?, show?, comp?, typed?, pin?, in?, surf?, al?, rule?, blocks: Node[]}
//            | {t: 'leaf', k, id?, ext?, lock?, show?, typed?, pin?, in?, surf?, al?, rule?, typo?, bullets?, box?, lines?, wrap?, size?}   // box = [x, y, w, h] reference px, 1 decimal
//   pin = the block's authored `region` (a layout region pin, OPF 0.19 and RR-81, or a cell of the slide grid, OPF 0.35), restored onto the block
//   lock = the block's or group's authored `locked` (opf#1434), restored onto it
//   show = the block's or group's authored `reveal` (opf#250), restored onto it; src/reveals.js drops it when the slide's animations changed
//   surf = the block's or group's authored `surface` (FR-14, OPF 0.38: a preset name or a SurfaceStyle), restored onto it; a 0.37 file's
//          `emph` (its `emphasis`, LH-06) is read as the surface it became (true `emphasis`, false `none`)
//   typo = the block's own typography (FR-13): {fontWeight?, letterSpacing?, caps?, lineHeight?, paragraphSpacing?}, restored onto it; the
//          native runs carry the look, so a run key equal to the block's default comes back on the block alone
//   al  = the authored `align` (start, center or end, FR-17) of a group or of a text, quote or metric block, restored onto it. The native
//         paragraphs hold only the resolved alignment, which cannot tell a block's own align from its group's or the design's. A shape
//         block's align is read back from its paragraphs (shape-import.js) and is not stored here.
//   rule = the block's or group's authored `rule` (FR-18: 'above', 'below' or {position, color?, thickness?}), restored onto it; the
//          native line the exporter drew for it is consumed on import (src/title-rule.js)
//   size = a shape leaf's authored size (FR-21, the payload key BLOCK_SIZE_KEY), restored onto it; a picture's size is in its OPF_IMAGE_V1 tag
//   in  = the template region a root block was drawn in (RR-81): where its shapes are, for editors and diagnostics; never restored
//   typed = true when the authored block spelled out its `type`
//   bullets = true when the authored list block used the `bullets` key (import names every list `list`), also under `type: 'text'`
//   lines = N (>= 2) when a rich-text `text` payload exported as N native line
//           shapes that are soft wraps of one paragraph (no hard break between
//           them); import joins those N imported lines back into the one payload
//   wrap  = {lines: N, gaps} instead of `lines` when any line break was a hard
//           break (RR-09; an importer before RR-09 ignores `wrap` and keeps the
//           flat blocks rather than join lines without their separators). The
//           N native line shapes rebuild the authored runs exactly once joined
//           with gaps, the N - 1 separators between them: '' for a soft wrap
//           (nothing deleted), otherwise the whitespace the break held ("\n",
//           "\r\n", "\n\n" for a blank line, trimmed spaces); [whitespace, k]
//           when the first k characters end the previous line's last run (the
//           rest start the next one)
//
// Native line shapes of rich text carry no names or tags, so the lines are
// recorded here as a count and the separators as whitespace only: never a word.
// A payload whose runs cannot be shown to rebuild from the lines and separators
// exactly is not marked, and import keeps the flat blocks and its diagnostic.
//
// Tags are untrusted input: every field is type-, count- and depth-checked
// before use, and the rebuilt slide still has to validate with the document.

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isLock = value => value === true || value === false || value === 'design';
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

export const CONTENT_KINDS = Object.freeze(['text', 'list', 'image', 'video', 'chart', 'table', 'code', 'metric', 'quote', 'timeline', 'diagram', 'shape']);
export const ROOT_PAYLOAD_FIELDS = Object.freeze(['text', 'list', 'bullets', 'image', 'video', 'chart', 'table', 'code', 'metric', 'quote', 'timeline', 'diagram']);
// FR-08: an embed is stored as an `image` leaf, the kind a 0.36.0 importer reads back from its native parts (a picture, or a card of shapes); an
// `embed` kind would make that importer drop the whole slide record. Import reads an embed block into an `image` leaf (`compatible`).
const EMBED = 'embed';
// So is a 3D model.
const MODEL = 'model', AS_IMAGE = [EMBED, MODEL];
// The cells of a slide's grid (core `gridCells`): 0.34 stored a slide's cells as the `regions` form, keyed by them.
const CELL_PATTERN = /^[a-z]+(\+[a-z]+)*(:[a-z]+(\+[a-z]+)*)?$/;
// Groups nest at most this deep (a leaf inside three groups). Deeper structures
// are valid OPF but are not stored; the slide then imports as flat blocks.
export const MAX_GROUP_DEPTH = 3;
export const MAX_NODES = 256;
// Ids are any schema string up to this length (the empty string included); a
// longer id leaves the slide's topology unstored, and import rejects it the same way.
export const MAX_ID_LENGTH = 256;
// Native bounds may sit this far outside a stored leaf box (reference px).
export const BOX_TOLERANCE = 3;
// A template region name (OPF 0.19), as a `region` pin or the region a block was drawn in.
const REGION_NAME = /^[a-z][a-z0-9-]{0,63}$/;
// A block's `region`: a template region name, or (OPF 0.35) a cell of the slide grid.
const pinOf = value => typeof value === 'string' && (REGION_NAME.test(value) || isGridCell(value));

// FR-17: the values of a block's or group's `align`.
const ALIGNS = Object.freeze(['start', 'center', 'end']);
const kindOfField = field => field === 'list' || field === 'bullets' ? 'list' : field;
const isGroup = block => object(block) && (block.type === 'group' || (block.type === undefined && Array.isArray(block.blocks)));
const round1 = value => Math.round(value * 10) / 10;
export const MAX_WRAPPED_LINES = 1000;
// A break between two native lines holds only spaces, tabs and line endings: never words.
export const MAX_GAP_LENGTH = 256;
const GAP_CHARACTER = /^[ \t\r\n]$/;
const GAP_TEXT = /^[ \t\r\n]*$/;

const styleKey = run => JSON.stringify(Object.keys(run).filter(key => key !== 'text').sort().map(key => [key, run[key]]));
const sameRunStyle = (a, b) => styleKey(a) === styleKey(b);
const DECORATION = ['link', 'underline', 'strikethrough'];
/**
 * RR-105: the export draws an underline, link or strikethrough only to a line's last visible character, so the white space a decorated run
 * ends a native line with is a run of its own without the decoration (opf-pptx undecoratedLineEnd). At a seam, that space joins its run
 * again when the run goes on in the next line (`next`, the next line's first run, has its style). `left` is the joined runs so far, as
 * run objects; it is changed in place. Returns whether it joined.
 */
export function rejoinDetachedSpace(left, next) {
  // A plain space may have been read as a string.
  const space = typeof left.at(-1) === 'string' ? {text: left.at(-1)} : left.at(-1), run = left.at(-2);
  if (!space || !run || !next || typeof space !== 'object' || typeof run !== 'object' || typeof next !== 'object') return false;
  if (typeof space.text !== 'string' || !/^[ \t]+$/.test(space.text) || !DECORATION.some(key => run[key] !== undefined && run[key] !== false) || !sameRunStyle(run, next)) return false;
  // The space has the run's look without its decoration; a link's own color (the hyperlink color) is the link's, not the run's.
  const ignored = key => DECORATION.includes(key) || key.startsWith('_opf') || (key === 'color' && run.link !== undefined);
  const look = value => Object.fromEntries(Object.entries(value).filter(([key]) => !ignored(key)));
  if (!sameRunStyle(look(run), look(space))) return false;
  run.text += space.text;
  left.pop();
  return true;
}
// Adjacent runs that differ only in text are one run: a wrap or a break cut them apart, nothing else did.
function normalizeRuns(runs) {
  const merged = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = merged.at(-1);
    if (last && sameRunStyle(last, run)) last.text += run.text;
    else merged.push({...run});
  }
  return merged;
}
const gapParts = gap => Array.isArray(gap) ? {text: gap[0], keep: gap[1]} : {text: gap ?? '', keep: 0};

/**
 * The lines' text joined in order. `gaps[i]` is what separates line i from line
 * i + 1: '' for a soft wrap, the whitespace a hard break held otherwise. A gap
 * is a string (it starts the next line's first run) or [text, keep] (its first
 * `keep` characters end the previous line's last run). Runs are never invented
 * or dropped; at a seam the last run of one line and the first of the next
 * merge when they differ only in text (a run the wrap cut in two), the same
 * way a rejoined list does.
 */
export function joinWrappedText(parts, gaps = []) {
  if (parts.every(part => typeof part === 'string')) return parts.reduce((text, part, index) => text + (index ? gapParts(gaps[index - 1]).text : '') + part, '');
  const joined = [];
  parts.forEach((part, index) => {
    const runs = (typeof part === 'string' ? [{text: part}] : part).map(run => ({...run}));
    if (index) {
      rejoinDetachedSpace(joined, runs[0]);
      const {text, keep} = gapParts(gaps[index - 1]);
      const last = joined.at(-1);
      if (last && keep) last.text += text.slice(0, keep);
      if (text.length > keep && runs.length) runs[0].text = text.slice(keep) + runs[0].text;
    }
    runs.forEach((run, position) => {
      const last = joined.at(-1);
      if (position === 0 && last && sameRunStyle(last, run)) last.text += run.text;
      else joined.push(run);
    });
  });
  return joined;
}

/**
 * Walk the native line fragments of `value` (a string or authored runs): the character range each non-empty line covers
 * and the whitespace each break deleted. Undefined when the lines do not account for the source exactly (leading or
 * trailing whitespace outside the lines, dropped or changed characters, fragments of one line not contiguous, a break
 * that is not whitespace or is too long). `gaps` is the separator list that rebuilds the authored runs from the lines
 * (plain strings, or split [text, keep] entries when a break straddles two styles) and is undefined when no form of it
 * can be shown to; `breaks` are the plain whitespace strings. `indexes` are the positions in `lines` of the non-empty ones.
 */
function analyzeLines(value, lines) {
  if (!Array.isArray(lines) || lines.length > MAX_WRAPPED_LINES) return undefined;
  const authored = Array.isArray(value) ? value : typeof value === 'string' ? [value] : null;
  if (!authored) return undefined;
  const runs = [];
  for (const run of authored) {
    const text = typeof run === 'string' ? run : object(run) ? run.text : undefined;
    if (typeof text !== 'string') return undefined;
    runs.push(typeof run === 'string' ? {text} : run);
  }
  const source = runs.map(run => run.text).join('');
  let position = 0;
  const spans = [], breaks = [], indexes = [];
  for (const [lineIndex, line] of lines.entries()) {
    if (!Array.isArray(line?.fragments)) return undefined;
    if (!line.fragments.length) continue;
    const span = {start: position, end: position};
    for (const [index, fragment] of line.fragments.entries()) {
      // RR-34: a citation/footnote marker is generated text with no source range; it never starts a line.
      if (fragment?.kind === 'marker') continue;
      const text = fragment?.text;
      if (typeof text !== 'string' || !text) return undefined;
      let at = position;
      // The first fragment of a line after the first may follow whitespace the break deleted.
      if (index === 0 && spans.length) {
        while (!source.startsWith(text, at)) {
          if (at - position >= MAX_GAP_LENGTH || !GAP_CHARACTER.test(source[at] ?? '')) return undefined;
          at += 1;
        }
        breaks.push(source.slice(position, at));
      } else if (!source.startsWith(text, at)) return undefined;
      if (index === 0) span.start = at;
      position = at + text.length;
    }
    span.end = position;
    spans.push(span);
    indexes.push(lineIndex);
  }
  if (!spans.length || spans[0].start !== 0 || position !== source.length) return undefined;
  // The offset at which each authored run starts.
  const starts = [];
  let offset = 0;
  for (const run of runs) { starts.push(offset); offset += run.text.length; }
  // The leading part of a break that the previous line's last run (and any run after it of the same style) holds.
  const kept = breaks.map((text, index) => {
    const from = spans[index].end, to = from + text.length;
    const owner = starts.findLastIndex((start, run) => start < from && runs[run].text);
    let keep = 0;
    for (let run = owner; run >= 0 && run < runs.length && starts[run] < to; run += 1) {
      if (run !== owner && runs[run].text && !sameRunStyle(runs[run], runs[owner])) break;
      keep = Math.max(0, Math.min(text.length, starts[run] + runs[run].text.length - from));
    }
    return keep ? [text, keep] : text;
  });
  const pieces = spans.map(span => runs.flatMap((run, index) => {
    const from = Math.max(span.start, starts[index]), to = Math.min(span.end, starts[index] + run.text.length);
    return from < to ? [{...run, text: run.text.slice(from - starts[index], to - starts[index])}] : [];
  }));
  const signature = list => JSON.stringify(normalizeRuns(list).map(run => [styleKey(run), run.text]));
  const authoredSignature = signature(runs);
  // Plain strings (a break belongs to the next line's first run) when that already rebuilds the runs; the split form otherwise.
  const gaps = [breaks, kept].find(candidate => signature(joinWrappedText(pieces, candidate)) === authoredSignature);
  return {spans, breaks, gaps, indexes};
}

/**
 * How a rich-text `text` item exported as native line shapes, when the authored
 * runs can be rebuilt from those lines exactly: `{lines, gaps?}`. `lines` is
 * the number of native line shapes (blank lines have none). Each line break
 * either deleted no characters (a soft wrap: gap '') or deleted whitespace
 * only (a hard break: a newline, a blank line, trimmed spaces); `gaps` lists
 * the N - 1 separators when any is not '' (see joinWrappedText) and is absent
 * for pure soft wraps. Only whitespace is ever stored, never a word. Undefined
 * for a single line or when the runs cannot be proven to rebuild (leading or
 * trailing whitespace outside the lines, dropped or changed characters, a gap
 * that spans a differently styled run): nothing then marks the leaf and import
 * keeps the separate blocks.
 */
export function wrappedLines(item) {
  if (item?.field !== 'text' || !Array.isArray(item.text?.richLines) || item.text.richLines.length < 2) return undefined;
  const analysis = analyzeLines(item.value, item.text.richLines);
  if (!analysis?.gaps || analysis.spans.length < 2) return undefined;
  return {lines: analysis.spans.length, ...(analysis.breaks.some(Boolean) ? {gaps: analysis.gaps} : {})};
}

/** The number of native line shapes when the lines are consecutive soft wraps only (no hard break between them). */
export const softWrappedLines = item => {
  const wrapped = wrappedLines(item);
  return wrapped && !wrapped.gaps ? wrapped.lines : undefined;
};

function blockKind(block) {
  if (typeof block.type === 'string' && block.type !== 'group') return CONTENT_KINDS.includes(block.type) || AS_IMAGE.includes(block.type) ? block.type : null;
  // SH-02: a preset with no picture, or a custom path, is a shape block (its text is inside it).
  if (block.image === undefined && (block.shape !== undefined || block.path !== undefined)) return 'shape';
  for (const field of ROOT_PAYLOAD_FIELDS) if (block[field] !== undefined) return kindOfField(field);
  return AS_IMAGE.find(kind => block[kind] !== undefined) ?? null;
}

// ---------------------------------------------------------------------------
// Export

/**
 * The topology of `slide`'s content with leaf boxes from `items` (the
 * `composeSlide` geometry items of that slide). Returns undefined when the
 * slide has no content, or when its structure cannot be represented (an
 * unknown payload, groups nested deeper than MAX_GROUP_DEPTH, too many nodes);
 * `report(reason)` then names why.
 */
export function contentTopology(slide, items, slideIndex, report = () => {}) {
  if (!object(slide)) return undefined;
  const boxes = new Map(), wrapped = new Map();
  for (const item of items ?? []) if (typeof item?.path === 'string' && object(item.box)) {
    // LH-78: a quote card's decorative mark is part of the quote's shapes, and sits in the card's padding above its box.
    const mark = item.quoteLayout?.mark?.box;
    if (mark && object(mark)) { const x = Math.min(item.box.x, mark.x), y = Math.min(item.box.y, mark.y); boxes.set(item.path, {...item.box, x, y, width: Math.max(item.box.x + item.box.width, mark.x + mark.width) - x, height: Math.max(item.box.y + item.box.height, mark.y + mark.height) - y}); } else boxes.set(item.path, item.box);
    const lines = wrappedLines(item);
    if (lines) wrapped.set(item.path, wrapRecord(lines));
  }
  const base = `slides.${slideIndex}`;
  // RR-81: the template region each root block was drawn in (core's items[].region).
  const regionOf = new Map();
  for (const item of items ?? []) {
    const root = typeof item?.path === 'string' && typeof item.region === 'string' ? /^(slides\.\d+\.blocks\.\d+)(?:\.|$)/.exec(item.path)?.[1] : undefined;
    if (root && REGION_NAME.test(item.region) && !regionOf.has(root)) regionOf.set(root, item.region);
  }
  let nodes = 0;
  const fail = reason => { throw new TopologyError(reason); };
  const leafBox = path => {
    // SH-05: a shape block's one item is its `shape` or its custom `path` (its text is inside it).
    for (const field of [...ROOT_PAYLOAD_FIELDS, ...AS_IMAGE, 'shape', 'path']) {
      const box = boxes.get(`${path}.${field}`);
      if (box) return [box.x, box.y, box.width, box.height].map(round1);
    }
    return undefined;
  };
  const identity = (block, node, path) => {
    if (typeof block.id === 'string') {
      if (block.id.length > MAX_ID_LENGTH) fail(`${path}.id is longer than ${MAX_ID_LENGTH} characters`);
      node.id = block.id;
    }
    if (object(block.extensions)) node.ext = clone(block.extensions);
    if (isLock(block.locked)) node.lock = block.locked;
    if (isReveal(block.reveal)) node.show = clone(block.reveal);
    if (typeof block.type === 'string') node.typed = true;
    if (pinOf(block.region)) node.pin = block.region;
    if (typeof block.surface === 'string' || object(block.surface)) node.surf = clone(block.surface);
    if (ALIGNS.includes(block.align) && (isGroup(block) || ['text', 'quote', 'metric'].includes(blockKind(block)))) node.al = block.align;
    if (normalizeBlockRule(block.rule)) node.rule = clone(block.rule);
    if (regionOf.has(path)) node.in = regionOf.get(path);
    return node;
  };
  const node = (block, path, depth) => {
    if (!object(block)) fail(`${path} is not a content block`);
    if (++nodes > MAX_NODES) fail(`the slide has more than ${MAX_NODES} content nodes`);
    if (isGroup(block)) {
      if (depth >= MAX_GROUP_DEPTH) fail(`groups nest deeper than ${MAX_GROUP_DEPTH} levels`);
      const group = identity(block, {t: 'group'}, path);
      if (object(block.composition)) group.comp = clone(block.composition);
      group.blocks = (Array.isArray(block.blocks) ? block.blocks : []).map((child, index) => node(child, `${path}.blocks.${index}`, depth + 1));
      return group;
    }
    const kind = blockKind(block);
    if (!kind) fail(`${path} has no known content payload`);
    const leaf = identity(block, {t: 'leaf', k: AS_IMAGE.includes(kind) ? 'image' : kind}, path);
    const box = leafBox(path);
    if (box) leaf.box = box;
    if (block.bullets !== undefined && block.list === undefined && ['list', 'text'].includes(kind)) leaf.bullets = true;
    if ((kind === 'list' || leaf.bullets) && block.columns !== undefined) leaf.columns = block.columns;
    if (kind === 'shape' && validSize(block[BLOCK_SIZE_KEY])) leaf.size = clone(block[BLOCK_SIZE_KEY]);
    if (kind === 'text') { const styles = sourceRunStyles(block.text); if (styles) leaf.sourceStyles = styles; }
    const typo = blockTypography(block);
    if (typo) leaf.typo = typo;
    if (kind === 'text' && wrapped.has(`${path}.text`)) Object.assign(leaf, wrapped.get(`${path}.text`));
    return leaf;
  };
  try {
    // Core precedence: blocks over a root payload. A block in a cell of the slide grid is one of the blocks (its cell is its pin).
    if (Array.isArray(slide.blocks)) {
      if (!slide.blocks.length) return undefined;
      return {form: 'blocks', blocks: slide.blocks.map((block, index) => node(block, `${base}.blocks.${index}`, 0))};
    }
    // Root shorthand: one payload is the common case; several payload fields
    // on one slide compose as one item each (`slides.N.<field>`).
    const fields = [...ROOT_PAYLOAD_FIELDS, ...AS_IMAGE].filter(name => slide[name] !== undefined).map(name => {
      const field = AS_IMAGE.includes(name) ? 'image' : name, box = boxes.get(`${base}.${name}`);
      const lines = field === 'text' ? wrapped.get(`${base}.text`) : undefined;
      const sourceStyles = field === 'text' ? sourceRunStyles(slide.text) : undefined;
      return box ? {field, ...(sourceStyles ? {sourceStyles} : {}), box: [box.x, box.y, box.width, box.height].map(round1), ...lines} : {field, ...(sourceStyles ? {sourceStyles} : {})};
    });
    if (!fields.length) return undefined;
    if (fields.length === 1) return {form: 'root', ...fields[0]};
    return {form: 'root', fields};
  } catch (error) {
    if (!(error instanceof TopologyError)) throw error;
    report(error.message);
    return undefined;
  }
}

class TopologyError extends Error {}

// ---------------------------------------------------------------------------
// Hard line breaks inside list items
//
// A list exports one native shape per line of every entry: `OPF list <path> line N`, the entry's text lines (the first
// bulleted), then its description lines, numbered in that order. Import joins an entry's continuation lines without a
// separator (a soft wrap deletes no character) and tells description lines from text lines by size, so a newline inside an
// item was dropped and a blank line became an empty description. The slide record's `lists` stores, per list path, the
// whitespace each hard break deleted, keyed by the number of the line that follows the break:
//
//   lists = [[path, [[line, gap], ...]], ...]    // gap as in `wrap`: whitespace, or [whitespace, keep]

export const MAX_LIST_PATHS = 256;
export const MAX_LIST_BREAKS = 20000;
const LIST_PATH = /^slides\.\d+(?:\.[A-Za-z0-9_:+-]{1,64}){1,32}$/;

/**
 * The `lists` record of a slide from its composed geometry `items`, or undefined when no list item holds a hard break.
 * `omit(path, reason)` names a list whose breaks could not be accounted for exactly (the characters of an item do not
 * equal its native lines plus whitespace, leading or trailing whitespace outside the lines): import then joins that
 * list's lines as before, and the export reports the omission.
 */
export function listLineBreaks(items, omit = () => {}) {
  const lists = [];
  for (const item of items ?? []) {
    const entries = item?.text?.listEntries;
    if ((item?.field !== 'list' && item?.field !== 'bullets') || !Array.isArray(entries) || typeof item.path !== 'string') continue;
    const recorded = [];
    let line = 0, failed = false;
    for (const entry of entries) {
      for (const [value, rich] of [[entry?.value, entry?.text?.richLines], [entry?.descriptionValue, entry?.description?.richLines]]) {
        if (!Array.isArray(rich)) continue;
        const first = line;
        line += rich.length;
        if (rich.filter(part => part?.fragments?.length).length < 2) continue;
        const analysis = analyzeLines(value, rich);
        if (!analysis) {
          const source = (Array.isArray(value) ? value.map(run => typeof run === 'string' ? run : run?.text ?? '') : [typeof value === 'string' ? value : '']).join('');
          if (/[\r\n]/.test(source)) failed = true;
          continue;
        }
        const gaps = analysis.gaps ?? analysis.breaks;
        gaps.forEach((gap, index) => { if (Array.isArray(gap) || gap) recorded.push([first + analysis.indexes[index + 1], gap]); });
      }
    }
    if (failed) omit(item.path, 'a line break inside a list item could not be recorded exactly');
    if (recorded.length) lists.push([item.path, recorded]);
  }
  const total = lists.reduce((sum, [, entries]) => sum + entries.length, 0);
  return lists.length && lists.length <= MAX_LIST_PATHS && total <= MAX_LIST_BREAKS ? lists : undefined;
}

// Line identity only: no source words or formatting. Each row is [entry, role, first]. RR-105: a list that mixes entries without a marker
// (an icon chip's row) and bulleted ones records the markerless entries as a third element, so only their first lines may lack a bullet. A
// fourth element holds the entries whose own `bullet` is `none`.
export function listLineRoles(items, omit = () => {}) {
  const lists = [];
  for (const item of items ?? []) {
    if (!['list', 'bullets'].includes(item?.field) || !Array.isArray(item?.text?.listEntries)) continue;
    // A list without markers (design.list.bullet: none) records its roles too: without a bullet, the first line of an entry is
    // only known from this record.
    if (!item.text.listEntries.some(entry => entry.description?.richLines?.length || entry.marker?.none)) continue;
    const lines = [];
    item.text.listEntries.forEach((entry, index) => {
      for (const [role, text] of [['text', entry.text], ['description', entry.description]])
        text?.richLines?.forEach((_, line) => lines.push([index, role, role === 'text' && line === 0]));
    });
    const markerless = item.text.listEntries.flatMap((entry, index) => entry.marker?.none ? [index] : []);
    const plain = item.text.listEntries.flatMap((entry, index) => entry.plain && entry.marker?.none ? [index] : []);
    if (lines.length && plain.length) lists.push([item.path, lines, markerless, plain]);
    else if (lines.length) lists.push(markerless.length && markerless.length < item.text.listEntries.length ? [item.path, lines, markerless] : [item.path, lines]);
  }
  if (!lists.length) return undefined;
  try { return validateListRoles(lists); } catch {
    for (const [path] of lists) omit(path, 'list line roles exceed the bounded record or cannot be recorded exactly');
    return undefined;
  }
}

export function validateListRoles(value) {
  if (!Array.isArray(value) || !value.length || value.length > MAX_LIST_PATHS) throw Error('Invalid list roles.');
  const paths = new Set(); let total = 0;
  for (const row of value) {
    if (!Array.isArray(row) || row.length < 2 || row.length > 4 || typeof row[0] !== 'string' || !LIST_PATH.test(row[0]) || paths.has(row[0]) || !Array.isArray(row[1]) || !row[1].length) throw Error('Invalid list roles path.');
    paths.add(row[0]); let entry = -1, description = false;
    for (const line of row[1]) {
      if (!Array.isArray(line) || line.length !== 3 || !Number.isSafeInteger(line[0]) || !['text', 'description'].includes(line[1]) || typeof line[2] !== 'boolean') throw Error('Invalid list role.');
      if (line[2]) { if (line[0] !== entry + 1 || line[1] !== 'text') throw Error('Invalid list entry.'); entry++; description = false; }
      else if (line[0] !== entry || entry < 0 || (description && line[1] === 'text')) throw Error('Invalid list continuation.');
      if (line[1] === 'description') description = true;
      if (++total > MAX_LIST_BREAKS) throw Error('Too many list roles.');
    }
    for (const indexes of row.slice(2)) {
      if (!Array.isArray(indexes) || !indexes.length || indexes.some((index, position) => !Number.isSafeInteger(index) || index < 0 || index > entry || (position && index <= indexes[position - 1]) || !row[2].includes(index))) throw Error('Invalid markerless list entries.');
    }
  }
  return value;
}

/** Throws when `value` is not a well-formed `lists` record (untrusted input). Returns it otherwise. */
export function validateListBreaks(value) {
  if (!Array.isArray(value) || !value.length || value.length > MAX_LIST_PATHS) throw Error('Invalid list breaks record.');
  let total = 0;
  const paths = new Set();
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || !LIST_PATH.test(entry[0]) || paths.has(entry[0]) || !Array.isArray(entry[1]) || !entry[1].length) throw Error('Invalid list breaks entry.');
    paths.add(entry[0]);
    let previous = -1;
    for (const item of entry[1]) {
      if (!Array.isArray(item) || item.length !== 2 || !Number.isSafeInteger(item[0]) || item[0] <= previous || item[0] > MAX_LIST_BREAKS || !validGap(item[1]) || (item[1] === '')) throw Error('Invalid list break.');
      previous = item[0];
      if (++total > MAX_LIST_BREAKS) throw Error('Too many list breaks.');
    }
  }
  return value;
}

// opf-pptx#212: `listRuns` = [[list path, {text: Look, description?: Look}]], the look the exporter writes on every run of a
// list's entry lines (`text`) and description lines (`description`) where the source states none: Look = {bold, color,
// fontSize, fontFamily} (color '#RRGGBB', fontSize in points). Import removes a run value still equal to it, so inherited
// formatting returns absent; a value edited in PowerPoint differs and is imported as observed. Never text.
// Source scalar intent only; no words or formatting. Entries are [item, role].
export function validateListScalars(value) {
  if (!Array.isArray(value) || !value.length || value.length > MAX_LIST_PATHS) throw Error('Invalid list scalar record.');
  const paths = new Set(); let total = 0;
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== 'string' || !LIST_PATH.test(row[0]) || paths.has(row[0]) || !Array.isArray(row[1]) || !row[1].length) throw Error('Invalid list scalar path.');
    paths.add(row[0]); let previous = -1;
    for (const entry of row[1]) {
      if (!Array.isArray(entry) || entry.length !== 2 || !Number.isSafeInteger(entry[0]) || entry[0] < 0 || entry[0] >= MAX_LIST_BREAKS || !['text','description'].includes(entry[1]) || ++total > MAX_LIST_BREAKS) throw Error('Invalid list scalar entry.');
      const order = entry[0] * 2 + (entry[1] === 'description' ? 1 : 0);
      if (order <= previous) throw Error('Duplicate or unordered list scalar entry.');
      previous = order;
    }
  }
  return value;
}

const LOOK_KEYS = Object.freeze({
  bold: value => typeof value === 'boolean',
  color: value => typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value),
  fontSize: value => Number.isFinite(value) && value > 0 && value < 10000,
  fontFamily: value => typeof value === 'string' && value.length > 0 && value.length <= 200,
});
const validLook = value => object(value) && Object.keys(value).length > 0 && Object.entries(value).every(([key, item]) => LOOK_KEYS[key]?.(item) === true);

/** Throws when `value` is not a well-formed `listRuns` record (untrusted input). Returns it otherwise. */
export function validateListRuns(value) {
  if (!Array.isArray(value) || !value.length || value.length > MAX_LIST_PATHS) throw Error('Invalid list runs record.');
  const paths = new Set();
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || !LIST_PATH.test(entry[0]) || paths.has(entry[0]) || !object(entry[1])
      || Object.keys(entry[1]).some(key => key !== 'text' && key !== 'description') || !validLook(entry[1].text)
      || (entry[1].description !== undefined && !validLook(entry[1].description))) throw Error('Invalid list runs entry.');
    paths.add(entry[0]);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Import: validation

// FR-21: a block size as the schema writes it (one to four positive numbers; fractions at most 1, pixels at most 1280).
const SIZE_LIMITS = Object.freeze({width: 1, height: 1, widthPx: 1280, heightPx: 1280});
const validSize = value => object(value) && Object.keys(value).length > 0 && Object.entries(value).every(([key, number]) => Object.hasOwn(SIZE_LIMITS, key) && typeof number === 'number' && Number.isFinite(number) && number > 0 && number <= SIZE_LIMITS[key]);
const validBox = value => value === undefined || (Array.isArray(value) && value.length === 4 && value.every(number => typeof number === 'number' && Number.isFinite(number) && Math.abs(number) < 1e7));
const validId = value => value === undefined || (typeof value === 'string' && value.length <= MAX_ID_LENGTH);
const validLines = value => value === undefined || (Number.isSafeInteger(value) && value >= 2 && value <= MAX_WRAPPED_LINES);
// gaps: one entry per line break, a whitespace string or [whitespace, characters kept by the previous line's last run].
const validGap = gap => (typeof gap === 'string' && gap.length <= MAX_GAP_LENGTH && GAP_TEXT.test(gap))
  || (Array.isArray(gap) && gap.length === 2 && typeof gap[0] === 'string' && gap[0].length <= MAX_GAP_LENGTH && GAP_TEXT.test(gap[0]) && Number.isSafeInteger(gap[1]) && gap[1] > 0 && gap[1] <= gap[0].length);
const validGaps = (gaps, lines) => gaps === undefined || (lines !== undefined && Array.isArray(gaps) && gaps.length === lines - 1 && gaps.every(validGap));
// `wrap` = {lines, gaps?} (RR-09) is the general record; `lines` alone (a count of pure soft wraps) is the form importers
// before RR-09 read, and the only one written for pure soft wraps. A leaf with a hard break stores `wrap` alone, so an
// older importer, which ignores the unknown key, keeps the flat blocks instead of joining lines without their separators.
const validWrap = wrap => wrap === undefined || (object(wrap) && Number.isSafeInteger(wrap.lines) && validLines(wrap.lines) && validGaps(wrap.gaps, wrap.lines));
const validWrapOf = value => validLines(value.lines) && validWrap(value.wrap) && ((value.lines === undefined && value.wrap === undefined) || value.k === 'text' || value.field === 'text');
/** The wrapped-line record of a stored leaf: {lines, gaps?}, or undefined. */
export const wrapOf = node => node.wrap ?? (node.lines === undefined ? undefined : {lines: node.lines});
/** The leaf fields that record `wrapped` ({lines, gaps?} from wrappedLines). */
const wrapRecord = wrapped => wrapped.gaps ? {wrap: wrapped} : {lines: wrapped.lines};
const validField = value => { if (value?.sourceStyles !== undefined) validateSourceRunStyles(value.sourceStyles); return object(value) && ROOT_PAYLOAD_FIELDS.includes(value.field) && validBox(value.box) && validWrapOf(value); };
/** The root payload leaves of a root-form record: [{field, box?}]. */
export const rootFields = topology => topology.fields ?? [{field: topology.field, box: topology.box, lines: topology.lines, wrap: topology.wrap, sourceStyles: topology.sourceStyles}];

// FR-13: a block's typography keys (opf.schema.json ContentPayload), each with the schema's range.
export const TYPOGRAPHY = Object.freeze({
  fontWeight: value => Number.isInteger(value) && value >= 100 && value <= 900 && value % 100 === 0,
  letterSpacing: value => typeof value === 'number' && Number.isFinite(value) && value >= -0.1 && value <= 0.5,
  caps: value => value === 'all' || value === 'small' || value === 'none',
  lineHeight: value => typeof value === 'number' && Number.isFinite(value) && value >= 0.7 && value <= 3,
  paragraphSpacing: value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 4,
});
export function blockTypography(block) {
  const entries = Object.keys(TYPOGRAPHY).filter(key => block[key] !== undefined && TYPOGRAPHY[key](block[key])).map(key => [key, block[key]]);
  return entries.length ? Object.fromEntries(entries) : undefined;
}
// The imported runs carry the block's look on every run (the export writes it there): a run key that equals what the block gives
// (its weight, and the bold flag that weight writes, its letterSpacing, its caps) is the block's, so the run drops it; runs left with
// text only join back into a string.
export function restoreTypography(payload, typo) {
  Object.assign(payload, clone(typo));
  const strip = value => {
    if (!Array.isArray(value)) return value;
    const runs = value.map(run => {
      if (!object(run)) return run;
      const own = {...run};
      if (typo.fontWeight !== undefined && own.fontWeight === typo.fontWeight) delete own.fontWeight;
      if (typo.fontWeight !== undefined && own.fontWeight === undefined && own.bold === (typo.fontWeight >= 600)) delete own.bold;
      if (typo.letterSpacing !== undefined && own.letterSpacing === typo.letterSpacing) delete own.letterSpacing;
      if (typo.caps !== undefined && (own.caps === typo.caps || (typo.caps === 'none' && own.caps === undefined))) delete own.caps;
      return Object.keys(own).length === 1 && typeof own.text === 'string' ? own.text : own;
    });
    return runs.every(run => typeof run === 'string') ? runs.join('') : runs;
  };
  if (payload.text !== undefined) payload.text = strip(payload.text);
  // A list's items and bullets carry the block's caps, letterSpacing and weight on every run once read back: an entry is a string, runs, or
  // an object whose `text` is one of those.
  for (const key of ['list', 'bullets']) {
    if (!Array.isArray(payload[key])) continue;
    payload[key] = payload[key].map(entry => Array.isArray(entry) ? strip(entry) : object(entry) && entry.text !== undefined ? {...entry, text: strip(entry.text)} : entry);
  }
}

/** Throws when `value` is not a well-formed topology record. Returns it otherwise. */
// A node's surface: its `surf`, else a 0.37 record's `emph` as the surface OPF 0.38 renamed it to.
const surfaceOf = node => node.surf !== undefined ? clone(node.surf) : node.emph === true ? 'emphasis' : node.emph === false ? 'none' : undefined;

export function validateTopology(value) {
  if (!object(value)) throw Error('Invalid content topology.');
  let nodes = 0;
  const node = (item, depth) => {
    if (!object(item)) throw Error('Invalid content node.');
    if (++nodes > MAX_NODES) throw Error(`Content topology has more than ${MAX_NODES} nodes.`);
    if (!validId(item.id)) throw Error('Invalid content node id.');
    if (item.ext !== undefined && !object(item.ext)) throw Error('Invalid content node extensions.');
    if (item.lock !== undefined && !isLock(item.lock)) throw Error('Invalid content node lock.');
    if (item.show !== undefined && !isReveal(item.show)) throw Error('Invalid content node reveal.');
    if (item.typed !== undefined && item.typed !== true) throw Error('Invalid content node type flag.');
    if ((item.pin !== undefined && !pinOf(item.pin)) || (item.in !== undefined && !REGION_NAME.test(item.in ?? ''))) throw Error('Invalid content node region.');
    if (item.emph !== undefined && typeof item.emph !== 'boolean') throw Error('Invalid content node emphasis.');
    if (item.typo !== undefined && (item.t !== 'leaf' || !object(item.typo) || !Object.keys(item.typo).length || Object.entries(item.typo).some(([key, value]) => !TYPOGRAPHY[key]?.(value)))) throw Error('Invalid content node typography.');
    if (item.surf !== undefined && typeof item.surf !== 'string' && !object(item.surf)) throw Error('Invalid content node surface.');
    if (item.rule !== undefined && !normalizeBlockRule(item.rule)) throw Error('Invalid content node rule.');
    if (item.al !== undefined && (!ALIGNS.includes(item.al) || !(item.t === 'group' || ['text', 'quote', 'metric'].includes(item.k)))) throw Error('Invalid content node alignment.');
    if (item.columns !== undefined && (item.t !== 'leaf' || !(item.k === 'list' || (item.k === 'text' && item.bullets === true)) || ![1, 2, 3, 'auto'].includes(item.columns))) throw Error('Invalid list columns.');
    if (item.t === 'group') {
      if (depth >= MAX_GROUP_DEPTH) throw Error(`Content groups nest deeper than ${MAX_GROUP_DEPTH} levels.`);
      if (item.comp !== undefined && !object(item.comp)) throw Error('Invalid group composition.');
      if (!Array.isArray(item.blocks)) throw Error('Invalid group blocks.');
      for (const child of item.blocks) node(child, depth + 1);
      return;
    }
    if (item.t !== 'leaf') throw Error('Unknown content node type.');
    if (!CONTENT_KINDS.includes(item.k)) throw Error('Unknown content kind.');
    if (item.comp !== undefined) throw Error('A content leaf has no composition.');
    if (!validBox(item.box)) throw Error('Invalid content box.');
    if (item.bullets !== undefined && (item.bullets !== true || !['list', 'text'].includes(item.k))) throw Error('Invalid bullets flag.');
    if (item.sourceStyles !== undefined) validateSourceRunStyles(item.sourceStyles);
    if (!validWrapOf(item)) throw Error('Invalid wrapped line record.');
    if (item.size !== undefined && (item.k !== 'shape' || !validSize(item.size))) throw Error('Invalid shape size.');
  };
  switch (value.form) {
    case 'root': {
      if (value.fields !== undefined) {
        if (value.field !== undefined || value.box !== undefined) throw Error('Invalid root payload record.');
        if (!Array.isArray(value.fields) || !value.fields.length || value.fields.length > ROOT_PAYLOAD_FIELDS.length || !value.fields.every(validField)) throw Error('Invalid root payload fields.');
        if (new Set(value.fields.map(item => item.field)).size !== value.fields.length) throw Error('Repeated root payload field.');
        return value;
      }
      if (!ROOT_PAYLOAD_FIELDS.includes(value.field)) throw Error('Unknown root payload field.');
      if (!validBox(value.box)) throw Error('Invalid content box.');
      if (!validWrapOf(value)) throw Error('Invalid wrapped line record.');
      return value;
    }
    case 'blocks':
      if (!Array.isArray(value.blocks) || !value.blocks.length) throw Error('Invalid content blocks.');
      for (const child of value.blocks) node(child, 0);
      return value;
    case 'regions': {
      // A 0.34 file: the slide's cells as slide keys (import rebuilds them as blocks with `region`).
      if (!object(value.regions)) throw Error('Invalid content regions.');
      const keys = Object.keys(value.regions);
      if (!keys.length || keys.length > gridCells.length) throw Error('Invalid content regions.');
      for (const key of keys) {
        if (!CELL_PATTERN.test(key) || !isGridCell(key)) throw Error(`Unknown region key ${key}.`);
        node(value.regions[key], 0);
      }
      return value;
    }
    default:
      throw Error('Unknown content form.');
  }
}

// ---------------------------------------------------------------------------
// Import: rebuild

const compatible = (leafKind, kind) => leafKind === kind || (['text', 'list'].includes(leafKind) && ['text', 'list'].includes(kind)) || (leafKind === 'image' && AS_IMAGE.includes(kind));
const containsOrigin = (box, bounds) => bounds.x >= box[0] - BOX_TOLERANCE && bounds.y >= box[1] - BOX_TOLERANCE
  && bounds.x <= box[0] + box[2] + BOX_TOLERANCE && bounds.y <= box[1] + box[3] + BOX_TOLERANCE;
const contains = (box, bounds) => containsOrigin(box, bounds)
  && bounds.x + bounds.width <= box[0] + box[2] + BOX_TOLERANCE && bounds.y + bounds.height <= box[1] + box[3] + BOX_TOLERANCE;

// Rename an imported list payload's `list` to `bullets`, unless an item holds a description (only list items may).
// `bullets` is valid beside type 'text' only, so an authored `type` comes back as 'text'.
function bulletsKey(payload, typed) {
  if (payload.list === undefined || payload.bullets !== undefined || !Array.isArray(payload.list)) return;
  if (payload.list.some(item => object(item) && !Array.isArray(item) && item.description !== undefined)) return;
  payload.bullets = payload.list;
  delete payload.list;
  if (typed) payload.type = 'text';
}
const textRuns = value => typeof value === 'string' || (Array.isArray(value) && value.length > 0 && value.every(run => object(run) && typeof run.text === 'string'));
/**
 * Rebuild the authored content form from the imported flat `blocks` and their
 * native `bounds` (reference px, one entry per block, null when unknown).
 * Returns {fields} (slide properties to set: a root field or `blocks`; a `null`
 * value removes the property) and the restored block ids, or {reason} when a
 * block matches no leaf or several blocks land on one leaf. Leaves with no block
 * are dropped: empty payloads export nothing.
 *
 * A 0.34 file's `regions` form (the slide's cells as slide keys) comes back as
 * blocks whose `region` names the cell (OPF 0.35), in `cells.order` (the order
 * 0.34 export walked them: the sorted keys, or a legacy record's own order), so
 * every later record read in that order finds its payload. On a slide with a
 * layout (`cells.layout`) the blocks name no cell: 0.34 ignored that layout,
 * and a cell word names no region of it, so they bind to its regions.
 */
export function rebuildContent(topology, blocks, bounds, placed, intactStyles = {}, protectedBlocks = new Set(), cells = {}) {
  if (!Array.isArray(blocks) || !Array.isArray(bounds) || blocks.length !== bounds.length) return {reason: 'the imported blocks carry no native bounds'};
  const leaves = [];
  const collect = item => {
    if (item.t === 'group') { for (const child of item.blocks) collect(child); return; }
    leaves.push({node: item, kind: item.k, box: item.box, matches: []});
  };
  if (topology.form === 'root') for (const item of rootFields(topology)) leaves.push({node: item, field: item.field, kind: kindOfField(item.field), box: item.box, matches: []});
  else if (topology.form === 'blocks') topology.blocks.forEach(collect);
  else Object.values(topology.regions).forEach(collect);
  const kindOf = block => blockKind(block) ?? 'text';
  for (const [index, block] of blocks.entries()) {
    const native = bounds[index];
    if (!object(native)) return {reason: `block ${index} has no native bounds`};
    const kind = kindOf(block);
    const smallest = (a, b) => (a.box[2] * a.box[3]) - (b.box[2] * b.box[3]) || (a.kind === kind ? -1 : 0) - (b.kind === kind ? -1 : 0);
    let candidates = leaves.filter(leaf => leaf.box && compatible(leaf.kind, kind) && contains(leaf.box, native)).sort(smallest);
    // Overflowing content (overflow: 'warn') runs past its box: the lines of a
    // long list or timeline still start inside it, so the origin decides.
    if (!candidates.length) candidates = leaves.filter(leaf => leaf.box && compatible(leaf.kind, kind) && containsOrigin(leaf.box, native)).sort(smallest);
    if (!candidates.length) return {reason: `block ${index} (${kind}) lies in no stored content box`};
    candidates[0].matches.push(index);
  }
  for (const leaf of leaves) {
    if (leaf.matches.length <= 1) continue;
    // Every flat block that rejoins here lands at this leaf (reported to `placed`), not only the first.
    leaf.rejoined = leaf.matches;
    // A list's native lines can arrive as several bullet blocks when another
    // object interleaves with them in reading order; they rejoin their list.
    if (leaf.kind === 'list' && leaf.matches.every(index => blocks[index]?.type === 'list' && Array.isArray(blocks[index].list))) {
      const merged = {...blocks[leaf.matches[0]], list: leaf.matches.flatMap(index => blocks[index].list)};
      leaf.matches = [leaf.matches[0]];
      leaf.payload = merged;
      continue;
    }
    // Rich text that wrapped exports one native line shape per soft wrap and
    // imports as one text block per line. The record counted those lines at
    // export (see softWrappedLines) and the slide's shapes are unchanged since
    // (the structure hash was checked before this rebuild), so exactly that many
    // text blocks in the leaf are its consecutive lines: they rejoin in reading
    // order, with no separator, because a soft wrap deletes no characters.
    const wrap = wrapOf(leaf.node);
    if (leaf.kind === 'text' && wrap?.lines === leaf.matches.length && leaf.matches.every(index => blocks[index]?.type === 'text' && textRuns(blocks[index].text))) {
      const ordered = leaf.matches.map((index, position) => ({index, y: bounds[index].y, position})).sort((a, b) => a.y - b.y || a.position - b.position).map(entry => entry.index);
      leaf.payload = {...blocks[ordered[0]], text: joinWrappedText(ordered.map(index => blocks[index].text), wrap.gaps)};
      leaf.matches = [ordered[0]];
      continue;
    }
    return {reason: `${leaf.matches.length} blocks lie in one stored content box`};
  }
  const ids = [];
  const payloadOf = leaf => {
    if (!leaf.matches.length) return undefined;
    const payload = clone(leaf.payload ?? blocks[leaf.matches[0]]);
    if (leaf.kind === 'text' && leaf.node.sourceStyles&&!leaf.matches.some(index=>protectedBlocks.has(index))) payload.text = restoreSourceRunStyles(payload.text, leaf.node.sourceStyles, intactStyles);
    // The imported block always names its type; the authored one may have left it implicit.
    if (!leaf.node.typed) delete payload.type;
    // The imported block names every list `list`; a payload authored as `bullets` takes its key back (a bullet has no description).
    if (leaf.node.bullets === true) bulletsKey(payload, leaf.node.typed);
    if (leaf.node.id !== undefined) { payload.id = leaf.node.id; ids.push(leaf.node.id); }
    if (leaf.node.ext !== undefined) payload.extensions = clone(leaf.node.ext);
    if (leaf.node.lock !== undefined) payload.locked = leaf.node.lock;
    if (leaf.node.show !== undefined) payload.reveal = clone(leaf.node.show);
    if (leaf.node.pin !== undefined) payload.region = leaf.node.pin;
    const leafSurface = surfaceOf(leaf.node);
    if (leafSurface !== undefined) payload.surface = leafSurface;
    if (leaf.node.typo !== undefined) restoreTypography(payload, leaf.node.typo);
    if (leaf.node.al !== undefined && (payload.text !== undefined || payload.quote !== undefined || payload.metric !== undefined)) payload.align = leaf.node.al;
    if (leaf.node.rule !== undefined) payload.rule = clone(leaf.node.rule);
    if (leaf.node.columns !== undefined && (payload.list || payload.bullets)) payload.columns = leaf.node.columns;
    if (leaf.node.size !== undefined && (payload.shape !== undefined || payload.path !== undefined) && payload.image === undefined) payload[BLOCK_SIZE_KEY] = clone(leaf.node.size);
    return payload;
  };
  const build = item => {
    if (item.t !== 'group') {
      const leaf = leaves.find(entry => entry.node === item);
      return leaf ? payloadOf(leaf) : undefined;
    }
    const children = item.blocks.map(build).filter(Boolean);
    if (!children.length) return undefined;
    const group = item.typed ? {type: 'group'} : {};
    if (item.id !== undefined) { group.id = item.id; ids.push(item.id); }
    if (item.ext !== undefined) group.extensions = clone(item.ext);
    if (item.comp !== undefined) group.composition = clone(item.comp);
    if (item.lock !== undefined) group.locked = item.lock;
    if (item.show !== undefined) group.reveal = clone(item.show);
    if (item.pin !== undefined) group.region = item.pin;
    const groupSurface = surfaceOf(item);
    if (groupSurface !== undefined) group.surface = groupSurface;
    if (item.al !== undefined) group.align = item.al;
    if (item.rule !== undefined) group.rule = clone(item.rule);
    group.blocks = children;
    return group;
  };
  // Where each imported flat block lands under the slide (reported to `placed`, for import signals): the path of its leaf in the rebuilt form.
  const paths = new Map();
  const built = item => item.t !== 'group' ? Boolean(leaves.find(entry => entry.node === item)?.matches.length) : item.blocks.some(built);
  const place = (item, prefix) => {
    if (item.t !== 'group') {
      const leaf = leaves.find(entry => entry.node === item);
      if (leaf) for (const index of leaf.rejoined ?? leaf.matches) paths.set(index, prefix);
      return;
    }
    let position = 0;
    for (const child of item.blocks) if (built(child)) place(child, `${prefix}.blocks.${position++}`);
  };
  if (topology.form === 'root') { for (const leaf of leaves) for (const index of leaf.rejoined ?? leaf.matches) paths.set(index, leaf.field); }
  else if (topology.form === 'blocks') { let position = 0; for (const item of topology.blocks) if (built(item)) place(item, `blocks.${position++}`); }
  const cellOrder = topology.form === 'regions' ? cellKeys(topology.regions, cells.order) : [];
  if (topology.form === 'regions') { let position = 0; for (const key of cellOrder) if (built(topology.regions[key])) place(topology.regions[key], `blocks.${position++}`); }
  const fields = {blocks: null};
  if (topology.form === 'root') {
    for (const leaf of leaves) {
      const payload = payloadOf(leaf);
      if (payload === undefined) continue;
      // The slide `type` is restored separately; the imported block names any
      // list by `list`, so an authored `bullets` payload takes its key back.
      const {type: _type, ...rest} = payload;
      if (leaf.field === 'bullets') bulletsKey(rest);
      Object.assign(fields, rest);
    }
    placed?.(paths);
    return {fields, ids};
  }
  if (topology.form === 'blocks') {
    const rebuilt = topology.blocks.map(build).filter(Boolean);
    if (rebuilt.length) fields.blocks = rebuilt;
    placed?.(paths);
    return {fields, ids};
  }
  const rebuilt = [];
  for (const key of cellOrder) {
    const host = build(topology.regions[key]);
    if (host === undefined) continue;
    const {id, region: _pin, ...rest} = host;
    rebuilt.push({...(id !== undefined ? {id} : {}), ...(cells.layout ? {} : {region: key}), ...rest});
  }
  if (rebuilt.length) fields.blocks = rebuilt;
  placed?.(paths);
  return {fields, ids};
}

/** The cell keys of a 0.34 `regions` record in the order its export walked them: `order` when it names exactly those keys, else sorted. */
function cellKeys(regions, order) {
  const keys = Object.keys(regions).sort();
  return Array.isArray(order) && order.length === keys.length && new Set(order).size === keys.length && order.every(key => Object.hasOwn(regions, key)) ? [...order] : keys;
}
