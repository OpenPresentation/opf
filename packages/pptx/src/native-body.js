// RR-86 opt-in prototype. Native paragraphs trade measured line positions for a
// single editable body. No source words or per-line recovery tags are stored.
import {bindNoBreak, paragraphDirection, physicalAlignment, resolveTextStyle, styledText, textWidthMeasurer} from '@openpresentation/opf/composition';
import {autoNumScheme} from './numbered-list.js';
import {exportHyperlink} from './slide-links.js';

const FIELDS = new Set(['text', 'list', 'bullets']);
// FR-13 B: a run's own weight, letterSpacing and capitals are written as the line boxes write them (nativeRunStyle).
const RUN_KEYS = new Set(['text', 'bold', 'italic', 'underline', 'strikethrough', 'color', 'fontFamily', 'fontSize', 'language', 'link', 'fontWeight', 'letterSpacing', 'caps']);
const OWN_TYPE = ['fontWeight', 'letterSpacing', 'caps'];
const runsOf = value => typeof value === 'string' ? [{text: value}] : value;
const ownText = value => Array.isArray(value) ? value.map(run => typeof run === 'string' ? run : run?.text ?? '').join('') : value;
const richSupported = value => typeof value === 'string' || Array.isArray(value) && value.every(run => typeof run === 'string' || run && typeof run.text === 'string' && Object.keys(run).every(key => RUN_KEYS.has(key)) && (run.link === undefined || /^(https?:|mailto:|tel:)/i.test(run.link)));
/**
 * The physical alignment of a native body's paragraphs, as the measured export writes it: a list keeps its own rule (its lines start at the
 * physical start edge: left, or right in right-to-left text, as addMeasuredList's `physicalAlignment('left', direction)`), never the slide's or
 * region's content alignment, which centers or right-aligns text and not a list's markers; text takes the item's alignment (opf#1551).
 */
export function nativeAlignment(item, list) {
  if (list) return physicalAlignment('left', item.text?.listEntries?.[0]?.direction ?? item.text?.directions?.[0]);
  return physicalAlignment(item.alignment ?? 'left', item.text?.directions?.[0]);
}
/**
 * The runs core fitted for a text, by index into the value it fitted: each run's first fragment, whose `run` carries what core decided about
 * the run's look (the emphasis color of a display message's bold words, a legible color on a message surface) and whose `style` is the
 * run's composed style (FR-13: its weight face, capitals and letterSpacing). The measured export draws these (richFitLineRuns); a native
 * body reads the same objects, so both write one color and one style for one run (opf#1553).
 */
function fittedRuns(fit) {
  const runs = new Map();
  for (const line of fit?.richLines ?? []) for (const fragment of line.fragments) if (!fragment.kind && !runs.has(fragment.runIndex)) runs.set(fragment.runIndex, fragment);
  return runs;
}
/** The fitted fragment of `run` at `runIndex`, where core fitted this run (the same text at the same index). */
const fittedFragment = (fitted, runIndex, run) => {
  const fragment = fitted?.get(runIndex);
  return fragment?.run?.text === run.text ? fragment : undefined;
};
/**
 * FR-13 B: the style a native body's run is measured (nativeBodyLines) and written (addNativeBody) with, so the two agree. A run with a
 * weight, letterSpacing or capitals of its own takes core's composed style of its fitted fragment, the style the line boxes write
 * (richFitLineRuns: the weight's named face, cap, spc); any other run takes the block's style (its own weight, letterSpacing and capitals
 * included) with the run's family, bold and italic, as before.
 */
export function nativeRunStyle(base, run, fragment, textMeasurement) {
  if (fragment?.style && OWN_TYPE.some(key => run[key] !== undefined)) return fragment.style;
  return resolveTextStyle({...base, fontFamily: run.fontFamily ?? base.fontFamily,
    fontWeight: run.bold === undefined ? base.fontWeight : run.bold ? 700 : 400, italic: run.italic ?? base.italic}, textMeasurement);
}
/**
 * FR-13 B: the space core put before each paragraph of a text (px, by paragraph; the first is 0): the gap between the line that ends a
 * paragraph at a hard break and the next line, which is the block's paragraphSpacing. Undefined when core's lines are not the text's.
 */
export function paragraphGaps(fit, value) {
  const whole = ownText(value), lines = fit?.lines ?? [], rich = fit?.richLines, gaps = [0];
  if (typeof whole !== 'string' || !rich) return gaps;
  if (rich.length !== lines.length) return undefined;
  let cursor = 0;
  for (const [index, line] of lines.entries()) {
    if (!whole.startsWith(line, cursor)) return undefined;
    cursor += line.length;
    const hard = /^(?:\r\n|\r|\n)/.exec(whole.slice(cursor));
    if (!hard || index === lines.length - 1) continue;
    cursor += hard[0].length;
    gaps.push(Math.max(0, rich[index + 1].y - (rich[index].y + rich[index].height)));
  }
  return gaps;
}
/**
 * #1590: the lines of each paragraph of a text and their pitch (px): core's height of its tallest line, which follows the paragraph's own
 * largest run. Undefined when core's lines are not the text's, or the text has no runs: every line then has the fit's one pitch.
 */
function paragraphLines(fit, value) {
  const whole = ownText(value), lines = fit?.lines ?? [], rich = fit?.richLines;
  if (typeof whole !== 'string' || !rich || rich.length !== lines.length) return undefined;
  const result = [];
  let cursor = 0, open = false;
  for (const [index, line] of lines.entries()) {
    if (!whole.startsWith(line, cursor)) return undefined;
    if (!open) result.push({count: 0, pitch: 0});
    const paragraph = result.at(-1);
    paragraph.count++;
    paragraph.pitch = Math.max(paragraph.pitch, rich[index].height);
    cursor += line.length;
    const hard = /^(?:\r\n|\r|\n)/.exec(whole.slice(cursor));
    open = !hard;
    if (hard) cursor += hard[0].length;
  }
  return result;
}
// An LTR deck does not ask core for paragraph directions. Conservatively reject
// RTL letters anywhere (including an embedded phrase), using core's own script rule.
const hasRtl = text => [...text].some(char => /\p{L}/u.test(char) && paragraphDirection(char, 'rtl') === 'rtl');
const escapeXml = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[char]));

/**
 * Plan the native bodies of one slide: every text, list or bullets item that can be one editable body, in composition order.
 * The first is returned with the rest as `others`; the first alone binds to the Body placeholder, each other one is an ordinary
 * native text box at its region (RR-88). An item that cannot be a native body falls back to measured shapes with a visible diagnostic.
 */
export function planNativeBody(slide, geometry, {automatic = false, report = () => {}, textMeasurement, collectMeasurement} = {}) {
  const candidates = geometry.items.filter(item => FIELDS.has(item.field));
  const reject = (item, reason) => report({code: 'native-body-fallback', path: item.path, reason,
    message: `Native body export cannot represent this ${reason.replaceAll('-', ' ')}; the current measured shapes were exported.`});
  if (!candidates.length) return undefined;
  if (geometry.groups.length) {
    candidates.forEach(item => reject(item, 'complex-composition'));
    return undefined;
  }
  const plans = [];
  for (const item of candidates) {
    const plan = planOne(item, geometry, automatic, reason => reject(item, reason), textMeasurement, collectMeasurement);
    if (plan) plans.push(plan);
  }
  keepBoxesApart(plans, geometry);
  return plans.length ? {...plans[0], others: plans.slice(1)} : undefined;
}

// Open choice 6 (automaticPlacement): a box that grew over its space must not cover another native body as written (its wrap's width) or
// any other block; one that would keeps the box that hugs its text, anchored at the top.
function keepBoxesApart(plans, geometry) {
  const rect = plan => ({x: plan.wrap.x, y: plan.box.y, width: plan.wrap.width, height: plan.box.height});
  const meet = (a, b) => a.x < b.x + b.width - .5 && b.x < a.x + a.width - .5 && a.y < b.y + b.height - .5 && b.y < a.y + a.height - .5;
  for (let changed = true; changed;) {
    changed = false;
    for (const plan of plans) {
      if (!plan.grown) continue;
      const others = [...plans.filter(other => other !== plan).map(rect),
        ...geometry.items.filter(item => item !== plan.item && !plans.some(other => other.item === item) && (item.frameBox ?? item.box)).map(item => item.frameBox ?? item.box)];
      if (!others.some(box => meet(rect(plan), box))) continue;
      plan.box = {...plan.item.box}; plan.anchor = 'top'; delete plan.grown; changed = true;
    }
  }
}

function planOne(item, geometry, automatic, reject, textMeasurement, collectMeasurement) {
  const region = geometry.regions?.find(region => region.name === item.region);
  if (!/^slides\.\d+\.(?:blocks\.\d+\.|[A-Za-z][A-Za-z0-9+_-]*\.)?(?:text|list|bullets)$/.test(item.path) || !automatic && (!region || region.collapsed || region.content.length !== 1 || region.overflow?.length)) {
    reject('complex-composition'); return undefined;
  }
  // LH-50: a label core draws as an eyebrow, and the paragraph under it, keep their measured shapes: a native body at the region would
  // start its text over the eyebrow.
  const at = geometry.items.indexOf(item);
  if (item.eyebrow || geometry.items[at - 1]?.eyebrow) { reject('complex-composition'); return undefined; }
  if (item.listColumns?.length > 1) { reject('multi-column'); return undefined; }
  if (item.text?.overflow) { reject('overflow'); return undefined; }
  if (geometry.direction === 'rtl' || item.text?.directions?.includes('rtl')) { reject('unsupported-text'); return undefined; }
  const list = item.field !== 'text';
  let values, numbering;
  if (list) {
    const entries = item.text?.listEntries;
    // LH-07: entries drawn beside step badges sit at core's measured lines, which native paragraphs (PowerPoint's own wrap) cannot promise.
    if (entries?.some(entry => entry.badge)) { reject('step-badges'); return undefined; }
    // FR-12: a level's color or a number's chip is written by the measured list; a bullet of another character, size or color (a theme's
    // `list.bullet`, say) is written into the native body when every entry has the same one (bulletStyle).
    const numbered = item.payload?.numbering !== undefined, style = entry => JSON.stringify([entry.marker?.text, entry.marker?.fontSize, entry.marker?.paint]);
    if (entries?.some(entry => entry.numberChip || (numbered ? entry.marker?.paint || entry.marker?.fontSize !== entry.text?.fontSize : !entry.marker?.text || style(entry) !== style(entries[0])))) {
      reject('unsupported-list'); return undefined;
    }
    if (item.bulletImage || !entries?.length || entries.some(entry => entry.level !== 0 || entry.description || entry.marker?.none) ||
      item.value.some(entry => entry && !Array.isArray(entry) && typeof entry === 'object' && Object.keys(entry).some(key => key !== 'text' && key !== 'level'))) {
      reject('unsupported-list'); return undefined;
    }
    if (item.payload?.numbering !== undefined) {
      // One native numbered sequence: every entry has a number of one style and suffix, counting up from the first by one.
      numbering = nativeNumbering(entries);
      if (!numbering) { reject('unsupported-list'); return undefined; }
    }
    values = item.value.map(entry => entry && !Array.isArray(entry) && typeof entry === 'object' ? entry.text : entry);
    if (values.some(value => /[\r\n]/.test(ownText(value)))) { reject('unsupported-list'); return undefined; }
  } else values = [item.runs ?? item.value]; // LH-63: a run-in heading's bold first words are runs
  // FR-13 B: the block's lineHeight (core's line pitch), paragraphSpacing (paragraphGaps, space before), weight, letterSpacing and
  // capitals, and a run's own weight, letterSpacing and capitals, are written into the native paragraphs and runs and measured with them
  // (nativeRunStyle). A text whose lines core's rich lines do not follow, or a run with its own type that core did not fit, cannot be.
  const fits = list ? item.text?.listEntries?.map(entry => entry.text) : [item.text];
  if (!list && !paragraphGaps(item.text, values[0])) { reject('unsupported-text'); return undefined; }
  if (values.some((value, index) => Array.isArray(value) && value.some((run, runIndex) => run && typeof run === 'object' && run.text !== '' &&
    OWN_TYPE.some(key => run[key] !== undefined) && !fittedFragment(fittedRuns(fits?.[index]), runIndex, run)?.style))) {
    reject('unsupported-text'); return undefined;
  }
  if (values.some(value => !richSupported(value))) {
    reject(values.some(value => Array.isArray(value) && value.some(run => run?.cite !== undefined || run?.footnote !== undefined)) ? 'annotated-text' : 'unsupported-text');
    return undefined;
  }
  if (values.some(value => hasRtl(ownText(value)) || /\t|[\u0000-\u0008\u000B\u000C\u000E-\u001F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/.test(ownText(value))) || !values.some(value => ownText(value).length)) {
    reject('unsupported-text'); return undefined;
  }
  // A block on a card (LH-22) is a native text box at its place inside the card, never bound to the Body placeholder: Change Layout
  // would move it away from its card, as it would a carded picture.
  // RR-105 (opf#1089): PowerPoint wraps the body itself, so its box must keep core's lines whole (see nativeWrapBox); a body whose lines
  // PowerPoint could break differently at any width keeps its measured shapes.
  const limits = item.frameBox ? {left: item.frameBox.x + CARD_BORDER, right: item.frameBox.x + item.frameBox.width - CARD_BORDER} : {left: 0, right: geometry.width ?? Infinity};
  const wrap = nativeWrapBox(item, values, list, limits, textMeasurement, collectMeasurement, fits);
  if (!wrap) { reject('tight-wrap'); return undefined; }
  if (item.frameBox) return {item, values, list, ...(numbering ? {numbering} : {}), region: region?.name ?? 'Body', box: {...item.box}, anchor: 'top', carded: true, wrap};
  // LH-48: core sets a lone block that fills too little of the body in the middle of its region; the placeholder anchors it there too.
  const centered = region && item.box.height < region.box.height - 1 && Math.abs(item.box.y + item.box.height / 2 - (region.box.y + region.box.height / 2)) < 1;
  // opf#1481: core moves a block out of its region's box (a note follows its table a gap under the last row, LH-48): the placeholder is
  // written where core drew the text, at the item's box anchored at the top, not at the region's box, which would put the note at the
  // region's top. A block at the region's top (or its bottom, in a bottom-anchored region) or centered in it keeps the region's box.
  const regionAnchor = region?.anchor ?? 'top';
  const atRegionEdge = region && (regionAnchor === 'bottom' ? Math.abs(item.box.y + item.box.height - (region.box.y + region.box.height)) < 1 : Math.abs(item.box.y - region.box.y) < 1);
  if (region && !centered && !atRegionEdge && regionAnchor !== 'middle') return {item, values, list, ...(numbering ? {numbering} : {}), region: region.name, box: {...item.box}, anchor: 'top', wrap};
  if (region) return {item, values, list, ...(numbering ? {numbering} : {}), region: region.name, box: {...region.box}, anchor: centered ? 'middle' : region.anchor ?? 'top', wrap};
  return {item, values, list, ...(numbering ? {numbering} : {}), region: 'Body', ...automaticPlacement(item, list, geometry, wrap), wrap};
}

/**
 * The text's own height as PowerPoint stacks it (px): each line at its paragraph's exact spacing (a:lnSpc a:spcPts, which the package writer
 * writes in whole hundredths of a point) and each later list entry's space before (a:spcBef), with no space after and no insets
 * (addNativeBody and nativeBodyDefaults write both as 0). It is what PowerPoint centers in a box anchored in the middle, and what it
 * puts against the bottom of one anchored at the bottom.
 */
export function nativeTextHeight(item, list) {
  const points = value => Math.round(value * 100) / 100;
  // FR-13 B: a text's paragraphs stand apart by core's paragraph gaps (paragraphSpacing), written as space before.
  if (!list) return (paragraphLines(item.text, item.runs ?? item.value) ?? [{count: item.text.lines?.length ?? 1, pitch: item.text.lineHeight}])
    .reduce((total, {count, pitch}) => total + count * points(pitch * .75) / .75, 0) + (paragraphGaps(item.text, item.runs ?? item.value) ?? []).reduce((total, gap) => total + (gap > 0 ? points(gap * .75) / .75 : 0), 0);
  const entries = item.text.listEntries;
  return entries.reduce((total, entry, index) => {
    const previous = entries[index - 1];
    const gap = previous ? Math.max(0, entry.textBox.y - (previous.textBox.y + previous.textBox.height)) * .75 : 0;
    return total + (entry.text.lines?.length ?? 1) * points(entry.text.lineHeight * .75) / .75 + (gap > 0 ? points(gap) / .75 : 0);
  }, 0);
}

/**
 * Open choice 6, option D (the owner's decision, 2026-11-24): a native body on a slide without a layout region, which core set in the
 * middle (or at the bottom) of the space it was given, is written as a box over that space anchored in the middle (or at the bottom), so
 * PowerPoint keeps the text there when someone adds or removes lines; text core set at the top keeps its box, anchored at the top.
 *
 *   space     the slide's content box (core `contentBox`, below the headings and above the footer), when the text is the one block of
 *             the column it stands in: a block above or below it that shares some of its width (two blocks stacked in one column, which
 *             core centers as one group), or one beside it in its rows, leaves the text its own box, so no box covers another block
 *   middle    the text's center lies in the middle of that space (core centered it, LH-48): the box grows by the same amount above and
 *             below the text's own center (its top plus nativeTextHeight / 2, which is not the hugging box's center: core's box is a few
 *             pixels taller than the lines PowerPoint stacks), as far as the nearer end of the space allows
 *   bottom    the text ends at the bottom of the space and starts below its top: the box runs from the top of the space to the end of
 *             the text's own height, so the last line stays where it is
 *
 * Either way the lines open exactly where the top-anchored box put them. The box stays horizontally as nativeWrapBox placed it.
 */
export function automaticPlacement(item, list, geometry, wrap = {x: item.box.x, width: item.box.width}) {
  const hugging = {box: {...item.box}, anchor: 'top'};
  const area = geometry.contentBox;
  if (!area) return hugging;
  // The column is as wide as the box PowerPoint gets: the item's, and the wrap's slack beyond it (nativeWrapBox).
  const top = item.box.y, bottom = item.box.y + item.box.height, left = Math.min(item.box.x, wrap.x), right = Math.max(item.box.x + item.box.width, wrap.x + wrap.width);
  const start = area.y, end = area.y + area.height;
  if (top < start - 1 || bottom > end + 1) return hugging;
  for (const other of geometry.items ?? []) {
    if (other === item) continue;
    const box = other.frameBox ?? other.box;
    if (!box || box.x >= right - .5 || box.x + box.width <= left + .5) continue;
    // A block above or below in the same column (a stack core set as one group), or beside the text in its rows: the text is not the one
    // block of its space, so it keeps its own box; each block of a stack keeps to its own part of the column.
    if (box.y + box.height > area.y + .5 && box.y < area.y + area.height - .5) return hugging;
  }
  const height = nativeTextHeight(item, list);
  if (!(height > 0) || end - start <= item.box.height + 1) return hugging;
  const middle = Math.abs((top + bottom) / 2 - (start + end) / 2) < 1;
  const atBottom = !middle && Math.abs(bottom - end) < 1 && top - start > 1;
  if (middle) {
    const center = top + height / 2, half = Math.min(center - start, end - center);
    if (half < height / 2) return hugging;
    return {box: {...item.box, y: center - half, height: 2 * half}, anchor: 'middle', grown: true};
  }
  if (atBottom) return {box: {...item.box, y: start, height: top + height - start}, anchor: 'bottom', grown: true};
  return hugging;
}

// RR-105 (opf#1089). PowerPoint's advances and kerning differ from core's measurement by a fraction of a percent, so a native body written
// at exactly core's wrap width broke a line core measured as fitting (layout-sampler slide 41: a line 0.45 px inside its 483.55 px box
// wrapped to two lines and ran out of its card), and a body written at its region's width (wider than core's measure) or holding lines
// core balanced could take up a word that core put on the next line. In the native box every line keeps WRAP_MARGIN of core's wrap width
// free, and every soft break overruns the box by at least as much: core's line plus the first unit of the next line does not fit.
export const WRAP_MARGIN = .01;
const CARD_BORDER = 1; // px: the card's outline (0.75 pt) is its inner edge
// A space PowerPoint may break at: whitespace other than the no-break spaces (bindNoBreak writes U+00A0).
const BREAKABLE = /[^\S  ﻿]/u;
const HYPHEN = /[-‐‒–—]/u;

/**
 * The text of a planned native body, paragraph by paragraph, with core's lines as ranges of each paragraph and a measurer of the runs as
 * PowerPoint receives them (no-break spaces bound, each run in its own face and written size). Undefined when core's lines are not the
 * paragraphs' text (nothing can then be verified).
 */
export function nativeBodyLines(item, values, list, textMeasurement, fits) {
  const base = item.textStyle, measurers = new Map();
  // FR-13 B: each run is measured in the style it is written with (nativeRunStyle): its face, capitals (small capitals at their scale) and
  // letterSpacing, which textWidthMeasurer adds. Without `fits` (a title) a run takes the block's style with its family, bold and italic.
  const measurer = (run, fragment) => {
    const style = nativeRunStyle(base, run, fragment, textMeasurement);
    const key = JSON.stringify([style.fontFamily, style.fontFace?.family, style.fontWeight, style.requestedWeight, !!style.italic, !!style.caps, !!style.smallCaps, style.letterSpacing ?? 0]);
    if (!measurers.has(key)) measurers.set(key, textWidthMeasurer(style, textMeasurement));
    return measurers.get(key);
  };
  const paragraphs = [];
  const source = (value, lines, fit) => {
    // One value: its runs (bound as written) and its lines; a text value's hard breaks start new paragraphs.
    const authored = runsOf(value).map(entry => typeof entry === 'string' ? {text: entry} : entry);
    const fitted = fits ? fittedRuns(fit) : undefined;
    const runs = authored.map((run, runIndex) => ({text: bindNoBreak(run.text), size: run.fontSize !== undefined ? run.fontSize / .75 : item.text.fontSize,
      measure: measurer(run, fitted && fittedFragment(fitted, runIndex, run))}));
    // Core's lines are slices of the authored text; binding no-break spaces keeps every offset.
    const whole = authored.map(run => run.text).join('');
    let cursor = 0, current = {runs, lines: []};
    paragraphs.push(current);
    for (const line of lines) {
      if (!whole.startsWith(line, cursor)) return false;
      current.lines.push({start: cursor, end: cursor + line.length});
      cursor += line.length;
      const hard = /^(?:\r\n|\r|\n)/.exec(whole.slice(cursor));
      if (hard) { cursor += hard[0].length; current = {runs, lines: []}; paragraphs.push(current); }
    }
    return cursor === whole.length;
  };
  if (list) {
    if (!values.every((value, index) => source(value, item.text.listEntries[index]?.text?.lines ?? [], fits?.[index]))) return undefined;
  } else if (!source(values[0], item.text.lines ?? [], fits?.[0])) return undefined;
  const width = (runs, start, end) => {
    let total = 0, offset = 0;
    for (const run of runs) {
      const from = Math.max(start, offset), to = Math.min(end, offset + run.text.length);
      if (to > from) total += run.measure(run.text.slice(from - offset, to - offset), run.size);
      offset += run.text.length;
    }
    return total;
  };
  return {paragraphs, width};
}

/**
 * The widths that decide a native wrap of core's lines: `widest`, the widest line without the spaces that hang at its end, and `unbroken`,
 * the narrowest soft-wrapped line with the first unit of the next line (Infinity with no soft break): the next line's first word, to a
 * breakable space or through a hyphen, or its first character after a break inside a word. A box that wraps between the two keeps the
 * lines. Undefined when the lines cannot be verified.
 */
export function nativeWrapWidths(item, values, list, textMeasurement, fits) {
  const text = nativeBodyLines(item, values, list, textMeasurement, fits);
  if (!text) return undefined;
  let widest = 0, unbroken = Infinity;
  for (const {runs, lines} of text.paragraphs) {
    const whole = runs.map(run => run.text).join('');
    lines.forEach((line, index) => {
      let end = line.end;
      while (end > line.start && BREAKABLE.test(whole[end - 1])) end--;
      widest = Math.max(widest, text.width(runs, line.start, end));
      const next = lines[index + 1];
      if (!next) return;
      const afterWord = line.end > line.start && (BREAKABLE.test(whole[line.end - 1]) || HYPHEN.test(whole[line.end - 1]));
      let unit = next.start;
      if (afterWord) {
        while (unit < next.end && !BREAKABLE.test(whole[unit]) && !HYPHEN.test(whole[unit])) unit++;
        if (unit < next.end && HYPHEN.test(whole[unit])) unit++;
      }
      if (unit === next.start && next.end > next.start) unit += String.fromCodePoint(whole.codePointAt(next.start)).length;
      unbroken = Math.min(unbroken, text.width(runs, line.start, unit));
    });
  }
  return {widest, unbroken};
}

/**
 * The native body's horizontal box (`x`, `width`, px; a list's includes its marker indent): core's wrap width plus about one average
 * character of slack, narrowed or widened so the widest line and the narrowest soft break both keep WRAP_MARGIN of core's wrap width, and
 * never past `limits` (a card's inner edge, else the slide) on the side the alignment grows (both sides for centered text, which keeps its
 * center). Undefined when no width keeps every line.
 */
export function nativeWrapBox(item, values, list, limits, textMeasurement, collectMeasurement, fits) {
  const indent = list ? item.text.listEntries[0].marker.indent : 0, wrapWidth = item.box.width - indent;
  const widths = wrapWidth > 0 ? nativeWrapWidths(item, values, list, textMeasurement, fits) : undefined;
  if (!widths) return undefined;
  const margin = WRAP_MARGIN * wrapWidth;
  const style = resolveTextStyle(item.textStyle, textMeasurement);
  if (collectMeasurement) {
    collectMeasurement({text: styledText('abcdefghijklmnopqrstuvwxyz', style), size: item.text.fontSize, style});
    return undefined;
  }
  const average = textWidthMeasurer(style, textMeasurement)('abcdefghijklmnopqrstuvwxyz', item.text.fontSize) / 26;
  const alignment = list ? nativeAlignment(item, true) : item.alignment ?? 'left';
  const left = Math.max(0, item.box.x - limits.left), right = Math.max(0, limits.right - (item.box.x + item.box.width));
  const room = alignment === 'center' ? 2 * Math.min(left, right) : alignment === 'right' ? left : right;
  const low = widths.widest + margin, high = Math.min(widths.unbroken - margin, wrapWidth + room);
  if (!(low <= high)) return undefined;
  const width = indent + Math.min(Math.max(wrapWidth + average, low), high);
  const grow = width - item.box.width;
  return {x: item.box.x - (alignment === 'center' ? grow / 2 : alignment === 'right' ? grow : 0), width};
}

// RR-105 (opf#1127): the same two-sided wrap margin for a plain wrapped title. Its heading area is a hard boundary;
// an automatic heading uses the content frame horizontally when that frame contains it.
export function nativeTitleWrapBox(item, geometry, textMeasurement, {nativeStyle, report = () => {}, collectMeasurement} = {}) {
  const style = {...item.textStyle, ...nativeStyle};
  // The physical family and style flags the writer serializes are the measurement target. Do not carry metadata for another face.
  delete style.fontFace;
  delete style.sourceFontFamily;
  try {
    const resolution = textMeasurement?.resolveFont?.(style);
    // A visual replacement cannot verify native soft breaks. The authored face/size stay editable as measured lines.
    if (resolution?.substitute && resolution.compatibility === 'visual' || nativeStyle?.fontFamily !== undefined && nativeStyle.fontFamily !== item.textStyle.fontFamily && !resolution) {
      report('font-metrics'); return undefined;
    }
    // RR-105 (opf#1291): a rich title's runs in another weight or slant are another face, which must be measured exactly too.
    for (const run of runsOf(item.value)) {
      if (typeof run === 'string' || run.bold === undefined && run.italic === undefined) continue;
      const face = textMeasurement?.resolveFont?.({...style, fontWeight: run.bold === undefined ? style.fontWeight : run.bold ? 700 : 400, italic: run.italic ?? style.italic});
      if (face?.substitute && face.compatibility === 'visual') { report('font-metrics'); return undefined; }
    }
    const heading = geometry.headingAreas?.find(area => area.name === 'title' && !area.collapsed);
    let area = heading?.box ?? geometry.contentBox;
    const inside = area && item.box.x >= area.x - 1e-6 && item.box.x + item.box.width <= area.x + area.width + 1e-6;
    // A placed-picture heading can be wider than the body's frame. Its authored title box is then the conservative boundary.
    if (!inside) area = item.box;
    const limits = {left: Math.max(0, area.x), right: Math.min(geometry.width, area.x + area.width)};
    // A right-to-left title grows from its physical edge (`alignment` is logical: a start-aligned Arabic title is right-aligned).
    const physical = item.text?.directions?.[0] === 'rtl' ? {left: 'right', right: 'left'}[item.alignment ?? 'left'] ?? item.alignment : item.alignment;
    const wrap = nativeWrapBox({...item, textStyle: style, alignment: physical}, [item.value], false, limits, textMeasurement, collectMeasurement);
    if (!wrap) report('tight-wrap');
    return wrap;
  } catch (error) {
    // A provider may know the logical family but not the physical native face. Preserve the title rather than assuming shared metrics.
    if (error?.code !== 'font-unavailable') throw error;
    report('font-metrics'); return undefined;
  }
}

// RR-88: the native auto-number (`a:buAutoNum`) that reproduces core's markers, or undefined when the entries are not one sequence.
function nativeNumbering(entries) {
  const first = entries[0]?.marker?.number;
  if (!first || !Number.isInteger(first.value) || first.value < 1) return undefined;
  const scheme = autoNumScheme(first.style, first.suffix);
  return entries.every((entry, index) => {
    const number = entry.marker?.number;
    return number && number.value === first.value + index && autoNumScheme(number.style, number.suffix) === scheme;
  }) ? {style: scheme, startAt: first.value} : undefined;
}

/** Whole authored paragraphs, retaining hard breaks only. Styling uses selected native families. */
/** FR-13: a letterSpacing in em as PowerPoint's spc in points at `fontSize` points (the package writer's charSpacing), on PowerPoint's 0.01 pt grid. */
const letterSpacingPoints = (em, fontSize) => Math.round(em * fontSize * 100) / 100;

export function addNativeBody(slide, plan, context, options, helpers) {
  const {item, values, list, box, anchor} = plan;
  const base = item.textStyle;
  const baseFont = helpers.nativeFontOptions(base);
  const paragraphs = [], latinFragments = [];
  let sourceRun = 0;
  for (const [valueIndex, value] of values.entries()) {
    let paragraph = [];
    paragraphs.push(paragraph);
    const fitted = fittedRuns(list ? item.text.listEntries[valueIndex]?.text : item.text);
    for (const [runIndex, source] of runsOf(value).entries()) {
      const authored = typeof source === 'string' ? {text: source} : source;
      // opf#1553: the color of a fitted run (core's emphasis) is the color of the native run.
      // It is read only where the fitted run is this run (the same text at the same index).
      const fragment = fittedFragment(fitted, runIndex, authored);
      const run = fragment ? {...authored, color: fragment.run.color} : authored;
      // FR-13 B: the style nativeWrapBox measured this run with (nativeRunStyle).
      const style = nativeRunStyle(base, authored, fragment, options.textMeasurement);
      const hex = helpers.exportColor(run.color, context, context.colors.text);
      const color = helpers.linkColor(run, helpers.nativeColor(run.color, hex, context, context.textColor), context);
      const fontSize = run.fontSize ?? item.text.fontSize * .75;
      // FR-13 B: the run's weight face (nativeFontOptions), capitals (cap="all" or "small"; an authored caps "none" under capitals is
      // cap="none") and letterSpacing (spc in points at the run's size), as the measured shapes write them (eyebrowOptions). nativeWrapBox
      // measured core's lines with them (textWidthMeasurer).
      const runOptions = {...helpers.nativeFontOptions(style), fontSize, ...(authored.caps === 'none' ? {caps: 'none'} : {}),
        ...helpers.eyebrowOptions(style, run.fontSize !== undefined ? run.fontSize / .75 : item.text.fontSize),
        color, transparency: hex.length === 8 ? (1 - parseInt(hex.slice(6), 16) / 255) * 100 : 0,
        underline: run.underline ? {style: 'sng', color} : {style: 'none'}, strike: run.strikethrough ? 'sngStrike' : undefined,
        hyperlink: exportHyperlink(run.link, context), ...helpers.langOptions(context, run.language)};
      // LH-11: PowerPoint wraps the body itself, so the spaces core's line breaker never breaks at are no-break spaces (import writes them back).
      const pieces = bindNoBreak(run.text).split(/\r\n|\r|\n/);
      let sourceOffset = 0;
      pieces.forEach((text, index) => {
        if (index) { paragraph = []; paragraphs.push(paragraph); }
        paragraph.push({text, options: {...runOptions}});
        latinFragments.push({text,source:run.text,start:sourceOffset,end:sourceOffset+text.length,sourceRun,style:{...style,...(run.language?{lang:run.language}:{})}});
        sourceOffset += text.length + (/^(?:\r\n|\r|\n)/.exec(run.text.slice(sourceOffset+text.length))?.[0].length ?? 0);
      });
      sourceRun++;
    }
  }
  const indent = list ? item.text.listEntries[0].marker.indent * .75 : undefined;
  // FR-12: the one bullet every entry has (planOne). A bullet in the text's own size and color needs no more than its character.
  const bullet = list && !plan.numbering ? item.text.listEntries[0].marker : undefined;
  const paragraphOptions = !list ? {bullet: false} : plan.numbering ? {bullet: {type: 'number', style: plan.numbering.style, startAt: plan.numbering.startAt, indent}, indentLevel: 0}
    : {bullet: {characterCode: bullet.text.codePointAt(0).toString(16).padStart(4, '0'), indent}, indentLevel: 0};
  // LH-98: core's measured line pitch as exact spacing, as native titles write it, and core's gap between list entries as space before
  // each later entry, so the native body ends where core's body box ends. A multiple (122%) applies to the face's own line height
  // (its ascent plus descent), which draws lines about 20% taller than core measured. A list entry is one paragraph (an entry with a
  // hard break falls back to measured shapes), so paragraph `index` is entry `index`.
  const entries = list ? item.text.listEntries : undefined;
  // #1590: a text's paragraph has the pitch of its own largest run.
  const textPitches = list ? undefined : paragraphLines(item.text, values[0]);
  const pitch = index => (textPitches?.[index]?.pitch ?? (entries?.[index]?.text ?? item.text).lineHeight) * .75;
  // FR-13 B: a text's paragraphSpacing is core's gap before each later paragraph (paragraphGaps), written as space before.
  const textGaps = list ? undefined : paragraphGaps(item.text, values[0]) ?? [];
  const gapBefore = index => {
    if (!list) return (textGaps[index] ?? 0) * .75;
    const entry = entries?.[index], previous = entries?.[index - 1];
    return entry && previous ? Math.max(0, entry.textBox.y - (previous.textBox.y + previous.textBox.height)) * .75 : 0;
  };
  const runs = paragraphs.flatMap((paragraph, index) => {
    if (!paragraph.length) paragraph = [{text: '', options: {}}];
    const spacing = {lineSpacing: pitch(index), ...(gapBefore(index) > 0 ? {paraSpaceBefore: gapBefore(index)} : {})};
    return paragraph.map((run, position) => ({...run, options: {...run.options, ...paragraphOptions, ...spacing,
      breakLine: position === paragraph.length - 1 && index < paragraphs.length - 1}}));
  });
  const objectName = `OPF native body ${item.path}`;
  if (bullet && (bullet.paint || bullet.text !== '•' || bullet.fontSize !== item.text.listEntries[0].text.fontSize)) context.listMarkers.set(objectName, helpers.listMarker(bullet, context, options));
  context.nativeLatinSlots.remember(context.slideIndex,objectName,latinFragments,item.path);
  // RR-105: the box wraps where core wrapped (nativeWrapBox), at the item's columns (a region can be wider than core's measure).
  const {x, width} = plan.wrap;
  slide.addText(runs, {...helpers.textBoxOptions({x: x / 96, y: box.y / 96, w: width / 96, h: box.height / 96}, context, item.text.fontSize * .75),
    ...baseFont, ...paragraphOptions, objectName, align: nativeAlignment(item, list), valign: {top: 'top', middle: 'middle', bottom: 'bottom'}[anchor],
    fit: 'none', wrap: true, lineSpacing: pitch(0), lineSpacingMultiple: undefined, bold: false, italic: false});
  // Defaults for blank/appended paragraphs must name the selected family too, and keep the block's letter spacing.
  const spc = base.letterSpacing ? ` spc="${Math.round(letterSpacingPoints(base.letterSpacing, item.text.fontSize * .75) * 100)}"` : '';
  // FR-13 B: and the block's capitals (ST_TextCharacterProperties order: sz, b, i, cap, spc).
  const cap = base.caps ? ' cap="all"' : base.smallCaps ? ' cap="small"' : '';
  const defaults = `<a:defRPr sz="${Math.round(item.text.fontSize * 75)}" b="${baseFont.bold ? 1 : 0}" i="${baseFont.italic ? 1 : 0}"${cap}${spc}><a:solidFill>${helpers.solidColorXml(context.textColor)}</a:solidFill><a:latin typeface="${escapeXml(baseFont.fontFace)}"/></a:defRPr>`;
  return {objectName, defaults};
}

/** RR-88: a native title is written with an explicit no-autofit body, so the Title placeholder's own autofit cannot shrink or move it. */
// RR-105 (opf#1291): `margins` (name -> [{marL, marR}] in px, one per paragraph) start each line of a fixed-break title where core
// placed it by its ink.
export function nativeTitleAutofit(xml, names, margins = new Map()) {
  if (!names?.size) return xml;
  return xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
    const name = shape.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1];
    if (!names.has(name)) return shape;
    shape = shape.replace(/(<a:bodyPr\b[^>]*>)[\s\S]*?<\/a:bodyPr>/, '$1<a:noAutofit/></a:bodyPr>');
    const paragraphs = margins.get(name);
    if (!paragraphs) return shape;
    const emu = value => Math.round(value * 9525);
    let index = 0;
    return shape.replace(/<a:pPr\b([^>]*?)(\/?)>/g, (node, attributes, empty) => {
      const margin = paragraphs[index++] ?? {marL: 0, marR: 0};
      return `<a:pPr${attributes.replace(/\s(?:marL|marR|indent)="[^"]*"/g, '')} marL="${emu(margin.marL)}"${margin.marR > .01 ? ` marR="${emu(margin.marR)}"` : ''} indent="0"${empty}>`;
    });
  });
}

/**
 * RR-105 (opf#1291, PowerPoint probe 4, 2026-11-13): where a bound title's first line sits follows the face of its end-of-paragraph
 * mark, not its run's East Asian slot. With the mark faceless (the title style's +mj-lt, the heading face) the first line sat lower than
 * a free text box's by 1 px (Arial Black, Roboto), 2 px (Bookman Old Style, Montserrat) or 3 px (Impact) at 960 under an Aptos body;
 * with the mark on the body face, as a free box inherits it, it sat exactly there on every face, one line or several, and a second
 * line kept the measured residual. So the titles 0.33.0 wrote as free boxes name the body face (+mn-lt, +mn-ea) on each end mark.
 */
export function nativeTitleEndMarks(xml, names) {
  if (!names?.size) return xml;
  const faces = '<a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/>';
  return xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
    const name = shape.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1];
    if (!names.has(name)) return shape;
    return shape.replace(/<a:endParaRPr\b([^>]*?)\/>/g, (node, attributes) => `<a:endParaRPr${attributes}>${faces}</a:endParaRPr>`)
      .replace(/<a:endParaRPr\b([^>]*[^/])>([\s\S]*?)<\/a:endParaRPr>/g, (node, attributes, inner) => {
        if (/<a:(?:latin|ea)\b/.test(inner)) return node;
        const at = inner.search(/<a:(?:cs|sym|hlinkClick|hlinkMouseOver|rtl|extLst)\b/);
        return `<a:endParaRPr${attributes}>${at < 0 ? inner + faces : inner.slice(0, at) + faces + inner.slice(at)}</a:endParaRPr>`;
      });
  });
}

const NO_SPACE_BEFORE = '<a:spcBef><a:spcPts val="0"/></a:spcBef>', NO_SPACE_AFTER = '<a:spcAft><a:spcPts val="0"/></a:spcAft>';
// The spacing a paragraph does not write (LH-98 writes space before the later list entries), as 0, in schema order: lnSpc, spcBef, spcAft.
const zeroParagraphSpace = pPr => {
  if (!pPr.includes('<a:spcBef>')) pPr = pPr.includes('</a:lnSpc>') ? pPr.replace('</a:lnSpc>', `</a:lnSpc>${NO_SPACE_BEFORE}`) : pPr.replace(/^(<a:pPr\b[^>]*>)/, `$1${NO_SPACE_BEFORE}`);
  return pPr.includes('<a:spcAft>') ? pPr : pPr.replace('</a:spcBef>', `</a:spcBef>${NO_SPACE_AFTER}`);
};

/**
 * opf#1552: the weight and slant of every run, written (`b="0"` and `i="0"` too). The package writer emits `b` and `i` only when set, so a
 * regular run carried neither and read them from a level-1 paragraph's chain: the shape's list style (`a:lvl1pPr`), then the layout's
 * placeholder, which is bold where the layout's sample text was (template-layouts.js writes `b="1"` into every level). The list style's
 * `a:defPPr` is not one of the level styles and never reached the runs. Every other run property the layout's placeholder can set (size,
 * font faces) or that a paragraph's chain would supply (color, underline) is already written on the run, so the weight and the slant were
 * the whole hole; runs state them as they do the rest, which no layout, template or master can change.
 */
const explicitStyle = attributes => {
  for (const attribute of ['b', 'i']) if (!new RegExp(`\\s${attribute}="`).test(attributes)) {
    const at = attributes.search(/\s(?:u|strike|cap|spc|baseline|kern|dirty|err|smtClean|noProof)="/);
    attributes = at < 0 ? `${attributes} ${attribute}="0"` : `${attributes.slice(0, at)} ${attribute}="0"${attributes.slice(at)}`;
  }
  return attributes;
};

/**
 * FR-13 C: a subtitle bound to the Subtitle placeholder keeps the look of the free text box it was: no autofit (the placeholder's own
 * cannot shrink or move it), no space before or after a paragraph (the master's body style, which a Subtitle placeholder follows, has
 * space before), and every run's weight and slant written (a layout whose subtitle sample is bold makes its levels bold).
 */
export function nativeSubtitles(xml, names) {
  if (!names?.size) return xml;
  return xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
    const name = shape.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1];
    if (!names.has(name)) return shape;
    shape = shape.replace(/(<a:bodyPr\b[^>]*?)(?:\/>|>[\s\S]*?<\/a:bodyPr>)/, '$1><a:noAutofit/></a:bodyPr>');
    shape = shape.replace(/<a:pPr\b([^>]*?)\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/g, (pPr, empty) => empty !== undefined ? `<a:pPr${empty}>${NO_SPACE_BEFORE}${NO_SPACE_AFTER}</a:pPr>` : zeroParagraphSpace(pPr));
    return shape.replace(/<a:rPr\b([^>]*?)(\/?)>/g, (rPr, attributes, empty) => `<a:rPr${explicitStyle(attributes)}${empty}>`);
  });
}

/** Only prototype objects receive explicit no-autofit and paragraph typing defaults. */
export function nativeBodyDefaults(xml, records) {
  if (!records?.size) return xml;
  return xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
    const name = shape.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1];
    const defaults = records.get(name);
    if (!defaults) return shape;
    shape = shape.replace(/(<a:bodyPr\b[^>]*>)[\s\S]*?<\/a:bodyPr>/, '$1<a:noAutofit/></a:bodyPr>');
    // LH-91: no space before or after a paragraph, as core measured the lines. A body bound to a placeholder would otherwise take the
    // master's body style (spcBef 20%), and each paragraph would sit lower than in a text box beside it.
    shape = shape.replace(/<a:pPr\b([^>]*?)\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/g, (pPr, empty) => empty !== undefined ? `<a:pPr${empty}>${NO_SPACE_BEFORE}${NO_SPACE_AFTER}</a:pPr>` : zeroParagraphSpace(pPr));
    shape = shape.replace(/<a:rPr\b([^>]*?)(\/?)>/g, (rPr, attributes, empty) => `<a:rPr${explicitStyle(attributes)}${empty}>`);
    const pPr = shape.match(/<a:pPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:pPr>)/)?.[0] ?? '<a:pPr/>';
    const paragraphDefault = pPr.replace(/<a:pPr\b/, '<a:defPPr').replace(/<\/a:pPr>/, '</a:defPPr>').replace(/<a:defRPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:defRPr>)/g, '');
    const withDefaults = paragraphDefault.endsWith('/>') ? paragraphDefault.slice(0, -2) + `>${defaults}</a:defPPr>` : paragraphDefault.replace('</a:defPPr>', `${defaults}</a:defPPr>`);
    shape = shape.replace(/<a:lstStyle\s*\/>/, `<a:lstStyle>${withDefaults}</a:lstStyle>`);
    return shape.replace(/<a:endParaRPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:endParaRPr>)/g, defaults.replaceAll('a:defRPr', 'a:endParaRPr'));
  });
}
