// PowerPoint's Background Styles (Design > Variants) keep one light and one dark color map and paint styles 2 and 3 with bg2 through a
// reference to the theme's plain fill (p:bgRef). A slide restyled that way imports as a variant or a theme slot, with no color of its own on
// the text the export wrote as tx1 and tx2, so it follows a later change of background or color scheme.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {fromPptx, toPptx} from '../dist/index.js';

const catalogs = [gallery];
const DARK = '<p:clrMapOvr><a:overrideClrMapping bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:clrMapOvr>';
const MASTER = '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
const deck = {
  name: 'Background styles', design: {theme: 'studio'},
  slides: [
    {title: ['Three ways to ', {text: 'buy', italic: true}], list: ['By the bag', {text: 'By subscription', description: 'Every second Friday'}]},
    {quote: {text: ['Good ', {text: 'coffee', bold: true}], attribution: 'A customer'}},
  ],
};
const source = await toPptx(deck, {catalogs});

function restyle(bytes, {ground, map}) {
  const files = unzipSync(bytes);
  for (const path of Object.keys(files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))) {
    const xml = strFromU8(files[path]).replace(/<p:bg>[\s\S]*?<\/p:bg>/, '')
      .replace(/(<p:cSld\b[^>]*>)/, `$1<p:bg><p:bgRef idx="1001"><a:schemeClr val="${ground}"/></p:bgRef></p:bg>`)
      .replace(/<p:clrMapOvr>[\s\S]*?<\/p:clrMapOvr>/, map);
    files[path] = strToU8(xml);
  }
  return zipSync(files);
}
const hexColors = value => [...JSON.stringify(value).matchAll(/"(#[0-9A-Fa-f]{6})"/g)].map(match => match[1]);

const expected = {
  'style 1': [{ground: 'bg1', map: MASTER}, undefined, undefined],
  'style 2': [{ground: 'bg2', map: MASTER}, undefined, {type: 'theme', slot: 'light2'}],
  'style 3': [{ground: 'bg2', map: DARK}, 'dark2', undefined],
  'style 4': [{ground: 'bg1', map: DARK}, 'dark1', undefined],
};
for (const [name, [style, variant, background]] of Object.entries(expected)) {
  const imported = await fromPptx(restyle(source, style), {catalogs});
  for (const slide of imported.slides) {
    assert.deepEqual(slide.design?.variant, variant, `${name}: variant`);
    assert.deepEqual(slide.design?.background, background, `${name}: background`);
  }
  assert.deepEqual(hexColors(imported.slides), [], `${name}: no fixed color`);
}

// A slide on an accent keeps the accent's name.
const accent = await fromPptx(restyle(source, {ground: 'accent2', map: MASTER}), {catalogs});
assert.deepEqual(accent.slides[0].design.background, {type: 'solid', color: 'accent2'});

// A color set on a run in PowerPoint is still the author's after the slide was restyled.
{
  const files = unzipSync(restyle(source, expected['style 4'][0]));
  files['ppt/slides/slide1.xml'] = strToU8(strFromU8(files['ppt/slides/slide1.xml']).replace(/<a:solidFill>(?:(?!<\/a:solidFill>)[\s\S])*<\/a:solidFill>((?:(?!<a:solidFill>)[\s\S])*<a:t>By the bag)/, '<a:solidFill><a:srgbClr val="C2410C"/></a:solidFill>$1'));
  const edited = await fromPptx(zipSync(files), {catalogs});
  assert.deepEqual(hexColors(edited.slides), ['#C2410C']);
}
// What PowerPoint saves for one slide: the reference and always the whole map, the master's own included.
{
  const light = DARK.replace('bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2"', 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"');
  const {slides: [slide]} = await fromPptx(restyle(source, {ground: 'bg2', map: light}), {catalogs});
  assert.deepEqual(slide.design, {background: {type: 'theme', slot: 'light2'}});
}

// Applied to the whole deck, a style is on the master alone: it is the deck's variant, stated once, and a slide that keeps another style says so.
for (const [name, ground, dark, variant, other] of [['style 1', 'bg1', false, undefined, undefined], ['style 2', 'bg2', false, 'light2', 'light1'], ['style 3', 'bg2', true, 'dark2', 'dark1'], ['style 4', 'bg1', true, 'dark1', undefined]]) {
  const files = unzipSync(source);
  for (const path of Object.keys(files).filter(part => /^ppt\/(?:slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(part))) {
    let xml = strFromU8(files[path]).replace(/<p:bg>[\s\S]*?<\/p:bg>/, '').replace(/<p:clrMapOvr>[\s\S]*?<\/p:clrMapOvr>/, MASTER);
    const paint = value => { xml = xml.replace(/(<p:cSld\b[^>]*>)/, `$1<p:bg><p:bgRef idx="1001"><a:schemeClr val="${value}"/></p:bgRef></p:bg>`); };
    if (path.includes('slideMasters')) {
      paint(ground);
      if (dark) xml = xml.replace(/<p:clrMap [^>]*>/, map => map.replace('bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"', 'bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2"'));
    } else if (path.endsWith('slides/slide2.xml')) paint('bg1');
    files[path] = strToU8(xml);
  }
  const imported = await fromPptx(zipSync(files), {catalogs});
  assert.deepEqual(imported.design?.variant, variant, `deck ${name}: variant`);
  assert.equal(imported.slides[0].design, undefined, `deck ${name}: nothing on the slide`);
  assert.deepEqual(imported.slides[1].design?.variant, other, `deck ${name}: slide 2 keeps bg1`);
  assert.deepEqual(hexColors(imported.slides), [], `deck ${name}: no fixed color`);
}
console.log('Background styles import as variants and theme slots.');
