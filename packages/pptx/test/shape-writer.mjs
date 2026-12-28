// OPF's own shape and text box writer (src/shape-writer.js, src/text-writer.js) against PptxGenJS: every deck below is exported
// with both and the two files are byte-identical. scripts/compare-writers.mjs does the same over the example decks.
import assert from 'node:assert/strict';
import {shapeWriterPlan, shapeXml, textWriterPlan} from '../dist/shape-writer.js';
import {compareWriters} from '../scripts/compare-writers.mjs';

const deck = (slide, extra = {}) => ({name: 'Shape writer', ...extra, slides: [{title: 'Shapes & "text" <here>', ...slide}]});
const rich = [
  {text: 'Bold', bold: true}, ' then ', {text: 'red', color: '#cc0000', italic: true}, {text: ' accent', color: 'accent2', underline: true}, {text: ' gone', strikethrough: true},
  {text: ' see', link: 'https://example.com/a?b=1&c="2"'}, {text: ' mail', link: 'mailto:a@example.com'}, {text: '\nnext line\n\n', language: 'fr'}, {text: 'half', color: '#11223380'},
];
const items = ['One', {text: 'Two', level: 1}, {text: 'Deeper', level: 2}, rich, 'Four & "five"'];

const covered = {
  'rich text and links': deck({text: rich}),
  'plain text with blank lines': deck({text: 'One\n\nTwo\tthree  four\n'}),
  'bullets with levels': deck({list: items}),
  'numbered list': deck({list: ['One', 'Two'], numbering: 'numbers'}),
  'cards': deck({layout: 'three-column', design: {card: {fill: 'accent1', radius: 4}}, list: [{text: 'A', description: 'a'}, {text: 'B', description: 'b'}, {text: 'C', description: 'c'}]}),
  'quote': deck({quote: {text: 'Said "so" & <so>', attribution: 'Someone'}}),
  'code': deck({code: {language: 'js', source: 'const a = "<b>";\n\n  return a && 1;'}}),
  'metric': deck({metric: {label: 'Sales', value: '5%', delta: '+2'}}),
  'timeline': deck({timeline: [{when: 'Q1', what: 'Plan'}, {when: 'Q2', what: 'Build'}, {when: 'Q3', what: 'Ship'}]}),
  'links to slides': {name: 'Links', slides: [{id: 'one', title: 'One', text: [{text: 'Go', link: 'slide:two'}]}, {id: 'two', title: 'Two', text: [{text: 'back', link: 'slide:one'}]}]},
  'right to left': deck({text: rich}, {language: 'ar'}),
  'dark variant': deck({list: items}, {design: {variant: 'dark1'}}),
};

for (const [name, presentation] of Object.entries(covered)) assert.deepEqual(await compareWriters(presentation), [], `${name}: the file is PptxGenJS's, byte for byte`);

// An option or value that the writer does not know has a reason, and toPptx refuses it (test/package-writer.mjs).
const box = {objectName: 'S', x: 1, y: 1, w: 2, h: 1}, frame = {...box, color: '112233', fontFace: 'Arial', fontSize: 12, margin: 0};
const shapeReason = (changed, shape = 'rect') => shapeWriterPlan(shape, {...box, ...changed}).reason;
assert.equal(shapeReason({}), undefined);
assert.equal(shapeReason({shadow: undefined}), undefined, 'an option that is not set does not count');
assert.equal(shapeReason({shadow: {}}), 'option shadow');
assert.match(shapeXml(shapeWriterPlan('rect', {...box, x: 150}).plan, 2), /<a:off x="137160000" y="914400"\/>/, 'a place far off the slide is in inches (PptxGenJS read EMU)');
assert.equal(shapeReason({fill: {color: 'red'}}), 'value of option fill');
assert.equal(shapeReason({line: {color: '112233', glow: 1}}), 'value of option line');
assert.equal(shapeReason({w: undefined}), 'no option w');
assert.equal(shapeReason({}, 'custGeom'), 'no option paths');
assert.equal(shapeReason({}, 'a"b'), 'shape name');
const textReason = (text, changed = {}) => textWriterPlan(text, {...frame, ...changed}).reason;
assert.equal(textReason('a'), undefined);
assert.equal(textReason('a', {glow: {}}), 'option glow');
assert.match(shapeXml(textWriterPlan('a', {...frame, margin: 0.5}).plan, 2), /lIns="6350"/, 'a margin under a point is in points (PptxGenJS read inches)');
assert.equal(textReason('a', {fit: 'shrink'}), 'value of option fit');
assert.equal(textReason('a', {fontSize: undefined}), 'no option fontSize');
assert.equal(textReason(5), 'text of another form');
assert.equal(textReason([{text: 'a', options: {highlight: 'FFFF00'}}]), 'run option highlight');

// Points in inches draw the outline that the same paths in EMU do.
const inches = [{x: 0, y: 0}, {x: 1, y: 0.5}, {close: true}], EMU = 914400;
const drawn = options => shapeXml(shapeWriterPlan('custGeom', {...box, ...options}).plan, 2);
assert.equal(drawn({points: inches}), drawn({paths: [[{x: 0, y: 0}, {x: EMU, y: EMU / 2}, {close: true}]], pathW: 2 * EMU, pathH: EMU}));

// Characters XML forbids are dropped.
assert.match(shapeXml(textWriterPlan('a\u0001<b>$&', frame).plan, 3), /<a:t>a&lt;b&gt;\$&amp;<\/a:t>/);

console.log(`PASS ${Object.keys(covered).length} decks with shapes and text boxes are byte-identical to PptxGenJS's; what the writer does not know has a reason.`);
