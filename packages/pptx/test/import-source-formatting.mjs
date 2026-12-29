// opf#1828, part 2: a slide that keeps its arrangement keeps the text formatting it takes from its shape, layout, master and deck, where OPF
// would draw something else: a heading's look as design.title or design.subtitle, other text on its runs. A run's own formatting wins.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {resolveSlideContext, validate} from '@openpresentation/opf';
import {composeSlide} from '@openpresentation/opf/composition';
import {fromPptx, toPptx} from '../dist/index.js';

const EMU = 9525;
let id = 100;
/** A text box, or a placeholder with `ph`; `list` is its a:lstStyle, `runs` a string or [text, rPr attributes, rPr children] lists, one list per paragraph. */
const shape = (paragraphs, [x, y, w, h], {ph = '', list = '', style = '', fill = '<a:noFill/>', pPr = ''} = {}) => `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Box ${id}"/><p:cNvSpPr${ph ? '' : ' txBox="1"'}/><p:nvPr>${ph}</p:nvPr></p:nvSpPr>
  <p:spPr><a:xfrm><a:off x="${x * EMU}" y="${y * EMU}"/><a:ext cx="${w * EMU}" cy="${h * EMU}"/></a:xfrm>${ph ? '' : `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill}`}</p:spPr>${style}
  <p:txBody><a:bodyPr wrap="square"/><a:lstStyle>${list}</a:lstStyle>${(typeof paragraphs === 'string' ? [[[paragraphs]]] : paragraphs).map(runs => `<a:p>${pPr}${runs.map(([words, attributes = '', children = '']) =>
    `<a:r><a:rPr lang="en-US"${attributes}>${children}</a:rPr><a:t>${words}</a:t></a:r>`).join('')}</a:p>`).join('')}</p:txBody></p:sp>`;
const TITLE = '<p:ph type="title"/>', HEAD = [100, 40, 1000, 120], BODY = [100, 220, 1000, 200], LOW = [100, 460, 1000, 160];
const BULLET = '<a:pPr marL="285750" indent="-285750"><a:buChar char="&#8226;"/></a:pPr>';
const level = (attributes, run, children = '') => `<a:lvl1pPr${attributes}><a:defRPr${run}>${children}</a:defRPr></a:lvl1pPr>`;
const color = hex => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;

/** A PowerPoint-made deck: a plain export with every OPF tag removed, its slides' shapes replaced; its master's title style, theme fonts and slide backgrounds as given. */
async function deckOf(slides, {titleStyle, fonts, background, dimensions} = {}) {
  const entries = unzipSync(await toPptx({...(dimensions ? {design: {dimensions}} : {}), slides: slides.map(() => ({title: 'x', text: 'y'}))}, {provenance: false}));
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/.*\.(xml|rels)$/.test(path)) continue;
    let xml = strFromU8(entries[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*\/tags"[^>]*\/>/g, '');
    if (/^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(path)) xml = xml.replace(/<p:cSld name="[^"]*"/, '<p:cSld name="Office"').replace(/(<p:ph type="(?:title|ctrTitle)"[\s\S]*?)<a:lstStyle>[\s\S]*?<\/a:lstStyle>/g, '$1<a:lstStyle/>');
    if (titleStyle && /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(path)) xml = xml.replace(/<p:titleStyle>[\s\S]*?<\/p:titleStyle>/, `<p:titleStyle>${titleStyle}</p:titleStyle>`);
    if (fonts && /^ppt\/theme\/theme\d+\.xml$/.test(path)) xml = xml.replace(/(<a:majorFont>\s*<a:latin typeface=")[^"]*/, `$1${fonts[0]}`).replace(/(<a:minorFont>\s*<a:latin typeface=")[^"]*/, `$1${fonts[1]}`);
    const slide = /^ppt\/slides\/slide(\d+)\.xml$/.exec(path);
    if (slide) xml = xml.replace(/(<p:spTree>[\s\S]*?<\/p:grpSpPr>|<p:spTree>[\s\S]*?<p:grpSpPr\/>)[\s\S]*<\/p:spTree>/, (_, head) => `${head}${slides[slide[1] - 1]}</p:spTree>`);
    if (slide && background) xml = xml.replace(/<p:bg>[\s\S]*?<\/p:bg>/, '').replace(/<p:clrMapOvr>[\s\S]*?<\/p:clrMapOvr>/, '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>')
      .replace(/<p:cSld([^>]*)>/, `<p:cSld$1><p:bg><p:bgPr>${color(background)}<a:effectLst/></p:bgPr></p:bg>`);
    entries[path] = strToU8(xml);
  }
  return zipSync(entries);
}
const open = async (bytes, options = {}) => {
  const diagnostics = [];
  const deck = await fromPptx(bytes, {...options, onDiagnostic: item => diagnostics.push(item)});
  assert.equal(validate(deck).valid, true, JSON.stringify(validate(deck).errors));
  return {deck, lost: diagnostics.filter(item => item.code === 'inherited-color-not-kept')};
};
const titleStyle = level(' algn="ctr"', ' sz="3600" b="0" cap="all" spc="200"', color('1F6FB2') + '<a:latin typeface="+mj-lt"/>');
const fonts = ['Georgia', 'Verdana'];
const LOOK = {fontSize: 36, fontWeight: 400, letterSpacing: 0.056, caps: 'all'};
const composedTitle = (deck, index) => {
  const context = resolveSlideContext(deck, index), composed = composeSlide(context.slide, context.options);
  return {item: composed.items.find(item => item.path === `slides.${index}.title`), area: composed.headingAreas.find(area => area.name === 'title')};
};

{
  const slides = [
    // The master's title style and the 18 points of a text box.
    shape('Heading', HEAD, {ph: TITLE}) + shape('Plain', BODY),
    // Runs with sizes of their own, in a box whose list style says the rest.
    shape([[['Big ', ' sz="4400"'], ['small']]], HEAD, {ph: TITLE}) + shape([[['Own', ' sz="1400" b="0"', color('117733')], [' given']]], BODY, {list: level(' algn="r"', ' sz="2000" b="1" i="1"', color('AA3300'))}),
    // A paragraph's own alignment wins over the master's; two paragraphs with one look are one run.
    shape([[['Left']]], HEAD, {ph: TITLE, pPr: '<a:pPr algn="l"/>'}) + shape([[['One']], [['Two']]], BODY, {list: level(' algn="ctr"', ' sz="1600"')}),
    // Lists that overlap: a standard layout, so its sizes too.
    shape('Heading', HEAD, {ph: TITLE}) + shape([[['Under']], [['Again']]], [100, 200, 200, 80], {pPr: BULLET}) + shape([[['Over']], [['Too']]], [110, 205, 200, 60], {pPr: BULLET, list: level('', ' sz="900"')}),
  ];
  const bytes = await deckOf(slides, {titleStyle, fonts, background: 'FFFFFF'});
  const {deck, lost} = await open(bytes);
  assert.deepEqual(lost, []);
  assert.deepEqual(deck.design.fontScheme, {heading: 'Georgia', body: 'Verdana'});
  const [first, second, third, fourth] = deck.slides;
  assert.equal(first.title, 'Heading', 'a heading with one look stays a plain string');
  assert.deepEqual(first.design.title, {...LOOK, color: '#1F6FB2', align: 'center'});
  assert.deepEqual(first.blocks[0].text, [{text: 'Plain', fontSize: 18}]);
  assert.deepEqual(second.title, [{text: 'Big ', fontSize: 44, letterSpacing: 0.045}, {text: 'small', fontSize: 36, letterSpacing: 0.056}]);
  assert.deepEqual(second.design.title, {fontSize: 36, fontWeight: 400, color: '#1F6FB2', caps: 'all', align: 'center'});
  assert.deepEqual(second.blocks[0].text, [{text: 'Own', bold: false, italic: true, fontSize: 14, color: '#117733'}, {text: ' given', bold: true, italic: true, fontSize: 20, color: '#AA3300'}]);
  assert.equal(second.blocks[0].align, 'end');
  assert.deepEqual(third.design.title, {...LOOK, color: '#1F6FB2'});
  assert.deepEqual(third.blocks[0].text, [{text: 'One\nTwo', fontSize: 16}]);
  assert.equal(third.blocks[0].align, 'center');
  const restyled = (await open(bytes, {arrangement: 'restyle'})).deck;
  assert.deepEqual(fourth, restyled.slides[3], 'a slide on a standard layout imports as it did');
  assert.equal(restyled.design.fontScheme, undefined);
  assert.equal(restyled.slides[0].design?.title, undefined);

  // The imported deck exports, and that export imports with the same looks and arrangement.
  const again = await fromPptx(await toPptx(deck));
  for (const [index, slide] of again.slides.entries()) {
    assert.deepEqual(slide.design?.title, deck.slides[index].design?.title);
    assert.deepEqual(slide.blocks.map(block => [block.region, block.align]), deck.slides[index].blocks.map(block => [block.region, block.align]));
  }
}

// A color that cannot be read on what the import has behind the text is left out and reported; one over a filled shape is kept.
{
  const white = level('', ' sz="3600" b="0"', color('FFFFFF') + '<a:latin typeface="+mj-lt"/>'), box = shape('', HEAD, {fill: color('123456')});
  const {deck, lost} = await open(await deckOf([shape('Heading', HEAD, {ph: TITLE}) + shape('Text', BODY), box + shape('Heading', HEAD, {ph: TITLE}) + shape('Text', BODY)], {titleStyle: white, background: 'FFFFFF'}));
  assert.deepEqual(lost.map(item => item.path), ['slides.0']);
  assert.equal(deck.slides[0].design.title.color, undefined);
  assert.equal(deck.slides[1].design.title.color, '#FFFFFF');
}

// A title taller than its frame, which PowerPoint draws past it, never runs over the text below it.
{
  const words = 'A title too long for one line at the size its master gives it';
  const slide = below => shape(words, [100, 40, 1000, 60], {ph: TITLE}) + shape('Text', [100, below, 1000, 120]);
  const {deck} = await open(await deckOf([400, 105].map(slide), {titleStyle: level('', ' sz="4000" b="0"'), background: 'FFFFFF'}));
  for (const index of deck.slides.keys()) {
    const {item, area} = composedTitle(deck, index);
    assert.ok(item.box.height <= area.box.height + 1, `slide ${index + 1}: ${item.box.height} in ${area.box.height}`);
  }
  assert.equal(deck.slides[0].design.title.fontSize, 40, 'with room below it the title keeps its size');
  assert.ok(deck.slides[1].design.title.fontSize < 40 && deck.slides[1].design.title.fontSize >= 24, 'without room it takes the size that fits');
  const used = new Set(deck.slides.map(slide => slide.layout.replace('custom:', '')));
  assert.deepEqual(Object.keys(deck.catalogs.custom.layouts).sort(), [...used].sort(), 'only the records in use are embedded');
}

// On a smaller slide a heading is drawn in the points of the file, whether its size is on the design or on its runs.
{
  const {deck} = await open(await deckOf([[['One']], [['One', ' sz="3000"'], [' two']]].map(runs => shape([runs], [80, 40, 800, 100], {ph: TITLE}) + shape('Text', [80, 200, 800, 100])), {titleStyle: level('', ' sz="3600"'), background: 'FFFFFF', dimensions: {widthInches: 10, heightInches: 5.625}}));
  assert.deepEqual(deck.slides.map(slide => slide.design.title?.fontSize), [48, 40]);
  assert.equal(composedTitle(deck, 0).item.text.fontSize, 48);
  assert.deepEqual(deck.slides[1].title.map(run => run.fontSize), [30, 36]);
}

// Right to left, a text on the right stands at the start of its line, which needs no alignment.
{
  const {deck} = await open(await deckOf([shape('عنوان', HEAD, {ph: TITLE, pPr: '<a:pPr algn="r" rtl="1"/>'}) + shape('نص', BODY, {pPr: '<a:pPr algn="ctr" rtl="1"/>'})], {titleStyle, background: 'FFFFFF'}));
  assert.equal(deck.slides[0].blocks[0].align, 'center');
  assert.equal(deck.slides[0].design.title.align, undefined);
}

// A slide OPF exported imports from its tags, whatever its master says.
{
  const bytes = await toPptx({slides: [{title: 'Plan', text: 'One'}]});
  const {deck} = await open(bytes);
  assert.deepEqual(deck.slides, [{title: 'Plan', text: 'One'}]);
  assert.equal(deck.design?.fontScheme, undefined);
}
