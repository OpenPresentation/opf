// The source editor's completion popup renders at most COMPLETION_OPTION_LIMIT options before the author types a prefix
// (src/json-editor.js), so every key of the largest object in the OPF schemas must fit, or the keys past the limit are out of
// reach from an empty popup (M-FEN-006, R-CMP-24: ContentPayload passed 60 keys with FR-18's `rule`). This plain Node check fails
// in check:changed as soon as a schema grows past the limit, before a browser shard does.
import assert from 'node:assert/strict';
import test from 'node:test';
import { schemas } from '@openpresentation/opf';
import { COMPLETION_OPTION_LIMIT } from '../src/json-editor.js';

/** Every object schema with `properties`, by its path, in every schema the editor completes against. */
function objects(node, path, found) {
  if (Array.isArray(node)) node.forEach((entry, index) => objects(entry, `${path}/${index}`, found));
  else if (node && typeof node === 'object') {
    if (node.properties && typeof node.properties === 'object' && !Array.isArray(node.properties)) found.push([path, Object.keys(node.properties).length]);
    for (const [key, value] of Object.entries(node)) objects(value, `${path}/${key}`, found);
  }
  return found;
}

test('the completion popup has room for every key of the largest object in the OPF schemas', () => {
  const counts = Object.entries(schemas).flatMap(([name, schema]) => objects(schema, name, []));
  assert.ok(counts.length > 0, 'the schemas have objects');
  const [path, largest] = counts.reduce((best, entry) => entry[1] > best[1] ? entry : best);
  assert.ok(largest < COMPLETION_OPTION_LIMIT, `${path} has ${largest} properties, and the completion popup renders ${COMPLETION_OPTION_LIMIT}: the keys past it cannot be reached until the author types a prefix. Raise COMPLETION_OPTION_LIMIT (maxRenderedOptions) in src/json-editor.js, or rank the popup so required and common keys come first.`);
});
