// OPF's own writer for tables (a:tbl). It replaces the output of the vendored PptxGenJS fork: the fork still places the table's frame
// and gives its links their relationships, from a stand-in table of one cell, and `attachOwnTables` puts this writer's table in it
// before any other rewrite of the slide.
//
// A table is written whole by one writer. `tableWriterPlan` names the reason a table is not covered, and test/table-writer.mjs and
// scripts/compare-writers.mjs report every table the fork still writes. The XML is byte-identical to the fork's (pptxgenjs-plus 4.3.4,
// MIT, vendor/pptxgenjs/LICENSE), its white space included, so the change of writer changes no exported file and every later rewrite
// in index.js finds the text it expects.
import {PARAGRAPH_OPTIONS, RUN_OPTIONS, endXml, hasOnly, isColor, isPercent, isSize, isText, paragraphsXml, solidFillXml, unknownOption} from './text-writer.js';
import {escapeXmlText as escape} from './xml-text.js';

/** Internal option of toPptx for the comparison tools, not public API; as CHART_WRITER (chart-writer.js), with `{table, covered, reason}`. */
export const TABLE_WRITER = Symbol.for('@openpresentation/opf-pptx/table-writer');

const EMU_PER_INCH = 914400, EMU_PER_POINT = 12700;
const ANCHOR = {top: 't', middle: 'ctr', bottom: 'b'};
// The fork reads a length over 100 as EMU and a zero one as absent.
const inches = value => isSize(value) && value <= 100;
const emu = value => Math.round(value * EMU_PER_INCH), points = value => Math.round(value * EMU_PER_POINT);

const {hyperlink: _link, breakLine: _break, ...CELL_TEXT} = RUN_OPTIONS;
const span = value => Number.isInteger(value) && value > 1;
const CELL_OPTIONS = {
  ...CELL_TEXT, ...PARAGRAPH_OPTIONS, colspan: span, rowspan: span, valign: value => Object.hasOwn(ANCHOR, value),
  fill: value => value?.type === 'none' ? hasOnly(value, 'type') : hasOnly(value, 'color', 'transparency') && isColor(value.color) && (value.transparency === undefined || isPercent(value.transparency)),
};
const TABLE_OPTIONS = {
  // The fork writes the frame, so its name and box are not in the table.
  objectName: isText, x: Number.isFinite, y: Number.isFinite, w: isSize, h: isSize, autoPage: value => value === false,
  rowH: value => Array.isArray(value) && value.every(inches), colW: value => Array.isArray(value) && value.every(inches),
  fontFace: isText, fontSize: isSize, color: isColor, valign: CELL_OPTIONS.valign,
  // Top, right, bottom, left.
  border: value => Array.isArray(value) && value.length === 4 && value.every(side => side?.type === 'none' ? hasOnly(side, 'type') : side?.type === 'solid' && hasOnly(side, 'type', 'color', 'pt') && isColor(side.color) && isSize(side.pt)),
  // In points. The fork reads margins as inches when the top one is under a point.
  margin: value => Array.isArray(value) && value.length === 4 && value.every(side => Number.isFinite(side) && side >= 0) && value[0] >= 1,
};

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

/** What the writer needs to write one table, or why it does not: `{plan}` or `{reason}`. Takes the arguments of the fork's `addTable`. */
export function tableWriterPlan(rows, options) {
  const unknown = unknownOption(options, TABLE_OPTIONS);
  if (unknown) return {reason: unknown};
  const missing = Object.keys(TABLE_OPTIONS).find(key => options[key] === undefined);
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

/** The links of a table in reading order, one entry per link object: the stand-in table carries them, so that the fork numbers them. */
export function standInRows(rows) {
  const links = new Set(rows.flat().flatMap(({text}) => Array.isArray(text) ? text.map(run => run.options?.hyperlink).filter(Boolean) : []));
  return [[{text: links.size ? [...links].map(hyperlink => ({text: ' ', options: {hyperlink}})) : ' '}]];
}

function borderXml(name, {type, color, pt}) {
  const head = `<a:${name} w="${type === 'none' ? 0 : points(pt)}" cap="flat" cmpd="sng" algn="ctr">`;
  return type === 'none' ? `${head}<a:noFill/></a:${name}>` : `${head}${solidFillXml(color)}<a:prstDash val="solid"/><a:round/><a:headEnd type="none" w="med" len="med"/><a:tailEnd type="none" w="med" len="med"/></a:${name}>`;
}

/** The table of a plan. `relationshipOf(hyperlink)` gives the slide's relationship number of a link. */
export function tableXml({grid, options}, relationshipOf) {
  const [top, right, bottom, left] = options.margin, [lineTop, lineRight, lineBottom, lineLeft] = options.border;
  const margins = ` marL="${points(left)}" marR="${points(right)}" marT="${points(top)}" marB="${points(bottom)}"`;
  const borders = borderXml('lnL', lineLeft) + borderXml('lnR', lineRight) + borderXml('lnT', lineTop) + borderXml('lnB', lineBottom);
  const spans = ({rowspan} = {}, {colspan} = {}) => (rowspan > 1 ? ` rowSpan="${rowspan}"` : '') + (colspan > 1 ? ` gridSpan="${colspan}"` : '');
  const covered = attributes => `<a:tc${attributes}><a:tcPr/></a:tc>`;
  const cellXml = entry => {
    if (entry.beside) return covered(`${spans(entry.beside.options)} hMerge="1"`);
    if (!entry.cell) return covered(`${spans(undefined, entry.down?.options)} vMerge="1"${entry.across ? ' hMerge="1"' : ''}`);
    const {text, options: own = {}} = entry.cell, style = {...own};
    for (const key of ['color', 'fontFace', 'fontSize', 'valign']) style[key] ||= options[key];
    const {fill} = style, face = escape(style.fontFace);
    const end = endXml({...style, lang: own.lang}, ['latin', 'ea', 'cs'].map(tag => `<a:${tag} typeface="${face}" charset="0"/>`).join(''));
    const fillXml = !fill ? '' : fill.type === 'none' ? '<a:noFill/>' : solidFillXml(fill.color, fill.transparency);
    return `<a:tc${spans(own, own)}><a:txBody><a:bodyPr/><a:lstStyle/>${paragraphsXml(text, style, relationshipOf, end)}</a:txBody><a:tcPr${margins} anchor="${ANCHOR[style.valign]}">${borders}${fillXml}  </a:tcPr> </a:tc>`;
  };
  return `<a:tbl><a:tblPr/><a:tblGrid>${options.colW.map(width => `<a:gridCol w="${emu(width)}"/>`).join('')}</a:tblGrid>${grid.map((row, index) => `<a:tr h="${emu(options.rowH[index])}">${row.map(cellXml).join('')}</a:tr>`).join('')}      </a:tbl>`;
}

/** Puts OPF's own tables (`tables`, by object name) in the frames of their stand-ins, in one slide's XML; takes each out of `tables`. */
export function attachOwnTables(xml, tables) {
  return xml.replace(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g, frame => {
    const name = /<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(frame)?.[1], table = tables.get(name);
    if (table === undefined) return frame;
    tables.delete(name);
    return frame.replace(/<a:tbl>[\s\S]*<\/a:tbl>/, () => table);
  });
}
