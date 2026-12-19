// FR-20: chart colors in the PPTX export and import.
//
// Authored chart.colors and highlight.color are written as written (no 3:1 shading) unless colorContrast is "adjust"; colorBy: category
// writes c:varyColors with one c:dPt per bar and imports back; highlight.mutedColor is the fill of the other marks; a chart on a dark
// gradient writes the colors and the text color its preview draws; number format literals are written as Excel literals.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {chartColorForBackdrop, chartColorForFill, slideChartBackdrop} from '@openpresentation/opf/composition';
import {toPptx, fromPptx} from '../dist/index.js';

const decoder = new TextDecoder();
const PASTELS = ['#F4C2C2', '#C9E4CA', '#C6D8F0', '#F6E3B4'];
const data = {columns: ['Shelf', 'Loans'], rows: [['Atlases', 14], ['Poetry', 22], ['Cookbooks', 37], ['Mysteries', 45]]};
const deckOf = (chart, slide = {}, design = {}) => ({design, slides: [{title: 'Chart', ...slide, chart: {dataLabels: 'none', ...chart}}]});
let checks = 0;

async function exportDeck(document, options = {}) {
  const diagnostics = [];
  const bytes = await toPptx(structuredClone(document), {onDiagnostic: d => diagnostics.push(d), ...options});
  const entries = unzipSync(bytes);
  const chart = decoder.decode(entries['ppt/charts/chart1.xml']);
  return {bytes, chart, diagnostics};
}
const seriesOf = xml => [...xml.matchAll(/<c:ser>([\s\S]*?)<\/c:ser>/g)].map(match => match[1]);
const seriesFill = ser => /<c:spPr>\s*<a:solidFill><a:(?:schemeClr|srgbClr) val="(\w+)"\/>/.exec(ser)?.[1];
const pointFills = ser => [...ser.matchAll(/<c:dPt>([\s\S]*?)<\/c:dPt>/g)].map(match => /<a:solidFill><a:(?:schemeClr|srgbClr) val="(\w+)"/.exec(match[1])?.[1]);
const chartOf = deck => deck.slides[0].chart ?? deck.slides[0].blocks?.find(block => block.chart)?.chart;
const hex = color => color.slice(1).toUpperCase();

// 1. Authored colors are written as written; colorContrast: adjust shades them as before.
{
  const asWritten = await exportDeck(deckOf({type: 'line', data: {columns: ['Month', 'A', 'B'], rows: [['Jan', 1, 2], ['Feb', 3, 4]]}, colors: ['#F7B267', '#8FD3E8']}));
  assert.deepEqual(seriesOf(asWritten.chart).map(seriesFill), ['F7B267', '8FD3E8'], 'authored line colors as written');
  // On a white slide the pastels are under 3:1; adjust writes core's 3:1 shade of each.
  const light = {background: {type: 'solid', color: '#FFFFFF'}};
  const lineData = {columns: ['Month', 'A', 'B'], rows: [['Jan', 1, 2], ['Feb', 3, 4]]};
  const kept = await exportDeck(deckOf({type: 'line', data: lineData, colors: ['#F7B267', '#8FD3E8']}, {design: light}));
  assert.deepEqual(seriesOf(kept.chart).map(seriesFill), ['F7B267', '8FD3E8'], 'as written on white too');
  const adjusted = await exportDeck(deckOf({type: 'line', data: lineData, colors: ['#F7B267', '#8FD3E8'], colorContrast: 'adjust'}, {design: light}));
  const fills = seriesOf(adjusted.chart).map(seriesFill);
  assert.equal(fills[0], hex(chartColorForFill('#FFFFFF', '#F7B267')), 'adjust writes the 3:1 shade of series 1 against the slide');
  assert.notEqual(fills[1], '8FD3E8', 'and moves series 2 too');
  checks += 2;
}

// 2. colorBy: category writes c:varyColors and one c:dPt per bar in the authored colors; without it the chart is as before.
{
  const byCategory = await exportDeck(deckOf({type: 'column', data, colors: PASTELS, colorBy: 'category'}));
  assert.match(byCategory.chart, /<c:barChart>[\s\S]*?<c:varyColors val="1"\/>/, 'varyColors on');
  const [series] = seriesOf(byCategory.chart);
  assert.deepEqual(pointFills(series), PASTELS.map(hex), 'one data point fill per category, as written');
  assert.equal(seriesOf(byCategory.chart).length, 1, 'the colored points stay one series');
  const bySeries = await exportDeck(deckOf({type: 'column', data, colors: PASTELS}));
  assert.doesNotMatch(bySeries.chart, /<c:varyColors val="1"\/>/, 'no colorBy: varyColors off');
  assert.deepEqual(pointFills(seriesOf(bySeries.chart)[0]), [], 'no colorBy: no per-point fills');
  // Engine palette (no colors): each category takes the next palette color.
  const palette = await exportDeck(deckOf({type: 'bar', data, colorBy: 'category'}));
  assert.equal(new Set(pointFills(seriesOf(palette.chart)[0])).size, 4, 'four distinct palette colors');
  checks += 3;
}

// 3. colorBy on a chart it does not fit is reported and exports as before.
{
  const two = {columns: ['Shelf', 'A', 'B'], rows: [['x', 1, 2], ['y', 3, 4]]};
  const plain = await exportDeck(deckOf({type: 'column', data: two}));
  const asked = await exportDeck(deckOf({type: 'column', data: two, colorBy: 'category'}));
  assert.equal(asked.chart, plain.chart, 'two series: the chart is untouched');
  const line = await exportDeck(deckOf({type: 'line', data, colorBy: 'category'}));
  assert.doesNotMatch(line.chart, /<c:varyColors val="1"\/>/);
  assert.ok(line.diagnostics.some(d => d.code === 'chart-option-adapted' && d.option === 'colorBy'), 'a line chart reports colorBy as adapted');
  checks += 2;
}

// 4. Import: colorBy and the colors come back from the record, and from the chart part alone without one.
{
  const chart = {type: 'column', data, colors: PASTELS, colorBy: 'category'};
  const {bytes} = await exportDeck(deckOf(chart));
  const imported = chartOf(await fromPptx(bytes));
  assert.equal(imported.colorBy, 'category');
  assert.deepEqual(imported.colors, PASTELS);
  const bare = chartOf(await fromPptx(await toPptx(deckOf(chart), {provenance: false})));
  assert.equal(bare.colorBy, 'category', 'no record: c:varyColors with c:dPt reads as colorBy');
  assert.deepEqual(bare.colors, PASTELS, 'no record: the point fills read as the colors');
  const plain = chartOf(await fromPptx(await toPptx(deckOf({type: 'column', data}), {provenance: false})));
  assert.equal(plain.colorBy, undefined, 'a chart without per-point colors imports no colorBy');
  checks += 3;
}

// 5. highlight.color and highlight.mutedColor are the fills of the highlighted and the other bars.
{
  const highlight = {categories: ['Cookbooks'], color: '#E07A5F', mutedColor: '#D9D4CC'};
  const {chart, bytes} = await exportDeck(deckOf({type: 'column', data, highlight}));
  const [series] = seriesOf(chart);
  assert.equal(seriesFill(series), 'D9D4CC', 'the rest in the muted color, as written');
  assert.deepEqual(pointFills(series), ['E07A5F'], 'the highlighted bar in the highlight color, as written');
  assert.deepEqual(chartOf(await fromPptx(bytes)).highlight, highlight, 'the highlight returns whole from the record');
  // A scheme name stays a theme color.
  const themed = await exportDeck(deckOf({type: 'column', data, highlight: {categories: ['Cookbooks'], color: 'accent2'}}));
  assert.deepEqual(pointFills(seriesOf(themed.chart)[0]), ['accent2'], 'accent2 is written as the theme color');
  // A highlight color with alpha keeps it, as a chart.colors entry does, and adjust leaves it as written.
  for (const colorContrast of [undefined, 'adjust']) {
    const translucent = await exportDeck(deckOf({type: 'column', data, highlight: {categories: ['Cookbooks'], color: '#C2410C80', mutedColor: '#D6D3D140'}, ...(colorContrast ? {colorContrast} : {})}));
    const [bars] = seriesOf(translucent.chart);
    assert.match(bars, /<c:dPt>[\s\S]*?<a:srgbClr val="C2410C"><a:alpha val="50196"\/><\/a:srgbClr>[\s\S]*?<\/c:dPt>/, `the highlight alpha is written (${colorContrast ?? 'as-written'})`);
    assert.match(bars.replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, ''), /<c:spPr>\s*<a:solidFill><a:srgbClr val="D6D3D1"><a:alpha val="25098"\/><\/a:srgbClr>/, 'the muted alpha is written');
  }
  checks += 3;
}

// 6. A chart on a dark gradient: the authored colors as written and the chart text in the light text color the preview draws.
{
  const gradient = {type: 'gradient', gradient: {angle: 35, stops: [{color: '#1F2933', position: 0}, {color: '#52606D', position: 0.5}, {color: '#7B8794', position: 1}]}};
  const chartData = {columns: ['Month', 'Ridge', 'Lake'], rows: [['Mar', 18, 9], ['Apr', 31, 17], ['May', 52, 33]]};
  const {chart} = await exportDeck(deckOf({type: 'line-with-markers', data: chartData, colors: ['#F7B267', '#8FD3E8'], dataLabels: 'all'}, {design: {background: gradient, variant: 'dark1'}}));
  assert.deepEqual(seriesOf(chart).map(seriesFill), ['F7B267', '8FD3E8'], 'series colors as written on the gradient');
  const textFills = [...chart.matchAll(/<c:txPr>[\s\S]*?<a:solidFill><a:(?:schemeClr|srgbClr) val="(\w+)"\/>/g)].map(match => match[1]);
  assert.ok(textFills.length > 0, 'the chart writes its text color');
  assert.ok(!textFills.includes('bg1'), `the chart text is not the dark background color (${textFills.join(', ')})`);
  checks += 2;
}

// 7. E5: number format literals are written as Excel literals, never with the quotes printed as text.
{
  const {chart} = await exportDeck(deckOf({type: 'column', data: {columns: [{name: 'Shelf'}, {name: 'Loans', format: '$#,##0"m"'}], rows: data.rows}, dataLabels: 'all'}));
  const codes = [...chart.matchAll(/formatCode="([^"]*)"/g)].map(match => match[1]).concat([...chart.matchAll(/<c:formatCode>([^<]*)<\/c:formatCode>/g)].map(match => match[1]));
  assert.ok(codes.includes('$#,##0&quot;m&quot;'), `the value format is $#,##0"m" (${codes.join(' | ')})`);
  assert.ok(!codes.some(code => code.includes('\\&quot;')), 'no escaped quote is written');
  checks += 1;
}

// 8. E5: sibling charts of two dimensions keep their own value axes in the file (the same dimension still shares one).
{
  const siblings = (second) => ({slides: [{title: 'Two charts', blocks: [
    {chart: {type: 'column', dataLabels: 'none', data: {columns: ['Tier', {name: 'Fee', format: '$#,##0'}], rows: [['Basic', 55], ['Plus', 98]]}}},
    {chart: {type: 'column', dataLabels: 'none', data: {columns: [second, {name: 'Fee', format: '$#,##0'}], rows: [['Small', 11], ['Large', 31]]}}},
  ]}]});
  const maxima = async document => {
    const entries = unzipSync(await toPptx(structuredClone(document)));
    return Object.keys(entries).filter(name => /^ppt\/charts\/chart\d+\.xml$/.test(name)).sort()
      .map(name => /<c:valAx>[\s\S]*?<c:max val="([^"]+)"\/>/.exec(decoder.decode(entries[name]))?.[1]);
  };
  const apart = await maxima(siblings('Room'));
  assert.notEqual(apart[0], apart[1], `two dimensions, two axes (${apart.join(', ')})`);
  const shared = await maxima(siblings('Tier'));
  assert.equal(shared[0], shared[1], `one dimension, one axis (${shared.join(', ')})`);
  checks += 2;
}

// 9. E5: a funnel writes a cx:dataPt per bar that has its own chart.colors entry.
{
  const stages = {columns: ['Stage', 'People'], rows: [['Visit', 900], ['Trial', 400], ['Buy', 120]]};
  const chartex = async colors => {
    const entries = unzipSync(await toPptx(deckOf({type: 'funnel', data: stages, ...(colors ? {colors} : {})})));
    return decoder.decode(entries[Object.keys(entries).find(name => /^ppt\/charts\/chartEx\d+\.xml$/.test(name))]);
  };
  const dataPoints = xml => [...xml.matchAll(/<cx:dataPt idx="(\d+)"><cx:spPr><a:solidFill><a:srgbClr val="(\w+)"/g)].map(match => `${match[1]}:${match[2]}`);
  const series = xml => /<cx:series\b[^>]*>[\s\S]*?<cx:spPr><a:solidFill><a:srgbClr val="(\w+)"/.exec(xml)?.[1];
  const three = await chartex(['#2A9D8F', '#E9C46A', '#E76F51']);
  assert.equal(series(three), '2A9D8F', 'the series takes the first entry');
  assert.deepEqual(dataPoints(three), ['1:E9C46A', '2:E76F51'], 'bars 2 and 3 their own entries');
  assert.deepEqual(dataPoints(await chartex(['#2A9D8F', '#E9C46A'])), ['1:E9C46A'], 'the bar past the last entry keeps the series color');
  assert.deepEqual(dataPoints(await chartex(['#2A9D8F'])), [], 'one entry: no points');
  assert.deepEqual(dataPoints(await chartex()), [], 'no colors: no points');
  checks += 3;
}

// 10. E5: a point anchor on a horizontal bar chart with options pins the preview's plot, which the export writes as the inner plot.
{
  const anchored = shapes => ({slides: [{title: 'Anchored', blocks: [{id: 'bars', chart: {type: 'bar', legend: 'none', colors: ['#5B8C85'], data}}], ...(shapes ? {shapes} : {})}]});
  const plotLayout = async document => /<c:plotArea><c:layout><c:manualLayout>([\s\S]*?)<\/c:manualLayout>/.exec(decoder.decode(unzipSync(await toPptx(document))['ppt/charts/chart1.xml']))?.[1];
  const pinned = await plotLayout(anchored([{shape: 'ellipse', fill: 'none', at: {block: 'bars', point: 'Cookbooks', edge: 'end', widthPx: 40, heightPx: 40}}]));
  assert.match(pinned ?? '', /<c:layoutTarget val="inner"\/>/, 'the anchored chart writes the inner plot');
  assert.equal(await plotLayout(anchored()), pinned, 'the anchor does not move the plot the chart has without it');
  checks += 2;
}

// 11. E5: a line break in a category label is written into the category text (PowerPoint shows it) and imports back.
{
  const broken = {columns: ['Shelf', 'Loans'], rows: [['Atlases\nand maps', 14], ['Poetry', 22]]};
  const {chart, bytes} = await exportDeck(deckOf({type: 'column', data: broken}));
  assert.match(chart, /<c:pt idx="0"><c:v>Atlases\nand maps<\/c:v><\/c:pt>/, 'the category cache keeps the break');
  assert.equal(chartOf(await fromPptx(bytes)).data.rows[0][0], 'Atlases\nand maps', 'the break imports back');
  checks += 2;
}

// 12. E5: a series color with alpha is written with it: a transparent series (the offset of a floating bar) stays invisible.
{
  const light = {background: {type: 'solid', color: '#FFFFFF'}};
  const span = {columns: ['Stage', 'Offset', 'Span'], rows: [['Plan', 10, 5], ['Build', 12, 8]]};
  const {chart} = await exportDeck(deckOf({type: 'stacked-bar', data: span, colors: ['#FFFFFF00', '#33669980']}, {design: light}));
  const fills = seriesOf(chart).map(ser => /<c:spPr><a:solidFill>(<a:srgbClr val="\w+"(?:\/>|>[\s\S]*?<\/a:srgbClr>))/.exec(ser)?.[1]);
  assert.deepEqual(fills, ['<a:srgbClr val="FFFFFF"><a:alpha val="0"/></a:srgbClr>', '<a:srgbClr val="336699"><a:alpha val="50196"/></a:srgbClr>'], 'alpha written on each series fill');
  const line = await exportDeck(deckOf({type: 'line', data: span, colors: ['#FFFFFF00']}, {design: light}));
  assert.match(seriesOf(line.chart)[0], /<a:ln\b[^>]*><a:solidFill><a:srgbClr val="FFFFFF"><a:alpha val="0"\/><\/a:srgbClr>/, 'a line series: its line too');
  const opaque = await exportDeck(deckOf({type: 'stacked-bar', data: span, colors: ['#FFFFFF', '#336699']}, {design: light}));
  assert.ok(!opaque.chart.includes('<a:alpha'), 'opaque colors write no alpha');
  const byCategory = {type: 'column', data, colors: ['#F4C2C2', '#C9E4CA00', '#C6D8F0', '#F6E3B4'], colorBy: 'category'};
  const exported = await exportDeck(deckOf(byCategory, {design: light}));
  assert.deepEqual(pointFills(seriesOf(exported.chart)[0]), ['F4C2C2', 'C9E4CA', 'C6D8F0', 'F6E3B4']);
  assert.equal((exported.chart.match(/<a:alpha val="0"\/>/g) ?? []).length, 1, 'colorBy: the one transparent bar');
  assert.deepEqual(chartOf(await fromPptx(await toPptx(deckOf(byCategory, {design: light}), {provenance: false}))).colors, byCategory.colors, 'the alpha imports back');
  checks += 5;
}

// 13. P7: a combo chart writes the value-axis scale its preview draws (c:min, c:max, c:majorUnit on each value axis), with or without a
// secondary axis; before, PowerPoint chose its own (0 to 180,000 by 20,000 against the preview's 0 to 200,000 by 50,000).
{
  const {toSvg} = await import('@openpresentation/opf-render');
  const orders = {columns: ['Month', 'Orders', 'Returns'], rows: [['Jan', 120000, 52000], ['Feb', 152000, 61000], ['Mar', 171000, 70000], ['Apr', 166000, 64000]]};
  const scaleOf = xml => [...xml.matchAll(/<c:valAx>([\s\S]*?)<\/c:valAx>/g)].map(([, axis]) => ['min', 'max', 'majorUnit'].map(key => Number(new RegExp(`<c:${key} val="([^"]+)"`).exec(axis)?.[1])));
  const ticksOf = ([min, max, unit]) => Array.from({length: Math.round((max - min) / unit) + 1}, (_, index) => min + index * unit);
  for (const chart of [{type: 'combo', data: orders, lineSeries: ['Returns']}, {type: 'combo', data: orders, lineSeries: ['Returns'], secondaryAxis: ['Returns']}]) {
    const document = deckOf(chart);
    const scales = scaleOf((await exportDeck(document)).chart);
    assert.equal(scales.length, chart.secondaryAxis ? 2 : 1);
    assert.ok(scales.every(scale => scale.every(Number.isFinite)), `every value axis has its scale (${JSON.stringify(scales)})`);
    const svg = toSvg(structuredClone(document), 1, {trace: true});
    const preview = [...svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)].filter(([, attrs]) => /data-opf-path="slides\.0\.chart"/.test(attrs))
      .map(([, , body]) => body.replace(/<[^>]+>/g, '').replace(/,/g, '')).filter(text => /^-?\d+(\.\d+)?$/.test(text)).map(Number);
    assert.deepEqual(preview, scales.flatMap(ticksOf), 'the preview draws the ticks the export writes');
  }
  assert.deepEqual(scaleOf((await exportDeck(deckOf({type: 'combo', data: orders, lineSeries: ['Returns']}))).chart)[0], [0, 200000, 50000]);
  checks += 3;
}

// FR-20 (owner, 2026-12-19): on a gradient surface adjust writes each authored color at 3:1 against every stop, the colors the preview
// draws (core chartPaletteForFill with the surface's backdrop); on a picture without a whole-frame scrim it writes them as written.
{
  const stops = ['#F8F5EF', '#29343C'];
  const surfaceDeck = (surface, colorContrast) => ({design: {variant: 'light1'}, slides: [{title: 'Chart', blocks: [{surface: {...surface, padding: 24}, chart: {type: 'column', data: {columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]]}, dataLabels: 'none', colors: ['#FDE68A', '#FBCFE8'], ...(colorContrast ? {colorContrast} : {})}}]}]});
  const gradient = {fill: {gradient: {type: 'linear', angle: 0, stops: [{color: stops[0], position: 0}, {color: stops[1], position: 1}]}}};
  const shaded = seriesOf((await exportDeck(surfaceDeck(gradient, 'adjust'))).chart).map(seriesFill);
  assert.deepEqual(shaded, [chartColorForBackdrop(stops, '#FDE68A'), chartColorForBackdrop(stops, '#FBCFE8')].map(hex), 'adjust writes the shade that holds on every stop');
  const picture = {image: {src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', alt: 'A picture'}};
  assert.deepEqual(seriesOf((await exportDeck(surfaceDeck(picture, 'adjust'))).chart).map(seriesFill), ['FDE68A', 'FBCFE8'], 'adjust writes the colors as written on a picture');
  checks += 2;
}

// FR-20 (release lead, 2026-12-19): a chart on a slide gradient writes its text in the color the preview draws, one that reads on every
// stop (core chartTextColor): white on a dark gradient under a light variant, not the dark text chosen for the variant's light background.
{
  const document = {design: {variant: 'light1', background: {type: 'gradient', gradient: {angle: 0, stops: [{color: '#1F2933', position: 0}, {color: '#46525E', position: 1}]}}}, slides: [{title: 'Chart', chart: {type: 'column', legend: 'bottom', data: {columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]]}}}]};
  const {chart} = await exportDeck(document);
  const textFills = [...chart.matchAll(/<c:txPr>[\s\S]*?<a:solidFill>([\s\S]*?)<\/a:solidFill>/g)].map(match => match[1]);
  assert.ok(textFills.length > 0, 'the chart writes its text color');
  assert.deepEqual([...new Set(textFills)], ['<a:srgbClr val="FFFFFF"/>'], 'the chart text reads on every stop');
  checks += 2;
}

// FR-20 (schema review H1/M2): a chart directly on the slide: adjust writes the shade that holds on every color of the slide gradient, and
// the colors as written on a slide picture without a whole-frame overlay, as the preview draws them.
{
  const stops = ['#F8F5EF', '#29343C'];
  const onSlide = (background) => ({design: {variant: 'light1', background}, slides: [{title: 'Chart', chart: {type: 'column', data: {columns: ['Month', 'Shop', 'Web'], rows: [['Jan', 42, 31], ['Feb', 47, 36]]}, dataLabels: 'none', colors: ['#FDE68A', '#FBCFE8'], colorContrast: 'adjust'}}]});
  const backdrop = slideChartBackdrop({kind: 'gradient', stops: stops.map((color, position) => ({color, position}))});
  const shaded = seriesOf((await exportDeck(onSlide({type: 'gradient', gradient: {angle: 0, stops: stops.map((color, position) => ({color, position}))}}))).chart).map(seriesFill);
  assert.deepEqual(shaded, ['#FDE68A', '#FBCFE8'].map(color => hex(chartColorForBackdrop(backdrop, color))), 'adjust writes what the preview draws on the slide gradient');
  assert.deepEqual(shaded, ['FDE68A', 'FBCFE8'], 'no shade holds from light to dark: the two series stay as written and apart');
  const picture = {type: 'image', src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', fit: 'cover'};
  assert.deepEqual(seriesOf((await exportDeck(onSlide(picture))).chart).map(seriesFill), ['FDE68A', 'FBCFE8'], 'adjust writes the colors as written on a slide picture');
  checks += 2;
}

console.log(`fr-20 chart colors: ${checks} checks passed`);
