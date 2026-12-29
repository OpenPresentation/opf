// Engine defect P3: a title run the author wrote `bold: false` says b="0" where its layout placeholder is bold (archive controls on the exported XML).
import {bare} from './helpers/bare-theme.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {unzipSync, strFromU8} from 'fflate';
import {toPptx, fromPptx, toSvg} from './helpers/default-catalog.mjs';

const options = {seed: 38, timestamp: '2026-12-04T00:00:00Z', zipDate: '2026-12-04T00:00:00Z'};
const slideXml = (entries, index) => strFromU8(entries[`ppt/slides/slide${index + 1}.xml`]);
const shapesOf = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
const runProperties = shape => [...shape.matchAll(/<a:rPr\b[^>]*>/g)].map(([properties]) => properties);
const weights = (properties, attribute = 'b') => properties.map(item => item.match(new RegExp(`\\s${attribute}="([01])"`))?.[1]);

/** The font weight of the text element (or run) whose content begins with `word`, read from its own opening tag. */
const weightOf = (svg, word) => [...(svg.match(new RegExp(`<(?:tspan|text)\\b[^>]*>${word}`)) ?? [''])[0].matchAll(/font-weight="(\d+)"/g)].at(-1)?.[1];

const deck = bare({name: 'Regular weight', language: 'en-US', slides: [
  {title: [{text: 'A regular weight title', bold: false}], tag: [{text: 'Quarterly review', bold: false}], subtitle: [{text: 'A regular subtitle', bold: false}], text: 'Body line.'},
  {title: 'A bold title', tag: 'A bold tag', text: 'Body line.'},
  {title: [{text: 'Mixed ', bold: false}, {text: 'weights', bold: true}]}]});

for (const mode of ['default', 'native']) {
  test(`P3 (${mode} body text): a regular title run states b="0" under the layout's bold placeholder, a bold one b="1"`, async () => {
    const entries = unzipSync(new Uint8Array(await toPptx(deck, {...options, ...(mode === 'native' ? {bodyText: 'native'} : {})})));
    const title = index => shapesOf(slideXml(entries, index)).find(shape => /<p:ph type="title"\/>/.test(shape));
    assert.ok(title(0) && title(1) && title(2), 'every title is bound to the Title placeholder');
    assert.deepEqual(weights(runProperties(title(0))), ['0'], 'a regular title run');
    assert.deepEqual(weights(runProperties(title(1))), ['1'], 'a bold title run');
    assert.deepEqual(weights(runProperties(title(2))), ['0', '1'], 'a regular and a bold run of one title');
    // The eyebrow and the subtitle are text boxes: no placeholder to inherit a bold from, so a regular run states nothing and is regular.
    const boxes = shapesOf(slideXml(entries, 0)).filter(shape => /txBox="1"/.test(shape) && /OPF heading/.test(shape));
    assert.ok(boxes.length >= 2);
    for (const box of boxes) assert.ok(!weights(runProperties(box)).includes('1'), 'no regular text box run is bold');
    assert.ok(weights(runProperties(shapesOf(slideXml(entries, 1)).find(shape => /A bold tag/.test(shape)))).includes('1'), 'the default tag stays bold');
  });
}

test('P3: the preview draws the same runs regular', async () => {
  const svgs = toSvg(deck, [1, 3]);
  const [first, third] = (Array.isArray(svgs) ? svgs : [svgs]).map(String);
  assert.equal(weightOf(first, 'A regular weight title'), '400');
  assert.equal(weightOf(first, 'QUARTERLY'), '400');
  assert.equal(weightOf(third, 'Mixed '), '400');
  assert.equal(weightOf(third, 'weights'), '700');
});

test('P3: imported, a regular title run keeps bold: false and a bold one adds nothing (with and without provenance)', async () => {
  for (const provenance of ['full', false]) {
    const imported = await fromPptx(new Uint8Array(await toPptx(deck, {...options, provenance})));
    const text = index => JSON.stringify(imported.slides[index].title);
    assert.match(text(0), /"bold":false/, `${provenance}: the regular title keeps bold: false`);
    assert.doesNotMatch(text(1), /"bold":/, `${provenance}: a bold title is the default and adds nothing`);
  }
});

