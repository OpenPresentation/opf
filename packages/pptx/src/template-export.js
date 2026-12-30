// OPF 0.40 (opf#1950): `toPotx`, a deck's design as a PowerPoint template. A PowerPoint template states a design in its slide master and
// layouts, and the exporter already writes both, for the slides it is given; so each layout of the deck gets two sample slides, which makes
// everything the design repeats (footers, logos, decoration) shared. What the exporter keeps on a slide, a cover's logo or the rule by its
// title, moves to the layout; then the samples go, and one empty title slide stays, as PowerPoint's own templates open.
import {catalogRecords} from '@openpresentation/opf';
import {gallery} from '@openpresentation/gallery';
import {encodeTextTag} from './code-provenance.js';
import {readLayoutTag} from './template-layouts.js';
import {packageLayouts, PROVEN_KEYS, templateDrawings, TEMPLATE_TAG} from './template-probe.js';

const dec = new TextDecoder(), enc = new TextEncoder();
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NAMESPACES = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const MAIN = 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml', TEMPLATE = MAIN.replace('presentation.main', 'template.main');
// What a template says of a deck: how its slides look. Its author, audience, sources and content stay behind.
const DESIGN_KEYS = ['$schema', 'name', 'language', 'organization', 'design', 'catalogs', 'assets'];
const FURNITURE = new Set(['dt', 'ftr', 'sldNum']);
const SAMPLES = 2;
// Prose: a lone short text would be drawn as the slide's message, on a ground of its own.
const PROSE = 'This text stands where the slide will hold its own words. It runs on for a few lines, as the text of a slide does, so that the layout is drawn the way it looks in use, with its own ground, its own type and its own place on the slide for every part of it.';

const attribute = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag ?? '')?.[1];
const relsOf = path => path.replace(/([^/]+)$/, '_rels/$1.rels');
const resolve = (from, target) => {
  if (target.startsWith('/')) return target.slice(1);
  const parts = from.split('/').slice(0, -1);
  for (const segment of target.split('/')) segment === '..' ? parts.pop() : segment !== '.' && parts.push(segment);
  return parts.join('/');
};
const relationshipsOf = (read, path) => [...read(relsOf(path)).matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => ({id: attribute(tag, 'Id'), type: attribute(tag, 'Type')?.split('/').at(-1),
  external: attribute(tag, 'TargetMode') === 'External', path: resolve(path, attribute(tag, 'Target') ?? ''), tag}));

/** The deck whose slides show each of its layouts twice, and the layouts in that order. */
export function sampleDeck(deck, catalogs) {
  const layouts = catalogRecords(deck, 'layouts', {catalogs: catalogs ?? [gallery]});
  const slides = layouts.flatMap(({reference, record}) => {
    const holdsBody = (entries = []) => entries.some(entry => entry.regions ? holdsBody(entry.regions) : !['title', 'subtitle'].includes(entry.name));
    const opens = ['title', 'section'].includes(record.type), subtitle = record.regions?.some(({name}) => name === 'subtitle');
    const body = !opens && holdsBody(record.regions);
    return Array.from({length: SAMPLES}, () => ({layout: reference, title: 'Title', ...(opens && subtitle ? {subtitle: 'Subtitle'} : {}), ...(body ? {blocks: [{type: 'text', text: PROSE}]} : {})}));
  });
  const kept = Object.fromEntries(DESIGN_KEYS.filter(key => deck[key] !== undefined).map(key => [key, deck[key]]));
  // The pictures of the slides are content; those the design names go along.
  if (kept.assets) {
    const {assets, ...rest} = kept, named = new Set();
    const add = value => { for (const [, id] of JSON.stringify(value).matchAll(/"asset:([^"]+)"/g)) if (!named.has(id) && Object.hasOwn(assets, id)) { named.add(id); add(assets[id]); } };
    add(rest);
    if (named.size) kept.assets = Object.fromEntries(Object.entries(assets).filter(([id]) => named.has(id))); else delete kept.assets;
  }
  return {deck: {...kept, slides}, layouts};
}

// A layout's own words start where its logo and title rule do, so its text placeholders have no inner margin at the sides.
const TEXT_PLACEHOLDER = /<p:ph\b(?![^>]*\btype="(?:pic|ftr|sldNum|dt|hdr)")/;
const SHAPES = /<p:(sp|pic|cxnSp|grpSp)>[\s\S]*?<\/p:\1>/g;
const LAYOUT_SHAPE = /^OPF (?:logo|title rule)\b/;
const nameOf = shape => attribute(/<p:cNvPr\b[^>]*>/.exec(shape)?.[0], 'name') ?? '';
const withoutTags = xml => xml.replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '');

/** The package of a sample deck (path to bytes) as the package of a template. */
export function templatePackage(entries, layouts, design = {}) {
  const output = {...entries}, read = path => (output[path] ? dec.decode(output[path]) : ''), write = (path, xml) => { output[path] = enc.encode(xml); };
  const root = 'ppt/presentation.xml', rootRels = relationshipsOf(read, root);
  const slides = [...read(root).matchAll(/<p:sldId\b[^>]*>/g)].map(([tag]) => rootRels.find(({id}) => id === attribute(tag, 'r:id')).path);
  const layoutOf = path => relationshipsOf(read, path).find(({type}) => type === 'slideLayout').path;
  const samples = layouts.map((layout, index) => ({...layout, slide: slides[index * SAMPLES], part: layoutOf(slides[index * SAMPLES])}));
  for (const {slide, part} of samples) moveToLayout({read, write}, slide, part);

  // The title slide: the placeholders of the first cover, empty, with the footer and number the design shows.
  const start = samples.find(({record}) => record.type === 'title') ?? samples[0], first = slides[0];
  const furniture = [...read(start.slide).matchAll(SHAPES)].map(([shape]) => shape).filter(shape => FURNITURE.has(attribute(/<p:ph\b[^>]*>/.exec(shape)?.[0], 'type')));
  const open = [...read(start.part).matchAll(SHAPES)].map(([shape]) => /<p:ph\b[^>]*>/.exec(shape)?.[0]).filter(tag => tag && !FURNITURE.has(attribute(tag, 'type')));
  const names = {ctrTitle: 'Title', title: 'Title', subTitle: 'Subtitle', pic: 'Picture', ftr: 'Footer', sldNum: 'Slide Number', dt: 'Date'};
  const label = (tag, id) => `${names[attribute(tag, 'type')] ?? 'Content'} Placeholder ${id - 1}`;
  const shapes = [...open.map((tag, index) => `<p:sp><p:nvSpPr><p:cNvPr id="${index + 2}" name="${label(tag, index + 2)}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${tag}</p:nvPr></p:nvSpPr><p:spPr/>${attribute(tag, 'type') === 'pic' ? '' : '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr/></a:p></p:txBody>'}</p:sp>`),
    ...furniture.map((shape, index) => withoutTags(shape).replace(/<p:cNvPr\b[^>]*?(\/?)>/, (_, end) => { const id = open.length + index + 2; return `<p:cNvPr id="${id}" name="${label(/<p:ph\b[^>]*>/.exec(shape)[0], id)}"${end}>`; }))];
  write(first, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld ${NAMESPACES}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
  write(relsOf(first), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="/${start.part}"/></Relationships>`);

  // The presentation keeps that slide, and the record of the deck's design.
  const dropped = new Set(rootRels.filter(({type, path}) => type === 'slide' && path !== first).map(({id}) => id));
  write(root, read(root).replace(/<p:sldId\b[^>]*\/>/g, tag => (dropped.has(attribute(tag, 'r:id')) ? '' : tag)));
  write(relsOf(root), read(relsOf(root)).replace(/<Relationship\b[^>]*>/g, tag => (dropped.has(attribute(tag, 'Id')) ? '' : tag)));
  dropPlainLayouts(output, {read, write}, samples.map(({part}) => part));
  orderLayouts({read, write}, samples.map(({part}) => part), Object.keys(output));
  for (const {part} of samples) write(part, read(part).replace(SHAPES, shape => (TEXT_PLACEHOLDER.test(shape) ? shape.replace(/<a:bodyPr\b(?:(?! [lr]Ins=)[^>])*?(?=\/?>)/, '$& lIns="0" rIns="0"') : shape)));
  const app = 'docProps/app.xml';
  if (output[app]) write(app, read(app).replace(/<Slides>\d+/, '<Slides>1').replace(/<Paragraphs>\d+/, '<Paragraphs>0').replace(/<HeadingPairs>[\s\S]*?<\/HeadingPairs>/, '').replace(/<TitlesOfParts>[\s\S]*?<\/TitlesOfParts>/, ''));

  // Beside that record: what it does not hold of the design, with the places of all drawings as evidence that they are still these.
  const tags = rootRels.find(({type}) => type === 'tags')?.path;
  if (tags && output[tags]) {
    const record = {v: 1, design: Object.fromEntries(Object.entries(design).filter(([key]) => !PROVEN_KEYS.includes(key))), masters: templateDrawings(output),
      layouts: Object.fromEntries(packageLayouts(output).map(({path}) => [readLayoutTag(output, path), path]).filter(([tag]) => tag).map(([tag, path]) => [`${tag.group}:${tag.id}`, templateDrawings(output, path)]))};
    write(tags, read(tags).replace('</p:tagLst>', `<p:tag name="${TEMPLATE_TAG}" val="${encodeTextTag(record)}"/></p:tagLst>`));
  }

  // Only what the template still uses.
  const used = new Set(['[Content_Types].xml', '_rels/.rels']);
  const visit = path => {
    if (used.has(path) || !output[path]) return;
    used.add(path);
    if (!output[relsOf(path)]) return;
    used.add(relsOf(path));
    for (const relationship of relationshipsOf(read, path)) if (!relationship.external) visit(relationship.path);
  };
  for (const [tag] of read('_rels/.rels').matchAll(/<Relationship\b[^>]*>/g)) visit(attribute(tag, 'Target').replace(/^\//, ''));
  for (const path of Object.keys(output)) if (!used.has(path)) delete output[path];
  write('[Content_Types].xml', templateTypes(read('[Content_Types].xml')).replace(/<Override\b[^>]*>/g, tag => (output[attribute(tag, 'PartName').slice(1)] ? tag : '')));
  return output;
}

/** The content types of a presentation as those of a template. */
export const templateTypes = xml => xml.replace(MAIN, TEMPLATE);

// The ground of a sample slide, and its shapes that belong to the layout, on the layout, with the pictures they use.
function moveToLayout({read, write}, slide, part) {
  const source = read(slide), relationships = relationshipsOf(read, slide);
  let xml = read(part), rels = read(relsOf(part)), number = 0;
  const move = moved => moved.replace(/\br:(embed|link)="([^"]+)"/g, (_, kind, id) => {
    const relationship = relationships.find(item => item.id === id), next = `rIdOpfTemplate${number += 1}`;
    rels = rels.replace('</Relationships>', `<Relationship Id="${next}" Type="${REL}/image" Target="${relationship.external ? attribute(relationship.tag, 'Target') : `/${relationship.path}`}"${relationship.external ? ' TargetMode="External"' : ''}/></Relationships>`);
    return `r:${kind}="${next}"`;
  });
  const ground = /<p:bg>[\s\S]*?<\/p:bg>/.exec(source)?.[0];
  if (ground) xml = xml.replace(/<p:bg>[\s\S]*?<\/p:bg>/, '').replace(/(<p:cSld\b[^>]*>)/, (_, open) => `${open}${move(ground)}`);
  const colors = /<p:clrMapOvr>[\s\S]*?<\/p:clrMapOvr>/.exec(source)?.[0];
  if (colors?.includes('overrideClrMapping')) xml = xml.includes('<p:clrMapOvr>') ? xml.replace(/<p:clrMapOvr>[\s\S]*?<\/p:clrMapOvr>/, () => colors) : xml.replace('</p:cSld>', () => `</p:cSld>${colors}`);
  let id = Math.max(1, ...[...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => Number(match[1])));
  const shapes = [...source.matchAll(SHAPES)].map(([shape]) => shape).filter(shape => LAYOUT_SHAPE.test(nameOf(shape)))
    .map(shape => move(withoutTags(shape)).replace(/<p:nvPr\s*\/>|<p:nvPr>\s*<\/p:nvPr>/, '<p:nvPr userDrawn="1"/>').replace(/(<p:cNvPr\b[^>]*?\bid=")\d+(")/g, (_, before, after) => `${before}${id += 1}${after}`));
  if (shapes.length) xml = xml.replace('</p:grpSpPr>', () => `</p:grpSpPr>${shapes.join('')}`);
  const heading = [...source.matchAll(SHAPES)].map(([shape]) => shape).find(shape => /^OPF heading \S*\.title\b/.test(nameOf(shape)));
  write(part, arrangeTitle(xml, boxOf(heading)));
  write(relsOf(part), rels);
}

const PLACE = /(<a:off x=")(-?\d+)(" y=")(-?\d+)("\s*\/>\s*<a:ext cx=")(\d+)(" cy=")(\d+)(")/;
const boxOf = shape => { const match = PLACE.exec(shape ?? ''); return match ? {x: Number(match[2]), y: Number(match[4]), w: Number(match[6]), h: Number(match[8])} : undefined; };
const POINT = 12700, LOGO_GAP = 18 * POINT, TITLE_GAP = 9 * POINT, TITLE_LINES = 2, LINE = 1.2;
// In a column beside a picture a title gets three lines, at a size that puts about 17 letters on each (0.53 em a letter).
const COLUMN_LINES = 3, COLUMN_LETTERS = 17, LETTER = 0.53;

// On a slide the logo, the rule and the title know of each other, and the rule follows the title's lines. On a layout each has a fixed
// place: the title's box starts below the logo, holds two lines (three in a column), and the rule sits at its edge, so that no title runs through either.
function arrangeTitle(xml, heading) {
  const shapes = [...xml.matchAll(SHAPES)].map(([shape]) => ({shape, box: boxOf(shape), type: attribute(/<p:ph\b[^>]*>/.exec(shape)?.[0], 'type'), open: /<p:ph\b/.test(shape)})).filter(({box}) => box);
  const named = pattern => shapes.find(({shape, open}) => !open && pattern.test(nameOf(shape)));
  const title = shapes.find(({type}) => ['ctrTitle', 'title'].includes(type)), logo = named(/^OPF logo\b/), rule = named(/^OPF title rule\b/);
  if (!title) return xml;
  const across = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w, bottom = box => box.y + box.h;
  const was = {...title.box}, box = title.box;
  const picture = shapes.find(({type}) => type === 'pic');
  if (logo && picture && across(logo.box, picture.box) && logo.box.y < bottom(picture.box) && picture.box.y < bottom(logo.box)) logo.box.x = box.x;
  const above = rule && heading && rule.box.y < heading.y, gap = above ? heading.y - rule.box.y : 0;
  const limit = (logo && across(logo.box, box) ? bottom(logo.box) + LOGO_GAP : Math.min(box.y, rule?.box.y ?? box.y)) + gap;
  const next = shapes.filter(item => item.open && item !== title && item.type !== 'pic' && item.box.y >= was.y && across(item.box, was)).sort((a, b) => a.box.y - b.box.y)[0];
  const anchor = /<a:bodyPr\b[^>]*\banchor="(\w+)"/.exec(title.shape)?.[1] ?? 't';
  const drawn = Number(/<a:lvl1pPr\b[\s\S]*?\bsz="(\d+)"/.exec(title.shape)?.[1] ?? 0) / 100, most = Math.floor(box.w / POINT / COLUMN_LETTERS / LETTER);
  const column = drawn > most, size = column ? most : drawn, lines = Math.round(size * LINE * (column ? COLUMN_LINES : TITLE_LINES) * POINT);
  if (column) title.shape = title.shape.replace(/(<a:lvl1pPr\b[\s\S]*?\bsz=")\d+/, (_, before) => before + size * 100);
  if (anchor === 't') {
    box.y = Math.max(box.y, limit);
    box.h = Math.max(box.h, lines);
    const over = next ? bottom(box) + TITLE_GAP - next.box.y : 0;
    if (over > 0 && over < next.box.h) { next.box.y += over; next.box.h -= over; }
  } else {
    const end = bottom(box);
    // A title in the middle with a line under it stands on that line, as the two do on a slide.
    const stands = anchor === 'b' || (rule && next !== undefined);
    if (stands && anchor !== 'b') title.shape = title.shape.replace(/(<a:bodyPr\b[^>]*\banchor=")\w+/, '$1b');
    if (above && lines) { box.y = Math.round(stands ? end - lines : box.y + (box.h - lines) / 2); box.h = lines; }
    if (box.y < limit) { box.h -= limit - box.y; box.y = limit; }
  }
  if (rule && heading) {
    const {box: line} = rule, right = Math.abs(line.x + line.w - heading.x - heading.w) < POINT, left = Math.abs(line.x - heading.x) < POINT;
    line.x = left ? box.x : right ? box.x + box.w - line.w : Math.round(box.x + (box.w - line.w) / 2);
    line.y = above ? box.y - gap : Math.min(bottom(box), next ? next.box.y - line.h : Infinity);
  }
  // A longer title shrinks to these lines, as in PowerPoint's own templates.
  title.shape = title.shape.replace(/<a:bodyPr\b([^>]*?)(?:\/>|>[\s\S]*?<\/a:bodyPr>)/, '<a:bodyPr$1><a:normAutofit/></a:bodyPr>');
  const placed = new Map(shapes.map(({shape, box: {x, y, w, h}}) => [nameOf(shape), shape.replace(PLACE, (_, a, _x, b, _y, c, _w, d, _h, e) => `${a}${x}${b}${y}${c}${w}${d}${h}${e}`)]));
  return xml.replace(SHAPES, shape => placed.get(nameOf(shape)) ?? shape);
}

// Where the design draws something behind the slides of a layout, the exporter writes that layout beside the plain one ("Agenda 2" beside
// "Agenda"). A template offers the one its slides look like, under the layout's own name.
function dropPlainLayouts(output, {read, write}, used) {
  const nameOfLayout = xml => attribute(/<p:cSld\b[^>]*>/.exec(xml)?.[0], 'name'), keyOf = path => { const tag = readLayoutTag(output, path); return tag && `${tag.group}:${tag.id}`; };
  const drawn = new Map(used.map(path => [keyOf(path), path]).filter(([key]) => key));
  for (const master of Object.keys(output).filter(path => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(path))) {
    const plain = relationshipsOf(read, master).filter(({type, path}) => type === 'slideLayout' && !used.includes(path) && drawn.has(keyOf(path)));
    for (const {path} of plain) { const kept = drawn.get(keyOf(path)), name = nameOfLayout(read(path)); write(kept, read(kept).replace(/(<p:cSld\b[^>]*\bname=")[^"]*/, (_, before) => before + name)); }
    const ids = new Set(plain.map(({id}) => id));
    write(master, read(master).replace(/<p:sldLayoutId\b[^>]*\/>/g, tag => (ids.has(attribute(tag, 'r:id')) ? '' : tag)));
    write(relsOf(master), read(relsOf(master)).replace(/<Relationship\b[^>]*>/g, tag => (ids.has(attribute(tag, 'Id')) ? '' : tag)));
  }
}

// The layouts in the order of the catalog, which starts with the covers; PowerPoint lists them in this order.
function orderLayouts({read, write}, order, paths) {
  for (const master of paths.filter(path => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(path))) {
    const targets = new Map(relationshipsOf(read, master).map(({id, path}) => [id, path]));
    const place = tag => { const at = order.indexOf(targets.get(attribute(tag, 'r:id'))); return at < 0 ? order.length : at; };
    write(master, read(master).replace(/(<p:sldLayoutIdLst>)([\s\S]*?)(<\/p:sldLayoutIdLst>)/, (_, open, list, close) => `${open}${list.match(/<p:sldLayoutId\b[^>]*\/>/g).sort((a, b) => place(a) - place(b)).join('')}${close}`));
  }
}
