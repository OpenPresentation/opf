// PowerPoint's content placeholder (`<p:ph idx="1"/>`, no type) states no bullets of its own: they come from the layout and the slide master's body style.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const parts = unzipSync(await toPptx({name: 'Plain', slides: [{title: 'One', text: 'Words'}]}));
const edit = (path, change) => { parts[path] = strToU8(change(strFromU8(parts[path]))); };
for (const path of Object.keys(parts)) {
  if (/tags\/|customXml|docProps\/custom/.test(path)) delete parts[path];
  else if (/\.(?:xml|rels)$/.test(path)) edit(path, xml => xml.replace(/<Relationship\b[^>]*(?:tags|customXml|custom-properties)[^>]*\/>/g, '').replace(/<Override\b[^>]*(?:tags|customXml|custom\.xml)[^>]*\/>/g, '')
    .replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/name="OPF /g, 'name="'));
}
assert.match(strFromU8(parts['ppt/slideMasters/slideMaster1.xml']), /<p:bodyStyle>[\s\S]*?<a:buChar/);
const frame = '<a:xfrm><a:off x="609600" y="1600200"/><a:ext cx="10972800" cy="4525963"/></a:xfrm>';
const paragraph = (text, properties = '') => `<a:p>${properties}${text ? `<a:r><a:rPr lang="en-US"/><a:t>${text}</a:t></a:r>` : ''}</a:p>`;
const slide = strFromU8(parts['ppt/slides/slide1.xml']);
async function read(placeholder, paragraphs, options) {
  const shape = `<p:sp><p:nvSpPr><p:cNvPr id="90" name="Content"/><p:cNvSpPr/><p:nvPr>${placeholder}</p:nvPr></p:nvSpPr><p:spPr>${frame}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`;
  parts['ppt/slides/slide1.xml'] = strToU8(slide.replace(/<p:sp>[\s\S]*<\/p:sp>/, shape));
  const [{bullets, list: items, text, blocks = [{list: items, bullets, text}]}] = (await fromPptx(zipSync(parts), options)).slides;
  const plain = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(plain).join('') : value.text === undefined ? '' : plain(value.text);
  return blocks.map(block => (block.list ?? block.bullets)?.map(entry => [plain(entry), entry.level ?? 0]) ?? plain(block.text))[0];
}
const content = '<p:ph idx="1"/>', two = paragraph('First') + paragraph('Below', '<a:pPr lvl="1"/>');
for (const options of [undefined, {arrangement: 'restyle'}]) assert.deepEqual(await read(content, two, options), [['First', 0], ['Below', 1]]);
assert.equal(typeof await read('', two), 'string', 'a text box has no master bullets');
const none = '<a:pPr marL="0" indent="0"><a:buNone/></a:pPr>';
assert.equal(typeof await read(content, paragraph('First', none) + paragraph('Second', none)), 'string', 'a paragraph can switch them off');
assert.equal(typeof await read(content, paragraph('') + paragraph('Words', none)), 'string', 'an empty paragraph shows no bullet');
console.log('Bullets of the content placeholder passed.');
