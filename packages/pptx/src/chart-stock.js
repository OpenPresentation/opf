// 0.38: the stock chart in the PPTX export (chart type 'stock', src/chart-types.js): open-high-low-close candlesticks as a native
// c:stockChart.
//
// The package writer writes no stock chart, so the chart is written as a line chart of its four series (open, high, low and close, core's
// resolveChartData order) and this module rewrites the generated c:lineChart into a c:stockChart, in CT_StockChart's order:
//
//   c:ser x 4      the series, each with no line (a:ln a:noFill) and no marker (c:symbol none): PowerPoint draws only the candles;
//   c:hiLowLines   the wick of each period from its low to its high: CHART_STOCK_WICK_WIDTH pt in the neutral color;
//   c:upDownBars   the body from its open to its close, c:gapWidth CHART_STOCK_GAP_WIDTH (the chart designer's bodies): the up bars
//                  (close above open) in the named color `positive`, the down bars in `negative`, each a:schemeClr where the name points at a
//                  scheme slot (src/theme-colors.js schemeColorValue), else its sRGB value;
//   c:axId x 2     the category and value axes the line chart already had.
//
// CT_StockChart has no c:grouping, c:varyColors or c:marker, and CT_UpDownBars has no per-point fill, so a stock chart takes no highlight:
// core drops it with chart-option-adapted, and neither engine mutes a period. The preview draws the same candles.
import {CHART_STOCK_CLOSE_WIDTH, CHART_STOCK_GAP_WIDTH, CHART_STOCK_WICK_WIDTH} from '@openpresentation/opf/composition';

const EMU_PER_POINT = 12700;
const SERIES_PROPERTIES = '<c:spPr><a:ln w="19050" cap="rnd"><a:noFill/><a:round/></a:ln><a:effectLst/></c:spPr>';
const NO_MARKER = '<c:marker><c:symbol val="none"/></c:marker>';

/** The series' own c:spPr (the first, before c:marker, c:dPt and the data references), or undefined. */
function seriesSpPr(ser) {
  const at = ser.indexOf('<c:spPr>');
  if (at < 0) return undefined;
  const marker = ser.indexOf('<c:marker>');
  if (marker >= 0 && marker < at) return undefined;
  return {at, end: ser.indexOf('</c:spPr>', at) + '</c:spPr>'.length};
}

/** A series with no line and no marker, its c:dPt overrides dropped (a stock chart's series are not drawn). */
function inkless(ser) {
  let out = ser.replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, '');
  const own = seriesSpPr(out);
  out = own ? out.slice(0, own.at) + SERIES_PROPERTIES + out.slice(own.end) : out.replace(/(<\/c:tx>)/, `$1${SERIES_PROPERTIES}`);
  out = /<c:marker>[\s\S]*?<\/c:marker>/.test(out) ? out.replace(/<c:marker>[\s\S]*?<\/c:marker>/, NO_MARKER) : out.replace('<c:cat>', `${NO_MARKER}<c:cat>`);
  return /<c:smooth val="[^"]*"\/>/.test(out) ? out.replace(/<c:smooth val="[^"]*"\/>/, '<c:smooth val="0"/>') : out.replace('</c:ser>', '<c:smooth val="0"/></c:ser>');
}

/**
 * Rewrite the generated c:lineChart of a stock chart part into a c:stockChart. `colors` holds the three fills as DrawingML color
 * elements (`<a:schemeClr val="accent5"/>` or `<a:srgbClr val="..."/>`): `up`, `down` and `wick`.
 */
export function applyStockConstruct(xml, colors) {
  return xml.replace(/<c:lineChart>([\s\S]*?)<\/c:lineChart>/, (_, body) => {
    const series = [...body.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(([ser]) => inkless(ser)), opened = series.length > 3;
    // OPF 0.41: without an opening price there is no body; the close is a dash across the bar (the marker of the last series).
    if (!opened) series[2] = series[2].replace(NO_MARKER, `<c:marker><c:symbol val="dash"/><c:size val="${CHART_STOCK_CLOSE_WIDTH}"/><c:spPr><a:solidFill>${colors.wick}</a:solidFill><a:ln><a:noFill/></a:ln><a:effectLst/></c:spPr></c:marker>`);
    // The group's own c:dLbls follows its last series.
    const last = body.lastIndexOf('</c:ser>');
    const labels = /<c:dLbls>[\s\S]*?<\/c:dLbls>/.exec(last < 0 ? body : body.slice(last))?.[0] ?? '';
    const axes = [...body.matchAll(/<c:axId val="[^"]*"\/>/g)].map(([axis]) => axis).join('');
    const wick = `<c:hiLowLines><c:spPr><a:ln w="${Math.round(CHART_STOCK_WICK_WIDTH * EMU_PER_POINT)}" cap="flat" cmpd="sng" algn="ctr"><a:solidFill>${colors.wick}</a:solidFill><a:round/></a:ln><a:effectLst/></c:spPr></c:hiLowLines>`;
    const bar = (tag, fill) => `<c:${tag}><c:spPr><a:solidFill>${fill}</a:solidFill><a:ln><a:noFill/></a:ln><a:effectLst/></c:spPr></c:${tag}>`;
    const bars = !opened ? '' : `<c:upDownBars><c:gapWidth val="${CHART_STOCK_GAP_WIDTH}"/>${bar('upBars', colors.up)}${bar('downBars', colors.down)}</c:upDownBars>`;
    return `<c:stockChart>${series.join('')}${labels}${wick}${bars}${axes}</c:stockChart>`;
  });
}
