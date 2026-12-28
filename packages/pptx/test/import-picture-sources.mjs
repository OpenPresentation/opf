// I4 (decks study, native testing): an imported picture resolves from the imported deck.
// A picture PowerPoint created imports as its bytes (a data: URI). A picture OPF exported from a relative path used to come back as that
// path (the image tag's `src`, RR-94, and the document records' design and asset values), which resolves only beside the source deck:
// rendered elsewhere it was `render/unresolved-asset`. One rule now: every imported picture is its bytes; only an http(s) URL, which
// names the same picture wherever the deck is, is given back as written (RR-94).
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYEJRGAQAAAFHwEBjUa2uAAAAABJRU5ErkJggg==', 'base64')); // a 2x2 PNG
const embedded = `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
const withPictures = {imageResolver: src => (src.endsWith('.png') ? {data: png, mediaType: 'image/png'} : undefined)};
const roundTrip = async (deck, options = {}) => {
  const diagnostics = [];
  const imported = await fromPptx(await toPptx(deck, {...withPictures, ...options}), {onDiagnostic: item => diagnostics.push(item)});
  return {imported, diagnostics};
};
const sources = value => {
  const found = [];
  const walk = (node, path) => {
    if (Array.isArray(node)) node.forEach((item, index) => walk(item, `${path}.${index}`));
    else if (node && typeof node === 'object') for (const [key, item] of Object.entries(node)) walk(item, path ? `${path}.${key}` : key);
    else if (typeof node === 'string' && /\.png$/i.test(node)) found.push(`${path}: ${node}`);
  };
  walk(value, '');
  return found;
};

// 1. Image blocks, a slide background and the assets registry authored from relative paths import as the pictures' bytes, with and
//    without the provenance records.
{
  const deck = {
    name: 'Picture sources', assets: {photo: {src: 'pictures/photo.png', alt: 'A harbor at dawn'}},
    slides: [
      {title: 'A block', blocks: [{region: 'start', image: {src: './pictures/chart.png', alt: 'A bar chart'}}, {region: 'center+end', text: 'Beside the picture.'}]},
      {title: 'A registry picture', blocks: [{region: 'start', image: 'asset:photo'}, {region: 'center+end', text: 'From the registry.'}]},
      {title: 'A background', design: {background: { image: { src: 'pictures/texture.png', alt: 'Paper texture' } }}, text: 'Over a picture.'}
    ]
  };
  for (const provenance of [undefined, false]) {
    const {imported, diagnostics} = await roundTrip(deck, provenance === false ? {provenance: false} : {});
    assert.deepEqual(sources(imported), [], `provenance ${provenance}: no imported value names a relative picture path`);
    assert.deepEqual(diagnostics.filter(item => /unresolved/.test(item.code)), [], 'nothing is unresolved');
    const block = imported.slides[0].blocks.find(item => item.image)?.image;
    assert.equal(block.src, embedded, 'the block picture is its bytes');
    assert.equal(block.alt, 'A bar chart');
    if (provenance === undefined) {
      assert.equal(imported.assets?.photo?.src, embedded, 'the registry asset is its bytes');
      assert.equal(imported.assets.photo.alt, 'A harbor at dawn');
      // The block's `asset:` reference is not restored (it was not before I4 either): it imports as the asset's picture, its bytes.
      assert.deepEqual(imported.slides[1].blocks.find(item => item.image)?.image, {src: embedded, alt: 'A harbor at dawn'}, 'the registry picture is its bytes');
      assert.equal(imported.slides[2].design?.background?.image?.src, embedded, 'the slide background is its bytes');
    }
  }
}

// 2. A URL is given back as written while the picture bytes are unchanged (RR-94).
{
  const url = 'https://example.com/pictures/chart.png';
  const {imported} = await roundTrip({name: 'URL', slides: [{title: 'A URL', blocks: [{region: 'start', image: url}, {region: 'center+end', text: 'Beside.'}]}]});
  assert.equal(imported.slides[0].blocks.find(item => item.image)?.image.src ?? imported.slides[0].blocks.find(item => item.image)?.image, url);
}

// 3. The record of an earlier export that names a relative path (the RR-94 form) is not given back either: the picture is its bytes.
{
  const files = unzipSync(await toPptx({name: 'Earlier', slides: [{title: 'Earlier export', blocks: [{region: 'start', image: 'https://example.com/chart.png'}, {region: 'center+end', text: 'Beside.'}]}]}, withPictures));
  const tag = Object.keys(files).find(path => /^ppt\/tags\/opfImage\d+\.xml$/.test(path));
  const decode = hex => JSON.parse(new TextDecoder().decode(Uint8Array.from(hex.match(/../g), byte => parseInt(byte, 16))));
  const encode = value => [...new TextEncoder().encode(JSON.stringify(value))].map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  files[tag] = strToU8(strFromU8(files[tag]).replace(/val="([0-9A-F]+)"/, (_match, hex) => {
    const record = decode(hex);
    assert.equal(record.src, 'https://example.com/chart.png');
    delete record.sig;
    return `val="${encode({...record, src: 'pictures/chart.png'})}"`;
  }));
  const imported = await fromPptx(zipSync(files));
  assert.equal(imported.slides[0].blocks.find(item => item.image)?.image.src, embedded, 'a recorded relative path imports as the picture\'s bytes');
}

// 4. A picture PowerPoint created (no OPF records at all) is its bytes: the same rule.
{
  const files = unzipSync(await toPptx({name: 'Plain', slides: [{title: 'Plain', blocks: [{region: 'start', image: 'pictures/chart.png'}, {region: 'center+end', text: 'Beside.'}]}]}, {...withPictures, provenance: false}));
  for (const path of Object.keys(files)) if (/^ppt\/tags\//.test(path)) delete files[path];
  for (const path of Object.keys(files)) if (/^ppt\/slides\/slide\d+\.xml$/.test(path)) files[path] = strToU8(strFromU8(files[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, ''));
  for (const path of Object.keys(files)) if (/^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/.test(path)) files[path] = strToU8(strFromU8(files[path]).replace(/<Relationship [^>]*\/tags\/[^>]*\/>/g, ''));
  const imported = await fromPptx(zipSync(files));
  assert.deepEqual(sources(imported), []);
  assert.ok(JSON.stringify(imported).includes(embedded), 'the picture imports as its bytes');
}

console.log('import-picture-sources passed: blocks, the asset registry and backgrounds import as embedded bytes, web addresses are restored, forged records and plain PowerPoint pictures import their bytes.');
