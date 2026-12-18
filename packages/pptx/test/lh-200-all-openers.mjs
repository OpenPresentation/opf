// LH-200: every gallery opener (a record whose first entry is the title region, placed by an explicit `anchor.y`, with only media
// regions beside it) composes its heading group where the record places it and exports PowerPoint's centered title over a subtitle
// at that anchor, on the light (studio) and the dark (night) theme. The openers are read from the catalog, and every position is
// checked against the record's resolved anchor and core's title area, never against numbers written here. A two-line subtitle and
// a title that wraps are the stress case: nothing is clipped (each exported text box is as tall as its lines), nothing leaves the
// slide and nothing runs into the picture.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strFromU8, unzipSync} from 'fflate';
import {anchorY, composeLayoutAreas, composeSlide} from '@openpresentation/opf/composition';
import {defaultCatalog as gallery, toPptx} from './helpers/default-catalog.mjs';

const W = 1280, H = 720, EMU = 9525, SLIDE = [W * EMU, H * EMU];
const TITLE_ANCHOR = {top: 't', middle: 'ctr', bottom: 'b'};
const opener = record => {
  const [first, ...rest] = record.regions;
  return first?.name === 'title' && anchorY(first.anchor) !== undefined && rest.every(entry => entry.role === 'media');
};
const openers = Object.keys(gallery.layouts).filter(id => opener(gallery.layouts[id]));
assert.deepEqual([...openers].sort(), ['cover', 'cover-middle', 'cover-split', 'cover-top', 'section', 'section-centered', 'section-picture'],
  'the gallery has seven openers: the covers and sections');

const picture = `data:image/png;base64,${Buffer.from(await readFile(new URL('./fixtures/images/wide.png', import.meta.url))).toString('base64')}`;
const slideOf = id => ({
  layout: id, title: 'Quarterly operations review for the northern region', subtitle: 'Northern region operations, January through March, with the updated staffing plan',
  ...(gallery.layouts[id].regions.some(entry => entry.role === 'media') ? {blocks: [{region: 'media', image: {src: picture, alt: 'A coastline from the air'}}]} : {}),
});

// Composition: the heading group (the rule, the title and the subtitle) sits at the title area's anchor.
for (const id of openers) {
  const record = gallery.layouts[id], anchor = anchorY(record.regions[0].anchor);
  const result = composeSlide(slideOf(id), {width: W, height: H, layout: record});
  assert.deepEqual(result.diagnostics, [], `${id}: composes with no finding`);
  const area = composeLayoutAreas(record, {canvas: {width: W, height: H}}).areas.find(entry => entry.name === 'title').box;
  const boxes = [result.titleRule?.box, ...result.items.filter(item => ['tag', 'title', 'subtitle'].includes(item.field)).map(item => item.box)].filter(Boolean);
  const top = Math.min(...boxes.map(box => box.y)), bottom = Math.max(...boxes.map(box => box.y + box.height));
  const off = {top: top - area.y, middle: (top + bottom) / 2 - (area.y + area.height / 2), bottom: bottom - (area.y + area.height)}[anchor];
  assert.ok(Math.abs(off) < 1, `${id}: the heading group stands at the ${anchor} of its area (${off.toFixed(2)} px off)`);
  assert.ok(top >= area.y - 0.5 && bottom <= area.y + area.height + 0.5, `${id}: the heading group stays inside its area`);
}

// Export, on both grounds: the layout's centered title at the anchor over a subtitle, and every heading box clear and unclipped.
const shapes = xml => [...xml.matchAll(/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g)].map(([shape]) => shape);
const boxOf = shape => /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(shape)?.slice(1).map(Number);
const overlaps = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
for (const theme of ['studio', 'night']) {
  const files = unzipSync(await toPptx({name: `Openers on ${theme}`, language: 'en-US', design: {theme}, slides: openers.map(slideOf)}));
  const text = name => strFromU8(files[name]);
  for (const [index, id] of openers.entries()) {
    const record = gallery.layouts[id], anchor = TITLE_ANCHOR[anchorY(record.regions[0].anchor)];
    const layoutPart = /Target="\.\.\/slideLayouts\/(slideLayout\d+\.xml)"/.exec(text(`ppt/slides/_rels/slide${index + 1}.xml.rels`))[1];
    const layout = text(`ppt/slideLayouts/${layoutPart}`);
    assert.ok(layout.includes(`<p:cSld name="${record.name}">`), `${theme} ${id}: its own slide layout`);
    assert.match(layout, new RegExp(`<p:ph type="ctrTitle"/>[\\s\\S]*?<a:bodyPr anchor="${anchor}"/>`), `${theme} ${id}: the centered title at the record's anchor (${anchor})`);
    assert.match(layout, /<p:ph type="subTitle" idx="1"\/>/, `${theme} ${id}: a subtitle placeholder`);
    const slide = shapes(text(`ppt/slides/slide${index + 1}.xml`));
    const title = slide.find(shape => /<p:ph type="ctrTitle"\/>/.test(shape));
    assert.ok(title, `${theme} ${id}: the slide's title fills the centered title placeholder`);
    const headings = slide.filter(shape => /name="OPF heading slides\.\d+\.(title|subtitle)( line \d+)?"/.test(shape));
    assert.ok(headings.some(shape => /\.subtitle/.test(shape)), `${theme} ${id}: the subtitle is exported`);
    const photo = slide.find(shape => shape.startsWith('<p:pic>'));
    for (const shape of headings) {
      const box = boxOf(shape), name = /name="([^"]+)"/.exec(shape)[1];
      assert.ok(box[0] >= 0 && box[1] >= 0 && box[0] + box[2] <= SLIDE[0] && box[1] + box[3] <= SLIDE[1], `${theme} ${id}: ${name} stays on the slide`);
      if (photo) assert.ok(!overlaps(box, boxOf(photo)), `${theme} ${id}: ${name} stays clear of the picture`);
      // Unclipped: the box is as tall as its lines at single spacing (1.2 em each in PowerPoint) and their space before. Each space
      // before is written in hundredths of a point, rounded to the nearest, so it may stand up to half a hundredth over core's pitch,
      // which the box (the title keys' FR-19 height, the lines' exact pitch) holds: that rounding is not counted.
      const size = Number(/<a:rPr\b[^>]*\bsz="(\d+)"/.exec(shape)[1]) / 100, lines = (shape.match(/<a:p>/g) ?? []).length;
      const spaces = [...shape.matchAll(/<a:spcPts val="(\d+)"\/>/g)];
      const before = spaces.reduce((sum, [, value]) => sum + Number(value) / 100, 0) - spaces.length * .005;
      assert.ok(box[3] >= Math.floor((lines * size * 1.2 + before) * 12700), `${theme} ${id}: ${name} holds its ${lines} line(s) at ${size} pt (${box[3]} EMU)`);
    }
  }
}
console.log(`lh-200-all-openers: ${openers.join(', ')} place their headings at the anchor and export an unclipped centered title on studio and night`);
