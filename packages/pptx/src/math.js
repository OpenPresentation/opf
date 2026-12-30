// opf#509: equations as PowerPoint's own, which it shows, edits and saves. While a deck is written or read, one private character stands
// for each equation, so every other part of the exporter and the importer sees a text. That character comes from the equation itself, so the
// record that seals a slide still holds when the file comes back. Written last: the character becomes PowerPoint's equation (OMML) inside
// an mc:AlternateContent. Its fallback, for apps without equations, is a picture of the text; in a table the equation is there in words. The
// import takes that away first.
import { lowerMath, mathSignToTex, mathToText, parseMath } from '@openpresentation/opf/composition';

const M = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const A14 = 'http://schemas.microsoft.com/office/drawing/2010/main';
const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const RELATIONSHIP = 'rIdOpfMathPicture';
const xml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The private characters: the upper half of the last plane of Unicode. */
const FIRST = 0x108000, COUNT = 0x7ffe;
const SIGN = /[\u{108000}-\u{10fffd}]/u, SIGNS = /[\u{108000}-\u{10fffd}]/gu;

/** The equations of one file, by their character. Two that say the same share one. */
function createSigns() {
  const byKey = new Map(), byChar = new Map();
  return {
    equations: byChar,
    /** `key`: what the equation says, however it was typed. */
    sign(key, equation) {
      const known = byKey.get(key);
      if (known) return known;
      let hash = 0x811c9dc5;
      for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193) >>> 0;
      let char;
      do char = String.fromCodePoint(FIRST + hash++ % COUNT); while (byChar.has(char));
      byKey.set(key, char);
      byChar.set(char, equation);
      return char;
    },
  };
}
const keyOf = (omml, display) => `${display ? 'd' : 'i'}${texFromOmml(omml)}`;

/** The deck to write, with a character for each equation, and what each stands for. Undefined for a deck without equations. */
export function signMath(presentation) {
  const signs = createSigns();
  const deck = lowerMath(presentation, (tex, display) => signs.sign(keyOf(parts(ommlOf(parseMath(tex).node, display, ''))[0], display), {tex, display}));
  if (!signs.equations.size) return undefined;
  authored.set(deck, presentation);
  return {presentation: deck, equations: signs.equations};
}
const authored = new WeakMap();
/** The valid deck behind one with characters for its equations (signMath), for a call that validates what it is given. */
export const withEquations = deck => authored.get(deck) ?? deck;

// Writing.

const ACCENT = {'^': '\u0302', '~': '\u0303', '¯': '\u0305', '˙': '\u0307', '¨': '\u0308', '→': '\u20d7', '←': '\u20d6', '↔': '\u20e1', 'ˇ': '\u030c', '´': '\u0301', '`': '\u0300', '˘': '\u0306', '˚': '\u030a'};
const STYLE = {normal: ['p'], bold: ['b'], italic: ['i'], 'bold-italic': ['bi'], 'double-struck': ['p', 'double-struck'], script: ['p', 'script'], fraktur: ['p', 'fraktur'], 'sans-serif': ['p', 'sans-serif'], monospace: ['p', 'monospace']};
const SPACE = [[1 / 6, '\u2009'], [2 / 9, '\u205f'], [5 / 18, '\u2005'], [0.25, '\u00a0'], [0.5, '\u2002'], [1, '\u2003'], [2, '\u2003\u2003']];
const val = (name, value) => `<m:${name} m:val="${xml(value)}"/>`;

/** An equation as OMML, with the attributes (`lang="en-US" sz="2400"`) and the fill of its run. `face`: the font of the text around it, kept as the one for complex scripts. */
function ommlOf(root, display, attributes, fill = '', face = '') {
  const properties = italic => `<a:rPr${attributes ? ` ${attributes}` : ''}${italic ? ' i="1"' : ''}>${fill}<a:latin typeface="Cambria Math" panose="02040503050406030204" pitchFamily="18" charset="0"/><a:ea typeface="Cambria Math" panose="02040503050406030204" pitchFamily="18" charset="0"/>${face}</a:rPr>`;
  const control = `<m:ctrlPr>${properties(true)}</m:ctrlPr>`;
  const run = (text, variant, words) => {
    const [style, script] = STYLE[variant ?? 'italic'];
    const slanted = style === 'i' || style === 'bi';
    return `<m:r><m:rPr>${words ? '<m:nor/>' : `${script ? val('scr', script) : ''}${val('sty', style)}`}</m:rPr>${properties(slanted && !words)}<m:t>${xml(text)}</m:t></m:r>`;
  };
  const e = (inner, name = 'e') => `<m:${name}>${inner}</m:${name}>`;
  const relation = node => node.k === 'op' && (node.cls === 'rel' || node.cls === 'punct' || (node.cls === 'bin' && /[+−±∓]/.test(node.t)));
  const names = node => node?.k === 'id' && node.fn;
  const list = (nodes, big = display) => {
    let out = '';
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i], base = node.k === 'script' ? node.base : node;
      const sum = base.k === 'op' && base.big;
      if (sum || names(base)) {
        // A sum, an integral or a function holds what it works on: up to the next relation, plus or minus outside brackets.
        let end = i + 1, depth = 0;
        for (; end < nodes.length; end++) {
          const next = nodes[end];
          if (next.k === 'op' && next.cls === 'open') depth++;
          else if (next.k === 'op' && next.cls === 'close' && --depth < 0) break;
          if (depth === 0 && (relation(next) || next.k === 'space' && next.em >= 1 || (names(base) && end > i + 1 && next.k !== 'script'))) break;
        }
        const operand = list(nodes.slice(i + 1, end), big);
        if (sum) {
          const limits = node.limits ?? (node.auto && big), {sub, sup} = node;
          out += `<m:nary><m:naryPr>${val('chr', base.t)}${val('limLoc', limits ? 'undOvr' : 'subSup')}${sub ? '' : val('subHide', '1')}${sup ? '' : val('supHide', '1')}${control}</m:naryPr>${e(sub ? one(sub, big) : '', 'sub')}${e(sup ? one(sup, big) : '', 'sup')}${e(operand)}</m:nary>`;
        } else out += `<m:func><m:funcPr>${control}</m:funcPr>${e(one(node, big), 'fName')}${e(operand)}</m:func>`;
        i = end - 1;
        continue;
      }
      out += one(node, big);
    }
    return out;
  };
  const one = (node, big = display) => {
    switch (node.k) {
      case 'row': return list(node.c, big);
      case 'id': return run(node.t, node.v);
      case 'num': return run(node.t, node.v ?? 'normal');
      case 'text': return node.v ? run(node.t.replace(/ /g, '\u00a0'), node.v) : run(node.t, undefined, true);
      case 'op': return node.big ? list([node], big) : run(node.t, 'normal');
      case 'space': { const char = SPACE.reduce((best, entry) => (Math.abs(entry[0] - node.em) < Math.abs(best[0] - node.em) ? entry : best))[1]; return node.em > 0 ? run(char, 'normal') : ''; }
      case 'frac': return `<m:f><m:fPr>${val('type', node.bar ? 'bar' : 'noBar')}${control}</m:fPr>${e(one(node.a, node.display ?? false), 'num')}${e(one(node.b, node.display ?? false), 'den')}</m:f>`;
      case 'root': return `<m:rad><m:radPr>${node.n ? '' : val('degHide', '1')}${control}</m:radPr>${e(node.n ? one(node.n, false) : '', 'deg')}${e(one(node.c, big))}</m:rad>`;
      case 'style': return one(node.c, node.display);
      case 'fence': {
        const groups = [[]];
        let bar;
        for (const child of node.c) if (child.k === 'op' && child.size === 0 && (bar ??= child.t) === child.t) groups.push([]); else groups.at(-1).push(child);
        return `<m:d><m:dPr>${val('begChr', node.open)}${bar ? val('sepChr', bar) : ''}${val('endChr', node.close)}${control}</m:dPr>${groups.map(group => e(list(group, big))).join('')}</m:d>`;
      }
      case 'accent': {
        const base = one(node.base, big);
        if (node.t === '⏞' || node.t === '⏟') return `<m:groupChr><m:groupChrPr>${val('chr', node.t)}${val('pos', node.under ? 'bot' : 'top')}${val('vertJc', node.under ? 'top' : 'bot')}${control}</m:groupChrPr>${e(base)}</m:groupChr>`;
        if (node.t === '‾' || node.t === '_') return `<m:bar><m:barPr>${val('pos', node.under ? 'bot' : 'top')}${control}</m:barPr>${e(base)}</m:bar>`;
        return `<m:acc><m:accPr>${val('chr', ACCENT[node.t])}${control}</m:accPr>${e(base)}</m:acc>`;
      }
      case 'table': {
        if (node.kind === 'cases') {
          // PowerPoint centers the columns of a matrix whatever it says, so the lines are set under each other: every other & is a place where
          // they line up. The gap before the condition is an em, as in LaTeX.
          const mark = run('&', 'normal'), gap = run('\u2003', undefined, true);
          return `<m:eqArr><m:eqArrPr>${control}</m:eqArrPr>${node.rows.map(cells => e(mark + cells.map(cell => one(cell, false)).join(mark + mark + gap))).join('')}</m:eqArr>`;
        }
        if (node.kind === 'matrix') {
          const columns = node.align.map(align => `<m:mc><m:mcPr>${val('count', '1')}${val('mcJc', align)}</m:mcPr></m:mc>`).join('');
          return `<m:m><m:mPr>${val('plcHide', '1')}<m:mcs>${columns}</m:mcs>${control}</m:mPr>${node.rows.map(cells => `<m:mr>${node.align.map((_, index) => e(cells[index] ? one(cells[index], false) : '')).join('')}</m:mr>`).join('')}</m:m>`;
        }
        // Lines under each other: & marks where they line up, as in LaTeX.
        return `<m:eqArr><m:eqArrPr>${control}</m:eqArrPr>${node.rows.map(cells => e(cells.map(cell => one(cell, big)).join(run('&', 'normal')))).join('')}</m:eqArr>`;
      }
      case 'script': {
        const {base, sub, sup} = node;
        if (base.k === 'op' && base.big) return list([node], big);
        const inner = base.k === 'row' && !base.c.length ? run('\u200b', 'normal') : undefined;
        if (base.k === 'op' && base.size === -1) {
          const arrow = `<m:groupChr><m:groupChrPr>${val('chr', base.t)}${val('vertJc', 'bot')}${control}</m:groupChrPr>${e(sup ? one(sup, false) : '')}</m:groupChr>`;
          return sub ? `<m:limLow><m:limLowPr>${control}</m:limLowPr>${e(arrow)}${e(one(sub, false), 'lim')}</m:limLow>` : arrow;
        }
        const drawn = inner ?? one(base, big);
        if (node.limits ?? (node.auto && big)) {
          const low = sub ? `<m:limLow><m:limLowPr>${control}</m:limLowPr>${e(drawn)}${e(one(sub, false), 'lim')}</m:limLow>` : drawn;
          return sup ? `<m:limUpp><m:limUppPr>${control}</m:limUppPr>${e(low)}${e(one(sup, false), 'lim')}</m:limUpp>` : low;
        }
        const name = sub && sup ? 'sSubSup' : sub ? 'sSub' : 'sSup';
        return `<m:${name}><m:${name}Pr>${control}</m:${name}Pr>${e(drawn)}${sub ? e(one(sub, false), 'sub') : ''}${sup ? e(one(sup, false), 'sup') : ''}</m:${name}>`;
      }
    }
    return '';
  };
  return `<m:oMath xmlns:m="${M}">${one(root)}</m:oMath>`;
}

const RUN = /<a:r>(?:(?!<\/a:r>)[\s\S])*?<a:t(?:\s[^>]*)?>([^<]*)<\/a:t><\/a:r>/gu;
const OBJECT = /<p:(sp|graphicFrame)>(?:(?!<\/p:\1>)[\s\S])*<\/p:\1>/g;
const nameOf = object => /<p:cNvPr\b[^>]*?\sname="([^"]*)"/.exec(object)?.[1];

/** The runs of a text with every equation in them, as PowerPoint's or, with `words`, as plain characters. */
function writeRuns(object, equations, words) {
  return object.replace(RUN, (run, text) => {
    if (!SIGN.test(text)) return run;
    const properties = /<a:rPr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:rPr>)/.exec(run), attributes = (properties?.[1] ?? '').replace(/\s(?:b|i|u|strike|baseline|spc|err|cap|kern)="[^"]*"/g, '').trim();
    const fill = /<a:(solidFill)>[\s\S]*?<\/a:\1>/.exec(properties?.[2] ?? '')?.[0] ?? '';
    const face = /<a:latin\b[^>]*\/>/.exec(properties?.[2] ?? '')?.[0].replace('<a:latin', '<a:cs') ?? '';
    const piece = value => run.replace(/(<a:t(?:\s[^>]*)?>)[^<]*(<\/a:t>)/, (_, open, close) => `${open}${value}${close}`);
    return text.split(/([\u{108000}-\u{10fffd}])/u).filter(Boolean).map(part => {
      const equation = equations.get(part);
      if (!equation) return piece(part);
      const {node} = parseMath(equation.tex);
      if (words) return piece(xml(mathToText(node)));
      const omml = ommlOf(node, equation.display, attributes, fill, face);
      return `<a14:m>${equation.display ? `<m:oMathPara xmlns:m="${M}">${omml}</m:oMathPara>` : omml}</a14:m>`;
    }).join('');
  });
}

/** The objects of a slide that get a picture, `{name, box}` with the box in inches: a text with an equation. */
function pictured(xmlText) {
  return [...xmlText.matchAll(OBJECT)].flatMap(([object, kind]) => {
    if (kind !== 'sp' || !SIGN.test(object)) return [];
    const place = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(object);
    if (!place) return [];
    const [x, y, w, h] = place.slice(1).map(value => Number(value) / 914400);
    return [{name: nameOf(object), box: {x, y, w, h}}];
  });
}

/**
 * A fraction inside a line of text. Keynote draws it as large as one that stands alone, whatever size its letters have in the file, so it
 * touches the lines above and below (Keynote 16.0, opf#2042).
 */
const inlineFraction = (object, equations) => [...object.matchAll(SIGNS)].some(([char]) => {
  const equation = equations.get(char);
  return equation && !equation.display && JSON.stringify(parseMath(equation.tex).node).includes('"k":"frac"');
});
/** What a reader must know for the equations; Keynote knows a14 and not cx1 (the namespace of PowerPoint's newer charts), so with both it shows the picture. */
const NEEDS = `xmlns:a14="${A14}" Requires="a14"`, NEEDS_POWERPOINT = `xmlns:a14="${A14}" xmlns:cx1="http://schemas.microsoft.com/office/drawing/2015/9/8/chartex" Requires="a14 cx1"`;

/** A slide with PowerPoint's equations. `pictures`: relationship ids by object name. `keynote`: a text with a fraction inside a line is its picture there. */
export function writeMath(xmlText, equations, pictures = new Map(), keynote = false) {
  let id = Math.max(0, ...[...xmlText.matchAll(/<p:cNvPr\b[^>]*?\sid="(\d+)"/g)].map(match => Number(match[1])));
  return xmlText.replace(OBJECT, (object, kind) => {
    if (!SIGN.test(object)) return object;
    const picture = pictures.get(nameOf(object)), transform = /<a:xfrm\b[^>]*>[\s\S]*?<\/a:xfrm>/.exec(object)?.[0];
    const words = [...object.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map(match => match[1]).join('').replace(SIGNS, char => { const equation = equations.get(char); return equation ? xml(mathToText(parseMath(equation.tex).node)) : char; });
    const pictured = kind === 'sp' && picture !== undefined && transform !== undefined;
    const fallback = pictured
      ? `<p:pic><p:nvPicPr><p:cNvPr id="${++id}" name="${nameOf(object)}" descr="${words}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip xmlns:r="${R}" r:embed="${picture}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${transform}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
      : writeRuns(object, equations, true);
    return `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice ${keynote && pictured && inlineFraction(object, equations) ? NEEDS_POWERPOINT : NEEDS}>${alignMath(writeRuns(object, equations))}</mc:Choice><mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`;
  });
}
/** An equation that stands alone takes its side from its paragraph. */
function alignMath(object) {
  // PowerPoint draws an equation a little larger than the preview: around the middle of its box, so that both ends keep their distance.
  const alone = /<m:oMathPara /.test(object) && !object.replace(/<a14:m>[\s\S]*?<\/a14:m>/g, '').includes('<a:t>');
  return (alone ? object.replace('anchor="t"', 'anchor="ctr"') : object).replace(/<a:p>(?:(?!<\/a:p>)[\s\S])*<\/a:p>/g, paragraph => {
    if (!paragraph.includes('<m:oMathPara ')) return paragraph;
    const side = {ctr: 'center', r: 'right'}[/<a:pPr\b[^>]*?\salgn="([^"]*)"/.exec(paragraph)?.[1]] ?? 'left';
    return paragraph.replace(/<m:oMathPara [^>]*>/, open => `${open}<m:oMathParaPr>${val('jc', side)}</m:oMathParaPr>`);
  });
}

// Reading.

/** The elements of a piece of XML, in order: `{name, attributes, children, text}`. */
function parts(source) {
  const root = {children: []}, open = [root];
  for (const [, close, name, attributes, empty, text] of source.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"]*")*)\s*(\/?)>|([^<]+)/g)) {
    if (text !== undefined) { open.at(-1).text = (open.at(-1).text ?? '') + text; continue; }
    if (close) { if (open.length > 1) open.pop(); continue; }
    const node = {name, attributes, children: []};
    open.at(-1).children.push(node);
    if (!empty) open.push(node);
  }
  return root.children;
}
const decode = text => text.replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16))).replace(/&#(\d+);/g, (_, number) => String.fromCodePoint(Number(number))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const child = (node, name) => node?.children.find(entry => entry.name === `m:${name}`);
const attribute = (node, name = 'val') => { const found = new RegExp(`\\sm:${name}="([^"]*)"`).exec(node?.attributes ?? '')?.[1]; return found === undefined ? undefined : decode(found); };
const setting = (node, properties, name) => { const found = child(child(node, properties), name); return found && (attribute(found) ?? ''); };
const on = value => value !== undefined && !['0', 'false', 'off'].includes(value);

/** PowerPoint keeps slanted and bold letters as characters of their own (Mathematical Alphanumeric Symbols): start, length, variant, first letter. */
const ALPHABETS = [['bold', 0x1d400, 0x1d6a8, 0x1d7ce], ['italic', 0x1d434, 0x1d6e2], ['bold-italic', 0x1d468, 0x1d71c], ['script', 0x1d49c], ['script', 0x1d4d0], ['fraktur', 0x1d504], ['double-struck', 0x1d538, undefined, 0x1d7d8], ['fraktur', 0x1d56c], ['sans-serif', 0x1d5a0, undefined, 0x1d7e2], ['sans-serif', 0x1d5d4, undefined, 0x1d7ec], ['monospace', 0x1d670, undefined, 0x1d7f6]];
const EXCEPTIONS = {'ℎ': ['h', 'italic'], 'ℬ': ['B', 'script'], 'ℰ': ['E', 'script'], 'ℱ': ['F', 'script'], 'ℋ': ['H', 'script'], 'ℐ': ['I', 'script'], 'ℒ': ['L', 'script'], 'ℳ': ['M', 'script'], 'ℛ': ['R', 'script'], 'ℭ': ['C', 'fraktur'], 'ℌ': ['H', 'fraktur'], 'ℨ': ['Z', 'fraktur'], 'ℂ': ['C', 'double-struck'], 'ℍ': ['H', 'double-struck'], 'ℕ': ['N', 'double-struck'], 'ℙ': ['P', 'double-struck'], 'ℚ': ['Q', 'double-struck'], 'ℝ': ['R', 'double-struck'], 'ℤ': ['Z', 'double-struck']};
function letterOf(char) {
  if (EXCEPTIONS[char]) return EXCEPTIONS[char];
  const code = char.codePointAt(0);
  if (code < 0x1d400 || code > 0x1d7ff) return undefined;
  for (const [variant, latin, greek, digits] of ALPHABETS) if ((code >= latin && code < latin + 52) || (greek && code >= greek && code < greek + 58) || (digits && code >= digits && code < digits + 10)) return [char.normalize('NFKC'), variant];
  return [char.normalize('NFKC'), undefined];
}
const COMMAND = {normal: '\\mathrm', bold: '\\mathbf', 'bold-italic': '\\boldsymbol', 'double-struck': '\\mathbb', script: '\\mathcal', fraktur: '\\mathfrak', 'sans-serif': '\\mathsf', monospace: '\\mathtt'};
const TEXT = {bold: '\\textbf', 'sans-serif': '\\textsf', monospace: '\\texttt'};
const words = (text, command = '\\text') => `${command}{${text.replace(/\u00a0/g, ' ').replace(/[\\{}%$#&_^~]/g, sign => (/[\\^~]/.test(sign) ? '' : `\\${sign}`))}}`;
const NARY = new Set('∑∏∐⋃⋂⋁⋀⨁⨂⨀⨄⨆∫∬∭∮∯');
const JOINED = (a, b) => (/\\[A-Za-z]+$/.test(a) && /^[A-Za-z]/.test(b) ? `${a} ${b}` : a + b);
const join = list => list.filter(Boolean).reduce(JOINED, '');
const script = text => (/^(?:[A-Za-z0-9]|\\[A-Za-z]+)$/.test(text) ? text : `{${text}}`);
const braces = text => `{${text}}`;

/** The LaTeX of an equation PowerPoint holds. */
function texFromOmml(root) {
  const inner = node => read(node?.children ?? []);
  // PowerPoint splits and joins runs as it likes: neighbors of one kind are one text.
  const read = nodes => {
    const out = [];
    let text = '', kind;
    const flush = () => { if (text) out.push(runTex(text, kind)); text = ''; kind = undefined; };
    for (const node of nodes) {
      if (node.name !== 'm:r') { const tex = element(node); if (tex) { flush(); out.push(tex); } continue; }
      const own = on(child(child(node, 'rPr'), 'nor') && (attribute(child(child(node, 'rPr'), 'nor')) ?? '1')) ? 'text' : `${setting(node, 'rPr', 'scr') ?? 'roman'} ${setting(node, 'rPr', 'sty') ?? 'i'}`;
      if (own !== kind) flush();
      kind = own;
      text += decode(node.children.filter(entry => entry.name === 'm:t').map(entry => entry.text ?? '').join(''));
    }
    flush();
    return join(out);
  };
  const runTex = (text, kind) => {
    if (kind === 'text') return words(text);
    const [face, style] = kind.split(' ');
    const base = face !== 'roman' ? face : {p: 'normal', b: 'bold', i: 'italic', bi: 'bold-italic'}[style] ?? 'italic';
    const out = [];
    let word = '', variant;
    const flush = () => {
      if (!word) return;
      const upright = variant === 'normal' || variant === 'bold' || variant === 'sans-serif' || variant === 'monospace';
      if (/^\d/.test(word)) out.push(variant && !['normal', 'italic'].includes(variant) ? `${COMMAND[variant]}{${word}}` : word);
      else if (variant === 'normal' && mathSignToTex(word) && word.length > 1) out.push(mathSignToTex(word));
      else if (variant === 'italic') out.push(...[...word]);
      else if (!/^[\x00-\x7f]*$/.test(word)) out.push(words(word, TEXT[variant]));
      else out.push(`${COMMAND[variant] ?? ''}{${upright || variant === 'double-struck' ? word : word}}`);
      word = '';
    };
    const chars = [...text];
    for (const [at, raw] of chars.entries()) {
      const mapped = letterOf(raw), char = mapped?.[0] ?? raw, own = mapped ? mapped[1] ?? base : base;
      const greek = /[\u0370-\u03ff]/.test(char);
      if (/[A-Za-z]/.test(char) || (/[\u0080-\uffff]/.test(char) && /\p{L}/u.test(char) && !mathSignToTex(char))) { if (own !== variant || /\d$/.test(word) !== false && /^\d/.test(word) && variant !== 'normal') flush(); if (/^\d/.test(word)) flush(); variant = own; word += char; continue; }
      if (/[0-9]/.test(char) || (char === '.' && /^\d+$/.test(word))) { if (own !== variant) flush(); variant = own; word += char; continue; }
      if (char === ' ' && variant === 'normal' && /^(?:lim)$/.test(word)) { word += char; continue; }
      flush();
      if (char === '&') { out.push('&'); continue; }
      if (char === '\u200b' || char === '\u2061' || char === '\u2062') { if (char === '\u200b') out.push('{}'); continue; }
      const space = {'\u2009': '\\,', '\u205f': '\\:', '\u2005': '\\;', '\u2004': '\\;', '\u00a0': '\\ ', ' ': '', '\u2002': '\\enspace', '\u2003': '\\quad'}[char];
      if (space !== undefined) { out.push(space); continue; }
      if (char === ',' && /^\d+$/.test(out.at(-1) ?? '') && /^\d{3}(?!\d)/.test(chars.slice(at + 1, at + 5).join(''))) { out.push('{,}'); continue; }
      const tex = mathSignToTex(char) ?? (/[!-~]/.test(char) && !/[\\{}%$#&_^~]/.test(char) ? char : words(char));
      out.push(greek && own.startsWith('bold') ? `${COMMAND[own]}{${tex}}` : tex);
    }
    flush();
    return join(out);
  };
  const element = node => {
    switch (node.name) {
      case 'm:oMath': case 'm:oMathPara': case 'm:box': case 'm:borderBox': case 'm:e': return node.name === 'm:box' || node.name === 'm:borderBox' ? inner(child(node, 'e')) : inner(node);
      case 'm:f': {
        const [a, b] = [inner(child(node, 'num')), inner(child(node, 'den'))], type = setting(node, 'fPr', 'type');
        return type === 'noBar' ? `\\binom{${a}}{${b}}` : type === 'lin' ? `${braces(a)}/${braces(b)}` : `\\frac{${a}}{${b}}`;
      }
      case 'm:rad': { const degree = inner(child(node, 'deg')); return `\\sqrt${degree && !on(setting(node, 'radPr', 'degHide')) ? `[${degree}]` : ''}{${inner(child(node, 'e'))}}`; }
      case 'm:sSup': return `${base(node)}^${script(inner(child(node, 'sup')))}`;
      case 'm:sSub': return `${base(node)}_${script(inner(child(node, 'sub')))}`;
      case 'm:sSubSup': return `${base(node)}_${script(inner(child(node, 'sub')))}^${script(inner(child(node, 'sup')))}`;
      case 'm:sPre': return `{}_${script(inner(child(node, 'sub')))}^${script(inner(child(node, 'sup')))}${inner(child(node, 'e'))}`;
      case 'm:nary': {
        const sign = setting(node, 'naryPr', 'chr') ?? '∫', sub = inner(child(node, 'sub')), sup = inner(child(node, 'sup')), place = setting(node, 'naryPr', 'limLoc') ?? 'subSup';
        const usual = '∫∬∭∮∯'.includes(sign) ? 'subSup' : 'undOvr';
        return join([(NARY.has(sign) ? mathSignToTex(sign) : words(sign)) + (place !== usual && (sub || sup) && '∫∬∭∮∯'.includes(sign) ? '\\limits' : ''), `${sub ? `_${script(sub)}` : ''}${sup ? `^${script(sup)}` : ''}`, inner(child(node, 'e'))]);
      }
      case 'm:func': return join([name(child(node, 'fName')), inner(child(node, 'e'))]);
      case 'm:limLow': case 'm:limUpp': {
        const low = node.name === 'm:limLow', label = inner(child(node, 'lim')), holder = child(node, 'e'), tex = name(holder);
        const direct = /^\\(?:lim|max|min|sup|inf|det|gcd|Pr|arg(?:max|min)|liminf|limsup|(?:under|over)brace|xrightarrow|xleftarrow|operatorname\*)/.test(tex);
        const arrow = low && /^\\(xrightarrow|xleftarrow)(\{[\s\S]*)$/.exec(tex);
        if (arrow) return `\\${arrow[1]}[${label}]${arrow[2]}`;
        return direct ? `${tex}${low ? '_' : '^'}${script(label)}` : `\\${low ? 'underset' : 'overset'}{${label}}{${tex}}`;
      }
      case 'm:d': {
        const open = setting(node, 'dPr', 'begChr') ?? '(', close = setting(node, 'dPr', 'endChr') ?? ')', bar = setting(node, 'dPr', 'sepChr') ?? '|', cells = node.children.filter(entry => entry.name === 'm:e');
        const only = cells.length === 1 && cells[0].children.length === 1 ? cells[0].children[0] : undefined;
        if (only?.name === 'm:f' && setting(only, 'fPr', 'type') === 'noBar' && open === '(' && close === ')') return element(only);
        if (only?.name === 'm:m' || (only?.name === 'm:eqArr' && open === '{' && !close)) {
          const kind = open === '{' && !close ? 'cases' : {'()': 'pmatrix', '[]': 'bmatrix', '{}': 'Bmatrix', '||': 'vmatrix', '‖‖': 'Vmatrix'}[open + close];
          if (kind) return `\\begin{${kind}} ${kind === 'cases' ? casesOf(only) : rowsOf(only)} \\end{${kind}}`;
        }
        const side = sign => (sign === '' ? '.' : {'{': '\\{', '}': '\\}'}[sign] ?? mathSignToTex(sign) ?? sign);
        return join(['\\left' + side(open), cells.map(inner).join(` \\middle${side(bar)} `), '\\right' + side(close)]);
      }
      case 'm:m': return `\\begin{matrix} ${rowsOf(node)} \\end{matrix}`;
      case 'm:eqArr': { const rows = rowsOf(node); return /&/.test(rows) ? `\\begin{aligned} ${rows} \\end{aligned}` : `\\begin{gathered} ${rows} \\end{gathered}`; }
      case 'm:acc': {
        const chr = setting(node, 'accPr', 'chr') ?? '\u0302', content = inner(child(node, 'e')), wide = !/^(?:[A-Za-z]|\\[A-Za-z]+)$/.test(content);
        const command = {'\u0302': wide ? 'widehat' : 'hat', '\u0303': wide ? 'widetilde' : 'tilde', '\u0304': wide ? 'overline' : 'bar', '\u0305': wide ? 'overline' : 'bar', '\u0307': 'dot', '\u0308': 'ddot', '\u20d7': wide ? 'overrightarrow' : 'vec', '\u20d6': 'overleftarrow', '\u20e1': 'overleftrightarrow', '\u030c': 'check', '\u0301': 'acute', '\u0300': 'grave', '\u0306': 'breve', '\u030a': 'mathring'}[chr];
        return command ? `\\${command}{${content}}` : content;
      }
      case 'm:bar': return `\\${setting(node, 'barPr', 'pos') === 'top' ? 'overline' : 'underline'}{${inner(child(node, 'e'))}}`;
      case 'm:groupChr': {
        const chr = setting(node, 'groupChrPr', 'chr') ?? '⏟', content = inner(child(node, 'e')), command = {'⏟': 'underbrace', '⏞': 'overbrace', '→': 'xrightarrow', '←': 'xleftarrow'}[chr];
        return command ? `\\${command}{${content}}` : join([content, mathSignToTex(chr) ?? '']);
      }
      case 'm:phant': return '';
      default: return /Pr$/.test(node.name) || !node.name.startsWith('m:') ? '' : inner(node);
    }
  };
  const base = node => { const tex = inner(child(node, 'e')); return tex === '{}' || /^(?:[A-Za-z]|\d+|[)\]]|\\[A-Za-z]+|\\[A-Za-z]+\{[^{}]*\})$/.test(tex) || /^\\left/.test(tex) ? tex : `{${tex}}`; };
  /** A function's name: one LaTeX knows, or \operatorname. */
  const name = node => { const tex = inner(node), own = /^\\mathrm\{([^{}]*)\}$/.exec(tex)?.[1]; return own ? mathSignToTex(own) ?? `\\operatorname{${own}}` : tex; };
  const rowList = node => (node.name === 'm:m' ? node.children.filter(entry => entry.name === 'm:mr').map(row => row.children.filter(entry => entry.name === 'm:e').map(inner).join(' & ')) : node.children.filter(entry => entry.name === 'm:e').map(entry => inner(entry).replace(/\s*&\s*/g, ' & ').trim()));
  const rowsOf = node => rowList(node).join(' \\\\ ');
  // Lines that start with a mark, as OPF writes cases: `& a & & b` is the two parts `a & b`, without the gap before the second.
  const casesOf = node => {
    const rows = rowList(node);
    if (node.name === 'm:m' || !rows.every(row => /^&/.test(row))) return rows.join(' \\\\ ');
    return rows.map(row => row.replace(/^&\s*/, '').replace(/\s*&\s*&\s*(?:\\quad\s*|\\text\{\u2003+\}\s*)*(\\text\{)?\u2003*/g, ' & $1')).join(' \\\\ ');
  };
  return root ? element(root) : '';
}

/**
 * Take the equations out of an opened package in place: each is one private character of its text again. Returns what each character stands
 * for. An equation OPF cannot say in LaTeX stays, and the importer reads it as before.
 */
export function readMath(entries, decodeText, encodeText) {
  const signs = createSigns();
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(path)) continue;
    const source = decodeText(entries[path]);
    if (!source.includes('m:oMath')) continue;
    let complete = true;
    // One equation: the run it stands for takes the size and color of its first letter.
    const zone = text => text.replace(/<a14:m\b[^>]*>([\s\S]*?)<\/a14:m>/g, (all, body) => {
      const display = /<m:oMathPara\b/.test(body);
      return parts(body).flatMap(node => (node.name === 'm:oMathPara' ? node.children.filter(entry => entry.name === 'm:oMath') : [node])).map(node => {
        const tex = texFromOmml(node);
        if (!tex.trim() || parseMath(tex).issue) { complete = false; return all; }
        const char = signs.sign(`${display ? 'd' : 'i'}${tex}`, {tex, display});
        const first = /<a:rPr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:rPr>)/.exec(body);
        const attributes = (first?.[1] ?? '').replace(/\s(?:i|err)="[^"]*"/g, ''), fill = /<a:solidFill>[\s\S]*?<\/a:solidFill>/.exec(first?.[2] ?? '')?.[0] ?? '';
        const face = /<a:cs\b[^>]*\/>/.exec(first?.[2] ?? '')?.[0].replace('<a:cs', '<a:latin') ?? '';
        return `<a:r><a:rPr${attributes}>${fill}${face}</a:rPr><a:t>${char}</a:t></a:r>`;
      }).join('');
    });
    // The whole object in an mc:AlternateContent (as OPF and PowerPoint write it), or the equation alone in its paragraph.
    let next = source.replace(/<mc:AlternateContent\b[^>]*>\s*<mc:Choice\b[^>]*\bRequires="a14(?: cx1)?"[^>]*>((?:(?!<\/mc:Choice>)[\s\S])*)<\/mc:Choice>\s*(?:<mc:Fallback\b[^>]*?(?:\/>|>(?:(?!<\/mc:Fallback>)[\s\S])*<\/mc:Fallback>))?\s*<\/mc:AlternateContent>/g, (all, choice) => {
      if (!choice.includes('m:oMath')) return all;
      complete = true;
      const read = zone(choice);
      return complete ? /name="OPF /.test(read) && /<m:oMathPara\b/.test(choice) ? read.replace('anchor="ctr"', 'anchor="t"') : read : all;
    });
    // Keynote writes an equation into its paragraph as it is. One that OPF cannot take gets the usual frame, which the importer reports.
    next = next.split(/(<mc:AlternateContent\b[\s\S]*?<\/mc:AlternateContent>)/).map((text, index) => (index % 2 ? text : text.replace(/<a14:m\b[^>]*>[\s\S]*?<\/a14:m>/g, all => {
      complete = true;
      const read = zone(all);
      return complete ? read : `<mc:AlternateContent><mc:Choice Requires="a14">${all}</mc:Choice><mc:Fallback><a:r><a:t>${[...all.matchAll(/<m:t(?:\s[^>]*)?>([^<]*)<\/m:t>/g)].map(match => match[1]).join('')}</a:t></a:r></mc:Fallback></mc:AlternateContent>`;
    }))).join('');
    if (next === source) continue;
    const relationships = path.replace(/([^/]+)$/, '_rels/$1.rels');
    if (entries[relationships]) {
      entries[relationships] = encodeText(decodeText(entries[relationships]).replace(new RegExp(`<Relationship\\b[^>]*\\bId="${RELATIONSHIP}(\\d+)"[^>]*/>`, 'g'), (relationship, index) => {
        if (next.includes(`"${RELATIONSHIP}${index}"`)) return relationship;
        const media = /\bTarget="\.\.\/(media\/opf-math-picture-[\d-]+\.png)"/.exec(relationship)?.[1];
        if (media) delete entries[`ppt/${media}`];
        return '';
      }));
    }
    entries[path] = encodeText(next);
  }
  return signs.equations;
}

/** A value as the format has it while characters still stand for its equations (signMath): such a run is `{ "math": … }` alone. */
export function withoutMathSigns(value) {
  if (Array.isArray(value)) { const next = value.map(withoutMathSigns); return next.some((entry, index) => entry !== value[index]) ? next : value; }
  if (!isRecord(value)) return value;
  if (typeof value.math === 'string' && typeof value.text === 'string' && SIGN.test(value.text)) { const {text: _text, display: _display, ...run} = value; return run; }
  const entries = Object.entries(value).map(([key, entry]) => [key, withoutMathSigns(entry)]);
  return entries.some(([key, entry]) => entry !== value[key]) ? Object.fromEntries(entries) : value;
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
/** The imported deck with its equations: each private character is a run `{ "math": … }`, and a text that is only one is a `math` block. */
export function raiseMath(deck, equations) {
  if (!equations.size) return deck;
  const runs = text => text.split(/([\u{108000}-\u{10fffd}])/u).filter(Boolean).map(part => (equations.has(part) ? {math: equations.get(part).tex} : part));
  const plain = text => text.replace(SIGNS, char => (equations.has(char) ? mathToText(parseMath(equations.get(char).tex).node) : char));
  const raiseRun = run => {
    if (typeof run === 'string') return runs(run);
    if (!isRecord(run) || typeof run.text !== 'string' || !SIGN.test(run.text)) return [raise(run)];
    const {text, math, display: _display, ...style} = run;
    return text.split(/([\u{108000}-\u{10fffd}])/u).filter(Boolean).map(part => {
      if (!equations.has(part)) return {...style, text: part};
      const {color, fontSize} = style;
      return {math: math ?? equations.get(part).tex, ...(color !== undefined ? {color} : {}), ...(fontSize !== undefined ? {fontSize} : {})};
    });
  };
  // Text that takes runs, by the key that holds it; anywhere else an equation is read as words.
  const RICH = new Set(['title', 'subtitle', 'text', 'list', 'rows', 'value', 'caption', 'label', 'description', 'attribution', 'source', 'name', 'heading']);
  const raiseText = (value, key) => (typeof value === 'string' ? SIGN.test(value) ? RICH.has(key) ? runs(value) : plain(value) : value : value);
  // `depth`: how many lists stand between the key and this value. A list in a `list`, and in a row of `rows`, is one text of runs.
  const raise = (value, key, depth = 0) => {
    if (typeof value === 'string') return raiseText(value, key);
    // Lines of a table cell: each entry is a line of its own, so only a line that is one equation can be one.
    if (Array.isArray(value) && key === 'paragraphs') return value.map(entry => {
      const text = typeof entry === 'string' ? entry : entry?.text;
      return typeof text !== 'string' || !SIGN.test(text) ? entry : equations.has(text) ? raiseRun(entry)[0] : typeof entry === 'string' ? plain(entry) : {...entry, text: plain(text)};
    });
    if (Array.isArray(value)) {
      const text = value.some(entry => isRecord(entry) && typeof entry.text === 'string' && SIGN.test(entry.text)) || ((key === 'list' ? depth > 0 : key === 'rows' ? depth > 1 : key !== 'blocks') && RICH.has(key) && value.some(entry => typeof entry === 'string' && SIGN.test(entry)));
      return text ? value.flatMap(raiseRun) : value.map(entry => raise(entry, key, depth + 1));
    }
    if (!isRecord(value)) return value;
    const next = Object.fromEntries(Object.entries(value).map(([name, entry]) => [name, raise(entry, name)]));
    // A block whose text is one equation that stands alone.
    const own = value.text, single = Array.isArray(own) && own.length === 1 ? own[0] : own, char = typeof single === 'string' ? single : single?.text;
    if (typeof char === 'string' && equations.get(char)?.display && (key === 'blocks' || key === 'slides')) {
      const {text: _text, type: _type, ...rest} = next;
      return {...rest, math: (isRecord(single) ? single.math : undefined) ?? equations.get(char).tex};
    }
    return next;
  };
  return {...deck, slides: deck.slides.map(slide => raise(slide, 'slides'))};
}

/** Write the equations into the finished package. `picture(slide, box)` gives the PNG of an equation as the preview draws it, or undefined. */
export async function attachMath(equations, slides, {read, write, add, picture, keynote}) {
  let pictures = false;
  for (const part of slides) {
    const source = read(part);
    if (!SIGN.test(source)) continue;
    const number = /(\d+)\.xml$/.exec(part)[1], ids = new Map(), added = [];
    for (const [index, {name, box}] of pictured(source).entries()) {
      const png = await picture(Number(number) - 1, box);
      if (!png) continue;
      const media = `opf-math-picture-${number}-${index + 1}.png`;
      ids.set(name, `${RELATIONSHIP}${index + 1}`);
      added.push(`<Relationship Id="${ids.get(name)}" Type="${R}/image" Target="../media/${media}"/>`);
      add(`ppt/media/${media}`, png);
    }
    write(part, writeMath(source, equations, ids, keynote));
    if (!added.length) continue;
    pictures = true;
    const relationships = `ppt/slides/_rels/slide${number}.xml.rels`;
    write(relationships, read(relationships).replace('</Relationships>', `${added.join('')}</Relationships>`));
  }
  const types = read('[Content_Types].xml');
  if (pictures && !/<Default\b[^>]*\bExtension="png"/i.test(types)) write('[Content_Types].xml', types.replace(/<Types\b[^>]*>/, open => `${open}<Default Extension="png" ContentType="image/png"/>`));
}
/** For tests: an equation's OMML and the LaTeX that comes back from it. */
export const mathRoundTrip = (tex, display = true) => { const omml = ommlOf(parseMath(tex).node, display, 'lang="en-US"'); return {omml, tex: texFromOmml(parts(omml)[0])}; };
