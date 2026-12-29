// OPF 0.40 (opf#1958): the preview draws core's shapes of a timeline with a look, and nothing changes for one without.
import assert from 'node:assert/strict';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {ensureIcons} from '@openpresentation/opf';
import {toSvg} from '../src/svg.js';

const catalogs = [gallery, galleryIconSets()];
const draw = (timeline, design) => toSvg({language: 'en-US', ...(design ? {design} : {}), slides: [{title: 'Plan', timeline}]}, 1, {catalogs});
const events = (each = () => ({})) => ['Design', 'Build', 'Pilot', 'Launch'].map((what, index) => ({when: `Q${index + 1}`, what, ...each(index)}));
await ensureIcons({slides: [{timeline: events(() => ({icon: 'lucide:rocket'}))}]}, {catalogs});
const plain = draw(events());
assert.equal(draw({events: events()}), plain);
assert.equal(draw({style: 'line', marker: 'dot', bleed: false, events: events()}), plain, 'the defaults written out draw the same');
const looks = {
  stems: {style: 'stems', events: events()}, ring: {marker: 'ring', events: events()}, badge: {marker: 'badge', events: events()}, bleed: {bleed: true, events: events()},
  phase: events(index => ({phase: index < 2 ? 'Prepare' : 'Grow'})), color: events(index => index === 1 ? {color: '#B3261E'} : {}), icon: events(() => ({icon: 'lucide:rocket'})),
  gantt: {columns: ['Jan', 'Feb', 'Mar', 'Apr'], events: events(index => ({start: index + 1}))},
};
const drawn = Object.fromEntries(Object.entries(looks).map(([name, value]) => [name, draw(value)]));
assert.equal(new Set([plain, ...Object.values(drawn)]).size, Object.keys(looks).length + 1, 'every look draws its own way');
for (const [name, svg] of Object.entries(drawn)) {
  assert.ok(!/NaN|undefined/.test(svg), name);
  for (const word of ['Design', 'Build', 'Pilot', 'Launch', 'Q1', 'Q4']) assert.ok(svg.includes(`>${word}<`), `${name}: ${word}`);
}
for (const number of ['1', '2', '3', '4']) assert.ok(drawn.badge.includes(`>${number}<`), `badge ${number}`);
for (const word of ['Prepare', 'Grow']) assert.ok(drawn.phase.includes(`>${word}<`), word);
for (const word of ['Jan', 'Apr']) assert.ok(drawn.gantt.includes(`>${word}<`), word);
assert.match(drawn.color, /#B3261E/i);
assert.equal(draw(events(), {timeline: {style: 'stems'}}), drawn.stems, 'the deck\'s style is the timeline\'s');
console.log('Timeline options passed: every look is drawn, and a timeline without one is unchanged.');
