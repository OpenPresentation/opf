// A font scheme record's `type` describes the record's own faces. A deck that names the record and overrides its heading and body
// families gets the generic fallback of the family it draws: the consolas scheme with Aptos text falls back to sans-serif, or a vector
// PDF without Aptos draws the text in Roboto Mono, wider than the boxes laid out for it.
import assert from 'node:assert/strict';
import {catalogs, defaultCatalog, toPdf, toSvg} from './catalog-harness.mjs';

const deck = fontScheme => ({
  name: 'Fallback',
  design: {fontScheme},
  slides: [{title: 'Operating Model', text: [{text: 'Move anchor tenants to signed letters of intent, run '}, {text: 'npm test', code: true}], items: ['First point', 'Second point']}],
});
const families = svg => [...new Set([...svg.matchAll(/font-family="([^"]+)"/g)].map(match => match[1]))].sort();
const drawn = fontScheme => families(toSvg(deck(fontScheme), 1, {catalogs}));
const aptos = {heading: 'Aptos Display', body: 'Aptos', code: 'Consolas'};

assert.equal(defaultCatalog.fontSchemes.consolas.type, 'monospace');
assert.equal(defaultCatalog.fontSchemes.rockwell.type, 'serif');
// Overridden families: sans-serif; the code run keeps its monospace fallback.
const overridden = ['Aptos Display, sans-serif', 'Aptos, sans-serif', 'Consolas, monospace'];
assert.deepEqual(drawn({id: 'consolas', ...aptos}), overridden);
assert.deepEqual(drawn({id: 'rockwell', ...aptos}).filter(family => family.startsWith('Aptos')), overridden.slice(0, 2));
// One overridden role leaves the other the record's.
assert.deepEqual(drawn({id: 'consolas', body: 'Aptos'}), ['Aptos, sans-serif', 'Consolas, monospace']);
// The record's own faces, and an inline scheme that states its type, keep it.
assert.deepEqual(drawn('consolas'), ['Consolas, monospace']);
assert.ok(drawn('rockwell').includes('Rockwell, serif'));
assert.ok(drawn({heading: 'Example Fixed', body: 'Example Fixed', type: 'monospace'}).includes('Example Fixed, monospace'));

// The vector PDF without Aptos embeds the proportional default for the text, and Roboto Mono only for the code run.
const fonts = async source => [...new Set(Buffer.from(await toPdf(source, {catalogs, compress: false})).toString('latin1').match(/\/BaseFont\s*\/[A-Z]{6}\+[\w-]+/g).map(name => name.split('+')[1]))].sort();
const plain = {...deck({id: 'consolas', ...aptos}), slides: [{title: 'Operating Model', text: 'Move anchor tenants to signed letters of intent.'}]};
const embedded = await fonts(plain);
assert.ok(embedded.length > 0 && embedded.every(name => !name.startsWith('RobotoMono')), embedded.join(', '));
console.log('Font scheme override fallback passed: an overridden family falls back to sans-serif in SVG and vector PDF, a record\'s own faces keep its type.');
