import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide, layoutFurniture} from '../dist/composition.js';
import { PICTURE_BULLET_SCALE } from '../dist/composition.js';

// Two geometry decisions recorded in docs/design-resolution.md and docs/dynamic-composition.md:
// the picture-bullet box (measured against desktop PowerPoint) and the alignment of furniture image parts.
const png = (width, height) => {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;
};
const uri = (type, bytes) => `data:image/${type};base64,${Buffer.from(bytes).toString('base64')}`;
const be16 = value => [value >> 8, value & 255], le16 = value => [value & 255, value >> 8], le24 = value => [value & 255, (value >> 8) & 255, value >> 16];
const jpeg = (width, height) => uri('jpeg', [0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
const gif = (width, height) => uri('gif', [...Buffer.from('GIF89a'), ...le16(width), ...le16(height), 0, 0, 0]);
const webp = (width, height) => uri('webp', [...Buffer.from('RIFF'), 30, 0, 0, 0, ...Buffer.from('WEBPVP8X'), 10, 0, 0, 0, 0, 0, 0, 0, ...le24(width - 1), ...le24(height - 1)]);
const svg = markup => `data:image/svg+xml;base64,${Buffer.from(markup).toString('base64')}`;
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} vs ${expected}`);

test('a picture bullet draws as a square 0.65 of the font size with its bottom on the baseline and its left at the marker', () => {
  assert.equal(PICTURE_BULLET_SCALE, 0.65);
  const presentation = {design: {list: { bullet: 'image' }}, organization: {id: 'acme', name: 'Acme', logo: png(64, 64)}};
  const result = composeSlide({title: 'List', items: ['One', {text: 'Two', level: 1}, 'Three']}, {presentation});
  const entries = result.items.find(item => item.field === 'items').text.listEntries;
  assert.equal(entries.length, 3);
  for (const entry of entries) {
    const side = entry.marker.fontSize * 0.65;
    assert.deepEqual(entry.bulletBox, {x: entry.marker.x, y: entry.marker.y - side, width: side, height: side});
  }
  // PowerPoint's measured sizes at 25 px text (18.75 pt) and 16 px text (12 pt): about 16 and 10 px.
  near(25 * PICTURE_BULLET_SCALE, 16.25, 'a 25 px list');
  near(16 * PICTURE_BULLET_SCALE, 10.4, 'a 16 px list');
  const plain = composeSlide({title: 'List', items: ['One']}, {});
  assert.equal(plain.items.find(item => item.field === 'items').text.listEntries[0].bulletBox, undefined, 'glyph markers carry no box');
});

test('furniture images and logos align like the zone text: left edge, centered, right edge', () => {
  const presentation = {organization: {id: 'acme', name: 'Acme', logo: {icon: png(128, 128)}}, design: {header: {start: {image: png(128, 128)}, center: {image: 'var:organization.logo.icon'}, end: {image: png(128, 128)}}, footer: {start: {image: 'var:organization.logo.icon'}, end: {text: 'Right'}}}};
  const layout = layoutFurniture({}, {presentation});
  // RR-91: zones are columns on the content inset (padding .08, gutter 2% of the width) when their neighbours are occupied.
  const inset = 0.08 * 720, gutter = 1280 * 0.02, zoneWidth = (1280 - 2 * inset - 2 * gutter) / 3;
  const zoneX = {left: inset, center: inset + zoneWidth + gutter, right: inset + 2 * (zoneWidth + gutter)};
  const images = layout.parts.filter(part => part.type === 'image');
  assert.equal(images.length, 4);
  for (const part of images) {
    near(part.box.width, part.box.height, `${part.kind} ${part.zone} ${part.field} is as wide as it is tall`);
    const expected = part.zone === 'start' ? zoneX.left : part.zone === 'center' ? zoneX.center + (zoneWidth - part.box.width) / 2 : zoneX.right + zoneWidth - part.box.width;
    near(part.box.x, expected, `${part.kind} ${part.zone} ${part.field} x`);
  }
  // The text of the same zone still spans the full zone box, so its left and right edges are the images' edges.
  const right = layout.parts.find(part => part.type === 'text' && part.zone === 'end');
  near(right.box.x + right.box.width, images.find(part => part.zone === 'end').box.x + images.find(part => part.zone === 'end').box.width, 'right edges meet');
  // LH-38: the header band starts half a content margin (28.8 px at the default padding) from the top edge.
  near(images.find(part => part.kind === 'header').box.y, 720 * 0.04, 'header image top');
  // The zone is the document's word; the alignment is the engine's (`left` is the start edge in this left-to-right deck).
  assert.deepEqual(layout.parts.map(part => part.alignment), layout.parts.map(part => ({start: 'left', center: 'center', end: 'right'})[part.zone]));
  // A logo reference draws the organization's asset and keeps the reference it came from.
  const logo = images.find(part => part.kind === 'footer');
  assert.deepEqual([logo.field, logo.reference, logo.sourcePath, logo.image], ['image', 'var:organization.logo.icon', 'organization.logo.icon', png(128, 128)]);
});

test('a furniture image keeps its own proportions, capped at the zone; unreadable sources are square', () => {
  const place = (image, zone = 'end') => layoutFurniture({}, {presentation: {design: {header: {[zone]: {image}}}}}).parts[0];
  const wide = place(png(400, 100));
  near(wide.box.width, wide.box.height * 4, 'a 4:1 PNG');
  near(wide.box.x + wide.box.width, 1280 - 0.08 * 720, 'the wide image still ends at the content edge');
  const tall = place(png(50, 100), 'start');
  near(tall.box.width, tall.box.height / 2, 'a 1:2 PNG');
  near(tall.box.x, 0.08 * 720, 'the tall image starts at the content inset');
  const huge = place(png(4000, 100), 'center');
  near(huge.box.width, 1280 - 2 * 0.08 * 720, 'an extreme ratio is capped at the zone (a lone zone spans the content width)');
  near(huge.box.x, 0.08 * 720, 'a capped centered image fills the zone');
  for (const [name, image] of [['JPEG', jpeg(300, 100)], ['GIF', gif(300, 100)], ['WebP', webp(300, 100)]]) near(place(image).box.width / place(image).box.height, 3, `a 3:1 ${name}`);
  const vector = place(svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><rect width="300" height="100"/></svg>'));
  near(vector.box.width, vector.box.height * 3, 'an SVG viewBox');
  const sized = place(svg('<svg xmlns="http://www.w3.org/2000/svg" width="200px" height="50"/>'));
  near(sized.box.width, sized.box.height * 4, 'SVG width and height');
  for (const unreadable of ['./assets/logo.svg', 'https://example.com/logo.png', 'asset:missing', 'data:image/png;base64,not-a-png']) {
    const part = place(unreadable);
    near(part.box.width, part.box.height, `${unreadable} falls back to a square`);
  }
});

test('asset references resolve through the deck assets for the image proportions', () => {
  const presentation = {assets: {wordmark: {src: png(300, 100)}, alias: 'asset:wordmark', loop: 'asset:loop'}, design: {header: {end: {image: 'asset:alias'}}, footer: {start: {image: 'asset:loop'}}}};
  const [header, footer] = layoutFurniture({}, {presentation}).parts;
  near(header.box.width, header.box.height * 3, 'a chain of references');
  near(footer.box.width, footer.box.height, 'a reference loop is unreadable');
});

// Only a bounded prefix of a data URI is decoded, and results are memoized per source.
const furnitureAspect = image => { const part = layoutFurniture({}, {presentation: {design: {header: {end: {image}}}}}).parts[0]; return part.box.width / part.box.height; };
const padded = (head, bytes) => Buffer.concat([Buffer.from(head), Buffer.alloc(bytes, 7)]);
const pngBytes = (width, height, extra) => {
  const head = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(head);
  head.writeUInt32BE(width, 16); head.writeUInt32BE(height, 20);
  return padded(head, extra);
};
const jpegWithApp = (width, height, appBytes) => {
  const segments = [];
  for (let left = appBytes; left > 0; left -= 65000) { const size = Math.min(left, 65000); segments.push(Buffer.from([0xff, 0xe2, ...be16(size + 2)]), Buffer.alloc(size, 1)); }
  return Buffer.concat([Buffer.from([0xff, 0xd8]), ...segments, Buffer.from([0xff, 0xc0, 0, 17, 8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])]);
};

test('a 5 MB data URI is read from its prefix: fast, and the rest of the payload is never decoded', () => {
  const big = `data:image/png;base64,${pngBytes(300, 100, 5 * 1024 * 1024).toString('base64')}`;
  assert.ok(big.length > 6.5e6);
  const started = performance.now();
  near(furnitureAspect(big), 3, 'a 5 MB PNG');
  assert.ok(performance.now() - started < 250, `a 5 MB PNG resolved in ${performance.now() - started} ms`);
  // The tail is not even valid base64: only a prefix decode can succeed.
  const prefixOnly = `data:image/png;base64,${pngBytes(200, 100, 100_000).toString('base64')}${'!'.repeat(1_000_000)}`;
  near(furnitureAspect(prefixOnly), 2, 'only the prefix is decoded');
  const gif = `data:image/gif;base64,${padded(Buffer.from([...Buffer.from('GIF89a'), ...le16(300), ...le16(100), 0, 0, 0]), 2_000_000).toString('base64')}`;
  near(furnitureAspect(gif), 3, 'a large GIF');
  // Repeats and a full cache keep answering the same.
  for (let round = 0; round < 3; round++) for (let index = 1; index <= 80; index++) near(furnitureAspect(png(index * 10, 100)), index / 10, `repeat ${index}`);
});

test('a JPEG whose frame header is past the 64 KiB prefix is read from a larger bound; past 1 MiB it is a square', () => {
  const as = bytes => `data:image/jpeg;base64,${bytes.toString('base64')}`;
  near(furnitureAspect(as(jpegWithApp(300, 100, 1000))), 3, 'a header inside the prefix');
  near(furnitureAspect(as(jpegWithApp(300, 100, 200_000))), 3, 'a header at about 200 KB (large ICC/EXIF)');
  near(furnitureAspect(as(jpegWithApp(300, 100, 1_200_000))), 1, 'a header past 1 MiB is unreadable: a square');
});

test('percent-encoded and large SVG data URIs read only the root tag', () => {
  const root = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100">';
  near(furnitureAspect(`data:image/svg+xml,${encodeURIComponent(`${root}<!--${'x'.repeat(1_000_000)}--></svg>`)}`), 3, 'percent-encoded, large body');
  near(furnitureAspect(svg(`${root}<!--${'x'.repeat(2_000_000)}--></svg>`)), 3, 'base64, large body');
  near(furnitureAspect(svg(`<!--${'x'.repeat(100_000)}-->${root}</svg>`)), 1, 'a root tag past the prefix is unreadable: a square');
  // A multi-byte character cut by the prefix, or a cut escape, never throws.
  near(furnitureAspect(`data:image/svg+xml,${encodeURIComponent(`${root}</svg>${'é'.repeat(100_000)}`)}`), 3, 'a cut percent escape');
});
