// #1735: a data label beside a point stays inside its chart. One that would cross an edge moves in, and one that would then cover its own
// mark takes the other side; a label with room keeps the place it had.
import assert from 'node:assert/strict';
import {composeSlide} from '@openpresentation/opf/composition';
import {resolveSlideContext} from '@openpresentation/opf';
import {toSvg} from '../dist/index.js';

const LONG = 'Harbor to North Point winter express, evening sailing';
const bubble = {type: 'bubble', highlight: {categories: [LONG]}, dataLabels: {content: ['category'], marks: 'highlighted'}, mapping: {category: 'Route', x: 'Fare', series: ['Passengers'], size: 'Boats'},
  data: {columns: ['Route', 'Fare', 'Passengers', 'Boats'], rows: [['Scar Cove', 4, 1200, 3], ['Skerry', 9, 2600, 5], ['Harlmouth', 22, 3900, 6], [LONG, 59, 3100, 14]]}};
const connected = (position, rows) => ({type: 'scatter-straight-lines-with-markers', dataLabels: {content: ['category'], position}, data: {columns: ['Stop', 'Distance', 'Delay'], rows}});
const stops = [['Scar Cove', 2, 1], ['Skerry', 5, 3], ['North Point winter terminal', 15, 6]];
const wide = Array.from({length: 40}, (_, index) => `word${index}`).join(' ');
const deck = {name: 'Labels', slides: [
  {title: 'Bubble', chart: bubble},
  {title: 'Right', chart: connected('right', stops)},
  {title: 'Left', chart: connected('left', [['The terminal at the old harbor', 0, 1], ['Skerry', 5, 3], ['Tern', 15, 6]])},
  {title: 'Wider than the chart', chart: connected('above', [[wide, 7, 3], ['Skerry', 5, 1], ['Tern', 15, 6]])},
]};
const svgs = toSvg(deck);
const boxOf = index => { const context = resolveSlideContext(deck, index); return composeSlide(context.slide, context.options).items.find(item => item.field === 'chart').box; };
/** The drawn labels holding `text`: their center and an estimated half width (0.45 em a character, under what any bundled face takes). */
const labels = (index, text) => [...svgs[index].matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)].flatMap(([, attributes, content]) => {
  const words = content.replace(/<[^>]*>/g, ''), number = name => Number(new RegExp(` ${name}="([-\\d.]+)"`).exec(attributes)?.[1]);
  return words.includes(text) ? [{x: number('x'), y: number('y'), half: words.length * number('font-size') * .45 / 2}] : [];
});
const circles = index => [...svgs[index].matchAll(/<circle\b([^>]*)>/g)].map(([, attributes]) => ({cx: Number(/ cx="([-\d.]+)"/.exec(attributes)[1]), r: Number(/ r="([-\d.]+)"/.exec(attributes)[1])}));
const inside = (index, label) => { const box = boxOf(index); return label.x - label.half >= box.x - 1 && label.x + label.half <= box.x + box.width + 1; };

const [route] = labels(0, LONG);
assert.ok(inside(0, route), 'a bubble\'s long label ends inside the chart');
assert.ok(route.x < Math.max(...circles(0).map(circle => circle.cx)), 'it moved toward the middle, over its bubble');

const last = Math.max(...circles(1).map(circle => circle.cx)), [terminal] = labels(1, 'North Point winter terminal');
assert.ok(inside(1, terminal) && terminal.x + terminal.half < last, 'a right label with no room stands left of its point');
const [cove] = labels(1, 'Scar Cove');
assert.ok(cove.x > Math.min(...circles(1).map(circle => circle.cx)), 'a right label with room stays at the right');

const first = Math.min(...circles(2).map(circle => circle.cx)), [harbor] = labels(2, 'The terminal at the old harbor');
assert.ok(inside(2, harbor) && harbor.x - harbor.half > first, 'a left label with no room stands right of its point');

for (const word of ['word0', 'word39']) assert.ok(labels(3, word).every(label => inside(3, label)) && labels(3, word).length, 'a label wider than the chart is set on several lines');
console.log('chart point labels inside: 7 checks');
