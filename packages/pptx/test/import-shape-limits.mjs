// A PowerPoint file may hold a shape OPF's schema has no room for: LibreOffice writes a negative text margin where the text is taller
// than its shape. The importer takes the nearest value the format can hold and reports it, instead of refusing the whole deck with
// invalid-import-opf (LibreOffice qualification run of 2026-12-27). A shape wider than 10 to 1 keeps its size: test of opf#1976.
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

// A negative margin above and below: zero on those sides, the others kept, and one report.
{
  const deck = {name: 'Margins', slides: [{title: 'One', shapes: [{x: 0.2, y: 0.4, width: 0.3, height: 0.2, shape: {name: 'rectangle', padding: 12}, text: 'Inside'}]}]};
  let changed = 0;
  const {deck: imported, dropped} = await read(await saved(deck, xml => xml.replace(/<a:bodyPr\b[^>]*lIns="114300"[^>]*>/g, tag => { changed += 1; return tag.replace(/tIns="[^"]*"/, 'tIns="-45360"').replace(/bIns="[^"]*"/, 'bIns="-45360"'); })));
  assert.equal(changed, 1, 'the shape with the 12 px margin was changed');
  assert.deepEqual(find(imported.slides[0], node => node.padding !== undefined)?.padding, {top: 0, bottom: 0, start: 12, end: 12});
  assert.deepEqual(dropped.filter(property => property.includes('margin')), ['text margin outside 0 to 200']);
}
