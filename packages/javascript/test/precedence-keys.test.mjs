// OPF 0.38 (title keys, opf#1690): every design key a layout record and a deck can both set resolves slide, layout record, deck, theme
// (decisions.md, Title keys, row "The design"), so a deck value a record beats must be reported (opf/design-precedence) and kept by
// `opf fix` for a 0.37 deck. This test derives that overlap from the schemas (layout.schema.json DesignHints, opf.schema.json Design),
// following $refs and nested style objects down to their leaf fields, and requires design-precedence.ts's PRECEDENCE_KEYS to equal it.
// The pins below: one info finding per deck key and record, listing its slides, in words that read as information.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gallery } from '@openpresentation/gallery';
import { validate } from '../dist/index.js';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('tsup'))('esbuild');
const spec = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../spec/schemas/${name}`, import.meta.url)), 'utf8'));
const opf = spec('opf.schema.json'), layout = spec('layout.schema.json');
const OPF_ID = opf.$id ?? 'https://openpresentation.org/schema/opf/v1';

/** Resolve a $ref against the schema it appears in (a local pointer, or one into opf.schema.json by its $id). */
function resolve(node, home) {
  for (let hops = 0; node?.$ref && hops < 32; hops++) {
    const [base, pointer = ''] = node.$ref.split('#');
    const schema = base === '' ? home : base.startsWith(OPF_ID.split('#')[0]) ? opf : assert.fail(`unknown $ref ${node.$ref}`);
    home = schema;
    node = pointer.split('/').slice(1).reduce((value, segment) => value[segment.replace(/~1/g, '/').replace(/~0/g, '~')], schema);
  }
  return { node, home };
}

/**
 * The leaf keys of a design schema, dotted. A key whose schema is a plain object with `properties` is a style object: its fields are
 * resolved one by one, so each becomes a leaf. A value with alternatives (a string or an object, such as a title rule) is one leaf.
 */
function leaves(node, home, prefix = '', depth = 0) {
  ({ node, home } = resolve(node, home));
  const out = new Set();
  if (depth > 6 || !node || typeof node !== 'object') return out;
  for (const [key, child] of Object.entries(node.properties ?? {})) {
    const { node: value, home: valueHome } = resolve(child, home);
    const name = prefix + key;
    const styleObject = value?.type === 'object' && value.properties && !value.oneOf && !value.anyOf;
    if (styleObject) for (const field of leaves(value, valueHome, `${name}.`, depth + 1)) out.add(field);
    else out.add(name);
  }
  return out;
}

test('PRECEDENCE_KEYS is every design key a layout record and a deck can both set (derived from the schemas)', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'opf-precedence-'));
  try {
    const file = path.join(dir, 'design-precedence.mjs');
    await build({ entryPoints: [fileURLToPath(new URL('../src/design-precedence.ts', import.meta.url))], outfile: file, bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'silent' });
    const { PRECEDENCE_KEYS } = await import(pathToFileURL(file).href);
    const record = leaves(layout.properties.design, layout), deck = leaves(opf.properties.design, opf);
    const both = [...record].filter((key) => deck.has(key)).sort();
    assert.ok(both.length >= 8, `the overlap: ${both.join(', ')}`);
    assert.deepEqual([...PRECEDENCE_KEYS].sort(), both);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const findings = (deck) => validate({ language: 'en', ...deck }, { catalogs: [gallery], only: ['opf/design-precedence'] }).findings;

test("a layout hiding the deck's zones offers to restore only content and preserves slide styling", () => {
  for (const kind of ['header', 'footer']) {
    const catalogs = { custom: { layouts: { quiet: { name: 'Quiet', direction: 'column', regions: [{ name: 'body' }], design: { [kind]: 'none' } } } } };
    const slide = { layout: 'custom:quiet', blocks: [{ text: 'Example', region: 'body' }] };
    const slides = [{ fontSize: 18 }, { start: { text: 'Local' } }, 'none'].map(value => ({ ...slide, design: { [kind]: value } }));
    const center = { text: 'Repeated content' };
    const [item, ...others] = findings({ catalogs, design: { [kind]: { center, fontSize: 14 } }, slides });
    assert.deepEqual(others, []);
    assert.equal(item.path, '/design/' + kind);
    assert.doesNotMatch([item.message, item.help, item.fixes[0].title].join(' '), /Repeated content/);
    assert.equal(item.fixes[0].safe, false);
    assert.deepEqual(item.fixes[0].patch, [{ op: 'add', path: '/slides/0/design/' + kind + '/center', value: center }]);
    assert.deepEqual(findings({ catalogs, design: { [kind]: { fontSize: 14 } }, slides }), []);
  }
});

test("a deck's title.caps on a record that sets caps: one finding naming the record, in words that read as information", () => {
  const catalogs = { custom: { layouts: { plain: { name: 'Plain', design: { title: { caps: 'all' } }, regions: [{ name: 'title' }, { name: 'body' }] } } } };
  const [finding, ...more] = findings({ catalogs, design: { title: { caps: 'none' } }, slides: [{ layout: 'custom:plain', title: 'Harbor walk', list: ['East pier'] }, { title: 'Moorings', list: ['East pier'] }] });
  assert.deepEqual(more, []);
  assert.deepEqual([finding.severity, finding.path], ['info', '/design/title/caps']);
  assert.equal(finding.message, 'Layout `custom:plain` sets its own design.title.caps ("all"), so the deck\'s design.title.caps "none" does not reach slide 1. Write design.title.caps on the slide to change it there.');
  assert.doesNotMatch(finding.help, /written-for/, 'a 0.38 key: no 0.37 deck had it');
  assert.deepEqual(finding.fixes.map((fix) => [fix.id, fix.safe, fix.patch]), [['keep-design-keys', false, [{ op: 'add', path: '/slides/0/design', value: { title: { caps: 'none' } } }]]]);
});

test("a deck's title.rule on cover: no finding, the record's rule is a default the deck's replaces (FR-18 Q3)", () => {
  assert.deepEqual(findings({ design: { title: { rule: 'none' } }, slides: [{ layout: 'cover', title: 'Harbor walk' }, { title: 'Moorings', list: ['East pier'] }] }), []);
});

test("a deck's variant on two slides of one title slide record: one finding listing both (DD-05: title slides keep their own ground)", () => {
  const slides = [{ layout: 'section', title: 'Part one' }, { title: 'Body', list: ['a'] }, { layout: 'section', title: 'Part two' }];
  const found = findings({ design: { variant: 'accent2' }, slides });
  assert.equal(found.length, 1, JSON.stringify(found.map((entry) => entry.message)));
  assert.equal(found[0].message, 'Layout `section` sets its own design.variant ("accent1"), so the deck\'s design.variant "accent2" does not reach slides 1 and 3. Write design.variant on a slide to change it there.');
  assert.deepEqual(found[0].fixes[0].patch, [{ op: 'add', path: '/slides/0/design', value: { variant: 'accent2' } }, { op: 'add', path: '/slides/2/design', value: { variant: 'accent2' } }]);
  // A second record is a second finding.
  assert.equal(findings({ design: { variant: 'accent2' }, slides: [...slides, { layout: 'closing', title: 'Thanks' }] }).length, 2);
});

test("a nested title slide key names its full path, and a custom record's titleSlide.title caps beats the deck's (its rule does not)", () => {
  const catalogs = { custom: { layouts: { part: { name: 'Part', type: 'section', design: { titleSlide: { title: { rule: 'below', caps: 'small' } } } } } } };
  const found = findings({ catalogs, design: { titleSlide: { title: { rule: 'above', caps: 'all' } } }, slides: [{ layout: 'custom:part', title: 'Part one', design: { titleSlide: { title: { fontWeight: 300 } } } }] });
  assert.deepEqual(found.map((entry) => [entry.path, entry.message]), [['/design/titleSlide/title/caps', 'Layout `custom:part` sets its own design.titleSlide.title.caps ("small"), so the deck\'s design.titleSlide.title.caps "all" does not reach slide 1. Write design.titleSlide.title.caps on the slide to change it there.']]);
  // The fix writes it into the slide's own design.titleSlide.title, beside the slide's fontWeight.
  assert.deepEqual(found[0].fixes[0].patch, [{ op: 'add', path: '/slides/0/design/titleSlide/title/caps', value: 'all' }]);
});

test("FR-12's design.icon: a record's chip field beats the deck's; a field the record leaves out still reaches the slide", () => {
  const catalogs = { custom: { layouts: { pills: { name: 'Pills', design: { icon: { chip: { shape: 'roundedRectangle' } } }, regions: [{ name: 'title' }, { name: 'body' }] } } } };
  const slide = { layout: 'custom:pills', title: 'Steps', list: [{ text: 'Plan', icon: 'lucide:clock' }] };
  const found = findings({ catalogs, design: { icon: { chip: { shape: 'ellipse', fill: 'accent2' } } }, slides: [slide] });
  assert.deepEqual(found.map((entry) => entry.path), ['/design/icon']);
  assert.match(found[0].message, /^Layout `custom:pills` sets its own design\.icon/);
  assert.deepEqual(found[0].fixes.map((fix) => [fix.id, fix.safe, fix.patch]), [['keep-design-keys', false, [{ op: 'add', path: '/slides/0/design', value: { icon: { chip: { shape: 'ellipse', fill: 'accent2' } } } }]]]);
  // Only fields the record leaves out: nothing is lost, no finding; nor when the slide sets its own chip.
  assert.deepEqual(findings({ catalogs, design: { icon: { chip: { fill: 'accent2' } } }, slides: [slide] }), []);
  assert.deepEqual(findings({ catalogs, design: { icon: { chip: { shape: 'ellipse' } } }, slides: [{ ...slide, design: { icon: { chip: { shape: 'rectangle' } } } }] }), []);
  // The icon's own fields (color, size) are compared field by field too.
  assert.deepEqual(findings({ catalogs, design: { icon: { size: 64 } }, slides: [slide] }), []);
  // "none" on either side loses the whole chip.
  assert.equal(findings({ catalogs, design: { icon: { chip: 'none' } }, slides: [slide] }).length, 1);
});
