// I6: the four decks of test/import-powerpoint-rewrites.mjs (original content), one per PowerPoint rewrite the importer normalizes.
import zlib from 'node:zlib';

// A gray PNG of the given size, so a cover fit crops it (4 by 1, wider than the slide) or leaves it whole (16 by 9).
const chunk = (type, body) => {
  const length = Buffer.alloc(4), crc = Buffer.alloc(4), head = Buffer.concat([Buffer.from(type, 'ascii'), body]);
  length.writeUInt32BE(body.length);
  crc.writeUInt32BE(zlib.crc32(head));
  return Buffer.concat([length, head, crc]);
};
const png = (width, height) => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 0;
  const rows = Buffer.concat(Array.from({length: height}, () => Buffer.from([0, ...Array(width).fill(128)])));
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
};
const pictures = {'pictures/wide.png': png(4, 1), 'pictures/wide-16x9.png': png(16, 9)};
export const withPictures = {imageResolver: src => (pictures[src] ? {data: pictures[src], mediaType: 'image/png'} : undefined)};

export const formatsChart = {type: 'stacked-bar', legend: 'none', data: {columns: ['Team', {name: 'Plan', format: '$#,##0'}, {name: 'Actual', format: '#,##0 units'}], rows: [['North', 120, 95], ['South', 80, 102]]}};
export const labeledChart = {type: 'column', legend: 'none', dataLabels: 'all', data: {columns: ['Team', {name: 'Plan', format: '$#,##0'}, {name: 'Actual', format: '#,##0 units'}], rows: [['North', 120, 95], ['South', 80, 102]]}};
export const breaksChart = {type: 'column', legend: 'none', highlight: {categories: ['Search\nqueries']}, data: {columns: ['Source', 'Visits'], rows: [['Direct\nvisits', 40], ['Search\nqueries', 75], ['Referrals', 22]]}};
const line = {width: 1, color: '#2E6F95'}, none = {width: 0};
const cell = (value, borders) => ({value, style: {borders}});
// Every shared edge stated alike by both cells.
export const ruledTable = {columns: ['Item', {name: 'Plan', format: '$#,##0'}, {name: 'Actual', format: '$#,##0'}], rows: [
  [cell('Travel', {right: line, bottom: line}), cell(120, {left: line, right: line, bottom: line}), cell(95, {left: line, bottom: line})],
  [cell('Venue', {top: line, right: line}), cell(80, {top: line, left: line, right: line}), cell(102, {top: line, left: line})]
]};
// Neighboring cells whose styles state different lines for their shared edge.
export const mixedTable = {columns: ['Item', 'Plan', 'Actual'], rows: [
  [cell('Travel', {right: none}), cell(120, {left: line, right: none}), cell(95, {left: line})],
  [cell('Venue', {top: none, right: none}), cell(80, {top: line, left: line}), cell(102, {top: line, left: line})]
]};

export const decks = {
  charts: {name: 'Cached formats', slides: [{title: 'Spend', chart: formatsChart}, {title: 'Spend, labeled', chart: labeledChart}]},
  breaks: {name: 'Line breaks', slides: [{title: 'Sources', chart: breaksChart}]},
  tables: {name: 'Shared edges', slides: [{title: 'Costs', table: ruledTable}, {title: 'Costs, mixed lines', table: mixedTable}]},
  backgrounds: {name: 'Crops', slides: [
    {title: 'A cropped fill', design: {background: {type: 'image', src: 'pictures/wide.png', fit: 'cover'}}, text: 'Text over the picture.'},
    {title: 'An uncropped fill', design: {background: {type: 'image', src: 'pictures/wide-16x9.png', fit: 'cover'}}, text: 'Text over the picture.'},
    {title: 'A back picture', design: {background: {type: 'image', src: 'pictures/wide.png', alt: 'A wide gray texture', fit: 'cover'}}, text: 'Text over the picture.'}
  ]}
};

/** The four decks exported with `toPptx` (the pictures resolved for the background deck). */
export async function exportDecks(toPptx) {
  const exported = {};
  for (const [name, deck] of Object.entries(decks)) exported[name] = await toPptx(structuredClone(deck), name === 'backgrounds' ? withPictures : {});
  return exported;
}
