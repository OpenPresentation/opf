// Characters a file writes indirectly import as the characters they show: numeric references, and a symbol typed into ordinary text, which
// is a private-use code whose `a:sym` names the symbol font.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const parts = unzipSync(await toPptx({name: 'Symbols', slides: [{title: 'One', text: 'Words'}]}));
const slide = strFromU8(parts['ppt/slides/slide1.xml']);
async function read(properties, text) {
  parts['ppt/slides/slide1.xml'] = strToU8(slide.replace(/<a:r>(?:(?!<\/a:r>)[\s\S])*Words<\/a:t><\/a:r>/, `<a:r><a:rPr lang="en-US">${properties}</a:rPr><a:t>${text}</a:t></a:r>`));
  return JSON.stringify((await fromPptx(zipSync(parts), {metadata: false})).slides);
}
const wingdings = '<a:sym typeface="Wingdings" pitchFamily="2" charset="2"/>';
assert.match(await read(wingdings, 'air \uf0e0 legs'), /air → legs/);
assert.match(await read(wingdings, 'air &#xF0E0; &#38; legs'), /air → & legs/, 'numeric references too');
assert.match(await read(`<a:latin typeface="Wingdings"/>${wingdings}`, '\uf0e0'), /\uf0e0/, 'a run set in the symbol font keeps its codes');
assert.match(await read('', 'air \uf0e0'), /air \uf0e0/, 'without a symbol font nobody knows what the code shows');
assert.match(await read('', 'it&#8217;s 1 &#60; 2 &#x26; &amp;#38;'), /it’s 1 < 2 & &#38;/);
console.log('Characters written as references or symbol codes passed.');
