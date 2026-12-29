// DD-31 (opf#1628): chartex text keeps the color the preview draws, in PowerPoint too.
//
// A classic chart (c: parts) may name the mapped scheme values bg1, tx1, bg2 and tx2, which PowerPoint resolves through the slide's color map.
// A chartex part names them too, in the chart part and in its style part alike: PowerPoint 16 follows a background style only where both do
// (measured 2026-12-27). The exception is a funnel's labels: PowerPoint 16 drew bg1 value labels yellow on studio (a theme without a yellow)
// and chose its own color per stage for tx1 labels, so they are literal sRGB. This test compares the colors the parts resolve to
// (unzipDrawn's literalChartexText); section 3 checks how they are written.
// PowerPoint draws waterfall, histogram, Pareto and funnel labels in the style part's data-label color (cs:defRPr) whatever their cx:txPr
// says (native checks 2026-12-05), so the style part carries each chart's label color. A funnel's label PowerPoint draws light on a bar of
// relative luminance under 0.45 and dark on any other; it keeps a written white or near-black label on bars of its side and recolors any
// other color (the deck's text #29343C drew yellow and red, pptx3 pass). So the preview draws core funnelLabelColor on each bar (white or
// #111111), and the file writes the one of those that makes PowerPoint draw the same. A stage whose label reads under 4.5:1 is reported by both
// engines (funnel-label-contrast, info); a stage the scheme colors never is (DD-41: core funnelStepColors moves it off a mid-tone bar).
import assert from 'node:assert/strict';
import {unzipDrawn as unzipSync} from './helpers/drawn-colors.mjs';
import {toPptx, fromPptx, toSvg} from './helpers/default-catalog.mjs';
import {colorContrast, FUNNEL_DARK_LABEL_MIN, FUNNEL_LABEL_LIGHT_BELOW, FUNNEL_LABEL_MIN_CONTRAST, FUNNEL_WHITE_LABEL_MAX, funnelLabelColor} from '@openpresentation/opf/composition';
import {writeChartexSchemeColors} from '../src/theme-colors.js';

const decoder = new TextDecoder();
const stages = {columns: ['Stage', 'Accounts'], rows: [['Visit', 400], ['Trial', 220], ['Offer', 120], ['Signed', 60]]};
const STAGE_COLORS = ['#1B7F79', '#F4D35E', '#C0392B', '#E8E8E8'];
const DARK = {background: 'dark2'};
const parts = bytes => {
  const entries = unzipSync(bytes, {literalChartexText: true});
  return Object.fromEntries(Object.keys(entries).filter(name => /^ppt\/charts\/(?:chartEx|style)\d+\.xml$/.test(name)).map(name => [name, decoder.decode(entries[name])]));
};
const chartexOf = files => Object.entries(files).filter(([name]) => /chartEx\d+\.xml$/.test(name)).map(([, xml]) => xml);
const MAPPED = /<a:schemeClr val="(?:bg1|tx1|bg2|tx2)"/;
const textBodies = xml => [...xml.matchAll(/<cx:txPr>[\s\S]*?<\/cx:txPr>|<cx:rich>[\s\S]*?<\/cx:rich>/g)].map(match => match[0]);
// The color of a chart's series labels (its cx:dataLabels cx:txPr), of its style part's data-label text, and of the preview's value labels.
const seriesLabel = xml => /<cx:dataLabels\b[^>]*>[\s\S]*?<cx:txPr>[\s\S]*?<a:defRPr [^>]*><a:solidFill><a:srgbClr val="(\w+)"\/>/.exec(xml)?.[1];
const styleLabel = xml => /<cs:dataLabel>[\s\S]*?<cs:defRPr [^>]*><a:solidFill><a:srgbClr val="(\w+)"\/>/.exec(xml)?.[1];
const styleOf = (files, chartex) => files[chartex.replace(/chartEx(\d+)\.xml$/, 'style$1.xml')];
const chartexNames = files => Object.keys(files).filter(name => /chartEx\d+\.xml$/.test(name)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
const previewFills = (deck, slide) => Object.fromEntries([...toSvg(deck, slide).matchAll(/<text[^>]*fill="#([0-9A-Fa-f]{6})"[^>]*>(?:<tspan[^>]*>)?([^<]+)</g)].map(match => [match[2], match[1].toUpperCase()]));
let checks = 0;

// 1. opf#1628: on every bar the preview draws the label PowerPoint draws there (core funnelLabelColor) for the one color the file writes in
// the series cx:txPr and the style part, on a light and a dark ground; both engines report the stages whose label reads under 4.5:1, and only
// those. PowerPoint, as measured: the file writes only white, #111111 or #000000; a bar under 0.45 draws the written white when it is not
// close to the ground, else white; any other bar the written near-black, else dark.
{
  const LIGHT_STAGES = ['#F4D35E', '#E8E8E8', '#F2E8CF', '#9AD1D4'];
  const MID_STAGES = ['#40C0C0', '#0B3C5D', '#2A9D8F', '#E9C46A'];
  const deck = {design: {theme: 'studio'}, slides: [
    {title: 'Mixed light', chart: {type: 'funnel', data: stages, colors: STAGE_COLORS}},
    {title: 'Mixed dark', design: DARK, chart: {type: 'funnel', data: stages, colors: STAGE_COLORS}},
    {title: 'Default', design: DARK, chart: {type: 'funnel', data: stages}},
    {title: 'Light stages', chart: {type: 'funnel', data: stages, colors: LIGHT_STAGES}},
    {title: 'Default light', chart: {type: 'funnel', data: stages}},
    {title: 'Light stages dark', design: DARK, chart: {type: 'funnel', data: stages, colors: LIGHT_STAGES}},
    {title: 'Mid-tone stage', chart: {type: 'funnel', data: stages, colors: MID_STAGES}},
  ]};
  const luminance = color => colorContrast(color, '#000000') * 0.05 - 0.05;
  const diagnostics = [], previewNotes = [], expected = [];
  const files = parts(await toPptx(structuredClone(deck), {onDiagnostic: issue => diagnostics.push(issue)}));
  const names = chartexNames(files);
  assert.equal(names.length, deck.slides.length);
  const grounds = deck.slides.map((_, index) => /<rect[^>]*fill="(#[0-9A-Fa-f]{6})"/.exec(toSvg(deck, index + 1))[1].toUpperCase());
  names.forEach((name, index) => {
    const svg = toSvg(deck, index + 1, {trace: true, onDiagnostic: issue => previewNotes.push({...issue, slide: index})});
    const preview = previewFills(deck, index + 1);
    const marks = [...svg.matchAll(/<(?:rect|path)\b([^>]*)\/>/g)].map(([, attrs]) => Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(match => [match[1], match[2]])));
    const fills = marks.filter(mark => /^slides\.\d+\.chart\.data\.rows\.\d+\.1$/.test(mark['data-opf-path'] ?? '')).map(mark => mark.fill.toUpperCase());
    assert.equal(fills.length, stages.rows.length, `slide ${index + 1}: the preview's bars`);
    const written = seriesLabel(files[name]);
    assert.ok(written, `slide ${index + 1}: a series label color`);
    assert.equal(styleLabel(styleOf(files, name)), written, `slide ${index + 1}: the style part's data-label text in the written color`);
    assert.doesNotMatch(files[name], /<cx:dataLabel idx=/, `slide ${index + 1}: no point labels`);
    assert.ok(['FFFFFF', '111111', '000000'].includes(written), `slide ${index + 1}: written ${written} is white or near-black, never the deck's text`);
    const kept = colorContrast(`#${written}`, grounds[index]) >= 1.05;
    stages.rows.forEach((row, bar) => {
      const fill = fills[bar], drawn = `#${preview[String(row[1])]}`;
      const lightBar = luminance(fill) < FUNNEL_LABEL_LIGHT_BELOW, lightLabel = luminance(`#${written}`) >= FUNNEL_LABEL_LIGHT_BELOW;
      if (lightBar) assert.equal(drawn, lightLabel && kept ? `#${written}` : '#FFFFFF', `slide ${index + 1} bar ${bar + 1} (${fill}): white or the written light color`);
      else {
        assert.notEqual(drawn, '#FFFFFF', `slide ${index + 1} bar ${bar + 1} (${fill}): dark`);
        if (!lightLabel && kept) assert.equal(drawn, `#${written}`, `slide ${index + 1} bar ${bar + 1} (${fill}): the written dark color`);
      }
      assert.equal(drawn, funnelLabelColor(fill, grounds[index]).color, `slide ${index + 1} bar ${bar + 1}: core funnelLabelColor`);
      if (colorContrast(drawn, fill) < FUNNEL_LABEL_MIN_CONTRAST) expected.push(`slides.${index}.chart.data.rows.${bar}`);
    });
  });
  // DD-41: the two mid-tone stages the deck writes (#40C0C0, #2A9D8F); studio's default funnel on a dark2 slide (#09B28F, where PowerPoint
  // drew white at 2.70:1) is lightened out of the band (core funnelStepColors), so its labels are dark and read.
  assert.deepEqual(expected, ['slides.6.chart.data.rows.0', 'slides.6.chart.data.rows.2'], 'the labels under 4.5:1');
  const notes = diagnostics.filter(issue => issue.code === 'funnel-label-contrast');
  assert.deepEqual(notes.map(issue => issue.path), expected, 'the export notes each of them');
  assert.match(notes[0].message, /"Visit".*#40C0C0.*choose a darker color/s);
  assert.deepEqual(previewNotes.filter(issue => issue.code === 'funnel-label-contrast').map(issue => issue.path), expected.map(path => `${path}.1`), 'the preview notes them too');
  assert.equal(diagnostics.filter(issue => issue.code === 'export-lossy' && /funnel/.test(issue.feature ?? '')).length, 0, 'no funnel export-lossy notice');
  checks += deck.slides.length * (3 + stages.rows.length) + 5;
}

// 1a. DD-41: a default funnel step the scheme colors in the band is moved the same in both engines: the preview's bars and the PPTX's
// series fill are one sRGB color (never the scheme accent it came from), out of the band, and neither engine notes its label. boost's
// #FF632A is lightened on its dark1 ground, golden-yellow's #AF7F0E darkened on its light2 ground.
{
  const deck = {design: {theme: 'studio'}, slides: [
    {title: 'Boost dark1', design: {variant: 'dark1', colorScheme: {id: 'boost'}}, chart: {type: 'funnel', data: stages}},
    {title: 'Golden-yellow light2', design: {variant: 'light2', colorScheme: {id: 'golden-yellow'}}, chart: {type: 'funnel', data: stages}},
  ]};
  const luminance = color => colorContrast(color, '#000000') * 0.05 - 0.05;
  const diagnostics = [], previewNotes = [];
  const files = parts(await toPptx(structuredClone(deck), {onDiagnostic: issue => diagnostics.push(issue)}));
  const names = chartexNames(files);
  assert.equal(names.length, 2);
  for (const [index, [expectedFill, side]] of [['#FF9C76', 'lighter'], ['#9A6E00', 'darker']].entries()) {
    const svg = toSvg(deck, index + 1, {trace: true, onDiagnostic: issue => previewNotes.push(issue)});
    const fills = [...svg.matchAll(/<(?:rect|path)\b([^>]*)\/>/g)].map(([, attrs]) => Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(match => [match[1], match[2]])))
      .filter(mark => /^slides\.\d+\.chart\.data\.rows\.\d+\.1$/.test(mark['data-opf-path'] ?? '')).map(mark => mark.fill.toUpperCase());
    assert.deepEqual(fills, Array(stages.rows.length).fill(expectedFill), `slide ${index + 1}: the preview draws the moved step on every bar`);
    const series = /<cx:series\b[\s\S]*?<cx:spPr>([\s\S]*?)<\/cx:spPr>/.exec(files[names[index]])[1];
    assert.equal(/<a:srgbClr val="(\w+)"/.exec(series)?.[1], expectedFill.slice(1), `slide ${index + 1}: the PPTX writes the preview's fill as sRGB`);
    assert.doesNotMatch(files[names[index]], /<cx:dataPt\b/, `slide ${index + 1}: one series color`);
    const L = luminance(expectedFill);
    assert.ok(side === 'lighter' ? L >= FUNNEL_DARK_LABEL_MIN : L <= FUNNEL_WHITE_LABEL_MAX, `slide ${index + 1}: out of the band`);
  }
  assert.deepEqual(diagnostics.filter(issue => issue.code === 'funnel-label-contrast'), [], 'the export notes no default stage');
  assert.deepEqual(previewNotes.filter(issue => issue.code === 'funnel-label-contrast'), [], 'the preview notes no default stage');
  checks += 10;
}

// 1b. Waterfall, histogram and Pareto labels: the style part's data-label text is the chart's own label color.
{
  const deck = design => ({design: {theme: 'studio'}, slides: [
    {title: 'Waterfall', ...design, chart: {type: 'waterfall', data: {columns: ['Step', 'Value'], rows: [['Start', 100], ['Up', 24], ['Down', -8], ['End', 116]]}}},
    {title: 'Histogram', ...design, chart: {type: 'histogram', dataLabels: 'all', data: {columns: ['Bucket', 'Count'], rows: [['0-5', 8], ['6-10', 12], ['11-15', 4]]}}},
    {title: 'Pareto', ...design, chart: {type: 'pareto', dataLabels: 'all', data: {columns: ['Cause', 'Count'], rows: [['Late', 30], ['Lost', 12], ['Broken', 5]]}}},
  ]});
  for (const [name, design] of [['light', {}], ['dark', {design: DARK}]]) {
    const files = parts(await toPptx(deck(design)));
    const names = chartexNames(files);
    assert.equal(names.length, 3, name);
    for (const chartex of names) {
      const color = seriesLabel(files[chartex]);
      assert.ok(color, `${name} ${chartex}: series labels`);
      assert.equal(styleLabel(styleOf(files, chartex)), color, `${name} ${chartex}: the style part carries the labels' color`);
    }
    checks += 6;
  }
  // DD-41: value labels the author turns on (outside the marks) are drawn in the full text color in both engines, not in the muted color of
  // the axes (the waterfall on a dark slide wrote #CFBA91 under a preview #F8F5EF).
  const labeled = design => ({design: {theme: 'studio'}, slides: [
    {title: 'Waterfall', ...design, chart: {type: 'waterfall', dataLabels: 'all', data: {columns: ['Step', 'Value'], rows: [['Start', 100], ['Up', 24], ['Down', -8], ['End', 116]]}}},
    {title: 'Histogram', ...design, chart: {type: 'histogram', dataLabels: 'all', data: {columns: ['Bucket', 'Count'], rows: [['0-5', 8], ['6-10', 12], ['11-15', 4]]}}},
    {title: 'Pareto', ...design, chart: {type: 'pareto', dataLabels: 'all', data: {columns: ['Cause', 'Count'], rows: [['Late', 30], ['Lost', 12], ['Broken', 5]]}}},
  ]});
  for (const [name, design] of [['light', {}], ['dark', {design: DARK}]]) {
    const deck = labeled(design);
    const files = parts(await toPptx(structuredClone(deck)));
    const names = chartexNames(files);
    for (const [index, label] of [[0, '116'], [1, '12'], [2, '30']]) {
      const preview = previewFills(deck, index + 1)[label];
      assert.ok(preview, `${name} ${deck.slides[index].title}: the preview draws the label ${label}`);
      assert.equal(seriesLabel(files[names[index]]), preview, `${name} ${deck.slides[index].title}: the export writes the preview's label color`);
      assert.equal(styleLabel(styleOf(files, names[index])), preview, `${name} ${deck.slides[index].title}: the style part too`);
      checks += 3;
    }
  }
}

// 2. Every chartex type on light and dark grounds: every color of a chartex part and its style part resolves through the slide's map.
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
      assert.doesNotMatch(xml, MAPPED, `${name}: every role of ${file} resolves`);
      for (const body of textBodies(xml)) assert.doesNotMatch(body, /<a:schemeClr\b/, `${name}: ${file} text resolves`);
      for (const body of xml.matchAll(/<cs:(?:fontRef|defRPr)\b[\s\S]*?<\/cs:(?:fontRef|defRPr)>/g)) assert.doesNotMatch(body[0], /<a:schemeClr\b/, `${name}: ${file} style text resolves`);
    }
    checks += 2;
  }
}

// 3. writeChartexSchemeColors: a role stays a role in both parts, a permuted accent stays literal.
{
  const table = new Map([['111111', {value: 'tx1'}], ['222222', {value: 'bg1', lumMod: 85000}], ['333333', {value: 'accent1'}], ['444444', {value: 'accent2'}]]);
  const map = {bg1: 'dk2', tx1: 'lt1', bg2: 'dk1', tx2: 'lt2', accent1: 'accent1', accent2: 'accent4', accent3: 'accent3', accent4: 'accent2', accent5: 'accent5', accent6: 'accent6'};
  const fill = hex => `<a:solidFill><a:srgbClr val="${hex}"/></a:solidFill>`;
  const xml = `<cx:spPr>${fill('111111')}${fill('222222')}${fill('333333')}${fill('444444')}</cx:spPr><cx:txPr>${fill('111111')}</cx:txPr><cs:chartArea><cs:spPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></cs:spPr><cs:fontRef idx="minor">${fill('111111').slice(13, -14)}</cs:fontRef></cs:chartArea>`;
  assert.equal(writeChartexSchemeColors(xml, table, new Set(), map),
    '<cx:spPr><a:solidFill><a:schemeClr val="tx1"></a:schemeClr></a:solidFill><a:solidFill><a:schemeClr val="bg1"><a:lumMod val="85000"/></a:schemeClr></a:solidFill>' +
    `<a:solidFill><a:schemeClr val="accent1"></a:schemeClr></a:solidFill>${fill('444444')}</cx:spPr><cx:txPr>${fill('111111').replace('<a:srgbClr val="111111"/>', '<a:schemeClr val="tx1"></a:schemeClr>')}</cx:txPr>` +
    '<cs:chartArea><cs:spPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></cs:spPr><cs:fontRef idx="minor"><a:schemeClr val="tx1"></a:schemeClr></cs:fontRef></cs:chartArea>');
  // The background color as text is only ever a label on a mark: the slot of the slide's map, which stays. A funnel's labels stay literal.
  const label = new Map([['111111', {value: 'bg1'}]]), labels = `<cx:dataLabels><cx:txPr>${fill('111111')}</cx:txPr></cx:dataLabels>`;
  assert.match(writeChartexSchemeColors(labels, label, new Set(), map), /<a:schemeClr val="dk2">/);
  assert.equal(writeChartexSchemeColors(labels, label, new Set(), map, {funnel: true}), labels);
  checks += 3;
}

// 4. The funnel's labels import back to the same chart (the default value labels are no option).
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
