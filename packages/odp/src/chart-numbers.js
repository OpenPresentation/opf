// The number format behind labels the drawing already wrote: a chart object needs the format, not the words, so that a label
// follows its value when somebody edits the chart. A format is used only when it writes every label exactly as drawn.

const DIGITS = /[0-9][0-9.,\u00a0\u202f'\u2019]*[0-9]|[0-9]/;
/** The languages whose separators a presentation program writes this way: [decimal, group] to a locale. */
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
const clean = (text) => text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\u2212/g, '-').trim();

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

const quoted = (text = '') => (text && /[#0,.;%"\\]|[a-z]/i.test(text) ? `"${text.replace(/["\\]/g, '')}"` : text);
/**
 * A file's number format as an OPF format, or undefined where the plain form of a number says the same: `decimals` undefined writes as many
 * as the number has. `values` are the numbers it writes.
 */
export function patternOf(format, values = []) {
  if (!format || format.scaled) return undefined;
  const { prefix = '', suffix = '', percent = false, grouped = false, decimals } = format, numbers = values.filter(Number.isFinite), large = grouped && numbers.some((value) => Math.abs(value) >= 1000);
  if (!prefix && !suffix && !percent && !large && (!decimals ? decimals === undefined || numbers.every(Number.isInteger) : false)) return undefined;
  return `${quoted(prefix)}${grouped ? '#,##0' : '0'}${decimals === undefined ? '.##' : decimals ? `.${'0'.repeat(Math.min(decimals, 6))}` : ''}${percent ? '%' : ''}${quoted(suffix)}`;
}
