// P07 to P10 (slide-design WI-6): the editorial examples of pillars, process, team and FAQ give each entry a label and a
// description as two roles of one list entry (`items: [{ text, description }]`) instead of one string with typed newlines
// or a typed "1. "; the layouts draw no bullet.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {toSvg} from '@openpresentation/opf-render';
import {readCatalog} from '../scripts/build.mjs';
import {editorialDeck} from '../scripts/editorial-previews.mjs';

const {gallery} = await readCatalog();
const deck = id => editorialDeck(id, gallery.layouts[id]);

// The words of each sample as they are drawn (DD-12: the samples' subject is a coastal path trust): the lines of every block.
const WORDS = {
  pillars: [
    ['Dry weeks only', 'Wet ground is hurt by the boots that mend it.'],
    ['Six people, one lead', 'Enough hands to carry a stile.'],
    ['Leave no trace', 'Every tool and offcut goes home.'],
  ],
  process: [
    ['1. Report', 'A warden files what they saw, with a photograph.'],
    ['2. Survey', 'The path manager walks out and costs the job.'],
    ['3. Working party', 'Six volunteers and a dry Saturday.'],
  ],
  team: [
    ['Ines Calder', 'Path manager', 'Walks every section once a season.'],
    ['Tomas Reyle', 'Lead warden, north', 'Keeps the route across the dunes.'],
    ['Wren Okafor', 'Working parties', 'Brings the tools and the soup.'],
  ],
  faq: [
    ['How long does it take?', 'Three hours a month: one walk, one report.'],
    ['Must I know the path?', 'No. You walk it twice with a guide.'],
    ['What if I find damage?', 'Report it. The working party repairs it.'],
  ],
};

// The lines a block shows, in order: each entry's number (a numbered list), its label, then its description's lines.
function lines(block) {
  const numbered = block.numbering !== undefined;
  return block.items.flatMap(item => [
    `${numbered ? `${item.start ?? 1}. ` : ''}${item.text}`,
    ...(item.description === undefined ? [] : item.description.split('\n')),
  ]);
}

for (const id of Object.keys(WORDS)) {
  test(`${id}: the sample's entries are a label and a description`, () => {
    const blocks = deck(id).slides[0].blocks;
    assert.equal(blocks.length, 3);
    assert.deepEqual(blocks.map(lines), WORDS[id]);
    for (const block of blocks) {
      assert.equal(block.items.length, 1);
      assert.equal(typeof block.items[0].text, 'string');
      assert.ok(block.items[0].description, 'every label has a description');
      assert.equal(block.text, undefined, 'no typed newlines in a text block');
    }
  });
}

const markers = svg => [...svg.matchAll(/<text\b[^>]*\baria-hidden="true"[^>]*>([^<]*)<\/text>/g)].map(match => match[1]);

test('pillars, team and FAQ declare no bullets and draw none; the records say so', () => {
  for (const id of ['pillars', 'team', 'faq']) {
    assert.equal(gallery.layouts[id].design.list?.bullet, 'none', id);
    assert.deepEqual(markers(toSvg(deck(id), 1, {catalogs: [gallery]})), [], `${id} draws no marker`);
  }
  // Every other layout keeps the default marker.
  for (const [id, record] of Object.entries(gallery.layouts)) if (!['pillars', 'team', 'faq'].includes(id)) assert.notEqual(record.design?.list?.bullet, 'none', id);
});

test('process numbering appears once: from the list, never typed into the label', () => {
  const slide = deck('process').slides[0];
  assert.deepEqual(slide.blocks.map(block => block.numbering), ['arabic', 'arabic', 'arabic']);
  assert.deepEqual(slide.blocks.map(block => block.items[0].start), [1, 2, 3]);
  assert.ok(slide.blocks.every(block => !/^\d/.test(block.items[0].text)));
  const svg = toSvg(deck('process'), 1, {catalogs: [gallery]});
  // LH-07: the process layout draws each step's number in its badge (a numeral without the period), and no marker beside the text.
  assert.deepEqual(markers(svg), ['1', '2', '3'], 'one number per step, and no bullet glyph beside it');
  assert.equal((svg.match(/>\s*\d\.\s/g) ?? []).length, 0, 'no typed number in the label text');
});
