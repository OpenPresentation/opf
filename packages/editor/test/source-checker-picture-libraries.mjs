// A host that registers a picture library with a loader (`pictureLibraries`) can use the source worker: the loader is not sent (a real `postMessage`
// throws DataCloneError for a function), the worker only learns that the library exists, and it checks as the main thread does.
import assert from 'node:assert/strict';
import { checkSource, createCheckService } from '../dist/source-check.js';
import { cloneableCatalogs, createSourceChecker } from '../dist/source-checker.js';

const library = { license: 'CC0-1.0', pictures: { harbor: { src: 'https://media.example.com/harbor.png' } } };
const catalogs = [{ source: 'https://example.com/a', iconSets: { own: async () => undefined }, pictureLibraries: { photos: async () => library, drawings: library } }, { source: 'https://example.com/b', pictureLibraries: { more: async () => library } }];
assert.throws(() => structuredClone(catalogs), /DataCloneError|could not be cloned/i);

const sent = structuredClone(cloneableCatalogs(catalogs));
assert.deepEqual(sent.loaders, { 0: ['own'] });
assert.deepEqual(sent.libraries, { 0: ['photos'], 1: ['more'] });
assert.deepEqual(sent.catalogs[0].pictureLibraries, { drawings: library }, 'a library given as a record is sent as it is');
assert.equal(typeof catalogs[0].pictureLibraries.photos, 'function', "the host's catalogs are not changed");

const service = createCheckService(), errors = [];
let checks = 0;
const worker = { postMessage(message) {
  const received = structuredClone(message);
  if (received.type === 'check') checks += 1;
  const reply = service.handle(received);
  setTimeout(() => worker.onmessage?.({ data: reply }), 0);
}, terminate() {}, onmessage: null, onerror: null, onmessageerror: null };
const client = createSourceChecker({ worker: () => worker, onError: (error) => errors.push(error) });
const plain = (value) => JSON.parse(JSON.stringify(value));
for (const line of ['image: photos:harbor', 'image: photos:no-such', 'image: more:harbor', 'image: drawings:no-such', 'image: unknown:harbor', 'icon: photos:harbor', 'icon: own:star']) {
  const text = `name: Pictures\nslides:\n  - title: Hello\n    blocks:\n      - ${line}\n`;
  assert.deepEqual(plain(await client.check('yaml', text, catalogs)), plain(checkSource({ format: 'yaml', text, catalogs })), line);
}
assert.deepEqual(errors, []);
assert.equal(checks, 7, 'the worker checked every text');
client.dispose();
console.log('Source checker: picture-library loaders reach the worker as cloneable data, and the worker checks as the main thread does.');
