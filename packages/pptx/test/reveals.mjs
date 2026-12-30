import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';

// opf#250: `reveal` as PowerPoint's own click animations, and back.
const chart = type => ({type, alt: 'Sales', data: {columns: ['Quarter', 'North', 'South'], rows: [['Q1', 1, 2], ['Q2', 3, 4]]}});
const deck = {name: 'Reveals', slides: [
  {title: 'Points', list: ['One', {text: 'Under one', level: 1}, 'Two'], reveal: 'items'},
  {title: 'Blocks', blocks: [{text: 'Last', reveal: {step: 2, effect: 'wipe'}}, {text: 'First', reveal: {step: 1, effect: 'appear'}}, {text: 'With the last', reveal: {step: 2}}, {text: 'Always'}]},
  {title: 'Series', chart: chart('column'), reveal: 'series'},
  {title: 'Slices', chart: chart('pie'), reveal: 'categories'},
  {title: 'Timed', bullets: ['a', 'b', 'c'], reveal: {by: 'items', effect: 'wipe'}, design: {advance: {on: 'time', after: 8}}},
  {title: 'Card', blocks: [{surface: 'card', blocks: [{text: 'In'}, {text: 'side'}], reveal: {step: 1}}, {text: 'x'}]},
  {title: 'Plain', list: ['One']},
]};
const write = async (document, options) => new Uint8Array(await toPptx(document, options));
const part = index => `ppt/slides/slide${index + 1}.xml`;
/** The clicks of a slide: for each the names of what arrives, a chart's part after a `#`. */
const clicksOf = (parts, index) => {
  const xml = strFromU8(parts[part(index)]), timing = /<p:timing>.*<\/p:timing>/s.exec(xml)?.[0];
  const names = new Map([...xml.matchAll(/<p:cNvPr\b[^>]*?\bid="(\d+)"[^>]*?\bname="([^"]*)"/g)].map(match => [match[1], match[2].replace(/^OPF /, '').replace(/slides\.\d+\./, '')]));
  if (!timing) return [];
  return timing.split('nodeType="clickEffect"').slice(1).map(click => [...new Set([...click.matchAll(/<p:spTgt spid="(\d+)"\/?>(?:<p:graphicEl><a:chart ([^>]*)\/>)?/g)].map(([, id, chart]) => {
    assert.ok(names.has(id), `the click names object ${id} of the slide`);
    const place = chart && Object.fromEntries([...chart.matchAll(/(\w+)="([^"]*)"/g)].map(match => [match[1], match[2]]));
    return names.get(id) + (place ? `#${place.seriesIdx},${place.categoryIdx}` : '');
  }))]);
};
const bytes = await write(deck), parts = unzipSync(bytes);
assert.deepEqual(clicksOf(parts, 0).map(click => click.length), [2, 1], 'a point comes with the points under it');
const words = clicksOf(parts, 1).map(click => click.filter(name => name.startsWith('text ')).map(name => /blocks\.\d+/.exec(name)[0]));
assert.deepEqual(words, [['blocks.1'], ['blocks.0', 'blocks.2']]);
assert.ok(clicksOf(parts, 1)[0].some(name => /badge 1$/.test(name)), 'the number drawn beside a block comes with it');
assert.equal(clicksOf(parts, 2).length, 2);
assert.match(clicksOf(parts, 2)[1].join(), /#1,/);
assert.ok(clicksOf(parts, 3).length === 2);
assert.equal(clicksOf(parts, 5).length, 1);
assert.ok(clicksOf(parts, 5)[0].length >= 3, 'the card, its frame included, comes at once');
assert.deepEqual(clicksOf(parts, 6), []);
// A slide that moves on by itself: no click, each step after its share of the time.
const timed = strFromU8(parts[part(4)]);
assert.doesNotMatch(timed, /nodeType="clickEffect"/);
assert.match(timed, /delay="2000"/);
assert.match(timed, /filter="wipe\(left\)"/);

// Back: the same reveals, from the file's OPF data.
const reveals = document => document.slides.map(slide => [slide.reveal, (slide.blocks ?? []).map(block => block.reveal)]);
const issues = [], onDiagnostic = issue => issues.push(issue);
assert.deepEqual(reveals(await fromPptx(bytes, {onDiagnostic})), reveals(deck));
assert.deepEqual(issues, []);
// From a file that carries no OPF data, out of the animations alone.
const foreign = await fromPptx(await write(deck, {provenance: false}));
assert.equal(foreign.slides[0].reveal, 'items');
assert.equal(foreign.slides[2].reveal, 'series');
assert.equal(foreign.slides[3].reveal, 'categories');
assert.equal(foreign.slides[6].reveal, undefined);

// Changed in PowerPoint: an effect OPF does not have becomes the nearest one and says so; animations taken away take `reveal` with them.
const edit = change => { const all = {...parts}; change(all); return zipSync(all); };
const swap = (all, index, from, to) => { const xml = strFromU8(all[part(index)]), next = xml.replace(from, to); assert.notEqual(next, xml); all[part(index)] = strToU8(next); };
const changed = await fromPptx(edit(all => { swap(all, 0, /presetID="10"/g, 'presetID="2"'); swap(all, 2, /<p:timing>.*<\/p:timing>/s, ''); }), {onDiagnostic});
assert.deepEqual(issues.map(issue => issue.code), ['animation-adapted']);
assert.equal(changed.slides[2].reveal, undefined);
assert.ok(changed.slides[0].reveal, 'the points still come one at a time');
// PowerPoint animates only the outermost objects. A chart that comes whole takes its brackets with it, in their group; one that comes in parts
// stands on the slide itself, beside them.
const bracketed = extra => ({chart: {...chart('column'), comparisons: [{from: 'Q1', to: 'Q2', series: 'North'}]}, ...extra});
const grouped = {name: 'Groups', slides: [{title: 'Whole', blocks: [{text: 'One'}, bracketed()], reveal: 'blocks'}, {title: 'Parts', blocks: [{text: 'One'}, bracketed({reveal: 'series'})]}]};
const groupedBytes = await write(grouped), groupedParts = unzipSync(groupedBytes);
assert.deepEqual(clicksOf(groupedParts, 0), [['text blocks.0.text line 0'], ['chart 1 group']]);
assert.deepEqual(clicksOf(groupedParts, 1), [['chart 2#0,-3', 'chart 2 comparison 1 bracket', 'chart 2 comparison 1 label'], ['chart 2#1,-3']], 'the bracket comes with the series it compares');
assert.equal(strFromU8(groupedParts[part(1)]).includes('<p:grpSp>'), false);
assert.deepEqual((await fromPptx(groupedBytes)).slides.map(({blocks, reveal}) => ({blocks, reveal})), grouped.slides.map(({blocks, reveal}) => ({blocks, reveal})));
// What a chart shows beside its bars or slices waits for them: a bracket, the list of values, the value in the hole, a callout. No number of a
// part is there before its click, in the preview and in the file.
{
  const {toSvg} = await import('@openpresentation/opf-render'), rows = [['North', 45], ['South', 30], ['West', 25]];
  const share = {type: 'doughnut', alt: 'Share', data: {columns: ['Region', 'Share'], rows}}, sales = extra => ({...chart('column'), ...extra});
  const callout = (own, shape) => ({blocks: [{id: 'sales', chart: sales()}], shapes: [{text: 'Best', shape: 'rectangle', ...shape, at: {block: 'sales', edge: 'end', offset: 10, widthPx: 90, heightPx: 30, ...own}}]});
  const cases = [
    ['bracket on the second series', {chart: sales({comparisons: [{from: 'Q1', to: 'Q2', series: 'South'}]}), reveal: 'series'}, 2, /comparison/, [2]],
    ['bracket by category', {chart: sales({comparisons: [{from: 'Q2', to: 'Q1'}]}), reveal: 'categories'}, 2, /comparison/, [2]],
    ["bracket on a stack's total", {chart: {...sales({comparisons: [{from: 'Q1', to: 'Q2'}]}), type: 'stacked-column'}, reveal: 'series'}, 2, /comparison/, [2]],
    ['list of values', {chart: share, reveal: 'categories'}, 3, /list-value/, [1, 2, 3]],
    ['value in the hole', {title: 'South holds 30%', chart: share, reveal: 'categories'}, 3, /hole-value/, [2]],
    ['callout by series', {...callout({point: 'Q1', series: 'South'}), reveal: 'series'}, 2, /shape /, [2]],
    ['callout by category', {...callout({point: 'Q2', series: 'North'}), reveal: 'categories'}, 2, /shape /, [2]],
    ['callout on the chart itself', {...callout({}), reveal: 'series'}, 2, /shape /, []],
  ];
  for (const [title, slide, count, name, at] of cases) {
    const document = {name: 'Beside', slides: [{title, ...slide}]}, file = unzipSync(await write(document)), clicks = clicksOf(file, 0);
    assert.equal(clicks.length, count, title);
    assert.deepEqual(clicks.flatMap((click, index) => click.some(entry => name.test(entry)) ? [index + 1] : []), at, `${title}: in the file`);
    const svg = toSvg(document, {reveals: true, trace: true})[0], shown = strFromU8(file[part(0)]).match(name);
    assert.ok(shown, `${title}: is drawn`);
    if (at.length === 0) continue;
    const mark = {comparison: /data-opf-path="slides\.0\.chart\.comparisons\.0"/, 'shape ': /data-opf-path="slides\.0\.shapes\.0/}[shown[0]];
    const steps = svg.split(/(?=<g [^<>]*data-opf-reveal=")/).slice(1).flatMap(piece => !mark || mark.test(piece) ? [Number(/data-opf-reveal="(\d+)"/.exec(piece)[1])] : []);
    assert.deepEqual([...new Set(steps)].sort(), at.length === 1 && !mark ? [1, 2, 3] : at, `${title}: in the preview`);
    // Before the first click no value of the data is on the slide.
    const start = svg.split(/<g [^<>]*data-opf-reveal="/)[0];
    if (share === slide.chart) for (const [, value] of rows) assert.doesNotMatch(start.replace(/<title>[\s\S]*?<\/title>|aria-label="[^"]*"/g, '').replace(/South holds 30%/g, ''), new RegExp(`>${value}%?<`), title);
    const back = (await fromPptx(zipSync(file))).slides[0];
    assert.deepEqual(back.reveal, slide.reveal, `${title}: read back`);
  }
}
// A diagram drawn from a list: every shape comes with its entry, in the preview and in the file.
{
  const {gallery} = await import('@openpresentation/gallery'), {toSvg} = await import('@openpresentation/opf-render');
  const words = ['Plan', 'Build', 'Test', 'Ship'], options = {catalogs: [gallery]};
  for (const layout of ['stairs', 'hub', 'nested-circles', 'linked-rings', 'converging', 'honeycomb', 'path', 'funnel', 'cycle', 'chevrons']) {
    const document = {name: layout, slides: [{layout, title: 'Steps', list: words.map((text, index) => (layout === 'chevrons' ? {text, phase: index < 2 ? 'First' : 'Then'} : text)), reveal: 'items'}]};
    const shown = [...toSvg(document, {...options, reveals: true})[0].matchAll(/data-opf-reveal="(\d+)"/g)].map(match => match[1]);
    const bytes = new Uint8Array(await toPptx(document, options)), xml = strFromU8(unzipSync(bytes)['ppt/slides/slide1.xml']);
    const count = pattern => (xml.match(pattern) ?? []).length;
    assert.deepEqual([...new Set(shown)].sort(), ['1', '2', '3', '4'], layout);
    assert.equal(count(/nodeType="clickEffect"/g), 4, `${layout}: a click for each entry`);
    assert.equal(count(/presetClass="entr"/g), shown.length, `${layout}: the file shows what the preview shows`);
    assert.equal((await fromPptx(bytes)).slides[0].reveal, 'items', layout);
  }
}
// opf#1958: a timeline in each of its looks does the same: the marker, stem, bar, icon and texts of an event come with it, and the line and
// the grid are there from the start.
{
  const {gallery} = await import('@openpresentation/gallery'), {galleryIconSets} = await import('@openpresentation/gallery/icon-sets'), {toSvg} = await import('@openpresentation/opf-render');
  const options = {catalogs: [gallery, galleryIconSets()]}, events = (each = () => ({})) => ['Plan', 'Build', 'Test', 'Ship'].map((what, index) => ({when: `Q${index + 1}`, what, ...each(index)}));
  const looks = {stems: {style: 'stems', events: events()}, badges: {marker: 'badge', events: events()}, icons: {events: events(() => ({icon: 'lucide:rocket'}))}, rings: {marker: 'ring', events: events(index => ({status: ['done', 'current', 'planned', 'planned'][index]}))},
    phases: {events: events(index => ({phase: index < 2 ? 'First' : 'Then'}))}, gantt: {columns: ['Jan', 'Feb', 'Mar', 'Apr'], events: events(index => ({start: index + 1}))}, words: {style: 'stems', events: events(() => ({description: [{text: 'Bold', bold: true}, ' words']}))}};
  for (const [look, timeline] of Object.entries(looks)) {
    const document = {name: look, slides: [{title: 'Plan', timeline, reveal: 'items'}]};
    const shown = [...toSvg(document, {...options, reveals: true})[0].matchAll(/data-opf-reveal="(\d+)"/g)].map(match => match[1]);
    const bytes = new Uint8Array(await toPptx(document, options)), xml = strFromU8(unzipSync(bytes)['ppt/slides/slide1.xml']), count = pattern => (xml.match(pattern) ?? []).length;
    assert.deepEqual([...new Set(shown)].sort(), ['1', '2', '3', '4'], look);
    assert.equal(count(/nodeType="clickEffect"/g), 4, `${look}: a click for each event`);
    assert.equal(count(/presetClass="entr"/g), shown.length, `${look}: the file shows what the preview shows`);
    const back = (await fromPptx(bytes)).slides[0];
    assert.deepEqual([back.reveal, back.timeline], ['items', timeline], look);
  }
}
console.log('reveals: PowerPoint animations and the way back');
