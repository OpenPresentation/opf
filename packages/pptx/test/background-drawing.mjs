// A drawing (an asset's `drawing`) is native shapes in theme colors, a background's on the slide's layout or master and an image block's in a
// group, and comes back on import.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {boxGradient} from '../dist/background-drawing.js';
import {fromPptx, toPptx} from '../dist/index.js';

const svg = inside => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">${inside}</svg>`;
const wash = '<defs><linearGradient id="a" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="var(--accent1)" stop-opacity="0.8"/><stop offset="1" stop-color="var(--accent1)" stop-opacity="0"/></linearGradient></defs><rect width="1600" height="900" fill="url(#a)"/>';
const light = svg('<path d="M1000 900C1200 860 1400 700 1600 500V900Z" fill="var(--accent1)" fill-opacity="0.4"/><g fill="none" stroke="var(--accent2)" stroke-linecap="round"><path d="M1500 890h.1M1520 880h.1" stroke-width="4"/></g>');
const dark = svg(`${wash}<path d="M1000 880L1600 700" fill="none" stroke="var(--light1)" stroke-width="2" stroke-opacity="0.5"/>`);
const colorScheme = {dark1: '#101820', light1: '#F4F1EA', dark2: '#2B3A4A', light2: '#E4DED2', accent1: '#1F5AA6', accent2: '#C2410C', accent3: '#15803D', accent4: '#7C3AED', accent5: '#C0C8D0', accent6: '#A16207'};
const assets = {hills: {src: 'https://cdn.example/hills.svg', drawing: {light, dark}}};
const slide = design => ({title: 'Where we stand', bullets: ['One', 'Two'], ...(design ? {design} : {})});
const deck = (slides, design = {}) => ({name: 'Hills', language: 'en-US', design: {colorScheme, ...design}, slides, assets});
const read = (parts, pattern) => Object.fromEntries(Object.keys(parts).filter(path => pattern.test(path)).map(path => [path, strFromU8(parts[path])]));
const shapes = xml => [...xml.matchAll(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?name="OPF background drawing[^"]*"[\s\S]*?<\/p:sp>/g)].map(match => match[0]);
const report = [], onDiagnostic = diagnostic => report.push(diagnostic);

// The same drawing on every slide: once, on the slide master.
{
  const input = deck([slide(), slide()], {background: 'asset:hills'}), bytes = await toPptx(input, {onDiagnostic}), parts = unzipSync(bytes);
  assert.ok(Object.values(read(parts, /slides\/slide\d+\.xml$/)).every(xml => !xml.includes('OPF background drawing')));
  const [master] = Object.values(read(parts, /slideMasters\/slideMaster1\.xml$/)), drawn = shapes(master);
  assert.equal(drawn.length, 2);
  assert.match(drawn[0], /<a:custGeom>[\s\S]*<a:solidFill><a:schemeClr val="accent1"><a:alpha val="40000"\/><\/a:schemeClr><\/a:solidFill>/);
  // Dots are filled circles, which scale with the drawing; a line keeps its width in PowerPoint.
  assert.equal(drawn[1].match(/<a:moveTo>.*?<a:arcTo wR="15240" hR="15240" stAng="0" swAng="10800000"\/><a:arcTo [^>]*\/><a:close \/>/g).length, 2);
  assert.match(drawn[1], /<\/a:custGeom><a:solidFill><a:schemeClr val="accent2"\/><\/a:solidFill><a:ln><\/a:ln>/);
  assert.ok(Object.keys(parts).every(path => !/media\//.test(path)), 'no picture is written');
  const back = await fromPptx(bytes, {onDiagnostic});
  assert.deepEqual([back.design.background, back.slides[0].design, back.design.decoration], ['asset:hills', undefined, undefined]);
  assert.deepEqual(back.assets.hills.drawing, {light, dark});
}
// Light and dark slides: a layout for each, in the slide's colors. An ink in the slide's text color is written as text, so it turns with the background style.
{
  const decoration = [{shape: {name: 'rectangle', fill: 'accent3', stroke: 'none'}, x: 0, y: 0, width: 0.01, height: 1}];
  const input = deck([slide({background: 'asset:hills'}), slide({background: 'asset:hills', variant: 'dark2', decoration}), slide()]), bytes = await toPptx(input, {onDiagnostic}), parts = unzipSync(bytes);
  const layouts = Object.values(read(parts, /slideLayouts\/slideLayout\d+\.xml$/)).filter(xml => shapes(xml).length);
  assert.equal(layouts.length, 2);
  const night = layouts.find(xml => xml.includes('bg1="dk2"')), drawn = shapes(night);
  assert.ok(night, 'the layout has the color map of its slide');
  assert.match(drawn[0], /<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="accent1"><a:alpha val="80000"\/>[\s\S]*<a:lin ang="\d+" scaled="0"\/>/);
  assert.match(drawn[1], /<a:schemeClr val="tx1"><a:alpha val="50000"\/>/);
  assert.ok(night.indexOf('OPF background drawing') < night.indexOf('OPF decoration'), 'the decoration stands on the drawing');
  const xml = strFromU8(parts['ppt/slides/slide2.xml']);
  assert.ok(/<a:rPr[^>]*><a:solidFill><a:schemeClr val="tx1"/.test(xml) && !/<a:rPr[^>]*><a:solidFill><a:schemeClr val="lt1"/.test(xml), 'text on the drawing follows the background style');
  const back = await fromPptx(bytes, {onDiagnostic});
  assert.deepEqual(back.slides.map(({design}) => design?.background), ['asset:hills', 'asset:hills', undefined]);
  assert.deepEqual([back.slides[1].design.variant, back.slides[1].design.decoration, back.slides.map(({shapes: list}) => list)], ['dark2', decoration, [undefined, undefined, undefined]]);

  // Someone deletes the drawing from the layouts in PowerPoint: the background is gone on import too.
  const edited = Object.fromEntries(Object.entries(parts).map(([path, content]) => [path, /slideLayouts\/slideLayout\d+\.xml$/.test(path) ? strToU8(shapes(strFromU8(content)).reduce((text, shape) => text.replace(shape, ''), strFromU8(content))) : content]));
  const without = await fromPptx(zipSync(edited));
  assert.deepEqual(without.slides.map(({design}) => design?.background), [undefined, undefined, undefined]);
}
// An overlay of the author's and the automatic scrim stay on the slide and come back as part of the background.
{
  const overlay = {color: 'dark1', opacity: 0.1}, cover = {src: 'https://cdn.example/a.svg', drawing: {light: svg('<rect width="1600" height="900" fill="var(--dark2)" fill-opacity="0.7"/>')}};
  const input = {...deck([slide({background: {image: {src: 'asset:hills', overlay}}}), slide({background: 'asset:cover'})]), assets: {...assets, cover}};
  const bytes = await toPptx(input, {onDiagnostic});
  assert.match(strFromU8(unzipSync(bytes)['ppt/slides/slide2.xml']), /name="OPF background scrim/);
  const back = await fromPptx(bytes, {onDiagnostic});
  assert.deepEqual(back.slides.map(({design}) => design.background), [{image: {src: 'asset:hills', overlay}}, 'asset:cover']);
  assert.deepEqual(back.slides.map(({bullets, blocks, shapes: list}) => [bullets, blocks, list]), [[['One', 'Two'], undefined, undefined], [['One', 'Two'], undefined, undefined]]);
}
// A setting of the picture as a whole draws the picture, in the slide's colors.
for (const image of [{opacity: 0.5}, {recolor: 'grayscale'}, {alt: 'Hills'}]) {
  const input = deck([slide({background: {image: {src: 'asset:hills', ...image}}})]), bytes = await toPptx(input, {onDiagnostic}), parts = unzipSync(bytes);
  assert.ok(Object.values(read(parts, /ppt\/slide(?:s|Layouts|Masters)\/[^/]+\.xml$/)).every(xml => !xml.includes('OPF background drawing')));
  assert.ok(Object.keys(parts).some(path => /media\/.*\.png$/.test(path)));
  const [xml] = Object.values(read(parts, /ppt\/slides\/slide1\.xml$/));
  assert.ok(xml.includes('name="OPF background slides.0"') && !/<p:bgPr><a:blipFill/.test(xml), 'a picture over the slide color: PowerPoint shows white behind a clear background fill');
  assert.deepEqual((await fromPptx(bytes, {onDiagnostic})).slides[0].design.background, {image: {src: 'asset:hills', ...image}});
}
// A drawing covers the slide and does not tile: native shapes, and the setting comes back.
{
  const tiled = {image: {src: 'asset:hills', fit: 'tile'}}, bytes = await toPptx(deck([slide({background: tiled})]), {onDiagnostic});
  assert.ok(Object.values(read(unzipSync(bytes), /ppt\/slide(?:s|Layouts|Masters)\/[^/]+\.xml$/)).some(xml => shapes(xml).length));
  assert.deepEqual((await fromPptx(bytes, {onDiagnostic})).slides[0].design.background, tiled);
}
// An image block: one group of native shapes over a clear panel, which is that block again on import, also after a change to the slide's text.
{
  const image = {src: 'asset:hills', alt: 'Hills', fit: 'contain'}, block = {title: 'Where we stand', blocks: [{image}, {bullets: ['One', 'Two']}]};
  const input = deck([block, {...block, design: {variant: 'dark1'}}]), bytes = await toPptx(input, {onDiagnostic}), parts = unzipSync(bytes);
  const [day, night] = [1, 2].map(number => strFromU8(parts[`ppt/slides/slide${number}.xml`]));
  assert.match(day, /<p:grpSp><p:nvGrpSpPr><p:cNvPr id="\d+" name="OPF image drawing 1 group" descr="Hills"\/>/);
  assert.equal(day.match(/name="OPF image drawing 1 mark \d+"/g).length, 2);
  assert.match(day, /name="OPF image drawing 1 mark 1"[\s\S]*?<a:schemeClr val="accent1"><a:alpha val="40000"\/>/);
  assert.match(night, /name="OPF image drawing 2 mark 1"[\s\S]*?<a:gradFill/);
  assert.ok(Object.keys(parts).every(path => !/media\//.test(path)));
  assert.deepEqual((await fromPptx(bytes, {onDiagnostic})).slides.map(({blocks}) => blocks[0]), [{image}, {image}]);
  parts['ppt/slides/slide1.xml'] = strToU8(day.replace('>One<', '>Uno<'));
  const edited = await fromPptx(zipSync(parts), {onDiagnostic});
  assert.deepEqual([edited.slides[0].blocks[0], edited.slides[0].blocks[1].bullets], [{image}, ['Uno', 'Two']]);
  assert.deepEqual(edited.assets.hills.drawing, {light, dark});
}
// Dots that touch are paths of their own, since a path is empty where it overlaps itself; a line of some length stays a line.
{
  const drawn = async d => {
    const lines = {src: 'https://cdn.example/a.svg', drawing: {light: svg(`<path d="${d}" fill="none" stroke="var(--accent2)" stroke-width="4" stroke-linecap="round"/>`)}};
    const parts = unzipSync(await toPptx({...deck([slide()], {background: 'asset:lines'}), assets: {lines}}, {onDiagnostic}));
    return Object.values(read(parts, /slide(?:Master|Layout)s\/[^/]*\.xml$/)).flatMap(shapes)[0];
  };
  const dots = await drawn('M100 100h.1M102 100h.1M200 100h.1M200 100h.1');
  assert.deepEqual([...dots.matchAll(/<a:path .*?<\/a:path>/g)].map(([path]) => path.match(/<a:moveTo>/g).length), [2, 1]);
  assert.match(await drawn('M100 100h.1M200 100h9'), /<a:noFill\/><a:ln w="\d+" cap="rnd"><a:solidFill><a:schemeClr val="accent2"\/><\/a:solidFill>/);
}
// What a group of shapes cannot do keeps the picture: a crop, a treatment, a mark past the drawing's edge.
{
  const wide = {src: 'https://cdn.example/a.svg', drawing: {light: svg('<path d="M-80 0H1600V900Z" fill="var(--accent1)"/>')}};
  const blocks = [{image: {src: 'asset:hills', fit: 'cover'}}, {image: {src: 'asset:hills', fit: 'contain', opacity: 0.5}}, {image: {src: 'asset:wide', fit: 'contain'}}];
  const parts = unzipSync(await toPptx({...deck(blocks.map(block => ({title: 'Where we stand', blocks: [block]}))), assets: {...assets, wide}}, {onDiagnostic}));
  for (const xml of Object.values(read(parts, /ppt\/slides\/slide\d+\.xml$/))) assert.ok(xml.includes('<p:pic>') && !xml.includes('OPF image drawing'));
}
assert.deepEqual(report, []);

// SVG's gradient in a stretched box: PowerPoint's angle has the same lines of equal color, and a part of the run gets the stops it shows.
const stops = [{position: 0}, {position: 1}], positions = gradient => gradient.stops.map(stop => Math.round(stop.position * 1000) / 1000);
const diagonal = boxGradient({from: [0, 0], to: [1, 1], stops}, {width: 1600, height: 900});
assert.equal(Math.round(diagonal.angle * 10) / 10, 60.6);
assert.deepEqual(positions(diagonal), [0, 1]);
const back = boxGradient({from: [1, 1], to: [0, 0], stops}, {width: 1600, height: 900});
assert.equal(Math.round(back.angle * 10) / 10, 240.6);
const half = boxGradient({from: [0.25, 0], to: [0.75, 0], stops}, {width: 100, height: 100});
assert.deepEqual([half.angle, positions(half)], [0, [0.25, 0.75]]);
console.log('background drawing: theme colors, layouts and master, import, pictures of a setting');
