// E3: text in a shape, an overlay shape or a table cell keeps the size written on its runs. A written size is drawn as written when the
// box holds the drawn lines (the text rectangle plus the insets on the side the text overflows toward, as PowerPoint lets one line sit
// in a thin pill), shrinks only when the lines do not fit, and that shrink is reported. Under the 12 pt floor a written size is still
// drawn as written and reported as information; the floor binds only text the engine sizes. Engine-sized siblings share the smallest
// fitted size; written sizes are kept.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide, layoutTable } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const options = { width: 1280, height: 720, scale: 1 };
const PX = 4 / 3;
const LINE = 1.22;
const overlays = (composed) => (composed.overlayShapes ?? []).filter((entry) => entry.kind === 'shape');
const shapes = (composed) => composed.items.filter((item) => item.field === 'shape');
const runSizes = (fit) => fit.richLines.flatMap((line) => line.fragments.map((fragment) => fragment.fontSize));
const overflow = (composed) => composed.diagnostics.filter((diagnostic) => diagnostic.code === 'text-overflow');
const pill = (height, fontSize, extra = {}) => ({ shape: 'roundedRectangle', x: 0.06, y: 0.36, width: 0.18, height, text: [{ text: 'Discovery', fontSize }], ...extra });
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 0.01, `${label}: ${actual} vs ${expected}`);
const sizesNear = (actual, expected, label) => {
  assert.equal(actual.length, expected.length, `${label}: ${actual.join(', ')}`);
  for (const [index, size] of actual.entries()) near(size, expected[index], label);
};
const bodyRuns = (item) => layoutTable(item.value, item.box, { scale: 1, path: item.path, ...(item.tableGrowth ? { growth: item.tableGrowth } : {}) }).rows.flatMap((row) => row.cells.filter((cell) => !cell.header).flatMap((cell) => runSizes(cell.fit)));

test('a box of exactly one line height holds a written run with no padding', () => {
  const size = 12 * PX;
  const composed = composeSlide({ title: 'Fit', shapes: [pill((size * LINE) / 720, 12, { shape: { name: 'rectangle', padding: 0 } })] }, options);
  const [entry] = overlays(composed);
  sizesNear(runSizes(entry.text), [size], 'written size');
  assert.equal(entry.text.lines.length, 1);
  assert.equal(entry.text.overflow, false);
  assert.deepEqual(overflow(composed), []);
});

test('a thin pill of 1.3 line heights with the default insets holds its 12 pt label, centered, as PowerPoint draws it', () => {
  const composed = composeSlide({ title: 'Fit', shapes: [pill(0.035, 12)] }, options);
  const [entry] = overlays(composed);
  assert.ok(entry.shape.textBox.height < entry.text.lineHeight, 'the line is taller than the text rectangle less its insets');
  sizesNear(runSizes(entry.text), [12 * PX], 'written size');
  assert.equal(entry.text.overflow, false);
  const center = (box) => box.y + box.height / 2;
  near(center(entry.shape.textArea), center(entry.shape.textBox), 'line centered on the text rectangle');
  assert.deepEqual(overflow(composed), []);
});

test('a written size whose line does not fit shrinks and is reported with the written and the drawn size', () => {
  const composed = composeSlide({ title: 'Fit', shapes: [pill(0.035, 18)] }, options);
  const [entry] = overlays(composed);
  const [drawn] = runSizes(entry.text);
  assert.ok(drawn < 18 * PX && drawn >= 16, `${drawn}`);
  assert.equal(entry.text.overflow, false);
  const [finding] = overflow(composed);
  assert.ok(finding, 'reported');
  assert.match(finding.message, /at its written size of 18 pt, so it is drawn at [\d.]+ pt/);
});

test('a written size under the 12 pt floor is drawn as written, never raised to the floor', () => {
  const composed = composeSlide({ title: 'Small', shapes: [{ shape: { name: 'rectangle', padding: 0 }, x: 0.1, y: 0.8, width: 0.8, height: 0.05, text: [{ text: 'A footnote under the chart.', fontSize: 9.6 }] }] }, options);
  const [entry] = overlays(composed);
  sizesNear(runSizes(entry.text), [9.6 * PX], 'under the floor');
  assert.deepEqual(overflow(composed), []);
});

test('opf/min-font-size reports overlay runs: a warning below 11 pt, information between 11 pt and the 12 pt floor', () => {
  const run = (fontSize) => ({ language: 'en-US', slides: [{ title: 'T', shapes: [{ shape: 'rectangle', x: 0.1, y: 0.8, width: 0.8, height: 0.06, text: [{ text: 'A caption.', fontSize }] }] }] });
  const found = (fontSize) => validate(run(fontSize)).findings.filter((finding) => finding.ruleId === 'opf/min-font-size');
  const [warning] = found(9);
  assert.equal(warning.path, '/slides/0/shapes/0/text/0/fontSize');
  assert.equal(warning.severity, 'warning');
  const [info] = found(11.5);
  assert.equal(info.path, '/slides/0/shapes/0/text/0/fontSize');
  assert.equal(info.severity, 'info');
  assert.match(info.message, /drawn at the size written/);
  assert.deepEqual(found(12), []);
});

test('engine-sized overlay siblings share the smallest fitted size', () => {
  const labels = ['Idea', 'Prototype', 'Test with five customers before the build starts', 'Release'];
  const slide = { title: 'Steps', shapes: labels.map((text, index) => ({ shape: 'chevron', x: 0.06 + index * 0.22, y: 0.4, width: 0.22, height: 0.16, text })) };
  const composed = composeSlide(slide, options);
  const sizes = overlays(composed).map((entry) => entry.text.fontSize);
  assert.equal(new Set(sizes).size, 1, sizes.join(', '));
  const alone = overlays(composeSlide({ title: 'Steps', shapes: [slide.shapes[2]] }, options))[0].text.fontSize;
  assert.equal(sizes[0], alone, 'the long label sets the shared size');
  assert.ok(sizes[0] < overlays(composeSlide({ title: 'Steps', shapes: [slide.shapes[0]] }, options))[0].text.fontSize);
  assert.deepEqual(overflow(composed), []);
});

test('only like siblings share a size: another preset or a frame more than 1% apart keeps its own fitted size', () => {
  const long = 'Test with five customers before the build starts';
  const at = (index, shape, text, width = 0.22) => ({ shape, x: 0.04 + index * 0.24, y: 0.4, width, height: 0.16, text });
  const sizes = (shapes) => overlays(composeSlide({ title: 'Steps', shapes }, options)).map((entry) => entry.text.fontSize);
  // An ellipse with the long label beside three chevrons: the chevrons share their size, the ellipse keeps its own, smaller one.
  const [idea, prototype, oval, release] = sizes([at(0, 'chevron', 'Idea'), at(1, 'chevron', 'Prototype'), at(2, 'ellipse', long), at(3, 'chevron', 'Release')]);
  assert.equal(idea, prototype);
  assert.equal(idea, release);
  assert.ok(oval < idea, `${oval} < ${idea}`);
  // Chevrons of two frame sizes (0.22 and 0.24 of the slide wide, 9% apart) do not share; within 1% they do, at the smaller size.
  const [short, wide] = sizes([at(0, 'chevron', 'Idea'), at(1, 'chevron', long, 0.24)]);
  assert.ok(wide < short, `${wide} < ${short}`);
  const [first, second] = sizes([at(0, 'chevron', 'Idea'), at(1, 'chevron', long, 0.2205)]);
  assert.equal(first, second);
  assert.ok(first < short, `${first} < ${short}`);
});

test('shapes with a written size keep it beside engine-sized siblings and are not grown', () => {
  const groups = ['Total market', 'Addressable market', 'Serviceable market'].map((label) => ({ blocks: [{ shape: 'rectangle', text: [{ text: label, fontSize: 18 }] }, { text: 'A short note on this step.' }] }));
  const composed = composeSlide({ title: 'Markets', blocks: groups }, options);
  const written = shapes(composed);
  assert.equal(written.length, 3);
  for (const item of written) sizesNear(runSizes(item.text), [18 * PX], item.path);
  assert.deepEqual(overflow(composed), []);
});

test('table runs keep their written size in tall padded cells', () => {
  const cell = (text) => ({ value: [{ text, fontSize: 15 }], style: { padding: { top: 16, bottom: 16 } } });
  const rows = ['Reliability', 'Support', 'Pricing', 'Onboarding', 'Security', 'Reporting', 'Integrations', 'Mobile app'].map((area) => [cell(area), cell('Good')]);
  const composed = composeSlide({ title: 'Scorecard', blocks: [{ table: { columns: ['Area', 'Rating'], rows } }] }, options);
  const table = composed.items.find((item) => item.field === 'table');
  const body = bodyRuns(table);
  assert.ok(body.length >= 16);
  for (const size of body) near(size, 15 * PX, 'body run');
  assert.deepEqual(overflow(composed), []);
});

test('a table too tight for its written sizes shrinks them and says so', () => {
  const cell = (text) => ({ value: [{ text, fontSize: 28 }], style: { padding: { top: 24, bottom: 24 } } });
  const rows = Array.from({ length: 6 }, (_, index) => [cell(`Row ${index + 1}`), cell('Value')]);
  const composed = composeSlide({ title: 'Tight', blocks: [{ table: { columns: ['Item', 'Value'], rows } }] }, options);
  const table = composed.items.find((item) => item.field === 'table');
  const body = bodyRuns(table);
  assert.ok(Math.max(...body) < 28 * PX, `${Math.max(...body)}`);
  assert.ok(composed.diagnostics.some((diagnostic) => diagnostic.code === 'text-overflow' && /sizes written on its runs \(28 pt\), so they are drawn at [\d.]+ pt/.test(diagnostic.message)), JSON.stringify(composed.diagnostics));
});

test('an ellipse wraps its text in the preset text rectangle, the inscribed rectangle', () => {
  const composed = composeSlide({ title: 'Oval', shapes: [{ shape: { name: 'ellipse', padding: 0 }, x: 0.2, y: 0.2, width: 0.4, height: 0.4, text: [{ text: 'Inside', fontSize: 14 }] }] }, options);
  const [entry] = overlays(composed);
  const { box, textBox } = entry.shape;
  const inset = (1 - Math.SQRT1_2) / 2;
  near(textBox.x, box.x + box.width * inset, 'x');
  near(textBox.y, box.y + box.height * inset, 'y');
  near(textBox.width, box.width * Math.SQRT1_2, 'width');
  near(textBox.height, box.height * Math.SQRT1_2, 'height');
  sizesNear(runSizes(entry.text), [14 * PX], 'ellipse');
});

test('a raised or lowered run leaves the written size of the text around it as it is', () => {
  const text = [{ text: 'x', fontSize: 14 }, { text: '2', fontSize: 14, superscript: true }, { text: ' H', fontSize: 14 }, { text: '2', fontSize: 14, subscript: true }];
  const [entry] = overlays(composeSlide({ title: 'Fit', shapes: [pill(0.2, 14, { text })] }, options));
  sizesNear(runSizes(entry.text), [14 * PX, 14 * PX * 0.7, 14 * PX, 14 * PX * 0.7], 'written sizes');
});
