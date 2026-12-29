// opf#1434: `locked` as PowerPoint's own object locks (a:spLocks and the elements like it for pictures, charts, tables, lines and groups).
//
// A locked object cannot be moved, resized or restyled by its handles, and with `locked: true` its text cannot be typed in. PowerPoint has
// no lock on a whole slide, so a locked slide locks every object on it. The text of a table and the data of a chart stay open there.
import {strFromU8, strToU8} from 'fflate';
import {lockAt} from '@openpresentation/opf';

const COMMON = ['noGrp', 'noRot', 'noMove', 'noResize'], SHAPE = ['noEditPoints', 'noAdjustHandles', 'noChangeArrowheads', 'noChangeShapeType'];
// The element that holds the locks of each kind of object, and the locks PowerPoint knows for it.
const KINDS = {
  'p:nvSpPr': {holder: 'p:cNvSpPr', locks: 'a:spLocks', names: [...COMMON, ...SHAPE], text: ['noTextEdit']},
  'p:nvPicPr': {holder: 'p:cNvPicPr', locks: 'a:picLocks', names: [...COMMON, ...SHAPE, 'noCrop'], text: []},
  'p:nvCxnSpPr': {holder: 'p:cNvCxnSpPr', locks: 'a:cxnSpLocks', names: [...COMMON, ...SHAPE], text: []},
  'p:nvGraphicFramePr': {holder: 'p:cNvGraphicFramePr', locks: 'a:graphicFrameLocks', names: ['noGrp', 'noMove', 'noResize'], text: []},
  'p:nvGrpSpPr': {holder: 'p:cNvGrpSpPr', locks: 'a:grpSpLocks', names: ['noGrp', 'noUngrp', 'noRot', 'noMove', 'noResize'], text: []},
};
const unescape = text => text.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** True when a shape's locks are the ones a locked part exports, which say nothing the deck's `locked` does not. */
export function isExportedLock(locks) {
  const names = Object.keys(locks).filter(name => locks[name] !== '0' && locks[name] !== false);
  const {names: all, text} = KINDS['p:nvSpPr'];
  return all.every(name => names.includes(name)) && names.every(name => all.includes(name) || text.includes(name));
}

/** The slide XML with a lock on each object `lockOf(name)` names: true, "design" or undefined. A group is locked when all in it is. */
function lockObjects(xml, lockOf) {
  const objects = [], groups = [];
  for (const match of xml.matchAll(/<p:grpSp>|<\/p:grpSp>|<(p:nv\w+Pr)>\s*<p:cNvPr\b[^>]*?\bname="([^"]*)"/g)) {
    if (match[0] === '<p:grpSp>') { groups.push(undefined); continue; }
    if (match[0] === '</p:grpSp>') { groups.pop(); continue; }
    const kind = KINDS[match[1]];
    if (!kind) continue;
    const object = {kind, at: match.index, inside: []};
    if (match[1] === 'p:nvGrpSpPr') {
      // The first one is the slide's own list of objects.
      if (!groups.length) continue;
      groups[groups.length - 1] = object;
    } else {
      object.lock = lockOf(unescape(match[2]));
      for (const group of groups) group?.inside.push(object.lock);
    }
    objects.push(object);
  }
  let result = '', from = 0;
  for (const {kind, at, lock: own, inside} of objects) {
    const lock = kind === KINDS['p:nvGrpSpPr'] ? (inside.length && inside.every(Boolean) ? 'design' : undefined) : own;
    if (!lock) continue;
    const start = xml.indexOf(`<${kind.holder}`, at), end = xml.indexOf('>', start) + 1;
    const written = [...kind.names, ...(lock === true ? kind.text : [])];
    const open = xml.slice(start, end), empty = open.endsWith('/>');
    const locks = new RegExp(`^\\s*<${kind.locks}\\b([^>]*?)(/?)>`).exec(empty ? '' : xml.slice(end));
    const kept = locks ? locks[1].replace(new RegExp(`\\s*\\b(?:${written.join('|')})="[^"]*"`, 'g'), '') : '';
    const element = `<${kind.locks}${kept}${written.map(name => ` ${name}="1"`).join('')}${locks && !locks[2] ? '' : '/'}>`;
    result += xml.slice(from, start) + (empty ? `${open.replace(/\s*\/>$/, '>')}${element}</${kind.holder}>` : open + element);
    from = locks ? end + locks[0].length : end;
  }
  return result + xml.slice(from);
}

/** Write the locks of a deck's slides. `drawn` has, for each slide, the names of the objects each block became. */
export function writeLocks(entries, presentation, drawn) {
  presentation.slides.forEach((slide, index) => {
    const ofSlide = lockAt(presentation, `/slides/${index}`)?.lock;
    const ofObject = new Map((drawn[index] ?? []).flatMap(({path, names}) => { const lock = lockAt(presentation, `/${path.replaceAll('.', '/')}`)?.lock; return names.map(name => [name, lock]); }));
    if (!ofSlide && ![...ofObject.values()].some(Boolean)) return;
    const path = `ppt/slides/slide${index + 1}.xml`;
    entries[path] = strToU8(lockObjects(strFromU8(entries[path]), name => ofObject.has(name) ? ofObject.get(name) : ofSlide));
  });
}
