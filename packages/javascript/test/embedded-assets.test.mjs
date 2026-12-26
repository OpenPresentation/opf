// OPF 0.39: embedded files belong in `assets`, once, and `assets` is the last key of a document.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EMBEDDED_DATA_LIMIT, applyPatch, embed, embeddedData, fix, format, fromMarkdown, keepAssetsLast, merge, moveToAssetsPatch, readableDocument, toMarkdown, validate } from '../dist/index.js';
import { toYaml } from '../dist/yaml.js';
import { locate, pathAt, scanMarkdown } from '../dist/source.js';

const picture = (letter, length = 2000) => `data:image/png;base64,${letter.repeat(length)}`;
const deck = () => ({
	name: 'Deck',
	slides: [
		{ title: 'A', image: { src: picture('A'), alt: 'The team at work in Berlin' } },
		{ title: 'B', image: { src: picture('A'), alt: 'Again' }, design: { background: picture('B') } },
		{ title: 'C', blocks: [{ image: { src: './small.png', alt: 'Link' } }, { text: `Text: ${picture('T')}` }] },
	],
	datasets: { d: { columns: ['a'], rows: [['x']] } },
});
const rules = (document) => validate(document, { only: ['references'] }).findings.filter((finding) => /embedded-data-inline|assets-not-last/.test(finding.ruleId));

test('embedded data moves to assets once, named after its description or its use, and stays where it is short, linked or text', () => {
	const input = deck(), before = JSON.stringify(input);
	const tidy = readableDocument(input);
	assert.equal(JSON.stringify(input), before, 'the input is not changed');
	assert.deepEqual(Object.keys(tidy), ['name', 'slides', 'datasets', 'assets']);
	assert.deepEqual(tidy.assets, { 'team-work-berlin': { src: picture('A') }, background: { src: picture('B') } });
	assert.deepEqual([tidy.slides[0].image, tidy.slides[1].image.src, tidy.slides[1].design.background], [{ src: 'asset:team-work-berlin', alt: 'The team at work in Berlin' }, 'asset:team-work-berlin', 'asset:background']);
	assert.deepEqual(tidy.slides[2], input.slides[2]);
	assert.deepEqual(moveToAssetsPatch(tidy), []);
	assert.equal(readableDocument(tidy), tidy);
	assert.ok(JSON.stringify(moveToAssetsPatch(input)).length < 1000, 'the patch copies the data, it does not repeat it');
	const edge = (length) => embeddedData({ slides: [{ title: 'x', image: `data:,${'x'.repeat(length - 6)}` }] }).length;
	assert.deepEqual([edge(EMBEDDED_DATA_LIMIT), edge(EMBEDDED_DATA_LIMIT + 1)], [0, 1]);
});

test('a file the registry holds is reused, a taken name gets a number, and keepOrder leaves assets in place', () => {
	const document = { assets: { mark: { src: picture('M') }, team: './team.png' }, slides: [{ title: 'x', blocks: [{ image: { src: picture('M'), alt: 'Mark' } }, { image: { src: picture('N'), alt: 'Team' } }, { image: picture('O') }] }] };
	const moved = applyPatch(document, moveToAssetsPatch(document));
	assert.deepEqual(Object.keys(moved), ['slides', 'assets']);
	assert.deepEqual(moved.slides[0].blocks.map(({ image }) => image.src ?? image), ['asset:mark', 'asset:team-2', 'asset:picture-1']);
	assert.deepEqual(Object.keys(applyPatch(document, moveToAssetsPatch(document, { keepOrder: true }))), ['assets', 'slides']);
	assert.deepEqual(moveToAssetsPatch(document, { only: ['/slides/0/blocks/2/image'] }).filter(({ op }) => op === 'replace').length, 1);
});

test('data in registries, records and extensions is left alone, and deep extensions never exhaust the stack', () => {
	let deep = { src: picture('D') };
	for (let level = 0; level < 20000; level++) deep = { next: deep };
	assert.deepEqual(embeddedData({ slides: [{ title: 'x', extensions: deep }], extensions: { a: picture('E') }, icons: { i: `data:image/svg+xml;base64,${'S'.repeat(3000)}` }, assets: { a: picture('A') } }), []);
});

test('validate reports both, one finding for all files, and fix corrects them without a change to the drawing', () => {
	const input = { assets: { logo: './logo.png' }, ...deck() };
	const found = rules(input);
	assert.deepEqual(found.map(({ ruleId, severity, path }) => [ruleId, severity, path]).sort(), [['opf/assets-not-last', 'info', '/assets'], ['opf/embedded-data-inline', 'warning', '/slides/0/image/src']]);
	const fixed = fix(input);
	assert.equal(fixed.stopped, 'stable');
	assert.ok(fixed.applied.every((entry) => entry.changesDrawing === false));
	assert.deepEqual(rules(fixed.document), []);
	assert.equal(Object.keys(fixed.document).at(-1), 'assets');
	const order = fix({ assets: { logo: './logo.png' }, slides: [{ title: 'x', image: { src: 'asset:logo', alt: 'Logo' } }] });
	assert.deepEqual([order.stopped, order.applied.map((entry) => entry.fix), Object.keys(order.document)], ['stable', ['assets-last'], ['slides', 'assets']]);
	assert.deepEqual(rules({ slides: [{ title: 'x' }] }), []);
});

test('a missing asset is found in the design of a slide, also in a background written as a string', () => {
	for (const background of ['asset:nope', { type: 'image', src: 'asset:nope' }]) {
		const findings = validate({ slides: [{ title: 'x', design: { background } }] }, { only: ['references'] }).findings;
		assert.deepEqual(findings.map((finding) => finding.ruleId), ['opf/asset-reference'], JSON.stringify(background));
	}
});

test('assets stay last behind a key that format, a patch, a merge, embed or YAML writes', () => {
	const last = (document) => Object.keys(document).at(-1);
	assert.equal(last(JSON.parse(format({ custom: 1, assets: {}, extensions: {}, slides: [] }))), 'assets');
	assert.equal(last(applyPatch({ slides: [], assets: {} }, [{ op: 'add', path: '/name', value: 'x' }])), 'assets');
	assert.equal(last(applyPatch({ assets: {}, slides: [] }, [{ op: 'add', path: '/name', value: 'x' }])), 'name', 'the author’s order is kept');
	const base = { slides: [{ id: 'a', title: 'x' }], assets: { a: './a.png' } };
	assert.equal(last(merge(base, base, { ...base, name: 'New' }).merged), 'assets');
	assert.equal(last(embed({ design: { theme: 'studio' }, ...base }).document), 'assets');
	assert.match(toYaml({ assets: { a: './a.png' }, slides: [{ title: 'x', image: 'asset:a' }] }).yaml, /^slides:[\s\S]*\nassets:\n {2}a: \.\/a\.png\n$/);
	assert.equal(keepAssetsLast({ slides: [] }, { assets: {}, slides: [] }).slides.length, 0);
});

test('Markdown writes the assets after the last slide and reads them back', () => {
	const document = { name: 'N', slides: [{ title: 'A', image: 'asset:a', notes: 'Say hi' }, { title: 'B', text: 'x', notes: 'Bye' }], assets: { a: { src: picture('A'), alt: '``` tick' }, 'b-c': './x.png' } };
	const { markdown, report } = toMarkdown(document);
	assert.deepEqual([report.lossless, report.native], [true, true]);
	assert.ok(markdown.indexOf('data:') > markdown.indexOf('Bye'));
	const back = fromMarkdown(markdown);
	assert.equal(back.valid, true);
	assert.equal(JSON.stringify(back.presentation), JSON.stringify(document));
	assert.equal(toMarkdown(back.presentation).markdown, markdown);
	const scan = scanMarkdown(markdown);
	assert.deepEqual([scan.slides.length, scan.separators.length, scan.fences.map(({ kind, slide }) => [kind, slide])], [2, 2, [['opf-assets', -1]]]);
	const at = (path) => { const range = locate(markdown, 'markdown', path); return markdown.slice(range.offset, range.offset + range.length); };
	assert.equal(at('/assets/b-c'), './x.png');
	assert.equal(at('/assets/a/src'), picture('A'));
	assert.deepEqual(pathAt(markdown, 'markdown', markdown.indexOf('./x.png') + 1).path, ['assets', 'b-c']);
});

test('the opf-assets block: outlines, front matter, mistakes, and the words of code and notes', () => {
	const read = (text) => { const { presentation, findings } = fromMarkdown(text, { validate: false }); return [presentation.slides.length, presentation.assets, findings.map((finding) => finding.ruleId)]; };
	assert.deepEqual(read('# A\n\n# B\n\n```opf-assets\na: ./x.png\n```\n'), [2, { a: './x.png' }, []]);
	assert.deepEqual(read('# A\n\n# B\n\n---\n\n```opf-assets\na: ./x.png\n```\n'), [2, { a: './x.png' }, []]);
	assert.deepEqual(read('---\nassets:\n  a: ./x.png\n---\n\n# A\n'), [1, { a: './x.png' }, []]);
	assert.deepEqual(read('# A\n\n---\n\n```opf-assets\n- x\n```\n')[2], ['markdown/opf-assets-not-mapping']);
	assert.deepEqual(read('# A\n\n---\n\n```opf-assets\na: ./x.png\n')[2], ['markdown/fence-unterminated']);
	assert.deepEqual(read('---\nassets: { a: ./x.png }\n---\n# A\n\n---\n\n```opf-assets\nb: ./y.png\n```\n').slice(1), [{ a: './x.png' }, ['markdown/opf-assets-duplicate']]);
	assert.deepEqual(read('# A\n\n````md\n```opf-assets\na: b\n```\n````\n')[1], undefined);
	const code = { slides: [{ title: 'x', code: { source: 'a: b', language: 'opf-assets' } }] };
	assert.deepEqual(fromMarkdown(toMarkdown(code).markdown).presentation, code);
});

test('the feature tour keeps its assets last and its slides free of embedded data', () => {
	const document = JSON.parse(readFileSync(new URL('../../../examples/technical/full-feature-tour.opf.json', import.meta.url), 'utf8'));
	assert.deepEqual(rules(document), []);
});
