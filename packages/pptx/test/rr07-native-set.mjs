// The script that writes the decks for a look in PowerPoint keeps up with the format: it stopped at a renamed key once, unseen, because nothing ran it.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const out = mkdtempSync(path.join(tmpdir(), 'opf-rr07-'));
try {
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/rr07-native-set.mjs', import.meta.url)), out], {stdio: 'pipe'});
  for (const name of ['patterns', 'code', 'trend']) assert.ok(existsSync(path.join(out, `rr07-${name}.pptx`)), name);
  assert.ok(JSON.parse(readFileSync(path.join(out, 'manifest.json'), 'utf8')));
} finally { rmSync(out, {recursive: true, force: true}); }
console.log('RR-07 native set: the three decks and their manifest are written.');
