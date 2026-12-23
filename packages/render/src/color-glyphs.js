// Color glyphs resvg cannot paint from COLRv1. It has no Porter-Duff mode but source-over: the others it paints as if they were that one,
// which leaves a dark box over the glyph (Noto Color Emoji 0.4.8: all 262 flags and 32 more of 4,012, 📦, 💻 and ⚠ among them). The font's `SVG `
// table holds the same drawings without those modes, and resvg reads it for a glyph that COLR lacks. So such a glyph is taken out of
// COLR, in the copy of the font given to resvg only.
//
// resvg parses a glyph's whole SVG document for every glyph it draws, and most of these glyphs share one of 14 MB (0.6 s each). So each
// gets a document with its own drawing alone, and the documents of the glyphs COLR still draws go.

const SOURCE_OVER = 3, FIRST_BLEND_MODE = 13;
const PAINT = { layers: 1, glyph: 10, colorGlyph: 11, firstTransform: 12, lastTransform: 31, composite: 32 };

/** The bytes of a color font with every glyph drawn from the table resvg can paint, or null when there is nothing to change. */
export function repairColorFont(bytes) {
  const font = Buffer.from(bytes);
  const colr = findTable(font, "COLR"), svg = findTable(font, "SVG ");
  if (!colr || !svg || font.readUInt16BE(colr.offset) !== 1) return null;
  const documents = svgDocuments(font, svg.offset);
  const list = colr.offset + font.readUInt32BE(colr.offset + 14);
  const count = font.readUInt32BE(list);
  const paints = paintGraph(font, list, count, colr.offset + font.readUInt32BE(colr.offset + 18));
  const moved = [];
  let kept = 0;
  for (let index = 0; index < count; index++) {
    const record = list + 4 + index * 6, glyph = font.readUInt16BE(record);
    const document = paints.drawable(list + font.readUInt32BE(record + 2)) ? null : documents(glyph);
    if (document) moved.push([glyph, document]);
    else font.copyWithin(list + 4 + kept++ * 6, record, record + 6);
  }
  if (!moved.length) return null;
  font.writeUInt32BE(kept, list);
  const table = svgTable(moved);
  font.writeUInt32BE(font.length, svg.record + 8);
  font.writeUInt32BE(table.length, svg.record + 12);
  return Buffer.concat([font, table]);
}

function findTable(font, tag) {
  for (let index = 0; index < font.readUInt16BE(4); index++) {
    const record = 12 + index * 16;
    if (font.toString("latin1", record, record + 4) === tag) return { record, offset: font.readUInt32BE(record + 8) };
  }
  return null;
}

function paintGraph(font, list, count, layers) {
  const glyphs = new Map();
  for (let index = 0; index < count; index++) glyphs.set(font.readUInt16BE(list + 4 + index * 6), list + font.readUInt32BE(list + 6 + index * 6));
  const known = new Map();
  // Whether resvg draws the paint at `at` and every paint under it.
  const drawable = at => {
    if (!known.has(at)) {
      known.set(at, true);
      known.set(at, under(at));
    }
    return known.get(at);
  };
  const child = (at, field) => drawable(at + font.readUIntBE(at + field, 3));
  const under = at => {
    const format = font.readUInt8(at);
    if (format === PAINT.layers) {
      const first = font.readUInt32BE(at + 2);
      return Array.from({ length: font.readUInt8(at + 1) }, (_, index) => layers + font.readUInt32BE(layers + 4 + (first + index) * 4)).every(drawable);
    }
    if (format === PAINT.colorGlyph) {
      const glyph = glyphs.get(font.readUInt16BE(at + 1));
      return glyph === undefined || drawable(glyph);
    }
    if (format === PAINT.composite) {
      const mode = font.readUInt8(at + 4);
      return (mode === SOURCE_OVER || mode >= FIRST_BLEND_MODE) && child(at, 1) && child(at, 5);
    }
    if (format === PAINT.glyph || (format >= PAINT.firstTransform && format <= PAINT.lastTransform)) return child(at, 1);
    return true;
  };
  return { drawable };
}

/** Gives a glyph's own SVG document, cut from the document it shares, or null when the font has none (or a compressed one). */
function svgDocuments(font, table) {
  const list = table + font.readUInt32BE(table + 2);
  const records = Array.from({ length: font.readUInt16BE(list) }, (_, index) => {
    const at = list + 2 + index * 12;
    return { first: font.readUInt16BE(at), last: font.readUInt16BE(at + 2), start: list + font.readUInt32BE(at + 4), length: font.readUInt32BE(at + 8) };
  });
  return glyph => {
    const record = records.find(({ first, last }) => glyph >= first && glyph <= last);
    if (!record) return null;
    record.document ??= indexDocument(font.toString("latin1", record.start, record.start + record.length));
    return record.document.only(`glyph${glyph}`);
  };
}

function indexDocument(source) {
  const root = /<svg\b[^>]*>/.exec(source)?.[0];
  const starts = new Map();
  for (const match of source.matchAll(/<\w+\b[^>]*?\sid="([^"]+)"/g)) starts.set(match[1], match.index);
  const element = id => {
    const start = starts.get(id), name = /\w+/y;
    name.lastIndex = start + 1;
    const tag = new RegExp(`<(/?)${name.exec(source)[0]}\\b[^>]*?(/?)>`, "g");
    tag.lastIndex = start;
    let depth = 0;
    do {
      const [, closing, empty] = tag.exec(source);
      depth += closing ? -1 : empty ? 0 : 1;
    } while (depth);
    return source.slice(start, tag.lastIndex);
  };
  return {
    only(id) {
      if (!root || !starts.has(id)) return null;
      const drawing = element(id), used = new Map();
      const collect = text => {
        for (const [, reference] of text.matchAll(/(?:href="#|url\(#)([^")]+)/g)) {
          if (used.has(reference) || !starts.has(reference)) continue;
          used.set(reference, element(reference));
          collect(used.get(reference));
        }
      };
      collect(drawing);
      // The font writes `fill="black"` on some shapes that other places reuse in another color. It would win there (a French flag with a
      // black stripe), and black is what a shape without a fill gets, so it goes.
      return `${root}<defs>${[...used.values()].join("")}</defs>${drawing}</svg>`
        .replace(/<path\b[^>]*\sid="[^>]*>/g, path => path.replace(' fill="black"', ""));
    },
  };
}

function svgTable(documents) {
  const texts = documents.map(([, text]) => Buffer.from(text, "latin1"));
  const head = Buffer.alloc(12 + documents.length * 12);
  head.writeUInt32BE(10, 2);
  head.writeUInt16BE(documents.length, 10);
  let offset = 2 + documents.length * 12;
  documents.forEach(([glyph], index) => {
    const at = 12 + index * 12;
    head.writeUInt16BE(glyph, at);
    head.writeUInt16BE(glyph, at + 2);
    head.writeUInt32BE(offset, at + 4);
    head.writeUInt32BE(texts[index].length, at + 8);
    offset += texts[index].length;
  });
  return Buffer.concat([head, ...texts]);
}
