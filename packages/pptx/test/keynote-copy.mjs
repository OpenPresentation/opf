// A file that Keynote saved again: an equation stands in its paragraph without mc:AlternateContent, and the label of a chart's bracket is a
// group in the chart's group. Also a chart that a person put in a group of their own.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';

const chart = {type: 'column', data: {columns: ['Quarter', 'North'], rows: [['Q1', 10], ['Q2', 14], ['Q3', 22]]}};
const deck = {name: 'Copy', slides: [
  {title: 'Blocks', blocks: [{text: 'First, the text.'}, {chart: {...chart, comparisons: [{from: 'Q1', to: 'Q3'}]}}], reveal: 'blocks'},
  {title: 'Alone', math: 'x = \\frac{1}{2}'},
  {title: ['Months, ', {math: '\\frac{1}{c}'}], text: ['A loss of ', {math: 'c'}, ' a month.']},
  {title: 'Grouped', chart},
]};
const parts = unzipSync(new Uint8Array(await toPptx(deck, {provenance: false})));
const slide = index => `ppt/slides/slide${index}.xml`;
const edit = (index, change) => { const before = strFromU8(parts[slide(index)]), after = change(before); assert.notEqual(after, before, `slide ${index} is edited`); parts[slide(index)] = strToU8(after); };
const box = /<a:off x="(\d+)" y="(\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/;
const group = (name, inner, [, x, y, cx, cy], child) => `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="990" name="${name}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/><a:chOff x="0" y="0"/><a:chExt cx="${child[0]}" cy="${child[1]}"/></a:xfrm></p:grpSpPr>${inner}</p:grpSp>`;

for (const index of [2, 3]) edit(index, xml => xml.replace(/<mc:AlternateContent\b[^>]*>\s*<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>[\s\S]*?<\/mc:AlternateContent>/g, (_all, choice) => choice.replace(/<a14:m>/g, '<a14:m> ')));
edit(1, xml => xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*name="OPF chart 1 comparison 1 label"[\s\S]*?<\/p:sp>/, shape => {
  const own = box.exec(shape);
  return group('OPF chart 1 comparison 1 label', shape.replace('OPF chart 1 comparison 1 label', 'Rounded Rectangle').replace(own[0], `<a:off x="0" y="0"/><a:ext cx="${own[3]}" cy="${own[4]}"/>`), own, [own[3], own[4]]);
}));
// Half the size inside the group, as after somebody dragged the group larger.
edit(4, xml => xml.replace(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/, frame => {
  const own = box.exec(frame);
  return group('Group 7', frame.replace(own[0], `<a:off x="0" y="0"/><a:ext cx="${Math.round(own[3] / 2)}" cy="${Math.round(own[4] / 2)}"/>`), own, [Math.round(own[3] / 2), Math.round(own[4] / 2)]);
}));

const read = async files => { const codes = []; return {slides: (await fromPptx(zipSync(files), {onDiagnostic: item => codes.push(item.code)})).slides, codes}; };
const mathOf = value => value === null || typeof value !== 'object' ? [] : Object.entries(value).flatMap(([key, entry]) => key === 'math' ? [entry] : mathOf(entry));
const {slides, codes} = await read(parts);
const blocks = slides[0].blocks, drawn = blocks.find(block => block.chart);
assert.deepEqual(drawn.chart.data, chart.data);
assert.deepEqual(drawn.chart.comparisons, [{from: 'Q1', to: 'Q3'}]);
assert.deepEqual(blocks.map(block => [block.chart ? 'chart' : 'text', block.reveal.step]).sort(), [['chart', 2], ['text', 1]]);
assert.deepEqual(slides.slice(1, 3).map(mathOf), [['x=\\frac{1}{2}'], ['\\frac{1}{c}', 'c']]);
assert.deepEqual((slides[3].chart ?? slides[3].blocks.find(block => block.chart).chart).data, chart.data, 'a chart in a group of any name is read');
assert.ok(!codes.includes('grouped-text-reflow') && !codes.includes('math-equation-flattened'), String(codes));

// An equation that is too long for the format is read as words and reported, not lost.
edit(2, xml => xml.replace(/<m:oMath\b[^>]*>[\s\S]*?<\/m:oMath>/, `<m:oMath><m:r><m:t>${'q+'.repeat(6000)}q</m:t></m:r></m:oMath>`));
const odd = await read(parts);
assert.deepEqual(mathOf(odd.slides[1]), []);
assert.match(JSON.stringify(odd.slides[1]), /q\+q\+q/);
assert.ok(odd.codes.includes('math-equation-flattened'), String(odd.codes));
console.log("Keynote's copy: equations without a frame, a chart with a grouped label, and a chart in any group.");
