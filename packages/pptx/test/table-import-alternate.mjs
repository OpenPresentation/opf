// PowerPoint wraps the entire table when it contains an equation. A direct frame's
// ordinal excludes these wrappers, even when the wrapper comes before it.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../src/index.js';
import {cellValue} from './table-values.js';

const wrapped = {table: {rows: [['Equation', 'Neighbour'], ['Below', 'Last']]}};
const ordinary = {table: {rows: [['Other', 'Table']]}};
const cases = [
  {blocks: [wrapped]},
  {blocks: [wrapped, ordinary]},
  {blocks: [ordinary, wrapped]},
  {blocks: [wrapped], noText: true},
  {blocks: [wrapped], fallbackOnly: true},
];
const slides = cases.map(({blocks}) => ({blocks, composition: {mode: 'column'}}));
const entries = unzipSync(await toPptx({slides}, {provenance: false}));
for (const [i, {blocks, noText, fallbackOnly}] of cases.entries()) {
  const path = `ppt/slides/slide${i + 1}.xml`;
  const frames = strFromU8(entries[path]).match(/<p:graphicFrame\b[\s\S]*?<\/p:graphicFrame>/g);
  const frame = frames[blocks.indexOf(wrapped)];
  const math = noText ? '' : '<m:r><m:t>x</m:t></m:r><m:r><m:t>+1</m:t></m:r>';
  const choice = fallbackOnly ? '<p:sp/>' : frame.replace(/<a:r>[\s\S]*?<\/a:r>/,
    `<a14:m><m:oMathPara><m:oMath>${math}</m:oMath></m:oMathPara></a14:m>`);
  // The fallback has a picture fill and different text. Put it on the other
  // side of the ordinary table so mixing the two frames also changes order.
  const fallback = frame.replace(/<a:r>[\s\S]*?<\/a:r>/, '').replace(/<a:tcPr\b[^>]*>[\s\S]*?<\/a:tcPr>/,
    '<a:tcPr><a:blipFill><a:blip/></a:blipFill></a:tcPr>').replace('Neighbour', 'Fallback')
    .replace(/<a:off [^>]+\/>/, `<a:off x="0" y="${blocks[0] === wrapped ? 6200000 : 0}"/>`);
  const alternate = `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
    xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
    <mc:Choice Requires="a14">${choice}</mc:Choice><mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`;
  entries[path] = strToU8(strFromU8(entries[path]).replace(frame, alternate));
}

const diagnostics = [];
const imported = await fromPptx(zipSync(entries), {onDiagnostic: d => diagnostics.push(d)});
const plain = cell => [cellValue(cell)].flat().map(run => typeof run === 'string' ? run : run.text).join('');
for (const [i, {blocks, noText, fallbackOnly}] of cases.entries()) {
  const slide = imported.slides[i];
  const tables = slide.table ? [slide.table] : slide.blocks.filter(block => block.table).map(block => block.table);
  const expected = blocks.map(block => block === ordinary ? ordinary.table.rows :
    [[noText || fallbackOnly ? '' : 'x+1', fallbackOnly ? 'Fallback' : 'Neighbour'], ['Below', 'Last']]);
  assert.deepEqual(tables.map(table => table.rows.map(row => row.map(plain))), expected);
  const codes = diagnostics.filter(d => d.path === `slides.${i}.tables.alt0.rows.0.0`).map(d => d.code);
  assert.ok(codes.includes(fallbackOnly ? 'unsupported-table-cell-fill' : 'math-equation-flattened'));
  if (!fallbackOnly) assert.ok(!codes.includes('unsupported-table-cell-fill'), 'ignore the unused fallback');
}
