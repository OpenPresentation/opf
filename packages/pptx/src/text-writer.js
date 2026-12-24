// OPF's writer for the text of a DrawingML text body: paragraphs (a:p), runs (a:r) and their properties. Table cells (table-writer.js) and
// shapes (shape-writer.js) use it. The XML is that of PptxGenJS (pptxgenjs-plus 4.3.4, MIT; see DEPENDENCY-NOTES.md) for the options listed
// here; any other option or value is refused.
import {escapeXmlText as escape} from './xml-text.js';

const HEX = /^[0-9a-f]{6}$/i, SCHEME = /^(?:tx[12]|bg[12]|dk[12]|lt[12]|accent[1-6]|hlink|folHlink)$/;

export const isHex = value => typeof value === 'string' && HEX.test(value);
export const isColor = value => typeof value === 'string' && (HEX.test(value) || SCHEME.test(value));
export const isSize = value => Number.isFinite(value) && value > 0;
export const isLength = value => Number.isFinite(value) && value >= 0;
export const isText = value => typeof value === 'string';
export const isFlag = value => typeof value === 'boolean';
export const isPercent = value => isLength(value) && value <= 100;
export const hasOnly = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => keys.includes(key));

/** Every link this writer knows: a web address or a slide number. */
export const isLink = value => hasOnly(value, 'url', 'slide') && (value.slide === undefined ? isText(value.url) && value.url !== '' : value.url === undefined && Number.isInteger(value.slide) && value.slide > 0);

/** Every run option this writer knows, with the values it writes. */
export const RUN_OPTIONS = {
  fontFace: value => isText(value) && value !== '', bold: isFlag, italic: isFlag, fontSize: isSize, color: isColor, transparency: isPercent, lang: isText,
  underline: value => hasOnly(value, 'style', 'color') && ['sng', 'none'].includes(value.style) && (value.color === undefined || isColor(value.color)),
  strike: value => value === 'sngStrike', baseline: Number.isFinite, charSpacing: Number.isFinite, caps: value => value === 'all' || value === 'small' || value === 'none',
  hyperlink: isLink, breakLine: isFlag,
  // Says b="0" where the text is not bold: for text in a place that PowerPoint makes bold by itself.
  regular: isFlag,
};

const ALIGN = {left: 'l', right: 'r', center: 'ctr', justify: 'just'};
const isBullet = value => value === false || (hasOnly(value, 'type', 'style', 'startAt', 'indent', 'characterCode') && isSize(value.indent)
  && (value.type === 'number' ? /^[a-z]+$/i.test(value.style) && Number.isInteger(value.startAt) && value.startAt > 0 && value.characterCode === undefined : value.type === 'bullet' ? hasOnly(value, 'type', 'indent') : value.type === undefined && /^[0-9a-f]{4}$/i.test(value.characterCode)));

/** Every paragraph option this writer knows. */
export const PARAGRAPH_OPTIONS = {
  align: value => Object.hasOwn(ALIGN, value), rtlMode: isFlag, indentLevel: value => Number.isInteger(value) && value >= 0 && value <= 8,
  lineSpacing: isSize, lineSpacingMultiple: isSize, paraSpaceBefore: isLength, paraSpaceAfter: isLength, bullet: isBullet,
  tabStops: value => Array.isArray(value) && value.every(stop => hasOnly(stop, 'position', 'alignment') && isSize(stop.position) && stop.alignment === 'l'),
};
// What a run takes from the text around it where it has none of its own (or an empty, zero or false one).
const INHERITED_PARAGRAPH = ['align', 'lineSpacing', 'lineSpacingMultiple', 'indentLevel', 'paraSpaceBefore', 'paraSpaceAfter'];

/** The first option that `known` does not list, or lists without this value, as the reason an object is refused. */
export function unknownOption(options, known) {
  for (const [key, value] of Object.entries(options ?? {})) {
    if (value === undefined) continue;
    if (!Object.hasOwn(known, key)) return `option ${key}`;
    if (!known[key](value)) return `value of option ${key}`;
  }
}

/**
 * A color with `transparency` percent (0 writes none): `a:srgbClr` for RRGGBB, `a:schemeClr` for a theme slot, or a theme slot with its
 * saturation or luminance changed, `{baseColor, satMod, lumMod, lumOff}` in percent.
 */
export function colorXml(color, transparency) {
  const {baseColor, satMod, lumMod, lumOff} = typeof color === 'string' ? {baseColor: color} : color;
  const inner = (transparency ? `<a:alpha val="${Math.round((100 - transparency) * 1000)}"/>` : '') + (satMod === undefined ? '' : `<a:satMod val="${Math.round(satMod * 1000)}"/>`) + (lumMod === undefined ? '' : `<a:lumMod val="${Math.round(lumMod * 1000)}"/>`) + (lumOff === undefined ? '' : `<a:lumOff val="${Math.round(lumOff * 1000)}"/>`);
  const [tag, value] = HEX.test(baseColor) ? ['srgbClr', baseColor.toUpperCase()] : ['schemeClr', baseColor];
  return inner ? `<a:${tag} val="${value}">${inner}</a:${tag}>` : `<a:${tag} val="${value}"/>`;
}
export const solidFillXml = (color, transparency) => `<a:solidFill>${colorXml(color, transparency)}</a:solidFill>`;

// A link keeps the color of its run instead of the theme's hyperlink color (hlinkClr "tx"). `relationship` is the slide's id for it.
const RUN_COLOR = '<a:extLst><a:ext uri="{A12FA001-AC4F-418D-AE19-62706E023703}"><ahyp:hlinkClr xmlns:ahyp="http://schemas.microsoft.com/office/drawing/2018/hyperlinkcolor" val="tx"/></a:ext></a:extLst>';
export function linkXml(link, relationship, colored = false) {
  const attributes = link.slide === undefined ? ' invalidUrl="" action="" tgtFrame="" tooltip="" history="1"' : ' action="ppaction://hlinksldjump" tooltip=""';
  return `<a:hlinkClick r:id="rId${relationship}"${attributes}${colored ? `>${RUN_COLOR}</a:hlinkClick>` : '/>'}`;
}

const pitched = (tag, face, charset) => `<a:${tag} typeface="${escape(face)}" pitchFamily="34" charset="${charset}"/>`;

function runPropertiesXml(style, relationshipOf) {
  const {fontFace, color, underline, hyperlink} = style;
  const attributes = [
    ` lang="${style.lang || 'en-US'}"${style.lang ? ' altLang="en-US"' : ''}`,
    style.fontSize ? ` sz="${Math.round(style.fontSize * 100)}"` : '',
    style.bold ? ' b="1"' : style.regular ? ' b="0"' : '', style.italic ? ' i="1"' : '', style.strike ? ` strike="${style.strike}"` : '',
    underline ? ` u="${underline.style}"` : hyperlink ? ' u="sng"' : '',
    style.baseline ? ` baseline="${Math.round(style.baseline * 50)}"` : '',
    // Kerning is off with letter spacing, or PowerPoint would not widen the text.
    style.charSpacing ? ` spc="${Math.round(style.charSpacing * 100)}" kern="0"` : '',
    style.caps ? ` cap="${style.caps}"` : '', ' dirty="0"',
  ].join('');
  const fonts = fontFace ? pitched('latin', fontFace, '0') + pitched('ea', fontFace, '-122') + pitched('cs', fontFace, '-120') : '';
  return `<a:rPr${attributes}>${color ? solidFillXml(color, style.transparency) : ''}${underline?.color ? `<a:uFill>${solidFillXml(underline.color)}</a:uFill>` : ''}${fonts}${hyperlink ? linkXml(hyperlink, relationshipOf(hyperlink), Boolean(color)) : ''}</a:rPr>`;
}

const EMU_PER_INCH = 914400, EMU_PER_POINT = 12700;

function paragraphPropertiesXml(style) {
  const {align, bullet, indentLevel: level = 0, lineSpacing, lineSpacingMultiple, paraSpaceBefore, paraSpaceAfter, tabStops} = style;
  const points = (tag, value) => value > 0 ? `<a:${tag}><a:spcPts val="${Math.round(value * 100)}"/></a:${tag}>` : '';
  const spacing = lineSpacing ? points('lnSpc', lineSpacing) : lineSpacingMultiple ? `<a:lnSpc><a:spcPct val="${Math.round(lineSpacingMultiple * 100000)}"/></a:lnSpc>` : '';
  const hanging = bullet ? Math.round(bullet.indent * EMU_PER_POINT) : 0;
  const marker = !bullet ? '<a:buNone/>' : `<a:buSzPct val="100000"/>${bullet.type === 'number' ? `<a:buFont typeface="+mj-lt"/><a:buAutoNum type="${bullet.style}" startAt="${bullet.startAt}"/>` : `<a:buChar char="&#x${bullet.characterCode ?? '2022'};"/>`}`;
  const tabs = tabStops ? `<a:tabLst>${tabStops.map(({position, alignment}) => `<a:tab pos="${Math.round(position * EMU_PER_INCH)}" algn="${alignment}"/>`).join('')}</a:tabLst>` : '';
  return `<a:pPr${style.rtlMode ? ' rtl="1" ' : ''}${align ? ` algn="${ALIGN[align]}"` : ''}${level > 0 ? ` lvl="${level}"` : ''}${bullet ? ` marL="${hanging * (1 + level)}" indent="-${hanging}"` : ' indent="0" marL="0"'}>${spacing}${points('spcBef', paraSpaceBefore)}${points('spcAft', paraSpaceAfter)}${marker}${tabs}</a:pPr>`;
}

// The paragraphs of a list of runs, each a list of `{text, style}`. A run breaks at the line breaks in it, unless it ends with one (then
// it stays whole), and after itself with `breakLine`; a break after the last run adds nothing. Without an alignment a run with a bullet
// starts a paragraph; with one, a change of alignment does.
function paragraphsOf(runs, options) {
  const pieces = runs.flatMap(({text: value, options: own}, index) => {
    const style = {...own}, text = value.replace(/\r*\n/g, '\r\n');
    if (index === 0 && !style.bullet && options.bullet) style.bullet = options.bullet;
    if (!text.includes('\r\n') || text.endsWith('\n')) return [{text, style}];
    const lines = text.split('\r\n');
    return lines.map((line, at) => ({text: line, style: at === lines.length - 1 ? style : {...style, breakLine: true}}));
  });
  const paragraphs = [];
  let open = [];
  const close = () => { paragraphs.push(open); open = []; };
  pieces.forEach((piece, index) => {
    const {style} = piece;
    let breaks = style.breakLine;
    if (open.length && (style.align || options.align)) {
      if (style.align !== pieces[index - 1].style.align) close();
    } else if (open.length && style.bullet) {
      close();
      breaks = false;
    }
    open.push(piece);
    if (index + 1 === pieces.length || breaks) close();
  });
  return paragraphs;
}

/** The end of a paragraph (a:endParaRPr) of a shape's text. */
export const endXml = ({lang, fontSize}, faces = '') => `<a:endParaRPr lang="${lang || 'en-US'}" sz="${Math.round(fontSize * 100)}" dirty="0"${faces ? `>${faces}</a:endParaRPr>` : '/>'}`;

/**
 * The paragraphs of a text body. `text` is a string or a list of `{text, options}` runs; `options` holds the paragraph and run options
 * of the text around them, its `fontSize` always. `relationshipOf(hyperlink)` gives the slide's relationship number of a link, and `end`
 * is the paragraphs' end.
 */
export function paragraphsXml(text, options, relationshipOf, end = endXml(options)) {
  const inherited = Object.keys(options).filter(key => Object.hasOwn(RUN_OPTIONS, key));
  const run = ({text: value, style}) => {
    if (!value) return '';
    const own = {...style};
    // A link takes no color from the text around it.
    for (const key of inherited) if (!own[key] && !(key === 'color' && own.hyperlink)) own[key] = options[key];
    return `<a:r>${runPropertiesXml(own, relationshipOf)}<a:t>${escape(value)}</a:t></a:r>`;
  };
  return paragraphsOf(Array.isArray(text) ? text : [{text, options}], options).map(line => {
    const first = {...line[0].style};
    for (const key of INHERITED_PARAGRAPH) first[key] ||= options[key];
    return `<a:p>${paragraphPropertiesXml(first)}${line.map(run).join('')}${end}</a:p>`;
  }).join('') || '<a:p><a:endParaRPr/></a:p>';
}
