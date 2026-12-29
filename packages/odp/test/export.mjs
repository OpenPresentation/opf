// toOdp: OPF decks to OpenDocument presentations. The XML of a small deck covers each mapping, and every deck saved here opens again with fromOdp.
import assert from 'node:assert/strict';
import { parseXml } from '@rgrove/parse-xml';
import { gallery } from '@openpresentation/gallery';
import { validate } from '@openpresentation/opf';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import { strFromU8, unzipSync } from 'fflate';
import { fromOdp, OPFOdpError, toOdp } from '../src/index.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const catalogs = [gallery];

async function save(deck, options = {}) {
  const diagnostics = [];
  const fonts = await loadFonts({ pack: 'office', scripts: 'auto', presentation: deck, catalogs });
  const bytes = await toOdp(deck, { fonts, catalogs, onDiagnostic: (item) => diagnostics.push(item), ...options });
  const files = unzipSync(bytes);
  const xml = (name) => strFromU8(files[name]);
  for (const name of Object.keys(files)) if (name.endsWith('.xml')) parseXml(xml(name));
  return { bytes, files, xml, content: xml('content.xml'), codes: diagnostics.map((item) => item.code), diagnostics };
}
const count = (text, pattern) => (text.match(pattern) ?? []).length;

// The package: mimetype first and stored, every part in the manifest, and the same bytes each time.
const text = {
  name: 'Text & more',
  slides: [
    { title: 'Growth <beats> plan', subtitle: 'Second line', notes: 'Say hello.\nThen pause.' },
    {
      id: 'facts',
      title: 'Facts',
      blocks: [
        { list: ['First', 'Second', { text: 'Nested', level: 1 }, [{ text: 'Bold', bold: true }, ' and ', { text: 'linked', link: 'https://example.com/a?b=1&c=2' }]] },
        { table: { columns: ['Item', 'Value'], rows: [['Alpha', 1], ['Beta', 2]] } },
      ],
    },
    { title: 'Picture', image: { src: PNG, alt: 'A dot' }, hidden: true },
  ],
};
const first = await save(text);
assert.equal(strFromU8(first.bytes.slice(30, 38)), 'mimetype');
assert.equal(first.bytes[8] | (first.bytes[9] << 8), 0, 'the mimetype is stored, not compressed');
assert.equal(first.xml('mimetype'), 'application/vnd.oasis.opendocument.presentation');
const manifest = first.xml('META-INF/manifest.xml');
for (const name of Object.keys(first.files)) if (name !== 'mimetype' && !name.startsWith('META-INF/')) assert.ok(manifest.includes(`full-path="${name}"`), `${name} is in the manifest`);
assert.deepEqual((await save(text)).bytes, first.bytes, 'the same deck gives the same bytes');

assert.equal(count(first.content, /<draw:page /g), 3);
assert.equal(count(first.content, /presentation:class="title"/g), 3, 'each slide has its title');
// LibreOffice takes a title for one only when its style is of the presentation family.
assert.equal(count(first.content, /<draw:frame presentation:style-name="pr\d+"[^>]*presentation:class="title"/g), 3);
assert.match(first.content, /<style:style style:name="pr1" style:family="presentation">/);
assert.match(first.content, /Growth &lt;beats&gt; plan/);
assert.match(first.content, /<table:table[ >]/);
assert.match(first.content, /<text:list[ >]/);
assert.match(first.content, /xlink:href="https:\/\/example\.com\/a\?b=1&amp;c=2"/);
assert.match(first.content, /presentation:visibility="hidden"/);
assert.match(first.content, /<svg:title>A dot<\/svg:title>/);
assert.match(first.content, /Say hello\./);

const again = await fromOdp(first.bytes);
assert.equal(validate(again, { only: ['format'], catalogs }).valid, true);
const said = JSON.stringify(again);
for (const word of ['Growth <beats> plan', 'Second line', 'Nested', 'Alpha', 'A dot', 'https://example.com/a?b=1&c=2']) assert.ok(said.includes(word), `${word} comes back`);
assert.equal(again.slides[2].hidden, true);
assert.match(JSON.stringify(again.slides[0].notes), /Say hello\./);

// Charts: the common kinds are charts with their data, the others are shapes, and both say what they are.
const data = { columns: ['Region', 'Plan', 'Actual'], rows: [['North', 10, 12], ['South', 8, 7.5], ['West', 6, 9]] };
const kinds = ['column', 'bar', 'line', 'area', 'pie', 'funnel'];
const charts = await save({ name: 'Charts', slides: kinds.map((type) => ({ title: type, chart: { type, data } })) });
const objects = Object.keys(charts.files).filter((name) => /^Object \d+\/content\.xml$/.test(name));
assert.equal(objects.length, 5);
for (const [index, kind] of ['chart:bar', 'chart:bar', 'chart:line', 'chart:area', 'chart:circle'].entries()) assert.ok(charts.xml(objects[index]).includes(`chart:class="${kind}"`), `${kinds[index]} is ${kind}`);
assert.match(charts.xml(objects[0]), /office:value="7\.5"/);
assert.deepEqual(charts.diagnostics.filter((item) => item.code === 'chart-drawn-as-shapes').map((item) => item.path.split('.').slice(0, 2).join('.')), ['slides.5']);
const back = await fromOdp(charts.bytes);
assert.deepEqual(back.slides.slice(0, 4).map((slide) => slide.blocks.find((block) => block.type === 'chart')?.chart.type), ['column', 'bar', 'line', 'area']);
assert.deepEqual(back.slides[0].blocks.find((block) => block.type === 'chart').chart.data.rows, data.rows);
const drawn = await save({ name: 'Shapes', slides: [{ title: 'One', chart: { type: 'column', data } }] }, { chartMode: 'shapes' });
assert.equal(Object.keys(drawn.files).some((name) => name.startsWith('Object ')), false);
assert.match(drawn.content, /<draw:g[ >]/);

// Transitions, times and clips.
const mp4 = minimalMp4();
const show = {
  name: 'Playback',
  slides: [
    { title: 'Timed', design: { advance: { on: 'time', after: 4 } } },
    { title: 'Fade', design: { transition: { type: 'fade', duration: 0.8 } } },
    { title: 'Push', design: { transition: 'push' } },
    { title: 'Wipe', design: { transition: 'wipe' } },
    { title: 'Cover', design: { transition: 'cover' } },
    { title: 'Clip', video: { src: 'https://example.com/clip.mp4', alt: 'A clip', play: 'auto' } },
  ],
};
const asked = [];
const played = await save(show, { clipResolver: (src) => { asked.push(src); return mp4; } });
assert.deepEqual(asked, ['https://example.com/clip.mp4']);
assert.match(played.content, /presentation:transition-type="automatic" presentation:duration="PT4S"/);
for (const type of ['fade', 'pushWipe', 'barWipe', 'slideWipe']) assert.ok(played.content.includes(`smil:type="${type}"`), type);
assert.match(played.content, /smil:dur="0\.8s"/);
assert.match(played.content, /<draw:plugin xlink:href="Media\/clip1\.mp4"/);
assert.match(played.content, /anim:command="play"/);
assert.deepEqual(played.files['Media/clip1.mp4'], mp4);
const replay = await fromOdp(played.bytes);
assert.equal(replay.slides[0].design.advance.after, 4);
assert.deepEqual(replay.slides[1].design.transition, { type: 'fade', duration: 0.8 });
assert.deepEqual(replay.slides.slice(2, 5).map((slide) => slide.design.transition?.type ?? slide.design.transition), ['push', 'wipe', 'cover']);
const unread = await save(show, { clipResolver: () => new Uint8Array(32) });
assert.equal(unread.codes.filter((code) => code === 'clip-not-embedded').length, 1);
assert.equal(unread.content.includes('draw:plugin'), false, 'without the bytes the slide shows the picture');

// A cropped surface picture is a drawing inside the slide's drawing, saved as a moved group: LibreOffice 26.8 leaves a picture inside two clips out of a PDF.
const cropped = await save({ slides: [{ title: 'Views', blocks: [{ text: 'Cover', surface: { image: { src: PNG, fit: 'cover', focus: { x: 0.2, y: 0.8 } } } }, { text: 'Plain' }] }] });
const drawing = strFromU8(cropped.files[Object.keys(cropped.files).find((name) => name.endsWith('.svg') && strFromU8(cropped.files[name]).includes('clip-path'))]);
assert.equal(count(drawing, /<svg\b/g), 1);
assert.match(drawing, /<g transform="translate\([\d.]+ [\d.]+\)"><g><image/);
assert.equal(count(drawing, /<g clip-path/g), 1);

// Refusals.
const fonts = await loadFonts({ pack: 'office', presentation: text, catalogs });
await assert.rejects(toOdp({ slides: 'none' }, { fonts, catalogs }), (error) => error instanceof OPFOdpError && error.code === 'invalid-opf');
await assert.rejects(toOdp(text, { fonts, catalogs, chartMode: 'other' }), (error) => error.code === 'invalid-options');

// Text drawn in a stand-in keeps the name of the font the deck asks for, in slides and in charts.
{
  const { files, codes } = await save({ name: 'Fonts', design: { fontScheme: { heading: 'Aptos', body: 'Aptos' } }, slides: [{ title: 'Named', blocks: [{ list: ['One', 'Two'] }, { chart: { type: 'column', data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 4], ['Q2', 6]] } } }] }] });
  const all = Object.keys(files).filter((name) => name.endsWith('.xml')).map((name) => strFromU8(files[name])).join('');
  assert.match(all, /fo:font-family="[^"]*Aptos/, codes.join());
  assert.doesNotMatch(all, /Intos/, 'the stand-in is not named');
}

// Charts open as they were saved: their legend, axis names, target lines, ranges, colors and number formats are the chart's own again.
{
  const quarters = [['Q1', 12, 0.31], ['Q2', 18, 0.35], ['Q3', 24, 0.3]], money = { name: 'Revenue', format: '$0.0' }, share = { name: 'Margin', format: '0%' };
  const { bytes } = await save({ name: 'Charts', slides: [
    { title: 'Mix', chart: { type: 'combo', series: [{ name: 'Margin', draw: 'line', axis: 'secondary' }], axes: { category: { title: 'Quarter' }, value: { title: 'Revenue ($M)' }, secondary: { title: 'Margin' } }, data: { columns: ['Quarter', money, share], rows: quarters } } },
    { title: 'Target', chart: { type: 'column', referenceLines: [{ value: 20, label: 'Target 20' }], colors: ['#C0392B'], data: { columns: ['Quarter', 'Revenue'], rows: quarters.map(([name, value]) => [name, value]) } } },
    { title: 'Bars', chart: { type: 'bar', referenceLines: [{ value: 15, label: 'Goal 15' }], data: { columns: ['Quarter', 'Revenue'], rows: quarters.map(([name, value]) => [name, value]) } } },
    { title: 'Ranges', chart: { type: 'column', bands: [{ to: 10, label: 'Low' }, { to: 30, label: 'High' }], data: { columns: ['Quarter', 'Revenue'], rows: quarters.map(([name, value]) => [name, value]) } } },
    { title: 'Legend', chart: { type: 'column', legend: 'bottom', colors: ['#112233', '#445566'], data: { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 1, 2], ['Q2', 3, 4]] } } },
    { title: 'Lines', chart: { type: 'line', data: { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 1, 12], ['Q2', 3, 14]] } } },
    { title: 'Share', chart: { type: 'pie', legend: 'right', data: { columns: ['Region', 'Share'], rows: [['North', 60], ['South', 40]] } } },
    { title: 'Highlight', chart: { type: 'column', highlight: { categories: ['Q2'], color: '#AA0000', mutedColor: '#BBBBBB' }, data: { columns: ['Quarter', 'Revenue'], rows: quarters.map(([name, value]) => [name, value]) } } },
  ] });
  const back = await fromOdp(bytes), charts = back.slides.map((slide) => slide.blocks.find((block) => block.type === 'chart').chart);
  assert.equal(validate(back, { catalogs }).valid, true);
  back.slides.forEach((slide, i) => assert.equal(slide.shapes, undefined, `slide ${i + 1} has no loose pieces`));
  const [mix, target, bars, ranges, legend, lines, pie, highlight] = charts;
  assert.equal(mix.type, 'combo');
  assert.deepEqual(mix.series, [{ name: 'Margin', draw: 'line', axis: 'secondary' }]);
  assert.deepEqual(mix.axes, { category: { title: 'Quarter' }, value: { title: 'Revenue ($M)' }, secondary: { title: 'Margin' } });
  assert.deepEqual(mix.data.columns.slice(1), [money, share]);
  assert.equal(mix.legend, undefined, 'OPF places the legend');
  assert.deepEqual(target.colors, ['#C0392B']);
  assert.equal(target.referenceLines.length, 1);
  assert.equal(target.referenceLines[0].value, 20);
  assert.equal(bars.referenceLines[0].value, 15);
  assert.deepEqual(ranges.bands, [{ to: 10, label: 'Low' }, { to: 30, label: 'High' }]);
  assert.equal(legend.legend, 'bottom');
  assert.deepEqual(legend.colors, ['#112233', '#445566']);
  assert.equal(lines.legend, undefined);
  assert.equal(pie.legend, 'right');
  assert.deepEqual(highlight.highlight, { categories: ['Q2'], color: '#AA0000', mutedColor: '#BBBBBB' });
}

// A slide's text stays beside its drawing, and every label of a diagram at its own height.
{
  const { bytes } = await save({ name: 'Drawings', slides: [
    { title: 'Client', blocks: [{ list: ['One call', 'One answer'] }, { diagram: 'sequenceDiagram\n  participant Client\n  participant API\n  Client->>API: Ask\n  API-->>Client: Answer' }] },
    { title: 'Rollout', diagram: 'timeline\n  section Pilot\n    Q1 : One team\n  section Scale\n    Q2 : All teams' },
  ] });
  const back = await fromOdp(bytes), [client, rollout] = back.slides;
  assert.equal(client.blocks.filter((block) => block.type === 'list').length, 1);
  assert.match(client.layout, /^custom:arrangement-/, 'the list keeps its place');
  const heights = ['Pilot', 'Q1', 'One team'].map((words) => rollout.shapes.find((shape) => JSON.stringify(shape.text ?? '').includes(`"${words}"`))?.y);
  assert.ok(heights[0] < heights[1] && heights[1] < heights[2], `labels stand on lines of their own: ${heights}`);
}

/** An MP4 header that names one video track of six seconds; toOdp reads no more of it. */
function minimalMp4() {
  const box = (type, ...parts) => {
    const size = 8 + parts.reduce((sum, part) => sum + part.length, 0);
    return [size >>> 24, (size >>> 16) & 255, (size >>> 8) & 255, size & 255, ...Buffer.from(type), ...parts.flat()];
  };
  const u32 = (value) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
  return Uint8Array.from([
    ...box('ftyp', [...Buffer.from('isom')], u32(512), [...Buffer.from('isommp42')]),
    ...box('moov', box('mvhd', u32(0), u32(0), u32(0), u32(1000), u32(6000), Array(80).fill(0)), box('trak', box('tkhd', Array(40).fill(0), u32(65536), Array(32).fill(0), u32(640 * 65536), u32(360 * 65536)))),
    ...box('mdat', [0, 0, 0, 0]),
  ]);
}

// Hebrew and Arabic: the marks the renderer draws a line with (an embedding, or an isolate for each piece of a mixed line, opf#922) become the
// paragraph's writing direction and never reach the text; a direction mark the deck wrote itself stays.
for (const [language, title, item, phrase] of [
  ['he-IL', 'ירידה של -3.5% או +16% בשנה.', 'טווח 5 - 10 ימים, 20-30 איש', 'הצוות עבר ל-PowerPoint ב-2026.'],
  ['ar-SA', 'انخفاض -3.5% أو +16% هذا العام.', 'من 5 - 10 أيام، 20-30 شخصا', 'انتقل الفريق إلى PowerPoint في 2026.'],
]) {
  const saved = await save({ name: language, language, slides: [{ title, blocks: [{ list: [item, phrase, [{ text: item, bold: true }, ` ${title}`]] }, { table: { columns: [phrase, title], rows: [[item, '+16%']] } }] }, { title: phrase, text: `${item}\u200e!` }] });
  const plain = saved.content.replace(/<text:s\/>/g, ' ').replace(/<text:line-break\/>/g, ' ').replace(/<[^>]*>/g, '');
  for (const words of [title, item, phrase]) assert.ok(plain.includes(words), `${language}: "${words}" is written as authored`);
  assert.doesNotMatch(plain, /[\u202a-\u202e\u2066-\u2069]/, `${language}: no mark of the drawing is left in the text`);
  assert.ok(plain.includes(`${item}\u200e!`), `${language}: a mark of the deck itself stays`);
  assert.match(saved.content, /style:writing-mode="rl-tb"/, `${language}: the paragraphs run right to left`);
  const back = await fromOdp(saved.bytes);
  assert.ok(JSON.stringify(back.presentation ?? back).includes(phrase), `${language}: the text opens again`);
}

// opf#509: an equation is a drawn shape with its words as description, and every outline is closed (LibreOffice fills only closed ones).
{
  const saved = await save({ name: 'Math', slides: [{ title: 'Alone', math: '\\frac{1}{c}' }, { title: 'In a line', text: ['At a loss of ', { math: 'c = 0.02' }, ' a month.'] }] });
  const paths = [...saved.content.matchAll(/<draw:path\b[^>]*\bsvg:d="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(paths.length >= 2, 'both equations are drawn');
  for (const d of paths) assert.equal(count(d, /M/gi), count(d, /Z/gi), 'every outline is closed');
  const plain = saved.content.replace(/<text:s\/>/g, ' ').replace(/<[^>]*>/g, '');
  assert.ok(plain.includes('At a loss of') && plain.includes('a month.'), 'the words around it stay words');
  assert.doesNotMatch(saved.content, /[\ufffc\u{108000}-\u{10fffd}]/u);
  assert.match(saved.content, /1\/c/, 'an equation has its words for a screen reader');
}

console.log('odp-export: ok');
