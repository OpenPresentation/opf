// OPF 0.40: a background takes the gradients a shape's fill takes (radial, rectangle, shape) and every color name.
import assert from 'node:assert/strict';
import { toSvg } from '../src/index.js';

const svg = background => toSvg({ name: 'Round', slides: [{ title: 'Round', design: { background } }] }, 1);
const stops = [{ color: '#FF0000', position: 0 }, { color: '#0000FF', position: 1 }];

const radial = svg({ gradient: { type: 'radial', stops } });
assert.match(radial, /<radialGradient/, 'a radial background is a round gradient');
assert.match(radial, /#FF0000/i);
assert.doesNotMatch(svg({ gradient: { angle: 90, stops } }), /<radialGradient/);
for (const type of ['rectangle', 'shape']) assert.notEqual(svg({ gradient: { type, stops } }), svg({ gradient: { angle: 90, stops } }), `${type} is not the linear one`);
// A gradient without a kind or an angle runs from top to bottom.
assert.equal(svg({ gradient: { stops } }), svg({ gradient: { type: 'linear', angle: 90, stops } }));
// A color name and the same name as a color of its own draw alike.
assert.equal(svg('accent1'), svg({ color: 'accent1' }));
console.log('background round gradient: ok');
