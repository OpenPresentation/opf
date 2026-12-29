// opf#509: `math`: the LaTeX OPF reads, its errors, and equations in Markdown, Marp, Slidev and in lines of text. No engine is loaded here, so
// sizes are estimates; packages/render/test/math.mjs draws them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fromMarkdown, toMarkdown, validate } from '../dist/index.js';
import { composeSlide, hasMath, isMathSign, mathDraws, mathToMathML, mathToText, parseMath } from '../dist/composition.js';
import { fromMarp } from '../dist/marp.js';

const words = (tex) => mathToText(parseMath(tex).node);
const xml = (tex) => mathToMathML(parseMath(tex).node);
const problems = (slide) => validate({ slides: [{ title: 'T', ...slide }] }).findings.filter((finding) => finding.ruleId === 'opf/math-invalid');

test('LaTeX is read, and every equation has words', () => {
	for (const tex of ['c = \\frac{1}{50}', '\\sqrt[3]{x^2 + y_i^2}', '\\sum_{i=1}^{n} i', '\\left( \\frac{a}{b} \\right)', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', '\\begin{cases} 1 & \\text{if } x > 0 \\\\ 0 & \\text{otherwise} \\end{cases}', '\\hat{x} \\ne \\overline{ab}', '\\underbrace{a + b}_{n}', "f'(x)", '\\mathbb{R}', 'a \\not= b', '\\binom{n}{k}', '\\xrightarrow{f}', '\\operatorname{rank} A', '\\big( x \\Big)', 'x \\, y \\quad z']) {
		const parsed = parseMath(tex);
		assert.equal(parsed.issue, undefined, tex);
		assert.ok(words(tex).trim(), tex);
		assert.match(mathToMathML(parsed.node), /^<math\b[\s\S]*<\/math>$/);
	}
	assert.match(xml('\\frac{1}{2}'), /<mfrac>/);
	assert.match(words('c = \\frac{1}{50}'), /1\/50/);
});

test('what OPF cannot draw is an error at its place, with the name that was meant', () => {
	const [wrong] = problems({ math: 'x + \\fraq{1}{2}' });
	assert.equal(wrong.severity, 'error');
	assert.equal(wrong.path, '/slides/0/math');
	assert.match(wrong.message, /\\fraq/);
	assert.match(wrong.message, /Did you mean \\frac\?/);
	assert.match(wrong.message, /character 5/);
	assert.equal(problems({ text: ['a ', { math: '{x' }] })[0].path, '/slides/0/text/1/math');
	assert.equal(problems({ table: { columns: ['A'], rows: [[[{ math: '\\nope' }]]] } }).length, 1);
	for (const tex of ['', '  ', '}', '\\frac{1}', '\\left( x', '\\begin{pmatrix} a', '\\begin{nope} a \\end{nope}', 'x^2^3', '漢', '\\text{漢}', '\\href{https://a.b}{x}', '\\def\\a{b}']) assert.ok(parseMath(tex).issue, JSON.stringify(tex));
	assert.deepEqual(problems({ math: 'x = 1' }), []);
	assert.ok(mathDraws('x') && mathDraws('я') && mathDraws('≤') && !mathDraws('漢'));
});

test('an equation takes its place in the line and alone', () => {
	const inline = { slides: [{ title: 'T', text: ['At a loss of ', { math: 'c = 0.02' }, ' a month.'] }] }, alone = { slides: [{ title: 'T', math: 'x^2' }] };
	assert.ok(hasMath(inline) && hasMath(alone) && !hasMath({ slides: [{ title: 'T', text: '$x$' }] }));
	const text = JSON.stringify(composeSlide(inline.slides[0], { presentation: inline }));
	assert.ok(isMathSign(text), 'one sign stands for the equation in the composed text');
	assert.deepEqual(inline.slides[0].text[1], { math: 'c = 0.02' }, 'the deck itself is not changed');
});

test('Markdown: $…$ and $$…$$, and a price stays a price', () => {
	const read = (body) => { const { presentation, valid } = fromMarkdown(`# A\n\n${body}`); assert.equal(valid, true, body); return presentation; };
	const slide = (body) => read(body).slides[0];
	assert.deepEqual(slide('At $c = 0.02$ a month').text, ['At ', { math: 'c = 0.02' }, ' a month']);
	assert.equal(slide('$$\nx^2\n$$').math, 'x^2');
	assert.equal(slide('It costs $5 and $6 today.').text, 'It costs $5 and $6 today.');
	assert.equal(slide('\\$x\\$ is text').text, '$x$ is text');
	assert.deepEqual(slide('At [$c$]{color=accent2 size=20} now').text, ['At ', { math: 'c', color: 'accent2', fontSize: 20 }, ' now']);
	assert.deepEqual(slide('- a $x$\n- b').list, [['a ', { math: 'x' }], 'b']);
	for (const body of ['At $c = 0.02$ a month', '$$\nx^2\n$$', 'It costs $5 and $6 today.', '\\$x\\$ is text', '| a | b |\n| --- | --- |\n| $x$ | $5 |', '- a $\\frac{1}{2}$\n- b', '**$x$** [$c$]{color=accent2 size=20}']) {
		const deck = read(body), { markdown, report } = toMarkdown(deck);
		assert.ok(report.lossless, body);
		assert.deepEqual(fromMarkdown(markdown).presentation.slides, deck.slides, body);
	}
});

test('a Marp deck written by hand', () => {
	const { presentation, valid } = fromMarp('---\nmarp: true\n---\n\n# Rate\n\nAt $c = 0.02$ a month it costs $5.\n');
	assert.equal(valid, true);
	assert.deepEqual(presentation.slides[0].text ?? presentation.slides[0].subtitle, ['At ', { math: 'c = 0.02' }, ' a month it costs $5.']);
});
