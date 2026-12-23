import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {toPptx, fromPptx} from './helpers/default-catalog.mjs';

// 0.38: a `world` chart over US states or countries is the bundled map (core chartMapPlan). By default it is written as one group of
// native shapes, the drawing of OPF's preview (`OPF map chart N`): no chart part, the same in every app and offline. The group carries
// the authored chart in full provenance, so an unchanged group imports as the chart again. `chartex: "fallback"` keeps the clustered
// column chart and `chartex: "native"` PowerPoint's own map chart.

const states = {columns: ['State', 'Sales'], rows: [['California', 92], ['Texas', 71], ['Florida', 55], ['Georgia', 29]]};
const chart = {type: 'world', alt: 'Sales by state: California leads with 92.', data: states, highlight: {categories: ['Texas'], related: ['Florida'], color: '#E8710A'}, dataLabels: {marks: 'highlighted'}};
const deck = (value = chart) => ({$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Map', language: 'en-US', slides: [{title: 'Sales by state', chart: value}]});
const exportDeck = async (document, options = {}) => {
  const diagnostics = [];
  const bytes = await toPptx(document, {seed: 1, ...options, onDiagnostic: (entry) => diagnostics.push(entry)});
  const parts = unzipSync(bytes);
  return {bytes, parts, diagnostics, slide: strFromU8(parts['ppt/slides/slide1.xml']), names: Object.keys(parts)};
};
const chartOf = (slide) => slide.chart ?? slide.blocks?.find((block) => block.chart)?.chart;
let checks = 0;

// 1. The default export: one group of freeform shapes, no chart part, the highlight color and the label as written.
const written = await exportDeck(deck());
{
  const {slide, names, diagnostics} = written;
  const group = /<p:grpSp><p:nvGrpSpPr><p:cNvPr id="\d+" name="OPF map chart 1" descr="([^"]*)"\/>[\s\S]*<\/p:grpSp>/.exec(slide);
  assert.ok(group, 'the map is one group');
  assert.equal(group[1], chart.alt, 'the group carries the chart alt text');
  assert.equal(names.filter((name) => /^ppt\/charts\//.test(name)).length, 0, 'no chart part');
  assert.ok(!slide.includes('graphicFrame') && !slide.includes('AlternateContent'), 'no chart frame');
  const shapes = group[0].match(/<p:sp>/g).length;
  assert.ok(shapes >= 52, `51 regions and the label (${shapes})`);
  assert.ok(group[0].match(/<a:custGeom>/g).length >= 51, 'each region is a freeform');
  assert.match(group[0], /<a:solidFill><a:srgbClr val="E8710A">/, 'the highlighted state has the highlight color');
  assert.match(group[0], /<a:t>71<\/a:t>/, 'the highlighted state is labeled');
  assert.doesNotMatch(group[0], /<a:t>92<\/a:t>/, 'and only that one');
  assert.deepEqual(diagnostics.filter((entry) => /^chart-/.test(entry.code)).map((entry) => entry.code), [], 'no chart notices');
  checks++;
}

// 2. Round trip: the unchanged group is the chart again; a changed description is its alt text.
{
  const back = await fromPptx(written.bytes);
  assert.deepEqual(chartOf(back.slides[0]), chart, 'the authored chart comes back');
  const edited = {...written.parts, 'ppt/slides/slide1.xml': strToU8(written.slide.replace(`descr="${chart.alt}"`, 'descr="A new description."'))};
  assert.equal(chartOf((await fromPptx(zipSync(edited))).slides[0]).alt, 'A new description.');
  checks++;
}

// 3. An edited group (a region moved) and a group without its tag import as shapes, with a notice for the edited one.
{
  const diagnostics = [];
  const moved = written.slide.replace(/(name="OPF map chart 1 shape 3"\/>[\s\S]*?<a:off x=")(\d+)"/, (_, before, x) => `${before}${Number(x) + 91440}"`);
  assert.notEqual(moved, written.slide);
  const back = await fromPptx(zipSync({...written.parts, 'ppt/slides/slide1.xml': strToU8(moved)}), {onDiagnostic: (entry) => diagnostics.push(entry)});
  assert.equal(chartOf(back.slides[0]), undefined, 'an edited map is its shapes');
  assert.ok(diagnostics.some((entry) => entry.code === 'invalid-diagram-provenance' && /map chart group/.test(entry.message)));
  const stripped = Object.fromEntries(Object.entries(written.parts).filter(([name]) => !name.startsWith('ppt/tags/')));
  assert.equal(chartOf((await fromPptx(zipSync(stripped))).slides[0]), undefined, 'without the tag the map is its shapes');
  checks++;
}

// 4. The other modes keep a chart: clustered columns with "fallback", PowerPoint's own map chart with "native".
{
  const fallback = await exportDeck(deck(), {chartex: 'fallback'});
  assert.ok(!fallback.slide.includes('OPF map chart'));
  assert.equal(fallback.names.filter((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name)).length, 1, 'a classic chart part');
  const native = await exportDeck(deck(), {chartex: 'native'});
  assert.ok(!native.slide.includes('OPF map chart'));
  assert.equal(native.names.filter((name) => /^ppt\/charts\/chartEx\d+\.xml$/.test(name)).length, 1, 'a chartex part');
  assert.match(strFromU8(native.parts['ppt/charts/chartEx1.xml']), /layoutId="regionMap"/);
  checks++;
}

// 5. Countries draw the world map; a chart that is not a map of either kind keeps its chart part; two maps are numbered.
{
  const countries = {type: 'world', data: {columns: ['Country', 'Sales'], rows: [['Germany', 58], ['France', 44], ['Japan', 52]]}};
  const world = await exportDeck({...deck(countries), slides: [{title: 'A', chart: countries}, {title: 'B', chart: {type: 'world', data: states}}]});
  assert.match(world.slide, /name="OPF map chart 1"/);
  assert.match(strFromU8(world.parts['ppt/slides/slide2.xml']), /name="OPF map chart 2"/);
  assert.ok(world.slide.match(/<a:custGeom>/g).length > 150, 'every country is a shape');
  const back = await fromPptx(world.bytes);
  assert.deepEqual(back.slides.map((slide) => chartOf(slide).data.rows.length), [3, 4]);
  const quarters = await exportDeck(deck({type: 'world', data: {columns: ['Quarter', 'Sales'], rows: [['Q1', 1], ['Q2', 2]]}}));
  assert.ok(!quarters.slide.includes('OPF map chart') && quarters.names.some((name) => /^ppt\/charts\/chart\d+\.xml$/.test(name)), 'quarters stay a column chart');
  checks++;
}

console.log(`Chart map passed: ${checks} checks; shapes by default, tagged round trip, edited and untagged groups, fallback and native modes.`);
