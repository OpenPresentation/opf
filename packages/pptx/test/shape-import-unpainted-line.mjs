// opf#1977: Keynote saves "no outline" as a line with a width and corners but no paint. Without a style that paints it, no app draws that line, and
// the import must not invent a dark one. A line that a p:style paints keeps its color and the width the shape states.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const part = 'ppt/slides/slide1.xml';
const entries = unzipSync(await toPptx({slides: [{title: 'Cards', shapes: [{shape: {name: 'rectangle', style: 'none', fill: 'accent2', stroke: {color: 'accent1', width: 2}}, x: 0.1, y: 0.4, width: 0.2, height: 0.3}]}]}, {provenance: false}));
const read = async change => {
  const xml = strFromU8(entries[part]), next = change(xml);
  assert.notEqual(next, xml);
  return (await fromPptx(zipSync({...entries, [part]: strToU8(next)}))).slides[0].shapes[0].shape?.stroke;
};
const line = /<a:ln\b[^>]*>(?:(?!<\/a:ln>)[\s\S])*?accent1[\s\S]*?<\/a:ln>/;
for (const ln of ['<a:ln w="12700" cap="flat"><a:miter lim="400000"/></a:ln>', '<a:ln w="12700"/>', '<a:ln><a:round/></a:ln>']) assert.equal(await read(xml => xml.replace(line, ln)), undefined, ln);
const style = '<p:style><a:lnRef idx="1"><a:schemeClr val="accent3"/></a:lnRef><a:fillRef idx="0"><a:schemeClr val="accent3"/></a:fillRef><a:effectRef idx="0"><a:schemeClr val="accent3"/></a:effectRef><a:fontRef idx="minor"/></p:style>';
const styled = await read(xml => xml.replace(line, '<a:ln w="38100"/>').replace(/(<p:sp>(?:(?!<\/p:sp>)[\s\S])*?name="OPF shape[^"]*"(?:(?!<\/p:sp>)[\s\S])*?<\/p:spPr>)/, `$1${style}`));
assert.deepEqual([styled?.color, styled?.width], ['accent3', 4]);
console.log('shape-import-unpainted-line: a line without paint is no line.');
