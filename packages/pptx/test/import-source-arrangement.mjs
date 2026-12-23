// opf#1828: a slide PowerPoint made keeps its own arrangement on import: an embedded layout record with every block pinned to its region,
// so each object composes where the file has it. `arrangement: 'restyle'` puts the content on a standard layout instead.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {resolveSlideContext, validate} from '@openpresentation/opf';
import {composeSlide} from '@openpresentation/opf/composition';
import {fromPptx, toPptx} from '../dist/index.js';

const EMU = 9525, NO_INSETS = 'lIns="0" tIns="0" rIns="0" bIns="0"';
const off = ([x, y, w, h], extra = '') => `<a:xfrm${extra}><a:off x="${x * EMU}" y="${y * EMU}"/><a:ext cx="${w * EMU}" cy="${h * EMU}"/></a:xfrm>`;
let id = 100;
const text = (words, box, {ph = '', body = NO_INSETS, turn = '', rtl = false} = {}) => `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Box ${id}"/><p:cNvSpPr${ph ? '' : ' txBox="1"'}/><p:nvPr>${ph}</p:nvPr></p:nvSpPr>
  <p:spPr>${box ? off(box, turn) : ''}${ph ? '' : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>'}</p:spPr>
  <p:txBody><a:bodyPr wrap="square" ${body}/><a:lstStyle/>${[words].flat().map(line => `<a:p>${rtl ? '<a:pPr rtl="1"/>' : ''}<a:r><a:rPr lang="${rtl ? 'ar-SA' : 'en-US'}" sz="1200"/><a:t>${line}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;
const title = (words, box, options) => text(words, box, {...options, ph: '<p:ph type="title"/>'});
const group = (box, child, inner) => `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${++id}" name="Group ${id}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>${off(box)
  .replace('</a:xfrm>', `<a:chOff x="${child[0] * EMU}" y="${child[1] * EMU}"/><a:chExt cx="${child[2] * EMU}" cy="${child[3] * EMU}"/></a:xfrm>`)}</p:grpSpPr>${inner}</p:grpSp>`;

/** A PowerPoint-made deck: a plain export with every OPF tag removed and its slides' shapes replaced. */
async function deckOf(slides, {dimensions, layoutEdit = xml => xml} = {}) {
  const entries = unzipSync(await toPptx({...(dimensions ? {design: {dimensions}} : {}), slides: slides.map(() => ({title: 'x', text: 'y'}))}, {provenance: false}));
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/.*\.(xml|rels)$/.test(path)) continue;
    let xml = strFromU8(entries[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*\/tags"[^>]*\/>/g, '');
    if (/^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(path)) xml = layoutEdit(xml.replace(/<p:cSld name="[^"]*"/, '<p:cSld name="Office"'));
    const slide = /^ppt\/slides\/slide(\d+)\.xml$/.exec(path);
    if (slide) xml = xml.replace(/(<p:spTree>[\s\S]*?<\/p:grpSpPr>|<p:spTree>[\s\S]*?<p:grpSpPr\/>)[\s\S]*<\/p:spTree>/, (_, head) => `${head}${slides[slide[1] - 1]}</p:spTree>`);
    entries[path] = strToU8(xml);
  }
  return zipSync(entries);
}
const open = async (bytes, options = {}) => {
  const diagnostics = [];
  const deck = await fromPptx(bytes, {...options, onDiagnostic: item => diagnostics.push(item)});
  assert.equal(validate(deck).valid, true, JSON.stringify(validate(deck).errors));
  return {deck, notKept: diagnostics.filter(item => item.code === 'arrangement-not-kept')};
};
const recordOf = (deck, index = 0) => deck.catalogs?.custom?.layouts?.[deck.slides[index].layout?.replace('custom:', '')];
/** Where each heading and block of a slide composes, by its words. */
function places(deck, index = 0) {
  const context = resolveSlideContext(deck, index), composed = composeSlide(context.slide, context.options), result = {};
  const words = value => (Array.isArray(value) ? value.map(words).join('') : value?.text !== undefined ? words(value.text) : String(value ?? ''));
  for (const area of composed.headingAreas ?? []) result[words(deck.slides[index][area.name])] = area.box;
  for (const region of composed.regions ?? []) for (const path of region.content ?? []) {
    const block = deck.slides[index].blocks[Number(/blocks\.(\d+)/.exec(path)[1])];
    result[words(block.text ?? block.items)] = region.box;
  }
  return result;
}
/**
 * Every object composes within `limit` px of its box in the file (a grid step is half a percent of the slide). A region hugs a text shorter
 * than its frame, so the edge the text does not stand on only has to lie within the frame.
 */
function at(deck, expected, {index = 0, limit = 8, stands = 'top'} = {}) {
  const found = places(deck, index);
  for (const [words, [x, y, w, h]] of Object.entries(expected)) {
    const box = found[words];
    assert.ok(box, `${words} is on the slide: ${Object.keys(found).join(', ')}`);
    for (const [side, actual, wanted] of [['left', box.x, x], ['right', box.x + box.width, x + w], stands === 'top' ? ['top', box.y, y] : ['bottom', box.y + box.height, y + h]]) {
      assert.ok(Math.abs(actual - wanted) <= limit, `${words} ${side}: ${Math.round(actual)} is not at ${wanted}`);
    }
    assert.ok(box.y >= y - limit && box.y + box.height <= y + h + limit, `${words} stays in its frame`);
  }
}

// Rows, columns and columns within a row; unequal sizes and the space between objects are the file's.
const nested = {Heading: [100, 60, 900, 80], Left: [100, 200, 300, 400], TopRight: [500, 200, 640, 120], LowA: [500, 400, 200, 200], LowB: [800, 400, 340, 200]};
const draw = (boxes, options) => Object.entries(boxes).map(([words, box]) => (words === 'Heading' ? title : text)(words, box, options)).join('');
{
  const bytes = await deckOf([draw(nested), draw(nested), draw({Heading: [100, 300, 900, 80]})]);
  const {deck, notKept} = await open(bytes);
  assert.deepEqual(notKept, []);
  for (const index of [0, 1]) at(deck, nested, {index});
  at(deck, {Heading: [100, 300, 900, 80]}, {index: 2});
  assert.equal(deck.slides[0].layout, deck.slides[1].layout, 'the same arrangement is one record');
  assert.deepEqual(Object.keys(deck.catalogs.custom.layouts), ['arrangement-1', 'arrangement-2']);
  assert.deepEqual(deck.slides[0].blocks.map(block => block.region), ['block-1', 'block-2', 'block-3', 'block-4']);
  // The kept deck exports, and its own export imports as itself: the record and the pins come back from the tags.
  const again = await fromPptx(await toPptx(deck));
  assert.equal(again.slides[0].layout, deck.slides[0].layout);
  assert.deepEqual(again.slides[0].blocks.map(block => block.region), deck.slides[0].blocks.map(block => block.region));
  assert.deepEqual(again.catalogs.custom.layouts, deck.catalogs.custom.layouts);

  // The option: `keep` is the default, `restyle` writes no record and pins nothing, and anything else is an error.
  assert.deepEqual((await open(bytes, {arrangement: 'keep'})).deck, deck);
  const restyled = await open(bytes, {arrangement: 'restyle'});
  assert.deepEqual(restyled.notKept, []);
  assert.equal(restyled.deck.catalogs, undefined);
  assert.ok(restyled.deck.slides.every(slide => !slide.layout?.startsWith?.('custom:') && !slide.blocks?.some(block => block.region)));
  await assert.rejects(fromPptx(bytes, {arrangement: 'exact'}), {code: 'invalid-arrangement-option'});
}

// A 4:3 slide.
{
  const boxes = {Heading: [80, 40, 800, 90], One: [80, 200, 380, 400], Two: [500, 200, 380, 300]};
  const {deck} = await open(await deckOf([draw(boxes)], {dimensions: {widthInches: 10, heightInches: 7.5}}));
  at(deck, boxes);
}

// A placeholder with no box of its own is where its layout has it, with the layout's anchor; insets move the text, not the frame.
{
  const layoutEdit = xml => xml.replace(/<\/p:spTree>/, `${title('Prompt', [200, 500, 800, 100], {body: 'anchor="b" lIns="190500" tIns="0" rIns="0" bIns="95250"'})}</p:spTree>`)
    .replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<p:ph type="(?:title|ctrTitle)"(?:(?!<\/p:sp>)[\s\S])*?<\/p:sp>(?=[\s\S]*Prompt)/g, '');
  const {deck, notKept} = await open(await deckOf([title('Heading', undefined, {body: ''}) + text('Body', [200, 100, 800, 300])], {layoutEdit}));
  assert.deepEqual(notKept, []);
  at(deck, {Heading: [220, 500, 780, 90]}, {stands: 'bottom'});
  at(deck, {Body: [200, 100, 800, 300]});
  assert.match(JSON.stringify(recordOf(deck)), /"name":"title","anchor":\{"y":"bottom"\}/);
}

// A group's scale and offset, and a box turned a quarter, are applied before the slide is cut.
{
  const inner = text('Grouped', [0, 0, 100, 100]);
  const {deck} = await open(await deckOf([title('Heading', [100, 60, 900, 80]) + group([100, 200, 400, 300], [0, 0, 200, 100], inner) + text('Turned', [700, 300, 300, 100], {turn: ' rot="5400000"'})]));
  at(deck, {Grouped: [100, 200, 200, 300], Turned: [800, 200, 100, 300]});
}

// Right to left: the record mirrors, so the drawing is the file's.
{
  const boxes = {'عنوان': [700, 60, 480, 80], 'يمين': [800, 200, 380, 400], 'يسار': [100, 200, 600, 300]};
  const shapes = Object.entries(boxes).map(([words, box], index) => (index ? text : title)(words, box, {rtl: true})).join('');
  const {deck, notKept} = await open(await deckOf([shapes]));
  assert.deepEqual(notKept, []);
  at(deck, boxes);
}

// A long list stays in the one column its text box has, and in two when the box has two.
{
  const lines = Array.from({length: 9}, (_, index) => `Entry ${index + 1}`);
  const bullets = body => text(lines, [100, 200, 1000, 440], {body}).replace(/<a:p>/g, '<a:p><a:pPr marL="285750" indent="-285750"><a:buChar char="&#8226;"/></a:pPr>');
  const {deck} = await open(await deckOf(['', ' numCol="2"'].map(columns => title('Heading', [100, 60, 900, 80]) + bullets(NO_INSETS + columns))));
  assert.deepEqual(deck.slides.map(slide => slide.blocks[0].columns), [1, 2]);
}

// What a layout cannot hold keeps a standard layout, every word, and one diagnostic that says why.
{
  const over = title('Heading', [100, 60, 900, 80]) + text('Under', [100, 200, 600, 300]) + text('Over', [200, 250, 200, 100]);
  const windmill = title('Heading', [100, 20, 900, 60]) + text('A', [100, 100, 600, 150]) + text('B', [720, 100, 200, 350]) + text('C', [320, 470, 600, 150]) + text('D', [100, 270, 200, 350]) + text('E', [320, 270, 380, 180]);
  const row = Array.from({length: 14}, (_, index) => text(`Cell${index + 1}`, [20 + index * 88, 300, 60, 60])).join('');
  const {deck, notKept} = await open(await deckOf([over, windmill, row, draw(nested)]));
  assert.deepEqual(notKept.map(item => item.path), ['slides.0.layout', 'slides.1.layout', 'slides.2.layout']);
  assert.match(notKept[0].message, /objects overlap/);
  for (const item of notKept.slice(1)) assert.match(item.message, /does not fit a layout grid/);
  for (const slide of deck.slides.slice(0, 3)) assert.ok(!slide.layout?.startsWith?.('custom:') && !slide.blocks.some(block => block.region));
  for (const words of ['Under', 'Over', 'Cell14', '"E"']) assert.ok(JSON.stringify(deck.slides).includes(words), words);
  at(deck, nested, {index: 3});
}

// Boxes that only just meet are neighbors, and a text frame gives way where it runs under a picture's or another text's edge.
{
  const boxes = {Heading: [100, 60, 900, 100], Body: [100, 150, 900, 400]};
  const {deck, notKept} = await open(await deckOf([draw(boxes)]));
  assert.deepEqual(notKept, []);
  at(deck, boxes, {limit: 12});
}

// A slide that OPF exported imports the same whatever the option says.
{
  const bytes = await toPptx({slides: [{title: 'Plan', items: ['One', 'Two']}, {title: 'Split', blocks: [{text: 'Left'}, {text: 'Right'}]}]});
  const kept = await fromPptx(bytes);
  assert.deepEqual(kept, await fromPptx(bytes, {arrangement: 'restyle'}));
  assert.equal(kept.catalogs?.custom?.layouts, undefined);
  // Nor does a slide whose tags no longer read take a new layout from its positions.
  const damaged = unzipSync(bytes);
  for (const path of Object.keys(damaged)) if (/^ppt\/tags\/opf/i.test(path)) damaged[path] = strToU8(strFromU8(damaged[path]).replace(/val="[^"]*"/g, 'val="{"'));
  const fallback = await fromPptx(zipSync(damaged));
  assert.equal(fallback.catalogs?.custom?.layouts, undefined);
}
