// Subsets of a color font's own tables. The hb-subset build of harfbuzzjs drops COLR, CPAL and SVG, and the letters of Noto
// Color Emoji have empty outlines, so a face cut by it alone draws nothing. Here COLRv1 (Chromium, Firefox) and OT-SVG (Safari)
// are cut to the glyphs the subset keeps and renumbered to it.
//
// hb-subset does not say which glyph became which, so the font it gets carries every glyph's id in its left side bearing; the
// ids are read back from the subset and the real bearings restored.

const PAINT_SIZE = { 1: 6, 2: 5, 4: 16, 6: 16, 8: 12, 10: 6, 11: 3, 12: 7, 14: 8, 16: 8, 18: 12, 20: 6, 22: 10, 24: 6, 26: 10, 28: 8, 30: 12, 32: 8 };
const AFFINE_SIZE = 24;
const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const u24 = (view, at) => (view.getUint8(at) << 16) | view.getUint16(at + 1);
const setU24 = (view, at, value) => { view.setUint8(at, value >>> 16); view.setUint16(at + 1, value & 0xffff); };

/** The tables of an sfnt file by tag, or null for anything else. */
export function readTables(source) {
  if (source.length < 12) return null;
  // A plain view: slice() of a Node Buffer shares its memory, and a cut table is written to.
  const font = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
  const view = viewOf(font), tables = new Map();
  if (![0x00010000, 0x74727565].includes(view.getUint32(0))) return null;
  for (let index = 0; index < view.getUint16(4); index++) {
    const at = 12 + index * 16;
    tables.set(String.fromCharCode(...font.subarray(at, at + 4)), font.subarray(view.getUint32(at + 8), view.getUint32(at + 8) + view.getUint32(at + 12)));
  }
  return tables;
}

/** An sfnt file of the tables, with its checksums. glyf comes first (font-subset.js, glyfBeforeLastTable). */
export function writeTables(tables) {
  const tags = [...tables.keys()].sort(), padded = (length) => (length + 3) & ~3, start = 12 + tags.length * 16;
  const out = new Uint8Array(start + tags.reduce((sum, tag) => sum + padded(tables.get(tag).length), 0)), view = viewOf(out);
  const power = Math.floor(Math.log2(tags.length)), sumOf = (from, to) => { let sum = 0; for (let at = from; at < to; at += 4) sum = (sum + view.getUint32(at)) >>> 0; return sum; };
  view.setUint32(0, 0x00010000);
  [tags.length, 16 << power, power, tags.length * 16 - (16 << power)].forEach((value, index) => { view.setUint16(4 + index * 2, value); });
  let offset = start, head = 0;
  for (const tag of [...tags].sort((a, b) => Number(b === "glyf") - Number(a === "glyf"))) {
    const table = tables.get(tag), at = 12 + tags.indexOf(tag) * 16;
    out.set(table, offset);
    if (tag === "head") { head = offset; view.setUint32(offset + 8, 0); }
    for (let index = 0; index < 4; index++) out[at + index] = tag.charCodeAt(index);
    view.setUint32(at + 4, sumOf(offset, offset + padded(table.length)));
    view.setUint32(at + 8, offset);
    view.setUint32(at + 12, table.length);
    offset += padded(table.length);
  }
  if (head) view.setUint32(head + 8, (0xB1B0AFBA - sumOf(0, out.length)) >>> 0);
  return out;
}

/** Where a glyph's left side bearing is in hmtx. */
const bearingAt = (tables) => { const metrics = viewOf(tables.get("hhea")).getUint16(34); return (glyph) => (glyph < metrics ? glyph * 4 + 2 : metrics * 4 + (glyph - metrics) * 2); };
const glyphCount = (tables) => viewOf(tables.get("maxp")).getUint16(4);

/** Reads COLRv1 paint graphs; throws on what the pinned fonts do not have (COLRv0 layers, variations). */
function colorGlyphs(table) {
  const view = viewOf(table);
  if (view.getUint16(0) !== 1 || view.getUint16(2) || view.getUint32(26) || view.getUint32(30)) throw new Error("Only a static COLRv1 table can be cut.");
  const baseList = view.getUint32(14), layerList = view.getUint32(18), clipList = view.getUint32(22), bases = new Map(), clips = [];
  for (let index = 0; index < view.getUint32(baseList); index++) bases.set(view.getUint16(baseList + 4 + index * 6), baseList + view.getUint32(baseList + 6 + index * 6));
  if (clipList) for (let index = 0; index < view.getUint32(clipList + 1); index++) {
    const at = clipList + 5 + index * 7, box = clipList + u24(view, at + 4);
    if (view.getUint8(box) !== 1) throw new Error("Only static clip boxes can be cut.");
    clips.push({ from: view.getUint16(at), to: view.getUint16(at + 2), box: table.subarray(box, box + 9) });
  }
  const layersOf = (at) => Array.from({ length: view.getUint8(at + 1) }, (_, index) => { const entry = view.getUint32(at + 2) + index; return layerList + view.getUint32(layerList + 4 + entry * 4); });
  return { table, view, bases, clips, layersOf };
}

/** Every glyph the color glyphs of `glyphs` are drawn with. */
function reachable({ view, bases, layersOf }, glyphs) {
  const found = new Set(), seen = new Set();
  const glyph = (id) => { if (!found.has(id)) { found.add(id); if (bases.has(id)) visit(bases.get(id)); } };
  const visit = (at) => {
    if (seen.has(at)) return;
    seen.add(at);
    const format = view.getUint8(at);
    if (!PAINT_SIZE[format]) throw new Error(`COLR paint format ${format} cannot be cut.`);
    if (format === 1) for (const layer of layersOf(at)) visit(layer);
    else if (format === 11) glyph(view.getUint16(at + 1));
    else if (format >= 10) {
      visit(at + u24(view, at + 1));
      if (format === 10) found.add(view.getUint16(at + 4));
      if (format === 32) visit(at + u24(view, at + 5));
    }
  };
  for (const id of glyphs) if (bases.has(id)) glyph(id);
  return found;
}

const concat = (parts) => { const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let at = 0; for (const part of parts) { out.set(part, at); at += part.length; } return out; };

function cutColr({ table, view, bases, clips, layersOf }, renumber) {
  const layers = [];
  // A paint's bytes with everything it points to behind it.
  const paint = (at) => {
    const format = view.getUint8(at), own = table.slice(at, at + PAINT_SIZE[format]), out = viewOf(own), parts = [own];
    let length = own.length;
    const child = (field, bytes) => { setU24(out, field, length); parts.push(bytes); length += bytes.length; };
    if (format === 1) {
      const drawn = layersOf(at).map(paint);
      out.setUint32(2, layers.length);
      layers.push(...drawn);
    } else if (format === 4 || format === 6 || format === 8) {
      const line = at + u24(view, at + 1);
      child(1, table.subarray(line, line + 3 + view.getUint16(line + 1) * 6));
    } else if (format === 11) out.setUint16(1, renumber.get(view.getUint16(at + 1)));
    else if (format >= 10) {
      child(1, paint(at + u24(view, at + 1)));
      if (format === 10) out.setUint16(4, renumber.get(view.getUint16(at + 4)));
      if (format === 12) { const affine = at + u24(view, at + 4); child(4, table.subarray(affine, affine + AFFINE_SIZE)); }
      if (format === 32) child(5, paint(at + u24(view, at + 5)));
    }
    return concat(parts);
  };
  const kept = [...bases.keys()].filter((id) => renumber.has(id)).map((id) => ({ id, glyph: renumber.get(id) })).sort((a, b) => a.glyph - b.glyph);
  const paints = kept.map(({ id }) => paint(bases.get(id)));
  const list = (head, stride, bodies, write) => {
    const start = new Uint8Array(head + bodies.length * stride), out = viewOf(start);
    let offset = start.length;
    bodies.forEach((body, index) => { write(out, index, offset); offset += body.length; });
    return concat([start, ...bodies]);
  };
  const baseList = list(4, 6, paints, (out, index, offset) => { out.setUint32(0, paints.length); out.setUint16(4 + index * 6, kept[index].glyph); out.setUint32(6 + index * 6, offset); });
  const layerList = layers.length ? list(4, 4, layers, (out, index, offset) => { out.setUint32(0, layers.length); out.setUint32(4 + index * 4, offset); }) : new Uint8Array(4);
  const clipped = kept.flatMap(({ id, glyph }) => { const clip = clips.find(({ from, to }) => id >= from && id <= to); return clip ? [{ glyph, box: clip.box }] : []; });
  const clipList = list(5, 7, clipped.map(({ box }) => box), (out, index, offset) => { out.setUint8(0, 1); out.setUint32(1, clipped.length); out.setUint16(5 + index * 7, clipped[index].glyph); out.setUint16(7 + index * 7, clipped[index].glyph); setU24(out, 9 + index * 7, offset); });
  const head = new Uint8Array(34), out = viewOf(head);
  out.setUint16(0, 1);
  out.setUint32(14, head.length);
  out.setUint32(18, head.length + baseList.length);
  if (clipped.length) out.setUint32(22, head.length + baseList.length + layerList.length);
  return concat(clipped.length ? [head, baseList, layerList, clipList] : [head, baseList, layerList]);
}

/** The element of an SVG document that has `id`, as text. */
function elementWithId(text, id) {
  const at = text.indexOf(` id="${id}"`);
  if (at < 0) return null;
  const start = text.lastIndexOf("<", at), name = /^<([\w:-]+)/u.exec(text.slice(start, start + 40))?.[1];
  const tags = new RegExp(`<(/?)${name}(?=[\\s/>])[^>]*?(/?)>`, "gu");
  tags.lastIndex = start;
  for (let depth = 0, tag = tags.exec(text); tag; tag = tags.exec(text)) {
    if (tag[1]) depth--;
    else if (!tag[2]) depth++;
    if (depth === 0) return text.slice(start, tags.lastIndex);
  }
  return null;
}

/** One document per kept glyph: its element under the new glyph id, and the definitions it refers to. */
function cutSvg(table, renumber) {
  const view = viewOf(table), list = view.getUint32(2), documents = new Map(), cut = [];
  const entries = Array.from({ length: view.getUint16(list) }, (_, index) => { const at = list + 2 + index * 12; return { from: view.getUint16(at), to: view.getUint16(at + 2), start: list + view.getUint32(at + 4), length: view.getUint32(at + 8) }; });
  for (const [id, glyph] of renumber) {
    const entry = entries.find(({ from, to }) => id >= from && id <= to);
    if (!entry) continue;
    const bytes = table.subarray(entry.start, entry.start + entry.length);
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) throw new Error("A compressed SVG document cannot be cut.");
    let text = documents.get(entry.start);
    if (text === undefined) { text = new TextDecoder().decode(bytes); documents.set(entry.start, text); }
    const drawn = elementWithId(text, `glyph${id}`);
    if (!drawn) continue;
    const definitions = new Map(), pending = [drawn];
    while (pending.length) for (const [, name] of pending.pop().matchAll(/(?:href="|url\()#([^")]+)/gu)) {
      if (definitions.has(name)) continue;
      const definition = elementWithId(text, name);
      if (!definition) throw new Error(`The SVG glyph ${id} refers to a missing ${name}.`);
      definitions.set(name, definition);
      pending.push(definition);
    }
    const root = /<svg\b[^>]*>/u.exec(text)[0];
    cut.push({ glyph, bytes: new TextEncoder().encode(`${root}<defs>${[...definitions.values()].join("")}</defs>${drawn.replace(` id="glyph${id}"`, ` id="glyph${glyph}"`)}</svg>`) });
  }
  if (!cut.length) return null;
  cut.sort((a, b) => a.glyph - b.glyph);
  const head = new Uint8Array(10 + 2 + cut.length * 12), out = viewOf(head);
  out.setUint32(2, 10);
  out.setUint16(10, cut.length);
  let offset = head.length - 10;
  cut.forEach(({ glyph, bytes }, index) => {
    const at = 12 + index * 12;
    out.setUint16(at, glyph);
    out.setUint16(at + 2, glyph);
    out.setUint32(at + 4, offset);
    out.setUint32(at + 8, bytes.length);
    offset += bytes.length;
  });
  return concat([head, ...cut.map(({ bytes }) => bytes)]);
}

/**
 * A color face cut to the code points, or null when its tables are not ones this can cut (the whole face is embedded then).
 * `cut(font, codePoints, glyphs)` is hb-subset: the font bytes for the code points and the extra glyph ids.
 */
export function subsetColorFont(tables, codePoints, cut) {
  try {
    const colors = colorGlyphs(tables.get("COLR")), at = bearingAt(tables), bearings = viewOf(tables.get("hmtx"));
    const tagged = new Map(tables), hmtx = tables.get("hmtx").slice();
    for (const tag of ["COLR", "CPAL", "SVG "]) tagged.delete(tag);
    for (let glyph = 0; glyph < glyphCount(tables); glyph++) viewOf(hmtx).setUint16(at(glyph), glyph);
    tagged.set("hmtx", hmtx);
    const font = writeTables(tagged);
    const cutTo = (glyphs) => {
      const result = readTables(cut(font, codePoints, glyphs) ?? new Uint8Array());
      if (!result) throw new Error("HarfBuzz cannot cut the face.");
      const place = bearingAt(result), metrics = viewOf(result.get("hmtx"));
      return { result, place, old: Array.from({ length: glyphCount(result) }, (_, glyph) => metrics.getUint16(place(glyph))) };
    };
    const { result, place, old } = cutTo(reachable(colors, cutTo([]).old));
    const renumber = new Map(old.map((id, glyph) => [id, glyph])), metrics = result.get("hmtx").slice();
    old.forEach((id, glyph) => { viewOf(metrics).setInt16(place(glyph), bearings.getInt16(at(id))); });
    const out = new Map([...result].map(([tag, table]) => [tag, table.slice()]));
    out.set("hmtx", metrics);
    out.set("COLR", cutColr(colors, renumber));
    out.set("CPAL", tables.get("CPAL"));
    const svg = tables.has("SVG ") ? cutSvg(tables.get("SVG "), renumber) : null;
    if (svg) out.set("SVG ", svg);
    return writeTables(out);
  } catch {
    return null;
  }
}
