import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../src/index.js';
import {rasterMetadata} from '../src/image-geometry.js';
import {prepareSvg, SVG_BLIP_NS, SVG_BLIP_URI} from '../src/svg-image.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 8"><path d="M0 0h8v8z"/></svg>';
const cases = [['emf'], ['wmf'], ['emf', 'svg'], ['wmf', 'png'], ['emf', 'png'], ['wmf', 'svg']];
const alt = 'Diagram & caption';
const entries = unzipSync(await toPptx({slides: cases.map(() => ({image: {src: png, alt}}))}, {provenance: false}));
const emf = new Uint8Array(108);
emf.set([1, 0, 0, 0, 108]);
emf.set(strToU8(' EMF'), 40);
entries['ppt/media/sample.emf'] = emf;
entries['ppt/media/sample.wmf'] = Uint8Array.of(0xd7, 0xcd, 0xc6, 0x9a, ...new Uint8Array(36));
entries['ppt/media/sample.svg'] = strToU8(svg);
for (const [i, [format, alternative]] of cases.entries()) {
  const path = `ppt/slides/slide${i + 1}.xml`, rels = `ppt/slides/_rels/slide${i + 1}.xml.rels`;
  const rel = ext => `<Relationship Id="rId${ext}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/sample.${ext}"/>`;
  entries[rels] = strToU8(strFromU8(entries[rels]).replace('</Relationships>', rel(format) + rel('svg') + '</Relationships>'));
  entries[path] = strToU8(strFromU8(entries[path]).replace(/<p:pic>[\s\S]*?<\/p:pic>/, original => {
    const extension = alternative === 'svg'
      ? `<a:extLst><a:ext uri="${SVG_BLIP_URI}"><asvg:svgBlip xmlns:asvg="${SVG_BLIP_NS}" r:embed="rIdsvg"/></a:ext></a:extLst>` : '';
    const picture = original.replace(/<a:blip\b[^>]*\/>|<a:blip\b[^>]*>[\s\S]*?<\/a:blip>/, `<a:blip r:embed="rId${format}">${extension}</a:blip>`);
    return alternative === 'png'
      ? `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="a">${picture}</mc:Choice><mc:Fallback>${original}</mc:Fallback></mc:AlternateContent>`
      : picture;
  }));
}

const diagnostics = [];
const result = await fromPptx(zipSync(entries), {onDiagnostic: d => diagnostics.push(d)});
for (const [i, [format, alternative]] of cases.entries()) {
  const slide = result.slides[i], images = slide.image ? [slide.image] : slide.blocks.filter(block => block.image).map(block => block.image);
  assert.equal(images.length, 1);
  const [{src, alt: description}] = images;
  assert.equal(description, alt);
  const [label, encoded] = src.split(','), bytes = Buffer.from(encoded, 'base64');
  const type = rasterMetadata(bytes)?.mediaType ?? (!prepareSvg(bytes).error ? 'image/svg+xml' : null);
  assert.equal(label, `data:${type};base64`);
  if (alternative === 'svg') assert.equal(strFromU8(bytes), svg);
  if (alternative === 'png') assert.equal(src, png);
  const warnings = diagnostics.filter(d => d.path?.startsWith(`slides.${i}.`) && d.code === 'unsupported-image-format');
  assert.equal(warnings.length, alternative ? 0 : 1);
  if (!alternative) {
    assert.match(warnings[0].message, new RegExp(format.toUpperCase()));
    const xml = strFromU8(entries[`ppt/slides/slide${i + 1}.xml`]);
    const [, cx, cy] = /<p:pic>[\s\S]*?<a:ext cx="(\d+)" cy="(\d+)"/.exec(xml);
    const {width, height} = prepareSvg(bytes);
    assert.ok(Math.abs(width / height - cx / cy) < 1e-6);
  }
}
