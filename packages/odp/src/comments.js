// The deck's `comments` as OpenDocument annotations, which LibreOffice shows as comments, and back.
//
// A comment is for the people who work on a deck, so `toOdp` leaves it out and says so, unless `comments: true` asks for it. OpenDocument
// puts a comment at a place on a page: a comment about a block goes to the block's corner, one about a slide to the slide's, and one about the
// whole deck on the first slide. LibreOffice Impress has neither replies nor a mark for a resolved comment: a reply is the next comment, one
// marker to the right, and a resolved comment ends with a line that says so.
import { locateComments } from '@openpresentation/opf';
import { cm, element, escapeXml } from './odf.js';

const MARKER = 24, RESOLVED = '[Resolved]';
const initials = (name) => { const words = name.trim().split(/\s+/); return [words[0], ...words.slice(1).slice(-1)].map((word) => [...word][0] ?? '').join('').toUpperCase(); };
const time = (created) => { const date = new Date(created ?? NaN); return Number.isNaN(date.getTime()) ? undefined : date.toISOString().replace(/\.000Z$/, 'Z').replace(/Z$/, ''); };

/** What the export says of comments it leaves out, or undefined for a deck without any. */
export function omittedComments(presentation) {
  const count = Array.isArray(presentation.comments) ? presentation.comments.length : 0;
  if (!count) return undefined;
  return { code: 'comments-omitted', path: 'comments', count, message: `The deck's ${count === 1 ? 'comment is' : `${count} comments are`} not in the LibreOffice file. Export with comments turned on to include ${count === 1 ? 'it' : 'them'}.` };
}

/** The annotations of each slide, as XML. `boxOf(slide, path)` is where a block was drawn; `before` is the deck as it was written. */
export function commentsXml(presentation, boxOf) {
  const pages = new Map(), taken = new Map();
  for (const { index, comment, about, slideIndex = 0, pointer } of locateComments(presentation)) {
    const box = about === 'block' ? boxOf(slideIndex, pointer.slice(1).replaceAll('/', '.')) : undefined;
    let x = Math.max(0, box?.x ?? 0);
    const y = Math.max(0, box?.y ?? 0), row = `${slideIndex}/${Math.round(y)}`;
    // Two threads at one place stand under one another.
    const shift = taken.get(`${row}/${Math.round(x)}`) ?? 0;
    taken.set(`${row}/${Math.round(x)}`, shift + 1);
    const name = `comment${index + 1}`, written = [comment, ...(comment.replies ?? [])].map((entry, order) => {
      const lines = entry.text.split(/\r\n|\r|\n/);
      if (!order && comment.resolved) lines.push(RESOLVED);
      const xml = element('office:annotation', { 'office:name': order ? `${name}-${order}` : name, 'loext:resolved': !order && comment.resolved ? 'true' : undefined, 'loext:parent-name': order ? name : undefined, 'svg:x': cm(x), 'svg:y': cm(y + shift * MARKER), 'svg:width': cm(200), 'svg:height': cm(100) },
        element('dc:creator', {}, escapeXml(entry.author)) + (time(entry.created) ? element('dc:date', {}, time(entry.created)) : '') + element('meta:creator-initials', {}, escapeXml(initials(entry.author))) + lines.map((line) => element('text:p', {}, escapeXml(line))).join(''));
      x += MARKER;
      return xml;
    });
    pages.set(slideIndex, (pages.get(slideIndex) ?? '') + written.join(''));
  }
  return pages;
}

/** The comments a page's annotations hold: `[{ comment, x, y }]`, places in points. `notes` are `{ name, parent, author, created, text, resolved, x, y }` in their order. */
export function threadsOf(notes) {
  const threads = [], step = MARKER * 0.75;
  for (const { name, parent, resolved, text, x, y, ...head } of notes) {
    const own = resolved || text.endsWith(`\n${RESOLVED}`), entry = { ...head, text: text.replace(/\n\[Resolved\]$/, '').trim() || '(no text)' };
    const beside = threads.at(-1), thread = parent ? threads.find((known) => known.name === parent) : beside && x !== undefined && Math.abs(beside.y - y) < 0.5 && Math.abs(beside.x + step * (beside.comment.replies.length + 1) - x) < 0.5 ? beside : undefined;
    if (thread) thread.comment.replies.push(entry);
    else threads.push({ name, x, y, comment: { ...entry, replies: [], resolved: own } });
  }
  return threads.map(({ comment: { replies, resolved, ...rest }, x, y }) => ({ x, y, comment: { ...rest, ...(replies.length ? { replies } : {}), ...(resolved ? { resolved: true } : {}) } }));
}
