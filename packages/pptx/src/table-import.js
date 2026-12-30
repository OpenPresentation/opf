import {TABLE_CELL_PADDING, unbindNoBreak} from '@openpresentation/opf/composition';
import {mathText} from './code-provenance.js';
import {nativeRunLanguage, nativeRunStyle as runStyle, mergeNativeRunProperties as mergeProperties} from './native-text-style.js';
import {nativeAutofit, scaledNativeRun, reportNativeAutofit} from './native-autofit.js';
import {drawingObject, readSlideTheme} from './background-import.js';
import {readBackgroundColor} from './background.js';
import {nativeCellStyle, nativeTableGrid, nativeStyleFill} from './table-cell-import.js';
import {builtInTableStyle} from './builtin-table-styles.js';
import {readTableStyle} from './table-styles.js';
import {nativeCellExtent,inheritNativeBorders,shareNativeBorders,nativeBorderProperties,mergeCellBorderOverrides} from './table-border-import.js';

const nodes = (tree, tag) => (tree ?? []).filter(node => Object.hasOwn(node, tag));
const child = (tree, tag) => nodes(tree, tag)[0]?.[tag];
const attrs = (tree, tag) => nodes(tree, tag)[0]?.[':@'] ?? {};
// LH-11: a no-break space the exporter wrote where core's line breaker never breaks is the space again.
const text = tree => unbindNoBreak((tree ?? []).map(node => node['#text'] ?? '').join(''));
const boolean = value => ['1','true','on'].includes(value) ? true : ['0','false','off'].includes(value) ? false : undefined;


function cellText(body, context, relationships, report, header, tableDefaults, deckLang) {
  const fit = nativeAutofit([drawingObject(body)['a:bodyPr']], report);
  reportNativeAutofit(fit, report);
  const listStyle = drawingObject(child(body, 'a:lstStyle'));
  const paragraphs = nodes(body, 'a:p');
  const runs = [];
  const append = (value, style = {}) => {
    if (!value) return;
    runs.push(Object.keys(style).length ? {text:value, ...style} : value);
  };
  paragraphs.forEach((paragraph, index) => {
    const content = paragraph['a:p'];
    if (index) append('\n');
    const pPr = drawingObject(content)['a:pPr'] ?? {};
    const level = Number(pPr.lvl ?? 0) + 1;
    const defaults = mergeProperties(header ? {b:'0'} : undefined, tableDefaults, listStyle['a:defPPr']?.['a:defRPr'], listStyle[`a:lvl${level}pPr`]?.['a:defRPr'], pPr['a:defRPr']);
    for (const node of content) {
      // A table wrapped at the frame level has the equation directly in the paragraph.
      if (node['a14:m']) {
        const value = mathText(node['a14:m']);
        append(value);
        report('math-equation-flattened', value
          ? 'OPF keeps the equation text in this cell without its layout.'
          : 'The equation in this cell has no text that OPF can keep.');
        continue;
      }
      const tag = ['a:r', 'a:fld', 'a:br'].find(tag => Object.hasOwn(node, tag));
      if (!tag) continue;
      const properties = mergeProperties(defaults, drawingObject(node[tag])['a:rPr']);
      const effective = tag === 'a:br' && !(Number(properties.sz) > 0) ? properties : scaledNativeRun(properties, fit, report);
      append(tag === 'a:br' ? '\n' : text(child(node[tag], 'a:t')), {...runStyle(effective, context, relationships, report), ...nativeRunLanguage(properties, {deckLang})});
    }
  });
  return runs.some(run => typeof run !== 'string') ? runs : runs.join('');
}

// Table styles are archive data, resolved through the presentation relationship.
// The list's def attribute is an insertion default, not an implicit style for
// existing unstyled tables. OPF 0.41: PowerPoint's built-in styles have no definition in the file; theirs is in builtin-table-styles.js.
const STYLE_NAME = Symbol('style name');
function tableStyle(props, archive, context, report) {
  const inline = child(props, 'a:tableStyle');
  if (inline) return drawingObject(inline);
  const id = text(child(props, 'a:tableStyleId')).trim().toLowerCase();
  if (!id) return undefined;
  const relationship = [...archive.relationships('ppt/presentation.xml').values()]
    .find(rel => rel.type.endsWith('/tableStyles') && rel.targetMode !== 'External' && archive.bytes(rel.path));
  const list = relationship && child(context.parsedPart(relationship.path)?.tree, 'a:tblStyleLst');
  const selected = nodes(list, 'a:tblStyle').find(node => node[':@']?.styleId?.trim().toLowerCase() === id);
  if (selected) return Object.assign(drawingObject(selected['a:tblStyle']), {[STYLE_NAME]: selected[':@']?.styleName});
  const builtIn = builtInTableStyle(id);
  if (builtIn) return drawingObject(builtIn);
  report('unsupported-table-style', 'The referenced native table style has no definition in this archive; direct text formatting is retained.');
  return undefined;
}

const colorKinds = ['a:srgbClr','a:sysClr','a:schemeClr','a:scrgbClr','a:hslClr','a:prstClr'];
function tableTextProperties(style, context) {
  const result = {};
  for (const key of ['b','i']) {
    const value = boolean(style[key]);
    if (value !== undefined) result[key] = value ? '1' : '0';
  }
  if (style['a:font']) {
    result['a:latin'] = style['a:font']['a:latin'] ?? {};
  } else if (style['a:fontRef']) {
    const index = style['a:fontRef'].idx;
    result['a:latin'] = {typeface:index === 'major' ? '+mj-lt' : index === 'minor' ? '+mn-lt' : ''};
  }
  const color = Object.fromEntries(colorKinds.filter(key => Object.hasOwn(style, key)).map(key => [key, style[key]]));
  if (Object.keys(color).length) {
    const placeholder = readBackgroundColor(style['a:fontRef'], context);
    const resolved = readBackgroundColor(color, {...context, placeholder});
    // Normalize style placeholder colors before merging direct paragraph/run fills.
    result['a:solidFill'] = resolved ? {'a:srgbClr':{val:resolved.hex.slice(1), 'a:alpha':{val:String(Math.round(resolved.alpha * 100000))}}} : color;
  }
  return result;
}

const solidFill = ({hex, alpha}) => ({'a:solidFill': {'a:srgbClr': {val: hex.slice(1), 'a:alpha': {val: String(Math.round(alpha * 100000))}}}});
/** The color behind the whole table (a:tblBg), which PowerPoint's Themed Styles have; undefined without one. A theme's gradient runs once from
 * the table's top to its bottom, so a row takes its color at the row's middle: `at`, in thousandths of a percent of the table's height. */
function tableBackground(style, context, at) {
  const fill = style?.['a:tblBg'] && nativeStyleFill(style['a:tblBg'], context, at)['a:solidFill'], color = fill && readBackgroundColor(fill, context);
  return color?.alpha === 1 ? color : undefined;
}
// OPF has no fill behind a table, so each cell takes it: alone where the cell has none, and mixed with a see-through one.
function overBackground(cell, background, context) {
  const color = cell['a:solidFill'] && readBackgroundColor(cell['a:solidFill'], context);
  if (cell['a:solidFill'] && !color || Object.keys(cell).some(key => /Fill$/.test(key) && !['a:solidFill', 'a:noFill'].includes(key)) || color?.alpha === 1) return cell;
  const channel = at => { const [over, under] = [color?.hex ?? background.hex, background.hex].map(hex => Number.parseInt(hex.slice(at, at + 2), 16)); return Math.round(under + (over - under) * (color?.alpha ?? 0)).toString(16).padStart(2, '0').toUpperCase(); };
  const {'a:noFill': _none, ...rest} = cell;
  return {...rest, ...solidFill({hex: `#${channel(1)}${channel(3)}${channel(5)}`, alpha: 1})};
}

function conditionalProperties(style, properties, row, column, rowCount, columnCount, context, report, geometry, at) {
  if (!style) return {text:undefined,cell:{}};
  const enabled = key => boolean(properties[key]) === true;
  const firstRow = enabled('firstRow') && row === 0;
  const lastRow = enabled('lastRow') && row === rowCount - 1;
  const firstCol = enabled('firstCol') && column === 0;
  const lastCol = enabled('lastCol') && column === columnCount - 1;
  // DrawingML / MS-OI29500 2.1.1265 order (not WordprocessingML order).
  const parts = ['wholeTbl'];
  if (enabled('bandRow') && !firstRow && !lastRow) parts.push((row + Number(enabled('firstRow'))) % 2 ? 'band2H' : 'band1H');
  if (enabled('bandCol') && !firstCol && !lastCol) parts.push((column + Number(enabled('firstCol'))) % 2 ? 'band2V' : 'band1V');
  if (lastCol) parts.push('lastCol');
  if (firstCol) parts.push('firstCol');
  if (lastRow) parts.push('lastRow');
  if (lastRow && lastCol) parts.push('seCell');
  if (lastRow && firstCol) parts.push('swCell');
  if (firstRow) parts.push('firstRow');
  if (firstRow && lastCol) parts.push('neCell');
  if (firstRow && firstCol) parts.push('nwCell');
  const textStyle = {};
  let cellStyle = {};
  let borders = {};
  const background = tableBackground(style, context, at);
  const extent=nativeCellExtent(row,column,rowCount,columnCount,geometry);
  for (const name of parts) {
    const part = style['a:' + name];
    if (!part) continue;
    const decoration=part['a:tcStyle'] ?? {};
    cellStyle=mergeProperties(cellStyle,nativeStyleFill(decoration,context));
    borders=inheritNativeBorders(borders,decoration,name,extent,context);
    if (Object.keys(decoration).some(key=>!['a:fill','a:fillRef','a:tcBdr'].includes(key))) report('unsupported-table-cell-style','The conditional cell style includes effects that are not represented; supported fills, borders and character styles are retained.');
    const current = part['a:tcTxStyle'] ?? {};
    // Resolve choices after inheritance so a later phClr can use an inherited
    // fontRef, and an explicit font collection replaces a themed reference.
    if (current['a:font'] || current['a:fontRef']) {delete textStyle['a:font'];delete textStyle['a:fontRef'];}
    if (colorKinds.some(key => Object.hasOwn(current, key))) for (const key of colorKinds) delete textStyle[key];
    for (const [key, value] of Object.entries(current)) {
      if (['b','i'].includes(key) && value === 'def') continue;
      textStyle[key] = value;
    }
  }
  if (background) cellStyle = overBackground(cellStyle, background, context);
  return {text:tableTextProperties(textStyle, context),cell:cellStyle,borders};
}

// The formatting a cell of a table with a look of ours has of its own: the fill and lines it writes, and its padding less the table's gap where
// that is not the default.
function ownCellStyle({fill, borders, padding, ...style}, properties, geometry, {row, column, rowCount, columnCount, gap, rtl}) {
  const lines = Object.fromEntries([['left', 'a:lnL'], ['right', 'a:lnR'], ['top', 'a:lnT'], ['bottom', 'a:lnB']].filter(([, key]) => Object.hasOwn(properties, key)).map(([edge]) => [edge, borders[edge]]));
  const first = column === 0, last = column + Number(geometry.gridSpan ?? 1) >= columnCount;
  const shared = {top: row > 0, bottom: row + Number(geometry.rowSpan ?? 1) < rowCount, left: rtl ? !last : !first, right: rtl ? !first : !last};
  const own = Object.fromEntries(Object.entries(padding).map(([edge, value]) => [edge, Math.round(Math.max(0, value - (shared[edge] ? gap / 2 : 0)) * 100) / 100]));
  const written = Object.keys(own).some(edge => Math.abs(own[edge] - TABLE_CELL_PADDING[edge]) > 0.1);
  return {...style, ...(properties['a:solidFill'] || properties['a:noFill'] ? {fill} : {}), ...(written ? {padding: own} : {}), ...(Object.keys(lines).length ? {borders: lines} : {})};
}

// Keep the slide collector's two index spaces separate. The ordered reader
// retains interleaved runs, fields, breaks, empty paragraphs and spaces.
export function tableFrameReader(slidePath, archive, relationships, report, dimensions, {rtlDeck = false, deckLang} = {}) {
  const context = {...readSlideTheme(slidePath, archive), tints: true};
  const scale = Math.min(dimensions.widthInches,dimensions.heightInches) * 96 / 720;
  const root = child(context.parsedPart(slidePath)?.tree, 'p:sld');
  const tree = child(child(root, 'p:cSld'), 'p:spTree');
  const frames = nodes(tree, 'p:graphicFrame'), alternates = nodes(tree, 'mc:AlternateContent');
  return (index, branch) => {
    const frameIndex = branch ? `alt${index}` : index;
    const frame = branch
      ? nodes(alternates[index]?.['mc:AlternateContent'], branch).map(node => child(node[branch], 'p:graphicFrame')).find(Boolean)
      : frames[index]?.['p:graphicFrame'];
    const table = child(child(child(frame, 'a:graphic'), 'a:graphicData'), 'a:tbl');
    if (!table) return undefined;
    const props = child(table, 'a:tblPr');
    const style = tableStyle(props, archive, context, (code, message) => report(frameIndex, '', code, message));
    if (style?.['a:tblBg'] && !tableBackground(style, context)) report(frameIndex, '', 'unsupported-table-cell-style', 'The native table style background is not represented; supported character styles are retained.');
    const properties = attrs(table, 'a:tblPr');
    // A right-to-left table of a right-to-left deck keeps its logical column order (RR-05); the deck language carries the direction.
    if (boolean(properties.rtl) === true && !rtlDeck) report(frameIndex, '', 'unsupported-table-direction', 'Right-to-left table geometry is not represented; cells retain native source order.');
    const headers = boolean(properties.firstRow) === true;
    // OPF 0.40: a table style this exporter wrote is the table's look (`style`, `gap`); its cells keep only the formatting of their own.
    const solid = value => { const fill = value?.['a:solidFill'], color = fill && Object.keys(fill).length ? readBackgroundColor(fill, context) : undefined; return color?.hex; };
    const look = style && readTableStyle(style[STYLE_NAME], style, {banded: boolean(properties.bandRow) === true, read: solid, pixels: width => Math.round(Number(width) / (9525 * scale) * 100) / 100});
    const nativeRows = nodes(table, 'a:tr');
    const columnCount = nodes(child(table, 'a:tblGrid'), 'a:gridCol').length;
    const heights = nativeRows.map(row => Math.max(0, Number(row[':@']?.h) || 0)), height = heights.reduce((sum, value) => sum + value, 0);
    const middleOf = row => height > 0 ? (heights.slice(0, row).reduce((sum, value) => sum + value, 0) + heights[row] / 2) / height * 100000 : (row + 0.5) / nativeRows.length * 100000;
    const cells = nativeRows.map((row, rowIndex) => nodes(row['a:tr'], 'a:tc').map((cell, columnIndex) => {
      const reported = new Set();
      const emit = (code, message) => {if (!reported.has(code)) {reported.add(code);report(frameIndex, `rows.${rowIndex}.${columnIndex}`, code, message);}};
      const geometry = cell[':@'] ?? {};
      return {cell, geometry, emit, ...(look ? {defaults: {text: headers && rowIndex === 0 ? {b: '1'} : undefined, cell: {}}}
        : (({borders, ...defaults}) => ({borders, defaults}))(conditionalProperties(style, properties, rowIndex, columnIndex, nativeRows.length, columnCount, context, emit, geometry, middleOf(rowIndex))))};
    }));
    shareNativeBorders(cells);
    const rows = cells.map((row, rowIndex) => row.map(({cell, geometry, emit, borders, defaults: own}, columnIndex) => {
      const defaults = borders ? {...own, cell: {...own.cell, ...nativeBorderProperties(borders)}} : own;
      const body = child(cell['a:tc'],'a:txBody');
      const cellProperties = {...attrs(cell['a:tc'],'a:tcPr'),...drawingObject(child(cell['a:tc'],'a:tcPr'))};
      const inherited=mergeProperties(defaults.cell,cellProperties);
      if (look) return {geometry, value: cellText(body, context, relationships, emit, headers && rowIndex === 0, defaults.text, deckLang),
        style: ownCellStyle(nativeCellStyle(cellProperties, body, context, scale, emit, {rtlDeck}), cellProperties, geometry, {row: rowIndex, column: columnIndex, rowCount: nativeRows.length, columnCount, gap: look.gap ?? 0, rtl: rtlDeck}), borderEdges: []};
      return {
        geometry,
        value:cellText(body, context, relationships, emit, headers && rowIndex === 0, defaults.text, deckLang),
        style:nativeCellStyle(mergeCellBorderOverrides(defaults.cell,cellProperties,inherited),body,context,scale,emit,{rtlDeck}),
        borderEdges:[['left','a:lnL'],['right','a:lnR'],['top','a:lnT'],['bottom','a:lnB']]
          .filter(([,key])=>Object.hasOwn(inherited,key)).map(([edge])=>edge),
      };
    }));
    const grid = nativeTableGrid(rows,columnCount,headers,(cell,code,message)=>report(frameIndex,cell,code,message),rtlDeck);
    return {...(grid.headers && grid.rows.length ? {columns:grid.rows[0], rows:grid.rows.slice(1)} : {rows:grid.rows}), ...look};
  };
}
