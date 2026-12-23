// The number formats of a metric: every NumberFormat pattern, plus `short` in place of the numeric part ("short", "$short"), which writes
// a big number with a K, M or B. A metric is drawn text in every engine, so its format needs no Excel form; a chart or table format does,
// and Excel's codes cannot choose between three scales, so `short` is a metric's only.
import { formatDataNumber, numberFormatError } from './chart-data.js';
import { hasNumberFormatSections, numberFormatSectionFor, numberPatternSection, numberPatternSections, numberPatternText } from './variables.js';

const SCALES = [{ size: 1, letter: '' }, { size: 1e3, letter: 'K' }, { size: 1e6, letter: 'M' }, { size: 1e9, letter: 'B' }] as const;

/** Where `short` stands in one section, outside quotes and escapes; undefined for a section with a numeric part of its own (its text may say "short"). */
function shortAt(section: string): number | undefined {
  if (numberPatternSection(section)) return undefined;
  for (let index = 0; index < section.length; index++) {
    const char = section[index];
    if (char === '\\') index++;
    else if (char === '"') {
      const end = section.indexOf('"', index + 1);
      if (end < 0) return undefined;
      index = end;
    } else if (section.startsWith('short', index)) return index;
  }
  return undefined;
}
const withNumeric = (section: string, at: number, numeric: string): string => `${section.slice(0, at)}${numeric}${section.slice(at + 'short'.length)}`;

/** Three digits for a scaled number (1.25M, 12.5M, 125M); a number under 1,000 keeps up to two decimals. */
const decimalsOf = (scaled: number, scale: number): number => scale === 0 || scaled < 10 ? 2 : scaled < 100 ? 1 : 0;

function shortScale(value: number): { size: number; numeric: string } {
  const absolute = Math.abs(value);
  let scale = 0;
  while (scale < SCALES.length - 1) {
    // Choose by the rounded number: 999,999 is 1M, not 1,000K.
    const scaled = absolute / SCALES[scale]!.size, power = 10 ** decimalsOf(scaled, scale);
    if (Math.round(scaled * power) / power < 1000) break;
    scale++;
  }
  const { size, letter } = SCALES[scale]!, decimals = decimalsOf(absolute / size, scale);
  return { size, numeric: `#,##0${decimals ? `.${'#'.repeat(decimals)}` : ''}${letter && `"${letter}"`}` };
}

/** Why a metric's number format is invalid, or undefined for a valid one. */
export function metricFormatError(format: unknown): string | undefined {
  if (typeof format !== 'string') return numberFormatError(format);
  const sections = numberPatternSections(format);
  if (!sections) return numberFormatError(format);
  const plain = sections.map(section => { const at = shortAt(section); return at === undefined ? section : withNumeric(section, at, '0'); });
  const error = numberFormatError(plain.join(';'));
  if (error) return numberFormatError(format) ?? error;
  if (sections.some((section, index) => shortAt(section) !== undefined && scalesByPercent(plain[index]!))) return `Number format '${format}' has both 'short' and a '%'; use one of them.`;
  return undefined;
}
function scalesByPercent(section: string): boolean {
  const parts = numberPatternSection(section);
  return !!parts && [...parts.prefix, ...parts.suffix].some(literal => !literal.quoted && literal.text.includes('%'));
}

/** Format a metric's number: `short` picks the scale from the number, and any other pattern is a NumberFormat. */
export function formatMetricNumber(value: number, format: string | undefined, language?: string): string {
  if (format === undefined || !Number.isFinite(value) || metricFormatError(format)) return formatDataNumber(value, format, language);
  const section = numberFormatSectionFor(format, value), at = shortAt(section);
  if (at === undefined) return formatDataNumber(value, format, language);
  const { size, numeric } = shortScale(value);
  // A section of its own prints its own sign; a format of one section prints a minus.
  const number = hasNumberFormatSections(format) ? Math.abs(value) : value;
  return formatDataNumber(number / size, withNumeric(section, at, numeric), language);
}

/** The literal text a metric's format prints before and after the number (first section; quotes and escapes read). */
export function metricFormatText(format: string): string[] {
  const first = numberPatternSections(format)?.[0] ?? '', at = shortAt(first);
  const section = numberPatternSection(at === undefined ? first : withNumeric(first, at, '0'));
  return section ? [numberPatternText(section.prefix), numberPatternText(section.suffix)].map(text => text.trim()).filter(Boolean) : [];
}

/**
 * The scale letter a pattern prints without scaling the number: "$#,##0.0M" writes 1250000 as "$1,250,000.0M". A number already in
 * thousands or millions (12.4 as "$12.4M") is what such a pattern is for, so only a number too big for its letter is reported. Commas
 * after the numeric part are Excel's scale, which a pattern prints as text or grouping. `instead` is the short form with the same prefix.
 */
export function unscaledLetter(value: number, format: string): { letter: string; instead: string } | undefined {
  const pattern = numberFormatSectionFor(format, value), section = numberPatternSection(pattern);
  if (!section) return undefined;
  const match = /^(,*)\s*([KMB]|bn|mn)(?![\p{L}\p{N}/])/iu.exec(numberPatternText(section.suffix));
  if (!match) return undefined;
  const letter = match[2]!, excelScale = !!match[1] || section.numeric.split('.')[0]!.endsWith(',');
  if (!excelScale && Math.abs(value) < (letter.toUpperCase() === 'K' ? 1e5 : 1e6)) return undefined;
  const prefix = section.prefix.map(literal => literal.quoted ? `"${literal.text}"` : literal.text).join('');
  return { letter, instead: `${hasNumberFormatSections(format) ? '' : prefix}short` };
}
