// A PowerPoint file may hold a shape OPF's schema has no room for: LibreOffice writes a negative text margin where the text is taller
// than its shape, and any application can make a shape wider than 10 to 1. The importer takes the nearest value the format can hold and
// reports it, instead of refusing the whole deck with invalid-import-opf (four files of the LibreOffice qualification run of 2026-12-27).
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../src/index.js';

const saved = async (deck, change) => {
  const files = unzipSync(await toPptx(deck));
  // Another application's copy: the names stay, OPF's stored tags are gone.
  for (const name of Object.keys(files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))) {
    files[name] = strToU8(change(strFromU8(files[name]).replace(/<p:custDataLst>.*?<\/p:custDataLst>/gs, '')));
  }
  return zipSync(files);
};
const read = async bytes => {
  const diagnostics = [];
  const deck = await fromPptx(bytes, {onDiagnostic: item => diagnostics.push(item)});
  return {deck, dropped: diagnostics.filter(item => item.code === 'shape-property-dropped').map(item => item.property)};
};
const find = (node, test) => {
  if (!node || typeof node !== 'object') return undefined;
  if (test(node)) return node;
  for (const value of Object.values(node)) { const found = find(value, test); if (found) return found; }
  return undefined;
};

// 1. A negative margin above and below: zero on those sides, the others kept, and one report.
{
  const deck = {name: 'Margins', slides: [{title: 'One', shapes: [{x: 0.2, y: 0.4, width: 0.3, height: 0.2, shape: 'rect', text: 'Inside', padding: 12}]}]};
  let changed = 0;
  const {deck: imported, dropped} = await read(await saved(deck, xml => xml.replace(/<a:bodyPr\b[^>]*lIns="114300"[^>]*>/g, tag => { changed += 1; return tag.replace(/tIns="[^"]*"/, 'tIns="-45360"').replace(/bIns="[^"]*"/, 'bIns="-45360"'); })));
  assert.equal(changed, 1, 'the shape with the 12 px margin was changed');
  assert.deepEqual(find(imported.slides[0], node => node.padding !== undefined)?.padding, {top: 0, bottom: 0, start: 12, end: 12});
  assert.deepEqual(dropped.filter(property => property.includes('margin')), ['text margin outside 0 to 200']);
}

// 2. A shape block 20 times as wide as tall: the widest proportions the format holds, and one report.
{
  const deck = {name: 'Strip', slides: [{title: 'One', blocks: [{shape: 'rect', aspectRatio: 10}]}]};
  let changed = 0;
  const {deck: imported, dropped} = await read(await saved(deck, xml => xml.replace(/(name="OPF shape [^"]*".*?<a:ext cx=")(\d+)(" cy=")(\d+)"/s, (all, head, cx, middle) => { changed += 1; return `${head}${cx}${middle}${Math.round(cx / 20)}"`; })));
  assert.equal(changed, 1, 'the shape was made flatter');
  assert.equal(find(imported.slides[0], node => node.aspectRatio !== undefined)?.aspectRatio, 10);
  assert.deepEqual(dropped.filter(property => property.includes('proportions')), ['proportions wider than 10 to 1']);
}
