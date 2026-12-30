// Equations as OpenDocument formula objects (MathML), which LibreOffice shows by their picture and opens in its equation editor. The LaTeX
// stands in the object as an annotation, so that an equation nobody edited comes back as it was typed; an edited one is read from its MathML.
import { mathSignToTex, mathToMathML, mathToText, parseMath } from '@openpresentation/opf/composition';
import { element, escapeXml, NAMESPACES } from './odf.js';

export const FORMULA_TYPE = 'application/vnd.oasis.opendocument.formula';

/** The equations in a value of the deck, in order: `{ tex, display }`. */
function equationsIn(value, found = []) {
  if (Array.isArray(value)) for (const entry of value) equationsIn(entry, found);
  else if (value && typeof value === 'object') {
    if (typeof value.math === 'string') found.push({ tex: value.math, display: false });
    else for (const entry of Object.values(value)) equationsIn(entry, found);
  }
  return found;
}

/** The equation a drawn one stands for: `path` names the value it is in, `label` is what it says in words. */
export function equationAt(presentation, path, label) {
  let value = presentation;
  for (const key of String(path ?? '').split('.')) value = value?.[key];
  const found = typeof value === 'string' && /\.math$/.test(path) ? [{ tex: value, display: true }] : equationsIn(value);
  return found.find(({ tex }) => mathToText(parseMath(tex).node) === label) ?? (found.length === 1 ? found[0] : undefined);
}

/** The formula object's `content.xml` and `settings.xml`: `size` and `color` are how it is drawn when somebody edits it. */
export function formulaXml({ tex, display }, { size, color }) {
  const [, attributes, body] = /^<math([^>]*)>([\s\S]*)<\/math>$/.exec(mathToMathML(parseMath(tex).node, { display }));
  // MathJax's own hints are no MathML.
  const clean = body.replace(/ data-mjx-[\w-]+="[^"]*"/g, '');
  const xml = `<math${attributes}><semantics>${element('mstyle', { mathcolor: color }, clean)}${element('annotation', { encoding: 'application/x-tex' }, escapeXml(tex))}</semantics></math>`;
  const settings = `<office:document-settings ${NAMESPACES} xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0" xmlns:ooo="http://openoffice.org/2004/office" office:version="1.3"><office:settings><config:config-item-set config:name="ooo:configuration-settings"><config:config-item config:name="BaseFontHeight" config:type="short">${Math.max(1, Math.round(size))}</config:config-item></config:config-item-set></office:settings></office:document-settings>`;
  return { xml, settings };
}

// ── Reading ────────────────────────────────────────────────────────────────────────────────────────────
const local = (node) => node.name.replace(/^.*:/, '');
const kids = (node) => (node?.children ?? []).filter((child) => child.type === 'element');
const attribute = (node, name) => node.attributes?.[name] ?? node.attributes?.[`math:${name}`];
const ACCENTS = { '^': 'hat', '̂': 'hat', '~': 'tilde', '̃': 'tilde', '˜': 'tilde', '¯': 'overline', '‾': 'overline', '̅': 'overline', '̄': 'bar', '˙': 'dot', '̇': 'dot', '¨': 'ddot', '̈': 'ddot', '→': 'vec', '⃗': 'vec', 'ˇ': 'check', '´': 'acute', '`': 'grave', '˘': 'breve', '⏞': 'overbrace', '⏟': 'underbrace' };
const VARIANTS = { normal: 'mathrm', bold: 'mathbf', 'double-struck': 'mathbb', script: 'mathcal', fraktur: 'mathfrak', 'sans-serif': 'mathsf', monospace: 'mathtt', 'bold-italic': 'boldsymbol' };
const LARGE = '∑∏∐∫∬∭∮⋃⋂⨁⨂⋁⋀';

const stacked = (node) => local(node) === 'mfrac' && /^0(?:\D|$)/.test(attribute(node, 'linethickness') ?? '');

/** MathML as LaTeX. What OPF's LaTeX has no word for is its text. */
function texOf(node) {
  const parts = kids(node), all = (list) => (list.length === 3 && stacked(list[1]) && list[0].text.trim() === '(' && list[2].text.trim() === ')' ? `\\binom{${kids(list[1]).map(texOf).join('}{')}}` : list.map(texOf).filter(Boolean).join(' ').trim()), words = () => node.text.replace(/[\s\u2061-\u2064\u200b]+/g, ' ').trim();
  const sign = (text) => mathSignToTex(text) ?? (/^[\w.,!?'()+=-]*$/.test(text) ? text : [...text].map((char) => mathSignToTex(char) ?? (/[{}#$%&_\\]/.test(char) ? `\\${char === '\\' ? 'backslash' : char}` : char)).join(' '));
  const script = (base) => { const tex = texOf(base); return /^(?:.|\\[A-Za-z]+)$/su.test(tex) ? tex : `{${tex}}`; };
  if (!parts.length && !node.text.trim() && !/^m(?:text|space)$/.test(local(node))) return '';
  switch (local(node)) {
    case 'math': case 'mrow': case 'mpadded': case 'mstyle': case 'menclose': return all(parts);
    case 'semantics': return parts[0] ? texOf(parts[0]) : '';
    case 'annotation': case 'annotation-xml': case 'mphantom': return '';
    case 'mi': { const text = words(), known = mathSignToTex(text), variant = VARIANTS[attribute(node, 'mathvariant')]; if (known) return known; return [...text].length > 1 ? `\\${variant && variant !== 'mathrm' ? variant : 'mathrm'}{${text}}` : variant ? `\\${variant}{${text}}` : text; }
    case 'mn': return words();
    case 'mo': return sign(words());
    case 'mtext': case 'ms': { const text = node.text.replace(/[\s\u00a0]+/g, ' ').replace(/[{}\\$%&#_^~]/g, ''); return text ? `\\text{${text}}` : ''; }
    case 'mspace': { const em = parseFloat(attribute(node, 'width')); return em >= 1.5 ? '\\qquad' : em >= 0.8 ? '\\quad' : em > 0 ? '\\,' : ''; }
    case 'mfrac': return stacked(node) ? `\\begin{matrix} ${texOf(parts[0])} \\\\ ${texOf(parts[1])} \\end{matrix}` : `\\frac{${texOf(parts[0])}}{${texOf(parts[1])}}`;
    case 'msqrt': return `\\sqrt{${all(parts)}}`;
    case 'mroot': return `\\sqrt[${texOf(parts[1])}]{${texOf(parts[0])}}`;
    case 'msub': return `${script(parts[0])}_{${texOf(parts[1])}}`;
    case 'msup': return `${script(parts[0])}^{${texOf(parts[1])}}`;
    case 'msubsup': return `${script(parts[0])}_{${texOf(parts[1])}}^{${texOf(parts[2])}}`;
    case 'munder': case 'mover': case 'munderover': {
      const [base, first, second] = parts, mark = ACCENTS[first?.text.trim()], over = local(node) === 'mover';
      if (over && mark) return `\\${mark}{${texOf(base)}}`;
      if (!over && !second && /^[_̲]$/.test(first?.text.trim() ?? '')) return `\\underline{${texOf(base)}}`;
      if (!over && mark === 'underbrace') return `\\underbrace{${texOf(base)}}`;
      if (!second && /^\\(?:under|over)brace\{/.test(texOf(base))) return `${texOf(base)}${over ? '^' : '_'}{${texOf(first)}}`;
      const large = LARGE.includes(base.text.trim()) || /^\\(?:lim|max|min|sup|inf|limsup|liminf|det|gcd|Pr)$/.test(texOf(base)), main = large ? texOf(base) : undefined;
      if (main) return `${main}${over ? `^{${texOf(first)}}` : `_{${texOf(first)}}`}${second ? `^{${texOf(second)}}` : ''}`;
      return second ? `\\underset{${texOf(first)}}{\\overset{${texOf(second)}}{${texOf(base)}}}` : `\\${over ? 'overset' : 'underset'}{${texOf(first)}}{${texOf(base)}}`;
    }
    case 'mfenced': { const open = attribute(node, 'open') ?? '(', close = attribute(node, 'close') ?? ')', mark = (text) => (text ? sign(text) : '.'); return `\\left${mark(open)} ${parts.map(texOf).join(' , ')} \\right${mark(close)}`; }
    case 'mtable': return `\\begin{matrix} ${parts.map((row) => kids(row).map(texOf).join(' & ')).join(' \\\\ ')} \\end{matrix}`;
    default: return all(parts) || words();
  }
}

/** A formula object's equation: `{ tex, words, display }`; undefined for any other document or an equation OPF cannot take. */
export function readFormula(root) {
  if (!root || local(root) !== 'math') return undefined;
  const nodes = [root], display = attribute(root, 'display') === 'block';
  for (let i = 0; i < nodes.length && nodes.length < 5000; i++) nodes.push(...kids(nodes[i]));
  const own = nodes.find((node) => local(node) === 'annotation' && /^application\/x-tex$/i.test(attribute(node, 'encoding') ?? ''))?.text.trim();
  for (const read of [() => own, () => texOf(root)]) {
    const tex = read();
    if (!tex) continue;
    const parsed = parseMath(tex);
    if (!parsed.issue) return { tex, words: mathToText(parsed.node), display };
  }
  return undefined;
}
