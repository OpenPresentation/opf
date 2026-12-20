import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { qualificationSelection } from '../../../libreoffice/corpus.mjs';
import { selectFiles } from '../../native.mjs';
import { resolveExample } from '../../qualification/examples.mjs';
import { selectCandidate } from './select.mjs';

test('release and candidate include exact changelog examples and keep their manifest aliases', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'native-example-'));
  const folder = path.join(root, 'examples', 'technical');
  mkdirSync(folder, { recursive: true });
  for (const name of ['aliased', 'extra']) writeFileSync(path.join(folder, `${name}.opf.json`), '{"slides":[{},{}]}');
  writeFileSync(path.join(folder, 'broken.opf.json'), '{"slides": [');
  const manifest = { tiers: { release: { decks: 'all', variants: 'all' } }, decks: [{ id: 'alias', source: 'examples/technical/aliased.opf.json' }] };
  const fragment = (deck, slide = 1) => ({ fragment: 'new-change', deck, slide });
  const fragments = [fragment('technical/aliased', 2), fragment('technical/extra'), fragment('technical/extra', 2)];
  const { files, examples, look, notRun } = selectFiles({ root, manifest, tier: 'release', fragments });
  assert.deepEqual(notRun, []);
  assert.deepEqual(examples, ['technical/aliased', 'technical/extra']);
  const [alias, extra] = files;
  assert.equal(alias.id, 'alias~default');
  assert.match(extra.id, /^example-[a-f0-9]{24}~default$/u);
  assert.deepEqual(look.map(({ deck }) => deck), ['alias', extra.deck, extra.deck]);
  assert.deepEqual(selectCandidate({ files, named: look }).selected.map(({ id }) => id), [alias.id, extra.id]);

  const narrowed = selectFiles({ root, manifest, tier: 'release', fragments, decks: ['alias'] });
  assert.deepEqual(narrowed.files, [alias]);
  assert.deepEqual(narrowed.notRun, []);

  const bad = selectFiles({
    root, manifest, tier: 'release',
    fragments: [fragment('technical/extra', 3), fragment('technical/broken'), fragment('technical/missing'), fragment('technical/../extra')],
  });
  assert.equal(bad.notRun.length, 4);
  assert.ok(bad.notRun.every(({ blocking }) => blocking));
  assert.match(bad.notRun[0].reason, /has 2 slide/);

  const { deck } = resolveExample(root, manifest, 'technical/extra');
  const out = path.join(root, 'build');
  mkdirSync(out);
  writeFileSync(path.join(out, 'build.json'), JSON.stringify({
    decks: [
      { ...manifest.decks[0], variants: [{ name: 'default', ok: true, pptx: 'pptx/alias.pptx' }] },
      { ...deck, variants: [{ name: 'default', ok: true, pptx: `pptx/${deck.id}.pptx` }] },
    ],
  }));
  assert.deepEqual(qualificationSelection(out, { manifest }).cases.map(({ id }) => id), ['q-alias']);
  assert.deepEqual(qualificationSelection(out, { manifest, ids: [`q-${deck.id}`] }).cases.map(({ id }) => id), [`q-${deck.id}`]);
});
