// FF-22b: the seven chartex chart types export as native Office 2016 chartex
// parts (cx:chartSpace) wrapped in mc:AlternateContent, agree with the core
// catalog, round-trip through fromPptx and stay deterministic. RR-105: the
// mc:Fallback is a picture of OPF's preview of the chart and no classic chart
// part is written; when the picture cannot be drawn (no rasterizer: the CLASSIC
// options below) the classic clustered column chart is the fallback, with the
// same chartex parts byte for byte, so the comparisons of the chartex part
// with the classic chart run on that form.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {renameRecordKeys} from '@openpresentation/opf';
import {readFileSync} from 'node:fs';
import {strFromU8, strToU8, zipSync} from 'fflate';
import {unzipDrawn as unzipSync} from './helpers/drawn-colors.mjs';
import {XMLValidator} from 'fast-xml-parser';
import {catalogDisplay} from '@openpresentation/gallery';
import {ENGINE_DEFAULT_COLOR_SCHEME, chartDrawPlan, chartMapPlan, resolveChartData} from '@openpresentation/opf/composition';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';
import {colorsInXml, themeColorsOf, clrMapOf} from './helpers/scheme-colors.mjs';
import {packageIntegrity} from './helpers/package-integrity.mjs';
import {CHART_TYPES, CHARTEX_NAMESPACES, chartTypeFromChartex, resolveChartType} from '../dist/chart-types.js';
import {CHARTEX_CONTENT_TYPES, CHARTEX_RELATIONSHIP_TYPES, chartexPointColors, columnLetters, scottBinCount} from '../dist/chartex.js';
import {FORMER_DESIGN} from './helpers/former-default.mjs';

// OPF 0.15: chart types are an engine vocabulary (core CHART_TYPES); their catalog records (Open XML and renderer mappings)
// are gallery display metadata in the opt-in snapshot's catalogDisplay.chartTypes.
const chartTypeRecords = Array.isArray(catalogDisplay.chartTypes) ? catalogDisplay.chartTypes : Object.entries(catalogDisplay.chartTypes).map(([id, record]) => ({id, ...record}));

const CX = 'http://schemas.microsoft.com/office/drawing/2014/chartex';
const categoryData = {columns: ['Region', 'Value'], rows: [['North', 42], ['South', 31], ['East', -8], ['West', 19]]};
const boxData = {columns: ['Team', 'Cycle', 'Review'], rows: [['Alpha', 5, 7], ['Alpha', 8, 4], ['Beta', 12, 9], ['Beta', 3, 2], ['Beta', 6, 8]]};
const singleData = {columns: ['Sample'], rows: [[3], [5], [8], [13], [5.5], [9]]};
const chartexIds = Object.keys(CHART_TYPES).filter((id) => CHART_TYPES[id].family === 'chartex');
assert.deepEqual(chartexIds, ['treemap', 'sunburst', 'histogram', 'pareto', 'box-and-whisker', 'waterfall', 'funnel', 'world']);
// LH-60: a map plots places; over other categories (North, South) it is drawn as clustered columns.
// 0.38: countries and US states are drawn as the bundled map, written as shapes (test/chart-map.mjs); places of neither map
// (provinces) are still PowerPoint's own map chart, which this file covers.
const mapData = {columns: ['Province', 'Value'], rows: [['Ontario', 42], ['Quebec', 31], ['Alberta', -8], ['Manitoba', 19]]};
// RR-105: valid native aggregation control; the exact negative case is retained in histogram-negative-category.mjs.
const histogramData = {...categoryData, rows: categoryData.rows.map(([label, value]) => [label, Math.abs(value)])};
// Native aggregation controls use supported nonnegative categories; signed Pareto has its own strict combo controls.
const dataFor = (id) => (id === 'box-and-whisker' ? boxData : id === 'world' ? mapData : ['histogram', 'pareto'].includes(id) ? histogramData : categoryData);

// Exercise eligible native constructs explicitly; the auto default and data-domain fallbacks are checked below.
async function exportDeck(slides, options = {}, design = undefined) {
  const diagnostics = [];
  const bytes = await toPptx({...(design ? {design} : {}), slides}, {chartex: 'native', ...options, onDiagnostic: (diagnostic) => diagnostics.push(diagnostic)});
  const parts = unzipSync(bytes, {literalChartexText: true});
  const part = (name) => strFromU8(parts[name]);
  const relationships = (name) => Object.fromEntries([...part(name.replace(/([^/]+)$/, '_rels/$1.rels')).matchAll(/<Relationship\b([^>]*)\/>/g)].map(([, attrs]) => {
    const attr = (key) => attrs.match(new RegExp(`\\b${key}="([^"]*)"`))?.[1];
    return [attr('Id'), {type: attr('Type'), target: attr('Target')}];
  }));
  return {bytes, parts, part, relationships, diagnostics};
}
// RR-105: without a rasterizer the chart's fallback picture cannot be drawn and the classic chart stays the mc:Fallback.
const CLASSIC = {svgRasterizer: async () => { throw Object.assign(new Error('no rasterizer'), {code: 'svg-rasterizer-unavailable'}); }};
// RR-96: a colour is `a:srgbClr` or `a:schemeClr` (a role of the deck with the luminance transforms of a derived neutral), written as an
// element with or without children. Parts are compared on the colour *element*: `norm` makes an empty `<a:X ...></a:X>` self-closing so the
// classic part and the chartex and style parts can be compared whichever way each was serialized.
const norm = (xml) => xml.replace(/<a:(srgbClr|schemeClr)((?:\s[^>]*?)?)><\/a:\1>/g, '<a:$1$2/>');
const COLOR = '(<a:(?:srgbClr|schemeClr)\\b[^>]*?/>|<a:(?:srgbClr|schemeClr)\\b[^>]*?>[\\s\\S]*?</a:(?:srgbClr|schemeClr)>)';
// The parts are read with the chartex text as literal sRGB and its fills and lines as the theme slot after the slide's color map (dk1, lt1,
// dk2, lt2), where the classic part names the mapped value (tx1 with a luminance transform). `slotted` is a classic element in the chartex
// form; `near` says a classic element resolves (through the exported theme and the master's map) to within one step per channel of a literal.
const MAPPED_DEFAULT = {bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2'};
const slotted = (element, parts) => {
  const map = {...MAPPED_DEFAULT, ...clrMapOf(strFromU8(parts['ppt/slideMasters/slideMaster1.xml']))};
  return element.replace(/<a:schemeClr val="(bg1|tx1|bg2|tx2)"/, (_, value) => `<a:schemeClr val="${map[value]}"`);
};
const near = (element, literal, parts) => {
  const {hex} = colorsInXml(element, themeColorsOf(strFromU8(parts['ppt/theme/theme1.xml'])), clrMapOf(strFromU8(parts['ppt/slideMasters/slideMaster1.xml'])))[0];
  const target = /<a:srgbClr val="(\w{6})"\/>/.exec(literal)?.[1];
  return Boolean(target) && [0, 2, 4].every((i) => Math.abs(parseInt(hex.slice(i, i + 2), 16) - parseInt(target.slice(i, i + 2), 16)) <= 1);
};
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const attribute = (xml, name) => xml.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
const points = (block) => [...block.matchAll(/<cx:pt idx="(\d+)">([^<]*)<\/cx:pt>/g)].map(([, idx, value]) => [Number(idx), value]);
const chartChildren = (xml) => [...xml.matchAll(/<cx:(\w+)\b/g)].map(([, name]) => name);

let checks = 0;

// ---------------------------------------------------------------------------
// Each chartex id: parts, relationships, content types, the alternate-content frame and the cx:chartSpace structure.
const expectedLayout = {
  treemap: {layoutIds: ['treemap'], dimension: 'size', requires: 'cx1', layoutPr: /<cx:layoutPr><cx:parentLabelLayout val="none"\/><\/cx:layoutPr>/, axes: 0, dataLabels: /<cx:dataLabels pos="ctr"><cx:txPr>[\s\S]*?<\/cx:txPr><cx:visibility seriesName="0" categoryName="1" value="0"\/>(?:<cx:dataLabel idx="\d+"><cx:txPr><a:bodyPr\/><a:lstStyle\/><a:p><a:pPr><a:defRPr [^>]*>(?:(?!<\/a:pPr>)[\s\S])*<\/a:pPr><a:fld [^>]*type="CATEGORYNAME">[\s\S]*?<\/a:fld><a:endParaRPr lang="en-US"\/><\/a:p><\/cx:txPr><\/cx:dataLabel>)+<\/cx:dataLabels>/},
  // 0.38: a sunburst over one level is one ring, labeled like a treemap.
  sunburst: {layoutIds: ['sunburst'], dimension: 'size', requires: 'cx1', layoutPr: null, axes: 0, dataLabels: /<cx:dataLabels pos="ctr"><cx:txPr>[\s\S]*?<\/cx:txPr><cx:visibility seriesName="0" categoryName="1" value="0"\/>(?:<cx:dataLabel idx="\d+"><cx:txPr><a:bodyPr\/><a:lstStyle\/><a:p><a:pPr><a:defRPr [^>]*>(?:(?!<\/a:pPr>)[\s\S])*<\/a:pPr><a:fld [^>]*type="CATEGORYNAME">[\s\S]*?<\/a:fld><a:endParaRPr lang="en-US"\/><\/a:p><\/cx:txPr><\/cx:dataLabel>)+(?:<cx:dataLabelHidden idx="\d+"\/>)*<\/cx:dataLabels>/},
  histogram: {layoutIds: ['clusteredColumn'], dimension: 'val', requires: 'cx1', layoutPr: /<cx:layoutPr><cx:aggregation\/><\/cx:layoutPr>/, axes: 2},
  pareto: {layoutIds: ['clusteredColumn', 'paretoLine'], dimension: 'val', requires: 'cx1', layoutPr: /<cx:layoutPr><cx:aggregation\/><\/cx:layoutPr>/, axes: 3},
  'box-and-whisker': {layoutIds: ['boxWhisker', 'boxWhisker'], dimension: 'val', requires: 'cx1', layoutPr: /<cx:layoutPr><cx:visibility meanLine="0" meanMarker="1" nonoutliers="0" outliers="1"\/><cx:statistics quartileMethod="exclusive"\/><\/cx:layoutPr>/, axes: 2},
  // LH-107: a waterfall labels every bar with its signed value by default (a total unsigned) and drops its value axis.
  waterfall: {layoutIds: ['waterfall'], dimension: 'val', requires: 'cx1', layoutPr: /<cx:layoutPr><cx:visibility connectorLines="1"\/><\/cx:layoutPr>/, axes: 2, dataLabels: /<cx:dataLabels pos="outEnd"><cx:numFmt formatCode="&quot;\+&quot;General;&quot;−&quot;General;General" sourceLinked="0"\/>/},
  // DD-31: a funnel's labels have one color (the series cx:txPr and the style part), no point labels.
  funnel: {layoutIds: ['funnel'], dimension: 'val', requires: 'cx2', layoutPr: null, axes: 2, dataLabels: /<cx:dataLabels pos="ctr"><cx:txPr>[\s\S]*?<\/cx:txPr><cx:visibility seriesName="0" categoryName="0" value="1"\/><\/cx:dataLabels>/},
  world: {layoutIds: ['regionMap'], dimension: 'colorVal', requires: 'cx4', layoutPr: /<cx:layoutPr><cx:geography cultureLanguage="en-US" cultureRegion="US" attribution="Powered by Bing"\/><\/cx:layoutPr>/, axes: 0},
};
assert.deepEqual(Object.keys(expectedLayout), chartexIds);

for (const id of chartexIds) {
  const want = expectedLayout[id];
  const data = dataFor(id);
  // DD-07b: the parity of the two parts is checked on the former default navy, where every series color is a lifted literal in both. On a
  // light ground the classic part writes a scheme color where the chartex part writes the softened literal (follow-up to DD-07b).
  const {parts, part, relationships, diagnostics: classicDiagnostics} = await exportDeck([{title: id, chart: {type: id, data}}], CLASSIC, FORMER_DESIGN);
  const spec = CHART_TYPES[id];
  // RR-105: the default export: the same chartex parts, the preview's picture as the mc:Fallback, no classic chart part.
  const picture = await exportDeck([{title: id, chart: {type: id, data}}], {}, FORMER_DESIGN), diagnostics = picture.diagnostics;
  assert.deepEqual(classicDiagnostics.map((diagnostic) => diagnostic.code), [...diagnostics.map((diagnostic) => diagnostic.code), 'chartex-fallback-picture-unavailable'], `${id}: the classic form says why it has no picture`);
  for (const name of ['ppt/charts/chartEx1.xml', 'ppt/charts/_rels/chartEx1.xml.rels', 'ppt/charts/style1.xml', 'ppt/charts/colors1.xml', 'ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx']) {
    assert.ok(picture.parts[name], `${id}: ${name} is written beside the picture`);
    assert.deepEqual(picture.parts[name], parts[name], `${id}: ${name} is the same with either fallback`);
  }
  assert.deepEqual(Object.keys(picture.parts).filter((name) => /^ppt\/charts\/(?:_rels\/)?chart\d+\.xml/.test(name)), [], `${id}: no classic chart part beside the picture`);
  assert.ok(!Object.values(picture.relationships('ppt/slides/slide1.xml')).some((rel) => rel.type.endsWith('/relationships/chart')), `${id}: no slide relationship to a classic chart`);
  assert.doesNotMatch(picture.part('[Content_Types].xml'), /PartName="\/ppt\/charts\/chart\d+\.xml"/, `${id}: no classic chart content type`);
  {
    const slide = picture.part('ppt/slides/slide1.xml'), alternate = slide.match(/<mc:AlternateContent\b[\s\S]*?<\/mc:AlternateContent>/g);
    assert.equal(alternate.length, 1, `${id}: one alternate-content frame`);
    const choice = alternate[0].match(/<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>/)[1], fallback = alternate[0].match(/<mc:Fallback>([\s\S]*?)<\/mc:Fallback>/)[1];
    const classicChoice = part('ppt/slides/slide1.xml').match(/<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>/)[1], masked = (xml) => xml.replace(/(<cx:chart\b[^>]*\br:id=")[^"]+"/, '$1#"');
    assert.equal(masked(choice), masked(classicChoice), `${id}: the choice is the same with either fallback, but for its relationship id`);
    assert.match(fallback, /^<p:pic>[\s\S]*<a:blip r:embed="[^"]+"><a:extLst><a:ext uri="\{96DAC541-7B7A-43D3-8B79-37D633B846F1\}"><asvg:svgBlip [^>]*\/><\/a:ext><\/a:extLst><\/a:blip>[\s\S]*<\/p:pic>$/, `${id}: the fallback is an SVG picture over its PNG`);
    const cNvPr = (xml) => xml.match(/<p:cNvPr\b[^>]*?(?:\/>|>[\s\S]*?<\/p:cNvPr>)/)[0], offsetAndSize = (xml) => xml.match(/<(?:p|a):xfrm>([\s\S]*?)<\/(?:p|a):xfrm>/)[1];
    const withoutId = (xml) => xml.replace(/(<p:cNvPr\b[^>]*\bid=")\d+"/, '$1#"');
    assert.equal(withoutId(cNvPr(fallback)), withoutId(cNvPr(choice)), `${id}: the picture has the frame's name and alt text`);
    const ids = [...slide.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, `${id}: unique object ids across choice and fallback picture`);
    assert.equal(offsetAndSize(fallback), offsetAndSize(choice), `${id}: the picture has the frame's transform`);
    assert.equal([...slide.matchAll(/<p:graphicFrame>/g)].length, 1, `${id}: one chart frame`);
    assert.deepEqual(packageIntegrity(picture.parts), [], `${id}: the package is consistent`);
  }
  assert.equal(spec.requires, want.requires, `${id}: requires`);
  assert.equal(spec.dimension, want.dimension, `${id}: dimension`);

  // Parts and content types.
  for (const name of ['ppt/charts/chart1.xml', 'ppt/charts/chartEx1.xml', 'ppt/charts/style1.xml', 'ppt/charts/colors1.xml', 'ppt/charts/_rels/chartEx1.xml.rels', 'ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx']) {
    assert.ok(parts[name], `${id}: ${name} is written`);
  }
  assert.equal(Object.keys(parts).filter((name) => /^ppt\/charts\/chartEx\d+\.xml$/.test(name)).length, 1, `${id}: one chartEx part`);
  const contentTypes = part('[Content_Types].xml');
  assert.ok(contentTypes.includes(`<Override PartName="/ppt/charts/chartEx1.xml" ContentType="${CHARTEX_CONTENT_TYPES.chart}"/>`), `${id}: chartEx content type`);
  assert.ok(contentTypes.includes(`<Override PartName="/ppt/charts/style1.xml" ContentType="${CHARTEX_CONTENT_TYPES.style}"/>`), `${id}: style content type`);
  assert.ok(contentTypes.includes(`<Override PartName="/ppt/charts/colors1.xml" ContentType="${CHARTEX_CONTENT_TYPES.colors}"/>`), `${id}: colors content type`);
  for (const [, partName] of contentTypes.matchAll(/<Override\b[^>]*\bPartName="([^"]+)"/g)) assert.ok(parts[partName.slice(1)], `${id}: override ${partName} names a part`);

  // Relationships: the chartEx part shares the classic chart's workbook and owns its style parts.
  const chartRels = relationships('ppt/charts/chartEx1.xml');
  assert.deepEqual(chartRels, {
    rId1: {type: CHARTEX_RELATIONSHIP_TYPES.package, target: relationships('ppt/charts/chart1.xml').rId1.target},
    rId2: {type: CHARTEX_RELATIONSHIP_TYPES.style, target: 'style1.xml'},
    rId3: {type: CHARTEX_RELATIONSHIP_TYPES.colors, target: 'colors1.xml'},
  }, `${id}: chartEx relationships`);
  assert.equal(chartRels.rId1.target, '../embeddings/Microsoft_Excel_Worksheet1.xlsx');
  const slideRels = relationships('ppt/slides/slide1.xml');
  const chartExRel = Object.entries(slideRels).find(([, rel]) => rel.type === CHARTEX_RELATIONSHIP_TYPES.chart);
  assert.ok(chartExRel, `${id}: the slide relates to the chartEx part`);
  assert.equal(chartExRel[1].target, '../charts/chartEx1.xml');
  assert.equal(new Set(Object.keys(slideRels)).size, Object.keys(slideRels).length, `${id}: unique relationship ids`);

  // The frame: one mc:AlternateContent, choice requires the construct's namespace, fallback is the classic frame.
  const slide = part('ppt/slides/slide1.xml');
  assert.equal(XMLValidator.validate(slide), true, `${id}: slide XML is well formed`);
  const alternates = [...slide.matchAll(/<mc:AlternateContent\b[\s\S]*?<\/mc:AlternateContent>/g)];
  assert.equal(alternates.length, 1, `${id}: one alternate-content frame`);
  const alternate = alternates[0][0];
  const choice = alternate.match(/<mc:Choice\b([^>]*)>([\s\S]*?)<\/mc:Choice>/), fallback = alternate.match(/<mc:Fallback>([\s\S]*?)<\/mc:Fallback>/);
  assert.equal(attribute(choice[1], 'Requires'), want.requires, `${id}: Requires`);
  assert.equal(attribute(choice[1], `xmlns:${want.requires}`), CHARTEX_NAMESPACES[want.requires], `${id}: the namespace the choice requires`);
  assert.match(choice[2], new RegExp(`^<p:graphicFrame>[\\s\\S]*<a:graphicData uri="${CX}"><cx:chart xmlns:cx="${CX}" xmlns:r="[^"]+" r:id="${chartExRel[0]}"/></a:graphicData></a:graphic></p:graphicFrame>$`), `${id}: choice frame references the chartEx part`);
  assert.match(fallback[1], /^<p:graphicFrame>[\s\S]*<c:chart r:id="rId1"[^>]*\/>[\s\S]*<\/p:graphicFrame>$/, `${id}: fallback is the classic chart frame`);
  // pptxgenjs-plus writes the slide-to-chart relationship relative to the slide part (4.0.1 wrote /ppt/charts/chart1.xml).
  assert.equal(slideRels.rId1.target, '../charts/chart1.xml');
  const frameName = (frame) => frame.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)[1], frameXfrm = (frame) => frame.match(/<p:xfrm>[\s\S]*?<\/p:xfrm>/)[0];
  assert.equal(frameName(choice[2]), frameName(fallback[1]), `${id}: both frames carry the chart name`);
  assert.equal(frameXfrm(choice[2]), frameXfrm(fallback[1]), `${id}: both frames share the transform`);
  const ids = [...slide.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, `${id}: unique object ids across choice and fallback`);
  assert.equal([...slide.matchAll(/<p:graphicFrame>/g)].length, 2, `${id}: no third chart frame`);

  // The chartex part.
  const cx = norm(part('ppt/charts/chartEx1.xml'));
  assert.equal(XMLValidator.validate(cx), true, `${id}: chartEx XML is well formed`);
  assert.match(cx, /^<\?xml version="1.0" encoding="UTF-8" standalone="yes"\?><cx:chartSpace xmlns:a="http:\/\/schemas.openxmlformats.org\/drawingml\/2006\/main" xmlns:r="http:\/\/schemas.openxmlformats.org\/officeDocument\/2006\/relationships" xmlns:cx="http:\/\/schemas.microsoft.com\/office\/drawing\/2014\/chartex">/, `${id}: chartSpace root`);
  assert.deepEqual(chartChildren(cx.replace(/<cx:chartData>[\s\S]*?<\/cx:chartData>/, '<cx:chartData/>').replace(/<cx:chart>[\s\S]*?<\/cx:chart>/, '<cx:chart/>')), ['chartSpace', 'chartData', 'chart', 'spPr', 'txPr'], `${id}: CT_ChartSpace child order`);
  const chartData = cx.match(/<cx:chartData>([\s\S]*?)<\/cx:chartData>/)[1];
  assert.match(chartData, /^<cx:externalData r:id="rId1" cx:autoUpdate="0"\/>/, `${id}: external data is the workbook relationship`);
  const blocks = [...chartData.matchAll(/<cx:data id="(\d+)">([\s\S]*?)<\/cx:data>/g)];
  const seriesColumns = id === 'box-and-whisker' ? 2 : 1;
  assert.equal(blocks.length, seriesColumns, `${id}: one cx:data per plotted series`);
  const classic = norm(part('ppt/charts/chart1.xml'));
  blocks.forEach(([, dataId, block], index) => {
    assert.equal(Number(dataId), index);
    const letter = columnLetters(index + 2);
    assert.deepEqual(chartChildren(block), ['strDim', 'f', 'lvl', ...data.rows.map(() => 'pt'), 'numDim', 'f', 'lvl', ...data.rows.filter((row) => row[index + 1] !== null).map(() => 'pt')], `${id}: cx:data ${index} children (strDim then numDim, sparse points)`);
    const strDim = block.match(/<cx:strDim type="cat">([\s\S]*?)<\/cx:strDim>/)[1];
    assert.equal(strDim.match(/<cx:f>([^<]*)<\/cx:f>/)[1], `Sheet1!$A$2:$A$${data.rows.length + 1}`, `${id}: category formula`);
    assert.ok(classic.includes(`<c:f>Sheet1!$A$2:$A$${data.rows.length + 1}</c:f>`), `${id}: the classic part reads the same category range`);
    assert.equal(attribute(strDim, 'ptCount'), String(data.rows.length));
    assert.deepEqual(points(strDim), data.rows.map((row, i) => [i, row[0]]), `${id}: category cache`);
    const numDim = block.match(/<cx:numDim type="(\w+)">([\s\S]*?)<\/cx:numDim>/);
    assert.equal(numDim[1], want.dimension, `${id}: numeric dimension type`);
    assert.equal(numDim[2].match(/<cx:f>([^<]*)<\/cx:f>/)[1], `Sheet1!$${letter}$2:$${letter}$${data.rows.length + 1}`, `${id}: value formula`);
    assert.ok(classic.includes(`<c:f>Sheet1!$${letter}$2:$${letter}$${data.rows.length + 1}</c:f>`), `${id}: the classic part reads the same value range`);
    assert.match(numDim[2], new RegExp(`<cx:lvl ptCount="${data.rows.length}" formatCode="General">`));
    assert.deepEqual(points(numDim[2]), data.rows.flatMap((row, i) => row[index + 1] === null ? [] : [[i, String(row[index + 1])]]), `${id}: value cache (multi-column charts plot blank cells as 0, like the classic charts)`);
  });
  const region = cx.match(/<cx:plotAreaRegion>([\s\S]*?)<\/cx:plotAreaRegion>/)[1];
  const series = [...region.matchAll(/<cx:series\b([^>]*)>([\s\S]*?)<\/cx:series>/g)];
  assert.deepEqual(series.map(([, attrs]) => attribute(attrs, 'layoutId')), want.layoutIds, `${id}: series layoutIds`);
  for (const [, attrs, body] of series) {
    assert.match(attribute(attrs, 'uniqueId'), /^\{[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-8[0-9A-F]{3}-[0-9A-F]{12}\}$/, `${id}: uniqueId is a GUID`);
    // CT_Series child order: tx, spPr, dataPt*, dataLabels?, dataId?, layoutPr?, axisId*.
    const order = ['tx', 'spPr', 'dataPt', 'dataLabels', 'dataId', 'layoutPr', 'axisId'];
    const names = [...body.replace(/<cx:dataPt idx="\d+">[\s\S]*?<\/cx:dataPt>/g, '<cx:dataPt/>').matchAll(/<cx:(tx|spPr|dataPt|dataLabels|dataId|layoutPr|axisId)\b/g)].map((match) => match[1]);
    assert.deepEqual(names, [...names].sort((a, b) => order.indexOf(a) - order.indexOf(b)), `${id}: series children in schema order (${names})`);
  }
  assert.equal(new Set(series.map(([, attrs]) => attribute(attrs, 'uniqueId'))).size, series.length, `${id}: distinct uniqueIds`);
  const [owner] = series;
  assert.match(owner[2], /^<cx:tx><cx:txData><cx:f>Sheet1!\$B\$1<\/cx:f><cx:v>[^<]+<\/cx:v><\/cx:txData><\/cx:tx>/, `${id}: series name from the workbook heading`);
  assert.equal(owner[2].match(/<cx:v>([^<]*)<\/cx:v>/)[1], data.columns[1], `${id}: series name`);
  assert.match(owner[2], /<cx:dataId val="0"\/>/);
  if (want.layoutPr) assert.match(owner[2], want.layoutPr, `${id}: layout properties`);
  else assert.doesNotMatch(owner[2], /<cx:layoutPr/, `${id}: no layout properties`);
  if (want.dataLabels) assert.match(owner[2], want.dataLabels, `${id}: data labels`);
  else assert.doesNotMatch(owner[2], /<cx:dataLabels/, `${id}: no data labels`);
  const axes = [...cx.matchAll(/<cx:axis id="(\d+)"[^>]*>([\s\S]*?)<\/cx:axis>/g)];
  assert.equal(axes.length, want.axes, `${id}: axis count`);
  if (want.axes) {
    assert.deepEqual(axes.map(([, axisId]) => axisId), ['0', '1', '2'].slice(0, want.axes));
    // CT_Axis order: scaling, gridlines, tickLabels, then the axis's own txPr (PowerPoint does not inherit the chartSpace txPr for axis labels).
    assert.match(axes[0][2], /^<cx:catScaling gapWidth="[0-9.]+"\/><cx:tickLabels\/><cx:txPr>[\s\S]*<\/cx:txPr>$/, `${id}: category axis`);
    const scaling = ['histogram', 'pareto'].includes(id) ? '<cx:valScaling max="50" min="0" majorUnit="10"/>' : id === 'box-and-whisker' ? '<cx:valScaling max="15" min="0" majorUnit="5"/>' : id === 'waterfall' ? '<cx:valScaling max="100" min="0" majorUnit="20"/>' : '<cx:valScaling/>';
    assert.ok(axes[1][2].startsWith(scaling), `${id}: exact value scale`);
    const axisContent = axes[1][2].slice(scaling.length);
    assert.match(axisContent, id === 'funnel' || id === 'waterfall' ? /^<cx:tickLabels\/><cx:txPr>[\s\S]*<\/cx:txPr>$/ : /^<cx:majorGridlines><cx:spPr>[\s\S]*<\/cx:spPr><\/cx:majorGridlines><cx:tickLabels\/><cx:txPr>[\s\S]*<\/cx:txPr>$/, `${id}: value axis`);
    for (const [, axisId, body] of axes) assert.equal([...body.matchAll(/<cx:txPr>/g)].length, 1, `${id}: axis ${axisId} carries one txPr`);
    if (id === 'funnel' || id === 'waterfall') assert.match(axes[1][0], /<cx:axis id="1" hidden="1">/, `${id} value axis is hidden (LH-107: a labeled waterfall)`);
    assert.match(owner[2], /<cx:axisId val="0"\/><cx:axisId val="1"\/>$/, `${id}: the series names its axes`);
  } else {
    assert.doesNotMatch(owner[2], /<cx:axisId/, `${id}: no axes`);
  }
  if (id === 'pareto') {
    const [, attrs, body] = series[1];
    assert.equal(attribute(attrs, 'ownerIdx'), '0', 'the Pareto line is owned by the columns');
    assert.doesNotMatch(body, /<cx:dataId|<cx:tx>/, 'the owned line has no data of its own');
    assert.match(body, /<cx:spPr><a:ln w="19050"><a:solidFill><a:srgbClr val="[0-9A-F]{6}"\/><\/a:solidFill><\/a:ln><\/cx:spPr><cx:axisId val="0"\/><cx:axisId val="2"\/>$/, 'the line uses the percentage axis');
    assert.match(axes[2][2], /^<cx:valScaling max="1" min="0" majorUnit="0.2"\/><cx:units unit="percentage"\/><cx:tickLabels\/><cx:txPr>[\s\S]*<\/cx:txPr>$/, 'percentage axis');
  }
  // Colours and text follow the classic chart: series fill, per-point fills for treemap tiles and waterfall signs, label colour and font.
  // RR-96: a colour that is a scheme colour is a schemeClr in both parts (accent for a series, tx1 with a luminance transform for a label), so the
  // chartex part carries the very element the classic part does. DD-31: in its chartex form (`slotted`), and its text as the literal it stands for.
  const classicSeriesColor = slotted(classic.match(new RegExp(`<c:ser>[\\s\\S]*?<c:spPr><a:solidFill>${COLOR}`))[1], parts);
  const classicLabelColor = classic.match(new RegExp(`<c:txPr>[\\s\\S]*?<a:solidFill>${COLOR}`))[1];
  // The chartex text colour is the chart space's own txPr (the last in the part).
  const labelColor = [...cx.matchAll(new RegExp(`<cx:txPr>[\\s\\S]*?<a:solidFill>${COLOR}`, 'g'))].at(-1)[1];
  assert.ok(near(classicLabelColor, labelColor, parts), `${id}: the chartex label colour ${labelColor} is the classic one (${classicLabelColor})`);
  // Box whiskers, medians and mean markers are drawn with the series line, in the label colour; other constructs have no series line.
  const seriesLine = id === 'box-and-whisker' ? `<a:ln w="9525"><a:solidFill>${slotted(classicLabelColor, parts)}</a:solidFill></a:ln>` : '';
  // LH-125: a waterfall's series line is its connector line (1 pt, dashed, in the axis line color: PowerPoint draws the connectors with it,
  // native check 2026-11-03) and each of its bars (a data point with its own fill) carries no outline.
  if (id === 'waterfall') assert.ok(new RegExp(`<cx:spPr><a:solidFill>${COLOR}</a:solidFill><a:ln w="12700" cap="flat"><a:solidFill>${COLOR}</a:solidFill><a:prstDash val="dash"/></a:ln></cx:spPr>`).exec(owner[2])?.[1] === classicSeriesColor, `${id}: series colour is the classic first series colour, then the dashed connector line`);
  // 0.38: a sunburst's series line and each of its segments carry the white 1 pt separator (the chart's background color).
  else if (id === 'sunburst') assert.match(owner[2], new RegExp(`<cx:spPr><a:solidFill>${escapeRegExp(classicSeriesColor)}</a:solidFill><a:ln w="12700"><a:solidFill>${COLOR}</a:solidFill></a:ln></cx:spPr>`), `${id}: series color is the classic first series color, then the separator line`);
  else assert.ok(owner[2].includes(`<cx:spPr><a:solidFill>${classicSeriesColor}</a:solidFill>${seriesLine}</cx:spPr>`), `${id}: series color is the classic first series color`);
  const separator = id === 'sunburst' ? owner[2].match(/<a:ln w="12700">[\s\S]*?<\/a:ln>/)[0] : '';
  const pointFills = [...owner[2].matchAll(new RegExp(`<cx:dataPt idx="(\\d+)"><cx:spPr><a:solidFill>${COLOR}</a:solidFill>${id === 'waterfall' ? '<a:ln><a:noFill/></a:ln>' : escapeRegExp(separator)}</cx:spPr></cx:dataPt>`, 'g'))].map(([, idx, color]) => [Number(idx), color]);
  if (id === 'sunburst') {
    // One ring: each top-level segment takes the next palette color, the first the classic series color.
    assert.equal(pointFills.length, data.rows.length, 'one segment colour per category');
    assert.equal(new Set(pointFills.map(([, color]) => color)).size, data.rows.length, 'distinct segment colours');
  } else if (id === 'treemap') {
    assert.equal(pointFills.length, data.rows.length, 'one tile colour per category');
    assert.equal(new Set(pointFills.map(([, color]) => color)).size, data.rows.length, 'distinct tile colours');
    assert.equal(pointFills[0][1], classicSeriesColor);
  } else if (id === 'waterfall') {
    // LH-107: increases in the series color at full strength, decreases in the context gray: one color per sign.
    const up = pointFills[data.rows.findIndex((row) => row[1] >= 0)][1];
    assert.deepEqual(pointFills.map(([, color]) => color === up ? 'up' : 'down'), data.rows.map((row) => row[1] < 0 ? 'down' : 'up'), 'increase and decrease colours by sign');
  } else {
    assert.deepEqual(pointFills, [], `${id}: series colour only`);
  }
  // The chart text names the theme's body slots (+mn-lt, +mn-ea, +mn-cs), as the classic part does, so a theme font change restyles it.
  const [face, eaFace, csFace] = ['latin', 'ea', 'cs'].map((name) => classic.match(new RegExp(`<a:${name} typeface="([^"]+)"`))[1]);
  assert.deepEqual([face, eaFace, csFace], ['+mn-lt', '+mn-ea', '+mn-cs'], `${id}: chart text names the theme's body slots`);
  const fonts = `<a:latin typeface="${face}"/><a:ea typeface="${eaFace}"/><a:cs typeface="${csFace}"/>`;
  // Every text element (chart space, each axis, data labels, legend) carries the same explicit label colour, font and size (FF-62, RR-90: the preview's 15 pt on the default slide).
  const textProperties = `<cx:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1500"><a:solidFill>${labelColor}</a:solidFill>${fonts}</a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></cx:txPr>`;
  // LH-56: the labels inside treemap tiles take a colour per fill and a funnel's one colour for its bars (DD-31); every other text element
  // keeps the deck's label colour.
  // LH-107: a waterfall's default labels sit outside its bars in the full text color, as the preview draws value labels.
  const inside = id === 'treemap' || id === 'sunburst' || id === 'funnel' || id === 'waterfall';
  const textBlocks = [...(inside ? cx.replace(/<cx:dataLabels\b[\s\S]*?<\/cx:dataLabels>/g, '') : cx).matchAll(/<cx:txPr>[\s\S]*?<\/cx:txPr>/g)].map((match) => match[0]);
  assert.ok(textBlocks.every((block) => block === textProperties), `${id}: every cx:txPr is the deck's label colour and font`);
  assert.equal(textBlocks.length, 1 + want.axes + (want.dataLabels && !inside ? 1 : 0) + (id === 'box-and-whisker' ? 1 : 0), `${id}: txPr on the chart space, each axis, data labels and legend`);
  assert.ok(cx.endsWith(`${textProperties}</cx:chartSpace>`), `${id}: chart space txPr`);
  // LH-105: no chart has a panel: the classic chart area and the chartex chart area are both unfilled.
  assert.match(classic, /<\/c:chart><c:spPr><a:noFill\/>/, `${id}: the classic chart area is unfilled`);
  assert.match(cx, /<\/cx:chart><cx:spPr><a:noFill\/><a:ln><a:noFill\/><\/a:ln><\/cx:spPr>/, `${id}: the chartex chart area is unfilled`);
  assert.equal(cx.includes('<cx:legend'), id === 'box-and-whisker', `${id}: legend only for the multi-series box chart`);

  // Style parts are well formed and complete.
  const style = norm(part('ppt/charts/style1.xml'));
  assert.equal(XMLValidator.validate(style), true);
  assert.match(style, /^<\?xml [^>]*\?><cs:chartStyle xmlns:cs="http:\/\/schemas.microsoft.com\/office\/drawing\/2012\/chartStyle" xmlns:a="[^"]+" id="201">/);
  const entries = [...style.matchAll(/<cs:(\w+)\b/g)].map((match) => match[1]).filter((name) => !['chartStyle', 'lnRef', 'fillRef', 'effectRef', 'fontRef', 'spPr', 'defRPr', 'styleClr'].includes(name));
  assert.deepEqual(entries, ['axisTitle', 'categoryAxis', 'chartArea', 'dataLabel', 'dataLabelCallout', 'dataPoint', 'dataPoint3D', 'dataPointLine', 'dataPointMarker', 'dataPointMarkerLayout', 'dataPointWireframe', 'dataTable', 'downBar', 'dropLine', 'errorBar', 'floor', 'gridlineMajor', 'gridlineMinor', 'hiLoLine', 'leaderLine', 'legend', 'plotArea', 'plotArea3D', 'seriesAxis', 'seriesLine', 'title', 'trendline', 'trendlineLabel', 'upBar', 'valueAxis', 'wall'], 'CT_ChartStyle entries in schema order');
  // DD-31: the data-label entries carry the chart's own label colour (its series cx:dataLabels text; PowerPoint takes waterfall, histogram,
  // Pareto and funnel label colours from the style part), every other entry the deck's label colour, never the theme's tx1.
  const dataLabelColor = cx.match(/<cx:dataLabels\b[^>]*>(?:<cx:numFmt [^>]*\/>)?<cx:txPr>[\s\S]*?<a:defRPr [^>]*><a:solidFill>(<a:srgbClr val="\w+"\/>)<\/a:solidFill>/)?.[1] ?? labelColor;
  for (const [, name, body] of style.matchAll(/<cs:(\w+)(?: mods="[^"]*")?>(<cs:lnRef[\s\S]*?)<\/cs:\1>/g)) {
    const label = name === 'dataLabel' || name === 'dataLabelCallout';
    if (label && id === 'sunburst') {
      assert.match(body, /<cs:fontRef idx="minor"><\/cs:fontRef>/, 'automatic sunburst label color');
      assert.match(body, new RegExp(`<cs:defRPr sz="\\d+" kern="1200">${escapeRegExp(fonts)}</cs:defRPr>`), 'no chart-wide fill overriding label contrast');
      continue;
    }
    const text = label ? dataLabelColor : labelColor;
    assert.match(body, new RegExp(`^<cs:lnRef idx="\\d+"/><cs:fillRef idx="\\d+">(?:<cs:styleClr val="auto"/>)?</cs:fillRef><cs:effectRef idx="\\d+"/><cs:fontRef idx="minor">${escapeRegExp(text)}</cs:fontRef>`), `style entry ${name}`);
    if (body.includes('<cs:defRPr')) assert.match(body, new RegExp(`<cs:defRPr sz="\\d+" kern="1200"><a:solidFill>${escapeRegExp(text)}</a:solidFill>${escapeRegExp(fonts)}</cs:defRPr>`), `style text ${name}`);
  }
  const colors = part('ppt/charts/colors1.xml');
  assert.equal(XMLValidator.validate(colors), true);
  assert.match(colors, /<cs:colorStyle [^>]*meth="cycle" id="10">(<a:schemeClr val="accent[1-6]"\/>){6}(<cs:variation\/>|<cs:variation>[\s\S]*?<\/cs:variation>){9}<\/cs:colorStyle>$/);

  // Diagnostics: only the map reports its missing geography cache.
  // DD-31: a funnel of one color has a label color that reads on it, so it reports nothing.
  assert.deepEqual(diagnostics.map((diagnostic) => diagnostic.code), id === 'world' ? ['chart-map-geodata'] : [], `${id}: diagnostics`);
  if (id === 'world') assert.match(diagnostics[0].message, /online map service.*draws nothing/);
  checks++;
}

// ---------------------------------------------------------------------------
// Catalog agreement: the layoutIds follow the core catalog's Open XML mapping (element, extension), in the table and in the part.
const layoutByElement = {treemapChart: 'treemap', sunburstChart: 'sunburst', histogramChart: 'clusteredColumn', boxWhiskerChart: 'boxWhisker', waterfallChart: 'waterfall', funnelChart: 'funnel', mapChart: 'regionMap'};
const extensionRecords = chartTypeRecords.filter((record) => !record.deprecation && record.mappings?.openxml?.composition === 'extension');
assert.deepEqual(extensionRecords.map((record) => record.id).sort(), [...chartexIds].sort(), 'the chartex family is exactly the catalog extension records');
for (const record of extensionRecords) {
  const spec = CHART_TYPES[record.id];
  const openxml = record.mappings.openxml;
  const plotted = spec.owner ?? spec.layoutId;
  assert.equal(plotted, layoutByElement[openxml.element], `${record.id}: plotted layoutId follows ${openxml.element}`);
  if (openxml.extension) assert.equal(`cx:${spec.layoutId}`, openxml.extension, `${record.id}: the catalog extension is the owned series layout`);
  else assert.equal(spec.owner, undefined, `${record.id}: no owned series`);
  assert.equal(chartTypeFromChartex([plotted, ...(spec.owner ? [spec.layoutId] : [])]), record.id, `${record.id}: import mapping`);
  const {part} = await exportDeck([{title: record.id, chart: {type: record.id, data: dataFor(record.id)}}]);
  const layoutIds = [...part('ppt/charts/chartEx1.xml').matchAll(/<cx:series layoutId="(\w+)"/g)].map((match) => match[1]);
  assert.equal(layoutIds[0], plotted, `${record.id}: exported layoutId`);
  if (spec.owner) assert.deepEqual(layoutIds, [spec.owner, spec.layoutId], `${record.id}: exported owner and owned series`);
  checks++;
}
assert.equal(chartTypeFromChartex(['sunburst']), 'sunburst');
assert.equal(chartTypeFromChartex(['futureLayout']), null, 'a layout with no OPF record');
assert.equal(chartTypeFromChartex(['clusteredColumn']), 'histogram');
assert.equal(chartTypeFromChartex(['clusteredColumn', 'paretoLine']), 'pareto');

// ---------------------------------------------------------------------------
// Round trip: every chartex id and its data shapes come back as authored.
const importedChart = async (bytes) => {
  const slide = (await fromPptx(bytes)).slides[0];
  return slide.chart ?? slide.blocks?.find((block) => block.chart)?.chart;
};
for (const [type, data, expectedType = type] of [
  ...chartexIds.map((id) => [id, dataFor(id)]),
  ['histogram', singleData], ['pareto', singleData], ['box-and-whisker', categoryData], ['box-and-whisker', boxData],
]) {
  const {bytes} = await exportDeck([{title: type, chart: {type, data}}]);
  assert.deepEqual(await importedChart(bytes), {type: expectedType, data}, `${type}: round trip`);
  checks++;
}
// Row numbers are still plotted and reported, while full provenance restores the authored single column.
{
  const {bytes, diagnostics} = await exportDeck([{title: 'funnel', chart: {type: 'funnel', data: singleData}}]);
  assert.deepEqual(diagnostics.filter(diagnostic => diagnostic.code === 'chart-data-adapted').map((diagnostic) => diagnostic.adaptation), ['row-numbers']);
  assert.deepEqual(diagnostics.filter(diagnostic => diagnostic.code === 'export-lossy').map(diagnostic => diagnostic.feature), []);
  assert.deepEqual(await importedChart(bytes), {type: 'funnel', data: singleData});
}
// Several charts in one deck: numbered parts, distinct uniqueIds, each frame wrapped, and the whole export deterministic.
{
  const slides = chartexIds.map((id) => ({title: id, chart: {type: id, data: dataFor(id)}}));
  const first = await exportDeck(slides), second = await exportDeck(slides);
  assert.deepEqual(first.bytes, second.bytes, 'byte-identical re-export');
  const cxParts = Object.keys(first.parts).filter((name) => /^ppt\/charts\/chartEx\d+\.xml$/.test(name)).sort();
  assert.deepEqual(cxParts, chartexIds.map((_, index) => `ppt/charts/chartEx${index + 1}.xml`));
  const uniqueIds = cxParts.flatMap((name) => [...first.part(name).matchAll(/uniqueId="([^"]+)"/g)].map((match) => match[1]));
  assert.equal(new Set(uniqueIds).size, uniqueIds.length, 'uniqueIds differ across charts');
  for (const [index] of chartexIds.entries()) {
    const slide = first.part(`ppt/slides/slide${index + 1}.xml`);
    assert.equal([...slide.matchAll(/<mc:AlternateContent\b/g)].length, 1);
    assert.equal(first.relationships(`ppt/slides/slide${index + 1}.xml`)[slide.match(/<cx:chart\b[^>]*r:id="([^"]+)"/)[1]].target, `../charts/chartEx${index + 1}.xml`);
  }
  const imported = await fromPptx(first.bytes);
  assert.deepEqual(imported.slides.map((slide) => (slide.chart ?? slide.blocks?.find((block) => block.chart)?.chart)?.type), chartexIds, 'every slide imports its own type');
  checks++;
}
// A classic chart and a chartex chart in one deck leave the classic slide untouched.
{
  const {part} = await exportDeck([{title: 'column', chart: {type: 'column', data: categoryData}}, {title: 'treemap', chart: {type: 'treemap', data: categoryData}}]);
  assert.doesNotMatch(part('ppt/slides/slide1.xml'), /AlternateContent|chartEx/);
  assert.match(part('ppt/slides/slide2.xml'), /chartEx1\.xml|<mc:AlternateContent/);
  assert.ok(part('ppt/slides/_rels/slide2.xml.rels').includes('../charts/chartEx1.xml'));
}

// ---------------------------------------------------------------------------
// Language and script fonts: a chartex part gets the slide's language and script slots like a classic chart part.
{
  const deck = [{title: 'ヒストグラム', chart: {type: 'funnel', data: {columns: ['地域', '値'], rows: [['東京', 4], ['大阪', 3]]}}}];
  const {part} = await exportDeck(deck, {language: 'ja-JP', ...CLASSIC});
  const cx = part('ppt/charts/chartEx1.xml'), classic = part('ppt/charts/chart1.xml');
  const slot = (xml, name) => xml.match(new RegExp(`<a:${name} typeface="([^"]*)"`))?.[1];
  assert.equal(slot(cx, 'latin'), slot(classic, 'latin'), 'same latin face as the classic part');
  assert.equal(slot(cx, 'ea'), slot(classic, 'ea'), 'same East Asian face as the classic part');
  assert.equal(cx.match(/<a:endParaRPr lang="([^"]+)"/)[1], classic.match(/<a:endParaRPr lang="([^"]+)"/)?.[1] ?? 'ja-JP', 'same language');
  assert.match(cx, /<cx:pt idx="0">東京<\/cx:pt>/, 'category text is preserved');
  checks++;
}

// ---------------------------------------------------------------------------
// Import of PowerPoint's own shape: a text-shape fallback, a layout without an OPF record, and damaged caches.
function repack(parts, edits) {
  const entries = {...parts};
  for (const [name, edit] of Object.entries(edits)) entries[name] = strToU8(edit(strFromU8(entries[name])));
  return zipSync(Object.fromEntries(Object.keys(entries).sort().map((name) => [name, [entries[name], {level: 6}]])));
}
{
  const {parts} = await exportDeck([{title: 'treemap', chart: {type: 'treemap', data: categoryData}}], CLASSIC);
  const textFallback = (slide) => slide.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/, '<mc:Fallback><p:sp><p:nvSpPr><p:cNvPr id="9" name="Chart 1"/><p:cNvSpPr><a:spLocks noTextEdit="1"/></p:cNvSpPr><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="548640" y="1404747"/><a:ext cx="11094720" cy="4904613"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>This chart isn\'t available in your version of PowerPoint.</a:t></a:r></a:p></p:txBody></p:sp></mc:Fallback>');
  const powerpointShape = repack(parts, {'ppt/slides/slide1.xml': textFallback});
  assert.deepEqual(await importedChart(powerpointShape), {type: 'treemap', data: categoryData}, 'the choice is read even with a text fallback');
  const unknown = repack(parts, {'ppt/charts/chartEx1.xml': (xml) => xml.replace('layoutId="treemap"', 'layoutId="futureLayout"')});
  // opf#1431: the classic frame is a small column chart without labels, which reads as `dataLabels: 'none'` (without it, the next export would label it).
  assert.deepEqual(await importedChart(unknown), {type: 'column', data: categoryData, dataLabels: 'none'}, 'an unknown layout falls back to the classic chart frame');
  const unknownText = repack(parts, {'ppt/charts/chartEx1.xml': (xml) => xml.replace('layoutId="treemap"', 'layoutId="futureLayout"'), 'ppt/slides/slide1.xml': textFallback});
  const slide = (await fromPptx(unknownText)).slides[0];
  const texts = JSON.stringify(slide);
  assert.ok(texts.includes('PowerPoint chart: OPF chart 1'), `an unknown layout with a text fallback keeps a chart placeholder: ${texts.slice(0, 300)}`);
  // RR-105: the default form's picture fallback is never read: an unknown layout keeps a chart placeholder there too.
  const pictureForm = (await exportDeck([{title: 'treemap', chart: {type: 'treemap', data: categoryData}}])).parts;
  assert.deepEqual(await importedChart(zipSync(pictureForm)), {type: 'treemap', data: categoryData}, 'the default form imports the choice');
  const unknownPicture = JSON.stringify((await fromPptx(repack(pictureForm, {'ppt/charts/chartEx1.xml': (xml) => xml.replace('layoutId="treemap"', 'layoutId="futureLayout"')}))).slides[0]);
  assert.ok(unknownPicture.includes('PowerPoint chart: OPF chart 1') && !unknownPicture.includes('"image"'), `an unknown layout with a picture fallback keeps a chart placeholder: ${unknownPicture.slice(0, 300)}`);
  for (const [label, edit, code] of [
    ['duplicate point', (xml) => xml.replace('<cx:pt idx="1">31</cx:pt>', '<cx:pt idx="0">31</cx:pt>'), 'invalid-chart-cache'],
    ['non-numeric value', (xml) => xml.replace('<cx:pt idx="1">31</cx:pt>', '<cx:pt idx="1">thirty</cx:pt>'), 'invalid-chart-cache'],
  ]) {
    // opf#1477: an unreadable chart costs the chart (a placeholder and one chart-unreadable diagnostic), never the deck.
    const diagnostics = [];
    const document = await fromPptx(repack(parts, {'ppt/charts/chartEx1.xml': edit}), {onDiagnostic: (diagnostic) => diagnostics.push(diagnostic)});
    const found = diagnostics.filter((diagnostic) => diagnostic.code === 'chart-unreadable');
    assert.equal(found.length, 1, label);
    assert.equal(found[0].reason, code, label);
    assert.match(found[0].location ?? '', /chartEx1.xml#/, label);
    assert.ok(document.slides[0].chart, label + ': the classic frame of the same choice is imported instead');
  }
  {
    // opf#1477: a count below the highest index extends the cache; the points keep their indexes.
    const diagnostics = [];
    const edited = repack(parts, {'ppt/charts/chartEx1.xml': (xml) => xml.replace('ptCount="4" formatCode', 'ptCount="2" formatCode')});
    const document = await fromPptx(edited, {onDiagnostic: (diagnostic) => diagnostics.push(diagnostic)});
    assert.ok(diagnostics.some((diagnostic) => diagnostic.code === 'chart-cache-repaired'), 'point outside its count is reported as repaired');
    assert.ok(!JSON.stringify(document.slides[0]).includes('PowerPoint chart'), 'point outside its count still imports the chart');
  }
  checks++;
}

// ---------------------------------------------------------------------------
// Native single-column data: a histogram or Pareto chart bins its own values (explicit Scott bin count), every other
// construct plots them against row numbers and says so.
const chartexValues = (xml) => [...xml.matchAll(/<cx:numDim\b[^>]*>([\s\S]*?)<\/cx:numDim>/g)].map(([, body]) => [...body.matchAll(/<cx:pt idx="\d+">([^<]*)<\/cx:pt>/g)].map(([, value]) => value));
const binCount = (xml) => Number(xml.match(/<cx:binCount val="(\d+)"\/>/)?.[1]);
const classicNumbers = (xml, tag) => [...xml.matchAll(new RegExp(`<c:${tag}>([\\s\\S]*?)</c:${tag}>`, 'g'))].map(([, body]) => [...body.matchAll(/<c:v>([^<]*)<\/c:v>/g)].map(([, value]) => value));
{
  const values = [3, 5, 8, 13];
  const histogram = await exportDeck([{title: 'histogram', chart: {type: 'histogram', data: {columns: ['Value'], rows: values.map((value) => [value])}}}]);
  const cx = histogram.part('ppt/charts/chartEx1.xml');
  // RR-105: the classic chart is the fallback only without the picture; it plots the same rows.
  const classic = (await exportDeck([{title: 'histogram', chart: {type: 'histogram', data: {columns: ['Value'], rows: values.map((value) => [value])}}}], CLASSIC)).part('ppt/charts/chart1.xml');
  assert.deepEqual(histogram.diagnostics, [], 'a native histogram bins its own values: nothing is adapted');
  assert.doesNotMatch(cx, /<cx:strDim/, 'no category dimension for a lone value column');
  assert.deepEqual(chartexValues(cx), [['3', '5', '8', '13']]);
  assert.equal(binCount(cx), 2, 'Scott: 3.49 * sd(4.35) / 4^(1/3) = 9.56 wide over a range of 10');
  assert.deepEqual(classicNumbers(classic, 'cat'), [['1', '2', '3', '4']], 'the fallback plots the values against their row numbers');
  assert.deepEqual(classicNumbers(classic, 'val'), [['3', '5', '8', '13']]);
  assert.deepEqual(await importedChart(histogram.bytes), {type: 'histogram', data: {columns: ['Value'], rows: values.map((value) => [value])}}, 'raw values round-trip');
  const strings = await exportDeck([{title: 'h', chart: {type: 'histogram', data: {columns: ['Value'], rows: [['1'], ['2'], ['x'], [null], [3], ['4.5']]}}}]);
  assert.deepEqual(chartexValues(strings.part('ppt/charts/chartEx1.xml')), [['1', '2', '3', '4.5']], 'non-numeric cells are not plotted as zeros');
  const stringsClassic = await exportDeck([{title: 'h', chart: {type: 'histogram', data: {columns: ['Value'], rows: [['1'], ['2'], ['x'], [null], [3], ['4.5']]}}}], CLASSIC);
  assert.deepEqual(stringsClassic.part('ppt/charts/chartEx1.xml'), strings.part('ppt/charts/chartEx1.xml'));
  assert.deepEqual(classicNumbers(stringsClassic.part('ppt/charts/chart1.xml'), 'cat'), [['1', '2', '5', '6']], 'the classic fallback keeps the row numbers');
  for (const [rows, count] of [[[[7], [7], [7]], 1], [[[7]], 1], [Array.from({length: 1000}, (_, index) => [index]), 10]]) {
    assert.equal(binCount((await exportDeck([{title: 'h', chart: {type: 'histogram', data: {columns: ['Value'], rows}}}])).part('ppt/charts/chartEx1.xml')), count, `${rows.length} values`);
  }
  // Extremes: finite arithmetic for any finite input, every value written once and a finite bin count.
  for (const rows of [[[-1e308], [1e308]], [[-1e308], [0], [1e308]], [[1.7976931348623157e308], [-1.7976931348623157e308], [5]], [[Number.MIN_VALUE], [Number.MAX_VALUE]], [[0], [Number.MIN_VALUE]]]) {
    const cxPart = (await exportDeck([{title: 'h', chart: {type: 'histogram', data: {columns: ['Value'], rows}}}])).part('ppt/charts/chartEx1.xml');
    assert.deepEqual(chartexValues(cxPart)[0].map(Number), rows.map(([value]) => value), `extremes ${JSON.stringify(rows)}: every value is written once`);
    assert.ok(Number.isInteger(binCount(cxPart)) && binCount(cxPart) >= 1, 'finite bin count');
    assert.doesNotMatch(cxPart, /NaN|Infinity/, 'finite markup');
  }
  // A category column bins by category; every chartex id with one column: binned (histogram, pareto) or row numbers.
  const byCategory = await exportDeck([{title: 'h', chart: {type: 'histogram', data: {columns: ['Category', 'Value'], rows: [['a', 3], ['b', 4]]}}}]);
  assert.match(byCategory.part('ppt/charts/chartEx1.xml'), /<cx:layoutPr><cx:aggregation\/><\/cx:layoutPr>/);
  assert.deepEqual(byCategory.diagnostics, []);
  for (const id of chartexIds) {
    const result = await exportDeck([{title: id, chart: {type: id, data: {columns: ['Value'], rows: [[3], [5], [8]]}}}]);
    const binned = Boolean(CHART_TYPES[id].binning);
    assert.deepEqual(result.diagnostics.filter((d) => d.code === 'chart-data-adapted').map((d) => d.adaptation), binned ? [] : ['row-numbers'], `${id}: adaptation`);
    const cxPart = result.part('ppt/charts/chartEx1.xml');
    if (binned) assert.doesNotMatch(cxPart, /<cx:strDim/, `${id}: binned, not categorised`);
    else assert.match(cxPart, /<cx:strDim type="cat">[\s\S]*<cx:pt idx="0">1<\/cx:pt>/, `${id}: row numbers as categories`);
  }
  checks++;
}

// ---------------------------------------------------------------------------
// Modes. `chartex: 'fallback'` keeps strict whole-archive hashes for the explicitly reviewed fixture baseline
// (see its source and finalGalleryReview), its diagnostics and no chartex part. The default ('auto', owner decision after the
// 2026-09-30 native PowerPoint check) writes the chartex parts for the six confirmed constructs and keeps only the map
// on the fallback, reporting it; `chartex: 'native'` writes every construct, map included.
{
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/chartex-fallback-main.json', import.meta.url), 'utf8'));
  assert.equal(fixture.source.repository, 'OpenPresentation/opf-pptx');
  assert.equal(Object.keys(fixture.decks).length, 9);
  const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const run = async (deck, mode) => {
    const diagnostics = [];
    // The sealed chart decks keep their 0.37 spelling (design.contentAlignment); they are exported through core's rename table (FR-17).
    // The tags store the current form (align), so the archive hashes were resealed with FR-17.
    const bytes = await toPptx(renameRecordKeys(structuredClone(deck)), {...(mode ? {chartex: mode} : {}), onDiagnostic: (d) => diagnostics.push(`${d.code}${d.adaptation ? `/${d.adaptation}` : ''}`)});
    const parts = unzipSync(bytes, {literalChartexText: true});
    return {
      bytes, diagnostics,
      chartexParts: Object.keys(parts).filter((part) => /^ppt\/charts\/chartEx\d+\.xml$/.test(part)).length,
      layoutParts: Object.keys(parts).filter((part) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(part)).length,
      layoutTagParts: Object.keys(parts).filter((part) => /^ppt\/tags\/opfLayout\d+\.xml$/.test(part)).length,
      slides: Object.keys(parts).filter((part) => /^ppt\/slides\/slide\d+\.xml$/.test(part)).map((part) => strFromU8(parts[part])),
    };
  };
  for (const [name, deck] of Object.entries(fixture.decks)) {
    const fallback = await run(deck, 'fallback');
    assert.equal(digest(fallback.bytes), fixture.entries[name].sha256, `${name} (fallback): bytes identical to the reviewed archive fixture`);
    assert.equal(fallback.bytes.byteLength, fixture.entries[name].bytes, `${name} (fallback): reviewed archive size`);
    assert.deepEqual(fallback.diagnostics, fixture.entries[name].diagnostics, `${name} (fallback): reviewed diagnostics`);
    assert.equal(fallback.layoutParts, fixture.entries[name].layoutParts, `${name} (fallback): complete reviewed layout set`);
    assert.equal(fallback.layoutTagParts, fixture.entries[name].layoutTagParts, `${name} (fallback): complete reviewed layout tags`);
    assert.equal(fallback.chartexParts, 0, `${name} (fallback): no chartex parts`);
    assert.ok(fallback.slides.every((slide) => !slide.includes('AlternateContent')), `${name} (fallback): no alternate content`);
    // LH-60: a world chart over places is a map; over other categories (North, South) every mode draws it as clustered columns.
    const maps = deck.slides.filter((slide) => slide.chart.type === 'world' && chartDrawPlan(slide.chart, resolveChartData(slide.chart)).type === 'world').length;
    const mapColumns = deck.slides.filter((slide) => slide.chart.type === 'world').length - maps;
    // 0.38: a map of countries or US states is written as the shapes of the bundled map by default ('auto'): no chart part and no
    // fallback notice. 'fallback' keeps its clustered columns and 'native' PowerPoint's own map chart.
    const shapeMaps = deck.slides.filter((slide) => slide.chart.type === 'world' && chartDrawPlan(slide.chart, resolveChartData(slide.chart)).type === 'world' && chartMapPlan(slide.chart.data.rows.map((row) => row[0]))).length;
    // LH-175: a Pareto chart of several series is core's pareto-as-columns fallback, clustered columns in every mode.
    const multiPareto = deck.slides.filter(slide => slide.chart.type === 'pareto' && slide.chart.data.columns.length > 2).length;
    // RR-105: these fixture rows remain unchanged; negative categorical histograms now keep their reviewed classic bytes in every mode.
    const negativeHistograms = deck.slides.filter(({chart}) => chart.type === 'histogram' && chart.data.columns.length > 1 && chart.data.rows.some(row => row.slice(1).some(value => typeof value === 'number' && value < 0))).length;
    const signedPareto = deck.slides.filter(({chart}) => {
      const plan = chartDrawPlan(chart, resolveChartData(chart));
      return plan.type === 'pareto' && plan.columns.length === 2 && plan.rows.some(row => typeof row[1] === 'number' && row[1] < 0);
    }).length;
    const auto = await run(deck, undefined), explicit = await run(deck, 'auto');
    const native = await run(deck, 'native');
    assert.deepEqual(digest(auto.bytes), digest(explicit.bytes), `${name}: the default is 'auto'`);
    assert.equal(auto.chartexParts, deck.slides.length - maps - mapColumns - multiPareto - negativeHistograms - signedPareto, `${name} (auto): chartex parts for every confirmed data domain`);
    assert.equal(native.chartexParts, deck.slides.length - mapColumns - multiPareto - negativeHistograms - signedPareto, `${name} (native): chartex parts for every supported data domain`);
    for (const [mode, result] of [['auto', auto], ['native', native]]) assert.equal(result.diagnostics.filter(d => d === 'chart-data-adapted/signed-pareto-combo').length, signedPareto, `${name} (${mode}): exact signed Pareto combo notices`);
    if (maps === 0) assert.deepEqual(digest(auto.bytes), digest(native.bytes), `${name}: auto equals native without a map`);
    else {
      assert.notEqual(digest(auto.bytes), digest(native.bytes), `${name}: the map differs between auto and native`);
      assert.deepEqual(auto.diagnostics.filter((d) => d.endsWith('/chartex-fallback')).length, maps - shapeMaps + negativeHistograms, `${name} (auto): map and negative histogram report fallback`);
      assert.equal(auto.slides.filter((slide) => /<p:grpSp><p:nvGrpSpPr><p:cNvPr id="\d+" name="OPF map chart \d+"/.test(slide)).length, shapeMaps, `${name} (auto): each map of countries or states is one group of shapes`);
      assert.ok(!auto.diagnostics.includes('chart-map-geodata') && native.diagnostics.includes('chart-map-geodata'), `${name}: geodata notice only when the map is native`);
    }
    assert.equal(auto.diagnostics.filter(d => d.endsWith('/chartex-fallback')).length, maps - shapeMaps + negativeHistograms, `${name}: every unsupported construct or data domain reports fallback`);
    assert.equal(native.diagnostics.filter(d => d.endsWith('/chart-fallback')).length >= multiPareto, true, `${name}: a Pareto chart of several series reports its column fallback`);
    assert.ok(!auto.diagnostics.includes('chart-data-adapted/series-dropped'), `${name}: no Pareto series are dropped`);
    if (shapeMaps) assert.notEqual(digest(auto.bytes), fixture.entries[name].sha256, `${name} (auto): the map is shapes, not the fallback's column chart`);
    else if (maps === deck.slides.length) assert.deepEqual(digest(auto.bytes), fixture.entries[name].sha256, `${name} (auto): a map-only deck keeps the reviewed fallback bytes`);
    else assert.ok(auto.diagnostics.every((d) => d !== 'chart-data-adapted/histogram-binned'), `${name} (auto): histograms bin natively`);
  }
  await assert.rejects(toPptx({slides: [{title: 't', chart: {type: 'treemap', data: categoryData}}]}, {chartex: 'maybe'}), (error) => error.code === 'invalid-chartex-mode' && error.details?.path === 'options.chartex');
  checks++;
}

// ---------------------------------------------------------------------------
// Theme-aware colours: the label colour, series line and style text follow the deck (dark text on the default light
// surface, light text on a dark theme), as the classic chart path does.
{
  // RR-96: the label colour is a scheme colour (tx1 with a luminance transform of the deck's text), so compare the colour *element* between the
  // parts, and what it resolves to through the exported theme and the master's colour map for the light-or-dark check.
  const resolved = (parts, element) => colorsInXml(element, themeColorsOf(strFromU8(parts['ppt/theme/theme1.xml'])), clrMapOf(strFromU8(parts['ppt/slideMasters/slideMaster1.xml'])))[0];
  const colorsOf = (parts, cx, style) => {
    const text = [...new Set([...cx.matchAll(new RegExp(`<cx:txPr>[\\s\\S]*?<a:solidFill>${COLOR}`, 'g'))].map((m) => m[1]))];
    return {
      text,
      style: [...new Set([...style.matchAll(new RegExp(`<cs:fontRef idx="minor">${COLOR}`, 'g'))].map((m) => m[1]))],
      line: cx.match(new RegExp(`<cx:series[^>]*>[\\s\\S]*?<cx:spPr><a:solidFill>[\\s\\S]*?</a:solidFill><a:ln w="9525"><a:solidFill>${COLOR}`))?.[1],
      resolved: text.map((element) => resolved(parts, element)),
    };
  };
  // The former default navy is a dark surface (named since DD-07b made studio's light ground the default); an explicit scheme with dark text
  // on a light surface is the other case (as test/chart-colors.mjs does).
  const dark = await exportDeck([{title: 'box', chart: {type: 'box-and-whisker', data: boxData}}], {}, FORMER_DESIGN);
  const lightDeck = {design: {background: '#FFFFFF', colorScheme: {id: 'cool-horizon', dark1: '#1F2937', light1: '#1F2937', text: '#1F2937', dark2: '#F3F4F6', light2: '#F3F4F6'}}, slides: [{title: 'box', chart: {type: 'box-and-whisker', data: boxData}}]};
  const lightParts = unzipSync(await toPptx(lightDeck, {chartex: 'native', ...CLASSIC}), {literalChartexText: true});
  const darkColors = colorsOf(dark.parts, norm(dark.part('ppt/charts/chartEx1.xml')), norm(dark.part('ppt/charts/style1.xml')));
  const lightColors = colorsOf(lightParts, norm(strFromU8(lightParts['ppt/charts/chartEx1.xml'])), norm(strFromU8(lightParts['ppt/charts/style1.xml'])));
  // DD-31: the box series line has the label colour. How both are written, so that they follow PowerPoint's background styles: color-map-follow.mjs.
  for (const [name, colors, parts] of [['light', lightColors, lightParts], ['dark', darkColors, dark.parts]]) {
    assert.equal(colors.text.length, 1, `${name}: one label colour`);
    assert.deepEqual(colors.style, colors.text, `${name}: the style text colour is the label colour`);
    assert.equal(colors.resolved[0].role, undefined, `${name}: the label colour is literal`);
    assert.ok(near(colors.line, colors.text[0], parts), `${name}: the box series line is the label colour`);
  }
  const luminance = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).reduce((sum, v, i) => sum + v * [0.299, 0.587, 0.114][i], 0);
  assert.ok(luminance(lightColors.resolved[0].hex) < 128, `light surface: dark labels (${lightColors.resolved[0].hex})`);
  assert.ok(luminance(darkColors.resolved[0].hex) > 128, `dark surface: light labels (${darkColors.resolved[0].hex})`);
  const classicLight = norm(strFromU8(lightParts['ppt/charts/chart1.xml'])).match(new RegExp(`<c:txPr>[\\s\\S]*?<a:solidFill>${COLOR}`))[1];
  assert.ok(near(classicLight, lightColors.text[0], lightParts), 'the chartex label colour is the classic chart label colour');
  checks++;
}

// ---------------------------------------------------------------------------
// Helpers.
assert.deepEqual([1, 2, 26, 27, 52, 53, 702, 703].map(columnLetters), ['A', 'B', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
assert.equal(scottBinCount([3, 5, 8, 13]), 2, 'Scott: width 3.49 * 4.349 / 1.587 = 9.56 over a range of 10');
assert.equal(scottBinCount(Array.from({length: 1000}, (_, i) => i)), 10);
assert.equal(scottBinCount([7, 7, 7]), 1);
assert.equal(scottBinCount([7]), 1);
assert.equal(scottBinCount([]), 1);
assert.equal(scottBinCount([-1e308, 1e308]), 1, 'finite for extreme values');
assert.deepEqual(chartexPointColors('treemap', [1, null, 3], ['A', 'B', 'C']), ['A', null, 'C']);
assert.deepEqual(chartexPointColors('waterfall', [1, -2, 0, null], ['UP', 'DOWN']), ['UP', 'DOWN', 'UP', null]);
assert.deepEqual(chartexPointColors('funnel', [1, 2], ['A']), [null, null]);
assert.equal(resolveChartType('treemap-3x').id, null, 'a retired alias is outside the catalog');

console.log(`Chartex passed: ${checks} checks; ${chartexIds.length} chartex ids export native cx:chartSpace parts with style parts, content types, relationships and alternate-content frames, agree with core chartTypeRecords, round-trip and are deterministic; the default writes eligible confirmed constructs and keeps the map and negative categorical histograms on the fallback (chartex: 'fallback' retains strict reviewed archive hashes).`);
