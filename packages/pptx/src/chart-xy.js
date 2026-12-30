// 0.38: the connected scatter and the bubble chart in the PPTX export (chart types 'scatter-straight-lines',
// 'scatter-straight-lines-with-markers' and 'bubble', src/chart-types.js).
//
// Core owns the data (`resolveChartData`: the X column, the Y series and a bubble chart's `mapping.size`) and the defaults the chart
// designer's sample decks use; the preview (opf-render charts.js) draws the same marks. This module writes them into the generated
// classic chart part:
//
//   scatter-straight-lines     c:scatterStyle lineMarker; each series a 2 pt line with round caps and joins (a:ln w 25400 cap rnd,
//                              a:round) in the series color, joining the points by straight lines in row order, and no markers
//                              (c:symbol none);
//   ...-with-markers           (scatter-straight-lines-with-markers) the same line with the chart designer's 12 pt circles (c:marker
//                              c:symbol circle, c:size 12);
//   bubble                     a c:bubbleChart (the package writer's bubble type, its sizes in the workbook beside each Y series) with
//                              c:bubbleScale 55, c:showNegBubbles 0 and c:sizeRepresents area, no outline, and the series fill at 80 %
//                              opacity (55 % for a mark a highlight mutes), as the chart designer draws bubbles;
//   point names                the labels of a bubble or connected scatter show each point's name (the category column), which
//                              PowerPoint's own category field (the X value on an XY chart) cannot: one c:dLbl per labeled point with
//                              its text (c:tx c:rich, c:showCatName 1 marks it as the name) in the series' c:dLbls; a highlighted
//                              point's label in its highlight color, and with `dataLabels.marks` 'highlighted' only the highlighted
//                              points (a plain scatter keeps PowerPoint's own labels and deletes the others: deleteUnmarkedLabels).
import {CHART_FILLED_RADAR_OPACITY, CHART_BUBBLE_MUTED_OPACITY, CHART_BUBBLE_OPACITY, CHART_BUBBLE_SCALE, CHART_CONNECTED_MARKER_SIZE, chartLabelText, formatChartLabelNumber, formatDataNumber} from '@openpresentation/opf/composition';

const escapeXml = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[char]));
const NO_LINE = '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>';
const HIDDEN = '<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>';
const DLBL_POS = Object.freeze({center: 'ctr', above: 't', below: 'b', left: 'l', right: 'r'});
/** The line of a connected scatter: 2 pt, round caps and joins (the preview's stroke). */
export const CONNECTED_LINE_EMU = 25400;

const fillOf = spPr => /<a:solidFill>[\s\S]*?<\/a:solidFill>/.exec(spPr)?.[0];

/** The series' own c:spPr (the first, before c:marker, c:dPt and the data references). */
function seriesSpPr(ser) {
  const at = ser.indexOf('<c:spPr>');
  if (at < 0) return undefined;
  const end = ser.indexOf('</c:spPr>', at) + '</c:spPr>'.length;
  return {at, end, xml: ser.slice(at, end)};
}

/**
 * Rewrite the generated scatter or bubble group of an XY chart part for its type `spec` (src/chart-types.js): a plain scatter keeps
 * markers without a line (c:scatterStyle marker), a connected scatter takes its line and markers, a bubble chart its scale
 * (`bubbleScale`, core chartBubbleExportScale).
 */
export function applyXyConstruct(xml, spec, bubbleScale = CHART_BUBBLE_SCALE) {
  if (spec?.bubble) {
    return xml.replace(/<c:bubbleChart>[\s\S]*?<\/c:bubbleChart>/, group => {
      const withoutScale = group.replace(/<c:(bubbleScale|showNegBubbles|sizeRepresents) val="[^"]*"\/>/g, '');
      const at = withoutScale.indexOf('<c:axId ');
      return `${withoutScale.slice(0, at)}<c:bubbleScale val="${bubbleScale}"/><c:showNegBubbles val="0"/><c:sizeRepresents val="area"/>${withoutScale.slice(at)}`;
    });
  }
  if (!spec?.lines) return xml.replace(/<c:scatterStyle val="[^"]*"\/>/, '<c:scatterStyle val="marker"/>');
  return xml.replace(/<c:scatterChart>[\s\S]*?<\/c:scatterChart>/, group => group
    .replace(/<c:scatterStyle val="[^"]*"\/>/, '<c:scatterStyle val="lineMarker"/>')
    .replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
      const own = seriesSpPr(ser);
      if (!own) return ser;
      const fill = fillOf(own.xml) ?? '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>';
      const line = `<c:spPr>${fill}<a:ln w="${CONNECTED_LINE_EMU}" cap="rnd">${fill}<a:prstDash val="solid"/><a:round/></a:ln><a:effectLst/></c:spPr>`;
      let out = ser.slice(0, own.at) + line + ser.slice(own.end);
      out = spec.markers
        ? out.replace(/<c:marker>([\s\S]*?)<\/c:marker>/, (_, inner) => `<c:marker>${inner.replace(/<c:size val="\d+"\/>/, `<c:size val="${CHART_CONNECTED_MARKER_SIZE}"/>`)}</c:marker>`)
        : out.replace(/<c:marker>[\s\S]*?<\/c:marker>/, '<c:marker><c:symbol val="none"/></c:marker>');
      return out.replace(/<c:smooth val="[^"]*"\/>/, '<c:smooth val="0"/>');
    }));
}

/** Put `alpha` (1/1000 %) on the color of a solid fill that carries none (an authored alpha is kept). */
function withAlpha(fill, alpha) {
  if (/<a:alpha\b/.test(fill)) return fill;
  return fill
    .replace(/<a:(srgbClr|schemeClr|sysClr|prstClr)((?:\s+[a-zA-Z]+="[^"]*")*)\s*\/>/, (_, tag, attributes) => `<a:${tag}${attributes}><a:alpha val="${alpha}"/></a:${tag}>`)
    .replace(/<a:(srgbClr|schemeClr|sysClr|prstClr)((?:\s+[a-zA-Z]+="[^"]*")*)>(?!<a:alpha)/, (_, tag, attributes) => `<a:${tag}${attributes}><a:alpha val="${alpha}"/>`);
}

const percent = share => Math.round(share * 100000);

/**
 * The bubble opacity: each series' fill at 80 %, and each point fill (a highlight's c:dPt) too; with a highlight (`plan`,
 * src/chart-highlight.js) a muted series or point at 55 %. Runs after the highlight and theme colors are written.
 */
export function applyBubbleOpacity(xml, plan) {
  return xml.replace(/<c:bubbleChart>[\s\S]*?<\/c:bubbleChart>/, group => {
    let index = 0;
    return group.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
      const series = index++;
      const mutedSeries = plan ? !plan.marks.series[series] && !plan.marks.relatedSeries?.[series] : false;
      const own = seriesSpPr(ser);
      let out = ser;
      if (own) {
        const fill = fillOf(own.xml);
        if (fill) out = out.slice(0, own.at) + own.xml.replace(fill, withAlpha(fill, percent(mutedSeries ? CHART_BUBBLE_MUTED_OPACITY : CHART_BUBBLE_OPACITY))) + out.slice(own.end);
      }
      return out.replace(/<c:dPt>([\s\S]*?)<\/c:dPt>/g, (point, inner) => {
        const row = Number(/<c:idx val="(\d+)"\/>/.exec(inner)?.[1]);
        const muted = plan ? ![plan.accent, plan.related].includes(plan.markColor(series, row)) : false;
        const fill = fillOf(inner);
        return fill ? point.replace(fill, withAlpha(fill, percent(muted ? CHART_BUBBLE_MUTED_OPACITY : CHART_BUBBLE_OPACITY))) : point;
      });
    });
  });
}

/** A filled radar's series: the fill at core's CHART_FILLED_RADAR_OPACITY inside an outline of the series color, as the preview draws it. */
export function applyFilledRadarOpacity(xml) {
  return xml.replace(/<c:radarChart>[\s\S]*?<\/c:radarChart>/, group => !group.includes('<c:radarStyle val="filled"/>') ? group : group.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
    const own = seriesSpPr(ser), fill = own && fillOf(own.xml);
    if (!fill) return ser;
    const line = `<a:ln w="25400" cap="rnd">${fill}<a:round/></a:ln>`;
    const properties = own.xml.replace(/<a:ln\b[\s\S]*?<\/a:ln>|<a:ln\b[^>]*\/>/, '').replace(fill, () => `${withAlpha(fill, percent(CHART_FILLED_RADAR_OPACITY))}${line}`);
    return ser.slice(0, own.at) + properties + ser.slice(own.end);
  }));
}

function textProperties(paint, size, font) {
  const face = escapeXml(font);
  return `<c:txPr><a:bodyPr wrap="none"/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}" b="0" i="0" u="none" strike="noStrike"><a:solidFill>${paint}</a:solidFill>` +
    `<a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
}

/** The text of point `row` of series `series`: core's label parts (the point's name as the category) in the authored order. */
export function pointLabelText(info, series, row) {
  const {labels, names, values, formats, language} = info;
  const value = values?.[series]?.[row];
  const parts = {category: names?.[row] ?? ''};
  if (typeof value === 'number' && Number.isFinite(value)) parts.value = formats?.[series] !== undefined ? formatDataNumber(value, formats[series], language) : formatChartLabelNumber(value, undefined, language);
  return chartLabelText(parts, labels.content, labels.separator);
}

/**
 * Write the point labels of a bubble or connected scatter (`info`: {labels (core's resolved dataLabels), names, values (per Y series,
 * by row), formats (OPF formats per Y series), language, labelColor (hex), size, font, plan (the highlight plan or undefined),
 * moved (core's own places for labels off a line, with `surface` for a fill; the series' block then states the usual position),
 * labeled (`dataLabels.marks`: core's chartLabelMarks, `labeled[series][row]`; absent: every point), sizes (a bubble's sizes by row: a point without one is not drawn)}). Each labeled point gets its
 * text; the chart group's own label settings show nothing, so a point added in PowerPoint stays unlabeled.
 */
export function applyPointNameLabels(xml, info) {
  if (!info?.labels) return xml;
  const element = /<c:bubbleChart>/.test(xml) ? 'bubbleChart' : 'scatterChart';
  const highlighted = (series, row) => Boolean(info.plan && (info.plan.marks.series[series] || info.plan.marks.categories[row]));
  const position = info.labels.position === null || info.labels.position === undefined ? undefined : DLBL_POS[info.labels.position];
  return xml.replace(new RegExp(`<c:${element}>[\\s\\S]*?<\\/c:${element}>`), group => {
    let index = 0;
    const withSeries = group.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
      const series = index++;
      const rows = (info.values?.[series] ?? []).flatMap((value, row) => {
        if (value === null || value === undefined || !Number.isFinite(value)) return [];
        if (info.sizes && !(Number(info.sizes[row]) > 0)) return [];
        if (info.labeled && info.labeled[series]?.[row] !== true) return [];
        return [row];
      });
      const points = rows.map(row => {
        // opf#2092: core's place for a label no author placed, off the lines the chart draws.
        const moved = info.moved?.[series]?.[row], at = moved ? DLBL_POS[moved.position] : position;
        const layout = moved?.shift || moved?.drop ? `<c:layout><c:manualLayout><c:x val="${moved.shift}"/><c:y val="${moved.drop}"/></c:manualLayout></c:layout>` : '';
        const box = moved?.plate ? NO_LINE.replace('<a:noFill/>', `<a:solidFill><a:srgbClr val="${info.surface}"/></a:solidFill>`) : NO_LINE;
        // A highlighted point's name is in its highlight color, as the chart designer labels the points its story is about.
        const paint = highlighted(series, row) ? info.plan.markColor(series, row).xml : `<a:srgbClr val="${info.labelColor}"/>`;
        const face = escapeXml(info.font), run = `sz="${info.size}" b="0" i="0" u="none" strike="noStrike"`;
        const fonts = `<a:solidFill>${paint}</a:solidFill><a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/>`;
        const text = `<c:tx><c:rich><a:bodyPr wrap="none"/><a:lstStyle/><a:p><a:pPr><a:defRPr ${run}>${fonts}</a:defRPr></a:pPr><a:r><a:rPr lang="en-US" ${run}>${fonts}</a:rPr><a:t>${escapeXml(pointLabelText(info, series, row))}</a:t></a:r></a:p></c:rich></c:tx>`;
        return `<c:dLbl><c:idx val="${row}"/>${layout}${text}${box}${textProperties(paint, info.size, info.font)}${at ? `<c:dLblPos val="${at}"/>` : ''}` +
          '<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="1"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbl>';
      }).join('');
      const block = `<c:dLbls>${points}${NO_LINE}${textProperties(`<a:srgbClr val="${info.labelColor}"/>`, info.size, info.font)}${position && info.moved?.[series]?.some(Boolean) ? `<c:dLblPos val="${position}"/>` : ''}${HIDDEN}</c:dLbls>`;
      const without = ser.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, '');
      // CT_ScatterSer and CT_BubbleSer: ... c:marker, c:dPt*, c:dLbls, c:trendline*, c:errBars*, c:xVal ...
      return without.replace(/<c:trendline>|<c:errBars>|<c:xVal>/, head => `${block}${head}`);
    });
    // The group's own label settings: the same text properties, showing nothing.
    const parts = withSeries.split(/(<c:ser>[\s\S]*?<\/c:ser>)/);
    return parts.map((part, at) => at % 2 ? part : part.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, () => `<c:dLbls>${NO_LINE}${textProperties(`<a:srgbClr val="${info.labelColor}"/>`, info.size, info.font)}${HIDDEN}</c:dLbls>`)).join('');
  });
}

/**
 * 0.38: `dataLabels.marks` on a chart whose labels are PowerPoint's own (written by applyDataLabels as series or group c:dLbls): every
 * series takes its label settings (its own block, else a copy of its group's) with a deleted c:dLbl for each point `labeled`
 * (core's chartLabelMarks, `labeled[series][row]`) does not label, so only the chosen marks carry a label. A point that already has
 * its own c:dLbl (a slice, a bar with its own text color) keeps it when labeled. `points` is the number of rows. Series are counted
 * in document order, which is core's order.
 */
export function deleteUnmarkedLabels(xml, {labeled, points}) {
  if (!labeled) return xml;
  const parts = xml.split(/(<c:ser>[\s\S]*?<\/c:ser>)/);
  // The label settings of the group a series stands in: the c:dLbls outside any series, nearest after it (CT_*Chart: ser*, dLbls).
  const groupSettings = at => {
    for (let index = at + 1; index < parts.length; index += 2) {
      const found = /<c:dLbls>([\s\S]*?)<\/c:dLbls>/.exec(parts[index]);
      if (found) return found[1];
      if (/<\/c:(?:bar|line|area|pie|doughnut|radar|scatter|bubble)Chart>/.test(parts[index])) break;
    }
    return undefined;
  };
  const deleted = row => `<c:dLbl><c:idx val="${row}"/><c:delete val="1"/></c:dLbl>`;
  let index = 0;
  return parts.map((part, at) => {
    if (at % 2 === 0) return part;
    const series = index++;
    const own = /<c:dLbls>([\s\S]*?)<\/c:dLbls>/.exec(part);
    const inner = own ? own[1] : groupSettings(at);
    if (inner === undefined) return part;
    const existing = new Map([...inner.matchAll(/<c:dLbl>\s*<c:idx val="(\d+)"\/>[\s\S]*?<\/c:dLbl>/g)].map(match => [Number(match[1]), match[0]]));
    const settings = inner.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g, '');
    const count = Math.max(points, ...[...existing.keys()].map(row => row + 1));
    const entries = Array.from({length: count}, (_, row) => labeled[series]?.[row] === true ? existing.get(row) ?? '' : row < points ? deleted(row) : '').join('');
    const block = `<c:dLbls>${entries}${settings}</c:dLbls>`;
    // CT_*Ser: ... c:dPt*, c:dLbls, c:trendline*, c:errBars*, then the data references.
    return own ? part.replace(own[0], block) : part.replace(/<c:trendline>|<c:errBars>|<c:cat>|<c:xVal>|<c:val>|<c:yVal>/, head => `${block}${head}`);
  }).join('');
}
