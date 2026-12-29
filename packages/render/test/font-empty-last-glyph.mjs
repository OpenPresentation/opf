// opf#921: a TrueType file whose last table is `glyf` and whose last glyph is empty (a space) made fontkit read past the end of the
// file, so exports that parse a caller's own font failed with a RangeError. fontkit 3.1 no longer does; this keeps it so in every
// place that reads font bytes: the registry, the vector PDF and text drawn as outlines.
import assert from 'node:assert/strict';
import { create } from 'fontkit';
import { createFontRegistry } from '../dist/font-registry.js';
import { FontLibrary } from '../dist/pdf-fonts.js';

/** A TrueType font of two glyphs, .notdef (a box) and the empty glyph of `character`, with `glyf` as its last table. */
function fontOf(character) {
  const u16 = (...values) => { const bytes = Buffer.alloc(values.length * 2); values.forEach((value, index) => bytes.writeUInt16BE(value & 0xffff, index * 2)); return bytes; };
  const u32 = (...values) => { const bytes = Buffer.alloc(values.length * 4); values.forEach((value, index) => bytes.writeUInt32BE(value >>> 0, index * 4)); return bytes; };
  const box = Buffer.concat([u16(1, 0, 0, 500, 700, 3, 0), Buffer.from([1, 1, 1, 1]), u16(0, 500, 0, -500), u16(0, 0, 700, 0)]);
  const code = character.codePointAt(0);
  const cmap = Buffer.concat([u16(0, 1, 3, 1), u32(12), u16(4, 32, 0, 4, 4, 1, 0), u16(code, 0xffff), u16(0), u16(code, 0xffff), u16(1 - code, 1), u16(0, 0)]);
  const text = Buffer.from('Glyf Last', 'utf16le').swap16();
  const name = Buffer.concat([u16(0, 3, 42), ...[1, 4, 6].map((id) => u16(3, 1, 0x409, id, text.length, 0)), text]);
  const tables = {
    cmap, head: Buffer.concat([u32(0x10000, 0x10000, 0, 0x5F0F3CF5), u16(0, 1000), Buffer.alloc(16), u16(0, 0, 500, 700, 0, 8, 2, 0, 0)]),
    hhea: Buffer.concat([u32(0x10000), u16(800, -200, 0, 600, 0, 0, 500, 1, 0, 0, 0, 0, 0, 0, 0, 2)]), hmtx: u16(600, 0, 250, 0),
    loca: u16(0, box.length / 2, box.length / 2), maxp: Buffer.concat([u32(0x10000), u16(2, 4, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]), name, post: Buffer.concat([u32(0x30000), Buffer.alloc(28)]), glyf: box,
  };
  const entries = [], bodies = [];
  let offset = 12 + 16 * Object.keys(tables).length;
  for (const [tag, bytes] of Object.entries(tables)) {
    entries.push({ tag, record: Buffer.concat([Buffer.from(tag), u32(0, offset, bytes.length)]) });
    const last = tag === 'glyf', padded = last ? bytes : Buffer.concat([bytes, Buffer.alloc(-bytes.length & 3)]);
    bodies.push(padded); offset += padded.length;
  }
  entries.sort((a, b) => (a.tag < b.tag ? -1 : 1));
  return new Uint8Array(Buffer.concat([u32(0x10000), u16(entries.length, 128, 3, 0), ...entries.map((entry) => entry.record), ...bodies]));
}

const data = fontOf(' ');
const run = create(data).layout('  ');
assert.deepEqual(run.positions.map((position) => position.xAdvance), [250, 250], 'the empty last glyph has its own width');
assert.deepEqual({ ...run.glyphs[0].cbox }, { minX: 0, minY: 0, maxX: 0, maxY: 0 }, 'and an empty box');

const registry = createFontRegistry([{ data, family: 'Glyf Last' }]);
assert.equal(registry.describeFaces()[0].family, 'Glyf Last');
assert.ok(registry.textMeasurement.measure("  ", 100, { fontFamily: "Glyf Last" }) > 0, 'the registry measures it');

const diagnostics = [], face = new FontLibrary({ onDiagnostic: (diagnostic) => diagnostics.push(diagnostic) }).addData(data, 'test', 'Glyf Last');
assert.ok(face, `the PDF font library takes it: ${JSON.stringify(diagnostics)}`);
console.log('A font that ends with an empty glyph is read: advance, box, registry and PDF library');
