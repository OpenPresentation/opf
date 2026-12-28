// opf#1480: a deck saved by a program that drops every tag part but keeps the shape names (Keynote) comes back as blocks.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

/** What Keynote's PowerPoint export removes: every tag part, its relationship, its content type and the links to it. */
function withoutTags(bytes, edit = xml => xml) {
  const kept = Object.entries(unzipSync(bytes)).filter(([path]) => !path.startsWith('ppt/tags/')).map(([path, data]) => {
    if (!/\.(?:xml|rels)$/.test(path)) return [path, data];
    const xml = strFromU8(data).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*relationships\/tags"[^>]*\/>/g, '').replace(/<Override [^>]*\/ppt\/tags\/[^>]*\/>/g, '');
    return [path, strToU8(path === 'ppt/slides/slide1.xml' ? edit(xml) : xml)];
  });
  return zipSync(Object.fromEntries(kept));
}
const read = async (slides, edit) => {
  const findings = [], deck = await fromPptx(withoutTags(await toPptx({slides}), edit), {onDiagnostic: finding => findings.push(finding)});
  return {slides: deck.slides, findings};
};
const content = slide => (slide.blocks ?? [slide]).map(({region: _region, type: _type, ...block}) => block);
const sentence = 'A paragraph of body text that is long enough to wrap over a couple of lines on this slide, so that there are several boxes to join together again.';

const blocks = [
  [{metric: {value: '42%', label: 'Fewer stops', description: "Against last year's average for the same month", delta: '-12%'}}],
  [{code: {language: 'sh', source: 'npm install @openpresentation/cli\n\n  opf convert deck.opf.json deck.pptx'}}],
  [{quote: {text: 'It just works. We never look back, and nobody asks for the old way any more.', attribution: 'Ada Lind', role: 'Head of operations', source: 'Interview'}}],
  [{timeline: {name: 'Rollout', events: [{when: 'Jan', what: 'Start', description: 'Kick off with the whole team'}, {when: 'Mar', what: 'Pilot', status: 'current'}, {when: 'Jun', what: 'Rollout', status: 'planned'}]}}],
  [{list: [{text: 'One', description: 'A first thing to do'}, 'Two', {text: 'Below two', level: 1}, sentence]}],
  [{text: sentence}],
  [{text: 'We return in ninety days.\nAsk for the report.\nEveryone gets a copy.'}],
  [{text: ['Now with a ', {text: 'bold word', bold: true, color: 'accent1'}, ' in it']}]
];
// The bold word has the accent color the export drew it in: without the tags the file does not say that the export chose it.
const title = 'Quarterly review: what the pilot changed for the teams that took part in it';
const {slides, findings} = await read(blocks.map(own => ({title, subtitle: 'For the board', blocks: own})));
for (const [index, own] of blocks.entries()) {
  assert.equal(slides[index].title, title, `slide ${index + 1} keeps one title`);
  assert.equal(slides[index].subtitle, 'For the board');
  assert.deepEqual(content(slides[index]), own, `slide ${index + 1} comes back as its block`);
  assert.equal(slides[index].shapes, undefined);
}
assert.equal(findings.filter(finding => finding.code === 'structure-from-names').length, blocks.length);
assert.match(findings.find(finding => finding.code === 'structure-from-names').message, /1 title, 1 subtitle, 1 metric came back from the names/);

// A drawing per entry says which lines belong together, also where no bullet does.
const cycle = await read([{title: 'How a round runs', layout: 'cycle', list: ['Plan the round', 'Run the pilot', 'Measure the result', 'Adjust the plan']}]);
assert.deepEqual(content(cycle.slides[0]), [{list: ['Plan the round', 'Run the pilot', 'Measure the result', 'Adjust the plan']}]);

// A look the author gave a whole text stays: an accent color, and bold in body text. The ink of the theme is no such look.
const looks = await read([{title: 'Looks', blocks: [{text: [{text: 'All of this is marked', color: 'accent2', bold: true}]}, {text: 'Plain words'}]}]);
const [marked, plain] = looks.slides[0].blocks;
assert.equal(marked.text.length, 1);
assert.equal(marked.text[0].bold, true);
assert.equal(marked.text[0].color, 'accent2');
assert.equal(plain.text, 'Plain words');

// The text of the file wins over what the export wrote, and a group with a missing line is no block.
const edited = await read([{title: 'Edited', metric: {value: '42%', label: 'Fewer stops'}}], xml => xml.replace('>42%<', '>45%<'));
assert.deepEqual(content(edited.slides[0]), [{metric: {value: '45%', label: 'Fewer stops'}}]);
const damaged = await read([{title: 'Damaged', metric: {value: '42%', label: 'Fewer stops'}}], xml => xml.replace(/OPF metric (\d+) value line 1/, 'Text 7'));
assert.equal(damaged.slides[0].title, 'Damaged');
assert.ok(content(damaged.slides[0]).every(block => block.metric === undefined));
assert.match(JSON.stringify(damaged.slides[0]), /42%/);
// A file Keynote 15.1.1 saved: its boxes are as wide as their text, and size and bullet stand in the box's list style.
const keynote = await fromPptx(await readFile(new URL('./fixtures/keynote-noop/keynote-15.1.1-noop.pptx', import.meta.url)));
assert.deepEqual(content(keynote.slides[1]), [{text: 'KN_ORIGINAL_PARAGRAPH. Keep this second sentence.\nA second authored paragraph.'}]);
assert.deepEqual(content(keynote.slides[3]), [{list: ['KN_ORIGINAL_LIST', {text: 'Parent item', description: 'Description remains attached.'}, {text: 'Nested child', level: 1}, 'Final item']}]);
assert.deepEqual(content(keynote.slides[6]), [{text: 'Left-column story remains visible.'}, {metric: {value: '24', label: 'teams in the pilot'}}]);
console.log('Blocks come back from shape names when a file lost its tags.');
