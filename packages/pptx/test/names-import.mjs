// opf#1480: a deck saved by a program that drops every tag part but keeps the shape names (Keynote) comes back as blocks.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {fromPptx, toPptx} from '../dist/index.js';

/** What Keynote's PowerPoint export removes: every tag part, its relationship, its content type and the links to it. */
function withoutTags(bytes, edit = xml => xml) {
  const kept = Object.entries(unzipSync(bytes)).filter(([path]) => !path.startsWith('ppt/tags/')).map(([path, data]) => {
    if (!/\.(?:xml|rels)$/.test(path)) return [path, data];
    const xml = strFromU8(data).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*relationships\/tags"[^>]*\/>/g, '').replace(/<Override [^>]*\/ppt\/tags\/[^>]*\/>/g, '');
    return [path, strToU8(/^ppt\/slides\/slide\d+\.xml$/.test(path) ? edit(xml) : xml)];
  });
  return zipSync(Object.fromEntries(kept));
}
const read = async (slides, edit, options) => {
  const findings = [], deck = await fromPptx(withoutTags(await toPptx({slides}, options), edit), {onDiagnostic: finding => findings.push(finding)});
  return {slides: deck.slides, findings};
};
/**
 * The slide text as Keynote 16.0 saves it (measured 2026-12-28): no alt text, sizes in whole points, a run's look as the paragraph's
 * default run properties with a bare run below it, and a first-level bullet in the shape's list style.
 */
function savedByKeynote(xml) {
  return xml.replace(/<p:(sp|cxnSp|graphicFrame)>[\s\S]*?<\/p:\1>/g, shape => {
    const text = shape.replace(/ descr="[^"]*"/g, '').replace(/<a:p>[\s\S]*?<\/a:p>/g, paragraph => {
      const run = /<a:rPr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:rPr>)/.exec(paragraph);
      if (!run) return paragraph;
      const look = `<a:defRPr${run[1].replace(/sz="(\d+)"/, (_, size) => `sz="${Math.floor(size / 100) * 100}"`)}>${run[2] ?? ''}</a:defRPr>`;
      const bare = paragraph.replace(/<a:rPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:rPr>)/g, '<a:rPr/>').replace(/<a:endParaRPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:endParaRPr>)/g, '');
      return bare.includes('<a:pPr') ? bare.replace(/<a:pPr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:pPr>)/, (_, attributes, inner) => `<a:pPr${attributes}>${inner ?? ''}${look}</a:pPr>`)
        : bare.replace('<a:p>', `<a:p><a:pPr>${look}</a:pPr>`);
    });
    const bullet = /<a:pPr\b([^>]*)>([\s\S]*?)<\/a:pPr>/.exec(text);
    if (!bullet?.[0].includes('<a:buChar') || bullet[1].includes('lvl=')) return text;
    return text.replace(bullet[0], '<a:pPr/>').replace(/<a:lstStyle\s*\/>/, () => `<a:lstStyle><a:lvl1pPr${bullet[1]}>${bullet[2]}</a:lvl1pPr></a:lstStyle>`);
  });
}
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

// The same decks as Keynote really saves them. A run's own look is the paragraph's there, so the marked word is left out.
const kept = blocks.slice(0, -1), saved = await read(kept.map(own => ({title, subtitle: 'For the board', blocks: own})), savedByKeynote);
for (const [index, own] of kept.entries()) {
  assert.equal(saved.slides[index].title, title);
  assert.equal(saved.slides[index].subtitle, 'For the board');
  assert.deepEqual(content(saved.slides[index]), own, `slide ${index + 1} comes back from Keynote as its block`);
}

// A drawing per entry says which lines belong together, also where no bullet does.
const cycle = await read([{title: 'How a round runs', layout: 'cycle', list: ['Plan the round', 'Run the pilot', 'Measure the result', 'Adjust the plan']}]);
assert.deepEqual(content(cycle.slides[0]), [{list: ['Plan the round', 'Run the pilot', 'Measure the result', 'Adjust the plan']}]);

// The numbers and connectors beside a list in two columns are drawings in both columns.
const entries = ['Welcome', 'The problem', 'Pilot design', 'Evidence', 'Costs', 'Options', 'Decision'];
const agenda = await read([{title: 'Agenda', layout: 'agenda', blocks: [{list: entries}]}], xml => {
  assert.match(xml, /name="OPF steps slides\.0\.\S+ part 1 badge 0"/);
  return xml;
}, {catalogs: [gallery]});
assert.equal(content(agenda.slides[0]).length, 1);
assert.deepEqual(content(agenda.slides[0])[0].list, entries);
assert.equal(agenda.slides[0].shapes, undefined);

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
