import {textInputMap,preferredLineEnding} from './text-input.js';

/** UTF-16 ranges match the source; boundaries must be whole graphemes. */
export function richTextContent(value) {
  return runs(value).map(run => typeof run === 'string' ? run : run.text).join('');
}
function runs(value) {
  const result = typeof value === 'string' ? [value] : value;
  if (!Array.isArray(result) || result.some(run => typeof run !== 'string' && (!run || typeof run !== 'object' || typeof run.text !== 'string')))
    throw new TypeError('Expected a string or OPF text runs.');
  return result;
}
function range(value, start, end, allowEmpty) {
  const text = richTextContent(value);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > text.length || (!allowEmpty && start === end))
    throw new RangeError('Select a nonempty text range within the content.');
  const boundaries = new Set([0, text.length]);
  for (const part of new Intl.Segmenter(undefined, {granularity:'grapheme'}).segment(text)) boundaries.add(part.index);
  if (!boundaries.has(start) || !boundaries.has(end)) throw new RangeError('Text ranges must end at whole grapheme boundaries.');
  return runs(value);
}
const booleans = ['bold','italic','underline','strikethrough','superscript','subscript','code'];
const strings = ['color','fontFamily','link','language'];
// FR-13: fontWeight (100 to 900 in steps of 100; it wins over bold), letterSpacing (em, -0.1 to 0.5) and caps (all, small, none).
const typography = ['fontWeight','letterSpacing','caps'];
// TextRun.language is a BCP-47 tag (core schema pattern).
const languageTag = /^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/;
function checkedFormat(format) {
  if (!format || typeof format !== 'object' || Array.isArray(format)) throw new TypeError('Expected a run formatting object.');
  for (const [key,value] of Object.entries(format)) {
    if (![...booleans,...strings,'fontSize',...typography].includes(key)) throw new TypeError(`Unknown run style: ${key}`);
    if (value === null) continue;
    if (booleans.includes(key) && typeof value !== 'boolean' || strings.includes(key) && typeof value !== 'string' || key === 'fontSize' && (!Number.isFinite(value) || value <= 0)
      || key === 'fontWeight' && !(Number.isInteger(value) && value >= 100 && value <= 900 && value % 100 === 0)
      || key === 'letterSpacing' && !(Number.isFinite(value) && value >= -0.1 && value <= 0.5)
      || key === 'caps' && !['all','small','none'].includes(value))
      throw new TypeError(`Invalid run style: ${key}`);
  }
  if (typeof format.language === 'string' && !languageTag.test(format.language)) throw new TypeError('Use a BCP-47 language tag such as fr-FR or ja-JP.');
  if (format.superscript && format.subscript) throw new TypeError('Choose superscript or subscript, not both.');
  return {...format, ...(format.superscript ? {subscript:false} : {}), ...(format.subscript ? {superscript:false} : {})};
}
function piece(run, text) { return typeof run === 'string' ? text : {...structuredClone(run),text}; }
export function formatRichTextRange(value, start, end, format) {
  const source = range(value,start,end,false), patch = checkedFormat(format), result = [];
  let offset = 0;
  for (const run of source) {
    const text = typeof run === 'string' ? run : run.text, next = offset + text.length;
    if (next <= start || offset >= end || !text.length) result.push(structuredClone(run));
    else {
      const a = Math.max(0,start-offset), b = Math.min(text.length,end-offset);
      if (a) result.push(piece(run,text.slice(0,a)));
      const changed = typeof run === 'string' ? {text:text.slice(a,b)} : piece(run,text.slice(a,b));
      for (const [key,value] of Object.entries(patch)) { if (value === null) delete changed[key]; else changed[key] = value; }
      result.push(changed);
      if (b < text.length) result.push(piece(run,text.slice(b)));
    }
    offset = next;
  }
  return result;
}
/** Replacement inherits the first selected run (the preceding run for insertion). */
export function replaceRichTextRange(value, start, end, replacement) {
  const source = range(value,start,end,true);
  if (typeof replacement !== 'string') throw new TypeError('Replacement text must be a string.');
  const result = []; let offset = 0, inserted = false;
  for (const run of source) {
    const text = typeof run === 'string' ? run : run.text, next = offset + text.length;
    const insertion = start === end && start >= offset && start <= next;
    if (!inserted && (insertion || next > start && offset < end)) {
      if (start > offset) result.push(piece(run,text.slice(0,start-offset)));
      if (replacement) result.push(piece(run,replacement));
      inserted = true;
      if (end < next) result.push(piece(run,text.slice(Math.max(0,end-offset))));
    } else if (next <= start || offset >= end) result.push(structuredClone(run));
    else if (end < next) result.push(piece(run,text.slice(end-offset)));
    offset = next;
  }
  if (!inserted && replacement) result.push(replacement);
  return result.length ? result : [''];
}

/** Map a native plain-text input change back onto styled runs without flattening them. */
export function updateRichTextInput(value, nextText, change) {
  if (typeof nextText !== 'string') throw new TypeError('Input text must be a string.');
  const source=richTextContent(value),mapping=textInputMap(source),previous=mapping.text;
  nextText=nextText.replace(/\r\n|\r/g,'\n');
  if (previous === nextText) return structuredClone(runs(value));
  if (!nextText) return [piece(runs(value)[0] ?? "", "")];
  const segments = text => [...new Intl.Segmenter(undefined, {granularity:'grapheme'}).segment(text)].map(part => part.segment);
  const before = segments(previous), after = segments(nextText);
  let prefix = 0, suffix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix++;
  while (suffix < before.length-prefix && suffix < after.length-prefix && before[before.length-1-suffix] === after[after.length-1-suffix]) suffix++;
  let start = before.slice(0,prefix).join('').length;
  let end = previous.length-before.slice(before.length-suffix).join('').length;
  let replacement = after.slice(prefix,after.length-suffix).join('');
  if (change && Number.isInteger(change.start) && Number.isInteger(change.end)) {
    let a = change.start, b = change.end;
    const removed = previous.length-nextText.length;
    if (a === b && removed > 0) {
      if (/Backward$/.test(change.inputType ?? '')) a -= removed;
      else if (/Forward$/.test(change.inputType ?? '')) b += removed;
    }
    const left = previous.slice(0,a), right = previous.slice(b);
    if (a >= 0 && b >= a && b <= previous.length && nextText.length >= left.length+right.length && nextText.startsWith(left) && nextText.endsWith(right)) {
      // Validate exact native selection boundaries before trusting their affinity.
      try {
        range(value,mapping.toSource(a),mapping.toSource(b),true);
        start=a;end=b;replacement=nextText.slice(left.length,nextText.length-right.length);
      } catch { /* Native deletion can split a cluster; use the whole-grapheme diff. */ }
    }
  }
  const result = replaceRichTextRange(value,mapping.toSource(start),mapping.toSource(end),replacement.replaceAll('\n',preferredLineEnding(source))), compact = [];
  const style = run => typeof run === 'string' ? null : Object.fromEntries(Object.entries(run).filter(([key]) => key !== 'text').sort(([a],[b]) => a.localeCompare(b)));
  for (const run of result) {
    const last = compact.at(-1);
    if (last !== undefined && JSON.stringify(style(last)) === JSON.stringify(style(run))) {
      if (typeof last === 'string') compact[compact.length-1] += run;
      else last.text += run.text;
    } else compact.push(run);
  }
  return compact;
}

/** The title shown for a slide in navigators and outlines. */
export function slideTitle(slide) {
  // A title is a string or TextRun[] (FA-10): either shows as its plain text.
  const title = typeof slide?.title === "string" ? slide.title : Array.isArray(slide?.title) ? slide.title.map((run) => (typeof run === "string" ? run : (run?.text ?? ""))).join("") : "";
  return title.trim() ? title : "";
}
