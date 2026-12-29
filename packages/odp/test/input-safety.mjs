// The bounded ZIP reader: one source, packages/pptx/src/input-safety.js, and the same limits under this format's codes.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { strToU8, zipSync } from 'fflate';
import { COPY, odpInputSafety } from '../scripts/sync-input-safety.mjs';
import { readInputZip } from '../src/input-safety.js';

const copy = (await readFile(COPY, 'utf8')).replaceAll('\r\n', '\n');
assert.equal(copy, (await odpInputSafety()).replaceAll('\r\n', '\n'), 'run node scripts/sync-input-safety.mjs in packages/odp');
assert.ok(!/pptx/i.test(copy.split('\n').slice(1).join('\n')), 'no message names the other format');

assert.throws(() => readInputZip(zipSync({ 'content.xml': strToU8('<!DOCTYPE a [<!ENTITY b "c">]><a/>') })), { name: 'OPFOdpError', code: 'invalid-odp' });
assert.throws(() => readInputZip(zipSync({ '../content.xml': strToU8('<a/>') })), { code: 'invalid-odp' });
assert.throws(() => readInputZip(zipSync({ 'content.xml': strToU8(`${'<a>'.repeat(300)}${'</a>'.repeat(300)}`) })), { code: 'odp-limit-exceeded' });
console.log('ODP input: bounded, with this format in every message.');
