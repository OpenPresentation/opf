// Every object of an exported slide follows PowerPoint's four background styles (Design > Variants > Background Styles): the style changes
// which theme slots bg1, tx1, bg2 and tx2 name, and nothing else (src/color-map-follow.js). Each part is read here under all four maps.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {colorContrast} from '@openpresentation/opf/composition';
import {toSvg} from '@openpresentation/opf-render';
import {fromPptx, toPptx} from '../dist/index.js';
import {applyFollowTransform, followTransform, schemeXml} from '../src/color-map-follow.js';
import {clrMapOf, colorsInXml, themeColorsOf} from './helpers/scheme-colors.mjs';

// What PowerPoint writes in a slide's a:overrideClrMapping for its background styles 1 to 4 (measured, build 20625).
const STYLES = {
  1: {bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2'}, 2: {bg1: 'lt2', tx1: 'dk1', bg2: 'lt1', tx2: 'dk2'},
  3: {bg1: 'dk2', tx1: 'lt1', bg2: 'dk1', tx2: 'lt2'}, 4: {bg1: 'dk1', tx1: 'lt1', bg2: 'dk2', tx2: 'lt2'},
};
const options = {catalogs: [gallery]};
const open = async slides => {
  const document = {name: 'Styles', language: 'en-US', design: {theme: 'studio'}, slides}, bytes = new Uint8Array(await toPptx(document, options)), entries = unzipSync(bytes);
  const text = name => strFromU8(entries[name]), theme = themeColorsOf(text('ppt/theme/theme1.xml')), master = clrMapOf(text('ppt/slideMasters/slideMaster1.xml'));
  const on = (xml, style) => colorsInXml(xml, theme, style ? {...master, ...STYLES[style]} : {...master, ...clrMapOf(xml)});
  return {document, bytes, entries, text, theme, on, ground: style => theme[STYLES[style].bg1]};
};
const contrast = (a, b) => colorContrast(`#${a}`, `#${b}`);
const shapes = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0]);
const holding = (xml, text) => shapes(xml).find(shape => shape.includes(`<a:t>${text}</a:t>`));
const fill = shape => /<p:spPr>[\s\S]*?(<a:solidFill>[\s\S]*?<\/a:solidFill>)/.exec(shape)?.[1];
const run = (xml, text) => [...xml.matchAll(/<a:r>[\s\S]*?<\/a:r>/g)].map(match => match[0]).find(part => part.includes(`<a:t>${text}</a:t>`));

test('a transform gives one color on a light style and its counterpart on a dark one', () => {
  const roles = [{value: 'bg1', own: 'FAFAF9', other: '1F2937'}, {value: 'tx1', own: '1F2937', other: 'FAFAF9'}];
  for (const [own, other, vivid] of [['D9DCE0', '4A5361', false], ['8A9099', '9AA1AC', false], ['15803D', '4ADE80', true], ['000000', 'FAFAF9', true]]) {
    const entry = followTransform(own, other, roles, {vivid}), role = roles.find(item => item.value === entry.value);
    assert.equal(applyFollowTransform(role.own, entry), own, `${own} is exact on the style the deck is written in`);
    const flipped = applyFollowTransform(role.other, entry);
    assert.ok(Math.abs(contrast(flipped, '000000') - contrast(other, '000000')) < 3, `${own} becomes ${flipped}, near ${other}`);
    // The reader of an exported file resolves the same transforms.
    assert.equal(colorsInXml(schemeXml(entry), {lt1: 'FAFAF9', dk1: '1F2937'}, STYLES[1])[0].hex, own);
  }
  assert.match(schemeXml({value: 'bg1', sat: 1, lumMod: 90000, lumOff: -5000}), /<a:sat [^>]*><a:lumOff [^>]*><a:lumMod /, 'a negative offset comes before the factor');
});

test('chart text, gridlines and axis lines stay visible on every style and quiet beside the text', async () => {
  const {text, on, ground} = await open([{title: 'Chart', chart: {type: 'column', dataLabels: 'none', data: {columns: ['Q', 'A', 'B'], rows: [['Q1', 3, 5], ['Q2', 5, 2], ['Q3', 2, 7]]}}}]);
  const chart = text('ppt/charts/chart1.xml'), gridlines = /<c:majorGridlines>[\s\S]*?<\/c:majorGridlines>/.exec(chart)[0], labels = /<c:catAx>[\s\S]*?(<c:txPr>[\s\S]*?<\/c:txPr>)/.exec(chart)[1];
  assert.doesNotMatch(chart, /<c:clrMapOvr/, 'the chart takes the map of its slide');
  for (const style of [1, 2, 3, 4]) {
    const line = contrast(on(gridlines, style)[0].hex, ground(style)), label = contrast(on(labels, style)[0].hex, ground(style));
    assert.ok(line > 1.05 && line < 3, `style ${style}: a quiet gridline (${line})`);
    assert.ok(label >= 4.5, `style ${style}: readable axis text (${label})`);
  }
});

test('text on a fill that stays keeps its color, and text on a fill that follows turns with it', async () => {
  const {text, on} = await open([{title: 'Shapes', shapes: [
    {shape: { name: 'rectangle', fill: 'accent1' }, x: .1, y: .3, width: .3, height: .2, text: 'On accent'},
    {shape: { name: 'rectangle', fill: '#FDE68A' }, x: .5, y: .3, width: .3, height: .2, text: 'On yellow'}]},
  {title: 'Cards', design: {surface: 'card'}, blocks: [{text: 'On a card'}, {text: 'Beside it'}]}]);
  const slide = text('ppt/slides/slide1.xml');
  for (const words of ['On accent', 'On yellow']) {
    const shape = holding(slide, words), color = run(slide, words);
    assert.doesNotMatch(color, /schemeClr val="(?:bg|tx)\d"/, `${words}: the text names a slot`);
    for (const style of [1, 2, 3, 4]) assert.ok(contrast(on(color, style)[0].hex, on(fill(shape), style)[0].hex) >= 4.5, `${words}: readable on style ${style}`);
  }
  assert.match(run(text('ppt/slides/slide2.xml'), 'On a card'), /schemeClr val="tx1"/, 'a card follows the style with its text');
});

test('a metric value is text; its change turns light green on a dark style, or stays with the pill it stands on', async () => {
  const {text, on, ground, document} = await open([
    {title: 'Pills', blocks: [{metric: {label: 'Revenue', value: '$4.2M', delta: '+12%', trend: 'up', sentiment: 'positive'}}, {metric: {label: 'Costs', value: '$1.1M', delta: '+3%', trend: 'up', sentiment: 'negative'}}]},
    {title: 'Gauges', blocks: [{metric: {label: 'Uptime', value: 0.72, format: '0%', gauge: {min: 0, max: 1}, delta: '+4%', trend: 'up', sentiment: 'positive'}}, {metric: {label: 'Load', value: 0.4, format: '0%', gauge: {min: 0, max: 1}, delta: '+5%', trend: 'up', sentiment: 'negative'}}]}]);
  const pills = text('ppt/slides/slide1.xml'), gauges = text('ppt/slides/slide2.xml');
  assert.match(run(pills, '$4.2M'), /schemeClr val="tx1"/, 'the value takes the text color');
  const pill = fill(shapes(pills).find(shape => /name="OPF metric 1 pill"/.test(shape)));
  for (const style of [1, 2, 3, 4]) assert.ok(contrast(on(run(pills, '+12%'), style)[0].hex, on(pill, style)[0].hex) >= 4.5, `readable on its pill on style ${style}`);
  const svg = toSvg(document, 2, options).toUpperCase();
  for (const word of ['+4%', '+5%']) {
    const color = run(gauges, word);
    assert.ok(svg.includes(on(color)[0].hex), `${word}: the preview's color as opened`);
    // The shades are chosen for Light 1 and Dark 1; the other two grounds are a little nearer, and a delta is large text (3:1).
    for (const style of [1, 2, 3, 4]) assert.ok(contrast(on(color, style)[0].hex, ground(style)) >= (style === 1 ? 4.5 : 4), `${word}: readable on style ${style}`);
    assert.notEqual(on(color, 1)[0].hex, on(color, 4)[0].hex);
  }
});

test('the fills that carry data keep their colors on every style', async () => {
  const {text} = await open([
    {title: 'Scale', table: {columns: ['Region', 'A', 'B'], rows: [['North', 1, 9], ['South', 5, 3]], colorScale: {columns: ['A', 'B']}}},
    {title: 'Sunburst', chart: {type: 'sunburst', data: {columns: ['Channel', 'Kind', 'Sales'], rows: [['Stores', 'Food', 30], ['Stores', 'Home', 20], ['Online', 'Food', 25], ['Online', 'Home', 10], ['Partners', 'Food', 15]]}}},
    {title: 'Pie', chart: {type: 'pie', data: {columns: ['Part', 'Share'], rows: [['A', 50], ['B', 30], ['C', 20]]}}}]);
  const cells = [...text('ppt/slides/slide1.xml').matchAll(/<\/a:lnB>\s*(<a:solidFill>[\s\S]*?<\/a:solidFill>)\s*<\/a:tcPr>/g)].map(match => match[1]);
  assert.ok(cells.length >= 4);
  // The scale's own cells: four numbers. The header may follow the style.
  assert.equal(cells.slice(-4).filter(xml => /schemeClr val="(?:bg|tx)\d"/.test(xml)).length, 0, 'a color scale is one ramp');
  const points = [...text('ppt/charts/chartEx1.xml').matchAll(/<cx:dataPt\b[^>]*><cx:spPr>(<a:solidFill>[\s\S]*?<\/a:solidFill>)/g)].map(match => match[1]);
  assert.ok(points.length >= 8);
  assert.equal(points.filter(xml => /schemeClr val="(?:bg|tx)\d"/.test(xml)).length, 0, 'no tile of a sunburst turns dark beside the others');
});

test('a background that only repeats the deck is left to the master, so a style for the whole deck shows on every slide', async () => {
  const {text, entries, document, bytes} = await open([{title: 'Plain', list: ['One', 'Two']}, {title: 'Dark', design: {variant: 'dark1'}, list: ['Two', 'Three']}, {title: 'Own', design: {background: '#123456'}, list: ['Four', 'Five']}]);
  assert.match(text('ppt/slideMasters/slideMaster1.xml'), /<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"\/><\/p:bgRef><\/p:bg>/);
  assert.doesNotMatch(text('ppt/slides/slide1.xml'), /<p:bg>/);
  assert.match(text('ppt/slides/slide2.xml'), /<a:overrideClrMapping [^>]*bg1="dk1"/, 'a slide on another variant keeps its map');
  assert.match(text('ppt/slides/slide3.xml'), /<p:bg>[\s\S]*?123456/, 'a slide with a background of its own keeps it');
  const back = await fromPptx(bytes, options);
  assert.deepEqual(back.slides.map(slide => slide.design), document.slides.map(slide => slide.design), 'the file comes back as it was');
  // The inherited background is part of what the slide's record compares: a new one on the master is an edit of the slide.
  const master = text('ppt/slideMasters/slideMaster1.xml').replace(/<p:bg>[\s\S]*?<\/p:bg>/, '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="ABCDEF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>');
  const edited = await fromPptx(zipSync({...entries, 'ppt/slideMasters/slideMaster1.xml': strToU8(master)}), options);
  assert.deepEqual(edited.slides[0].design?.background ?? edited.design?.background, '#ABCDEF', 'the new background of the deck is read');
});

test('a slide with its own color scheme gets readable text on every style', async () => {
  const {text, on, ground} = await open([{title: 'Own colors', design: {colorScheme: 'forest-green'}, list: ['Words', 'More']},
    {title: 'Own table', design: {colorScheme: 'forest-green'}, table: {columns: ['A', 'B'], rows: [['Plain', {value: 'Filled', style: {fill: 'dark1', color: 'light1'}}]]}},
    {title: 'Own chart', design: {colorScheme: 'forest-green'}, chart: {type: 'column', data: {columns: ['Q', 'A'], rows: [['Q1', 3], ['Q2', 5]]}}}]);
  const words = run(text('ppt/slides/slide1.xml'), 'Words'), table = text('ppt/slides/slide2.xml'), axis = /<c:catAx>[\s\S]*?(<c:txPr>[\s\S]*?<\/c:txPr>)/.exec(text('ppt/charts/chart1.xml'))[1];
  for (const style of [1, 2, 3, 4]) for (const color of [words, run(table, 'Plain'), axis]) assert.ok(contrast(on(color, style)[0].hex, ground(style)) >= 4.5, `style ${style}`);
  // Its fills are literal, so a cell filled with the text color does not turn away from the text on it.
  assert.doesNotMatch(/<a:tc>(?:(?!<\/a:tc>)[\s\S])*Filled[\s\S]*?<\/a:tc>/.exec(table)[0], /schemeClr val="(?:bg|tx)\d"/);
});

test('the nodes of a diagram and the value of a gauge keep their outline, as PowerPoint\'s own do', async () => {
  const layout = {name: 'Venn', direction: 'column', regions: [{name: 'title'}, {name: 'nodes', accepts: ['list'], role: 'primary', max: 1, arrangement: 'venn'}]};
  const document = {catalogs: {custom: {layouts: {venn: layout}}}, language: 'en-US', design: {theme: 'studio'}, slides: [
    {layout: 'pyramid', title: 'Levels', list: ['Aim', 'Plan', 'Work']}, {layout: 'custom:venn', title: 'Overlap', list: ['One', 'Two', 'Three']},
    {title: 'Load', metric: {label: 'Capacity', value: 0.72, format: '0%', gauge: {max: 1}}}]};
  const entries = unzipSync(new Uint8Array(await toPptx(document, {...options, smartArt: 'shapes'}))), text = name => strFromU8(entries[name]);
  const theme = themeColorsOf(text('ppt/theme/theme1.xml')), master = clrMapOf(text('ppt/slideMasters/slideMaster1.xml'));
  const outline = shape => /<a:ln\b[^>]*>[\s\S]*?<\/a:ln>/.exec(shape)[0];
  for (const slide of [1, 2]) {
    const nodes = shapes(text(`ppt/slides/slide${slide}.xml`)).filter(shape => /name="OPF arrangement [^"]* node \d+"/.test(shape));
    assert.equal(nodes.length, 3);
    for (const node of nodes) assert.match(outline(node), /<a:schemeClr val="lt1"/, 'the gap between two nodes stays light');
  }
  const venn = text('ppt/slides/slide2.xml');
  for (const style of [1, 2, 3, 4]) for (const label of ['One', 'Two', 'Three']) {
    const map = {...master, ...STYLES[style]}, half = (a, b) => a.match(/../g).map((part, index) => Math.round((Number.parseInt(part, 16) + Number.parseInt(b.match(/../g)[index], 16)) / 2).toString(16).padStart(2, '0')).join('');
    const seen = contrast(colorsInXml(run(venn, label), theme, map)[0].hex, half(theme.accent1, theme[STYLES[style].bg1]));
    assert.ok(seen >= 3, `style ${style}: ${label} reads on its half see-through circle (${seen})`);
  }
  assert.doesNotMatch(shapes(text('ppt/slides/slide3.xml')).find(shape => shape.includes('gauge value"')), /<a:schemeClr val="(?:bg|tx)[12]"/);
});
