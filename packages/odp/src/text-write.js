// Paragraphs as OpenDocument text.
import { cm, element, escapeXml, percent, pt } from './odf.js';

/**
 * Where LibreOffice puts a line's baseline in its share of the paragraph, for proportional spacing `p` (measured in 24.2):
 * under 100% a line keeps four fifths of its height above the baseline, over 100% the room is added above.
 */
export const above = ({ ascent, height }, p) => (p < 1 ? 0.8 * height * p : ascent + height * (p - 1));

// ── Writing ──────────────────────────────────────────────────────────────────────────────────────────
/** A run's text with OpenDocument's own elements for repeated spaces, tabs and line breaks. */
const characters = (text, afterSpace) => escapeXml(text).replace(/ {2,}/g, (spaces) => ` <text:s text:c="${spaces.length - 1}"/>`).replace(/^ /, afterSpace ? '<text:s/>' : ' ').replaceAll('\t', '<text:tab/>').replaceAll('\n', '<text:line-break/>');

export function textProperties(run, styles) {
  const family = styles.font(run.families[0]), other = styles.font(run.families[1]) ?? family, weight = String(run.weight), slant = run.italic ? 'italic' : undefined, size = pt(run.size);
  return {
    'style:font-name': family, 'fo:font-size': size, 'fo:font-weight': weight, 'fo:font-style': slant, 'fo:color': run.color ?? '#000000',
    'loext:opacity': run.opacity < 0.995 ? percent(run.opacity) : undefined,
    'fo:letter-spacing': run.spacing ? pt(run.spacing) : undefined,
    'style:text-underline-style': /underline/.test(run.decoration) ? 'solid' : undefined, 'style:text-underline-color': /underline/.test(run.decoration) ? 'font-color' : undefined,
    'style:text-line-through-style': /line-through/.test(run.decoration) ? 'solid' : undefined,
    'style:text-position': run.shift && Math.abs(run.shift) > 0.5 ? `${Math.round(run.shift / run.size * 100)}% 100%` : undefined,
    'style:font-name-asian': other, 'style:font-size-asian': size, 'style:font-weight-asian': weight, 'style:font-style-asian': slant,
    'style:font-name-complex': other, 'style:font-size-complex': size, 'style:font-weight-complex': weight, 'style:font-style-complex': slant,
  };
}

const ALIGN = { start: 'start', middle: 'center', end: 'end' };
/** One paragraph as `<text:p>`; `link(href)` gives a link's target in the file, `id` the name an animation calls it by. */
export function paragraphXml(paragraph, { styles, link, align, indent, id, edges }) {
  const own = align ?? ALIGN[paragraph.lines[0].anchor] ?? 'start', base = textProperties(paragraph.runs[0], styles), direction = paragraph.lines[0].direction === 'rtl';
  const name = styles.style('P', 'paragraph', {
    paragraph: {
      'fo:text-align': direction ? { start: 'left', end: 'right' }[own] ?? own : own, 'fo:line-height': percent(paragraph.spacing), 'fo:margin-top': cm(paragraph.before ?? 0), 'fo:margin-bottom': '0cm',
      'fo:margin-left': indent ? cm(indent) : undefined, 'fo:text-indent': indent ? '0cm' : undefined, 'style:writing-mode': direction ? 'rl-tb' : undefined,
    },
    text: base,
  });
  const merged = [];
  for (const run of paragraph.runs) {
    const look = JSON.stringify(textProperties(run, styles)), last = merged[merged.length - 1];
    if (last && last.look === look && last.link === run.link) last.text += run.text;
    else merged.push({ look, link: run.link, text: run.text, run });
  }
  const last = merged[merged.length - 1];
  // Beside an equation the space at the end of a piece is part of the sentence.
  if (last && !edges) last.text = last.text.replace(/ +$/, '');
  const same = JSON.stringify(base);
  let spaced = true;
  return element('text:p', { 'text:style-name': name, 'xml:id': id, 'text:id': id }, merged.map(({ look, link: href, text, run }) => {
    const target = href && link(href), written = characters(text, spaced).replace(/ $/, edges && text === last.text ? '<text:s/>' : ' ');
    spaced = /\s$/.test(text);
    // The link goes inside the run's span: LibreOffice drops the text of a span inside a link.
    const body = target ? element('text:a', { 'xlink:type': 'simple', 'xlink:href': target }, written) : written;
    return look === same && !target ? body : element('text:span', { 'text:style-name': styles.style('T', 'text', { text: textProperties(run, styles) }) }, body);
  }).join(''));
}
