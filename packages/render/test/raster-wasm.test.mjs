// CE-02: `/export-edge` without native modules, files or a document. The PNG engine is the resvg release Node draws with, as
// WebAssembly, so the same deck and faces give the same pixels; a vector PDF is the same file. packages/integration runs it in workerd.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, describe, test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import * as pdfLib from 'pdf-lib';
import sharp from 'sharp';
import * as edge from '../dist/export-edge.js';
import { loadFonts as loadNodeFonts } from '../dist/fonts-node.js';
import { measurePictures, toPdf, toPng, toSvg } from '../dist/index.js';
import { rasterWasmState } from '../scripts/build-raster-wasm.mjs';

const catalogs = [gallery];
const read = name => readFile(new URL(name, import.meta.url));
const rgba = async png => (await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
const uri = (bytes, type) => `data:image/${type};base64,${Buffer.from(bytes).toString('base64')}`;
const square = (href, width = 120, height = 60) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image data-opf-path="slides.0.image" href="${href}" width="${width}" height="${height}"/></svg>`;
/** The largest difference of two pictures' bytes. */
const apart = (a, b) => { assert.equal(a.length, b.length); return a.reduce((most, value, index) => Math.max(most, Math.abs(value - b[index])), 0); };

let rasterizer;
before(async () => { rasterizer = await edge.loadRasterizer(await read('../dist/raster.wasm')); });

test('raster.wasm is built from the sources beside it', () => {
  const { now, recorded } = rasterWasmState();
  assert.deepEqual(now, { sources: recorded.sources, wasm: recorded.wasm }, 'run node scripts/build-raster-wasm.mjs');
});

test('the WebAssembly engine is the resvg release of the Node engine', async () => {
  const { recorded } = rasterWasmState();
  // resvg-napi 0.15.x carries resvg 0.50.x: move wasm/Cargo.toml with it.
  assert.equal(JSON.parse(await read('../package.json')).peerDependencies['resvg-napi'], '0.15.2');
  assert.equal(recorded.resvg, '0.50.0');
});

describe('decks', () => {
  const deck = {
    slides: [
      { title: 'Quarterly review', list: ['Revenue is up', 'Costs are flat', 'Hiring is on plan'] },
      { title: 'Revenue', chart: { type: 'column', data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 3], ['Q2', 5], ['Q3', 8]] }, alt: 'Sales by quarter' } },
      { title: '분기 검토', text: '매출이 늘었습니다. 「계획」대로 진행합니다.' },
      { title: 'Flags', text: 'Germany \u{1F1E9}\u{1F1EA} and a box \u{1F4E6}' },
    ],
  };
  let node, handle;
  before(async () => {
    node = await loadNodeFonts({ pack: 'office', scripts: 'auto', presentation: deck });
    const described = node.registry.describeFaces();
    handle = await edge.loadFonts({
      faces: node.registry.exportFaces().map((face, index) => ({ ...face, weight: described[index].weight, italic: described[index].italic, scripts: described[index].scripts })),
      shapeWasm: await read('../node_modules/harfbuzzjs/dist/harfbuzz.wasm'), substitutionPolicy: 'visual',
    });
  });

  test('PNG has the pixels of Node, emoji and Korean included', async () => {
    const svgs = deck.slides.map((_, index) => toSvg(deck, index + 1, { fonts: node, catalogs }));
    const want = await toPng(svgs, { fonts: node, scale: 0.5 }), got = await edge.toPng(svgs, { fonts: handle, rasterizer, scale: 0.5 });
    for (const [index, png] of got.entries()) assert.equal(apart(await rgba(png), await rgba(want[index])), 0, `slide ${index + 1}`);
  });

  test('a vector PDF is the file of Node', async () => {
    const svgs = deck.slides.map((_, index) => toSvg(deck, index + 1, { fonts: node, catalogs }));
    assert.deepEqual(Buffer.from(await edge.toPdf(svgs, { fonts: handle, rasterizer })), Buffer.from(await toPdf(svgs, { fonts: node })));
  });

  test('a deck draws with its slide selection, and a raster PDF takes pdf-lib', async () => {
    const options = { fonts: handle, rasterizer, catalogs };
    assert.equal((await edge.toPng(deck, '1-2', options)).length, 2);
    const pdf = await edge.toPdf(deck, 1, { ...options, raster: true, pdfLib });
    assert.equal((await pdfLib.PDFDocument.load(pdf)).getPageCount(), 1);
    await assert.rejects(edge.toPdf(deck, 1, { ...options, raster: true }), error => error.code === 'converter-missing' && /pdfLib/.test(error.message));
  });
});

describe('pictures', () => {
  test('a turned JPEG is drawn upright, in PNG and PDF', async () => {
    for (let orientation = 1; orientation <= 8; orientation++) {
      const jpeg = await read(`fixtures/jpeg/orientation-${orientation}.jpg`), expected = await read(`fixtures/jpeg/expected-${orientation}.png`);
      const { width, height } = await sharp(expected).metadata();
      const svg = square(uri(jpeg, 'jpeg'), width, height);
      assert.ok(apart(await rgba(await edge.toPng(svg, { rasterizer })), await rgba(expected)) <= 4, `orientation ${orientation}`);
      const { pixels } = rasterizer.picture(jpeg, { orientation });
      assert.ok(apart(pixels, await rgba(expected)) <= 4, `orientation ${orientation}, pixels`);
      assert.match(Buffer.from(await edge.toPdf(svg, { rasterizer })).toString('latin1', 0, 8), /^%PDF-/);
    }
  });

  test('WebP is read as in Node: turned, translucent, and the first frame of an animation', async () => {
    const references = JSON.parse(await read('fixtures/webp/webp-references.json'));
    const { webpToPng } = edge.svgRasterizer({ rasterizer });
    for (const file of Object.keys(references)) {
      const bytes = await read(`fixtures/webp/${file}`), png = webpToPng(bytes), upright = await sharp(bytes).autoOrient().png().toBuffer();
      assert.ok(apart(await rgba(png), await rgba(upright)) <= 3, file);
      const { width, height } = await sharp(png).metadata(), svg = square(uri(bytes, 'webp'), width, height);
      assert.ok(apart(await rgba(await edge.toPng(svg, { rasterizer })), await rgba(await toPng(svg))) <= 3, `${file} in a slide`);
    }
  });

  test('PNG, GIF and WebP give the pixels sharp gives', async () => {
    const source = sharp({ create: { width: 40, height: 20, channels: 4, background: { r: 200, g: 60, b: 20, alpha: 0.5 } } });
    const opaque = source.clone().flatten({ background: '#fff' });
    const pictures = {
      'png with alpha': await source.clone().png().toBuffer(), 'png with a palette': await opaque.clone().png({ palette: true }).toBuffer(),
      'gray png': await opaque.clone().greyscale().png().toBuffer(), gif: await opaque.clone().gif().toBuffer(),
      'webp with alpha': await source.clone().webp({ lossless: true }).toBuffer(), 'lossy webp': await opaque.clone().webp().toBuffer(),
    };
    for (const [name, bytes] of Object.entries(pictures)) {
      const { pixels, width, height } = rasterizer.picture(bytes);
      assert.deepEqual([width, height], [40, 20], name);
      assert.ok(apart(pixels, await rgba(bytes)) <= 2, name);
      assert.deepEqual(new Uint8Array(await rgba(rasterizer.picture(bytes, { encoded: true }).png)), pixels, `${name} as PNG`);
    }
  });

  test('the scrim sampler reads the pictures sharp reads', async () => {
    const photo = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g"><stop stop-color="#102030"/><stop offset="1" stop-color="#e0d0b0"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/></svg>')).jpeg().toBuffer();
    const src = uri(photo, 'jpeg'), deck = { design: { background: { type: 'image', src } }, slides: [{ title: 'Photo' }] };
    const want = (await measurePictures(deck))(src), got = (await edge.measurePictures(deck, { rasterizer }))(src);
    assert.ok(want && got, 'both measured the background');
    want.values.forEach((value, index) => assert.ok(Math.abs(value - got.values[index]) < 0.03, `cell ${index}: ${got.values[index]} for ${value}`));
  });

  test('a broken picture names its place', async () => {
    await assert.rejects(edge.toPng(square(uri(Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), Buffer.alloc(30)]), 'webp')), { rasterizer }), error => error.code === 'image-conversion-failed' && error.path === 'slides.0.image');
    assert.throws(() => rasterizer.picture(new Uint8Array(20)), /not a PNG, JPEG, WebP or GIF/);
  });

  test('the svgRasterizer of toPptx draws at the scale it is asked for', async () => {
    const draw = edge.svgRasterizer({ rasterizer });
    assert.equal((await sharp(await draw(square(uri(await read('fixtures/jpeg/orientation-1.jpg'), 'jpeg')), { scale: 2, text: false })).metadata()).width, 240);
  });
});

test('what is missing is said', async () => {
  const words = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><text y="15">Hi</text></svg>';
  await assert.rejects(edge.toPng(words, {}), error => error.code === 'rasterizer-missing' && /raster\.wasm/.test(error.message));
  await assert.rejects(edge.toPng(words, { rasterizer }), error => error.code === 'fonts-missing');
  await assert.rejects(edge.loadRasterizer('raster.wasm'), error => error.code === 'invalid-rasterizer');
  await assert.rejects(edge.toPng('<svg', { rasterizer }), error => error.code === 'png-render-failed');
});

test('a drawing the engine cannot finish does not break the next one', async () => {
  const blank = scale => edge.toPng('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"/>', { rasterizer, scale });
  await assert.rejects(blank(40), error => error.code === 'png-render-failed');
  assert.equal((await sharp(await blank(0.1)).metadata()).width, 100);
});
