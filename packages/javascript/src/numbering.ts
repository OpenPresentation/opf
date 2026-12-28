/**
 * Numbered lists: the `numbering` field of `list` and `bullets` payloads.
 *
 * Pure helpers shared by composition (marker text and hanging indent), the validator, pagination and the
 * exporters, so the preview and the native PowerPoint export number every entry identically. Nothing here
 * measures text or reads a document beyond the items it is given.
 */
import { localizeDigits } from './numerals.js';

/** The five number styles OPF supports; each maps to a native PowerPoint auto-number scheme. */
export const NUMBERING_STYLES = ['numbers', 'roman-upper', 'roman-lower', 'alpha-upper', 'alpha-lower'] as const;
export type NumberingStyleName = typeof NUMBERING_STYLES[number];

/** `period` draws `1.`, `paren` draws `1)`, `paren-both` draws `(1)` and `none` (FR-12) the bare number `1`. */
export const NUMBERING_SUFFIXES = ['period', 'paren', 'paren-both', 'none'] as const;
export type NumberingSuffix = typeof NUMBERING_SUFFIXES[number];

/** FR-12: a chip drawn behind a level's numbers (a badge; `numbering[].chip`, the schema's Chip). Every field is optional; composition resolves the colors. The chip "none" is read as no chip. */
export interface NumberChip {
  /** A ShapePreset name. Default `ellipse`. */
  shape?: string;
  /** A ColorRef: the chip's fill. */
  fill?: unknown;
  /** A ColorRef: the number's color on the chip. */
  color?: unknown;
}

/** Object form of one level's numbering. Every field is optional. */
export interface Numbering {
  /** Default `numbers`. */
  style?: NumberingStyleName;
  /** First number of the level, an integer from 1 to 32767 (the native `startAt` range). Default 1. */
  start?: number;
  /** Default `period`; `none` for `numbers` on a chip, whose shape already sets the number apart. */
  suffix?: NumberingSuffix;
  /** FR-12: a ColorRef, the number's color. */
  color?: unknown;
  /** FR-12: a chip behind the number. */
  chip?: NumberChip;
}

/** FR-12: an array entry that leaves its level unnumbered (its entries draw the list's bullets). */
export const NUMBERING_NONE = 'none';

/**
 * The `numbering` field: one style name, one {@link Numbering} object (both apply to every level) or an array with
 * one entry per list level (index = level; the last entry repeats for deeper levels). FR-12: an array entry `none`
 * leaves its level unnumbered.
 */
export type NumberingInput = NumberingStyleName | Numbering | readonly (NumberingStyleName | Numbering | typeof NUMBERING_NONE)[];

/** One level's numbering with every default applied. FR-12: `none` marks a level left unnumbered (an array entry `none`). */
export interface ResolvedNumbering {
  style: NumberingStyleName;
  start: number;
  suffix: NumberingSuffix;
  /** FR-12: the authored ColorRef of the number. */
  color?: unknown;
  /** FR-12: the chip behind the number. */
  chip?: NumberChip;
  /** FR-12: the level is not numbered. */
  none?: true;
}

/** Largest value a native auto-number can start at (`a:buAutoNum@startAt`, ST_TextStartAt). */
export const MAX_NUMBERING_VALUE = 32767;
/** Largest value drawn as a Roman numeral; larger values are drawn as numbers (1, 2, 3). */
export const MAX_ROMAN_VALUE = 3999;
/** Deepest list level a native paragraph can carry (`a:pPr@lvl` is 0 to 8). */
export const MAX_NUMBERING_LEVELS = 9;

const styleSet: ReadonlySet<string> = new Set(NUMBERING_STYLES);
const suffixSet: ReadonlySet<string> = new Set(NUMBERING_SUFFIXES);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The suffix of a level that writes none: a period, or nothing for `numbers` on a chip (PowerPoint has a plain scheme for `numbers` only). */
export const defaultNumberingSuffix = (style: NumberingStyleName, chip?: unknown): NumberingSuffix => isObject(chip) && style === 'numbers' ? 'none' : 'period';

function resolveEntry(entry: unknown, label: string, array = false): ResolvedNumbering {
  if (array && entry === NUMBERING_NONE) return { style: 'numbers', start: 1, suffix: 'period', none: true };
  if (typeof entry === 'string') {
    if (!styleSet.has(entry)) throw new RangeError(`${label} must be one of ${NUMBERING_STYLES.join(', ')}.`);
    return { style: entry as NumberingStyleName, start: 1, suffix: 'period' };
  }
  if (!isObject(entry)) throw new TypeError(`${label} must be a style name or a numbering object.`);
  const { style = 'numbers', start = 1, color, chip } = entry;
  if (typeof style !== 'string' || !styleSet.has(style)) throw new RangeError(`${label}.style must be one of ${NUMBERING_STYLES.join(', ')}.`);
  const suffix = entry.suffix ?? defaultNumberingSuffix(style as NumberingStyleName, chip);
  if (typeof suffix !== 'string' || !suffixSet.has(suffix)) throw new RangeError(`${label}.suffix must be one of ${NUMBERING_SUFFIXES.join(', ')}.`);
  if (typeof start !== 'number' || !Number.isInteger(start) || start < 1 || start > MAX_NUMBERING_VALUE) throw new RangeError(`${label}.start must be an integer from 1 to ${MAX_NUMBERING_VALUE}.`);
  if (chip !== undefined && chip !== 'none' && !isObject(chip)) throw new TypeError(`${label}.chip must be an object or "none".`);
  return { style: style as NumberingStyleName, start, suffix: suffix as NumberingSuffix, ...(color !== undefined ? { color } : {}), ...(isObject(chip) ? { chip: chip as NumberChip } : {}) };
}

/**
 * Resolve a `numbering` value to one entry per authored level (a single entry when it applies to every level).
 * Use {@link numberingAtLevel} to read the entry for a level. Throws on a value the schema rejects.
 */
export function resolveNumbering(input: NumberingInput): ResolvedNumbering[] {
  if (Array.isArray(input)) {
    if (!input.length || input.length > MAX_NUMBERING_LEVELS) throw new RangeError(`numbering must list from 1 to ${MAX_NUMBERING_LEVELS} levels.`);
    return input.map((entry, index) => resolveEntry(entry, `numbering[${index}]`, true));
  }
  return [resolveEntry(input, 'numbering')];
}

/** The numbering of one list level: the entry at that index, else the last entry. */
export function numberingAtLevel(levels: readonly ResolvedNumbering[], level: number): ResolvedNumbering {
  return levels[Math.min(Math.max(0, level), levels.length - 1)]!;
}

const ROMAN: readonly (readonly [number, string])[] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];

/** The number without a suffix, in lower case when `style` is a lower-case style. `null` when the style cannot draw `value`. */
function bareNumber(value: number, style: NumberingStyleName): string | null {
  if (style === 'numbers') return String(value);
  if (style === 'roman-upper' || style === 'roman-lower') {
    if (value > MAX_ROMAN_VALUE) return null;
    let rest = value, out = '';
    for (const [amount, glyphs] of ROMAN) while (rest >= amount) { out += glyphs; rest -= amount; }
    return style === 'roman-upper' ? out.toUpperCase() : out;
  }
  // PowerPoint repeats the letter once the alphabet is used up: 26 is z, 27 is aa, 28 is bb, 53 is aaa.
  const letter = String.fromCharCode(97 + (value - 1) % 26).repeat(Math.floor((value - 1) / 26) + 1);
  return style === 'alpha-upper' ? letter.toUpperCase() : letter;
}

/** Whether `style` can draw `value` as that style (Roman numerals stop at 3999). */
export function numberingStyleDraws(style: NumberingStyleName, value: number): boolean {
  return bareNumber(value, style) !== null;
}

/**
 * Format a list number as the preview draws it and PowerPoint's matching `a:buAutoNum` scheme draws it:
 * `formatListNumber(4, 'roman-lower')` is `iv.`, `(3, 'alpha-upper', 'paren')` is `C)` and `(27, 'alpha-lower')` is `aa.`.
 * Roman values above 3999 fall back to `numbers` (see {@link listNumbers} for the reported adaptation).
 */
export function formatListNumber(value: number, style: NumberingStyleName = 'numbers', suffix: NumberingSuffix = 'period'): string {
  if (!Number.isInteger(value) || value < 1) throw new RangeError('A list number must be an integer of at least 1.');
  if (!styleSet.has(style)) throw new RangeError(`Unknown numbering style '${String(style)}'.`);
  if (!suffixSet.has(suffix)) throw new RangeError(`Unknown numbering suffix '${String(suffix)}'.`);
  const bare = bareNumber(value, style) ?? String(value);
  return suffix === 'none' ? bare : suffix === 'period' ? `${bare}.` : suffix === 'paren' ? `${bare})` : `(${bare})`;
}

/**
 * LH-07: the number of a list entry without its suffix (`4`, `iv`, `C`): the numeral a step badge draws, since the circle
 * already sets it apart from the text.
 */
export function listNumberLabel(number: Pick<ListNumber, 'value' | 'style'>, language?: string): string {
  // LH-106: a badge or numeral drawn as text is in the language's digits; a list marker (`formatListNumber`) is PowerPoint's auto-number
  // and stays Latin, since PowerPoint picks the digits of its Hindi schemes from the paragraph's text.
  return localizeDigits(bareNumber(number.value, number.style) ?? String(number.value), language);
}

/** The number of one list entry. */
export interface ListNumber {
  /** Position of the entry in the list. */
  index: number;
  level: number;
  /** The counted number (1 or more). */
  value: number;
  /** The style actually drawn: `numbers` when the authored style cannot draw `value`. */
  style: NumberingStyleName;
  suffix: NumberingSuffix;
  /** The drawn marker, for example `iv.`. */
  text: string;
  /**
   * Why the drawn number differs from the authored one: Roman numerals stop at 3999 (`roman-range`), or FR-12's `suffix: none` on a
   * roman or alphabetic level, which PowerPoint has no plain scheme for, is drawn with a period (`plain-suffix`).
   */
  adapted?: 'roman-range' | 'plain-suffix';
  /** FR-12: the level's authored ColorRef for the number. */
  color?: unknown;
  /** FR-12: the level's chip behind the number. */
  chip?: NumberChip;
}

/**
 * The numbers of a list, counted as PowerPoint counts them: consecutive entries of one level count up from that
 * level's `start`; an entry of a shallower level restarts every deeper level; deeper entries between two entries of
 * one level do not interrupt it. An object item's own `start` (an integer from 1 to 32767) restarts the count at that
 * entry. Items are read for their `level` and `start` only. FR-12: an entry at a level left unnumbered (`none`) has no number
 * (`undefined`); it still restarts the deeper levels.
 */
export function listNumbers(items: readonly unknown[], numbering: NumberingInput): (ListNumber | undefined)[] {
  const levels = resolveNumbering(numbering);
  const counters: (number | undefined)[] = [];
  return items.map((item, index) => {
    const object = isObject(item) ? item : undefined;
    const level = object?.level === undefined ? 0 : object.level;
    if (typeof level !== 'number' || !Number.isInteger(level) || level < 0) throw new RangeError('List levels must be nonnegative integers.');
    const own = object?.start;
    if (own !== undefined && (typeof own !== 'number' || !Number.isInteger(own) || own < 1 || own > MAX_NUMBERING_VALUE)) throw new RangeError(`A list item start must be an integer from 1 to ${MAX_NUMBERING_VALUE}.`);
    if (object?.bullet === 'none') return undefined;
    const { style: authored, start, suffix: written, color, chip, none } = numberingAtLevel(levels, level);
    if (none) { counters.length = level; return undefined; }
    const previous = counters[level];
    const value = (own as number | undefined) ?? (previous === undefined ? start : previous + 1);
    counters[level] = value;
    counters.length = level + 1;
    const ranged = !numberingStyleDraws(authored, value);
    const style = ranged ? 'numbers' : authored;
    // FR-12: PowerPoint has a plain auto-number (no suffix) for `numbers` only (arabicPlain).
    const plain = written === 'none' && style !== 'numbers', suffix = plain ? 'period' : written;
    const adapted = ranged ? 'roman-range' as const : plain ? 'plain-suffix' as const : undefined;
    return { index, level, value, style, suffix, text: formatListNumber(value, style, suffix), ...(adapted ? { adapted } : {}), ...(color !== undefined ? { color } : {}), ...(chip !== undefined ? { chip } : {}) };
  });
}

/**
 * The slice `items[from, to)` of a numbered list as the items of a continuation, with `start` set on every entry whose
 * number would otherwise change, so a paginated list keeps the numbers of the whole list.
 */
export function sliceNumberedItems<T>(items: readonly T[], numbering: NumberingInput, from: number, to: number = items.length): T[] {
  const whole = listNumbers(items, numbering);
  const result: T[] = items.slice(from, to);
  for (let index = 0; index < result.length; index++) {
    const wanted = whole[from + index]?.value;
    // FR-12: an unnumbered entry (a level left `none`) carries no number.
    if (wanted === undefined) continue;
    // Entries after an override count on from it, so the running count is read again for each entry.
    if (listNumbers(result.slice(0, index + 1), numbering)[index]?.value === wanted) continue;
    // A text-only entry (string or runs) becomes the object form to carry the number.
    const item = result[index];
    const object = isObject(item) ? item : { text: item };
    result[index] = { ...object, start: wanted } as T;
  }
  return result;
}

/** One finding of {@link numberingFindings}: a JSON-pointer-relative key, a message and structured parameters. */
export interface NumberingFinding {
  /** `numbering` or `list`/`bullets`, relative to the payload. */
  key: 'numbering' | 'list' | 'bullets';
  message: string;
  params: Record<string, unknown>;
}

/**
 * Semantic checks of one content payload (a slide root, a region or a block) for the validator. Shape problems of the
 * field itself are the schema's; these are the rules it cannot state: `numbering` needs a list, and a count past the
 * native limit cannot be written as an auto-number. `warnings` lists entry `start` values that have nothing to restart.
 */
export function numberingFindings(payload: Record<string, unknown>): { errors: NumberingFinding[]; warnings: NumberingFinding[] } {
  const errors: NumberingFinding[] = [], warnings: NumberingFinding[] = [];
  const lists = (['list', 'bullets'] as const).filter(key => Array.isArray(payload[key]));
  if (Object.hasOwn(payload, 'numbering')) {
    if (!Object.hasOwn(payload, 'list') && !Object.hasOwn(payload, 'bullets')) {
      errors.push({ key: 'numbering', message: "numbering applies to 'list' or 'bullets'; this payload has neither", params: {} });
    } else {
      for (const key of lists) {
        let numbers: (ListNumber | undefined)[];
        try { numbers = listNumbers(payload[key] as unknown[], payload.numbering as NumberingInput); } catch { continue; }
        const largest = numbers.reduce((max, number) => Math.max(max, number?.value ?? 0), 0);
        if (largest > MAX_NUMBERING_VALUE) errors.push({ key, message: `numbering counts up to ${largest}, past the native limit of ${MAX_NUMBERING_VALUE}`, params: { largest, limit: MAX_NUMBERING_VALUE } });
      }
    }
  } else {
    for (const key of lists) {
      if ((payload[key] as unknown[]).some(item => isObject(item) && item.start !== undefined)) {
        warnings.push({ key, message: `'start' on ${key} entries has no effect without a 'numbering' field on the payload`, params: {} });
      }
    }
  }
  return { errors, warnings };
}
