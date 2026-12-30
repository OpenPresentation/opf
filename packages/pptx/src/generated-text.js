// Text the export writes from the content (a step's number, a chart's value list) is the drawing of that content: the import leaves it to
// the content, unless someone typed other words into the shape in PowerPoint, LibreOffice or Keynote.

/** Compared as read: the spaces and line ends a save adds or drops say nothing. */
const plain = text => String(text ?? '').normalize('NFC').replace(/[\u00AD\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, '').replace(/\s+/gu, ' ').trim();

/** Whether a generated shape that was written with `label` holds other words now. An emptied shape holds none to keep. */
export const wasRetyped = (text, label) => plain(text) !== '' && plain(text) !== plain(label);

/** A list number or step number of any style and script (1, 01., (iv), b), ٣, 三): what a badge or chip holds in a file without tags. */
const NUMBER = /^\(?(?:\p{Nd}{1,5}|[ivxlcdm]{1,8}|\p{L}{1,2}|[〇一二三四五六七八九十百]{1,5})[.)]?$/iu;
export const isListNumber = text => plain(text) === '' || NUMBER.test(plain(text));
