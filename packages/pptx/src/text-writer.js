// OPF's own writer for the text of a DrawingML text body: paragraphs (a:p), runs (a:r) and their properties. Table cells use it
// (table-writer.js). Its XML is byte-identical to that of the vendored PptxGenJS fork (pptxgenjs-plus 4.3.4, MIT,
// vendor/pptxgenjs/LICENSE) for the options listed here; an option or value that is not listed has no plan, and its caller leaves the
// whole object to the fork.
import {escapeXmlText as escape} from './xml-text.js';

const HEX = /^[0-9a-f]{6}$/i, SCHEME = /^(?:tx[12]|bg[12]|dk[12]|lt[12]|accent[1-6]|hlink|folHlink)$/;

export const isColor = value => typeof value === 'string' && (HEX.test(value) || SCHEME.test(value));
export const isSize = value => Number.isFinite(value) && value > 0;
export const isText = value => typeof value === 'string';
export const isPercent = value => Number.isFinite(value) && value >= 0 && value <= 100;
const flag = value => typeof value === 'boolean';
const keysOf = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => keys.includes(key));

/** Every run option this writer knows, with the values it writes. */
export const RUN_OPTIONS = {
  fontFace: isText, bold: flag, italic: flag, fontSize: isSize, color: isColor, transparency: isPercent, lang: isText,
  underline: value => keysOf(value, 'style', 'color') && value.style === 'sng' && isColor(value.color),
  strike: value => value === 'sngStrike', baseline: Number.isFinite, charSpacing: Number.isFinite, caps: value => value === 'all' || value === 'small',
  hyperlink: value => keysOf(value, 'url', 'slide') && (value.slide === undefined ? isText(value.url) && value.url !== '' : value.url === undefined && Number.isInteger(value.slide) && value.slide > 0),
  breakLine: flag,
};

/** Every paragraph option this writer knows. */
export const PARAGRAPH_OPTIONS = {align: value => Object.hasOwn(ALIGN, value), lineSpacing: isSize, paraSpaceAfter: value => value === 0};
const ALIGN = {left: 'l', right: 'r', center: 'ctr', justify: 'just'};

/** The first option that `known` does not list, or lists without this value, as the reason an object stays with the fork. */
export function unknownOption(options, known) {
  for (const [key, value] of Object.entries(options ?? {})) {
    if (value === undefined) continue;
    if (!Object.hasOwn(known, key)) return `option ${key}`;
    if (!known[key](value)) return `value of option ${key}`;
  }
}

/** A color with `transparency` percent (0 writes none): `a:srgbClr` for RRGGBB, `a:schemeClr` for a theme slot. */
export function colorXml(color, transparency) {
  const alpha = transparency ? `<a:alpha val="${Math.round((100 - transparency) * 1000)}"/>` : '';
  const [tag, value] = HEX.test(color) ? ['srgbClr', color.toUpperCase()] : ['schemeClr', color];
  return alpha ? `<a:${tag} val="${value}">${alpha}</a:${tag}>` : `<a:${tag} val="${value}"/>`;
}
export const solidFillXml = (color, transparency) => `<a:solidFill>${colorXml(color, transparency)}</a:solidFill>`;

// A link keeps the color of its run instead of the theme's hyperlink color (hlinkClr "tx"). `relationship` is the slide's id for it.
const RUN_COLOR = '<a:extLst><a:ext uri="{A12FA001-AC4F-418D-AE19-62706E023703}"><ahyp:hlinkClr xmlns:ahyp="http://schemas.microsoft.com/office/drawing/2018/hyperlinkcolor" val="tx"/></a:ext></a:extLst>';
function linkXml(link, relationship, colored) {
  const attributes = link.slide === undefined ? ' invalidUrl="" action="" tgtFrame="" tooltip="" history="1"' : ' action="ppaction://hlinksldjump" tooltip=""';
  return `<a:hlinkClick r:id="rId${relationship}"${attributes}${colored ? `>${RUN_COLOR}</a:hlinkClick>` : '/>'}`;
}

const pitched = (tag, face, charset) => `<a:${tag} typeface="${escape(face)}" pitchFamily="34" charset="${charset}"/>`;

function runPropertiesXml(style, relationshipOf) {
  const {fontFace, color, underline, hyperlink} = style;
  const attributes = [
    ` lang="${style.lang || 'en-US'}"${style.lang ? ' altLang="en-US"' : ''}`,
    style.fontSize ? ` sz="${Math.round(style.fontSize * 100)}"` : '',
    style.bold ? ' b="1"' : '', style.italic ? ' i="1"' : '', style.strike ? ` strike="${style.strike}"` : '',
    underline || hyperlink ? ' u="sng"' : '',
    style.baseline ? ` baseline="${Math.round(style.baseline * 50)}"` : '',
    // Kerning is off with letter spacing, or PowerPoint would not widen the text.
    style.charSpacing ? ` spc="${Math.round(style.charSpacing * 100)}" kern="0"` : '',
    style.caps ? ` cap="${style.caps}"` : '', ' dirty="0"',
  ].join('');
  const fonts = fontFace ? pitched('latin', fontFace, '0') + pitched('ea', fontFace, '-122') + pitched('cs', fontFace, '-120') : '';
  return `<a:rPr${attributes}>${color ? solidFillXml(color, style.transparency) : ''}${underline ? `<a:uFill>${solidFillXml(underline.color)}</a:uFill>` : ''}${fonts}${hyperlink ? linkXml(hyperlink, relationshipOf(hyperlink), Boolean(color)) : ''}</a:rPr>`;
}

// The lines of the text, each a list of `{text, style}` runs. A plain string breaks at its line breaks, unless it ends with one: then
// it stays one run (as the fork writes it). A run of a list breaks after itself with `breakLine`; a break after the last run adds nothing.
function linesOf(text) {
  if (Array.isArray(text)) {
    const lines = [[]];
    text.forEach((run, index) => {
      lines.at(-1).push({text: run.text.replace(/\r*\n/g, '\r\n'), style: run.options ?? {}});
      if (run.options?.breakLine && index + 1 < text.length) lines.push([]);
    });
    return lines[0].length ? lines : [];
  }
  const normal = text.replace(/\r*\n/g, '\r\n');
  return (normal.endsWith('\n') ? [normal] : normal.split('\r\n')).map(line => [{text: line, style: {}}]);
}

/**
 * The paragraphs of a text body: `text` is a string or a list of `{text, options}` runs, `defaults` the paragraph options and the run
 * options a run takes where it has none (or an empty or false one). `relationshipOf(hyperlink)` gives the slide's relationship number.
 */
export function paragraphsXml(text, defaults, relationshipOf) {
  const {align, lineSpacing, fontFace, fontSize} = defaults;
  const properties = `<a:pPr${align ? ` algn="${ALIGN[align]}"` : ''} indent="0" marL="0">${lineSpacing ? `<a:lnSpc><a:spcPts val="${Math.round(lineSpacing * 100)}"/></a:lnSpc>` : ''}<a:buNone/></a:pPr>`;
  const face = escape(fontFace), end = `<a:endParaRPr lang="en-US" sz="${Math.round(fontSize * 100)}" dirty="0"><a:latin typeface="${face}" charset="0"/><a:ea typeface="${face}" charset="0"/><a:cs typeface="${face}" charset="0"/></a:endParaRPr>`;
  const inherited = Object.entries(defaults).filter(([key]) => Object.hasOwn(RUN_OPTIONS, key));
  const run = ({text: value, style}) => {
    if (!value) return '';
    const own = {...style};
    // A link takes no color from the text around it.
    for (const [key, fallback] of inherited) if (!own[key] && !(key === 'color' && own.hyperlink)) own[key] = fallback;
    return `<a:r>${runPropertiesXml(own, relationshipOf)}<a:t>${escape(value)}</a:t></a:r>`;
  };
  return linesOf(text).map(line => `<a:p>${properties}${line.map(run).join('')}${end}</a:p>`).join('') || '<a:p><a:endParaRPr/></a:p>';
}
