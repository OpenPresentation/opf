// opf#1297: the deck's `comments` as PowerPoint's own comments (the modern ones, with replies and a resolved mark).
//
// A comment is for the people who work on a deck, so the export leaves it out and says so, unless `comments: true` asks for it.
//
// PowerPoint keeps the authors in one part of the package and the comments of each slide in another:
//   ppt/authors.xml                          p188:authorLst: id, name, initials, userId (the email when the deck has it)
//   ppt/comments/modernComment_<s>_<c>.xml   p188:cmLst, <s> the slide's id and <c> its creation id, both hexadecimal
// A comment names what it is about by "monikers": the slide (its id and creation id) and, for a block, one object on it (its id and
// creation id). An object in a group is reached through that group, so the comment sits on the outermost one. A comment about the
// whole deck has no place of its own in PowerPoint, which has none for it: it goes on the first slide.
//
// Import reads these parts, and the older form (ppt/commentAuthors.xml, ppt/comments/comment<n>.xml), whoever wrote them.
import {strFromU8, strToU8} from 'fflate';
import {locateComments} from '@openpresentation/opf';
import {hashText} from './document-provenance.js';
import {resolveSlideLinks} from './import-signals.js';

const DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P188 = 'http://schemas.microsoft.com/office/powerpoint/2018/8/main';
const RELATIONSHIP = 'http://schemas.microsoft.com/office/2018/10/relationships';
const COMMENTS_EXT = '{6950BFC3-D8DA-4A85-94F7-54DA5524770B}', SLIDE_ID_EXT = '{BB962C8B-B14F-4D97-AF65-F5344CB8AC3E}', SHAPE_ID_EXT = '{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}';
const MONIKERS = {'p:nvSpPr': 'spMk', 'p:nvPicPr': 'picMk', 'p:nvGraphicFramePr': 'graphicFrameMk', 'p:nvGrpSpPr': 'grpSpMk', 'p:nvCxnSpPr': 'cxnSpMk'};
const FIRST_CREATION_ID = 1000000001;

const escape = text => String(text).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unescape = text => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (all, hex, decimal, name) => {
  if (name) return {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"}[name.toLowerCase()];
  const code = hex ? parseInt(hex, 16) : Number(decimal);
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});
const attribute = (tag, name) => { const found = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag); return found ? unescape(found[1]) : undefined; };

// The same deck gives the same file, so an id is made from what it names.
function guid(key) {
  const first = hashText(key), second = hashText(`${key}\u0000comment`), hex = (first + second + hashText(first + second)).toUpperCase();
  return `{${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(12, 15)}-8${hex.slice(15, 18)}-${hex.slice(18, 30)}}`;
}

const initials = name => { const words = name.trim().split(/\s+/); return [words[0], ...words.slice(1).slice(-1)].map(word => [...word][0] ?? '').join('').toUpperCase(); };
// PowerPoint writes the time in UTC without saying so.
const timeOf = (created, fallback) => { const time = new Date(created ?? fallback); return (Number.isNaN(time.getTime()) ? new Date(fallback) : time).toISOString().slice(0, -1); };
const body = text => `<p188:txBody><a:bodyPr/><a:lstStyle/>${text.split(/\r\n|\r|\n/).map(line => `<a:p>${line ? `<a:r><a:rPr lang="en-US"/><a:t>${escape(line)}</a:t></a:r>` : ''}</a:p>`).join('')}</p188:txBody>`;

/** What the export says of comments it leaves out, or undefined for a deck without any. */
export function omittedComments(presentation) {
  const count = Array.isArray(presentation.comments) ? presentation.comments.length : 0;
  if (!count) return undefined;
  return {code: 'comments-omitted', path: 'comments', count, message: `The deck's ${count === 1 ? 'comment is' : `${count} comments are`} not in the PowerPoint file. Export with comments turned on to include ${count === 1 ? 'it' : 'them'}.`};
}

/**
 * The comments to write, each with the slide it goes on and, for a block, the block's path (`slides.0.blocks.1`). `authored` is the deck
 * before a view was chosen: a comment on a block of another view goes on its slide.
 */
export function planComments(presentation, authored = presentation) {
  const before = new Map(locateComments(authored).map(entry => [entry.index, entry]));
  return locateComments(presentation).map(({index, comment, about, slideIndex, pointer}) => ({
    index, comment, slide: slideIndex ?? before.get(index)?.slideIndex ?? 0,
    ...(about === 'block' ? {path: pointer.slice(1).replaceAll('/', '.')} : {}),
  }));
}

// The objects of a slide in the order they are drawn: their name, id and moniker, and the outermost group each is in.
function slideObjects(xml) {
  const found = [], open = [];
  for (const match of xml.matchAll(/<p:grpSp>|<\/p:grpSp>|<(p:nv\w+Pr)>\s*(<p:cNvPr\b[^>]*>)/g)) {
    if (match[0] === '<p:grpSp>') { open.push(undefined); continue; }
    if (match[0] === '</p:grpSp>') { open.pop(); continue; }
    if (!MONIKERS[match[1]]) continue;
    const object = {name: attribute(match[2], 'name'), id: attribute(match[2], 'id'), moniker: MONIKERS[match[1]]};
    if (match[1] === 'p:nvGrpSpPr' && open.length && open.at(-1) === undefined) open[open.length - 1] = object;
    found.push({...object, outer: open[0] ?? object});
  }
  return found;
}

// The object a comment on `path` sits on: the first one drawn for the block (`drawn`, by payload path), else the first named after it.
function anchorOf(objects, path, drawn) {
  const within = value => value === path || value.startsWith(`${path}.`);
  const names = new Set(drawn.filter(entry => within(entry.path)).flatMap(entry => entry.names));
  const mentions = name => { const at = name?.indexOf(path) ?? -1; return at >= 0 && !/[\w-]/.test(name[at + path.length] ?? ' '); };
  return (objects.find(({name}) => names.has(name)) ?? objects.find(({name}) => mentions(name)))?.outer;
}

// The creation id of an object, given to it when it has none.
function withCreationId(xml, id, made) {
  const start = new RegExp(`<p:cNvPr\\b[^>]*?\\sid="${id}"[^>]*?(/?)>`).exec(xml);
  const closed = start[1] === '/', from = start.index + start[0].length, end = closed ? from : xml.indexOf('</p:cNvPr>', from), inner = xml.slice(from, end);
  const known = /<a16:creationId\b[^>]*\bid="([^"]+)"/.exec(inner)?.[1];
  if (known) return {xml, creationId: known};
  const extension = `<a:ext uri="${SHAPE_ID_EXT}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="${made}"/></a:ext>`;
  const list = /<\/a:extLst>\s*$/.exec(inner), next = list ? inner.slice(0, list.index) + extension + inner.slice(list.index) : `${inner}<a:extLst>${extension}</a:extLst>`;
  const open = closed ? `${start[0].slice(0, -2)}>` : start[0];
  return {xml: `${xml.slice(0, start.index)}${open}${next}</p:cNvPr>${xml.slice(closed ? end : end + '</p:cNvPr>'.length)}`, creationId: made};
}

// Add an extension at the end of the element that `close` ends (`p:cSld`, `p:sld`): its list is the element's last child.
function withExtension(xml, close, extension) {
  const at = xml.lastIndexOf(close), before = xml.slice(0, at).trimEnd();
  return before.endsWith('</p:extLst>') ? `${before.slice(0, -'</p:extLst>'.length)}${extension}</p:extLst>${xml.slice(at)}` : `${before}<p:extLst>${extension}</p:extLst>${xml.slice(at)}`;
}

/** Write the planned comments into the finished package. `drawn` holds, for each slide, the names of the objects of each payload; `now` dates a comment that has no date. */
export function writeComments(entries, plans, {drawn = [], now}) {
  if (!plans.length) return;
  const authors = new Map();
  const authorId = ({author, email}) => {
    const key = `${author}\u0000${email ?? ''}`;
    if (!authors.has(key)) authors.set(key, {id: guid(`author\u0000${key}`), author, email});
    return authors.get(key).id;
  };
  const slideIds = [...strFromU8(entries['ppt/presentation.xml']).matchAll(/<p:sldId\b[^>]*?\sid="(\d+)"/g)].map(match => match[1]);
  const parts = [], bySlide = new Map();
  for (const plan of plans) bySlide.set(plan.slide, [...(bySlide.get(plan.slide) ?? []), plan]);
  for (const [slide, own] of [...bySlide].sort(([a], [b]) => a - b)) {
    const path = `ppt/slides/slide${slide + 1}.xml`, relationships = `ppt/slides/_rels/slide${slide + 1}.xml.rels`, sldId = slideIds[slide];
    let xml = strFromU8(entries[path]);
    const objects = slideObjects(xml), given = /<p14:creationId\b[^>]*\bval="(\d+)"/.exec(xml)?.[1], cId = given ?? String(FIRST_CREATION_ID + slide);
    const list = own.map(({index, comment, path: block}) => {
      const anchor = block === undefined ? undefined : anchorOf(objects, block, drawn[slide] ?? []);
      let monikers = `<pc:sldMkLst xmlns:pc="http://schemas.microsoft.com/office/powerpoint/2013/main/command"><pc:docMk/><pc:sldMk cId="${cId}" sldId="${sldId}"/></pc:sldMkLst>`;
      if (anchor) {
        const marked = withCreationId(xml, anchor.id, guid(`object\u0000${slide}\u0000${anchor.id}\u0000${anchor.name}`));
        xml = marked.xml;
        monikers = '<ac:deMkLst xmlns:ac="http://schemas.microsoft.com/office/drawing/2013/main/command"><pc:docMk xmlns:pc="http://schemas.microsoft.com/office/powerpoint/2013/main/command"/>'
          + `<pc:sldMk xmlns:pc="http://schemas.microsoft.com/office/powerpoint/2013/main/command" cId="${cId}" sldId="${sldId}"/><ac:${anchor.moniker} id="${anchor.id}" creationId="${marked.creationId}"/></ac:deMkLst>`;
      }
      const replies = (comment.replies ?? []).map((reply, order) => `<p188:reply id="${guid(`reply\u0000${index}\u0000${order}\u0000${reply.text}`)}" authorId="${authorId(reply)}" created="${timeOf(reply.created, now)}">${body(reply.text)}</p188:reply>`).join('');
      return `<p188:cm id="${guid(`comment\u0000${index}\u0000${comment.text}`)}" authorId="${authorId(comment)}"${comment.resolved ? ' status="resolved"' : ''} created="${timeOf(comment.created, now)}">${monikers}${replies && `<p188:replyLst>${replies}</p188:replyLst>`}${body(comment.text)}</p188:cm>`;
    });
    const hex = value => Number(value).toString(16).toUpperCase(), part = `modernComment_${hex(sldId)}_${hex(cId)}.xml`;
    entries[`ppt/comments/${part}`] = strToU8(`${DECLARATION}<p188:cmLst xmlns:a="${A}" xmlns:r="${R}" xmlns:p188="${P188}">${list.join('')}</p188:cmLst>`);
    parts.push(part);
    if (given === undefined) xml = withExtension(xml, '</p:cSld>', `<p:ext uri="${SLIDE_ID_EXT}"><p14:creationId xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" val="${cId}"/></p:ext>`);
    entries[path] = strToU8(withExtension(xml, '</p:sld>', `<p:ext uri="${COMMENTS_EXT}"><p188:commentRel xmlns:p188="${P188}" r:id="rIdOpfComments"/></p:ext>`));
    entries[relationships] = strToU8(strFromU8(entries[relationships]).replace('</Relationships>', `<Relationship Id="rIdOpfComments" Type="${RELATIONSHIP}/comments" Target="../comments/${part}"/></Relationships>`));
  }
  const people = [...authors.values()].map(({id, author, email}) => `<p188:author id="${id}" name="${escape(author)}" initials="${escape(initials(author))}" userId="${escape(email ?? author)}" providerId="None"/>`).join('');
  entries['ppt/authors.xml'] = strToU8(`${DECLARATION}<p188:authorLst xmlns:a="${A}" xmlns:r="${R}" xmlns:p188="${P188}">${people}</p188:authorLst>`);
  const links = 'ppt/_rels/presentation.xml.rels';
  entries[links] = strToU8(strFromU8(entries[links]).replace('</Relationships>', `<Relationship Id="rIdOpfAuthors" Type="${RELATIONSHIP}/authors" Target="authors.xml"/></Relationships>`));
  entries['[Content_Types].xml'] = strToU8(strFromU8(entries['[Content_Types].xml']).replace('</Types>', '<Override PartName="/ppt/authors.xml" ContentType="application/vnd.ms-powerpoint.authors+xml"/>'
    + `${parts.map(part => `<Override PartName="/ppt/comments/${part}" ContentType="application/vnd.ms-powerpoint.comments+xml"/>`).join('')}</Types>`));
}

const EMAIL = /[^\s@:]+@[^\s@:]+\.[^\s@:]+/;
// PowerPoint's own user id of a signed-in author is `S::<email>::<id>`.
const person = author => ({author: author?.name?.trim() || 'Unknown', ...(EMAIL.test(author?.userId ?? '') ? {email: EMAIL.exec(author.userId)[0]} : {})});
const dated = value => {
  // PowerPoint asks for a date, so the export writes the package's fixed one for a comment without: it is no date.
  if (value === undefined || value.startsWith('1980-01-01T00:00:00')) return {};
  const time = new Date(/(?:Z|[+-]\d\d:?\d\d)$/i.test(value) ? value : `${value}Z`);
  return Number.isNaN(time.getTime()) ? {} : {created: time.toISOString().replace(/\.000Z$/, 'Z')};
};
const elements = (xml, name) => [...xml.matchAll(new RegExp(`<((?:\\w+:)?)${name}(?=[\\s>/])([^>]*?)(?:/>|>([\\s\\S]*?)</\\1${name}>)`, 'g'))].map(([, , attributes, inner = '']) => ({attributes, inner}));
const textOf = xml => elements(xml, 'p').map(({inner}) => [...inner.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<|<(?:\w+:)?br\b/g)].map(([, text]) => text === undefined ? '\n' : unescape(text)).join('')).join('\n').trim();

function modernComments(xml, authors) {
  return elements(xml, 'cm').map(({attributes, inner}) => {
    const replies = elements(inner, 'replyLst').flatMap(list => elements(list.inner, 'reply')), own = inner.replace(/<((?:\w+:)?)replyLst[\s>][\s\S]*?<\/\1replyLst>/, '');
    const entry = (tag, content) => ({...person(authors.get(attribute(tag, 'authorId'))), ...dated(attribute(tag, 'created')), text: textOf(elements(content, 'txBody')[0]?.inner ?? '')});
    const marker = [...own.matchAll(/<(?:\w+:)?(?:sp|pic|graphicFrame|grpSp|cxnSp)Mk\b([^>]*)>/g)].at(-1)?.[1];
    return {comment: {...entry(attributes, own), replies: replies.map(reply => entry(reply.attributes, reply.inner)), resolved: ['resolved', 'closed'].includes(attribute(attributes, 'status'))},
      ...(marker ? {shape: {id: attribute(marker, 'id'), creationId: attribute(marker, 'creationId')}} : {})};
  });
}

// The older form is a flat list: a reply names its parent by author and number (p15:parentCm).
function olderComments(xml, authors) {
  const threads = new Map(), found = [];
  for (const {attributes, inner} of elements(xml, 'cm')) {
    const author = attribute(attributes, 'authorId'), entry = {...person(authors.get(author)), ...dated(attribute(attributes, 'dt')), text: unescape(elements(inner, 'text')[0]?.inner ?? '').trim()};
    const parent = /<(?:\w+:)?parentCm\b([^>]*)>/.exec(inner)?.[1], thread = parent && threads.get(`${attribute(parent, 'authorId')}:${attribute(parent, 'idx')}`);
    if (thread) { thread.comment.replies.push(entry); continue; }
    const own = {comment: {...entry, replies: [], resolved: false}};
    threads.set(`${author}:${attribute(attributes, 'idx')}`, own);
    found.push(own);
  }
  return found;
}

/**
 * The comments of a package on the imported slides, as the deck's `comments`; undefined when it has none. A block or slide that gets a
 * comment and has no id is given one that `taken` does not hold. `contexts` are the slides' import contexts, `boxesOf(index)` where a
 * slide's objects are (with their ids) and `contentPaths` where a flat block went in the restored structure.
 */
export function readComments(entries, {slides, slidePaths, presentationRels, relationshipsOf, contexts, boxesOf, contentPaths, taken, report}) {
  const authors = new Map(), partOf = (relationships, type) => [...relationships.values()].filter(link => link.type?.endsWith(`/${type}`) && entries[link.path]).map(link => link.path);
  for (const path of [...partOf(presentationRels, 'authors'), ...partOf(presentationRels, 'commentAuthors')])
    for (const {attributes} of [...elements(strFromU8(entries[path]), 'author'), ...elements(strFromU8(entries[path]), 'cmAuthor')])
      authors.set(attribute(attributes, 'id'), {name: attribute(attributes, 'name'), userId: attribute(attributes, 'userId')});
  const comments = [];
  const idFor = (node, name) => {
    if (typeof node.id === 'string' && node.id) return node.id;
    let number = 1;
    while (taken.has(`${name}-${number}`)) number += 1;
    node.id = `${name}-${number}`;
    taken.add(node.id);
    return node.id;
  };
  slides.forEach((slide, index) => {
    for (const path of partOf(relationshipsOf(slidePaths[index]), 'comments')) {
      const xml = strFromU8(entries[path]), slideXml = strFromU8(entries[slidePaths[index]]);
      for (const {comment, shape} of /<(?:\w+:)?cmLst\b[^>]*office\/powerpoint\/2018\/8\/main/.test(xml) ? modernComments(xml, authors) : olderComments(xml, authors)) {
        const {replies, resolved, text, ...head} = comment, kept = replies.filter(reply => reply.text);
        if (!text && !kept.length) { report({code: 'comment-empty', path: `slides.${index}`, message: 'A comment without text was not imported.'}); continue; }
        const block = shape && commentedBlock(shape, {slide, index, slideXml, context: contexts[index], boxes: boxesOf(index), contentPaths: contentPaths[index]});
        comments.push({...(block ? {block: idFor(block, block.type ?? 'shape')} : {slide: idFor(slide, 'slide')}), ...head, text: text || '(no text)', ...(kept.length ? {replies: kept} : {}), ...(resolved ? {resolved: true} : {})});
      }
    }
  });
  return comments.length ? comments : undefined;
}

// The block or overlay shape that the commented object became; undefined for a title, a footer and anything else that is no block.
function commentedBlock(shape, {slide, index, slideXml, context, boxes, contentPaths}) {
  const holder = shape.creationId && [...slideXml.matchAll(/<p:cNvPr\b[^>]*?\sid="(\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/p:cNvPr>)/g)].find(([, , inner]) => inner?.includes(shape.creationId))?.[1];
  const id = holder ?? shape.id, ids = new Set([id]);
  // A group stands for the objects in it.
  const at = slideXml.search(new RegExp(`<p:grpSp>\\s*<p:nvGrpSpPr>\\s*<p:cNvPr\\b[^>]*?\\sid="${Number(id)}"`));
  if (at >= 0) {
    let depth = 0, end = slideXml.length;
    for (const match of slideXml.slice(at).matchAll(/<(\/?)p:grpSp>/g)) { depth += match[1] ? -1 : 1; if (!depth) { end = at + match.index; break; } }
    for (const [, inner] of slideXml.slice(at, end).matchAll(/<p:cNvPr\b[^>]*?\sid="(\d+)"/g)) ids.add(inner);
  }
  const overlay = context.shapeImport?.overlays?.find(entry => ids.has(String(entry.nativeId)));
  if (overlay && slide.shapes?.includes(overlay.entry)) return overlay.entry;
  const links = resolveSlideLinks(index, context.signalSources, contentPaths);
  for (const [key, box] of boxes) {
    const link = ids.has(String(box.id)) ? links.get(key) : undefined;
    if (link?.role !== 'block') continue;
    const block = link.path.split('.').slice(2).reduce((node, step) => node?.[step], slide);
    if (block && typeof block === 'object' && !Array.isArray(block)) return block;
  }
  return undefined;
}
