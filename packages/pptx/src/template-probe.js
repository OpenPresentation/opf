// OPF 0.40 (opf#1950): a PowerPoint template read as a deck. A template states its design in its slide layouts, and the importer reads
// slides; so each layout becomes one slide whose placeholders hold a named sample, in a package of its own (`probePackage`). What the
// importer makes of such a slide (its regions, the look of its title, its ground, the drawings behind it) is what the layout says.

import {decodeTextTag} from './code-provenance.js';
import {recordHash} from './template-layouts.js';

const dec = new TextDecoder(), enc = new TextEncoder();
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPES = {
  presentation: 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml',
  slide: 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml',
};
const NAMESPACES = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const FURNITURE = new Set(['dt', 'ftr', 'sldNum', 'hdr', 'sldImg']);
const HEADINGS = new Set(['title', 'ctrTitle', 'subTitle']);
/** The first line of each sample: `opf-sample-<placeholder number>`. */
export const SAMPLE = 'opf-sample-';
const SAMPLE_PICTURE = 'ppt/media/opfTemplateSample.png';
/** The sample picture, one gray pixel, in base64. */
export const SAMPLE_PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==';

const attribute = (tag, name) => unescape(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`).exec(tag)?.[1]);
const unescape = value => value?.replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (_, hex, decimal) => String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal)))
  .replace(/&(lt|gt|quot|apos|amp);/g, (_, name) => ({lt: '<', gt: '>', quot: '"', apos: "'", amp: '&'})[name]);
const escape = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const relsOf = path => path.replace(/([^/]+)$/, '_rels/$1.rels');
const resolve = (from, target) => {
  if (target.startsWith('/')) return target.slice(1);
  const parts = from.split('/').slice(0, -1);
  for (const segment of target.split('/')) segment === '..' ? parts.pop() : segment !== '.' && parts.push(segment);
  return parts.join('/');
};

const readerOf = entries => path => (entries[path] ? dec.decode(entries[path]) : '');
/** The parts a part relates to by one relationship type, by relationship id. */
function related(entries, path, type) {
  return new Map([...readerOf(entries)(relsOf(path)).matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => tag)
    .filter(tag => attribute(tag, 'Type')?.endsWith(`/${type}`) && attribute(tag, 'TargetMode') !== 'External')
    .map(tag => [attribute(tag, 'Id'), resolve(path, attribute(tag, 'Target'))]).filter(([, target]) => entries[target]));
}

/** The slide layouts of a package in the order PowerPoint lists them: its masters in turn, each with its layouts. */
export function packageLayouts(entries) {
  const read = readerOf(entries), result = [], root = 'ppt/presentation.xml';
  const ordered = (path, list, type) => {
    const targets = related(entries, path, type);
    return [...read(path).matchAll(new RegExp(`<p:${list}\\b[^>]*>`, 'g'))].map(([tag]) => targets.get(attribute(tag, 'r:id'))).filter(Boolean);
  };
  for (const [number, master] of ordered(root, 'sldMasterId', 'slideMaster').entries()) {
    for (const path of ordered(master, 'sldLayoutId', 'slideLayout')) {
      const xml = read(path);
      const placeholders = [...xml.matchAll(/<p:(sp|pic|graphicFrame)\b[\s\S]*?<\/p:\1>/g)].map(([shape]) => ({tag: /<p:ph\b[^>]*>/.exec(shape)?.[0], size: /<a:ext cx="(\d+)" cy="(\d+)"/.exec(shape)})).filter(({tag}) => tag)
        .map(({tag, size}) => ({type: attribute(tag, 'type') ?? 'obj', idx: attribute(tag, 'idx') ?? '0', vertical: attribute(tag, 'orient') === 'vert', area: size ? size[1] * size[2] : Infinity})).filter(({type}) => !FURNITURE.has(type));
      result.push({path, master: number, name: attribute(/<p:cSld\b[^>]*>/.exec(xml)?.[0] ?? '', 'name')?.trim() || undefined, type: attribute(/<p:sldLayout\b[^>]*>/.exec(xml)?.[0] ?? '', 'type') ?? 'cust', placeholders});
    }
  }
  return result;
}

const sampleXml = ({type, idx}, number) => {
  const head = `<p:cNvPr id="${number + 2}" name="${SAMPLE}${number}" descr="${SAMPLE}${number}"/>`;
  const ph = `<p:nvPr><p:ph${type === 'obj' ? '' : ` type="${escape(type)}"`}${idx === '0' ? '' : ` idx="${escape(idx)}"`}/></p:nvPr>`;
  if (type === 'pic') return `<p:pic><p:nvPicPr>${head}<p:cNvPicPr/>${ph}</p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr/></p:pic>`;
  return `<p:sp><p:nvSpPr>${head}<p:cNvSpPr/>${ph}</p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${(HEADINGS.has(type) ? [''] : ['', ' two']).map(more => `<a:p><a:r><a:rPr/><a:t>${SAMPLE}${number}${more}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;
};

/** The package with one sample slide for each layout, in place of its own slides. */
export function probePackage(entries, layouts) {
  const read = readerOf(entries), root = 'ppt/presentation.xml', result = {};
  // The records OPF writes: of the deck's design, and of the layouts that are still as OPF wrote them.
  const record = layouts.some(({written}) => written), kept = new Set([...(record ? related(entries, root, 'tags').values() : []), ...layouts.filter(({written}) => written).flatMap(({path}) => [...related(entries, path, 'tags').values()])]);
  const own = /^ppt\/(?:slides|notesSlides|comments|tags|customXml)\//;
  for (const [path, bytes] of Object.entries(entries)) if (!own.test(path) || kept.has(path)) result[path] = bytes;
  const slides = layouts.map((layout, index) => ({...layout, part: `ppt/slides/slide${index + 1}.xml`, id: `rIdOpfSample${index + 1}`}));
  for (const slide of slides) {
    result[slide.part] = enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld ${NAMESPACES}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${slide.placeholders.map(sampleXml).join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    result[relsOf(slide.part)] = enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="/${escape(slide.path)}"/><Relationship Id="rId2" Type="${REL}/image" Target="/${SAMPLE_PICTURE}"/></Relationships>`);
  }
  result[SAMPLE_PICTURE] = Uint8Array.from(atob(SAMPLE_PIXEL), char => char.charCodeAt(0));
  const keptRelationship = tag => !/\/(?:slide|customXml|commentAuthors|vbaProject)$/.test(attribute(tag, 'Type') ?? '') && (record || !attribute(tag, 'Type')?.endsWith('/tags'));
  result[relsOf(root)] = enc.encode(read(relsOf(root)).replace(/<Relationship\b[^>]*>/g, tag => (keptRelationship(tag) ? tag : ''))
    .replace('</Relationships>', `${slides.map(({id, part}) => `<Relationship Id="${id}" Type="${REL}/slide" Target="/${part}"/>`).join('')}</Relationships>`));
  const list = `<p:sldIdLst>${slides.map(({id}, index) => `<p:sldId id="${256 + index}" r:id="${id}"/>`).join('')}</p:sldIdLst>`;
  const presentation = read(root).replace(/<p:sldIdLst\b[^>]*\/>|<p:sldIdLst\b[\s\S]*?<\/p:sldIdLst>/, '').replace(record ? /$^/ : /<p:custDataLst\b[\s\S]*?<\/p:custDataLst>/, '').replace(/<p:extLst\b[\s\S]*<\/p:extLst>(?=\s*<\/p:presentation>)/, '');
  result[root] = enc.encode(presentation.replace(/(?=<p:sldSz\b)/, list));
  result['[Content_Types].xml'] = enc.encode(presentationTypes(read('[Content_Types].xml')).replace(/<Override\b[^>]*PartName="\/ppt\/(?:slides|notesSlides|comments)\/[^>]*>/g, '')
    .replace('</Types>', `${slides.map(({part}) => `<Override PartName="/${part}" ContentType="${TYPES.slide}"/>`).join('')}<Override PartName="/${SAMPLE_PICTURE}" ContentType="image/png"/></Types>`));
  return result;
}

/** The content types of a template, a show or a file with macros, as those of an ordinary presentation. */
export const presentationTypes = xml => xml.replace(/application\/vnd\.(?:openxmlformats-officedocument\.presentationml\.(?:template|slideshow)|ms-powerpoint\.(?:presentation|template|slideshow)\.macroEnabled)\.main\+xml/g, TYPES.presentation);

export const TEMPLATE_TAG = 'OPF_TEMPLATE_V1';
/** The parts of a design the document's own record (OPF_DOCUMENT_V1) proves against the file: the theme, its colors and fonts, the slide size and the ground. */
export const PROVEN_KEYS = ['theme', 'colorScheme', 'fontScheme', 'dimensions', 'background', 'variant'];

/** A fingerprint of what a layout draws and where (`path`), or the slide masters without one: the same after PowerPoint saves the file, another after an edit. */
export function templateDrawings(entries, path) {
  const read = readerOf(entries), masters = [...related(entries, 'ppt/presentation.xml', 'slideMaster').values()];
  return recordHash((path ? [path] : masters).map(part => [...read(part).matchAll(/<p:(sp|pic|cxnSp|grpSp)\b(?=[\s>])[\s\S]*?<\/p:\1>/g)].map(([shape, kind]) => {
    const place = /<a:off\b[^>]*>\s*<a:ext\b[^>]*>/.exec(shape)?.[0] ?? '';
    return [kind, attribute(/<p:ph\b[^>]*>/.exec(shape)?.[0] ?? '', 'type') ?? '', ...['x', 'y', 'cx', 'cy'].map(name => attribute(place, name) ?? '')];
  })));
}

const tagOf = (entries, name) => [...related(entries, 'ppt/presentation.xml', 'tags').values()].flatMap(path => [...readerOf(entries)(path).matchAll(/<p:tag\b[^>]*>/g)].map(([tag]) => tag))
  .filter(tag => attribute(tag, 'name')?.toUpperCase() === name).map(tag => attribute(tag, 'val')).find(Boolean);

/** Whether the file holds the record OPF keeps of a deck's design (document-provenance.js). */
export const writtenByOpf = entries => tagOf(entries, 'OPF_DOCUMENT_V1') !== undefined;

/** What `toPotx` recorded beside the deck's design, or undefined. */
export function templateRecord(entries) {
  try { const record = decodeTextTag(tagOf(entries, TEMPLATE_TAG)); return record?.v === 1 ? record : undefined; } catch { return undefined; }
}
