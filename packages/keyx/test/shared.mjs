// The files copied from opf-odp and opf-pptx are the same as their sources, and the ZIP reader speaks of this format.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { strToU8, zipSync } from 'fflate';
import { copyOf, sharedFiles } from '../scripts/sync-shared.mjs';
import { fromKeyx } from '../src/index.js';
import { readInputZip } from '../src/input-safety.js';

const plain = (text) => text.replaceAll('\r\n', '\n');
for (const [name, text] of await sharedFiles()) assert.equal(plain(await readFile(copyOf(name), 'utf8')), plain(text), `src/${name}: run node scripts/sync-shared.mjs in packages/keyx`);

const lines = plain(await readFile(copyOf('input-safety.js'), 'utf8')).split('\n').slice(1).join('\n');
assert.ok(!/pptx/i.test(lines), 'no message names the other format');
assert.throws(() => readInputZip(zipSync({ '../main.json': strToU8('{}') })), { name: 'OPFKeyxError', code: 'invalid-keyx' });

// What is no .keyx file is refused with a code of this package.
await assert.rejects(fromKeyx(strToU8('not a zip')), { code: 'invalid-keyx' });
await assert.rejects(fromKeyx(zipSync({ 'other.json': strToU8('{}') })), { code: 'invalid-keyx' });
await assert.rejects(fromKeyx(zipSync({ 'main.json': strToU8('{"slides":') })), { code: 'invalid-keyx' });
await assert.rejects(fromKeyx(zipSync({ 'main.json': strToU8('[]') })), { code: 'invalid-keyx' });
await assert.rejects(fromKeyx(zipSync({ 'Index/Document.iwa': strToU8('x') })), { code: 'keynote-document', message: /export it as a Keynote Interchange Format file/ });
await assert.rejects(fromKeyx(zipSync({ 'main.json': strToU8('{"slides":[]}') }), { onDiagnostic: true }), { code: 'invalid-options' });
console.log('keyx-shared: ok');
