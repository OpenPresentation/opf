// DD-27: the rhythm findings (opf/background-monotony, opf/title-monotony, opf/many-words). Each rule fires on its fixture
// (test/fixtures/dd-27/), keeps its guards, and stays info, so no example deck stops validating.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { validate } from '../dist/index.js';
import { describeFinding, explain } from '../dist/source.js';

const RULES = ['background-monotony', 'title-monotony', 'many-words'];
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/dd-27/${name}.opf.json`, import.meta.url), 'utf8'));
const deck = (slides, extra = {}) => ({ name: 'Rhythm findings', language: 'en-US', ...extra, slides });
const findings = (document, rule) => validate(document, { catalogs: [gallery], only: [rule] }).findings;
const plain = (title) => ({ title, items: [`${title} ran on schedule`, 'Two crews shared the work'] });
const TOPICS = ['Planting', 'Pruning', 'Watering', 'Pests', 'Harvest', 'Volunteers', 'Grants', 'Next season', 'Tools', 'Signage'];

test('opf/background-monotony: eight or more slides on one ground; a role slide, a picture or a tint breaks the run', () => {
	const [run, ...rest] = findings(fixture('background-monotony'), 'opf/background-monotony');
	assert.equal(rest.length, 0);
	assert.equal(run.severity, 'info');
	assert.equal(run.category, 'layout');
	assert.equal(run.path, '/slides/1');
	assert.deepEqual([run.measured.first, run.measured.last, run.measured.slides], [2, 10, 9]);
	assert.match(run.help, /section|statement/);
	assert.match(run.help, /dark1/);
	// Seven in a row is a rhythm, not a run.
	assert.deepEqual(findings(deck(TOPICS.slice(0, 7).map(plain)), 'opf/background-monotony'), []);
	// A section slide (the accent variant of its layout record) in the middle splits the run in two short ones.
	const split = deck([...TOPICS.slice(0, 5).map(plain), { title: 'Part two', layout: 'section' }, ...TOPICS.slice(5, 9).map(plain)]);
	assert.deepEqual(findings(split, 'opf/background-monotony'), []);
	// A dark variant on one slide, or a background picture, is another ground.
	const dark = TOPICS.slice(0, 9).map(plain);
	dark[4] = { ...dark[4], design: { variant: 'dark1' } };
	assert.deepEqual(findings(deck(dark), 'opf/background-monotony'), []);
	const photo = TOPICS.slice(0, 9).map(plain);
	photo[4] = { title: 'The orchard in May', design: { background: { type: 'image', src: 'https://example.com/orchard.jpg', appearance: 'dark' } } };
	assert.deepEqual(findings(deck(photo), 'opf/background-monotony'), []);
	// So is a picture block that covers half the slide or more.
	const picture = TOPICS.slice(0, 9).map(plain);
	picture[4] = { title: 'The orchard in May', layout: 'image', image: { src: 'https://example.com/orchard.jpg', alt: 'Rows of young apple trees' } };
	assert.deepEqual(findings(deck(picture), 'opf/background-monotony'), []);
	// A near tone (a solid within the delta-E threshold) continues the run; a hidden slide neither counts nor breaks it.
	const near = TOPICS.slice(0, 9).map(plain);
	near[2] = { ...near[2], design: { background: { type: 'solid', color: '#F4F1EB' } } };
	near[4] = { ...near[4], hidden: true, design: { variant: 'dark1' } };
	const [kept] = findings(deck(near), 'opf/background-monotony');
	assert.equal(kept?.measured.slides, 8);
	assert.ok(kept.measured.deltaE > 0 && kept.measured.deltaE <= 5);
});

test('opf/title-monotony: one title place on more than half of six or more content slides; role slides and second treatments do not count', () => {
	const [box, ...rest] = findings(fixture('title-monotony'), 'opf/title-monotony');
	assert.equal(rest.length, 0);
	assert.equal(box.severity, 'info');
	assert.equal(box.path, '/slides/1/title');
	assert.deepEqual([box.measured.slides, box.measured.contentSlides, box.measured.share], [7, 7, 1]);
	assert.match(box.help, /list-beside/);
	// Five content slides are too few to judge, whatever the cover, section and closing slides add.
	const few = deck([{ title: 'Review', layout: 'cover' }, ...TOPICS.slice(0, 5).map((title) => ({ ...plain(title), layout: 'list' })), { title: 'Part two', layout: 'section' }, { title: 'Thanks', layout: 'closing' }]);
	assert.deepEqual(findings(few, 'opf/title-monotony'), []);
	// Half the content slides on a second treatment that moves the title: no box holds more than half.
	const varied = deck(TOPICS.slice(0, 8).map((title, index) => ({ ...plain(title), layout: index % 2 ? 'list-beside' : 'list' })));
	assert.deepEqual(findings(varied, 'opf/title-monotony'), []);
	// Statements and quotes are not content slides: they neither hold the box nor dilute the share.
	const statements = deck([...TOPICS.slice(0, 6).map((title) => ({ ...plain(title), layout: 'list' })), ...['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'].map((title) => ({ title, layout: 'statement', text: 'The orchard fed four schools this year.' }))]);
	const [share] = findings(statements, 'opf/title-monotony');
	assert.equal(share?.measured.contentSlides, 6);
});

test('opf/many-words: more than 40 visible words on a slide; the speaker notes are not counted', () => {
	const [dense, ...rest] = findings(fixture('many-words'), 'opf/many-words');
	assert.equal(rest.length, 0);
	assert.equal(dense.severity, 'info');
	assert.equal(dense.category, 'content');
	assert.equal(dense.path, '/slides/0');
	assert.equal(dense.slide, 0);
	assert.equal(dense.measured.maximumWords, 40);
	assert.ok(dense.measured.words > 40);
	assert.match(dense.help, /speaker notes/);
	// Exactly 40 words is fine; 41 is not. A hyphenated word and a number are one word each; a dash or a bullet is none.
	const words = (count) => Array.from({ length: count }, (_, index) => (index % 5 === 0 ? 'self-serve' : index % 7 === 0 ? '2026' : 'apple')).join(' ');
	assert.deepEqual(findings(deck([{ title: words(4), text: `${words(36)} - •` }]), 'opf/many-words'), []);
	assert.equal(findings(deck([{ title: words(4), text: words(37) }]), 'opf/many-words')[0]?.measured.words, 41);
	// Lists, table cells and every heading count; a hidden slide is not presented.
	const table = { columns: ['Tree', 'Rows', 'Yield'], rows: Array.from({ length: 13 }, (_, index) => [`Tree ${index}`, String(index), 'High']) };
	assert.equal(findings(deck([{ title: 'Yield by tree', table }]), 'opf/many-words')[0]?.measured.words, 3 + 3 + 13 * 4);
	assert.deepEqual(findings(deck([{ title: 'Spare', text: words(60), hidden: true }]), 'opf/many-words'), []);
	// Unspaced scripts are counted by the word segmenter, not as one long token.
	const japanese = '果樹園は今年四つの学校に果物を届けました。'.repeat(6);
	assert.ok(findings(deck([{ title: '収穫', text: japanese }], { language: 'ja-JP' }), 'opf/many-words')[0]?.measured.words > 40);
});

test('the rhythm findings read in plain words and explain their fix with the role layouts', () => {
	const cases = [
		['background-monotony', fixture('background-monotony'), /^Slides 2 to 10 \(9 in a row\) are drawn on one background tone/],
		['title-monotony', fixture('title-monotony'), /^The title sits in the same place on 7 of 7 content slides \(100%\)/],
		['many-words', fixture('many-words'), /^Slide 1 carries \d+ words, more than 40/],
	];
	for (const [rule, document, message] of cases) {
		const [finding] = findings(document, `opf/${rule}`);
		const text = describeFinding(finding, { document });
		assert.match(text.message, message, rule);
		assert.match(text.next, /^[a-z].*\.$/, rule);
		const explained = explain(`opf/${rule}`);
		assert.ok(explained, rule);
		assert.match(JSON.stringify(explained), /statement|section|list-beside/, rule);
	}
});

test('the explain examples: the problem side fires and the fixed side does not', () => {
	const asDeck = (side) => {
		const value = JSON.parse(side);
		return Array.isArray(value.slides) ? deck(value.slides) : deck([value]);
	};
	for (const rule of RULES) {
		const { example } = explain(`opf/${rule}`);
		assert.ok(findings(asDeck(example.problem), `opf/${rule}`).length > 0, `${rule}: problem`);
		assert.deepEqual(findings(asDeck(example.fixed), `opf/${rule}`), [], `${rule}: fixed`);
	}
});

test('info only: every example, showcase and technical deck still validates, and the showcase has no background-monotony run', () => {
	const root = new URL('../../../examples/', import.meta.url);
	const walk = (url) => readdirSync(url, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(new URL(`${entry.name}/`, url)) : entry.name.endsWith('.opf.json') ? [new URL(entry.name, url)] : []));
	for (const file of walk(root)) {
		const report = validate(JSON.parse(readFileSync(file, 'utf8')), { catalogs: [gallery], only: RULES });
		assert.equal(report.valid, true, file.pathname);
		for (const finding of report.findings) assert.equal(finding.severity, 'info', file.pathname);
		if (file.pathname.includes('/showcase/')) assert.deepEqual(report.findings.filter((finding) => finding.ruleId === 'opf/background-monotony'), [], file.pathname);
	}
});
