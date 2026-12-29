// opf#509: equations as drawn: every sign the format takes has an outline, brackets grow, an equation stands on its line, a deck without the
// engine gets words, and the second one-file script (dist/opf-render-math.min.js) gives a page its engine.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {mathBox, mathDraws, mathEngine, parseMath, registerMathEngine} from '@openpresentation/opf/composition';
import {toSvg} from '../dist/index.js';
import {loadFonts} from '../dist/fonts-node.js';
import {loadMath, loadMathFor} from '../dist/math.js';

const deck = {name: 'Math', language: 'en-US', slides: [
  {title: 'Alone', math: '\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'},
  {title: 'In a line', text: ['At a loss of ', {math: 'c = 0.02', color: '#B42318'}, ' a customer stays ', {math: '\\frac{1}{c}'}, ' months.']},
]};
const equations = svg => [...svg.matchAll(/<path aria-label="[^"]+"[^>]*role="img"[^>]*>/g)].map(match => match[0]);

// Without the engine: words, and a diagnostic that says so.
assert.equal(mathEngine(), undefined, 'nothing loads the engine by itself');
const heard = [], plain = toSvg(deck, 2, {onDiagnostic: item => heard.push(item)});
assert.ok(heard.some(item => item.code === 'math-not-loaded'));
assert.match(plain, /0\.02/);

// A deck without an equation does not load it; one with does.
assert.equal(await loadMathFor({slides: [{title: 'x'}]}), false);
assert.equal(mathEngine(), undefined);
const fonts = await loadFonts({pack: 'office', presentation: deck});
assert.ok(mathEngine(), 'loadFonts({presentation}) loads the engine for a deck with an equation');
await loadMath();

const codes = [];
const alone = toSvg(deck, 1, {fonts, onDiagnostic: item => codes.push(item.code)}), line = toSvg(deck, 2, {fonts, onDiagnostic: item => codes.push(item.code)});
assert.ok(!codes.includes('math-not-loaded'));
assert.equal(equations(alone).length, 1);
assert.equal(equations(line).length, 2);
assert.equal(new Set(equations(line).map(path => /fill="([^"]*)"/.exec(path)[1])).size, 2, 'an equation takes its own color, or the color of its text');
assert.ok(!/[\ufffc\u{108000}-\u{10fffd}]/u.test(alone + line), 'no private character is left in the drawing');

// Every sign the format takes is drawn, in every letter style of a word.
const signs = [];
for (let code = 0x21; code < 0x20000; code++) {
  if (code >= 0xd800 && code < 0xe000) continue;
  const char = String.fromCodePoint(code);
  if (mathDraws(char) && !/[\\%$#&_{}~^]/.test(char)) signs.push(char);
}
assert.ok(signs.length > 600, `${signs.length} signs`);
const missing = [];
for (const char of signs) for (const tex of [char, `\\mathbf{${char}}`, `\\text{${char}}`, `\\textbf{${char}}`, `\\textit{${char}}`]) {
  if (/\s/.test(char) || parseMath(tex).issue) continue;
  try { const box = mathBox(tex, false); if (!box.d) missing.push(tex); } catch { missing.push(tex); }
}
assert.deepEqual(missing.filter(tex => !/[\u2061-\u2064\u200b]/.test(tex)), [], 'signs without an outline');

// Brackets grow with what they hold, and every outline is closed (LibreOffice fills only closed ones).
const height = tex => { const box = mathBox(tex, true); return box.ascent + box.descent; };
assert.ok(height('\\left( \\frac{\\frac{a}{b}}{\\frac{c}{d}} \\right)') > 2 * height('\\left( a \\right)'));
assert.ok(height('\\begin{bmatrix} a \\\\ b \\\\ c \\end{bmatrix}') > 2.5 * height('[a]'));
for (const tex of ['x', '\\sqrt{x}', '\\begin{pmatrix} a \\\\ b \\end{pmatrix}']) { const {d} = mathBox(tex, true); assert.equal((d.match(/M/g) ?? []).length, (d.match(/Z/g) ?? []).length, tex); }

// The second one-file script: a classic script, ASCII, that registers the same engine.
const source = await readFile(new URL('../dist/opf-render-math.min.js', import.meta.url), 'utf8');
assert.ok(source.length < 800_000, `opf-render-math.min.js is ${source.length} bytes`);
assert.ok(!/[^\x00-\x7f]/.test(source));
const reference = mathBox('\\frac{1}{c}', true), engine = mathEngine();
registerMathEngine(undefined);
assert.equal(mathBox('\\frac{1}{d}', true).d, undefined);
const page = vm.createContext({TextDecoder, TextEncoder, atob, console}, {codeGeneration: {strings: false, wasm: false}});
vm.runInContext(source, page, {filename: 'opf-render-math.min.js'});
const other = vm.runInContext('globalThis[Symbol.for("openpresentation.math-engine")]', page);
assert.ok(other, 'the script gives the page its engine');
registerMathEngine(other);
const again = mathBox('\\frac{1}{c} ', true);
assert.deepEqual([again.d, again.width], [reference.d, reference.width]);
registerMathEngine(engine);
console.log(`Equations: ${signs.length} signs drawn in five styles, growing brackets, colors, words without the engine, and the one-file script.`);
