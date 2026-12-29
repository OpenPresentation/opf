// Rich headline text on import (FA-10): the title, subtitle, tag and quote body as `string | TextRun[]`.
//
// A heading or quote body is read from its current native runs, the way body text is (src/body-text-import.js): formatting that
// is only the heading's own look (the size, family, weight and color every run of it shares) is not authored run style, so a
// uniform heading is a plain string and a heading with a differently formatted word is TextRun[] that carries only what
// differs. Links are content, never defaults. Tagged line shapes (the export writes one native text box per laid-out line)
// are joined with the boundaries their tags record; soft wraps insert nothing and hard boundaries keep their separator.

import {readBackgroundColor} from './background.js';
import {splitWeightFace} from './font-weights.js';
import {rejoinDetachedSpace} from './content-topology.js';
import {isWrappedInQuoteMarks, resolveDesignHints, unwrapQuoteMarks} from '@openpresentation/opf/composition';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
// The run properties that describe how a heading looks. `link` and `text` are never defaults.
const LOOK = ['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript', 'fontSize', 'fontFamily', 'color', '_opfScheme'];

const asParts = value => Array.isArray(value) ? value : value === undefined ? [] : [value];

/**
 * The raw runs of an ordered group of native line shapes. `readBody(shapeIndex)` is the native body reader (paragraphs with
 * `richText`); `separatorOf(item, last)` is the text between this line and the next ('' for a soft wrap). Returns undefined when a
 * shape has no readable body, so the caller keeps the plain text path.
 */
/**
 * opf#1493: whitespace a soft-wrapped line was written without (its tag keeps it) follows the text of its line, in the look of the run
 * that ended it, so a run that crosses the wrap is one run again. Appends it to the last of `parts` and returns true when it is inline
 * whitespace (spaces, no line ending); false leaves `parts` alone.
 */
export function appendInlineWhitespace(parts, whitespace) {
  if (typeof whitespace !== 'string' || !/^[^\S\r\n]+$/u.test(whitespace)) return false;
  const before = parts.at(-1);
  if (typeof before === 'string') parts[parts.length - 1] = before + whitespace;
  else if (object(before) && typeof before.text === 'string') parts[parts.length - 1] = {...before, text: before.text + whitespace};
  else return false;
  return true;
}

export function joinRichLines(ordered, readBody, separatorOf) {
  const parts = [];
  for (const [position, item] of ordered.entries()) {
    const body = readBody?.(item.index);
    if (!Array.isArray(body) || !body.length) return undefined;
    body.forEach((paragraph, index) => {
      if (index) parts.push('\n');
      const runs = asParts(paragraph.richText ?? paragraph.text);
      // RR-105: a decorated run's space that ended the earlier line joins the run again.
      if (position && !index) rejoinDetachedSpace(parts, runs[0]);
      parts.push(...runs);
    });
    const separator = separatorOf(item, position === ordered.length - 1);
    if (separator && !appendInlineWhitespace(parts, separator)) parts.push(separator);
  }
  return parts;
}

const styleKey = run => JSON.stringify(Object.keys(run).filter(key => key !== 'text').sort().map(key => [key, run[key]]));
const BOOLEANS = ['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript'];
const sameColor = (a, b) => typeof a === 'string' && typeof b === 'string' && a.slice(0, 7).toUpperCase() === b.slice(0, 7).toUpperCase();
const sameFamily = (a, b) => typeof a === 'string' && typeof b === 'string' && (a.trim().toLowerCase() === b.trim().toLowerCase() || splitWeightFace(b)?.family.toLowerCase() === a.trim().toLowerCase());
// Whether a run's value for a look property is the heading's own default (what the exporter wrote on every run).
const isDefault = {
  bold: (value, base) => value === base.bold,
  color: (value, base) => sameColor(value, base.color) || sameColor(value, base.mappedColor),
  fontSize: (value, base) => Number.isFinite(value) && Math.abs(value - base.fontSize) <= 0.011,
  fontFamily: (value, base) => sameFamily(value, base.fontFamily)
};

/**
 * `string | TextRun[]` for raw runs. Formatting that is only the heading's own look is not authored run style:
 * - with `base` (the defaults a tagged export recorded: `{bold, color, fontSize, fontFamily}`) a run's value equal to its default is removed;
 * - without it (a native shape) a value every run shares is removed;
 * - a false flag is the absence of the style (a `bold: false` is kept only where the heading is bold by default).
 * Adjacent runs left with the same formatting merge; no remaining formatting is a plain string. Links are content and are kept.
 */
export function headingValue(parts, base) {
  const runs = parts.map(part => typeof part === 'string' ? {text: part} : {...part}).filter(run => typeof run.text === 'string' && run.text !== '');
  if (!runs.length) return '';
  const defaults = base && typeof base === 'object' ? base : undefined;
  // A hyperlink run is drawn underlined natively; that is the link's look, not an authored underline.
  for (const run of runs) if (run.link !== undefined && run.underline === true) delete run.underline;
  // PowerPoint writes no b attribute for a run that is not bold, so where the heading is bold by default an unmarked run is a lighter one.
  const lineBreak = run => /^[\r\n]+$/.test(run.text);
  // FR-13: a run that came back with its weight (a named face) says its weight, which wins over bold.
  if (defaults?.bold === true) for (const run of runs) if (run.bold !== true && run.fontWeight === undefined && !lineBreak(run)) run.bold = false;
  // A base in a named weight face ("Figtree Medium") has that weight: a run in it has none of its own, and a run in the regular
  // face is a lighter one. An italic run says nothing: a family without an italic of that weight is drawn in the nearest one it has.
  const own = defaults?.fontFamily ? splitWeightFace(defaults.fontFamily)?.weight : undefined;
  if (own !== undefined && runs.some(run => run.fontWeight === own)) for (const run of runs) {
    if (run.fontWeight === own) delete run.fontWeight;
    else if (run.fontWeight === undefined && run.bold !== true && run.italic !== true && !lineBreak(run)) run.fontWeight = 400;
  }
  // FR-13: a weight every run of the heading shares (its face, "Roboto SemiBold" on every line) is the heading's look, as a shared family is.
  const weighted = runs.filter(run => !lineBreak(run));
  if (weighted.length && weighted.every(run => run.fontWeight !== undefined && run.fontWeight === weighted[0].fontWeight)) for (const run of runs) delete run.fontWeight;
  for (const key of LOOK) {
    if (!runs.some(run => run[key] !== undefined)) continue;
    if (defaults && isDefault[key] && defaults[key === 'fontFamily' ? 'fontFamily' : key] !== undefined) {
      for (const run of runs) if (run[key] !== undefined && isDefault[key](run[key], defaults)) delete run[key];
    } else if (!defaults) {
      // A bare line break between paragraphs carries no formatting of its own and does not count against uniformity.
      const styled = runs.filter(run => !lineBreak(run));
      const first = JSON.stringify(styled[0]?.[key]);
      if (styled.length && styled[0][key] !== undefined && styled.every(run => run[key] !== undefined && JSON.stringify(run[key]) === first)) for (const run of runs) delete run[key];
    }
  }
  for (const key of BOOLEANS) {
    if (key === 'bold' && (defaults?.bold === true || runs.some(run => run.bold === true))) continue;
    for (const run of runs) if (run[key] === false) delete run[key];
  }
  for (const run of runs) if (run._opfScheme !== undefined && run.color === undefined) delete run._opfScheme;
  const merged = [];
  for (const run of runs) {
    const last = merged.at(-1);
    if (last && styleKey(last) === styleKey(run)) last.text += run.text;
    else merged.push(run);
  }
  if (merged.every(run => Object.keys(run).length === 1)) return merged.map(run => run.text).join('');
  return merged.map(run => Object.keys(run).length === 1 ? run.text : run);
}

/** Remove the opening and closing quotation mark an exported quote body carries (core joins them to the first and last run; the pair follows the deck language, or is the older ASCII pair). */
export function unwrapQuoteRuns(value) {
  if (!Array.isArray(value)) return typeof value === 'string' ? unwrapQuoteMarks(value) : value;
  const text = run => typeof run === 'string' ? run : run.text;
  if (!value.length || !isWrappedInQuoteMarks(text(value[0])[0] + text(value.at(-1)).at(-1)) || (value.length === 1 && text(value[0]).length < 2)) return value;
  const runs = value.map(run => typeof run === 'string' ? run : {...run});
  const edit = (index, change) => {
    const run = runs[index];
    if (typeof run === 'string') runs[index] = change(run); else run.text = change(run.text);
  };
  edit(0, text => text.slice(1));
  edit(runs.length - 1, text => text.slice(0, -1));
  const kept = runs.filter(run => text(run) !== '');
  if (!kept.length) return '';
  return kept.every(run => typeof run === 'string') ? kept.join('') : kept;
}

const textOfRun = run => typeof run === 'string' ? run : typeof run?.text === 'string' ? run.text : '';
/** The characters of a string or TextRun[] text field. */
export const plainText = value => Array.isArray(value) ? value.map(textOfRun).join('') : typeof value === 'string' ? value : '';
/** The part of a `string | TextRun[]` value between two offsets of its characters; a part without formatting is a string. */
export function sliceRuns(value, from, to) {
  if (!Array.isArray(value)) return value.slice(from, to);
  const kept = [];
  let at = 0;
  for (const run of value) {
    const text = textOfRun(run), part = text.slice(Math.max(0, from - at), Math.max(0, to - at));
    at += text.length;
    if (part) kept.push(typeof run === 'string' ? part : {...run, text: part});
  }
  return kept.every(run => typeof run === 'string') ? kept.join('') : kept;
}
/**
 * The runs of a tagged text part (its line shapes in order) as `string | TextRun[]`, for a part whose export recorded its own look (`base`,
 * on the tag of its first line): a plain part records none and stays a string. The native text is authoritative: runs that do not read as
 * `text` are not used.
 */
export function taggedPartValue(lines, text, base, readBody, separatorOf) {
  const parts = base ? joinRichLines(lines, readBody, separatorOf) : undefined, value = parts ? headingValue(parts, base) : undefined;
  return Array.isArray(value) && plainText(value) === text ? value : text;
}
/** The separator between two tagged lines: a hard line break as it was written, nothing at a soft wrap. */
export const tagSeparator = (line, last) => last ? '' : line.data.boundary === 'hard' ? line.data.separator || '\n' : '';

export const isRichValue = value => Array.isArray(value) && value.some(run => object(run));

const TEXT_MAPS = [{bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2'}, {bg1: 'dk1', tx1: 'lt1', bg2: 'dk2', tx2: 'lt2'}];

/**
 * A recorded look on a slide whose color map changed since the export (a Background Style chosen in PowerPoint). The export writes the slide's
 * text and secondary text as tx1 and tx2, so the recorded color flips with the map: where it is the theme's tx1 or tx2 under the light or the
 * dark map, `mappedColor` is that role's color now. A run in it still has the look, and is no color the author set.
 */
export function mappedLook(look, theme) {
  if (!look?.color || !theme?.colors) return look;
  const read = (role, mapping) => readBackgroundColor({'a:schemeClr': {val: role}}, {colors: theme.colors, mapping})?.hex;
  const role = ['tx1', 'tx2'].find(name => TEXT_MAPS.some(map => sameColor(read(name, map), look.color)));
  const color = role && read(role, theme.mapping);
  return color && !sameColor(color, look.color) ? {...look, mappedColor: color} : look;
}

/** The recorded defaults of a rich heading or quote body, kept only where each value has the expected type. */
export function cleanBase(raw) {
  if (!object(raw)) return undefined;
  const base = {};
  if (typeof raw.bold === 'boolean') base.bold = raw.bold;
  if (typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color)) base.color = raw.color;
  if (Number.isFinite(raw.fontSize) && raw.fontSize > 0 && raw.fontSize < 10000) base.fontSize = raw.fontSize;
  if (typeof raw.fontFamily === 'string' && raw.fontFamily.length > 0 && raw.fontFamily.length <= 200) base.fontFamily = raw.fontFamily;
  return Object.keys(base).length ? base : undefined;
}

/**
 * A title, subtitle or tag whose every run carries the capitals or the letter spacing that the slide's design (its own, its layout record's,
 * the deck's or the theme's) gives that heading already is written without them, as plain text where nothing else is left on its runs.
 */
export function settleHeadingLook(imported, contexts) {
  imported.slides.forEach((slide, index) => {
    const fields = ['title', 'subtitle', 'tag'].filter(field => Array.isArray(slide[field]) && slide[field].some(run => run?.caps !== undefined || run?.letterSpacing !== undefined));
    if (!fields.length) return;
    const {layout, themeDesign} = contexts[index].options, design = resolveDesignHints({slide, layout, theme: {design: themeDesign}, presentation: imported, slideIndex: index});
    for (const field of fields) {
      const look = design[field] ?? {}, runs = slide[field].map(run => typeof run === 'string' ? {text: run} : {...run});
      const shown = runs.filter(run => run.text.trim());
      for (const [key, same] of [['caps', (a, b) => a === b], ['letterSpacing', (a, b) => Math.abs(a - b) < .0051]]) {
        if (look[key] !== undefined && shown.length && shown.every(run => run[key] !== undefined && same(run[key], look[key]))) for (const run of runs) delete run[key];
      }
      const plain = runs.map(run => Object.keys(run).length === 1 ? run.text : run);
      slide[field] = plain.every(run => typeof run === 'string') ? plain.join('') : plain;
    }
  });
}
