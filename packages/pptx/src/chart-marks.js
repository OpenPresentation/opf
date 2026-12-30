// LH-107 to LH-110 and LH-125 in the PPTX export and import.
//
// Composition decides them (core chart-marks.ts, `ComposedChart.layer`); the preview (opf-render charts.js) draws them and this module
// writes what a native chart part cannot hold as native shapes over (or under) the chart frame, at the boxes core gave them:
//
//   value list (LH-108)        the unit, then per row a swatch (a rectangle in the slice's color), the category and the value
//                              (right-aligned text boxes) and a hairline between rows, beside the pie; the chart part draws the pie in
//                              core's square (the plot area's inner manual layout) without a legend.
//   stacked names (LH-109)     per series a swatch and its name beside the last column; the chart part has no legend and its plot is
//                              pinned (inner manual layout), so the segments stand where core measured them. The values inside the
//                              segments are the chart's own data labels (c:dLbls, c:dLblPos ctr on columns), one c:dLbl c:delete per
//                              segment whose value does not fit (`applyStackValueDeletes`).
//   stacked ends (LH-125)      the first and last values of an edge-to-edge stacked area, text boxes inside the band at the plot's edges
//                              (the chart part's own labels there are deleted), and a doughnut's focus value and category in its hole
//                              (text boxes over the chart at core's boxes).
//   doughnut hole (LH-182)     an ellipse in the surface color under the chart frame, at the hole of the doughnut core pinned (the
//                              plot area's inner manual layout), so what is behind the chart does not show through the hole.
// Explicit references are handled separately by chart-references.js; legacy V1 reference/band shapes remain ordinary visible content.
//
// The shapes do not follow the chart if it is moved by hand in PowerPoint: they are drawn for the plot core pinned. Each carries an
// OPF_CHART_MARK_V1 tag naming its chart and role, and import consumes the tagged shapes (they are the chart's defaults, not content);
// the chart itself imports without an option for them (chart-direct-labels.js `directLabelDefaults`, chart-options.js).
import {XMLParser} from './xml.js';
import {attachTextTags, decodeTextTag} from './code-provenance.js';
import {wasRetyped} from './generated-text.js';

export const CHART_MARK_TAG = 'OPF_CHART_MARK_V1';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const decoder = new TextDecoder('utf-8', {fatal: true});
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const hex = value => String(value).replace(/^#/, '').toUpperCase();
const inches = box => ({x: box.x / 96, y: box.y / 96, w: Math.max(0.001, box.width / 96), h: Math.max(0.001, box.height / 96)});

/**
 * Add a chart's marks to the slide: `phase` 'under' (before the chart frame: the period bands) or 'over' (after it: the reference lines,
 * the value list and the stacked names). `paint` gives the colors (RRGGBB): `text` (the full text color), `chartText` (the chart text
 * neutral), `grid` (the gridline neutral), `surface` (the backdrop, #RRGGBB), `slice(row)` and `series(j)`; `font` the body face, `size`
 * the chart text size in points, `scale` the slide's pixel scale, `tags` the export's tag map.
 */
export function addChartMarks(slide, layer, phase, {chart, paint, font, size, scale, rtl = false, tags, ofPart}) {
  if (!layer) return;
  let count = 0;
  const name = role => `${chart} mark ${phase} ${++count} ${role}`;
  // `part`: the series or category the mark belongs to, which can arrive on its own (opf#250).
  const tag = (objectName, role, part, label) => { tags.set(objectName, {v: 1, chart, role, ...(label === undefined ? {} : {label})}); if (part) ofPart?.(objectName, part); };
  const text = (value, box, role, {color, bold = false, align = 'left', fontSize = size, part}) => {
    const objectName = name(role);
    slide.addText(String(value), {...inches(box), objectName, isTextBox: true, margin: 0, fontFace: font, fontSize, color, bold, align, valign: 'middle', fit: 'none', wrap: false, paraSpaceAfter: 0, lineSpacingMultiple: 1});
    tag(objectName, role, part, String(value));
  };
  const rect = (box, role, fill, part) => {
    const objectName = name(role);
    slide.addShape('rect', {...inches(box), objectName, fill: {color: hex(fill)}, line: {type: 'none'}});
    tag(objectName, role, part);
  };
  const line = (x1, y1, x2, y2, role, color, dash, part) => {
    const objectName = name(role);
    slide.addShape('line', {objectName, x: x1 / 96, y: y1 / 96, w: Math.max(0, (x2 - x1) / 96), h: Math.max(0, (y2 - y1) / 96), line: {color: hex(color), width: scale, ...(dash ? {dashType: 'dash'} : {})}});
    tag(objectName, role, part);
  };
  const start = rtl ? 'right' : 'left', end = rtl ? 'left' : 'right';
  if (phase === 'under') {
    // LH-182: a doughnut's hole in the surface color, under the chart frame (whose plot core pinned to the doughnut's square), so a
    // watermark or a background motif does not show through it.
    const hole = layer.doughnut?.hole;
    if (hole) {
      const objectName = name('hole');
      slide.addShape('ellipse', {...inches({x: hole.cx - hole.r, y: hole.cy - hole.r, width: 2 * hole.r, height: 2 * hole.r}), objectName, fill: {color: hex(paint.surface)}, line: {type: 'none'}});
      tag(objectName, 'hole');
    }
    return;
  }
  const list = layer.valueList;
  if (list) {
    const emphasis = list.rows.some(row => row.bold);
    if (list.header) text(list.header.text, list.header.box, 'list-header', {color: paint.chartText, align: end});
    list.rows.forEach((row, index) => {
      const box = row.box, middle = box.y + box.height / 2, part = {category: row.row};
      if (index) line(box.x, box.y, box.x + box.width, box.y, 'list-rule', paint.grid, false, part);
      rect({x: rtl ? box.x + box.width - list.swatch : box.x, y: middle - list.swatch / 2, width: list.swatch, height: list.swatch}, 'list-swatch', paint.slice(row.row), part);
      const color = row.bold || !emphasis ? paint.text : paint.chartText;
      const inner = {x: box.x + (rtl ? 0 : list.swatch + list.gap), y: box.y, width: Math.max(1, box.width - list.swatch - list.gap), height: box.height};
      text(row.value, inner, 'list-value', {color, bold: row.bold === true, align: end, part});
      text(row.name, inner, 'list-name', {color, bold: row.bold === true, align: start, part});
    });
  }
  // LH-125: a doughnut's hole holds the focused slice's value, large and bold in the slice's color, with its category under it.
  const hole = list?.hole;
  if (hole) {
    text(hole.value.text, hole.value.box, 'hole-value', {color: paint.hole(hole.row), bold: true, align: 'center', fontSize: hole.value.size * 0.75, part: {category: hole.row}});
    if (hole.name) text(hole.name.text, hole.name.box, 'hole-name', {color: paint.chartText, align: 'center', part: {category: hole.row}});
  }
  // LH-125: the values at the ends of an edge-to-edge stacked area, inside the band, in the text color that contrasts with its fill.
  for (const end of layer.stack?.ends ?? []) text(end.text, end.box, 'stack-end', {color: paint.onSeries(end.series), align: end.align, part: {series: end.series}});
  const names = layer.stack?.names;
  for (const entry of names?.entries ?? []) {
    const middle = entry.box.y + entry.box.height / 2, swatch = names.swatch, gap = size * 4 / 3 * 0.4;
    rect({x: rtl ? entry.box.x + entry.box.width - swatch : entry.box.x, y: middle - swatch / 2, width: swatch, height: swatch}, 'stack-swatch', paint.series(entry.series), {series: entry.series});
    text(entry.name, {x: rtl ? entry.box.x : entry.box.x + swatch + gap, y: entry.box.y, width: Math.max(1, entry.box.width - swatch - gap), height: entry.box.height}, 'stack-name',
      {color: entry.bold ? paint.text : paint.chartText, bold: entry.bold === true, align: start, part: {series: entry.series}});
  }
}

/** Bind each generated mark to its chart with a native tag (export, after the package is written). */
export function attachChartMarkTags(entries, tags) {
  attachTextTags(entries, tags, CHART_MARK_TAG, 'opfChartMark', 'chart mark');
}

/**
 * LH-109: hide the values that do not fit their segments in a generated stacked chart part: one `<c:dLbl><c:idx/><c:delete val="1"/>` per
 * segment `values[series][row] === false`, in place of any label the data labels wrote for that point.
 */
export function applyStackValueDeletes(xml, values) {
  if (!Array.isArray(values) || !values.length) return xml;
  let index = 0;
  return xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
    const hidden = (values[index++] ?? []).flatMap((fits, row) => fits === false ? [row] : []);
    if (!hidden.length) return ser;
    return ser.replace(/<c:dLbls>([\s\S]*?)<\/c:dLbls>/, (_, body) => {
      const points = new Map();
      const rest = body.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g, point => { points.set(Number(/<c:idx val="(\d+)"\/>/.exec(point)?.[1]), point); return ''; });
      for (const row of hidden) points.set(row, `<c:dLbl><c:idx val="${row}"/><c:delete val="1"/></c:dLbl>`);
      return `<c:dLbls>${[...points.entries()].sort((a, b) => a[0] - b[0]).map(([, point]) => point).join('')}${rest}</c:dLbls>`;
    });
  });
}

/**
 * Import: the shapes of a slide that carry a valid chart mark tag (consumed: not content) and the names of the charts they belong to.
 * A mark is drawn from the chart's data, so words typed over it (`textOf(index)` against the label on the tag) are reported, not kept.
 */
export function importChartMarks(shapes, relationships, entries, report, textOf = () => '') {
  const consumed = new Set(), charts = new Set(), preserved=new Set();
  for (const [index, shape] of shapes.entries()) {
    for (const link of array(shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags'])) {
      const rel = relationships.get(link['r:id']);
      if (rel?.type !== REL || rel.targetMode === 'External' || !entries[rel.path]) continue;
      try {
        for (const tag of array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag'])) {
          if (String(tag.name ?? '').toUpperCase() !== CHART_MARK_TAG) continue;
          const record = decodeTextTag(tag.val);
          if (record?.v === 1 && typeof record.chart === 'string' && typeof record.role === 'string') {
            if(['reference','reference-label','band'].includes(record.role)){preserved.add(shape);report?.({code:'legacy-chart-reference-overlay',message:'A legacy inferred chart reference/band remains visible ordinary content; no explicit reference value is inferred from its title or old tag.'});continue;}
            consumed.add(shape);
            // The label is on the tag since 0.40.1.
            if (typeof record.label === 'string' && wasRetyped(textOf(index), record.label)) report?.({code: 'chart-label-retyped', message: `The label "${record.label}" beside a chart was changed to "${textOf(index).trim()}" in the file. OPF draws that label from the chart's data, so the change is not kept: change the name or value in the data instead.`});
            // A surface-only hole does not imply default direct labels or a missing legend: explicit options must still import.
            if (record.role !== 'hole') charts.add(record.chart);
          }
        }
      } catch { /* an unreadable tag leaves the shape as ordinary content */ }
    }
  }
  return {consumed, charts, preserved};
}
