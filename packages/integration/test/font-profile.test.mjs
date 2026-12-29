// opf#1971: a font profile file where a font folder goes (`fonts`, `--fonts`), through core and the real renderer.
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { convert } from '@openpresentation/opf';
import { Reporter, measuringFonts } from '@openpresentation/opf/internal/engine';
import { inventoryTypefaces } from '@openpresentation/opf-pptx';

const render = path.resolve(path.dirname(createRequire(import.meta.url).resolve('@openpresentation/opf-render')), '..');
const folder = mkdtempSync(path.join(tmpdir(), 'opf-font-profile-'));
after(() => rmSync(folder, { recursive: true, force: true }));
mkdirSync(path.join(folder, 'fonts'));
for (const [from, to] of [['Figtree_400Regular.ttf', 'regular.ttf'], ['Figtree_700Bold.ttf', 'bold.ttf']]) copyFileSync(path.join(render, 'fonts/figtree', from), path.join(folder, 'fonts', to));
const write = (name, value) => { const file = path.join(folder, name); writeFileSync(file, JSON.stringify(value)); return file; };
const profile = { format: 'opf-font-profile/v1', faces: [{ file: 'fonts/regular.ttf', family: 'Acme Sans' }, { file: 'fonts/bold.ttf', family: 'Acme Sans', weight: 700 }], aliases: { 'Old Acme': 'Acme Sans' } };
const brand = write('brand.opf-fonts.json', profile);
const deck = { name: 'Brand', design: { fontScheme: { heading: 'Acme Sans', body: 'Old Acme', code: 'Roboto Mono' } }, slides: [{ title: 'Quarterly review', text: 'Prepared with our brand font.' }] };
const figtree = { ...deck, design: { fontScheme: { heading: 'Figtree', body: 'Figtree', code: 'Roboto Mono' } } };
const catalogs = [gallery];

describe('a font profile in place of a font folder', () => {
  it('draws the profile\'s files and aliases in PNG and PDF', async () => {
    const [own, same] = await Promise.all([convert(deck, { format: 'png', catalogs, fonts: brand }), convert(figtree, { format: 'png', catalogs })]);
    assert.ok(Buffer.from(own.files[0].bytes).equals(Buffer.from(same.files[0].bytes)), 'the renamed files draw the pixels of the family they are');
    const { findings } = await convert(deck, { format: 'pdf', catalogs, fonts: brand });
    assert.deepEqual(findings.filter(({ ruleId }) => ruleId === 'fonts/font-substituted').map(({ requested, resolved }) => [requested, resolved]), [['Old Acme', ['Acme Sans']]]);
  });

  it('keeps the names the deck chose in the PowerPoint file', async () => {
    const { files } = await convert(deck, { format: 'pptx', catalogs, fonts: brand });
    const names = JSON.stringify(inventoryTypefaces(files[0].bytes));
    assert.match(names, /Acme Sans/);
    assert.match(names, /Old Acme/);
  });

  it('is reported per font', async () => {
    const measuring = await measuringFonts(deck, { reporter: new Reporter(), catalogs, fontFolders: [brand] });
    const rows = await measuring.report();
    measuring.release();
    assert.deepEqual(rows.map(({ chosen, drawn, how, slides }) => [chosen, drawn, how, slides]), [['Acme Sans', 'Acme Sans', 'own', [1]], ['Old Acme', 'Acme Sans', 'alias', [1]]]);
  });

  it('stops with the file and what is wrong in it', async () => {
    const refuse = (file, code, message) => assert.rejects(convert(deck, { format: 'svg', catalogs, fonts: file }), (error) => error.code === code && message.test(error.message), code);
    await refuse(write('typo.json', { ...profile, alias: {} }), 'invalid-font-profile', /typo\.json: .*\/alias/);
    await refuse(write('gone.json', { ...profile, faces: [{ file: 'fonts/gone.ttf', family: 'Acme Sans' }] }), 'font-resource-unavailable', /fonts\/gone\.ttf/);
    await refuse(write('changed.json', { ...profile, faces: [{ ...profile.faces[0], sha256: '0'.repeat(64) }] }), 'font-hash-mismatch', /fonts\/regular\.ttf/);
    await refuse(path.join(folder, 'none.json'), 'invalid-option', /none\.json/);
    await refuse([brand, brand], 'invalid-option', /one font profile/);
  });
});
