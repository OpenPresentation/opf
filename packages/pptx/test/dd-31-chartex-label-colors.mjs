// DD-31 (opf#1628): chartex text keeps the color the preview draws, in PowerPoint too.
//
// A classic chart (c: parts) may name the mapped scheme values bg1, tx1, bg2 and tx2, which PowerPoint resolves through the slide's color map.
// A chartex part may not: PowerPoint 16 drew a funnel's bg1 value labels yellow on studio (a theme without a yellow) and chose its own color
// per stage for tx1 labels. So a chartex part writes its text in literal sRGB, its scheme fills and lines as the theme slot after the slide's
// map (dk1, lt1, dk2, lt2), and a funnel labels each bar with a point label in the color core picks for that bar's fill, as the preview does.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {toPptx, fromPptx, toSvg} from './helpers/default-catalog.mjs';
import {writeChartexSchemeColors} from '../src/theme-colors.js';

const decoder = new TextDecoder();
const stages = {columns: ['Stage', 'Accounts'], rows: [['Visit', 400], ['Trial', 220], ['Offer', 120], ['Signed', 60]]};
const STAGE_COLORS = ['#1B7F79', '#F4D35E', '#C0392B', '#E8E8E8'];
const DARK = {background: 'dark2'};
const parts = bytes => {
  const entries = unzipSync(bytes);
  return Object.fromEntries(Object.keys(entries).filter(name => /^ppt\/charts\/(?:chartEx|style)\d+\.xml$/.test(name)).map(name => [name, decoder.decode(entries[name])]));
};
const chartexOf = files => Object.entries(files).filter(([name]) => /chartEx\d+\.xml$/.test(name)).map(([, xml]) => xml);
const MAPPED = /<a:schemeClr val="(?:bg1|tx1|bg2|tx2)"/;
const textBodies = xml => [...xml.matchAll(/<cx:txPr>[\s\S]*?<\/cx:txPr>|<cx:rich>[\s\S]*?<\/cx:rich>/g)].map(match => match[0]);
// The label of each funnel bar in the export (cx:dataLabel idx -> RRGGBB) and in the preview (the bar's value text -> RRGGBB).
const pointLabels = xml => Object.fromEntries([...xml.matchAll(/<cx:dataLabel idx="(\d+)">[\s\S]*?<a:defRPr [^>]*><a:solidFill><a:srgbClr val="(\w+)"\/>/g)].map(match => [Number(match[1]), match[2]]));
const previewFills = (deck, slide) => Object.fromEntries([...toSvg(deck, slide).matchAll(/<text[^>]*fill="#([0-9A-Fa-f]{6})"[^>]*>(?:<tspan[^>]*>)?([^<]+)</g)].map(match => [match[2], match[1].toUpperCase()]));
let checks = 0;

// 1. opf#1628: a funnel with one color per stage labels each bar in the preview's color for that stage, on a light and a dark ground.
{
  const deck = {design: {theme: 'studio'}, slides: [
    {title: 'Light', chart: {type: 'funnel', data: stages, colors: STAGE_COLORS}},
    {title: 'Dark', design: DARK, chart: {type: 'funnel', data: stages, colors: STAGE_COLORS}},
    {title: 'Default', design: DARK, chart: {type: 'funnel', data: stages}},
  ]};
  const files = parts(await toPptx(structuredClone(deck)));
  const charts = chartexOf(files);
  assert.equal(charts.length, 3);
  charts.forEach((xml, index) => {
    const preview = previewFills(deck, index + 1);
    const want = Object.fromEntries(stages.rows.map((row, bar) => [bar, preview[String(row[1])]]));
    assert.deepEqual(pointLabels(xml), want, `slide ${index + 1}: each bar's label in the preview's color`);
  });
  assert.equal(new Set(Object.values(pointLabels(charts[0]))).size > 1, true, 'the stages differ, so do their labels');
  // A null or missing value has no label.
  const gap = chartexOf(parts(await toPptx({design: {theme: 'studio'}, slides: [{title: 'Gap', chart: {type: 'funnel', data: {columns: stages.columns, rows: [['Visit', 400], ['Trial', null], ['Offer', 120]]}}}]})))[0];
  assert.deepEqual(Object.keys(pointLabels(gap)), ['0', '2']);
  checks += 5;
}

// 2. Every chartex type on light and dark grounds: no mapped scheme value in a chartex part or its style part, and literal text.
{
  const charts = [
    {type: 'treemap', data: stages},
    {type: 'histogram', data: {columns: ['Bucket', 'Count'], rows: [['0-5', 8], ['6-10', 12], ['11-15', 4]]}},
    {type: 'pareto', data: {columns: ['Cause', 'Count'], rows: [['Late', 30], ['Lost', 12], ['Broken', 5]]}},
    {type: 'box-and-whisker', data: {columns: ['Team', 'Days'], rows: [['A', 5], ['B', 8], ['C', 12], ['D', 7]]}},
    {type: 'waterfall', data: {columns: ['Step', 'Value'], rows: [['Start', 100], ['Up', 24], ['Down', -8], ['End', 116]]}},
    {type: 'funnel', data: stages},
  ];
  for (const [name, design, slideDesign] of [['studio', {theme: 'studio'}, undefined], ['studio dark slide', {theme: 'studio'}, DARK], ['night', {theme: 'night'}, undefined]]) {
    const deck = {design, slides: charts.map(chart => ({title: chart.type, ...(slideDesign ? {design: slideDesign} : {}), chart}))};
    const files = parts(await toPptx(structuredClone(deck)));
    const chartex = Object.keys(files).filter(file => /chartEx/.test(file));
    assert.ok(chartex.length >= 5, `${name}: chartex parts`);
    for (const [file, xml] of Object.entries(files)) {
      assert.doesNotMatch(xml, MAPPED, `${name}: ${file} names no mapped scheme value`);
      for (const body of textBodies(xml)) assert.doesNotMatch(body, /<a:schemeClr\b/, `${name}: ${file} text is literal`);
      for (const body of xml.matchAll(/<cs:(?:fontRef|defRPr)\b[\s\S]*?<\/cs:(?:fontRef|defRPr)>/g)) assert.doesNotMatch(body[0], /<a:schemeClr\b/, `${name}: ${file} style text is literal`);
    }
    checks += 2;
  }
}

// 3. writeChartexSchemeColors: mapped values become the slot of the slide's map, a permuted accent stays literal, text stays literal.
{
  const table = new Map([['111111', {value: 'tx1'}], ['222222', {value: 'bg1', lumMod: 85000}], ['333333', {value: 'accent1'}], ['444444', {value: 'accent2'}]]);
  const map = {bg1: 'dk2', tx1: 'lt1', bg2: 'dk1', tx2: 'lt2', accent1: 'accent1', accent2: 'accent4', accent3: 'accent3', accent4: 'accent2', accent5: 'accent5', accent6: 'accent6'};
  const fill = hex => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;
  const xml = `<cx:spPr>${fill('111111')}${fill('222222')}${fill('333333')}${fill('444444')}</cx:spPr><cx:txPr>${fill('111111')}</cx:txPr><cs:chartArea><cs:spPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></cs:spPr><cs:fontRef idx="minor">${fill('111111').slice(13, -14)}</cs:fontRef></cs:chartArea>`;
  assert.equal(writeChartexSchemeColors(xml, table, new Set(), map),
    '<cx:spPr><a:solidFill><a:schemeClr val="lt1"></a:schemeClr></a:solidFill><a:solidFill><a:schemeClr val="dk2"><a:lumMod val="85000"/></a:schemeClr></a:solidFill>' +
    `<a:solidFill><a:schemeClr val="accent1"></a:schemeClr></a:solidFill>${fill('444444')}</cx:spPr><cx:txPr>${fill('111111')}</cx:txPr>` +
    '<cs:chartArea><cs:spPr><a:solidFill><a:schemeClr val="dk2"/></a:solidFill></cs:spPr><cs:fontRef idx="minor"><a:srgbClr val="111111"/></cs:fontRef></cs:chartArea>');
  checks += 1;
}

// 4. The funnel's point labels import back to the same chart (the default value labels are no option).
{
  const chart = {type: 'funnel', data: stages, colors: STAGE_COLORS};
  const chartOf = deck => deck.slides[0].chart ?? deck.slides[0].blocks?.find(block => block.chart)?.chart;
  // Without provenance, so the chartex part itself is read.
  const back = chartOf(await fromPptx(await toPptx({design: {theme: 'studio'}, slides: [{title: 'Funnel', chart}]}, {provenance: false})));
  assert.equal(back.type, 'funnel');
  assert.deepEqual(back.data, stages);
  assert.equal(back.dataLabels, undefined, 'default labels import as no option');
  const labeledBack = chartOf(await fromPptx(await toPptx({design: {theme: 'studio'}, slides: [{title: 'Funnel', chart: {...chart, dataLabels: {content: ['category', 'value']}}}]}, {provenance: false})));
  assert.deepEqual(labeledBack.dataLabels, {content: ['category', 'value']}, 'an authored label option round-trips');
  checks += 4;
}

console.log(`dd-31 chartex label colors: ${checks} checks passed`);
