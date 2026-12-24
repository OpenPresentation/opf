// FA-14: chart emphasis (`chart.highlight`) in the PPTX export.
//
// Core owns what is highlighted (`resolveChartOptions(...).highlight`, `chartHighlightMarks`) and the two colors
// (`chartHighlightColors`); the preview (opf-render) calls the same functions, so both engines color the same marks the same way.
// This module writes them natively into the generated classic chart part:
//
//   column, bar, area, scatter, radar   the series color (c:ser/c:spPr, and c:marker/c:spPr) of every series, accent when the
//                                       series is named, muted otherwise; clustered and stacked alike;
//   column and bar, category highlight  one c:dPt (idx, invertIfNegative, bubble3D, spPr) per point whose color differs from its
//                                       series' color;
//   line                                the series line and marker color, and for a category highlight one c:dPt with a circular
//                                       c:marker per highlighted point (a line without markers shows markers only there);
//   pie, doughnut                       the fill of the c:dPt of every slice, accent for a highlighted category, muted otherwise.
//
// The highlight color is the deck primary: `a:schemeClr val="accent1"` when the deck theme holds exactly that color (so a theme
// edit in PowerPoint recolors it), the literal sRGB otherwise (a primary that needed a contrast adjustment against the chart panel).
// The muted color is a mix of the panel and the text color, which no single scheme color with lumMod/lumOff reproduces, so it is
// an sRGB literal. A chart without a highlight never reaches this module, so its parts are unchanged.
import {chartHighlightContextColors, chartHighlightColors, chartHighlightMarks} from '@openpresentation/opf/composition';

// FR-20: an authored highlight color with alpha (#RRGGBBAA) keeps it, as a chart.colors entry does (a:alpha in 1/1000 percent).
const srgb = hex => {
  const value = String(hex).replace(/^#/, '').toUpperCase();
  return value.length === 8 ? `<a:srgbClr val="${value.slice(0, 6)}"><a:alpha val="${Math.round(Number.parseInt(value.slice(6), 16) / 255 * 100000)}"/></a:srgbClr>` : `<a:srgbClr val="${value}"/>`;
};

/**
 * The highlight of an exported chart: `{kind, marks, accent, muted, seriesFills, pointFills}` or undefined.
 * `options` is core's `resolveChartOptions` result, `data` the resolved chart data (`columns`, `hasX`, `rows`), `kind` the chart's option
 * kind, `panelFill` and `labelColor` the chart panel and text colors (as the preview uses them), `primary` the deck primary and
 * `scheme` its scheme value when the theme holds it exactly (core's color for the accent is compared with it here).
 *
 * Colors are `{hex, xml}`: `hex` (RRGGBB) feeds the data label contrast, `xml` is the DrawingML color element.
 */
export function chartHighlightPlan({options, data, kind, panelFill, labelColor, primary, schemeFor, relatedSchemeFor, muted: bandMuted, authored}) {
  if (!options?.highlight || !data) return undefined;
  const marks = chartHighlightMarks(options.highlight, data);
  if (!marks) return undefined;
  // FR-20: `authored` is core's chartHighlightAuthored (highlight.color and highlight.mutedColor, as written).
  const colors = chartHighlightColors(panelFill, primary, `#${labelColor}`, authored);
  const accentHex = colors.accent.replace(/^#/, '').toUpperCase();
  const scheme = accentHex.length === 8 ? undefined : schemeFor?.(colors.accent);
  const accent = {hex: accentHex.slice(0, 6), xml: scheme ? `<a:schemeClr val="${scheme}"/>` : srgb(accentHex)};
  // FR-07: a chart with bands passes its muted color (core chartBandMutedColor).
  const mutedColor = bandMuted ?? colors.muted;
  const muted = {hex: mutedColor.replace(/^#/, '').toUpperCase().slice(0, 6), xml: srgb(mutedColor)};
  // 0.38: the related tier (highlight.related): `highlight.relatedColor` or the scheme's `related` color, written as its theme color
  // when the theme holds it exactly; the derived default is a mix, an sRGB literal like the muted color.
  const relatedHex = colors.related.replace(/^#/, '').toUpperCase();
  const relatedScheme = authored?.relatedColor && relatedHex.length === 6 ? relatedSchemeFor?.(colors.related) : undefined;
  const related = {hex: relatedHex.slice(0, 6), xml: relatedScheme ? `<a:schemeClr val="${relatedScheme}"/>` : srgb(relatedHex)};
  // Two or more muted series or slices take one gray each, as the preview draws them (core chartHighlightContextColors).
  const context = authored?.mutedColor || bandMuted ? undefined : chartHighlightContextColors(panelFill, `#${labelColor}`, kind, marks, colors);
  const grays = (context?.mutedSeries ?? context?.sliceMuted)?.map(color => ({hex: color.replace(/^#/, '').toUpperCase().slice(0, 6), xml: srgb(color)}));
  const mutedSeries = index => context?.mutedSeries ? grays[index] ?? muted : muted;
  const seriesColor = index => marks.series[index] ? accent : marks.relatedSeries?.[index] ? related : mutedSeries(index);
  const markColor = (series, row) => marks.series[series] || marks.categories[row] ? accent : marks.relatedSeries?.[series] || marks.relatedCategories?.[row] ? related : mutedSeries(series);
  const sliceColor = row => marks.categories[row] ? accent : marks.relatedCategories?.[row] ? related : context?.sliceMuted ? grays[row] : muted;
  // The rows whose marks can differ from their series' color: highlighted and related categories.
  const pointRows = marks.categories.map((highlighted, row) => highlighted || Boolean(marks.relatedCategories?.[row]));
  const circular = kind === 'pie' || kind === 'doughnut';
  return {
    kind, marks, accent, muted, related, seriesColor, markColor, pointRows, circular, ...(marks.relatedCategories || context?.sliceMuted ? {sliceColor} : {}),
    // The series colors (data label contrast of a series-level label) and, where marks differ within a series, the point colors.
    seriesFills: Array.from({length: marks.series.length}, (_, index) => seriesColor(index).hex),
    pointFills: series => circular ? marks.categories.map((_, row) => sliceColor(row).hex)
      : kind === 'bar' && pointRows.some(Boolean) ? marks.categories.map((_, row) => markColor(series, row).hex) : undefined,
  };
}

const fill = color => `<a:solidFill>${color.xml}</a:solidFill>`;
const recolor = (block, color) => block.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/g, fill(color));
// A slice's c:dPt: the fill of its c:spPr, never the solid fill of its outline (a:ln).
const recolorSliceFill = (point, color) => point.replace(/(<c:spPr>\s*)<a:solidFill>[\s\S]*?<\/a:solidFill>/, (_, head) => `${head}${fill(color)}`);

// The series' own c:spPr: the first one, which precedes c:marker, c:dPt, c:dLbls and the data references in CT_*Ser.
function seriesProperties(ser) {
  const at = ser.indexOf('<c:spPr>');
  const limit = ['<c:marker>', '<c:dPt>', '<c:dLbls>', '<c:cat>', '<c:xVal>', '<c:val>'].map(tag => ser.indexOf(tag)).filter(index => index >= 0);
  if (at < 0 || limit.some(index => index < at)) throw new Error('A generated chart series carries no series properties.');
  return at;
}

function recolorSeries(ser, color) {
  const at = seriesProperties(ser);
  const end = ser.indexOf('</c:spPr>', at) + '</c:spPr>'.length;
  let out = ser.slice(0, at) + recolor(ser.slice(at, end), color) + ser.slice(end);
  out = out.replace(/<c:marker>[\s\S]*?<\/c:marker>/, marker => recolor(marker, color));
  return out;
}

const barPoint = (row, color) => `<c:dPt><c:idx val="${row}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${fill(color)}<a:effectLst/></c:spPr></c:dPt>`;
const linePoint = (row, color, size = 6) => `<c:dPt><c:idx val="${row}"/><c:marker><c:symbol val="circle"/><c:size val="${size}"/><c:spPr>${fill(color)}<a:ln w="9525" cap="flat">${fill(color)}<a:prstDash val="solid"/><a:round/></a:ln><a:effectLst/></c:spPr></c:marker><c:bubble3D val="0"/></c:dPt>`;

/**
 * Rewrite the series of a generated classic chart for the highlight plan (see the module comment). `xml` is the chart part text.
 * Series are matched to the plan by position, which is how core orders them (the columns after the category, and after the X
 * column of a scatter chart): the generated part has one c:ser per plotted series, in that order.
 */
export function applyChartHighlight(xml, plan) {
  const {kind, marks, accent, muted} = plan;
  // A derived plan (src/chart-layer.js) has no related tier: its point rows are its highlighted categories.
  const pointRows = plan.pointRows ?? marks.categories;
  // 0.38: a bubble chart and a connected scatter (src/chart-xy.js) take a category highlight point by point, as a column chart does.
  const bubble = /<c:bubbleChart>/.test(xml), connected = /<c:scatterStyle val="lineMarker"\/>/.test(xml);
  let seriesIndex = 0;
  return xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
    const index = seriesIndex++;
    if (plan.circular) {
      return ser.replace(/<c:dPt>([\s\S]*?)<\/c:dPt>/g, (point, inner) => {
        const row = Number(/<c:idx val="(\d+)"\/>/.exec(inner)?.[1]);
        // LH-105: a focus plan colors each focused slice in its own color (plan.sliceColor).
        // opf#1430: only the slice's fill: its outline (a:ln) is the separator the preview draws between slices, in the surface color, so
        // two muted slices of one fill still read as two.
        return marks.categories[row] === undefined ? point : recolorSliceFill(point, plan.sliceColor ? plan.sliceColor(row) : marks.categories[row] ? accent : muted);
      });
    }
    if (index >= marks.series.length) return ser;
    let out = recolorSeries(ser, plan.seriesColor(index));
    if (kind === 'bar' && pointRows.some(Boolean)) {
      const points = marks.categories.flatMap((_, row) => plan.markColor(index, row) === plan.seriesColor(index) ? [] : [barPoint(row, plan.markColor(index, row))]).join('');
      if (points) out = out.replace(/<c:dLbls>|<c:cat>/, anchor => `${points}${anchor}`);
    } else if (kind === 'scatter' && bubble && pointRows.some(Boolean)) {
      // CT_BubbleSer: idx, order, tx, spPr, invertIfNegative, dPt*, dLbls, trendline, errBars, xVal ...
      const points = marks.categories.flatMap((_, row) => plan.markColor(index, row) === plan.seriesColor(index) ? [] : [barPoint(row, plan.markColor(index, row))]).join('');
      if (points) out = out.replace(/<c:dLbls>|<c:trendline>|<c:errBars>|<c:xVal>/, anchor => `${points}${anchor}`);
    } else if ((kind === 'line' || kind === 'scatter') && pointRows.some(Boolean)) {
      // A line shows a marker at every highlighted category: on a line with markers only where the series color is not already the
      // accent, on a line without markers (symbol none) at every highlighted point.
      const hasMarkers = !/<c:marker>\s*<c:symbol val="none"\/>/.test(out);
      // A scatter point keeps its series' marker size; a connected scatter's highlighted point is the chart designer's 12 pt circle.
      const size = kind === 'scatter' ? (connected && !hasMarkers ? 12 : Number(/<c:marker>[\s\S]*?<c:size val="(\d+)"\/>/.exec(out)?.[1] ?? 6)) : 6;
      const points = pointRows.flatMap((highlighted, row) => highlighted && (!hasMarkers || plan.markColor(index, row) !== plan.seriesColor(index)) ? [linePoint(row, plan.markColor(index, row), size)] : []).join('');
      if (points) {
        // CT_LineSer: marker, dPt, dLbls, trendline, errBars, cat. The generator writes c:dLbls before c:marker; it moves behind the points.
        const labels = /<c:dLbls>[\s\S]*?<\/c:dLbls>/.exec(out);
        const markerEnd = out.indexOf('</c:marker>') + '</c:marker>'.length;
        if (labels && labels.index < markerEnd) {
          out = out.slice(0, labels.index) + out.slice(labels.index + labels[0].length);
          const end = out.indexOf('</c:marker>') + '</c:marker>'.length;
          out = `${out.slice(0, end)}${points}${labels[0]}${out.slice(end)}`;
        } else out = `${out.slice(0, markerEnd)}${points}${out.slice(markerEnd)}`;
      }
    }
    return out;
  });
}
