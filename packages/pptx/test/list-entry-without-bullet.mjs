// A list entry with `bullet: "none"` draws no bullet and no number, and comes back from PowerPoint.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const plain = (text, level) => ({text, ...(level ? {level} : {}), bullet: 'none'});
const items = [plain('Lead'), 'One', {text: 'Below', level: 1}, plain('Aside', 1), plain('Middle'), 'Two', plain('End')];
const markers = xml => [...xml.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].map(([p]) => [p.match(/<a:t>([^<]*)/)?.[1], p.match(/<a:bu(None|Char|AutoNum)\b/)?.[1], p.match(/startAt="(\d+)"/)?.[1]]);
const listOf = slide => slide.list ? slide : slide.blocks.find(block => block.list);

for (const numbering of [undefined, 'numbers']) {
  const bytes = await toPptx({name: 'Lists', slides: [{title: 'Title', list: items, ...(numbering ? {numbering} : {})}]}, {seed: 1});
  const marker = numbering ? 'AutoNum' : 'Char';
  assert.deepEqual(markers(strFromU8(unzipSync(bytes)['ppt/slides/slide1.xml'])).slice(1), [['Lead', 'None', undefined], ['One', marker, undefined], ['Below', marker, undefined],
    ['Aside', 'None', undefined], ['Middle', 'None', undefined], ['Two', marker, numbering ? '2' : undefined], ['End', 'None', undefined]]);
  const back = listOf((await fromPptx(bytes)).slides[0]);
  assert.deepEqual(back.list, items);
  assert.equal(back.numbering, numbering);
}

// A text box of another program: one shape with plain, bulleted and empty paragraphs.
const parts = unzipSync(await toPptx({name: 'Plain', slides: [{title: 'One', text: 'Words'}]}));
for (const path of Object.keys(parts)) {
  if (/tags\/|customXml|docProps\/custom/.test(path)) delete parts[path];
  else if (/\.(?:xml|rels)$/.test(path)) parts[path] = strToU8(strFromU8(parts[path]).replace(/<Relationship\b[^>]*(?:tags|customXml|custom-properties)[^>]*\/>/g, '')
    .replace(/<Override\b[^>]*(?:tags|customXml|custom\.xml)[^>]*\/>/g, '').replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/name="OPF /g, 'name="'));
}
const slide = strFromU8(parts['ppt/slides/slide1.xml']);
const paragraph = (text, bullet) => `<a:p><a:pPr>${bullet ?? '<a:buNone/>'}</a:pPr>${text ? `<a:r><a:rPr lang="en-US"/><a:t>${text}</a:t></a:r>` : ''}</a:p>`;
const read = async paragraphs => {
  const shape = `<p:sp><p:nvSpPr><p:cNvPr id="90" name="Box"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="609600" y="1600200"/><a:ext cx="9000000" cy="4000000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs.join('')}</p:txBody></p:sp>`;
  const list = listOf((await fromPptx(zipSync({...parts, 'ppt/slides/slide1.xml': strToU8(slide.replace(/<p:sp>[\s\S]*<\/p:sp>/, shape))}))).slides[0]);
  const text = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(text).join('') : text(value.text ?? '');
  return {entries: list.list.map(item => [text(item), item.bullet, item.start]), numbering: list.numbering};
};
const dot = '<a:buChar char="&#x2022;"/>', number = '<a:buAutoNum type="arabicPeriod"/>';
assert.deepEqual((await read([paragraph(''), paragraph('Lead'), paragraph('One', dot), paragraph(''), paragraph('Next'), paragraph('Two', dot), paragraph('')])).entries,
  [['Lead', 'none', undefined], ['One', undefined, undefined], ['', 'none', undefined], ['Next', 'none', undefined], ['Two', undefined, undefined]]);
// PowerPoint starts counting again after a plain paragraph.
assert.deepEqual(await read([paragraph('Lead'), paragraph('One', number), paragraph('Next'), paragraph('Again', number)]),
  {entries: [['Lead', 'none', undefined], ['One', undefined, undefined], ['Next', 'none', undefined], ['Again', undefined, 1]], numbering: 'numbers'});
console.log('List entries without a bullet passed.');
