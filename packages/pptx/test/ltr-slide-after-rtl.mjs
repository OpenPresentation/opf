// An English deck whose first slide is Arabic: the file's default levels start right-to-left, so every paragraph of a left-to-right
// slide states its own direction. Without it an application draws "6.2 min" as "min 6.2" and puts the bullets on the right (found in
// LibreOffice with the qualification deck "combinations").
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {fromPptx, toPptx} from '../src/index.js';

const arabic = {language: 'ar-EG', title: 'خطة الميناء', bullets: ['افتتاح رصيفين']};
const english = {title: 'Ready?', notes: 'Pause here.', blocks: [{bullets: ['Two ports (north, south).']}, {metric: {value: '6.2 min', label: 'Median wait'}}]};
const parts = async slides => Object.fromEntries(Object.entries(unzipSync(await toPptx({name: 'Mixed', language: 'en-US', slides}))).filter(([name]) => name.endsWith('.xml')).map(([name, bytes]) => [name, strFromU8(bytes)]));
const paragraphs = xml => [...xml.matchAll(/<a:p>\s*(<a:pPr\b[^>]*>)?/g)].map(match => match[1] ?? '');

{
  const files = await parts([arabic, english]);
  assert.match(files['ppt/presentation.xml'], /<p:defaultTextStyle><a:lvl1pPr\b[^>]*\srtl="1"/, 'the first slide sets the direction of the defaults');
  for (const name of ['ppt/slides/slide2.xml', 'ppt/notesSlides/notesSlide2.xml']) {
    const found = paragraphs(files[name]);
    assert.ok(found.length > 0, name);
    for (const properties of found) {
      assert.match(properties, /\srtl="0"/, `${name}: ${properties}`);
      assert.match(properties, /\salgn="/, `${name}: ${properties}`);
      assert.equal(properties.match(/\srtl="/g).length, 1, properties);
    }
  }
  assert.ok(paragraphs(files['ppt/slides/slide1.xml']).some(properties => /\srtl="1"/.test(properties)), 'the Arabic slide stays right-to-left');
}

// With a left-to-right first slide the defaults are left-to-right and the slide is written as before.
{
  const files = await parts([english, arabic]);
  assert.doesNotMatch(files['ppt/presentation.xml'], /\srtl="1"/);
  assert.doesNotMatch(files['ppt/slides/slide1.xml'], /\srtl="/);
}

// The direction marks are the exporter's, not the author's: the deck comes back as it was.
{
  const deck = {name: 'Mixed', language: 'en-US', slides: [arabic, english]};
  const back = await fromPptx(await toPptx(deck));
  assert.deepEqual(back.slides, deck.slides);
}
