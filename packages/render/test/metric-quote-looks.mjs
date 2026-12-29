// OPF 0.40 (opf#1953): the preview draws a gauge's styles, a metric's color, rules between blocks and a quote's marks and logo.
import assert from 'node:assert/strict';
import {toSvg} from '../dist/index.js';

const draw = (block, deck = {}) => toSvg({name: 'T', language: 'en', ...deck, slides: [{title: 'A', ...block}]}, 1, {trace: true});
const parts = svg => [...svg.matchAll(/<(path|line|text)\b[^>]*data-opf-gauge-part="([^"]+)"[^>]*>/g)].map(match => [match[2], match[0]]);
const metric = (gauge, more = {}) => ({value: 72, label: 'Uptime', ...more, gauge: {max: 100, ...gauge}});

const arc = draw({metric: metric({})});
assert.equal(draw({metric: metric({style: 'arc'}, {order: 'value-first'})}), arc, 'the defaults named draw what they always drew');

const ring = parts(draw({metric: metric({style: 'ring'})}));
assert.deepEqual(ring.map(([name]) => name), ['gauge track', 'gauge value']);
assert.match(ring[0][1], /fill-rule="evenodd"/, 'a whole ring has a hole');
assert.deepEqual(parts(draw({metric: metric({style: 'bar'})})).map(([name]) => name), ['gauge track', 'gauge value', 'gauge min', 'gauge max']);
assert.equal(parts(draw({metric: metric({style: 'icons'})})).length, 10);

const colored = draw({metric: metric({style: 'bar'}, {color: '#B45309'})});
assert.match(parts(colored).find(([name]) => name === 'gauge value')[1], /fill="#B45309"/i);
assert.match(colored, /<text\b[^>]*fill="#B45309"[^>]*>/i);

const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 4H20V20H4Z"/></svg>';
const icons = draw({metric: {value: 3, gauge: {max: 5, style: 'icons', icon: 'mark'}}}, {icons: {mark: icon}});
assert.equal(parts(icons).length, 0);
assert.equal((icons.match(/data-opf-icon="slides\.0\.metric\.gauge\.icon"/g) ?? []).length, 5);

const quote = {text: 'We cut two days to one hour.', attribution: 'Ann Lee'};
assert.match(draw({quote}), /“We cut/);
assert.doesNotMatch(draw({quote: {...quote, marks: 'none'}}), /[“”]/);
const large = draw({quote: {...quote, marks: 'large'}});
assert.equal((large.match(/“/g) ?? []).length, 1);
const rich = draw({quote: {...quote, marks: 'none', text: ['We cut ', {text: 'two days', bold: true}, ' to one hour.']}});
assert.match(rich, /two days/);
assert.doesNotMatch(rich, /[“”]/);
const logo = {src: `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"><rect width="240" height="60"/></svg>').toString('base64')}`, alt: 'Acme logo'};
assert.match(draw({quote: {...quote, logo}}), /<image\b[^>]*data:image\/svg\+xml/);
console.log('metric and quote looks passed: gauge styles, colors, icons, marks and a logo.');
