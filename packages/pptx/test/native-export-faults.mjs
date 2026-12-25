// Four faults that PowerPoint showed in exported decks (Windows, 16.0): English in a right-to-left deck drawn backwards (opf#1873), a series
// name missing from a side legend (opf#1874), bars below zero longer than the preview's (opf#1554), and raised or lowered text shrunk twice
// (opf#1558). Each check reads the exported parts, and where the preview is the measure, its SVG.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {toSvg} from '@openpresentation/opf-render';
import {fromPptx, toPptx} from '../dist/index.js';

const parts = async deck => Object.fromEntries(Object.entries(unzipSync(await toPptx(deck))).filter(([name]) => name.endsWith('.xml')).map(([name, bytes]) => [name, strFromU8(bytes)]));
const layouts = xml => [...xml.matchAll(/<c:manualLayout>[\s\S]*?<\/c:manualLayout>/g)].map(([box]) => ({inner: box.includes('layoutTarget val="inner"'), ...Object.fromEntries([...box.matchAll(/<c:([xywh]) val="([^"]*)"/g)].map(([, key, value]) => [key, Number(value)]))}));
const near = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual}, expected ${expected}`);

// opf#1873: PowerPoint orders the words and the closing punctuation of a run by the run's language, so a left-to-right line of Latin text is
// English beside the deck's language wherever it stands. The language is the exporter's, so the import returns the deck without it.
{
  const deck = {name: 'rtl', language: 'he', slides: [
    {title: 'Quarterly review, both sites', blocks: [{text: 'Every site opens its gate, and then it counts what passes through.'}, {items: ['First item, in English', 'פריט שני']}]},
    {title: 'סקירה', blocks: [{table: {columns: ['Region', 'מצב'], rows: [['Northern hub, main site', 'פעיל'], ['Southern hub (new)', 'ממתין']]}, caption: 'Source: the port, own data'}, {metric: {value: '84%', label: 'Completion rate, all sites', description: 'Up from last year'}}]},
    {title: 'ציטוט', blocks: [{quote: {text: 'We open the river gate, then we count.', attribution: 'Dana Levi, Operations'}}, {timeline: [{when: 'January', what: 'Rollout begins, two sites'}, {when: 'March', what: 'סקירה'}]}]},
  ]};
  const xml = await parts(deck);
  let english = 0;
  for (const name of Object.keys(xml).filter(part => /^ppt\/slides\/slide\d+\.xml$/.test(part))) {
    for (const [paragraph] of xml[name].matchAll(/<a:p>[\s\S]*?<\/a:p>/g)) {
      const text = [...paragraph.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(match => match[1]).join('');
      const languages = [...paragraph.matchAll(/<a:rPr\b[^>]*?\slang="([^"]*)"/g)].map(match => match[1]);
      if (/\p{Script=Latin}/u.test(text) && !/\p{Script=Hebrew}/u.test(text)) { assert.match(paragraph, /<a:pPr\b[^>]*rtl="0"/, text); assert.deepEqual([...new Set(languages)], ['en-US'], `"${text}" is written as English`); english++; }
      else if (/\p{Script=Hebrew}/u.test(text)) assert.ok(languages.includes('he-IL'), `"${text}" stays Hebrew`);
    }
  }
  assert.ok(english >= 12, `${english} lines of English`);
  const back = await fromPptx(await toPptx(deck));
  assert.equal(back.language, 'he');
  assert.deepEqual(back.slides.map(({title, blocks}) => ({title, blocks})), deck.slides, 'the imported deck names no language of its own');
}

// opf#1874: a chart with more series than a header row holds keeps its legend at the side. Without a box PowerPoint wrapped long names and left
// the last out; with one, each name has its line, right of the plot.
{
  const names = ['Parcels processed (thousands)', 'On-time deliveries (thousands)', 'Returns handled (thousands)', 'Damaged items (hundreds)', 'Manual escalations (hundreds)'];
  const months = ['January: northern hubs', 'February: northern hubs', 'March: northern hubs', 'April: southern hubs', 'May: southern hubs', 'June: southern hubs'];
  const chart = (type, categories) => ({type, data: {columns: ['Month', ...names], rows: categories.map((name, row) => [name, ...names.map((_, column) => 60 + 7 * row + 5 * column)])}});
  const deck = categories => ({name: 'legend', slides: ['column', 'line', 'area'].map(type => ({title: 'Volumes', blocks: [{chart: chart(type, categories)}, {text: 'The plan holds for every hub.'}, {text: 'No change is needed.'}]}))});
  const crowded = await parts(deck(months)), roomy = await parts(deck(['Q1', 'Q2', 'Q3']));
  for (const [index, type] of ['column', 'line', 'area'].entries()) {
    const xml = crowded[`ppt/charts/chart${index + 1}.xml`], legend = layouts(xml.slice(xml.indexOf('<c:legend>')))[0], plot = layouts(xml).find(box => box.inner);
    assert.ok(legend && plot, `${type}: the plot and the legend have a box`);
    assert.ok(plot.x + plot.w <= legend.x + 0.005 && legend.x + legend.w <= 1, `${type}: the legend stands between the plot and the chart's edge`);
    assert.equal((xml.match(/<c:ser>/g) ?? []).length, 5);
    // Names wider than their category stand upright and none is skipped; short names stay as they were.
    assert.match(xml, /<a:bodyPr rot="-5400000" vert="horz"\/>/, `${type}: long names stand upright`);
    assert.match(xml, /<c:tickLblSkip val="1"\/> <c:noMultiLvlLbl/, `${type}: every name is written`);
    assert.doesNotMatch(roomy[`ppt/charts/chart${index + 1}.xml`], /rot="-5400000"|tickLblSkip/, `${type}: short names lie flat`);
  }
  // A name longer than the preview's legend (45% of the chart) gets up to half the chart: LibreOffice wrapped such names and left the last out.
  const long = deck(months);
  for (const {blocks} of long.slides) blocks[0].chart.data.columns[1] = 'Parcels processed by every regional hub and partner depot (thousands)';
  const wide = await parts(long);
  for (const [index, type] of ['column', 'line', 'area'].entries()) {
    const xml = wide[`ppt/charts/chart${index + 1}.xml`], legend = layouts(xml.slice(xml.indexOf('<c:legend>')))[0], plot = layouts(xml).find(box => box.inner);
    assert.ok(legend.w >= 0.4999 && legend.x + legend.w <= 1.0001, `${type}: the legend has half the chart (${legend.x} + ${legend.w})`);
    assert.ok(plot.x + plot.w < legend.x, `${type}: the plot ends before it`);
  }
  // So does a name only a little longer than 45%: PowerPoint wrapped two of five in the narrower box and left two out. Names that wrap in half
  // the chart get the height their lines need.
  for (const [index, type] of ['column', 'line', 'area'].entries()) {
    const box = xml => { const text = xml[`ppt/charts/chart${index + 1}.xml`]; return layouts(text.slice(text.indexOf('<c:legend>')))[0]; };
    assert.ok(box(crowded).w >= 0.4999, `${type}: names just over 45% of the chart get half of it (${box(crowded).w})`);
    assert.ok(box(wide).h > box(crowded).h, `${type}: a wrapped name makes the legend taller`);
  }
}

// opf#1554: with values below zero the plot kept the header row's outer box on the sides without axis labels, so PowerPoint drew longer bars.
{
  for (const type of ['bar', 'column']) {
    const deck = {name: 'negative', slides: [{title: 'Margin', chart: {type, data: {columns: ['Product', 'Margin'], rows: [['Cranes', 14], ['Software', 22], ['Leasing', -6], ['Repairs', -3]]}, dataLabels: 'all'}}]};
    const xml = await parts(deck), plot = layouts(xml['ppt/charts/chart1.xml']).find(box => box.inner);
    const [, x, y, cx, cy] = xml['ppt/slides/slide1.xml'].match(/<p:graphicFrame>[\s\S]*?<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/).map(value => Number(value) / 9525);
    const number = tag => +xml['ppt/charts/chart1.xml'].match(new RegExp(`<c:${tag} val="([^"]*)"`))[1], min = number('min'), max = number('max');
    // The preview draws the bars in row order after the slide's background.
    const bars = [...toSvg(deck, 1).matchAll(/<rect\b[^>]*>/g)].map(([tag]) => Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, +tag.match(new RegExp(`\\s${key}="([^"]*)"`))[1]]))).filter(rect => rect.width < 1280);
    assert.equal(bars.length, 4, `${type}: the preview's bars`);
    const at = value => type === 'bar' ? x + cx * (plot.x + plot.w * (value - min) / (max - min)) : y + cy * (plot.y + plot.h * (max - value) / (max - min));
    const [, software, leasing] = bars;
    near(type === 'bar' ? software.x + software.width : software.y, at(22), 0.5, `${type}: the end of the longest bar`);
    near(type === 'bar' ? leasing.x : leasing.y + leasing.height, at(-6), 0.5, `${type}: the end of the lowest bar`);
  }
}

// The names under a plot written as the preview draws it stand without PowerPoint's own gap below it (7 to 9 px too low before, measured).
{
  const deck = {name: 'gap', slides: ['column', 'line', 'stacked-column', 'bar'].map(type => ({title: 'Orders', chart: {type, legend: 'right', data: {columns: ['Product', 'Orders', 'Returns'], rows: [['Cranes', 140, 70], ['Software', 220, 111]]}}}))};
  const xml = await parts(deck);
  for (const [index, type] of ['column', 'line', 'stacked-column', 'bar'].entries()) {
    const gap = xml[`ppt/charts/chart${index + 1}.xml`].match(/<c:lblAlgn val="ctr"\/>\s*<c:lblOffset val="(\d+)"\/>/)?.[1];
    assert.equal(gap, type === 'bar' ? undefined : '0', `${type}: the gap between the axis and its names`);
  }
}

// Long names under a crowded chart are drawn shortened: Keynote draws an upright name in full, over the text below. The workbook keeps them whole,
// and so does an import, also after an edit in PowerPoint, which fills the cache from the workbook again.
{
  const chart = names => ({type: 'column', data: {columns: ['Month', ...['Parcels processed', 'On-time deliveries', 'Returns handled', 'Damaged items', 'Manual escalations'].map(name => `${name} (thousands)`)], rows: names.map((name, i) => [name, 60 + i, 70 - i, 80, 90, 100])}});
  const months = Array.from({length: 12}, (_, i) => `Month ${i + 1}: northern distribution region & its partners`), alike = Array.from({length: 12}, (_, i) => `Regional distribution category name number ${i + 1}`);
  const deck = {name: 'long', slides: [months, alike].map(names => ({title: 'Parcels', layout: 'chart-beside', blocks: [{chart: chart(names)}, {text: 'Notes'}]}))};
  const bytes = await toPptx(deck), files = unzipSync(bytes), back = await fromPptx(bytes);
  for (const [index, names] of [months, alike].entries()) {
    const part = `ppt/charts/chart${index + 1}.xml`, xml = strFromU8(files[part]), cached = [...xml.match(/<c:cat>[\s\S]*?<\/c:cat>/)[0].matchAll(/<c:v>([^<]*)</g)].map(match => match[1]);
    assert.equal(cached.length, 12);
    assert.ok(cached.every(name => name.length < 30 && (index ? name.startsWith('…') : name.endsWith('…'))), `shortened names: ${cached[0]}`);
    assert.equal(new Set(cached).size, 12, 'every name differs');
    const chartOf = imported => imported.slides[index].chart ?? imported.slides[index].blocks.find(block => block.chart).chart;
    assert.deepEqual(chartOf(back).data.rows.map(row => row[0]), names, 'the import has the whole names');
    const book = unzipSync(Object.entries(files).filter(([name]) => name.endsWith('.xlsx'))[index][1]);
    assert.ok(Object.values(book).some(bytes => strFromU8(bytes).includes(names[11].replace('&', '&amp;'))), 'so has the workbook');
    let point = 0;
    const edited = {...files, [part]: strToU8(xml.replace(/<c:cat>[\s\S]*?<\/c:cat>/g, cat => (point = 0, cat.replace(/<c:v>[^<]*</g, () => `<c:v>${names[point++].replace('&', '&amp;')}<`))))};
    assert.deepEqual(chartOf(await fromPptx(zipSync(edited))).data.rows.map(row => row[0]), names, 'and an import after an edit');
  }
}

// opf#1558: PowerPoint draws a run with a baseline offset at two thirds of its written size (measured at 30%, 50%, -25% and -28.6%), and shifts
// it by that share of the written size. So the run is written at the size of the text around it, and the preview's shift of that size.
{
  const text = [{text: 'Area in m'}, {text: '2', superscript: true}, {text: ' and H'}, {text: '2', subscript: true}, {text: 'O levels'}];
  const xml = await parts({name: 'script', slides: [{title: 'Units', blocks: [{text}]}, {title: 'Units', table: {columns: ['Unit', 'Value'], rows: [[text, 'one']]}}]});
  for (const slide of [1, 2]) {
    const runs = [...xml[`ppt/slides/slide${slide}.xml`].matchAll(/<a:r><a:rPr\b([^>]*)>[\s\S]*?<a:t>([^<]*)<\/a:t>/g)].map(([, properties, value]) => ({value, sz: +properties.match(/\ssz="(\d+)"/)?.[1], baseline: +(properties.match(/\sbaseline="([^"]*)"/)?.[1] ?? 0)}));
    const body = runs.find(run => run.value === 'Area in m').sz, [raised, lowered] = runs.filter(run => run.baseline);
    assert.deepEqual([raised.value, raised.sz, raised.baseline], ['2', body, 35000], `slide ${slide}: superscript`);
    assert.deepEqual([lowered.value, lowered.sz, lowered.baseline], ['2', body, -20000], `slide ${slide}: subscript`);
  }
}
console.log('Native export faults: English lines in a right-to-left deck, a side legend of five names, plots below zero, and raised and lowered text.');
