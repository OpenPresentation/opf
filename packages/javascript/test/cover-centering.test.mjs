import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide} from '../dist/composition.js';

// Cover centering: a slide with no body payload on a heading-only layout centers its
// tag/title/subtitle group in the free heading area. Content slides are unchanged.
// Re-cut of the cover half of OpenPresentation/opf#94 onto the image-safe area (FF-26),
// explicit heading alignment (FF-29) and picture-slot removal.
const photo = 'data:image/png;base64,iVBORw0KGgo=';
const titleSubtitle = {id: 'title-subtitle', regions: [{name: 'title', size: 1}]};
const titleOnly = {id: 'title', regions: [{name: 'title', size: 1}]};
const text1x = {id: 'text-1x', regions: [{name: 'title'}, {name: 'body-1', accepts: ['text'], max: 1}]};
const byField = (result, field) => result.items.find(item => item.field === field);
const headingGroup = result => {
  const headings = result.items.filter(item => ['tag', 'title', 'subtitle'].includes(item.field));
  const top = Math.min(...headings.map(item => item.box.y));
  const bottom = Math.max(...headings.map(item => item.box.y + item.box.height));
  return {headings, top, bottom, height: bottom - top};
};
const measurement = {
  measure: (text, size) => text.length * size * 0.5,
  outlineBounds: (text, size) => text.trim() ? {x: -2, y: -size * 0.8, width: text.length * size * 0.5 + 4, height: size} : null,
};

test('title and subtitle share the padded safe width', () => {
  for (const dimensions of [{width: 1280, height: 720}, {width: 720, height: 1280}, {width: 1024, height: 768}]) {
    const result = composeSlide({title: 'Short title', subtitle: 'A short subtitle'}, {...dimensions, layout: titleSubtitle});
    const title = byField(result, 'title'), subtitle = byField(result, 'subtitle');
    const padding = 0.08 * Math.min(dimensions.width, dimensions.height);
    assert.equal(title.box.x, subtitle.box.x);
    assert.equal(title.box.width, subtitle.box.width);
    assert.ok(Math.abs(title.box.x - padding) < 1e-6);
    assert.ok(Math.abs(title.box.width - (dimensions.width - 2 * padding)) < 1e-6);
  }
});

test('cover layouts vertically center the heading group', () => {
  for (const dimensions of [{width: 1280, height: 720}, {width: 720, height: 1280}]) {
    for (const layout of [titleSubtitle, titleOnly, undefined]) {
      const slide = {title: 'A cover title', ...(layout === titleOnly ? {} : {subtitle: 'Supporting line'})};
      const result = composeSlide(slide, {...dimensions, layout});
      const padding = 0.08 * Math.min(dimensions.width, dimensions.height);
      const {top, bottom, height} = headingGroup(result);
      assert.ok(Math.abs((top + bottom) / 2 - (padding + dimensions.height - padding) / 2) < 1e-6, `centered at ${dimensions.width}x${dimensions.height}`);
      assert.ok(top >= padding - 1e-6);
      assert.ok(bottom <= dimensions.height - padding + 1e-6);
      assert.ok(height > 0);
    }
  }
});

test('heading templates center and empty content regions collapse', () => {
  const headingsOnly = {id: 'custom-cover', regions: [{name: 'title', size: 1}]};
  const cover = composeSlide({tag: 'Q1', title: 'Custom cover', subtitle: 'Line'}, {layout: headingsOnly});
  const {top, bottom} = headingGroup(cover);
  assert.ok(Math.abs((top + bottom) / 2 - 360) < 1e-6);
  const content = composeSlide({title: 'Only a title'}, {layout: text1x});
  const bounds = headingGroup(content);
  assert.ok(Math.abs((bounds.top + bounds.bottom) / 2 - 360) < 1e-6, 'empty regions collapse into a centered cover');
});

test('wrapped cover headings recenter as a group and keep line and outline origins with the boxes', () => {
  const short = composeSlide({title: 'Short', subtitle: 'Also short'}, {layout: titleSubtitle, textMeasurement: measurement});
  const wrapped = composeSlide({
    title: 'A wrapping cover title that occupies more than one line on the slide',
    subtitle: 'Also short',
  }, {layout: titleSubtitle, textMeasurement: measurement});
  assert.ok(byField(wrapped, 'title').text.lines.length > byField(short, 'title').text.lines.length);
  const shortGroup = headingGroup(short), wrappedGroup = headingGroup(wrapped);
  assert.ok(wrappedGroup.height > shortGroup.height);
  assert.ok(Math.abs((shortGroup.top + shortGroup.bottom) / 2 - 360) < 1e-6);
  assert.ok(Math.abs((wrappedGroup.top + wrappedGroup.bottom) / 2 - 360) < 1e-6);
  // Accepted placement is measured against the pre-shift origin; the shift must move it with the box.
  for (const result of [short, wrapped]) for (const item of result.items) {
    const {box, text} = item;
    assert.equal(text.placement.overflow, false);
    for (const line of text.placement.lines) {
      assert.ok(line.y >= box.y - 1e-6);
      assert.ok(line.y + line.height <= box.y + box.height + 1e-6);
      assert.ok(line.outline.y >= box.y - 1e-6);
      assert.ok(line.outline.y + line.outline.height <= box.y + box.height + 1e-6);
      // The baseline stays inside the line box exactly as when the group was not moved.
      assert.ok(line.baseline >= line.y && line.baseline <= line.y + line.height);
    }
  }
  // Placement lines are the same lines a top-anchored composition produces, translated by the shift (at the role size: LH-129 grows a
  // cover's headings, a content title keeps its size).
  const kept = composeSlide({title: 'Short', subtitle: 'Also short'}, {layout: titleSubtitle, textMeasurement: measurement, fill: false});
  const unshifted = composeSlide({title: 'Short', subtitle: 'Also short', text: 'Body'}, {layout: {id: 'text-1x', regions: [{name: 'title'}, {name: 'body-1', accepts: ['text'], max: 1}]}, textMeasurement: measurement});
  const dy = byField(kept, 'title').box.y - byField(unshifted, 'title').box.y;
  assert.ok(dy > 0);
  const moved = byField(kept, 'title').text.placement.lines, base = byField(unshifted, 'title').text.placement.lines;
  assert.equal(moved.length, base.length);
  moved.forEach((line, index) => {
    assert.ok(Math.abs(line.y - base[index].y - dy) < 1e-6);
    assert.ok(Math.abs(line.baseline - base[index].baseline - dy) < 1e-6);
    assert.ok(Math.abs(line.outline.y - base[index].outline.y - dy) < 1e-6);
    assert.equal(line.x, base[index].x);
  });
});

test('missing subtitle and tag leave no reserved gap', () => {
  const cover = composeSlide({title: 'Only a title'}, {layout: titleSubtitle});
  assert.equal(cover.items.length, 1);
  const {top, bottom} = headingGroup(cover);
  assert.ok(Math.abs((top + bottom) / 2 - 360) < 1e-6);
  const withSub = composeSlide({title: 'Heading', subtitle: 'Present', text: 'Body'});
  const withoutSub = composeSlide({title: 'Heading', text: 'Body'});
  assert.ok(byField(withSub, 'text').box.y > byField(withoutSub, 'text').box.y);
});

test('explicit heading alignment survives centering', () => {
  const slide = {title: 'Aligned cover', subtitle: 'Aligned subtitle'};
  const result = composeSlide(slide, {layout: titleSubtitle, presentation: {design: {title: {align: 'center'}}}, contentAlignment: 'end', textMeasurement: measurement});
  assert.equal(byField(result, 'title').alignment, 'center');
  // The cover has no content region, so the subtitle joins the title's alignment rather than the host contentAlignment.
  assert.equal(byField(result, 'subtitle').alignment, 'center');
  assert.equal(byField(result, 'title').text.placement.alignment, 'center');
  assert.equal(byField(result, 'subtitle').text.placement.alignment, 'center');
  // A slide that sets its own contentAlignment keeps the explicit split.
  const split = composeSlide({...slide, design: {title: { align: 'center' }, contentAlignment: 'end'}}, {layout: titleSubtitle, textMeasurement: measurement});
  assert.equal(byField(split, 'title').alignment, 'center');
  assert.equal(byField(split, 'subtitle').alignment, 'right');
  assert.equal(byField(split, 'subtitle').text.placement.alignment, 'right');
  const plain = composeSlide(slide, {layout: titleSubtitle, textMeasurement: measurement});
  assert.equal(byField(plain, 'title').alignment, 'left');
  // Alignment moves ink inside the box, never the vertical position.
  assert.equal(byField(result, 'title').box.y, byField(plain, 'title').box.y);
  assert.equal(byField(result, 'title').box.x, byField(plain, 'title').box.x);
});

test('headers and footers bound the centered group', () => {
  const presentation = {design: {header: {start: {text: 'Header'}}, footer: {end: {text: '{{slide.number}}'}}}};
  const result = composeSlide({title: 'Cover with furniture', subtitle: 'Centered in remaining space'}, {
    layout: titleSubtitle, presentation, slideNumber: 3,
  });
  const {top, bottom} = headingGroup(result);
  const padding = 0.08 * 720, gap = 720 / 30;
  const safeTop = Math.max(padding, result.furniture.headerBottom + gap * 0.5);
  const safeBottom = Math.min(720 - padding, result.furniture.footerTop - gap * 0.5);
  assert.ok(top >= safeTop - 1e-6 && bottom <= safeBottom + 1e-6);
  assert.ok(Math.abs((top + bottom) / 2 - (safeTop + safeBottom) / 2) < 1e-6);
});

test('placed image bands: the cover centers inside the free area', () => {
  const regions = {
    start: {x: 0, y: 0, width: 640, height: 720}, end: {x: 640, y: 0, width: 640, height: 720},
    top: {x: 0, y: 0, width: 1280, height: 360}, bottom: {x: 0, y: 360, width: 1280, height: 360},
  };
  const padding = 0.08 * 720;
  for (const [edge, region] of Object.entries(regions)) {
    const result = composeSlide({title: 'Cover beside a photo', subtitle: 'Centered in what is left', blocks: [{image: photo, placement: {edge}}]}, {layout: titleSubtitle});
    assert.deepEqual(byField(result, 'image').box, region, edge);
    const area = {
      left: edge === 'start' ? region.width : 0, right: edge === 'end' ? region.x : 1280,
      top: edge === 'top' ? region.height : 0, bottom: edge === 'bottom' ? region.y : 720,
    };
    const {headings, top, bottom} = headingGroup(result);
    assert.ok(Math.abs((top + bottom) / 2 - ((area.top + padding) + (area.bottom - padding)) / 2) < 1e-6, `${edge} band center`);
    for (const {box} of headings) {
      assert.ok(Math.abs(box.x - (area.left + padding)) < 1e-6, `${edge} band x starts at the free area`);
      assert.ok(Math.abs(box.x + box.width - (area.right - padding)) < 1e-6);
      assert.ok(box.y >= area.top + padding - 1e-6 && box.y + box.height <= area.bottom - padding + 1e-6);
    }
  }
  // A background image reserves no area; the cover centers on the whole slide.
  const background = composeSlide({title: 'Cover on a photo', subtitle: 'Full bleed', design: {background: {type: 'image', src: photo}}}, {layout: titleSubtitle});
  const {top, bottom} = headingGroup(background);
  assert.ok(Math.abs((top + bottom) / 2 - 360) < 1e-6);
});

test('a flowed image is body and keeps the content origin; a placed image is not body', () => {
  const layout = {...titleSubtitle, regions: [{name: 'title'}, {name: 'body-1', accepts: ['image'], max: 1}]};
  const padding = 0.08 * 720;
  const flowed = composeSlide({title: 'Image slide', subtitle: 'Not a cover', image: {src: photo, alt: 'Harbor'}}, {layout});
  assert.ok(Math.abs(byField(flowed, 'title').box.y - padding) < 1e-6);
  const placed = composeSlide({title: 'Image slide', subtitle: 'A cover beside it', blocks: [{image: {src: photo, alt: 'Harbor'}, placement: {edge: 'start', size: 0.5}}]});
  assert.ok(byField(placed, 'title').box.y > padding + 1);
  assert.deepEqual(byField(placed, 'image').box, {x: 0, y: 0, width: 640, height: 720});
  assert.equal(placed.items.filter(item => item.field === 'image').length, 1);
});
test('content and region slides keep the pre-centering geometry', () => {
  const padding = 0.08 * 720;
  const content = composeSlide({title: 'Content', text: 'Body'}, {layout: text1x});
  assert.ok(Math.abs(byField(content, 'title').box.y - padding) < 1e-6);
  assert.ok(byField(content, 'text').box.y >= byField(content, 'title').box.y + byField(content, 'title').box.height, 'body follows the title');
  const blocks = composeSlide({title: 'Blocks', blocks: [{text: 'A'}, {text: 'B'}]});
  assert.ok(Math.abs(byField(blocks, 'title').box.y - padding) < 1e-6);
  const regions = composeSlide({title: 'Promoted', blocks: [{region: 'start',text: 'A'}, {region: 'end',text: 'B'}]});
  assert.ok(Math.abs(byField(regions, 'title').box.y - padding) < 1e-6);
  const weighted = composeSlide({title: 'Keep weights', composition: {mode: 'row', weights: [2, 1]}, blocks: [{text: 'Wide'}, {text: 'Narrow'}]});
  assert.ok(Math.abs(weighted.items[1].box.width / weighted.items[2].box.width - 2) < 1e-5);
  // Unclaimed content stays visible below a title-only template.
  const bodyOnCover = composeSlide({title: 'Has body', text: 'Body'}, {layout: titleSubtitle});
  assert.equal(byField(bodyOnCover, 'text').value, 'Body');
  assert.ok(byField(bodyOnCover, 'text').box.y >= byField(bodyOnCover, 'title').box.y + byField(bodyOnCover, 'title').box.height);
});

test('empty body payloads are not body: such title slides center too', () => {
  const centered = result => {
    const {top, bottom} = headingGroup(result);
    return Math.abs((top + bottom) / 2 - 360) < 1e-6;
  };
  const reference = headingGroup(composeSlide({title: 'Empty payloads', subtitle: 'Still a cover'}, {layout: titleSubtitle}));
  const empties = {
    'empty blocks': {blocks: []},
    'empty text': {text: ''},
    'empty rich text': {text: []},
    'empty items': {items: []},
  };
  for (const [name, payload] of Object.entries(empties)) {
    for (const layout of [titleSubtitle, undefined]) {
      const result = composeSlide({title: 'Empty payloads', subtitle: 'Still a cover', ...payload}, {layout});
      assert.ok(centered(result), `${name} centers${layout ? '' : ' without a layout'}`);
      assert.ok(Math.abs(headingGroup(result).top - reference.top) < 1e-6, `${name} matches the payload-free cover`);
      assert.deepEqual(result.diagnostics, [], `${name} adds no diagnostics`);
    }
  }
  // OPF 0.35: cells place blocks only on a slide without a layout; with one, a cell word names no region of it (region-unknown).
  const cells = {title: 'Regions', blocks: [{region: 'start',text: 'x'}, {region: 'end',text: 'y'}]};
  assert.deepEqual(composeSlide(cells, {layout: titleSubtitle}).diagnostics.filter(entry => entry.code === 'region-unknown').map(entry => entry.path), ['slides.0.blocks.0.region', 'slides.0.blocks.1.region']);
  assert.notDeepEqual(composeSlide(cells, {layout: titleSubtitle}).items.map(item=>item.box),composeSlide(cells).items.map(item=>item.box));
  // Real automatic body payloads keep the heading origin.
  for (const payload of [{blocks: [{text: 'x'}]}, {text: 'x'}, {items: ['x']}, {image: photo}]) {
    const result = composeSlide({title: 'Real payload', ...payload});
    assert.ok(Math.abs(byField(result, 'title').box.y - 0.08 * 720) < 1e-6);
  }
});
