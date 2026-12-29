import assert from 'node:assert/strict';
import {pictureData} from './helpers/inline-pictures.mjs';
import {readFileSync} from 'node:fs';
import {unzipSync, zipSync, strToU8} from 'fflate';
import {XMLParser} from 'fast-xml-parser';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toPptx, fromPptx} from './helpers/default-catalog.mjs';

// FR-14 (OPF 0.38): each authored surface is native shapes behind its content, tagged OPF_SURFACE_V1: a SurfaceStyle's frame as a preset
// shape (`OPF shape <path>.surface`), a picture as a p:pic (`OPF surface <path> picture`) with its scrim as a p:sp above it
// (`OPF shape <path>.surface.scrim`), a preset as one rounded frame (`OPF surface <path>`). Import consumes them as that drawing (no
// extra block) and restores each `surface` from the stored structure; a region's returns in the embedded layout record. A renamed
// surface shape is imported as an ordinary shape with invalid-surface-provenance.
const fonts = await loadFonts();
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false, preserveOrder: false});
const list = (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const photo = `data:image/png;base64,${readFileSync(new URL('../../../examples/technical/assets/context-photo.png', import.meta.url)).toString('base64')}`;
const panel = {name: 'With a panel', direction: 'column', regions: [{name: 'title'}, {direction: 'row', regions: [{name: 'body', size: 3, accepts: ['text', 'list']}, {name: 'aside', size: 2, accepts: ['text'], surface: {fill: 'accent2', padding: 24}}]}]};
const deck = {
  name: 'Surfaces', design: {theme: 'gazette', fontScheme: 'roboto'}, catalogs: {custom: {layouts: {'with-panel': panel}}},
  slides: [
    {title: 'Three ways to start', composition: {mode: 'row'}, blocks: [
      {surface: {fill: 'light2', stroke: {color: 'accent1', width: 2}, padding: 20}, blocks: [{text: 'Shadow'}, {text: 'One team runs the new process beside the old one.'}]},
      {surface: {variant: 'accent1', padding: 24}, metric: {value: '38%', label: 'Fewer handoffs'}},
      {surface: 'emphasis', text: 'Switch: everyone moves on one date.'},
    ]},
    {title: 'Where the pilot runs', blocks: [
      {surface: {image: { src: photo, fit: 'cover', overlay: {color: 'dark1', opacity: 0.6} }, padding: 32}, blocks: [{text: 'North office'}, {text: 'Forty people and one shared desk.'}]},
      {text: 'We picked the office with the most handoffs.'},
    ]},
    {title: 'What we decide', layout: 'with-panel', blocks: [{text: 'Keep the pilot running.'}, {region: 'aside', text: 'Owner: the operations lead.'}]},
  ],
};
const bytes = await toPptx(deck, {fonts});
const zip = unzipSync(bytes), decode = (name) => new TextDecoder().decode(zip[name]);
const tree = (index) => parser.parse(decode(`ppt/slides/slide${index}.xml`))['p:sld']['p:cSld']['p:spTree'];
const names = (index) => {
  const xml = decode(`ppt/slides/slide${index}.xml`);
  return [...xml.matchAll(/<p:cNvPr\b[^>]*\bname="([^"]*)"/g)].map(([, name]) => name);
};
const tagged = (index, name) => {
  const nodes = [...list(tree(index)['p:sp']).map((node) => node['p:nvSpPr']), ...list(tree(index)['p:pic']).map((node) => node['p:nvPicPr'])];
  const node = nodes.find((entry) => entry['p:cNvPr'].name === name);
  return node ? list(node['p:nvPr']?.['p:custDataLst']?.['p:tags']).length : undefined;
};

// Slide 1: the group's frame and the tile's frame are shapes, each tagged, before the content. A block's `emphasis` preset is the slide's
// emphasis surface, exported as before (`OPF card <path>`).
const first = names(1);
for (const name of ['OPF shape slides.0.blocks.0.surface', 'OPF shape slides.0.blocks.1.surface']) {
  assert.ok(first.includes(name), `${name} in ${first.join(', ')}`);
  assert.equal(tagged(1, name), 1, `${name} carries its tag`);
}
assert.ok(first.includes('OPF card slides.0.blocks.2'), first.join(', '));
const frame = list(tree(1)['p:sp']).find((node) => node['p:nvSpPr']['p:cNvPr'].name === 'OPF shape slides.0.blocks.0.surface')['p:spPr'];
assert.ok(frame['a:prstGeom'] && frame['a:solidFill'] && frame['a:ln'], 'preset geometry, fill and line');
assert.ok(first.indexOf('OPF shape slides.0.blocks.0.surface') < first.findIndex((name) => name.includes('slides.0.blocks.0.blocks.0')), 'the surface is behind its content');
// Slide 2: the picture is a p:pic under its scrim, a separate p:sp.
const second = names(2);
const picture = second.indexOf('OPF surface slides.1.blocks.0 picture'), scrim = second.indexOf('OPF shape slides.1.blocks.0.surface.scrim');
assert.ok(picture >= 0 && scrim > picture, second.join(', '));
assert.ok(list(tree(2)['p:pic']).some((node) => node['p:nvPicPr']['p:cNvPr'].name === 'OPF surface slides.1.blocks.0 picture'));
// Slide 3: the region's surface.
assert.ok(names(3).includes('OPF shape slides.2.regions.aside.surface'), names(3).join(', '));

// Import: every surface returns from the stored structure, the surface shapes are no content.
const issues = [];
const back = await fromPptx(bytes, {onDiagnostic: (issue) => issues.push(issue)});
assert.deepEqual(issues.filter((issue) => issue.code === 'invalid-surface-provenance'), []);
assert.deepEqual(back.slides[0].blocks.map((block) => block.surface), deck.slides[0].blocks.map((block) => block.surface));
assert.equal(back.slides[1].blocks.length, 2, 'the picture and the scrim are no blocks');
assert.equal(back.slides[1].blocks[0].surface.image.overlay.opacity, 0.6);
assert.equal(back.slides[1].blocks[0].surface.padding, 32);
assert.equal(pictureData(back, back.slides[1].blocks[0].surface.image.src), photo, 'an inline picture comes back from its media part');
assert.equal(back.slides[2].blocks.length, 2);
assert.deepEqual(back.catalogs.custom.layouts['with-panel'].regions[1].regions[1].surface, {fill: 'accent2', padding: 24});

// A surface with an outline of its own keeps its line, fill and shadow beside it.
const outlined = [{shape: 'rectangle', stroke: {color: 'accent1', width: 2, dash: 'dash'}, padding: 20}, {shape: {name: 'roundedRectangle', adjust: {adj: 0.25}}, fill: 'light2', shadow: 'soft', padding: 20}];
const outlinedBack = await fromPptx(await toPptx({design: deck.design, slides: [{title: 'Outlines', composition: {mode: 'row'}, blocks: outlined.map(surface => ({surface, blocks: [{text: 'Switch'}, {text: 'Everyone moves on one date.'}]}))}]}, {fonts}));
assert.deepEqual(outlinedBack.slides[0].blocks.map((block) => block.surface), outlined);

// A renamed surface shape is an ordinary shape again, and reported.
const renamed = {...zip, 'ppt/slides/slide1.xml': strToU8(decode('ppt/slides/slide1.xml').replace('name="OPF shape slides.0.blocks.0.surface"', 'name="My frame"'))};
const edited = [];
const again = await fromPptx(zipSync(renamed), {onDiagnostic: (issue) => edited.push(issue)});
assert.equal(edited.filter((issue) => issue.code === 'invalid-surface-provenance').length, 1);
assert.ok(JSON.stringify(again.slides[0]).includes('My frame'), 'the renamed frame imports as an ordinary shape');
console.log('block surfaces: export tags the surfaces, import restores them, a renamed one is reported');
