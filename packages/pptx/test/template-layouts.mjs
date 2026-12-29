// RR-81: OPF 0.19 layout templates as native PowerPoint slide layouts (src/template-layouts.js, core 0.19-layouts.md section 8).
// Every template a slide uses becomes one p:sldLayout with a placeholder per area of the empty layout (composeLayoutAreas),
// tagged OPF_LAYOUT_V1; slides relate to it; the lone picture, chart or table of a `none` region binds to its placeholder.
// Import maps the layout back (a slide added in PowerPoint, Change Layout) and pins a block typed into a region placeholder
// where plain binding would move it. All authoritative built-in templates round-trip deep-equal, embedded and from a registered catalog.
import {bare} from './helpers/bare-theme.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {unzipSync, zipSync} from 'fflate';
import {XMLParser} from 'fast-xml-parser';
import {resolveSlideContext, validate} from '@openpresentation/opf';
import {anchorY, composeLayoutAreas, composeSlide, layoutTemplate} from '@openpresentation/opf/composition';
import {defaultCatalog, toPptx, fromPptx} from './helpers/default-catalog.mjs';

const dec = new TextDecoder(), enc = new TextEncoder();
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const ordered = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false, preserveOrder: true});
const FIXED = {seed: 1, timestamp: '2026-01-01T00:00:00Z', date: '2026-10-10'};
// The authoritative built-in layouts of the default Gallery catalog.
const templates = defaultCatalog.layouts;
const layoutIndex = JSON.parse(await readFile(new URL('../../gallery/catalog/layouts/index.json', import.meta.url), 'utf8'));
const templateIds = layoutIndex.records.map(record => record.id);
assert.equal(new Set(templateIds).size, templateIds.length, 'The authoritative index contains no duplicate identity');
const assertCatalogCoverage = records => {
  assert.deepEqual(Object.keys(records), templateIds, 'Every authoritative layout is present once in catalog order');
  assert.equal(new Set(Object.values(records).map(record => record.name)).size, templateIds.length, 'Every named layout remains distinct');
};
assertCatalogCoverage(templates);
// A same-size replacement must fail too: coverage is by identity, never a relaxed numeric floor.
const substituted = {...templates}; delete substituted.venn; substituted['unlisted-layout'] = templates.venn;
assert.throws(() => assertCatalogCoverage(substituted), /Every authoritative layout/);
const aliased = {...templates, venn: {...templates.venn, name: templates.hierarchy.name}};
assert.throws(() => assertCatalogCoverage(aliased), /Every named layout remains distinct/);
for (const id of ['process', 'vertical-process', 'org-chart', 'hierarchy', 'venn', 'pyramid', 'inverted-pyramid']) {
  assert.ok(templates[id], id + ' remains a required named diagram layout');
}
for (const entry of layoutIndex.records) {
  const {$schema, id, ...record} = JSON.parse(await readFile(new URL('../../gallery/catalog/layouts/' + entry.file, import.meta.url), 'utf8'));
  assert.equal($schema, 'https://openpresentation.org/schema/opf-layout/v1');
  assert.equal(id, entry.id, entry.file + ' retains its authoritative identity');
  assert.equal(record.name, entry.name);
  assert.deepEqual(templates[id], record, id + ': the complete compiled record matches the authoritative source');
}
// A registered catalog of those records, with an independent source identity: bare ids resolve to it first.
const gallery2 = Object.freeze({source: 'pkg:@openpresentation/gallery@2', layouts: templates});
const png = async name => `data:image/png;base64,${Buffer.from(await readFile(new URL(`./fixtures/images/${name}`, import.meta.url))).toString('base64')}`;
const wide = await png('wide.png'), square = await png('square.png');

const text = (entries, path) => dec.decode(entries[path]);
const relsOf = path => path.replace(/([^/]+)$/, '_rels/$1.rels');
function resolvePart(source, target) {
  const parts = source.split('/').slice(0, -1);
  for (const piece of target.split('/')) { if (piece === '..') parts.pop(); else if (piece !== '.' && piece) parts.push(piece); }
  return parts.join('/');
}
const relationships = (entries, path) => entries[relsOf(path)] ? [...text(entries, relsOf(path)).matchAll(/<Relationship\b[^>]*\/>/g)].map(([node]) => ({
  id: node.match(/\sId="([^"]*)"/)[1], type: node.match(/\sType="([^"]*)"/)[1], target: node.match(/\sTarget="([^"]*)"/)[1], node})) : [];
const related = (entries, path, type) => { const rel = relationships(entries, path).find(item => item.type === `${REL}/${type}`); return rel && resolvePart(path, rel.target); };
const layoutOf = (entries, number) => related(entries, `ppt/slides/slide${number}.xml`, 'slideLayout');
const layoutParts = entries => Object.keys(entries).filter(path => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(path)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
const layoutTag = (entries, path) => {
  const rid = text(entries, path).match(/<\/p:spTree><p:custDataLst><p:tags r:id="([^"]+)"\/><\/p:custDataLst>/)?.[1];
  const rel = rid && relationships(entries, path).find(item => item.id === rid);
  if (!rel) return undefined;
  return JSON.parse(Buffer.from(text(entries, resolvePart(path, rel.target)).match(/name="OPF_LAYOUT_V1" val="([^"]+)"/)[1], 'hex').toString('utf8'));
};
const placeholders = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => ({
  name: shape.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)[1], type: shape.match(/<p:ph\b[^>]*\btype="(\w+)"/)?.[1] ?? 'obj', idx: shape.match(/<p:ph\b[^>]*\bidx="(\d+)"/)?.[1],
  box: shape.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/)?.slice(1).map(Number)}));
// LH-200: a title slide (the title region first, placed by an explicit anchor, every other entry a media region) gets PowerPoint's
// centered title over a subtitle, anchored as its title region; every other layout one title placeholder.
const TITLE_SLIDE_ANCHOR = {top: 't', middle: 'ctr', bottom: 'b'};
const titleSlideAnchor = record => { const [first, ...rest] = record.regions, anchor = TITLE_SLIDE_ANCHOR[anchorY(first?.anchor)]; return first?.name === 'title' && anchor && rest.every(entry => entry.role === 'media') ? anchor : undefined; };
// The placeholder kind of a region and its index: a base per kind plus the region's position among that kind's regions.
const kindOf = region => {
  // A diagram never binds to a placeholder, so it does not change the kind.
  const accepts = new Set(region.accepts.filter(kind => kind !== 'diagram')), only = (...kinds) => [...accepts].every(kind => kinds.includes(kind));
  return only('image') ? 'pic' : only('chart') ? 'chart' : only('table') ? 'tbl' : only('video') ? 'media'
    : region.role === 'media' && accepts.has('image') && only('image', 'video', 'group') ? 'pic' : only('text', 'list') ? 'body' : 'obj';
};
const IDX_BASE = {obj: 100, body: 300, pic: 500, chart: 700, tbl: 900, media: 1100};
const indexesOf = record => {
  const regions = new Map(layoutTemplate(record).regions.map(region => [region.name, region])), counts = {};
  return Object.fromEntries([...regions.keys()].map(name => { const kind = kindOf(regions.get(name)); counts[kind] = (counts[kind] ?? -1) + 1; return [name, IDX_BASE[kind] + counts[kind]]; }));
};
const sample = {
  // LH-06: the sample text opts out of the automatic foot band, so every region of a template is filled as its layout placeholder is.
  text: () => ({text: 'A short paragraph of body text.', surface: 'none'}),
  list: () => ({list: ['Alpha', 'Beta', 'Gamma']}),
  image: () => ({image: {src: wide}}),
  video: () => ({video: 'https://example.com/clip.mp4'}),
  chart: () => ({chart: {type: 'bar', data: {columns: ['Quarter', 'Value'], rows: [['Q1', 1], ['Q2', 2]]}}}),
  table: () => ({table: {columns: ['A', 'B'], rows: [[1, 2], [3, 4]]}}),
  code: () => ({code: 'const a = 1;'}),
  metric: () => ({metric: {value: 12, label: 'Customers'}}),
  quote: () => ({quote: {text: 'Words worth keeping.', attribution: 'Someone'}}),
  timeline: () => ({timeline: {events: [{when: 'Q1', what: 'Pilot'}, {when: 'Q2', what: 'Launch'}]}}),
};
// One slide per template with a block for every region (the first sample kind it accepts), then one with only a title: every
// region collapses, and the slide still uses the full layout.
const contentSlides = () => Object.entries(templates).map(([id, record]) => {
  const blocks = layoutTemplate(record).regions.map(region => sample[region.accepts.find(kind => sample[kind])]());
  return {layout: id, title: `${record.name} slide`, ...(blocks.length ? {blocks} : {subtitle: 'Subtitle'})};
});
const emptySlides = () => Object.entries(templates).map(([id, record]) => ({layout: id, title: `${record.name} (empty)`}));

const exportDeck = async (deck, options = {}) => {
  const diagnostics = [], before = structuredClone(deck);
  const bytes = await toPptx(deck, {catalogs: [], ...FIXED, onDiagnostic: item => diagnostics.push(item), ...options});
  assert.deepEqual(deck, before, 'Export leaves the source unchanged.');
  const entries = unzipSync(bytes);
  for (const [path, data] of Object.entries(entries)) if (/\.(?:xml|rels)$/.test(path)) parser.parse(dec.decode(data));
  return {bytes, entries, diagnostics};
};
const read = async (input, options = {}) => {
  const reports = [], imported = await fromPptx(input, {onDiagnostic: item => reports.push(item), ...options});
  assert.equal(validate(imported, {only: ['format']}).valid, true, JSON.stringify(validate(imported, {only: ['format']}).findings));
  return {imported, reports};
};
const mutate = (entries, edits) => {
  const copy = {...entries};
  for (const [path, change] of Object.entries(edits)) copy[path] = typeof change === 'function' ? enc.encode(change(text(entries, path))) : enc.encode(change);
  return zipSync(copy);
};
// The PresentationML child sequences the layout and bound slide parts use (ECMA-376 Part 1, pml.xsd and dml-main.xsd).
const SEQUENCES = {
  'p:sldLayout': ['p:cSld', 'p:clrMapOvr', 'p:transition', 'p:timing', 'p:hf', 'p:extLst'],
  'p:cSld': ['p:bg', 'p:spTree', 'p:custDataLst', 'p:controls', 'p:extLst'],
  'p:sp': ['p:nvSpPr', 'p:spPr', 'p:style', 'p:txBody', 'p:extLst'],
  'p:nvSpPr': ['p:cNvPr', 'p:cNvSpPr', 'p:nvPr'],
  'p:pic': ['p:nvPicPr', 'p:blipFill', 'p:spPr', 'p:style', 'p:extLst'],
  'p:nvPicPr': ['p:cNvPr', 'p:cNvPicPr', 'p:nvPr'],
  'p:graphicFrame': ['p:nvGraphicFramePr', 'p:xfrm', 'a:graphic', 'p:extLst'],
  'p:nvGraphicFramePr': ['p:cNvPr', 'p:cNvGraphicFramePr', 'p:nvPr'],
  'p:nvPr': ['p:ph', 'a:audioCd', 'a:wavAudioFile', 'a:audioFile', 'a:videoFile', 'a:quickTimeFile', 'p:custDataLst', 'p:extLst'],
  'p:txBody': ['a:bodyPr', 'a:lstStyle', 'a:p'],
  'p:spPr': ['a:xfrm', 'a:custGeom', 'a:prstGeom', 'a:noFill', 'a:solidFill', 'a:gradFill', 'a:blipFill', 'a:pattFill', 'a:grpFill', 'a:ln', 'a:effectLst', 'a:effectDag', 'a:scene3d', 'a:sp3d', 'a:extLst'],
};
function checkOrder(xml, label) {
  let checked = 0;
  const walk = nodes => {
    for (const node of nodes) {
      const name = Object.keys(node).find(key => key !== ':@');
      if (!name || name === '#text') continue;
      const children = node[name];
      if (SEQUENCES[name] && Array.isArray(children)) {
        const sequence = SEQUENCES[name];
        let position = -1;
        for (const child of children) {
          const childName = Object.keys(child).find(key => key !== ':@');
          if (!childName || childName === '#text') continue;
          const at = sequence.indexOf(childName);
          assert.ok(at >= 0, `${label}: ${childName} is not a member of ${name}`);
          assert.ok(at >= position, `${label}: ${childName} is out of sequence in ${name}`);
          position = at;
        }
        checked++;
      }
      if (Array.isArray(children)) walk(children);
    }
  };
  walk(ordered.parse(xml));
  return checked;
}
let checked = 0;

// ---- 1. Every authoritative template, each on a filled slide and on an empty one, embedded under catalogs.custom.layouts.
const embedded = bare({name: 'Templates', catalogs: {custom: {layouts: templates}}, slides: [...contentSlides(), ...emptySlides()]});
const {bytes, entries, diagnostics} = await exportDeck(embedded);
assert.deepEqual(diagnostics.filter(item => /layout|region|packaging/.test(item.code)), [], 'No layout or region diagnostics.');
{
  const layouts = layoutParts(entries);
  assert.equal(layouts.length, templateIds.length + 1, 'The master layout and one slide layout per authoritative template.');
  assert.equal(layoutTag(entries, layouts[0]), undefined, 'The master\'s own layout stays untagged (automatic slides and 0.18 records).');
  const master = 'ppt/slideMasters/slideMaster1.xml', masterXml = text(entries, master);
  const listed = [...masterXml.matchAll(/<p:sldLayoutId id="(\d+)" r:id="([^"]+)"\/>/g)];
  assert.equal(listed.length, templateIds.length + 1);
  const ids = [...text(entries, 'ppt/presentation.xml').matchAll(/<p:sldMasterId id="(\d+)"/g), ...listed].map(match => Number(match[1]));
  assert.equal(new Set(ids).size, ids.length, 'Master and layout ids are unique.');
  assert.ok(listed.every(match => Number(match[1]) >= 2147483648), 'Layout ids are in the reserved range.');
  const masterRels = relationships(entries, master);
  assert.deepEqual(listed.map(match => resolvePart(master, masterRels.find(rel => rel.id === match[2]).target)).sort(), [...layouts].sort(), 'The master lists every layout.');
  const types = text(entries, '[Content_Types].xml');
  const byId = new Map();
  for (const path of layouts.slice(1)) {
    assert.ok(types.includes(`<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>`), `${path} has a content type`);
    const xml = text(entries, path), tag = layoutTag(entries, path);
    assert.ok(tag, `${path} carries OPF_LAYOUT_V1`);
    const tagPath = resolvePart(path, relationships(entries, path).find(rel => rel.type === `${REL}/tags`).target);
    assert.ok(types.includes(`<Override PartName="/${tagPath}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tags+xml"/>`));
    const record = templates[tag.id];
    assert.ok(record, `${tag.id} is a template`);
    assert.deepEqual({v: tag.v, group: tag.group, reference: tag.reference, source: tag.source}, {v: 1, group: 'custom', reference: tag.id, source: undefined});
    assert.match(tag.hash, /^[0-9a-f]{16}$/);
    assert.deepEqual(tag.record, record, 'An embedded template carries its record (full provenance)');
    assert.deepEqual(tag.regions, Object.fromEntries(Object.entries(indexesOf(record)).map(([name, idx]) => [String(idx), name])), `${tag.id}: region indexes follow the record`);
    byId.set(tag.id, path);
    assert.equal(xml.match(/<p:cSld name="([^"]*)"/)[1], record.name, 'The layout is named by the record');
    // OPF 0.38: a title slide record's type gives its PowerPoint type (title, secHead); a titleOnly record with a body region (the statement) is cust.
    const expectedType = {title: 'title', section: 'secHead'}[record.type] ?? {text: 'obj', list: 'obj', agenda: 'obj', faq: 'obj', 'two-column': 'twoObj', comparison: 'twoObj', 'image-beside': 'picTx'}[tag.id] ?? 'cust';
    assert.match(xml, new RegExp(`<p:sldLayout\\b[^>]*\\btype="${expectedType}"`), `${tag.id} is a ${expectedType} layout`);
    // A placeholder per area at composeLayoutAreas' box (bled regions to the slide edge), and RR-11's three footer placeholders.
    const shapes = placeholders(xml), parsed = layoutTemplate(record);
    const {areas} = composeLayoutAreas(record, {presentation: embedded});
    const emu = value => Math.round(value * 9525);
    for (const area of areas.filter(item => !item.heading)) {
      const region = parsed.regions.find(item => item.name === area.name), shape = shapes.find(item => item.name === area.name);
      assert.ok(shape, `${tag.id}: a placeholder for ${area.name}`);
      assert.equal(shape.idx, String(indexesOf(record)[area.name]), `${tag.id}.${area.name}: the index of its kind`);
      const type = kindOf(region);
      assert.ok(Number(shape.idx) >= IDX_BASE[type] && Number(shape.idx) < IDX_BASE[type] + 100, "The index is in its kind's range");
      assert.equal(shape.type, type, `${tag.id}.${area.name} is a ${type} placeholder`);
      const {x, y, width, height} = area.box;
      assert.deepEqual(shape.box, [emu(x), emu(y), emu(width), emu(height)], `${tag.id}.${area.name} sits at its composed box`);
    }
    const title = shapes.filter(item => ['title', 'ctrTitle'].includes(item.type));
    assert.equal(title.length, 1, `${tag.id}: one title placeholder`);
    const titleSlide = titleSlideAnchor(record);
    assert.equal(title[0].type, titleSlide ? 'ctrTitle' : 'title');
    assert.equal(shapes.some(item => item.type === 'subTitle' && item.idx === '1'), Boolean(titleSlide), `${tag.id}: a subtitle placeholder on title slides only`);
    if (titleSlide) assert.match(xml, new RegExp(`<p:ph type="ctrTitle"/>[\\s\\S]*?<a:bodyPr anchor="${titleSlide}"/>`), `${tag.id}: the title at its region's anchor`);
    if (titleSlide) {
      const {parts} = areas.find(item => item.name === 'title');
      const boxOf = box => [box.x, box.y, box.width, box.height].map(emu);
      assert.deepEqual(title[0].box, boxOf(parts.title), `${tag.id}: ctrTitle at core's title part`);
      assert.deepEqual(shapes.find(item => item.type === 'subTitle').box, boxOf(parts.subtitle), `${tag.id}: subTitle at core's subtitle part`);
    }
    if (titleSlide) {
      const {parts} = areas.find(item => item.name === 'title');
      assert.deepEqual(title[0].box, [parts.title.x, parts.title.y, parts.title.width, parts.title.height].map(emu), );
      assert.deepEqual(shapes.find(item => item.type === 'subTitle').box, [parts.subtitle.x, parts.subtitle.y, parts.subtitle.width, parts.subtitle.height].map(emu), );
    }
    assert.deepEqual(shapes.filter(item => ['dt', 'ftr', 'sldNum'].includes(item.type)).map(item => `${item.type}:${item.idx}`), ['dt:10', 'ftr:11', 'sldNum:12']);
    assert.match(xml, /<p:hf\b[^>]*\/><\/p:sldLayout>|<p:hf\b[^>]*\/>\s*<\/p:sldLayout>/);
    const ids = [...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, `${tag.id}: shape ids are unique`);
    assert.ok(checkOrder(xml, path) > 10, `${path} is in schema order`);
  }
  assert.deepEqual([...byId.keys()], Object.keys(templates).sort(), 'Every embedded template has its layout, by id.');
  // Change Layout pairs placeholders by idx: across all authoritative layouts an idx always names one placeholder kind.
  const kinds = new Map();
  for (const path of layouts.slice(1)) for (const shape of placeholders(text(entries, path)).filter(item => Number(item.idx) >= 100)) {
    assert.equal(kinds.get(shape.idx) ?? shape.type, shape.type, `idx ${shape.idx} is one kind in every layout`);
    kinds.set(shape.idx, shape.type);
  }
  assert.ok(kinds.size >= 6);
  // Each slide relates to its template's layout, the filled and the empty slide to the same part.
  const count = Object.keys(templates).length;
  Object.keys(templates).forEach((id, index) => {
    assert.equal(layoutOf(entries, index + 1), byId.get(id), `slide ${index + 1} uses ${id}`);
    assert.equal(layoutOf(entries, count + index + 1), byId.get(id), `the empty ${id} slide uses the full layout`);
  });
  // The lone picture, chart or table of a `none` region is its placeholder's content; flowing regions stay free shapes.
  const slideXml = id => text(entries, `ppt/slides/slide${Object.keys(templates).indexOf(id) + 1}.xml`);
  const bound = xml => [...xml.matchAll(/<p:(pic|graphicFrame)>[\s\S]*?<\/p:\1>/g)].map(([shape]) => shape).filter(shape => /<p:ph\b/.test(shape))
    .map(shape => shape.match(/<p:ph\b[^>]*\/>/)[0]);
  for (const id of ['cover', 'image', 'image-beside', 'hero']) assert.deepEqual(bound(slideXml(id)), [`<p:ph type="pic" idx="${indexesOf(templates[id]).media}"/>`], `${id}: the picture fills its placeholder`);
  assert.deepEqual(bound(slideXml('chart-beside')), ['<p:ph type="chart" idx="700"/>']);
  assert.deepEqual(bound(slideXml('table-beside')), ['<p:ph type="tbl" idx="900"/>']);
  for (const id of ['gallery', 'chart', 'table', 'dashboard', 'team', 'logos']) assert.deepEqual(bound(slideXml(id)), [], `${id}: flowing regions draw free shapes`);
  for (const id of Object.keys(templates)) {
    const xml = slideXml(id);
    assert.ok(checkOrder(xml, `${id} slide`) > 3);
    assert.ok([...xml.matchAll(/<p:pic>[\s\S]*?<\/p:pic>/g)].every(([shape]) => !/<p:ph\b/.test(shape) || /<a:picLocks noGrp="1"/.test(shape)), 'A placeholder picture is locked against grouping, as PowerPoint writes it');
    // FR-13 C: a bound subtitle (subTitle) is the slide's subtitle, as a bound title is its title: not an empty region placeholder.
    assert.ok(!/<p:sp>(?:(?!<\/p:sp>)[\s\S])*<p:ph\b(?:(?!<\/p:sp>)[\s\S])*<\/p:sp>/.test(xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*type="(?:title|ctrTitle|subTitle|dt|ftr|sldNum)"[\s\S]*?<\/p:sp>/g, '')),
      `${id}: no empty region placeholder is instantiated on a filled slide (no prompt)`);
  }
  // The content topology names the region each root block was drawn in.
  const slideTag = number => JSON.parse(Buffer.from(text(entries, `ppt/tags/opfSlide${number}.xml`).match(/val="([^"]+)"/)[1], 'hex').toString('utf8'));
  assert.deepEqual(slideTag(Object.keys(templates).indexOf('comparison') + 1).content.blocks.map(node => node.in), ['first', 'second', 'aside']);
  checked++;
}
{
  const {imported} = await read(bytes);
  assert.ok(isDeepStrictEqual(imported, embedded), 'All embedded authoritative templates round-trip deep-equal.');
  checked++;
}

// ---- 2. The same deck against a registered catalog (as gallery 2.0.0 will be): bare ids, nothing embedded.
{
  const deck = {name: 'Registered', slides: contentSlides()};
  const catalogs = [gallery2, defaultCatalog];
  const {bytes: output, entries: parts} = await exportDeck(deck, {catalogs});
  const tags = layoutParts(parts).slice(1).map(path => layoutTag(parts, path));
  assert.deepEqual(tags.map(tag => tag.id), Object.keys(templates), 'One layout per template, in catalog order (the 0.18 records of the default catalog have none).');
  assert.ok(tags.every(tag => tag.group === 'default' && tag.source === gallery2.source), 'A registered layout records its catalog source');
  assert.ok(tags.every(tag => tag.record === undefined), 'A registered template carries no record');
  const {imported} = await read(output, {catalogs});
  assert.ok(isDeepStrictEqual(imported, deck), 'Registered templates round-trip deep-equal.');
  checked++;
}

// ---- 2b. One slide on one registered template: Change Layout reaches every template the deck can resolve, the registered
// catalog's in catalog order and then the embedded custom templates by id, used or not. A second script profile (its own slide
// master, opf-pptx#168) gets the same set.
{
  const custom = {'zz-notes': {name: 'Notes', direction: 'column', regions: [{name: 'title'}, {name: 'notes', accepts: ['text', 'list']}]},
    'aa-split': {name: 'Split', direction: 'column', regions: [{name: 'title'}, {direction: 'row', regions: [{name: 'story', accepts: ['text']}, {name: 'media', accepts: ['image']}]}]}};
  const deck = {name: 'One template', language: 'ja', catalogs: {custom: {layouts: custom}, gallery: {source: defaultCatalog.source}}, slides: [{layout: 'pillars', title: '日本語の見出し', blocks: [{text: 'ひらがな'}]},
    {title: '日本語の見出し', text: 'カタカナ', design: {fontScheme: 'gallery:ms-mincho'}}]};
  const catalogs = [gallery2, defaultCatalog];
  const {bytes: output, entries: parts} = await exportDeck(deck, {catalogs});
  const masters = Object.keys(parts).filter(path => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(path)).sort();
  assert.equal(masters.length, 2, 'Two script profiles, two slide masters');
  const order = [...Object.keys(templates), ...Object.keys(defaultCatalog.layouts), 'aa-split', 'zz-notes'];
  for (const master of masters) {
    const listed = [...text(parts, master).matchAll(/<p:sldLayoutId id="\d+" r:id="([^"]+)"\/>/g)].map(match => resolvePart(master, relationships(parts, master).find(rel => rel.id === match[1]).target));
    assert.equal(layoutTag(parts, listed[0]), undefined, `${master} keeps its own layout first`);
    assert.deepEqual(listed.slice(1).map(path => layoutTag(parts, path).id).filter(id => id !== 'auto'), order, `${master} lists every reachable template in order`);
  }
  assert.equal(layoutParts(parts).length, 2 * (order.length + 1) + 1);
  assert.equal(layoutTag(parts, layoutOf(parts, 1)).id, 'pillars');
  assert.equal(layoutTag(parts, layoutOf(parts, 2)).id, 'auto', 'The automatic slide uses OPF auto');
  assert.notEqual(related(parts, layoutOf(parts, 1), 'slideMaster'), related(parts, layoutOf(parts, 2), 'slideMaster'));
  const {imported} = await read(output, {catalogs});
  assert.ok(isDeepStrictEqual(imported, deck), JSON.stringify(imported.catalogs));
  checked++;
}

// ---- 2c. A deck with a footer and a placed picture band: every layout placeholder sits at the region box the filled slide
// composes to (core composeLayoutAreas with the slide's options and placements), and cover and section titles at the heading parts.
{
  // An `auto` row is as tall as its content; on the empty layout it holds two body lines, so the text blocks here are two lines.
  // Cards on: each template's own design (comparison draws cards), then cards on every template; a carded auto row holds the card's
  // insets on the slide and on the empty layout alike.
  // The empty layout holds a one-line title at the role size, so each slide's title is one that fits its title box on one line (the
  // layout's name): a longer title that shrinks to fit a narrow title column (agenda-beside's, beside the band) moves the region under it.
  // FR-14: a text block keeps its card where one is drawn (`surface: 'card'`) and has none elsewhere (`'none'`), out of the automatic
  // emphasis either way, as 0.37's `emphasis: false` drew it.
  const band = {edge: 'start', size: 0.2};
  for (const contentBox of [undefined, true]) {
  const twoLines = layout => block => block.text !== undefined ? {text: 'First line.\nSecond line.', surface: contentBox || templates[layout].design?.surface === 'card' ? 'card' : 'none'} : block;
  const deck = bare({name: 'Bands', catalogs: {custom: {layouts: templates}}, design: {...(contentBox !== undefined ? {surface: 'card'} : {}), footer: {start: {text: 'Board review'}, end: {text: '{{slide.number}}'}}},
    slides: contentSlides().map(slide => ({...slide, title: templates[slide.layout].name, subtitle: 'Subtitle', blocks: [{image: { src: square, placement: band }}, ...(slide.blocks ?? []).map(twoLines(slide.layout))]}))});
  const {entries: parts} = await exportDeck(deck);
  const emu = value => Math.round(value * 9525), boxOf = box => [box.x, box.y, box.width, box.height].map(emu);
  let compared = 0;
  for (const [index, slide] of deck.slides.entries()) {
    const context = resolveSlideContext(deck, index, {});
    // The layout's own regions (recompose: false): a slide LH-49 recomposes for a short chart plot still uses its layout's placeholders.
    // At the role sizes (fill: false): the empty layout's placeholders hold the role-size heading, which LH-129 grows on a filled cover.
    const geometry = composeSlide(context.slide, {...context.options, recompose: false, fill: false});
    const shapes = placeholders(text(parts, layoutOf(parts, index + 1)));
    for (const region of geometry.regions) {
      assert.equal(region.collapsed, undefined, `${slide.layout}.${region.name} is filled`);
      // WI-2: `quote` sizes its quotations `auto`, so the slide's region is as tall as the quotation and the stack (title included) is
      // centred around it; the empty layout can only hold two body lines, so its placeholders agree in x and width only.
      const placed = shapes.find(item => item.name === region.name).box, expected = boxOf(region.box);
      assert.deepEqual(slide.layout === 'quote' ? [placed[0], placed[2]] : placed, slide.layout === 'quote' ? [expected[0], expected[2]] : expected, `${slide.layout}.${region.name} (contentBox ${contentBox}): the placeholder is the slide's region box`);
      compared++;
    }
    const heading = geometry.headingAreas.find(area => area.name === 'title');
    const title = shapes.find(item => ['title', 'ctrTitle'].includes(item.type));
    const titleBox = boxOf(titleSlideAnchor(templates[slide.layout]) ? heading.parts.title : heading.box);
    assert.deepEqual(slide.layout === 'quote' ? [title.box[0], title.box[2]] : title.box, slide.layout === 'quote' ? [titleBox[0], titleBox[2]] : titleBox, `${slide.layout}: the title placeholder`);
  }
  assert.ok(compared >= 35, `${compared} regions compared`);
  }
  checked++;
}

// ---- 3. A region pin round-trips (OPF_SLIDE_V1 records it); a custom template is one more layout.
const roadmap = {name: 'Roadmap review', catalogs: {custom: {layouts: {'roadmap-split': {name: 'Roadmap split', summary: 'A roadmap with notes over metrics beside it.',
  direction: 'column', regions: [{name: 'title'}, {direction: 'row', size: 2, regions: [{name: 'timeline', size: 2, accepts: ['timeline'], role: 'primary', max: 1},
    {direction: 'column', regions: [{name: 'notes', accepts: ['text', 'list'], role: 'supporting', flow: 'column'}, {name: 'metrics', accepts: ['metric', 'text'], role: 'supporting', flow: 'grid'}]}]}]}}}},
  slides: [{layout: 'roadmap-split', title: '2027 roadmap', blocks: [{timeline: {events: [{when: 'Q1', what: 'Pilot'}, {when: 'Q2', what: 'Launch'}]}},
    {metric: {value: 12, label: 'Pilot customers'}}, {metric: {value: '94%', label: 'Retention'}}, {list: ['Hiring two engineers', 'Security review in Q1']},
    {region: 'metrics', text: 'Targets agreed with finance.'}]}]};
{
  const {bytes: output, entries: parts} = await exportDeck(roadmap);
  const layout = layoutOf(parts, 1);
  assert.equal(layoutTag(parts, layout).id, 'roadmap-split');
  assert.match(text(parts, layout), /<p:sldLayout\b[^>]*\btype="cust"/);
  assert.deepEqual(placeholders(text(parts, layout)).map(item => `${item.name}:${item.type}`).slice(0, 4), ['Title:title', 'timeline:obj', 'notes:body', 'metrics:obj']);
  const {imported} = await read(output);
  assert.ok(isDeepStrictEqual(imported, roadmap), JSON.stringify(imported.slides[0].blocks));
  checked++;
}

// ---- 4. A long list in columns: one shape per visual line at core's breaks, numbering across columns, every item back.
{
  const items = Array.from({length: 14}, (_, index) => `Agenda item ${index + 1} with a few more words`);
  const deck = {name: 'Agenda', catalogs: {custom: {layouts: {agenda: templates.agenda}}}, slides: [{layout: 'agenda', title: 'Agenda', blocks: [{list: items, numbering: 'numbers'}]}]};
  const {bytes: output, entries: parts} = await exportDeck(deck);
  const lines = [...text(parts, 'ppt/slides/slide1.xml').matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape).filter(shape => /name="OPF list slides\.0\.blocks\.0\.list line \d+"/.test(shape));
  const authored = [];
  for (const shape of lines) {
    const value = [...shape.matchAll(/<a:t>(.*?)<\/a:t>/g)].map(match => match[1]).join('');
    if (/^Agenda item \d+\b/.test(value)) authored.push({value, number: Number(shape.match(/startAt="(\d+)"/)?.[1] ?? 1), x: Number(shape.match(/<a:off x="(-?\d+)"/)[1])});
    else {
      assert.ok(authored.length > 0, 'A continuation belongs to an authored item');
      authored.at(-1).value += value;
    }
  }
  assert.deepEqual(authored.map(item => item.value), items, 'Every authored item is drawn once, including its wrapped continuation lines');
  const columns = [...new Set(authored.map(item => item.x))];
  assert.equal(columns.length, 3, 'Larger readable list text uses three columns');
  assert.deepEqual(authored.map(item => item.number), Array.from({length: 14}, (_, index) => index + 1), 'Numbering continues across the columns');
  assert.ok(!/numCol=/.test(text(parts, 'ppt/slides/slide1.xml')), 'No native multi-column body: core breaks the columns');
  const {imported} = await read(output);
  assert.ok(isDeepStrictEqual(imported, deck), JSON.stringify(imported.slides[0]));
  checked++;
}

// ---- 5. Change Layout in PowerPoint: the slide's layout relationship names another OPF layout. The relationship wins.
{
  const deck = {name: 'Change', catalogs: {custom: {layouts: {pillars: templates.pillars, text: templates.text}}},
    slides: [{layout: 'pillars', title: 'Three pillars', blocks: [{text: 'People'}, {text: 'Process'}, {text: 'Platform'}]}, {layout: 'text', title: 'Text', blocks: [{text: 'Body.'}]}]};
  const {entries: parts} = await exportDeck(deck);
  const target = layoutOf(parts, 2).replace(/^ppt\/slideLayouts\//, '../slideLayouts/');
  const changed = mutate(parts, {'ppt/slides/_rels/slide1.xml.rels': xml => xml.replace(/(Type="[^"]*\/slideLayout" Target=")[^"]*"/, `$1${target}"`)});
  const {imported, reports} = await read(changed);
  assert.equal(imported.slides[0].layout, 'text');
  assert.deepEqual(imported.slides[0].blocks, deck.slides[0].blocks, 'The content stays flat blocks the new layout binds');
  assert.ok(reports.some(item => item.code === 'layout-changed' && item.path === 'slides.0.layout'));
  checked++;
}

// ---- 6. A slide added in PowerPoint with an OPF layout: its title placeholder and the text typed into the `aside` placeholder.
// Plain binding would put a lone text into `first`, so the block keeps its region with a pin. Placeholders carry no xfrm, and the
// untouched ones (`first`, `second`, a date, a text body with no paragraph) are prompts, not empty blocks.
{
  const deck = {name: 'New slide', catalogs: {custom: {layouts: {comparison: templates.comparison}}},
    slides: [{layout: 'comparison', title: 'Before and after', blocks: [{text: 'Before.'}, {text: 'After.'}, {text: 'Ship it.'}]}]};
  const {entries: parts} = await exportDeck(deck);
  const layout = layoutOf(parts, 1);
  const idxOf = name => placeholders(text(parts, layout)).find(item => item.name === name).idx, asideIdx = idxOf('aside');
  // The untouched placeholders PowerPoint copies onto a new slide: only <p:ph>, no xfrm, an empty text body (the prompt shows).
  const prompt = (id, name, ph) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`;
  const slide = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>` +
    prompt(4, 'Content Placeholder 3', `<p:ph idx="${idxOf('first')}"/>`) + prompt(5, 'Content Placeholder 4', `<p:ph idx="${idxOf('second')}"/>`) +
    prompt(6, 'Date Placeholder 5', '<p:ph type="dt" sz="half" idx="10"/>') +
    `<p:sp><p:nvSpPr><p:cNvPr id="7" name="Empty Text Placeholder 6"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="${asideIdx}"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/></p:txBody></p:sp>` +
    `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Added in PowerPoint</a:t></a:r></a:p></p:txBody></p:sp>` +
    `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Text Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="${asideIdx}"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Typed into the verdict.</a:t></a:r></a:p></p:txBody></p:sp>` +
    `</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  const added = mutate(parts, {
    'ppt/slides/slide2.xml': slide,
    'ppt/slides/_rels/slide2.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="../${layout.replace(/^ppt\//, '')}"/></Relationships>`,
    'ppt/_rels/presentation.xml.rels': xml => xml.replace('</Relationships>', `<Relationship Id="rIdAdded" Type="${REL}/slide" Target="slides/slide2.xml"/></Relationships>`),
    'ppt/presentation.xml': xml => xml.replace('</p:sldIdLst>', '<p:sldId id="900" r:id="rIdAdded"/></p:sldIdLst>'),
    '[Content_Types].xml': xml => xml.replace('</Types>', '<Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>'),
  });
  const {imported} = await read(added);
  assert.ok(isDeepStrictEqual(imported.slides[0], deck.slides[0]), 'The exported slide is unchanged');
  const {title, blocks, layout: added_layout} = imported.slides[1];
  assert.deepEqual({title, blocks, layout: added_layout}, {title: 'Added in PowerPoint', blocks: [{type: 'text', text: 'Typed into the verdict.', region: 'aside'}], layout: 'comparison'});
  checked++;
}

// ---- 7. Without provenance the layout still comes back from the tagged slide layout.
{
  const deck = {name: 'Plain', catalogs: {custom: {layouts: {pillars: templates.pillars, quote: templates.quote}}},
    slides: [{layout: 'pillars', title: 'Pillars', blocks: [{text: 'One'}, {text: 'Two'}]}, {layout: 'quote', title: 'Quote', blocks: [{quote: {text: 'Less is more.'}}]}]};
  const {bytes: output} = await exportDeck(deck, {provenance: false});
  const {imported} = await read(output);
  assert.deepEqual(imported.slides.map(slide => slide.layout), ['pillars', 'quote']);
  checked++;
}

// ---- 8. RR-72 furniture: a slide that hides the footer uses a copy of its template layout (`Pillars (no furniture)`), with the
// placeholders and the OPF_LAYOUT_V1 tag; repeated footer text sits on the master. Import maps the copy back to its template.
{
  const deck = {name: 'Furniture', catalogs: {custom: {layouts: {pillars: templates.pillars, text: templates.text}}},
    design: {footer: {start: {text: 'Board review'}, end: {text: 'Confidential draft'}}},
    slides: [{layout: 'pillars', title: 'One', blocks: [{text: 'A'}, {text: 'B'}]}, {layout: 'text', title: 'Two', blocks: [{text: 'Body.'}]},
      {layout: 'pillars', title: 'Three', blocks: [{text: 'C'}], design: {footer: 'none'}}, {title: 'Automatic', text: 'Composed automatically.'}]};
  const {bytes: output, entries: parts} = await exportDeck(deck);
  const third = layoutOf(parts, 3), first = layoutOf(parts, 1);
  assert.notEqual(third, first);
  // RR-105 (#1290, 2026-11-12): user-facing layout names (src/layout-names.js); previously 'Pillars (no furniture)'.
  assert.equal(text(parts, third).match(/<p:cSld name="([^"]*)"/)[1], 'Pillars 2');
  assert.match(text(parts, third), /showMasterSp="0"/);
  assert.deepEqual(layoutTag(parts, third), layoutTag(parts, first));
  assert.deepEqual(placeholders(text(parts, third)).map(item => item.name), placeholders(text(parts, first)).map(item => item.name));
  assert.ok(checkOrder(text(parts, third), third) > 5);
  assert.equal(layoutTag(parts, layoutOf(parts, 4)).id, 'auto', 'The automatic slide uses OPF auto');
  const {imported} = await read(output);
  assert.ok(isDeepStrictEqual(imported, deck), JSON.stringify(imported.slides.map(slide => [slide.layout, slide.design])));
  checked++;
}

// ---- 9. A damaged layout tag is reported and the layout read as foreign; the stored layout still restores.
{
  const deck = {name: 'Damaged', catalogs: {custom: {layouts: {pillars: templates.pillars}}}, slides: [{layout: 'pillars', title: 'One', blocks: [{text: 'A'}]}]};
  const {entries: parts} = await exportDeck(deck);
  const tagPath = Object.keys(parts).find(path => /^ppt\/tags\/opfLayout\d+\.xml$/.test(path));
  const {imported, reports} = await read(mutate(parts, {[tagPath]: xml => xml.replace(/val="[^"]+"/, 'val="7B7D"')}));
  assert.ok(reports.some(item => item.code === 'invalid-layout-provenance'));
  assert.ok(isDeepStrictEqual(imported, deck));
  checked++;
}

// ---- 10. Automatic slides use the dedicated OPF auto layout independently of host catalogs.
{
  const deck = {name: 'Classic', slides: [{title: 'Title', subtitle: 'Subtitle'}, {title: 'Text', text: 'Body.'}, {title: 'Auto', blocks: [{image: {src: square}}]}]};
  const {entries: parts} = await exportDeck(deck);
  assert.equal(layoutParts(parts).length, 2);
  assert.equal(layoutTag(parts, layoutOf(parts, 3)).id, 'auto');
  assert.match(text(parts, 'ppt/slides/slide3.xml'), /<p:ph type="title"\/>/);
  // Registering v2 templates exposes the templates and OPF auto on automatic slides. This is the intentional 0.19 contract.
  const registered = await exportDeck(deck, {catalogs: [gallery2, defaultCatalog]});
  assert.equal(layoutParts(registered.entries).length, templateIds.length + 2, 'Every authoritative template plus the master layout and OPF auto');
  assert.equal(layoutTag(registered.entries, layoutOf(registered.entries, 3)).id, 'auto');
  checked++;
}

// ---- 11. OPF 0.35 standard region names: a 0.34 file. A block pinned to an old name (chart-beside's `notes`, now `aside`) comes
// back as written; the pin is opf/region-unknown and the block binds by kind, to the same region. An OPF_LAYOUT_V1 tag whose region
// map names the old regions (`chart`, `notes`) imports without a finding or a pin: no region of the record has those names.
{
  const record = templates['chart-beside'];
  const chart = {chart: {type: 'bar', data: {columns: ['Quarter', 'Value'], rows: [['Q1', 1], ['Q2', 2]]}}};
  const deck = {name: 'Old pin', catalogs: {custom: {layouts: {'chart-beside': record}}},
    slides: [{layout: 'chart-beside', title: 'Revenue', blocks: [chart, {region: 'notes', text: 'Up a third.', surface: 'none'}]}]};
  const {bytes: output} = await exportDeck(deck);
  const {imported} = await read(output);
  assert.equal(imported.slides[0].blocks[1].region, 'notes', 'the old pin is kept as written');
  const findings = validate(imported).findings.filter(finding => finding.ruleId === 'opf/region-unknown');
  assert.deepEqual(findings.map(finding => finding.path), ['/slides/0/blocks/1/region'], JSON.stringify(findings));
  const composed = composeSlide(imported.slides[0], {layout: record});
  assert.deepEqual(composed.items.filter(item => item.path.includes('.blocks.')).map(item => [item.field, item.region]), [['chart', 'body'], ['text', 'aside']]);
  // The same slide without provenance, its layout tag rewritten as 0.34 wrote it.
  const {entries: parts} = await exportDeck({...deck, slides: [{...deck.slides[0], blocks: [chart, {text: 'Up a third.', surface: 'none'}]}]}, {provenance: false});
  const layout = layoutOf(parts, 1), tag = layoutTag(parts, layout);
  const rid = text(parts, layout).match(/<\/p:spTree><p:custDataLst><p:tags r:id="([^"]+)"\/><\/p:custDataLst>/)[1];
  const tagPath = resolvePart(layout, relationships(parts, layout).find(item => item.id === rid).target);
  assert.deepEqual(Object.values(tag.regions).sort(), ['aside', 'body']);
  const old = {...tag, regions: Object.fromEntries(Object.entries(tag.regions).map(([idx, name]) => [idx, {body: 'chart', aside: 'notes'}[name]]))};
  const hex = Buffer.from(JSON.stringify(old)).toString('hex');
  const rewritten = mutate(parts, {[tagPath]: xml => xml.replace(/(name="OPF_LAYOUT_V1" val=")([^"]+)"/, (_, head, value) => `${head}${/[A-F]/.test(value) ? hex.toUpperCase() : hex}"`)});
  assert.deepEqual(layoutTag(unzipSync(rewritten), layout).regions, old.regions);
  const {imported: plain, reports} = await read(rewritten);
  assert.equal(plain.slides[0].layout, 'chart-beside');
  assert.deepEqual(plain.slides[0].blocks.map(block => block.type), ['chart', 'text'], 'both blocks come back, bound by kind');
  assert.ok((plain.slides[0].blocks ?? []).every(block => block.region === undefined), JSON.stringify(plain.slides[0]));
  assert.deepEqual(reports.filter(report => /layout tag/i.test(report.message ?? '')), [], 'the old region map is not a damaged tag');
  checked++;
}

// ---- 12. OPF 0.35 removed the gallery's flow and vertical-flow layouts: a 0.34 file whose slide is on one of them (its stored layout,
// or only its slide layout's OPF_LAYOUT_V1 tag without provenance) imports on process or vertical-process; a stored layout reports
// layout-renamed. Built here by writing the 0.34 ids into a current export's tags.
{
  const catalogs = [defaultCatalog];
  const hexOf = (value, like) => { const hex = Buffer.from(JSON.stringify(value)).toString('hex'); return /[A-F]/.test(like) ? hex.toUpperCase() : hex; };
  // VPR-1 (the owner's choice of 2026-11-24): three vertical steps are drawn as OPF's own design, editable shapes that a file without
  // OPF's tags cannot read back as a list; two are still PowerPoint's Vertical Process, which reads back from its data model either way.
  for (const [old, current, list] of [['flow', 'process', ['Plan', 'Build', 'Ship']], ['vertical-flow', 'vertical-process', ['Plan', 'Ship']]]) {
    const deck = {name: 'A 0.34 layout', slides: [{layout: current, title: 'Steps', list: list}]};
    for (const provenance of ['full', false]) {
      const {entries: parts} = await exportDeck(deck, {catalogs, provenance});
      const layout = layoutOf(parts, 1), tag = layoutTag(parts, layout);
      assert.deepEqual([tag.id, tag.group, tag.reference], [current, 'default', current]);
      const rid = text(parts, layout).match(/<\/p:spTree><p:custDataLst><p:tags r:id="([^"]+)"\/><\/p:custDataLst>/)[1];
      const edits = {[resolvePart(layout, relationships(parts, layout).find(item => item.id === rid).target)]: xml => xml.replace(/(name="OPF_LAYOUT_V1" val=")([^"]+)"/, (_, head, value) => `${head}${hexOf({...tag, id: old, reference: old}, value)}"`)};
      for (const path of Object.keys(parts).filter(name => /^ppt\/tags\//.test(name) && /name="OPF_SLIDE_V1"/.test(text(parts, name))))
        edits[path] = xml => xml.replace(/(name="OPF_SLIDE_V1" val=")([^"]+)"/, (_, head, value) => {
          const record = JSON.parse(Buffer.from(value, 'hex').toString('utf8'));
          assert.equal(record.layout, current);
          return `${head}${hexOf({...record, layout: old}, value)}"`;
        });
      assert.equal(Object.keys(edits).length, provenance === 'full' ? 2 : 1, `${old} ${provenance}: the tags written`);
      const {imported, reports} = await read(mutate(parts, edits), {catalogs});
      assert.equal(imported.slides[0].layout, current, `${old} ${provenance}`);
      assert.deepEqual(imported.slides[0].list ?? imported.slides[0].blocks?.[0]?.list, list);
      assert.deepEqual(reports.filter(report => report.code === 'layout-renamed').map(report => report.path), provenance === 'full' ? ['slides.0.layout'] : [], `${old} ${provenance}: ${JSON.stringify(reports)}`);
      assert.deepEqual(reports.filter(report => report.code === 'unresolved-reference' || /layout tag/i.test(report.message ?? '')), []);
    }
  }
  checked++;
}

// ---- 13. OPF 0.35 design.title.position. A record that sets `start` (cycle) gets a slide layout with its title placeholder beside the body:
// the start column of two fifths, the body beside it, the slide's title bound to it at its own geometry. A slide that sets `start` on a
// record that does not (list) keeps the layout's title on top and its own title shape beside the body. A right-to-left slide that is the
// first on its layout (matrix) puts the layout's title column at the right; design.mirror on the slide moves only the slide's own title.
// The deck's and the slide's titlePosition round-trip. A 0.34 file's agenda-split slide (stored layout or slide-layout tag) imports
// on agenda with design.title.position start.
{
  const catalogs = [defaultCatalog];
  const deck = {name: 'Title position', design: {title: { position: 'top' }}, slides: [
    {layout: 'cycle', title: 'A review loop', blocks: [{list: ['Plan', 'Build', 'Measure', 'Learn']}]},
    {layout: 'list', design: {title: { position: 'start' }}, title: 'Three parts', blocks: [{list: ['Define the problem', 'Review the evidence', 'Agree the decision']}]},
    {layout: 'matrix', language: 'ar', title: 'أربعة أجزاء', blocks: [{list: ['الأول', 'الثاني', 'الثالث', 'الرابع']}]},
    {layout: 'vertical-process', design: {mirror: true}, title: 'Steps in order', blocks: [{list: ['Draft', 'Review', 'Approve']}]},
  ]};
  // The deck's own `top` is a deck value: it would win over the records, so this deck says it only to round-trip it on a copy.
  const {entries: parts} = await exportDeck({...deck, design: {}}, {catalogs});
  const EMU = 9525, padding = 0.08 * 720, gap = 720 / 30, content = 1280 - 2 * padding, column = (content - gap) * 2 / 5;
  const near = (actual, expected, label) => assert.ok(Math.abs(actual / EMU - expected) <= 1, `${label}: ${actual / EMU} vs ${expected}`);
  const titleOf = number => placeholders(text(parts, `ppt/slides/slide${number}.xml`)).find(shape => shape.type === 'title');
  const layoutBoxes = number => { const shapes = placeholders(text(parts, layoutOf(parts, number))); return {title: shapes.find(shape => shape.type === 'title').box, body: shapes.find(shape => shape.idx !== undefined && !['dt', 'ftr', 'sldNum'].includes(shape.type)).box}; };
  const cycle = layoutBoxes(1), list = layoutBoxes(2), matrix = layoutBoxes(3), vertical = layoutBoxes(4);
  near(cycle.title[0], padding, 'cycle title x'); near(cycle.title[2], column, 'cycle title width'); near(cycle.body[0], padding + column + gap, 'cycle body x');
  near(list.title[2], content, 'list layout title across the slide');
  near(matrix.title[0], padding + content - column, 'matrix (rtl) title at the right'); near(matrix.body[0], padding, 'matrix (rtl) body at the left');
  near(vertical.title[0], padding, 'vertical-process layout title at the left');
  near(titleOf(1).box[0], padding, 'cycle slide title'); near(titleOf(1).box[2], column, 'cycle slide title width');
  near(titleOf(2).box[0], padding, 'the slide override: title in the start column'); near(titleOf(2).box[2], column, 'the slide override: title width');
  near(titleOf(3).box[0], padding + content - column, 'rtl slide title at the right');
  near(titleOf(4).box[0], padding + content - column, 'mirrored slide title at the right');
  // The deck's and the slide's titlePosition come back.
  const {bytes} = await exportDeck(deck, {catalogs});
  const {imported} = await read(bytes, {catalogs});
  assert.equal(imported.design.title?.position, 'top');
  assert.equal(imported.slides[1].design.title?.position, 'start');
  // A 0.34 agenda-split slide: the agenda export with the 0.34 id written into its tags.
  const hexOf = (value, like) => { const hex = Buffer.from(JSON.stringify(value)).toString('hex'); return /[A-F]/.test(like) ? hex.toUpperCase() : hex; };
  const old34 = {name: 'A 0.34 layout', slides: [{layout: 'agenda', title: 'Three parts', list: ['Plan', 'Build', 'Ship']}]};
  for (const provenance of ['full', false]) {
    const {entries: agendaParts} = await exportDeck(old34, {catalogs, provenance});
    const layout = layoutOf(agendaParts, 1), tag = layoutTag(agendaParts, layout);
    const rid = text(agendaParts, layout).match(/<\/p:spTree><p:custDataLst><p:tags r:id="([^"]+)"\/><\/p:custDataLst>/)[1];
    const edits = {[resolvePart(layout, relationships(agendaParts, layout).find(item => item.id === rid).target)]: xml => xml.replace(/(name="OPF_LAYOUT_V1" val=")([^"]+)"/, (_, head, value) => `${head}${hexOf({...tag, id: 'agenda-split', reference: 'agenda-split'}, value)}"`)};
    for (const path of Object.keys(agendaParts).filter(name => /^ppt\/tags\//.test(name) && /name="OPF_SLIDE_V1"/.test(text(agendaParts, name))))
      edits[path] = xml => xml.replace(/(name="OPF_SLIDE_V1" val=")([^"]+)"/, (_, head, value) => `${head}${hexOf({...JSON.parse(Buffer.from(value, 'hex').toString('utf8')), layout: 'agenda-split'}, value)}"`);
    const {imported: back, reports} = await read(mutate(agendaParts, edits), {catalogs});
    assert.equal(back.slides[0].layout, 'agenda', `agenda-split ${provenance}`);
    assert.deepEqual(back.slides[0].design, {title: { position: 'start' }}, `agenda-split ${provenance}: the title beside the list`);
    const renamed = reports.filter(report => report.code === 'layout-renamed');
    assert.deepEqual(renamed.map(report => report.path), provenance === 'full' ? ['slides.0.layout'] : [], JSON.stringify(reports));
    if (provenance === 'full') assert.match(renamed[0].message, /design\.title\.position start/);
  }
  checked++;
}

console.log(`Template layouts passed (${checked}): ${templateIds.length} authoritative templates as native slide layouts (placeholder per area, types, geometry, OPF_LAYOUT_V1, schema order), every reachable template in catalog order on every master, bound placeholder objects, embedded and registered round trips, region pins, list columns, Change Layout, a slide added in PowerPoint, no provenance, furniture variants, a damaged tag, automatic titleOnly layouts, the 0.34 layout ids and titlePosition.`);
