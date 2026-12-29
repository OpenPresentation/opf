import { XMLParser } from './xml.js';
import {paragraphLevel} from './xml-text.js';
import { withDisplayedNumbers } from './numbered-list.js';
import { withoutLineMarks } from './line-mark.js';
import { unbindNoBreak } from '@openpresentation/opf/composition';
import {upgradeTag} from './legacy-tags.js';

// Native shape tags are standard PresentationML customer data. Uppercase hex
// protects case-sensitive source from PowerPoint's case-insensitive Tags API.
const TAG = 'OPF_CODE_V1';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const NS = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', {fatal:true});
const parser = new XMLParser({ignoreAttributes:false, attributeNamePrefix:'', parseTagValue:false, trimValues:false});
const ordered = new XMLParser({ignoreAttributes:false, attributeNamePrefix:'', parseTagValue:false, trimValues:false, preserveOrder:true});
// Numeric XML character references carry native CR without XML line-ending
// normalization. Decode once while parsing notes, never again on parsed text.
const orderedNotes = new XMLParser({ignoreAttributes:false, attributeNamePrefix:'', parseTagValue:false, trimValues:false, preserveOrder:true, htmlEntities:true});
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const HEX = Array.from({length:256},(_,byte)=>byte.toString(16).padStart(2,'0').toUpperCase());
const hex = value => { let text = ''; for (const byte of enc.encode(JSON.stringify(value))) text += HEX[byte]; return text; };
// The value of a hexadecimal digit's character code (0-9, A-F, a-f).
const digit = code => code < 58 ? code - 48 : (code & 15) + 9;
function unhex(value) {
  if (typeof value !== 'string' || !/^(?:[0-9A-Fa-f]{2})+$/.test(value)) throw new Error('Invalid code tag encoding.');
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index++) bytes[index] = digit(value.charCodeAt(2 * index)) << 4 | digit(value.charCodeAt(2 * index + 1));
  return JSON.parse(dec.decode(bytes));
}

export function codeManifest(value, layout, group, bands) {
  return {v:1, group, role:'panel', value, ...(bands ? {bands} : {}), parts:layout.parts.map(part=>({role:part.role, generated:part.generated === true,
    lines:part.fit.sourceLines.map(({start,end,nextStart,boundary})=>({start,end,nextStart,boundary}))}))};
}

export function attachCodeTags(entries, records) {
  return attachTextTags(entries,records,TAG,'opfCode','code',{signed:true});
}

export {unhex as decodeTextTag, hex as encodeTextTag};

// RR-94: a signed tag records a fingerprint of its shape as exported (the geometry and the native paragraphs). On import a group whose
// shapes all still match their fingerprint is a pristine export: nothing was edited, so there is nothing to tell the user about.
const cyrb53 = text => {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
};
export const nativeTextHash = cyrb53;
const fingerprint = (geometry, paragraphs) => cyrb53(JSON.stringify([geometry, paragraphs]));
const wrapShape = shape => `<p:sld><p:cSld><p:spTree>${shape}</p:spTree></p:cSld></p:sld>`;
function exportedSignature(shape) {
  const frame = /<a:xfrm\b[^>]*>\s*<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\s*\/>/.exec(shape);
  return fingerprint(frame ? frame.slice(1).map(Number) : [], nativeShapeParagraphs(wrapShape(shape))[0] ?? []);
}
/** True when every tagged text shape of an imported group still has the geometry and native text it was exported with. */
export function groupUnchanged(items, paragraphs) {
  return items.every(item => {
    const shape = item.shape;
    if (!shape || shape['p:nvPicPr']) return true;
    const frame = shape['p:spPr']?.['a:xfrm'], off = frame?.['a:off'], ext = frame?.['a:ext'];
    const geometry = off && ext ? [off.x, off.y, ext.cx, ext.cy].map(Number) : [];
    return typeof item.data?.sig === 'string' && item.data.sig === fingerprint(geometry, paragraphs[item.index] ?? []);
  });
}

// `groups` (SH-07): a record may also name a p:grpSp (a diagram written as shapes); its tag goes on the group's own p:nvPr.
export function attachTextTags(entries, records, tagName, prefix, kind, {pictures = false, groups = false, descriptions, signed = false} = {}) {
  if (!records.size) return;
  let count = 0;
  const seen = new Set(), types = [];
  for (const path of Object.keys(entries).filter(path=>/^ppt\/slides\/slide\d+\.xml$/.test(path)).sort()) {
    const relPath = path.replace('/slides/','/slides/_rels/') + '.rels';
    let rels = dec.decode(entries[relPath]);
    const ids = new Set([...rels.matchAll(/\bId="([^"]+)"/g)].map(match=>match[1]));
    const pattern = groups ? /<p:(grpSp|sp|pic)>[\s\S]*?<\/p:\1>/g : pictures ? /<p:(sp|pic)>[\s\S]*?<\/p:\1>/g : /<p:sp>[\s\S]*?<\/p:sp>/g;
    const xml = dec.decode(entries[path]).replace(pattern, shape=>{
      const name = shape.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
      if (!records.has(name)) return shape;
      if (seen.has(name)) throw new Error(`Duplicate generated ${kind} shape.`);
      seen.add(name);
      const tag = `<p:tag name="${tagName}" val="${hex(signed && shape.startsWith('<p:sp>') ? {...records.get(name), sig: exportedSignature(shape)} : records.get(name))}"/>`;
      const existing = /<p:custDataLst>\s*<p:tags r:id="([^"]+)"\s*\/>\s*<\/p:custDataLst>/.exec(shape);
      if (existing) {
        // CT_CustomerDataList permits one p:tags reference: join its tag list.
        const relation = array(parser.parse(rels).Relationships?.Relationship).find(item => item.Id === existing[1]);
        const target = typeof relation?.Target === 'string' && /^\.\.\/tags\/[A-Za-z0-9_-]+\.xml$/.test(relation.Target) ? 'ppt/' + relation.Target.slice(3) : undefined;
        if (relation?.Type !== REL || relation.TargetMode === 'External' || !target || !entries[target]) throw Error('Generated shape tag relationship is missing or invalid.');
        const current = dec.decode(entries[target]), list = parser.parse(current)['p:tagLst'];
        if (!list || !current.includes('</p:tagLst>') || array(list['p:tag']).some(item => String(item.name).toUpperCase() === tagName.toUpperCase())) throw Error('Generated shape tag list is invalid or colliding.');
        entries[target] = enc.encode(current.replace('</p:tagLst>', tag + '</p:tagLst>'));
        return shape;
      }
      if (/<p:custDataLst\b/.test(shape)) throw Error('Generated shape has unsupported customer data.');
      const part = `ppt/tags/${prefix}${++count}.xml`;
      let id = `rId${prefix[0].toUpperCase()+prefix.slice(1)}${count}`;
      while (ids.has(id)) id += '_';
      ids.add(id);
      entries[part] = enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:tagLst xmlns:p="${NS}"><p:tag name="${tagName}" val="${hex(signed && shape.startsWith('<p:sp>') ? {...records.get(name), sig: exportedSignature(shape)} : records.get(name))}"/></p:tagLst>`);
      types.push(`<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tags+xml"/>`);
      rels = rels.replace('</Relationships>',`<Relationship Id="${id}" Type="${REL}" Target="../tags/${prefix}${count}.xml"/></Relationships>`);
      // Optional alternative text (a:cNvPr descr) for generated decoration such as the metric trend arrow.
      const descr = descriptions?.get(name);
      if (descr !== undefined) shape = shape.replace(/<p:cNvPr\b([^>]*?)(\/?)>/, (_match, attributes, close) => `<p:cNvPr${attributes} descr="${descr.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')}"${close}>`);
      shape = shape.replace(/<p:nvPr\s*\/>/,'<p:nvPr></p:nvPr>');
      if (!shape.includes('</p:nvPr>')) throw new Error(`Generated ${kind} shape has no native application properties.`);
      // CT_ApplicationNonVisualDrawingProps: customer data comes before extLst. PowerPoint drops it from a video when it comes after.
      return shape.replace(/(?=(?:<p:extLst>(?:(?!<\/p:nvPr>)[\s\S])*)?<\/p:nvPr>)/,`<p:custDataLst><p:tags r:id="${id}"/></p:custDataLst>`);
    });
    entries[path] = enc.encode(xml);
    entries[relPath] = enc.encode(rels);
  }
  if (seen.size !== records.size) throw new Error(`Missing generated ${kind} shapes.`);
  entries['[Content_Types].xml'] = enc.encode(dec.decode(entries['[Content_Types].xml']).replace('</Types>',types.join('')+'</Types>'));
}

const children = (nodes, name) => array(nodes).flatMap(node=>node[name] === undefined ? [] : [node[name]]);
// RR-102: the language of a field run (a date field shows its type in that language).
const fieldLanguage = nodes => {
  const lang = array(nodes).find(node => node['a:rPr'] !== undefined)?.[':@']?.lang;
  return typeof lang === 'string' && lang ? {lang} : {};
};
const plainText = nodes => array(nodes).map(node=>node['#text'] ?? '').join('');
export const nativeTextShapes = tree => [...array(tree?.['p:sp']),...array(tree?.['p:grpSp']).flatMap(nativeTextShapes)];
const orderedShapes = tree => [...children(tree,'p:sp'),...children(tree,'p:grpSp').flatMap(orderedShapes)];
// Preserve the order of runs, fields and explicit line breaks. A keyed XML
// object groups all a:r before a:fld and cannot represent their original order.
export function nativeShapeParagraphs(xml, rootElement = 'p:sld') {
  const reader = rootElement === 'p:notes' ? orderedNotes : ordered;
  const root = children(reader.parse(withoutLineMarks(xml)),rootElement)[0];
  const tree = children(children(root,'p:cSld')[0],'p:spTree')[0];
  return orderedShapes(tree).map(shape=>children(children(shape,'p:txBody')[0],'a:p').map(paragraph=>{
    let text = '', maxFontSize = 0, bullet = false, level = 0, math = null, autoNum;
    const fields = [];
    const readRuns = runs => {
      let value = '';
      for (const key of ['a:r','a:fld']) if (runs[key] !== undefined) {
        value += children(runs[key],'a:t').map(plainText).join('');
        for (const run of runs[key]) {
          const size = Number(run[':@']?.sz);
          if (run['a:rPr'] !== undefined && Number.isFinite(size)) maxFontSize = Math.max(maxFontSize,size/100);
        }
      }
      return value;
    };
    for (const child of paragraph) {
      if (child['a:br'] !== undefined) text += '\n';
      if (child['a:fld'] !== undefined) fields.push({type: String(child[':@']?.type ?? ''), text: children(child['a:fld'],'a:t').map(plainText).join(''), start: text.length, ...fieldLanguage(child['a:fld'])});
      text += readRuns(child);
      if (child['mc:AlternateContent'] !== undefined) {
        // FF-45: an a14:m math zone (an OMML equation, m:oMathPara) has no OPF model. Its mc:Fallback runs (the text PowerPoint
        // writes for older readers) are kept as plain text; without them the equation's m:t text is kept in order. The paragraph
        // records the zones so the importer diagnoses the lost equation layout instead of dropping the paragraph silently.
        const zones = children(child['mc:AlternateContent'],'mc:Choice').flatMap(choice=>children(choice,'a14:m'));
        const fallback = children(child['mc:AlternateContent'],'mc:Fallback').flatMap(nodes=>nodes.map(readRuns)).join('');
        const linear = zones.map(mathText).join('');
        if (zones.length) math = {zones: (math?.zones ?? 0) + zones.length, text: (math?.text ?? '') + linear};
        text += fallback || linear;
      }
      if (child['a:pPr'] !== undefined) {
        level = paragraphLevel(child[':@']?.lvl);
        bullet = child['a:pPr'].some(node=>node['a:buChar'] !== undefined || node['a:buBlip'] !== undefined || node['a:buAutoNum'] !== undefined);
        // RR-33: a native auto-number; the last bullet element of the paragraph properties wins.
        const numbering = child['a:pPr'].findLast(node=>node['a:buAutoNum'] !== undefined || node['a:buNone'] !== undefined || node['a:buChar'] !== undefined || node['a:buBlip'] !== undefined);
        autoNum = numbering?.['a:buAutoNum'] !== undefined ? {type: numbering[':@']?.type, startAt: numbering[':@']?.startAt} : undefined;
      }
    }
    // LH-11: a no-break space the exporter wrote where core's line breaker never breaks is the space again (same length, so field offsets hold).
    return {text: unbindNoBreak(text),maxFontSize,bullet,level,fields,...(math ? {math} : {}),...(autoNum ? {autoNum} : {})};
  })).map(withDisplayedNumbers);
}
/** The m:t text of an OMML tree in document order (its linear reading, without the equation's layout). */
export const mathText = nodes => array(nodes).flatMap(node=>Object.entries(node).flatMap(([key,value])=>key === ':@' || key === '#text' ? [] : key === 'm:t' ? [plainText(value)] : mathText(value))).join('');

function sourceFor(value, role, generated) {
  if (generated) return 'code';
  if (role === 'body') return typeof value === 'string' ? value : value.source;
  return value[role];
}

function validateManifest(manifest) {
  const {value,parts} = manifest;
  const object = value && typeof value === 'object' && !Array.isArray(value);
  if (typeof value !== 'string' && (!object || typeof value.source !== 'string' || Object.keys(value).some(key=>!['source','filename','language','highlight'].includes(key)) || ['filename','language'].some(key=>value[key] !== undefined && typeof value[key] !== 'string'))) throw new Error('Invalid source value.');
  // FA-13: code.highlight.lines (OPF 0.38) is a list of line numbers and [start, end] pairs from 1.
  const line = entry => Number.isSafeInteger(entry) && entry >= 1, lines = value?.highlight?.lines;
  if (object && value.highlight !== undefined && (!value.highlight || typeof value.highlight !== 'object' || Object.keys(value.highlight).some(key => key !== 'lines') || !Array.isArray(lines) || !lines.length || !lines.every(entry => line(entry) || (Array.isArray(entry) && entry.length === 2 && entry.every(line))))) throw new Error('Invalid highlight value.');
  // Empty metadata is preserved in the manifest but does not produce a label.
  const roles = [...(object && value.filename ? ['filename'] : []), ...(object && value.language ? ['language'] : []), 'body'];
  if (roles.length === 1) roles.unshift('language');
  if (!Array.isArray(parts) || parts.length !== roles.length) throw new Error('Invalid code parts.');
  // FA-13: the number of native highlight bands the export drew behind the lines.
  if (manifest.bands !== undefined && (!Number.isSafeInteger(manifest.bands) || manifest.bands < 1 || manifest.bands > 100000 || !object || value.highlight === undefined)) throw new Error('Invalid highlight bands.');
  parts.forEach((part,i)=>{
    const generated = roles.length === 2 && roles[0] === 'language' && !(object && (value.filename || value.language)) && i === 0;
    if (part.role !== roles[i] || part.generated !== generated || !Array.isArray(part.lines) || !part.lines.length) throw new Error('Invalid source part.');
    const source = sourceFor(value,part.role,generated);
    let cursor = 0;
    part.lines.forEach((line,index)=>{
      if (![line.start,line.end,line.nextStart].every(Number.isSafeInteger) || line.start !== cursor || line.end < line.start || line.nextStart < line.end || line.nextStart > source.length) throw new Error('Invalid source range.');
      const separator = source.slice(line.end,line.nextStart);
      const last = index === part.lines.length - 1;
      if (/\r|\n/.test(source.slice(line.start,line.end)) || (line.boundary === 'hard' ? !/^(?:\r\n|\r|\n)$/.test(separator) || last : separator !== '' || line.boundary !== (last ? 'end' : 'soft'))) throw new Error('Invalid source boundary.');
      cursor = line.nextStart;
    });
    if (cursor !== source.length) throw new Error('Incomplete source range.');
  });
}

// Only complete, unambiguous sets are coalesced. Visible text always wins over
// old source text; metadata supplies only source boundaries and payload roles.
export function importCodeGroups(shapes, paragraphs, relationships, entries, report) {
  const groups = new Map(), consumed = new Set(), items = [], tagCounts = new Map();
  for (const [index,shape] of shapes.entries()) {
    const links = array(shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags']);
    for (const link of links) {
      const rel = relationships.get(link['r:id']);
      if (rel?.type !== REL || rel.targetMode === 'External' || !rel.path || !entries[rel.path]) continue;
      let tags;
      try {
        const all=array(parser.parse(dec.decode(entries[rel.path]))['p:tagLst']?.['p:tag']);
        tagCounts.set(shape,(tagCounts.get(shape)??0)+all.filter(tag=>/^OPF_/i.test(tag.name)).length);
        tags=all.filter(tag=>tag.name?.toUpperCase()===TAG);
      }
      catch { report({code:'invalid-code-provenance',message:'Unreadable code tags; visible native shapes were retained.'}); continue; }
      for (const tag of tags) {
        try {
          const data = upgradeTag(unhex(tag.val), 'code');
          if (data.v !== 1 || typeof data.group !== 'string' || !/^\d+$/.test(data.group)) throw new Error('Invalid code identity.');
          const group = groups.get(data.group) ?? [];
          group.push({data,shape,index,text:paragraphs[index].map(p=>p.text).join('\n')});groups.set(data.group,group);
        } catch { report({code:'invalid-code-provenance',message:'Invalid code tags; visible native shapes were retained.'}); }
      }
    }
  }
  for (const group of groups.values()) {
    try {
      if (group.some(item=>tagCounts.get(item.shape)!==1)) throw new Error('Multiple source identities on one shape.');
      const panels = group.filter(item=>item.data.role === 'panel');
      if (panels.length !== 1 || panels[0].text !== '') throw new Error('Missing, duplicated or edited panel.');
      const panel = panels[0], manifest = panel.data;
      validateManifest(manifest);
      // FA-13: highlight bands are decoration. The panel and every line are required; a band may be missing (someone removed it in
      // PowerPoint) without losing the source, and code.highlight itself comes from the manifest value.
      const expectedCount = 1 + manifest.parts.reduce((sum,part)=>sum+part.lines.length,0);
      const bandCount = group.filter(item=>item.data.role === 'highlight').length;
      if (group.length !== expectedCount + bandCount || new Set(group.map(item=>item.shape)).size !== group.length) throw new Error('Incomplete or duplicated code shapes.');
      const nativeLines = new Map();
      const seenBands = new Set();
      for (const item of group) if (item !== panel) {
        // FA-13: a highlight band holds no text; it only has to be one of the manifest's bands.
        if (item.data.role === 'highlight') {
          const {index} = item.data;
          if (!Number.isSafeInteger(index) || index < 0 || index >= (manifest.bands ?? 0) || seenBands.has(index) || item.text !== '') throw new Error('Ambiguous highlight band.');
          seenBands.add(index);
          continue;
        }
        const {role,part,line} = item.data, key = `${part}:${line}`;
        if (role !== 'line' || !Number.isSafeInteger(part) || !Number.isSafeInteger(line) || !manifest.parts[part]?.lines[line] || nativeLines.has(key)) throw new Error('Ambiguous source line.');
        nativeLines.set(key,item.text);
      }
      const value = typeof manifest.value === 'string' ? {source:manifest.value} : {...manifest.value};
      for (const [partIndex,part] of manifest.parts.entries()) {
        const source = sourceFor(manifest.value,part.role,part.generated), newline = source.match(/\r\n|\r|\n/)?.[0] ?? '\n';
        let rebuilt = '';
        for (const [lineIndex,line] of part.lines.entries()) {
          const actual = nativeLines.get(`${partIndex}:${lineIndex}`);
          if (actual === undefined) throw new Error('Missing source line.');
          if (part.generated && actual !== source.slice(line.start,line.end)) throw new Error('Generated label was edited.');
          rebuilt += actual.replace(/\r\n|\r|\n/g,newline) + source.slice(line.end,line.nextStart);
        }
        if (!part.generated) value[part.role === 'body' ? 'source' : part.role] = rebuilt;
      }
      for (const item of group) consumed.add(item.shape);
      items.push({shape:panel.shape,payload:{type:'code',code:typeof manifest.value === 'string' ? value.source : value}});
      if(!groupUnchanged(group,paragraphs))report({code:'code-import-reflow',message:'Code source boundaries and native text were recovered. Native positioning, formatting and font theme are not reconstructed; review the reflowed OPF.'});
    } catch (error) {
      report({code:'invalid-code-provenance',message:`${error.message} Visible native shapes were retained without restoring old source text.`});
    }
  }
  return {consumed,items};
}
