// The number format behind labels the drawing already wrote: OpenDocument needs the format, not the words, so that a label
// follows its value when somebody edits the chart. A format is used only when it writes every label exactly as drawn.
import { attributes, escapeXml } from './odf.js';

const DIGITS = /[0-9][0-9.,\u00a0\u202f'\u2019]*[0-9]|[0-9]/;
/** The languages whose separators LibreOffice writes this way: [decimal, group] to a locale. */
const LOCALES = { '.,': ['en', 'US'], ',.': ['de', 'DE'], ',\u00a0': ['nb', 'NO'], ',\u202f': ['fr', 'FR'], ".'": ['de', 'CH'], '.\u2019': ['de', 'CH'] };
const FACTORS = [1, 100, 1e-3, 1e-6, 1e-9];

const plain = (value, { decimals, general, decimal, group, grouped }) => {
  let text = general ? String(Number(value.toPrecision(12))) : value.toFixed(decimals);
  if (/e/.test(text)) return undefined;
  let [whole, part] = text.split('.');
  if (grouped) whole = whole.replace(/\B(?=(\d{3})+$)/g, group);
  return part ? `${whole}${decimal}${part}` : whole;
};
const write = (value, format) => {
  const text = plain(Math.abs(value) * format.factor, format);
  return text === undefined ? undefined : `${value < 0 && Number(text.replace(/\D/g, '')) !== 0 ? '-' : ''}${format.prefix}${text}${format.suffix}`;
};
const clean = (text) => text.replace(/[\u2066-\u2069\u200e\u200f]/g, '').replace(/\u2212/g, '-').trim();

/** The format that writes each `{ text, value }` as drawn, or undefined when none does. */
export function formatOf(samples) {
  const drawn = samples.map(({ text, value }) => ({ text: clean(text), value }));
  if (!drawn.length || drawn.some(({ value }) => !Number.isFinite(value))) return undefined;
  const first = drawn.find(({ value }) => value !== 0) ?? drawn[0], number = DIGITS.exec(first.text);
  if (!number) return undefined;
  const prefix = first.text.slice(0, number.index).replace(/^-/, ''), suffix = first.text.slice(number.index + number[0].length);
  const decimals = Math.max(...drawn.map(({ text }) => /[.,](\d+)$/.exec(DIGITS.exec(text)?.[0] ?? '')?.[1].length ?? 0));
  for (const factor of FACTORS) {
    for (const [marks, locale] of Object.entries(LOCALES)) {
      for (const shape of [{ decimals: 0 }, { decimals }, { general: true }]) {
        for (const grouped of [false, true]) {
          const format = { prefix, suffix, factor, decimal: marks[0], group: marks[1], grouped, locale, ...shape };
          if (shape.general && (grouped || factor !== 1)) continue;
          if (drawn.every(({ text, value }) => write(value, format) === text)) return format;
        }
      }
    }
  }
  return undefined;
}

/** The format as an OpenDocument data style called `name`. */
export function numberStyle(name, { prefix, suffix, factor, decimals, general, grouped, locale }) {
  const percent = factor === 100 && suffix.startsWith('%'), kind = percent ? 'number:percentage-style' : 'number:number-style', text = (value) => (value ? `<number:text>${escapeXml(value)}</number:text>` : '');
  const number = `<number:number${attributes({
    'number:decimal-places': general ? undefined : String(decimals), 'number:min-decimal-places': general ? undefined : String(decimals), 'number:min-integer-digits': '1',
    'number:grouping': grouped ? 'true' : undefined, 'number:display-factor': factor < 1 ? String(Math.round(1 / factor)) : undefined,
  })}/>`;
  return `<${kind}${attributes({ 'style:name': name, 'number:language': locale[0], 'number:country': locale[1] })}>${text(prefix)}${number}${text(suffix)}</${kind}>`;
}
/** Whether OpenDocument has a style for it: a factor other than a percentage's only divides. */
export const writable = (format) => format !== undefined && (format.factor !== 100 || format.suffix.startsWith('%'));
