// OPF 0.40 (opf#1958): a timeline with a look is written as native, editable shapes in one group and reads back as it was, with and without
// the stored source; a gantt bar moved or resized in PowerPoint comes back as a new start and duration.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {fromPptx, toPptx} from '../dist/index.js';
import {packageIntegrity} from './helpers/package-integrity.mjs';

const options = {catalogs: [gallery, galleryIconSets()], seed: 1958, timestamp: '2026-12-28T00:00:00Z', zipDate: '2026-12-28T00:00:00Z'};
const events = (each = () => ({})) => [['Jan', 'Design'], ['Mar', 'Build'], ['May', 'Pilot'], ['Jul', 'Launch']].map(([when, what], index) => ({when, what, description: `Step ${index + 1} is done`, ...each(index)}));
const phase = index => index < 2 ? 'Prepare' : 'Grow';
const plan = [{what: 'Research', start: 1, duration: 2}, {what: 'Design', duration: 3}, {what: 'Build', start: 3, duration: 4}];
const deck = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Timeline options', language: 'en-US', slides: [
  {title: 'Stems', timeline: {style: 'stems', bleed: true, events: events()}},
  {title: 'Badges', timeline: {marker: 'badge', name: 'Launch', description: 'All regions', events: events(index => ({icon: 'lucide:rocket', ...(index === 3 ? {color: 'accent2'} : {})}))}},
  {title: 'Phases', timeline: events(index => ({phase: phase(index)}))},
  {title: 'Rings', timeline: {marker: 'ring', events: events(index => ({status: ['done', 'current', 'planned', 'planned'][index]}))}},
  {title: 'Bars', timeline: {columns: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], events: plan}},
  {title: 'Plan', timeline: {style: 'gantt', columns: ['Jan', 'Feb', 'Mar', 'Apr'], events: events(index => ({start: index + 1, phase: phase(index), icon: 'lucide:users'}))}},
]};
const findings = [];
const bytes = new Uint8Array(await toPptx(deck, {...options, onDiagnostic: finding => findings.push(finding.code)}));
assert.deepEqual(findings, []);
await packageIntegrity(bytes);
const parts = unzipSync(bytes), slide = number => strFromU8(parts[`ppt/slides/slide${number}.xml`]);
for (const [index, words] of [[1, ['Design', 'Launch']], [3, ['Prepare', 'Grow']], [5, ['Research', 'Jun']]]) for (const word of words) assert.ok(slide(index).includes(`<a:t>${word}</a:t>`), `slide ${index}: ${word} is a text`);
assert.match(slide(3), /prst="roundRect"/);

const timelines = async (file, extra = {}) => (await fromPptx(file, {...options, ...extra})).slides.map(entry => entry.timeline ?? entry.blocks?.[0]?.timeline);
assert.deepEqual(await timelines(bytes), deck.slides.map(entry => entry.timeline));
const native = new Uint8Array(await toPptx(deck, {...options, provenance: 'references-only'}));
assert.deepEqual(await timelines(native), deck.slides.map(entry => entry.timeline), 'the shapes alone give the timeline back');

// Words styled inside an event's text keep their style in every look, and read back.
const words = [{text: 'Pilot', bold: true}, ' in ', {text: 'two', color: 'accent3'}, ' regions'], fonts = await loadFonts();
const styledWords = {...deck, design: {fontScheme: 'roboto'}, slides: ['stems', 'gantt', 'line'].map(style => ({title: `Styled ${style}`, timeline: {style, ...(style === 'line' ? {marker: 'badge'} : {}), events: [{when: 'Jan', what: words, description: words, color: 'accent2'}, {when: 'Mar', what: 'Launch'}]}}))};
const styledFile = new Uint8Array(await toPptx(styledWords, {...options, fonts}));
await packageIntegrity(styledFile);
for (const number of [1, 2, 3]) assert.match(strFromU8(unzipSync(styledFile)[`ppt/slides/slide${number}.xml`]), /<a:rPr[^>]* b="1"[^>]*>(?:(?!<\/a:rPr>)[\s\S])*<\/a:rPr><a:t>Pilot/);
assert.deepEqual(await timelines(styledFile, {fonts}), styledWords.slides.map(entry => entry.timeline));

// design.timeline, the look of every timeline of a deck or a slide, comes back as it was stated.
const styled = {...deck, design: {timeline: {marker: 'badge'}}, slides: [{title: 'Deck look', timeline: events()}, {title: 'Slide look', design: {timeline: {style: 'stems', bleed: true}}, timeline: events()}]};
const restored = await fromPptx(new Uint8Array(await toPptx(styled, options)), options);
assert.deepEqual([restored.design.timeline, ...restored.slides.map(entry => entry.design?.timeline)], [{marker: 'badge'}, undefined, {style: 'stems', bleed: true}]);

// The bar of Research moves one column to the right, and the bar of Build is cut from four columns to two.
const entries = unzipSync(native), path = 'ppt/slides/slide5.xml', xml = strFromU8(entries[path]);
const bars = [...xml.matchAll(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?prst="roundRect"[\s\S]*?<\/p:sp>/g)].map(match => match[0]);
assert.equal(bars.length, 3);
const frame = shape => { const [, x, y] = /<a:off x="(-?\d+)" y="(-?\d+)"/.exec(shape).map(Number), [, cx, cy] = /<a:ext cx="(\d+)" cy="(\d+)"/.exec(shape).map(Number); return {x, y, cx, cy}; };
const [research, , build] = bars.map(frame), unit = (build.x - research.x) / 2;
const moved = xml.replace(bars[0], bars[0].replace(`<a:off x="${research.x}"`, `<a:off x="${Math.round(research.x + unit)}"`)).replace(bars[2], bars[2].replace(`<a:ext cx="${build.cx}"`, `<a:ext cx="${Math.round(build.cx - 2 * unit)}"`));
assert.notEqual(moved, xml);
const edited = (await timelines(zipSync({...entries, [path]: strToU8(moved)})))[4];
assert.deepEqual(edited.events, [{what: 'Research', start: 2, duration: 2}, {what: 'Design', duration: 3, start: 3}, {what: 'Build', start: 3, duration: 2}]);
assert.deepEqual(edited.columns, deck.slides[4].timeline.columns);
console.log('Timeline options passed: native shapes, both imports, and a bar moved in PowerPoint.');
