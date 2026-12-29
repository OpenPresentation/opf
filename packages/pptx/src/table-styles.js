// OPF 0.40: a table's look (core src/table-look.ts: `table.style`, `design.table`, `table.gap`) as a real PowerPoint table style, an
// a:tblStyle in ppt/tableStyles.xml that the table names. Cells that draw as the look says write no fill, line or text color, so PowerPoint's
// own "Banded Rows" and "Header Row" switches and its Table Styles menu work on the table. A cell with a style of its own writes it over this.
import {resolveTableLook, tableCellFill, tableCellLook} from '@openpresentation/opf/composition';
import {solidFillXml} from './text-writer.js';

/** The parts of a table the look colors, by the cell that stands for each: the header, an unshaded and a shaded body row. */
const SECTIONS = {
  header: {header: true, row: 0, column: 1, rowSpan: 1, colSpan: 1},
  shaded: {header: false, row: 1, column: 1, rowSpan: 1, colSpan: 1},
  body: {header: false, row: 2, column: 1, rowSpan: 1, colSpan: 1},
};
/** What the look gives each part: its fill (core TableCellFill) and the look's own text color and lines. */
export function tableSections(look, gap, paint, headerOptions = {}) {
  const resolved = look ?? resolveTableLook([]);
  return Object.fromEntries(Object.entries(SECTIONS).map(([name, cell]) => {
    const own = tableCellLook(resolved, cell, {headerRows: 1, gap, empty: false, ...headerOptions});
    return [name, {look: own, fill: tableCellFill({header: cell.header, look: own}, paint)}];
  }));
}

// A stable id: the same look has the same id in every export (FNV-1a over the style's own XML, four seeds).
function styleId(text) {
  const words = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b].map(seed => {
    let value = seed;
    for (let index = 0; index < text.length; index += 1) value = Math.imul(value ^ text.charCodeAt(index), 0x01000193) >>> 0;
    return value.toString(16).padStart(8, '0').toUpperCase();
  }).join('');
  // Marked as a name-based id (version 5, RFC 9562).
  return `{${words.slice(0, 8)}-${words.slice(8, 12)}-5${words.slice(13, 16)}-A${words.slice(17, 20)}-${words.slice(20)}}`;
}

const lineXml = (edge, line) => `<a:${edge}>${line ? `<a:ln w="${line.width}" cap="flat" cmpd="sng" algn="ctr">${line.fill}<a:prstDash val="${line.dash}"/></a:ln>` : '<a:ln><a:noFill/></a:ln>'}</a:${edge}>`;
const linesXml = (lines, edges) => `<a:tcBdr>${edges.map(edge => lineXml(edge, lines[edge])).join('')}</a:tcBdr>`;
const textXml = (color, bold) => `<a:tcTxStyle${bold ? ' b="on"' : ''}><a:fontRef idx="minor"/>${/<a:solidFill>(.*)<\/a:solidFill>/.exec(solidFillXml(color))[1]}</a:tcTxStyle>`;
const fillXml = fill => `<a:fill>${fill === undefined ? '<a:noFill/>' : solidFillXml(fill)}</a:fill>`;

/**
 * The style of a look: `{id, name, xml, bandRow}`. `parts` gives the header, the shaded and the unshaded body rows as `{fill, color}` in the
 * package writer's color form (`fill` undefined: none); `lines` the edges drawn (left, right, top, bottom, insideH, insideV, and `header`, the
 * one under the header row), each as `{width, fill, dash}`. `finish` writes the colors of the finished parts. Every edge is stated: PowerPoint draws a black grid for one a style leaves out.
 */
export function tableStyle(name, {header, shaded, body}, lines, banded, finish = parts => parts) {
  const parts = finish(`<a:wholeTbl>${textXml(body.color)}<a:tcStyle>${linesXml(lines, ['left', 'right', 'top', 'bottom', 'insideH', 'insideV'])}${fillXml(body.fill)}</a:tcStyle></a:wholeTbl>`
    + (banded ? `<a:band1H>${textXml(shaded.color)}<a:tcStyle><a:tcBdr/>${fillXml(shaded.fill)}</a:tcStyle></a:band1H>` : '')
    + `<a:firstRow>${textXml(header.color, true)}<a:tcStyle>${linesXml({bottom: lines.header}, ['bottom'])}${fillXml(header.fill)}</a:tcStyle></a:firstRow>`);
  return {id: styleId(name + parts), name, parts, bandRow: banded};
}

/** The styles of a package, `<a:tblStyle>` elements for ppt/tableStyles.xml; a name used twice is numbered. */
export function tableStylesXml(styles) {
  const used = new Map();
  return [...styles].map(({id, name, parts}) => {
    const count = (used.get(name) ?? 0) + 1;
    used.set(name, count);
    return `<a:tblStyle styleId="${id}" styleName="${name}${count > 1 ? ` ${count}` : ''}">${parts}</a:tblStyle>`;
  }).join('');
}

const PRESETS = {Lines: 'lines', Banded: 'banded', Grid: 'grid', Plain: 'plain'};
/**
 * Import: the look a table style of this exporter draws, or undefined for any other style. `read(properties, context)` gives a fill or text
 * color as OPF writes it (undefined for none), `pixels` a line width in reference pixels, `banded` whether the table has its banded rows on.
 * The colors a preset gives by itself are read too: they are the ones the table shows, also where the deck's theme is another one now.
 */
export function readTableStyle(name, style, {read, pixels, banded}) {
  const [, preset, tiles] = /^OPF (Lines|Banded|Grid|Plain)( Tiles)?(?: \d+)?$/.exec(name ?? '') ?? [];
  if (!preset) return undefined;
  const section = part => {
    const fill = read(style[part]?.['a:tcStyle']?.['a:fill'] ?? {}), color = read(textFill(style[part]?.['a:tcTxStyle']));
    return {fill: fill ?? 'none', ...(color === undefined ? {} : {color})};
  };
  const off = preset === 'Banded' && !banded, gap = tiles ? pixels(style['a:wholeTbl']?.['a:tcStyle']?.['a:tcBdr']?.['a:insideV']?.['a:ln']?.w) : undefined;
  // The rows' shading switched off in PowerPoint: a table with no lines or shading between its rows, its header as it was.
  return {style: {preset: off ? 'plain' : PRESETS[preset], header: section('a:firstRow'), body: section(preset === 'Banded' && !off ? 'a:band1H' : 'a:wholeTbl')}, ...(gap ? {gap} : {})};
}
const textFill = ({['a:fontRef']: _font, b: _bold, i: _italic, ...color} = {}) => ({'a:solidFill': color});
