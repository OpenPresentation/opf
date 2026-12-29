// OPF's writer for tables (a:tbl). src/package-writer.js writes the table's frame and numbers its links. `tableWriterPlan` checks every
// option and value and names what the writer does not know. The XML, white space included, is that of PptxGenJS (pptxgenjs-plus 4.3.4,
// MIT; see DEPENDENCY-NOTES.md), which wrote tables before. One difference is a correction: PptxGenJS read cell margins under a
// point as inches, which filled a very small slide's table with empty space.
import {PARAGRAPH_OPTIONS, RUN_OPTIONS, endXml, hasOnly, isColor, isPercent, isSize, isText, paragraphsXml, solidFillXml, unknownOption} from './text-writer.js';
import {escapeXmlText as escape} from './xml-text.js';

const EMU_PER_INCH = 914400, EMU_PER_POINT = 12700;
const ANCHOR = {top: 't', middle: 'ctr', bottom: 'b'};
const emu = value => Math.round(value * EMU_PER_INCH), points = value => Math.round(value * EMU_PER_POINT);

const {hyperlink: _link, breakLine: _break, ...CELL_TEXT} = RUN_OPTIONS;
const span = value => Number.isInteger(value) && value > 1;
const CELL_OPTIONS = {
  ...CELL_TEXT, ...PARAGRAPH_OPTIONS, colspan: span, rowspan: span, valign: value => Object.hasOwn(ANCHOR, value),
  fill: value => value?.type === 'none' ? hasOnly(value, 'type') : hasOnly(value, 'color', 'transparency') && isColor(value.color) && (value.transparency === undefined || isPercent(value.transparency)),
};
const TABLE_OPTIONS = {
  // The name and box are in the table's frame (package-writer.js).
  objectName: isText, x: Number.isFinite, y: Number.isFinite, w: isSize, h: isSize, autoPage: value => value === false,
  rowH: value => Array.isArray(value) && value.every(isSize), colW: value => Array.isArray(value) && value.every(isSize),
  fontFace: isText, fontSize: isSize, color: isColor, valign: CELL_OPTIONS.valign,
  // Top, right, bottom, left.
  border: value => Array.isArray(value) && value.length === 4 && value.every(side => side?.type === 'none' ? hasOnly(side, 'type') : side?.type === 'solid' && hasOnly(side, 'type', 'color', 'pt') && isColor(side.color) && isSize(side.pt)),
  // Whether the first row is a header.
  firstRow: value => typeof value === 'boolean',
  // The table's style (table-styles.js). Its cells write only the fill, lines and text color they have of their own.
  tableStyle: value => hasOnly(value, 'id', 'name', 'parts', 'bandRow') && isText(value.id) && isText(value.name) && isText(value.parts) && typeof value.bandRow === 'boolean',
  // The margins and lines of single cells, by grid row and column, over the table's own: `{margins, lines}` in EMU, `margins` as `margin` and
  // `lines` by edge (left, right, top, bottom) as `{width, fill, dash}` with the fill's XML. Only these reach a cell that another one covers.
  cellEdges: value => value.every(row => row.every(cell => hasOnly(cell, 'margins', 'lines'))),
  // In points.
  margin: value => Array.isArray(value) && value.length === 4 && value.every(side => Number.isFinite(side) && side >= 0),
};
const OPTIONAL = new Set(['firstRow', 'tableStyle', 'cellEdges']);

// Each row's cells by grid column: a cell, `{across}` or `{down}` where one from the left or from above spans over it. Undefined where
// the cells do not fill the grid exactly.
function gridOf(rows, columnCount) {
  const above = Array(columnCount).fill(undefined), grid = [];
  for (const cells of rows) {
    const row = [], queue = [...cells];
    for (let column = 0; column < columnCount;) {
      const covering = above[column];
      if (covering) {
        row.push({down: covering.first ? covering.cell : undefined, across: !covering.first});
        above[column] = covering.rows > 1 ? {...covering, rows: covering.rows - 1} : undefined;
        column += 1;
        continue;
      }
      const cell = queue.shift();
      if (!cell) return undefined;
      const {colspan = 1, rowspan = 1} = cell.options ?? {};
      if (column + colspan > columnCount || above.slice(column, column + colspan).some(Boolean)) return undefined;
      for (let index = 0; index < colspan; index += 1) {
        row.push(index === 0 ? {cell} : {beside: cell});
        above[column + index] = rowspan > 1 ? {cell, first: index === 0, rows: rowspan - 1} : undefined;
      }
      column += colspan;
    }
    if (queue.length) return undefined;
    grid.push(row);
  }
  return grid;
}

/** What the writer needs to write one table, or why it cannot: `{plan}` or `{reason}`. Takes the arguments of `addTable`. */
export function tableWriterPlan(rows, options) {
  const unknown = unknownOption(options, TABLE_OPTIONS);
  if (unknown) return {reason: unknown};
  const missing = Object.keys(TABLE_OPTIONS).find(key => options[key] === undefined && !OPTIONAL.has(key));
  if (missing) return {reason: `no option ${missing}`};
  if (!rows.length || rows.length !== options.rowH.length) return {reason: 'row heights of another table'};
  for (const {text, options: cell, ...rest} of rows.flat()) {
    const reason = Object.keys(rest).length ? `cell ${Object.keys(rest)[0]}` : unknownOption(cell, CELL_OPTIONS);
    if (reason) return {reason: reason.replace(/option/, 'cell option')};
    if (Array.isArray(text) ? text.some(run => !isText(run.text)) : !isText(text)) return {reason: 'cell text of another form'};
    const run = Array.isArray(text) && text.map(({options: style}) => unknownOption(style, {...RUN_OPTIONS, ...PARAGRAPH_OPTIONS})).find(Boolean);
    if (run) return {reason: run.replace(/option/, 'run option')};
  }
  const grid = gridOf(rows, options.colW.length);
  return grid ? {plan: {grid, options}} : {reason: 'cells that do not fill the grid'};
}

function borderXml(name, {type, color, pt}) {
  const head = `<a:${name} w="${type === 'none' ? 0 : points(pt)}" cap="flat" cmpd="sng" algn="ctr">`;
  return type === 'none' ? `${head}<a:noFill/></a:${name}>` : `${head}${solidFillXml(color)}<a:prstDash val="solid"/><a:round/><a:headEnd type="none" w="med" len="med"/><a:tailEnd type="none" w="med" len="med"/></a:${name}>`;
}

const EDGES = {left: 'lnL', right: 'lnR', top: 'lnT', bottom: 'lnB'};
const edgeXml = (edge, {width, fill, dash}) => `<a:${EDGES[edge]} w="${width}" cap="flat" cmpd="sng" algn="ctr">${fill}<a:prstDash val="${dash}"/></a:${EDGES[edge]}>`;

/** The table of a plan. `relationshipOf(hyperlink)` gives the slide's relationship number of a link. */
export function tableXml({grid, options}, relationshipOf) {
  const [top, right, bottom, left] = options.margin, [lineTop, lineRight, lineBottom, lineLeft] = options.border;
  const margins = ` marL="${points(left)}" marR="${points(right)}" marT="${points(top)}" marB="${points(bottom)}"`;
  const borders = {left: borderXml('lnL', lineLeft), right: borderXml('lnR', lineRight), top: borderXml('lnT', lineTop), bottom: borderXml('lnB', lineBottom)};
  const spans = ({rowspan} = {}, {colspan} = {}) => (rowspan > 1 ? ` rowSpan="${rowspan}"` : '') + (colspan > 1 ? ` gridSpan="${colspan}"` : '');
  const covered = (attributes, lines) => `<a:tc${attributes}><a:tcPr${lines ? `>${Object.keys(EDGES).map(edge => lines[edge] ? edgeXml(edge, lines[edge]) : '').join('')}</a:tcPr>` : '/>'}</a:tc>`;
  const cellXml = (entry, {margins: ownMargins, lines} = {}) => {
    if (entry.beside) return covered(`${spans(entry.beside.options)} hMerge="1"`, lines);
    if (!entry.cell) return covered(`${spans(undefined, entry.down?.options)} vMerge="1"${entry.across ? ' hMerge="1"' : ''}`, lines);
    const {text, options: own = {}} = entry.cell, style = {...own};
    for (const key of [...(options.tableStyle ? [] : ['color']), 'fontFace', 'fontSize', 'valign']) style[key] ||= options[key];
    const {fill} = style, face = escape(style.fontFace);
    const end = endXml({...style, lang: own.lang}, ['latin', 'ea', 'cs'].map(tag => `<a:${tag} typeface="${face}" charset="0"/>`).join(''));
    const fillXml = !fill ? '' : fill.type === 'none' ? '<a:noFill/>' : solidFillXml(fill.color, fill.transparency);
    const anchor = ` anchor="${ANCHOR[style.valign]}"`, [marT, marR, marB, marL] = ownMargins ?? [];
    const properties = ownMargins ? `${anchor} marT="${marT}" marR="${marR}" marB="${marB}" marL="${marL}"` : margins + anchor;
    const lineXml = Object.keys(EDGES).map(edge => lines?.[edge] ? edgeXml(edge, lines[edge]) : options.tableStyle ? '' : borders[edge]).join('');
    return `<a:tc${spans(own, own)}><a:txBody><a:bodyPr/><a:lstStyle/>${paragraphsXml(text, style, relationshipOf, end)}</a:txBody><a:tcPr${properties}${lineXml || fillXml ? `>${lineXml}${fillXml}  </a:tcPr> ` : '/>'}</a:tc>`;
  };
  const {tableStyle} = options, rowsXml = (options.firstRow === undefined ? '' : ` firstRow="${options.firstRow ? 1 : 0}"`) + (tableStyle?.bandRow ? ' bandRow="1"' : '');
  return `<a:tbl><a:tblPr${rowsXml}${tableStyle ? `><a:tableStyleId>${tableStyle.id}</a:tableStyleId></a:tblPr>` : '/>'}<a:tblGrid>${options.colW.map(width => `<a:gridCol w="${emu(width)}"/>`).join('')}</a:tblGrid>${grid.map((row, index) => `<a:tr h="${emu(options.rowH[index])}">${row.map((entry, column) => cellXml(entry, options.cellEdges?.[index]?.[column])).join('')}</a:tr>`).join('')}      </a:tbl>`;
}
