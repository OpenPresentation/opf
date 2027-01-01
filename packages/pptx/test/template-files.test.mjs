// opf#1950: PowerPoint templates (.potx) both ways. `toPotx` writes a deck's design as a template: its layouts with their grounds, logos and
// rules, one empty title slide, nothing of the slides. `fromPotx` reads any template: a layout OPF wrote is its record again, until someone
// changes it in PowerPoint; any other becomes an embedded layout.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {gallery} from '@openpresentation/gallery';
import {fromPotx, fromPptx, toPotx, toPptx} from '../src/index.js';

const logo = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#0F4C81"/></svg>').toString('base64')}`;
const secret = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';
const deck = {
  $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Brand', language: 'en-US',
  organization: {id: 'acme', name: 'Acme', logo: {src: logo, alt: 'Acme'}},
  design: {theme: 'studio', title: {align: 'start'}, footer: {start: {text: '{{organization.name}}'}, end: {text: '{{slide.number}}'}}},
  assets: {photo: {src: secret, alt: 'Confidential photo'}},
  slides: [{layout: 'cover', title: 'Confidential plan'}, {title: 'Hidden numbers', notes: 'Do not share', blocks: [{type: 'image', image: {src: 'asset:photo', alt: 'Confidential photo'}}]}]
};
const quiet = {catalogs: [gallery], onDiagnostic() {}};
const collect = () => { const found = []; return {found, options: {catalogs: [gallery], onDiagnostic: diagnostic => found.push(diagnostic)}}; };
const repack = (bytes, change) => { const entries = unzipSync(bytes); change({entries, read: path => strFromU8(entries[path]), write: (path, xml) => { entries[path] = strToU8(xml); }}); return zipSync(entries); };
const template = await toPotx(deck, quiet), parts = unzipSync(template), read = path => strFromU8(parts[path]);
const layoutPaths = Object.keys(parts).filter(path => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(path));
const nameOf = xml => /<p:cSld name="([^"]*)"/.exec(xml)?.[1];
const layoutNamed = name => layoutPaths.find(path => nameOf(read(path)) === name);
const boxes = xml => [...xml.matchAll(/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g)].map(([shape]) => ({name: /<p:cNvPr\b[^>]*name="([^"]*)"/.exec(shape)[1], place: /<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/.exec(shape)?.slice(1).map(Number)})).filter(({place}) => place);
const withoutTags = bytes => repack(bytes, ({entries, read: part, write}) => {
  for (const path of Object.keys(entries)) {
    if (/^ppt\/tags\//.test(path)) delete entries[path];
    else if (/\.xml$/.test(path) && /custDataLst/.test(part(path))) write(path, part(path).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, ''));
    else if (/\.rels$/.test(path)) write(path, part(path).replace(/<Relationship\b[^>]*\/tags"[^>]*>/g, ''));
    else if (path === '[Content_Types].xml') write(path, part(path).replace(/<Override\b[^>]*PartName="\/ppt\/tags\/[^>]*>/g, ''));
  }
});

test('a template has the design and one empty title slide, and nothing of the slides', () => {
  assert.match(read('[Content_Types].xml'), /presentationml\.template\.main\+xml/);
  assert.deepEqual(Object.keys(parts).filter(path => /^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(path)).length, 1);
  const all = Object.entries(parts).filter(([path]) => /\.(xml|rels)$/.test(path)).map(([, bytes]) => strFromU8(bytes)).join('');
  assert.doesNotMatch(all, /Confidential|Hidden numbers|Do not share|This text stands/);
  assert.ok(!Object.values(parts).some(bytes => Buffer.from(bytes).equals(Buffer.from(secret.split(',')[1], 'base64'))), 'the picture of a slide stays behind');
  const names = layoutPaths.map(path => nameOf(read(path)));
  for (const {name} of Object.values(gallery.layouts)) assert.ok(names.includes(name), `the layout ${name} is there`);
});

test('the logo and the rule are on the layout, clear of a title of two lines and of its subtitle', () => {
  for (const name of ['Cover', 'Cover top', 'Cover middle', 'Cover split', 'Section', 'Closing']) {
    const shapes = boxes(read(layoutNamed(name))), of = pattern => shapes.find(shape => pattern.test(shape.name))?.place;
    const title = of(/^Title$/), mark = of(/^OPF logo/), rule = of(/^OPF title rule/), subtitle = of(/^Subtitle$/);
    assert.ok(title && mark && rule, `${name} has a title, the logo and the rule`);
    assert.ok(mark[1] + mark[3] <= rule[1] && rule[1] + rule[3] <= title[1], `${name}: logo, rule, title`);
    if (subtitle) assert.ok(title[1] + title[3] <= subtitle[1], `${name}: title, subtitle`);
    assert.equal(rule[0], title[0], `${name}: the rule starts where the title does`);
  }
});

test('a cover title beside a picture has three lines at a size that fits them, also without a logo or a rule', async () => {
  const plain = unzipSync(await toPotx({name: 'Plain', design: {theme: 'atelier'}, slides: [{title: 'Plan'}]}, quiet));
  for (const name of ['Cover', 'Cover top', 'Cover middle', 'Cover split']) {
    const xml = Object.keys(plain).filter(path => /slideLayouts\/slideLayout\d+\.xml$/.test(path)).map(path => strFromU8(plain[path])).find(part => nameOf(part) === name);
    const [, y, width, height] = boxes(xml).find(shape => shape.name === 'Title').place, subtitle = boxes(xml).find(shape => shape.name === 'Subtitle').place;
    const title = [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape).find(shape => shape.includes('name="Title"')), size = Number(/<a:lvl1pPr[\s\S]*?sz="(\d+)"/.exec(title)[1]) / 100;
    assert.match(title, /<a:normAutofit\/>/, name);
    assert.ok(size * 0.53 * 17 <= width / 12700, `${name}: 17 letters fit a line`);
    assert.ok(height >= size * 1.2 * 3 * 12700 - 1, `${name}: three lines`);
    assert.ok(y + height <= subtitle[1], `${name}: title, subtitle`);
  }
});

test('a layout the design draws on is in the template once, with its drawing', async () => {
  const sidebar = unzipSync(await toPotx({name: 'Sidebar', design: {theme: 'sidebar'}, slides: [{title: 'Plan'}]}, quiet));
  const layouts = Object.keys(sidebar).filter(path => /slideLayouts\/slideLayout\d+\.xml$/.test(path)).map(path => strFromU8(sidebar[path])), names = layouts.map(nameOf);
  assert.equal(new Set(names).size, names.length);
  assert.ok(!names.some(name => / 2$/.test(name)), names.filter(name => / 2$/.test(name)).join());
  assert.match(layouts[names.indexOf('Agenda')], /OPF decoration/);
});

test('a template OPF saved opens with the same design, and without a report', async () => {
  const {found, options} = collect(), opened = await fromPotx(template, options);
  assert.deepEqual(found, []);
  assert.deepEqual(opened.design, deck.design);
  assert.equal(opened.slides.length, 1);
  assert.equal(opened.slides[0].layout.replace(/^default:/, ''), 'cover');
  assert.equal(Object.keys(opened.catalogs?.custom?.layouts ?? {}).length, 0);
  assert.ok(validate(opened, {catalogs: [gallery]}).valid);
});

test('a layout changed in PowerPoint is read as it is now; the others stay what they were', async () => {
  const path = layoutNamed('Text');
  const edited = repack(template, ({read: part, write}) => write(path, part(path).replace(/(<p:sp>[\s\S]*?<a:off x=")(\d+)/, (_, before, x) => `${before}${Number(x) + 914400}`)));
  const opened = await fromPotx(edited, quiet);
  assert.deepEqual(Object.values(opened.catalogs.custom.layouts).map(({name}) => name), ['Text']);
  assert.deepEqual(opened.design, deck.design);
});

test('any other template: each layout by its name, sample slides only when asked for', async () => {
  const foreign = withoutTags(await toPotx(deck, {...quiet, slides: 'keep'}));
  const {found, options} = collect(), opened = await fromPotx(foreign, options);
  assert.ok(validate(opened, {catalogs: [gallery]}).valid);
  assert.ok(Object.values(opened.catalogs.custom.layouts).some(({name, type}) => name === 'Cover' && type === 'title'));
  assert.equal(opened.slides.length, 1);
  assert.match(opened.slides[0].layout, /^custom:cover/);
  assert.ok(found.some(({code}) => code === 'template-slides-left-out'));
  assert.doesNotMatch(JSON.stringify(opened), /Hidden numbers/);
  const kept = await fromPotx(foreign, {...quiet, slides: 'keep'});
  assert.equal(kept.slides.length, 2);
  assert.ok(Object.values(kept.catalogs.custom.layouts).some(({name}) => name === 'Cover'));
});

test('slides: keep saves the presentation as a template, and opens as the presentation does', async () => {
  const kept = await toPotx(deck, {...quiet, slides: 'keep'});
  assert.deepEqual(await fromPotx(kept, {...quiet, slides: 'keep'}), await fromPptx(await toPptx(deck, quiet), quiet));
  const opened = await fromPotx(kept, quiet);
  assert.deepEqual(opened.design, deck.design);
  assert.equal(opened.assets, undefined);
  assert.equal(opened.slides.length, 1);
});

test('a show and a file with macros open as a presentation; macros are named and left out', async () => {
  const written = await toPptx(deck, quiet), plain = await fromPptx(written, quiet), MAIN = /application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation\.main\+xml/;
  const show = repack(written, ({read: part, write}) => write('[Content_Types].xml', part('[Content_Types].xml').replace(MAIN, 'application/vnd.openxmlformats-officedocument.presentationml.slideshow.main+xml')));
  assert.deepEqual(await fromPptx(show, quiet), plain);
  const macros = repack(written, ({entries, read: part, write}) => {
    write('[Content_Types].xml', part('[Content_Types].xml').replace(MAIN, 'application/vnd.ms-powerpoint.presentation.macroEnabled.main+xml'));
    entries['ppt/vbaProject.bin'] = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]);
  });
  const {found, options} = collect();
  assert.deepEqual(await fromPptx(macros, options), plain);
  assert.ok(found.some(({code}) => code === 'macros-left-out'));
});

test('options and files that do not fit are refused in words', async () => {
  await assert.rejects(toPotx(deck, {slides: 'some'}), {code: 'invalid-slides-option'});
  await assert.rejects(fromPotx(template, {slides: 'some'}), {code: 'invalid-slides-option'});
  await assert.rejects(toPotx(deck, {as: 'images'}), {code: 'invalid-as-option'});
  const slideless = repack(template, ({entries, read: part, write}) => {
    write('ppt/presentation.xml', part('ppt/presentation.xml').replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, ''));
    write('ppt/_rels/presentation.xml.rels', part('ppt/_rels/presentation.xml.rels').replace(/<Relationship\b[^>]*\/slide"[^>]*>/g, ''));
    write('[Content_Types].xml', part('[Content_Types].xml').replace(/<Override\b[^>]*PartName="\/ppt\/slides\/[^>]*>/g, ''));
    for (const path of Object.keys(entries)) if (/^ppt\/slides\//.test(path)) delete entries[path];
  });
  await assert.rejects(fromPptx(slideless, quiet), /fromPotx/);
  assert.equal((await fromPotx(slideless, quiet)).slides.length, 1);
});
