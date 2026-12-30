// RR-33: numbered lists. OPF `numbering` (a style, a start and a suffix per list level) is written as native
// `a:buAutoNum` and read back from it.
//
// Export: every marker line of a measured list is its own text box (see addMeasuredList), so each carries the number
// core counted as `startAt`; there is nothing for PowerPoint to count across boxes.
// Import: `a:buAutoNum` of a native paragraph is read with PowerPoint's own counting (consecutive paragraphs of one
// level and one scheme count up from `startAt`; a paragraph of another scheme or start begins a new sequence; a
// shallower or unnumbered paragraph ends the deeper sequences), then the numbers of the whole list are expressed as the
// shortest `numbering` plus per-entry `start` values that reproduce them.

import {XMLParser} from './xml.js';
import {attachTextTags, decodeTextTag} from './code-provenance.js';
import {currentListPath} from './legacy-tags.js';
import {isListNumber} from './generated-text.js';

const STYLES = ['numbers', 'roman-upper', 'roman-lower', 'alpha-upper', 'alpha-lower'];
const STYLE_STEMS = {numbers: 'arabic', 'roman-upper': 'romanUc', 'roman-lower': 'romanLc', 'alpha-upper': 'alphaUc', 'alpha-lower': 'alphaLc'};
// FR-12: `none` is DrawingML's plain scheme, which exists for arabic only (`arabicPlain`); core draws another style with a period.
const SUFFIX_TAILS = {period: 'Period', paren: 'ParenR', 'paren-both': 'ParenBoth', none: 'Plain'};

/** The `a:buAutoNum@type` scheme of an OPF style and suffix. */
export const autoNumScheme = (style, suffix = 'period') => `${STYLE_STEMS[style]}${SUFFIX_TAILS[suffix]}`;

const SCHEMES = new Map(STYLES.flatMap(style => Object.keys(SUFFIX_TAILS).filter(suffix => suffix !== 'none' || style === 'numbers').map(suffix => [autoNumScheme(style, suffix), {style, suffix}])));
/** OPF style and suffix of a native scheme, or `undefined` for a scheme OPF has no equivalent for. */
export const schemeNumbering = type => SCHEMES.get(type);

/** `startAt` of a native auto-number: an integer from 1 to 32767, default 1. */
export function autoNumStart(value) {
  if (value === undefined || value === '') return 1;
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 32767 ? number : undefined;
}

/**
 * The number each paragraph of one native shape displays, by PowerPoint's counting. `paragraphs` are
 * `{level, autoNum?: {type, startAt}}`; returns the displayed numbers (`undefined` for an unnumbered paragraph).
 */
export function displayedNumbers(paragraphs) {
  const sequences = [];
  return paragraphs.map(paragraph => {
    const level = Number.isInteger(paragraph.level) && paragraph.level >= 0 ? paragraph.level : 0;
    if (!paragraph.autoNum) { sequences.length = Math.min(sequences.length, level); return undefined; }
    const start = autoNumStart(paragraph.autoNum.startAt) ?? 1, type = paragraph.autoNum.type ?? 'arabicPeriod';
    const current = sequences[level];
    const value = current && current.type === type && current.start === start ? current.value + 1 : start;
    sequences[level] = {type, start, value};
    sequences.length = level + 1;
    return value;
  });
}

const entryOf = ({style, start, suffix}) => {
  const fields = {...(style !== 'numbers' ? {style} : {}), ...(start !== 1 ? {start} : {}), ...(suffix !== 'period' ? {suffix} : {})};
  const names = Object.keys(fields);
  if (!names.length) return 'numbers';
  return names.length === 1 && names[0] === 'style' ? style : fields;
};

/**
 * The OPF numbering of a native list: `paragraphs` are `{level, number?: {type, value}}` in reading order (`number` is the
 * displayed number and its scheme). Returns `{numbering, starts, diagnostics}`: `numbering` is the shortest authored form
 * (`undefined` when the list is not numbered), `starts` maps a paragraph index to the entry `start` that restores its
 * number, and `diagnostics` lists what could not be represented.
 */
export function deriveListNumbering(paragraphs) {
  const diagnostics = [];
  const numbered = paragraphs.filter(paragraph => paragraph.number);
  if (!numbered.length) return {numbering: undefined, starts: new Map(), diagnostics};
  // FR-12: a level whose every paragraph is unnumbered (bulleted or plain) under numbered levels is a `none` level; a level that mixes
  // numbered and unnumbered paragraphs has no OPF equivalent.
  const unnumbered = new Set(paragraphs.filter(paragraph => !paragraph.number && !paragraph.plain).map(paragraph => paragraph.level ?? 0));
  if (numbered.some(paragraph => unnumbered.has(paragraph.level ?? 0))) {
    diagnostics.push({code: 'numbering-mixed', message: 'A list level that mixes numbered and bulleted or plain paragraphs has no OPF equivalent (numbering applies to a whole level); it imports as bullets.'});
    return {numbering: undefined, starts: new Map(), diagnostics};
  }
  const levels = [];
  let unknown = false, mixedStyles = false;
  for (const paragraph of numbered) {
    const level = paragraph.level ?? 0;
    const known = schemeNumbering(paragraph.number.type);
    if (!known) { unknown = true; }
    const resolved = known ?? {style: 'numbers', suffix: 'period'};
    if (!levels[level]) levels[level] = {...resolved, start: paragraph.number.value};
    else if (levels[level].style !== resolved.style || levels[level].suffix !== resolved.suffix) mixedStyles = true;
  }
  if (unknown) diagnostics.push({code: 'numbering-scheme-adapted', message: 'A native numbering scheme OPF has no equivalent for (an East Asian, Hebrew or Arabic scheme, or a bullet-only scheme) imports as arabic with a period.'});
  if (mixedStyles) diagnostics.push({code: 'numbering-style-adapted', message: 'Entries of one list level use different native numbering schemes; OPF numbers a level in one style, so the first entry\'s style is used for the level.'});
  const deepest = Math.max(levels.length, ...[...unnumbered].map(level => level + 1));
  const filled = [];
  for (let level = 0; level < deepest; level++) filled[level] = unnumbered.has(level) ? 'none' : levels[level] ?? {...([...filled.slice(0, level)].reverse().find(entry => entry !== 'none') ?? {style: 'numbers', suffix: 'period'}), start: 1};
  // A trailing numbered level after the unnumbered ones keeps the array explicit; deeper levels repeat the last entry.
  // Per-entry starts: restart wherever the displayed number is not what counting gives.
  const counters = [], starts = new Map();
  paragraphs.forEach((paragraph, index) => {
    if (paragraph.plain) return;
    if (!paragraph.number) { counters.length = Math.min(counters.length, paragraph.level ?? 0); return; }
    const level = paragraph.level ?? 0, value = paragraph.number.value;
    const natural = counters[level] === undefined ? filled[level].start : counters[level] + 1;
    if (natural !== value) starts.set(index, value);
    counters[level] = value;
    counters.length = level + 1;
  });
  // The last entry repeats for deeper levels, so trailing equal entries are redundant.
  const same = (a, b) => a === b || (a !== 'none' && b !== 'none' && a.style === b.style && a.suffix === b.suffix && a.start === b.start);
  while (filled.length > 1 && same(filled.at(-1), filled.at(-2))) filled.pop();
  const entries = filled.map(entry => entry === 'none' ? 'none' : entryOf(entry));
  return {numbering: entries.length === 1 && entries[0] !== 'none' ? entries[0] : entries, starts, diagnostics};
}

/** The suffix core draws for a level that writes none: nothing for `numbers` on a chip, else a period (core defaultNumberingSuffix). */
const defaultSuffix = (style, chip) => chip && typeof chip === 'object' && style === 'numbers' ? 'none' : 'period';

/** A canonical form of an authored `numbering`, for comparing two spellings of the same numbering. */
export function canonicalNumbering(numbering) {
  const list = Array.isArray(numbering) ? numbering : [numbering];
  const resolved = list.map(entry => entry === 'none' && Array.isArray(numbering) ? 'none' : typeof entry === 'string' ? {style: entry, start: 1, suffix: 'period'} : {style: entry?.style ?? 'numbers', start: entry?.start ?? 1, suffix: entry?.suffix ?? defaultSuffix(entry?.style ?? 'numbers', entry?.chip), ...(entry?.color !== undefined ? {color: entry.color} : {}), ...(entry?.marker !== undefined ? {marker: entry.marker} : {})});
  while (resolved.length > 1 && JSON.stringify(resolved.at(-1)) === JSON.stringify(resolved.at(-2))) resolved.pop();
  return JSON.stringify(resolved);
}

/**
 * Add `autoNum` (the paragraph's `a:buAutoNum` attributes) and the displayed `number` ({type, value}) to the numbered
 * paragraphs of one native shape. Paragraphs without a native auto-number are returned unchanged.
 */
export function withDisplayedNumbers(paragraphs) {
  if (!paragraphs.some(paragraph => paragraph.autoNum)) return paragraphs;
  const numbers = displayedNumbers(paragraphs);
  return paragraphs.map((paragraph, index) => numbers[index] === undefined ? paragraph : {...paragraph, number: {type: paragraph.autoNum.type ?? 'arabicPeriod', value: numbers[index]}});
}

// FR-12: number chips (numbering[].chip). The export draws each chip as a native preset shape behind its paragraph's auto-number, tagged
// OPF_NUMBER_CHIP_V1 with the entry's path, its level and the level's chip as written; the import consumes the tagged shapes (they are
// the drawing of a chip, not content) and puts each chip back on its level of the list's numbering. A level's `color` without a
// chip is the same tag, with `color` and no chip, on the entry's first line shape, which stays content.
const CHIP_TAG = 'OPF_NUMBER_CHIP_V1', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const chipParser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const chipDecoder = new TextDecoder('utf-8', {fatal: true}), array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Bind each number chip shape to its entry with a native tag (export, after the package is written). */
export function attachNumberChipTags(entries, tags) {
  if (tags?.size) attachTextTags(entries, tags, CHIP_TAG, 'opfNumberChip', 'numberChip');
}

/**
 * Import: the number chip shapes of a slide (consumed: a valid OPF_NUMBER_CHIP_V1 tag with a chip) and every tag's record
 * ({path, level, chip} or {path, level, color}). A chip someone typed words into is `retyped`: it stays on the slide as a shape too.
 */
export function importNumberChips(shapes, relationships, entries, textOf = () => '') {
  const consumed = new Set(), retyped = new Set(), records = [];
  for (const [index, shape] of shapes.entries()) {
    for (const link of array(shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags'])) {
      const rel = relationships.get(link['r:id']);
      if (rel?.type !== REL || rel.targetMode === 'External' || !entries[rel.path]) continue;
      try {
        for (const tag of array(chipParser.parse(chipDecoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag'])) {
          if (String(tag.name ?? '').toUpperCase() !== CHIP_TAG) continue;
          const record = decodeTextTag(tag.val);
          if (record?.v !== 1 || typeof record.path !== 'string' || !Number.isInteger(record.level) || record.level < 0) continue;
          if (record.chip && typeof record.chip === 'object' && !Array.isArray(record.chip)) {
            (isListNumber(textOf(index)) ? consumed : retyped).add(shape);
            records.push({path: currentListPath(record.path), level: record.level, chip: record.chip});
          } else if (record.chip === undefined && (typeof record.color === 'string' || (record.color && typeof record.color === 'object' && !Array.isArray(record.color)))) {
            records.push({path: currentListPath(record.path), level: record.level, color: record.color});
          }
        }
      } catch { /* an unreadable tag leaves the shape as ordinary content */ }
    }
  }
  return {consumed, retyped, records};
}

/**
 * Import: put each number chip (or a level's color) back on its level of the numbering of the list that holds its entry
 * (`records` from importNumberChips), where that list is still numbered and the level numbered. The numbering takes its array form
 * when levels differ.
 */
export function restoreNumberChips(document, records) {
  if (!records?.length || !document || typeof document !== 'object') return document;
  for (const {path, level, chip, color} of records) {
    const key = chip !== undefined ? 'chip' : 'color', value = chip ?? color;
    const parts = path.split('.').slice(0, -2);
    let payload = document;
    for (const part of parts) { payload = payload?.[/^\d+$/.test(part) ? Number(part) : part]; if (payload === undefined) break; }
    if (!payload || typeof payload !== 'object' || payload.numbering === undefined) continue;
    const list = Array.isArray(payload.numbering) ? [...payload.numbering] : [payload.numbering];
    const at = Math.min(level, list.length - 1), entry = list[at];
    if (entry === 'none' || (typeof entry === 'object' && entry?.[key] !== undefined)) continue;
    // A style name becomes its object form; `numbers`, the default style, is left out as the import writes defaults.
    const next = typeof entry === 'string' ? {...(entry === 'numbers' ? {} : {style: entry}), [key]: structuredClone(value)} : {...entry, [key]: structuredClone(value)};
    if (key === 'chip') {
      // The number read from the file has the suffix it was drawn with: on a chip the default is left out, and a period is written.
      const style = next.style ?? 'numbers', drawn = next.suffix ?? 'period';
      if (drawn === defaultSuffix(style, next.chip)) delete next.suffix; else next.suffix = drawn;
    }
    if (!Array.isArray(payload.numbering) && level === 0) { payload.numbering = next; continue; }
    // A level past the array's end takes the last entry: write the levels out to this one, so the chip stays on its own level.
    while (list.length <= level) list.push(list.at(-1));
    list[level] = next;
    payload.numbering = list;
  }
  return document;
}
