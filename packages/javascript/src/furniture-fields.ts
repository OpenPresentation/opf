/**
 * Deterministic header/footer field formatting. Nothing here consults a clock,
 * the host locale or the host time zone: dates are calendar dates supplied by the
 * document or the host, and month/weekday names are the language's from a generated
 * table (date-names.ts), English when no language is given or the table has none.
 */
import {dateNamesOf} from './date-names.js';
import {localizeDigits} from './numerals.js';

/** A live field inside displayed furniture text, as half-open UTF-16 offsets into the part's `text`. */
export interface FurnitureField {
  type: 'slideNumber' | 'date';
  start: number;
  end: number;
  /** Resolved date pattern for a current (`date: true`) date. */
  format?: string;
}

/**
 * OPF 0.38: a header or footer zone's `date` as the engine reads it. `true` is the current date; `{ format }` the current date in a
 * pattern; a string a fixed date written as it is shown; `{ value, format }` a fixed ISO date shown in a pattern (`{ value }` alone is
 * the written string). `false`, absent or anything else is no date.
 */
export interface FurnitureDateSetting {
  /** True for the host's current date; false for a fixed one. */
  current: boolean;
  /** The fixed date (an ISO date when `format` is given, else the words as written). */
  value?: string;
  format?: unknown;
  /** True when the setting is the object form (its problems are reported at `date.value` and `date.format`). */
  object: boolean;
}

export function furnitureDateOf(date: unknown): FurnitureDateSetting | undefined {
  if (date === true) return {current: true, object: false};
  if (typeof date === 'string') return {current: false, value: date, object: false};
  if (date !== null && typeof date === 'object' && !Array.isArray(date)) {
    const {value, format} = date as {value?: unknown; format?: unknown};
    return typeof value === 'string' ? {current: false, value, format, object: true} : {current: true, format, object: true};
  }
  return undefined;
}

/** PowerPoint's first Insert > Date and Time choice for en-US (`datetime1`). */
export const DEFAULT_FURNITURE_DATE_FORMAT = 'M/d/yyyy';

const tokenWidths: Record<string, number[]> = {y:[1,2,4],M:[1,2,3,4],d:[1,2],E:[1,2,3,4]};

export type DateToken = {kind:'literal';text:string}|{kind:'field';letter:'y'|'M'|'d'|'E';width:number};

/** Tokenize an LDML-style date pattern (`yyyy`, `yy`, `MMMM`, `MMM`, `MM`, `M`, `dd`, `d`, `EEEE`, `EEE`, quoted literals). */
export function parseFurnitureDateFormat(pattern: string): DateToken[] | string {
  if (!pattern) return 'The date format must not be empty.';
  const tokens: DateToken[] = [];
  const literal = (text: string) => { const last = tokens[tokens.length - 1]; if (last?.kind === 'literal') last.text += text; else tokens.push({kind:'literal',text}); };
  for (let index = 0; index < pattern.length;) {
    const character = pattern.charAt(index);
    if (character === "'") {
      if (pattern[index + 1] === "'") { literal("'"); index += 2; continue; }
      let end = index + 1, text = '';
      for (;;) {
        if (end >= pattern.length) return 'The date format has an unterminated quoted literal.';
        if (pattern[end] === "'") { if (pattern[end + 1] === "'") { text += "'"; end += 2; continue; } break; }
        text += pattern[end]; end++;
      }
      literal(text); index = end + 1; continue;
    }
    if (/[A-Za-z]/.test(character)) {
      let end = index;
      while (pattern[end] === character) end++;
      const width = end - index;
      if (!tokenWidths[character]?.includes(width)) return `The date format token '${pattern.slice(index, end)}' is not supported; use yyyy, yy, MMMM, MMM, MM, M, dd, d, EEEE or EEE, and quote literal letters.`;
      tokens.push({kind:'field',letter:character as 'y'|'M'|'d'|'E',width}); index = end; continue;
    }
    literal(character); index++;
  }
  return tokens;
}

/** Parse a strict ISO calendar date (YYYY-MM-DD). */
export function parseIsoDate(value: string): {year:number;month:number;day:number} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return {year, month, day};
}

/**
 * Format an ISO calendar date with an LDML-style pattern. Returns an error message when either input is unsupported. FR-10: with
 * `language`, `MMMM`, `MMM`, `EEEE` and `EEE` print that language's names (a month in the form that follows a day number when the
 * pattern has a day token, else its stand-alone form) and the digits are the language's (LH-106); without one, or where the table has no
 * data for it, the names are English and the digits Latin, as every date was drawn before.
 */
export function formatFurnitureDate(iso: string, pattern: string, language?: string): {text: string} | {error: string} {
  const date = parseIsoDate(iso);
  if (!date) return {error: `'${iso}' is not an ISO YYYY-MM-DD calendar date.`};
  const tokens = parseFurnitureDateFormat(pattern);
  if (typeof tokens === 'string') return {error: tokens};
  const utc = new Date(Date.UTC(2000, date.month - 1, date.day)); utc.setUTCFullYear(date.year);
  const pad = (value: number, width: number) => localizeDigits(String(value).padStart(width, '0'), language);
  const names = dateNamesOf(language);
  const afterDay = tokens.some(token => token.kind === 'field' && token.letter === 'd');
  let text = '';
  for (const token of tokens) {
    if (token.kind === 'literal') { text += token.text; continue; }
    const {letter, width} = token;
    if (letter === 'y') text += width === 2 ? pad(date.year % 100, 2) : width === 4 ? pad(date.year, 4) : pad(date.year, 1);
    else if (letter === 'M') text += width >= 3 ? ((width === 4 ? (afterDay ? names.months : names.monthsStandalone) : (afterDay ? names.monthsShort : names.monthsShortStandalone))[date.month - 1] ?? '') : pad(date.month, width);
    else if (letter === 'd') text += pad(date.day, width);
    else text += (width === 4 ? names.weekdays : names.weekdaysShort)[utc.getUTCDay()] ?? '';
  }
  return {text};
}
