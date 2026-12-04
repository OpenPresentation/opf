// I6 (decks study, native testing): a PowerPoint save rewrites parts of an OPF export without changing what they show, and the importer's
// provenance checks compare after normalizing those rewrites:
// - a chart's cached number format codes PowerPoint does not show (it rewrote `$#,##0"k"` to `\$#,##0"k"` and, on series whose labels
//   are hidden, to `General`): the chart data record also stores the cached values without their codes (chartValuesEvidence);
// - a line break in a cached category, written LF by the export and CR LF by PowerPoint: the chart highlight that names it stays;
// - a table's shared cell edges, which PowerPoint makes one line (the left or upper cell's wins): the evidence reads each shared edge
//   from the left or upper cell;
// - a background picture's crop with zero edges (`l="0" r="0"`), which PowerPoint drops, and the whitespace between elements.
// A real change still counts: other values, a cached code a chart shows (sourceLinked="1"), another border, another crop.
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';
import {chartEvidence, chartValuesEvidence} from '../dist/data-provenance.js';

const read = async files => {
  const diagnostics = [];
  const imported = await fromPptx(zipSync(files), {onDiagnostic: item => diagnostics.push(item)});
  return {imported, diagnostics};
};
const codes = diagnostics => diagnostics.map(item => item.code).filter(code => /provenance|reference-changed/.test(code));
const edit = (files, pattern, change) => {
  const next = {...files};
  let count = 0;
  for (const path of Object.keys(files).filter(name => pattern.test(name))) {
    const before = strFromU8(files[path]), after = change(before);
    if (after !== before) { next[path] = strToU8(after); count++; }
  }
  return {files: next, count};
};
// A 4 by 1 gray PNG: wider than the slide, so a cover fit crops its left and right and leaves top and bottom at zero.
const chunk = (type, body) => {
  const length = Buffer.alloc(4), crc = Buffer.alloc(4), head = Buffer.concat([Buffer.from(type, 'ascii'), body]);
  length.writeUInt32BE(body.length);
  crc.writeUInt32BE(zlib.crc32(head));
  return Buffer.concat([length, head, crc]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(4, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 0;
const png = new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 128, 128, 128, 128]))), chunk('IEND', Buffer.alloc(0))]));
const withPictures = {imageResolver: src => (src.endsWith('.png') ? {data: png, mediaType: 'image/png'} : undefined)};

// 1. Chart caches: PowerPoint's rewrite of codes it does not show keeps the record; the authored formats return.
{
  const chart = {type: 'stacked-bar', legend: 'none', data: {columns: ['Team', {name: 'Plan', format: '$#,##0"k"'}, {name: 'Actual', format: '$#,##0"k"'}], rows: [['North', 120, 95], ['South', 80, 102]]}};
  const files = unzipSync(await toPptx({name: 'Formats', slides: [{title: 'Spend', chart}]}));
  const {files: saved, count} = edit(files, /^ppt\/charts\/chart\d+\.xml$/, xml => {
    let series = 0;
    return xml.replace(/<c:formatCode>([^<]*)<\/c:formatCode>/g, (_match, code) => `<c:formatCode>${series++ === 0 ? code.replace(/^\$/, '\\$') : 'General'}</c:formatCode>`);
  });
  assert.equal(count, 1);
  const {imported, diagnostics} = await read(saved);
  assert.deepEqual(codes(diagnostics), [], 'no chart-data-provenance-changed');
  assert.deepEqual(imported.slides[0].chart.data, chart.data, 'the authored data and formats return');
  // A chart that shows a cached code (sourceLinked="1") still counts the code as evidence.
  const part = (code, linked) => `<c:chartSpace><c:numFmt formatCode="General" sourceLinked="${linked}"/><c:ser><c:val><c:numRef><c:numCache><c:formatCode>${code}</c:formatCode><c:pt idx="0"><c:v>12</c:v></c:pt></c:numCache></c:numRef></c:val></c:ser></c:chartSpace>`;
  assert.equal(chartValuesEvidence(part('0.0', 0)), chartValuesEvidence(part('General', 0)), 'a code nothing shows is not evidence');
  assert.equal(chartValuesEvidence(part('0.0', 1)), undefined, 'a part that shows its cached codes has no values-only form');
  assert.notEqual(chartEvidence(part('0.0', 0)), chartEvidence(part('General', 0)), 'the full form still holds the codes');
  assert.notEqual(chartValuesEvidence(part('0.0', 0)), chartValuesEvidence(part('0.0', 0).replace('<c:v>12</c:v>', '<c:v>13</c:v>')), 'a value change is a change');
  // Values edited after the save are still a data change.
  const {files: edited} = edit(saved, /^ppt\/charts\/chart\d+\.xml$/, xml => xml.replace('<c:v>120</c:v>', '<c:v>121</c:v>'));
  assert.deepEqual(codes((await read(edited)).diagnostics), ['chart-data-provenance-changed']);
}

// 2. A category with a line break, cached CR LF by PowerPoint: the highlight that names it returns.
{
  const chart = {type: 'column', legend: 'none', highlight: {categories: ['Search\nqueries']}, data: {columns: ['Source', 'Visits'], rows: [['Direct\nvisits', 40], ['Search\nqueries', 75], ['Referrals', 22]]}};
  const files = unzipSync(await toPptx({name: 'Breaks', slides: [{title: 'Sources', chart}]}));
  const {files: saved, count} = edit(files, /^ppt\/charts\/chart\d+\.xml$/, xml => xml.replace(/<c:v>([^<]*)\n([^<]*)<\/c:v>/g, '<c:v>$1&#13;\n$2</c:v>'));
  assert.equal(count, 1, 'the cached categories carry their line breaks');
  const {imported, diagnostics} = await read(saved);
  assert.deepEqual(codes(diagnostics), []);
  assert.deepEqual(imported.slides[0].chart.highlight, chart.highlight, 'the highlight returns');
}

// 3. A table whose neighboring cells state different lines for their shared edge: PowerPoint keeps the left (upper) cell's.
{
  const line = {width: 1, color: '#2E6F95'}, none = {width: 0};
  const cell = (value, borders) => ({value, style: {borders}});
  const table = {columns: ['Item', 'Plan', 'Actual'], rows: [
    [cell('Travel', {right: none}), cell(120, {left: line, right: none}), cell(95, {left: line})],
    [cell('Venue', {top: none, right: none}), cell(80, {top: line, left: line}), cell(102, {top: line, left: line})]
  ]};
  const files = unzipSync(await toPptx({name: 'Edges', slides: [{title: 'Costs', table}]}));
  const slide = Object.keys(files).find(path => /^ppt\/slides\/slide\d+\.xml$/.test(path));
  // PowerPoint's rule on the exported XML: each right cell's a:lnL becomes its left neighbor's a:lnR, each lower cell's a:lnT its upper
  // neighbor's a:lnB, and every a:gridCol and a:tr gains its a16 identity extension.
  const xml = strFromU8(files[slide]);
  const rows = [...xml.matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)].map(match => [...match[0].matchAll(/<a:tc\b[\s\S]*?<\/a:tc>/g)].map(cellMatch => cellMatch[0]));
  const lineOf = (tc, side) => tc.match(new RegExp(`<a:${side}\\b[^>]*?(?:/>|>[\\s\\S]*?</a:${side}>)`))?.[0];
  let changed = 0;
  const synced = rows.map((cells, r) => cells.map((tc, c) => {
    let next = tc;
    const share = (edge, neighbor, side) => {
      const winner = neighbor && lineOf(neighbor, side)?.replace(new RegExp(`a:${side}\\b`, 'g'), `a:${edge}`);
      const own = lineOf(next, edge);
      if (winner && own && winner !== own) { next = next.replace(own, winner); changed++; }
    };
    if (c > 0) share('lnL', cells[c - 1], 'lnR');
    if (r > 0) share('lnT', rows[r - 1][c], 'lnB');
    return next;
  }));
  assert.ok(changed > 0, 'the export states different lines for some shared edges');
  let savedXml = xml;
  rows.flat().forEach((tc, index) => { savedXml = savedXml.replace(tc, synced.flat()[index]); });
  savedXml = savedXml.replace(/<a:gridCol w="(\d+)"\/>/g, (_match, width) => `<a:gridCol w="${width}"><a:extLst><a:ext uri="{9D8B030D-6E8A-4147-A177-3AD203B41FA5}"><a16:colId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" val="1000"/></a:ext></a:extLst></a:gridCol>`);
  const {imported, diagnostics} = await read({...files, [slide]: strToU8(savedXml)});
  assert.deepEqual(codes(diagnostics), [], 'no table-data-provenance-changed');
  assert.deepEqual(imported.slides[0].table.rows.map(row => row.map(entry => entry?.value ?? entry)), table.rows.map(row => row.map(entry => entry.value)));
  // Another line on a shared edge (the winner changed) is still an edit.
  const recolored = savedXml.replace(/(<a:lnR\b[^>]*>[\s\S]*?<a:srgbClr val=")[0-9A-F]{6}/, '$1FF0000');
  if (recolored !== savedXml) assert.ok(codes((await read({...files, [slide]: strToU8(recolored)})).diagnostics).length > 0, 'a changed shared edge is reported');
}

// 4. A background picture's crop with zero edges, which PowerPoint drops: the slide background returns.
{
  const deck = {name: 'Crop', slides: [{title: 'Over a picture', design: {background: {type: 'image', src: 'pictures/wide.png', alt: 'A wide texture', fit: 'cover'}}, text: 'Text over the picture.'}]};
  const files = unzipSync(await toPptx(deck, withPictures));
  const {files: saved, count} = edit(files, /^ppt\/slides\/slide\d+\.xml$/, xml => xml.replace(/<a:srcRect\b([^>]*)\/>/g, (_match, attributes) => `<a:srcRect${attributes.replace(/\s[ltrb]="0"/g, '')}/>`).replace(/>\s+</g, '><'));
  assert.equal(count, 1);
  assert.match(strFromU8(files[Object.keys(files).find(path => /^ppt\/slides\/slide1\.xml$/.test(path))]), /<a:srcRect\b[^>]*\b[ltrb]="0"/, 'the export writes zero crop edges');
  const {imported, diagnostics} = await read(saved);
  assert.deepEqual(codes(diagnostics), [], 'no design-reference-changed');
  assert.equal(imported.slides[0].design?.background?.alt, 'A wide texture');
  assert.equal(imported.slides[0].design?.background?.fit, 'cover');
}

console.log('import-powerpoint-rewrites passed: rewritten chart caches, CRLF text, shared table edges and zero crop edges keep their records.');
