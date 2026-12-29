// opf#1433: a theme, color scheme or font scheme that builds on another record and writes only what differs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { applyPatch, copySlides, embed, moveToCustom, recordValueOrigins, resolveDesignRecords, resolveReference, updateFromCatalog, validate } from '../dist/index.js';

const catalogs = [gallery];
const deck = (custom, design = { theme: 'acme' }) => ({ name: 'Acme', design, slides: [{ title: 'Results' }], catalogs: { custom } });
const errors = (document, options = { catalogs }) => validate(document, options).findings.filter((entry) => entry.severity === 'error').map((entry) => [entry.ruleId, entry.path]);
const acme = {
	themes: { acme: { name: 'Acme', extends: 'studio', version: 3, colorScheme: 'acme', design: { title: { align: 'center' } } } },
	colorSchemes: { acme: { name: 'Acme colors', extends: 'studio', version: 4, accent1: '#0B5FFF' } },
	fontSchemes: { acme: { name: 'Acme fonts', extends: 'aptos', heading: 'Georgia' } },
};

test('a record that builds on another one is whole: what it writes, then what the other gives', () => {
	const document = deck(acme, { theme: 'acme', fontScheme: 'acme' }), studio = gallery.colorSchemes.studio;
	assert.deepEqual(errors(document), []);
	const { theme, colorScheme, fontScheme, diagnostics } = resolveDesignRecords(document, 0, { catalogs });
	assert.deepEqual(diagnostics, []);
	assert.equal(colorScheme.accent1, '#0B5FFF');
	for (const slot of ['accent2', 'accent6', 'dark1', 'light2', 'hyperlink']) assert.equal(colorScheme[slot], studio[slot], slot);
	assert.deepEqual([colorScheme.name, colorScheme.version, colorScheme.extends, colorScheme.summary], ['Acme colors', 4, undefined, undefined]);
	assert.deepEqual([fontScheme.heading, fontScheme.body], ['Georgia', gallery.fontSchemes.aptos.body]);
	assert.deepEqual([theme.name, theme.dimensions, theme.variants], ['Acme', gallery.themes.studio.dimensions, gallery.themes.studio.variants]);
});

test('a deck can change a default scheme under its own id', () => {
	const document = deck({ colorSchemes: { studio: { name: 'Studio', extends: 'default:studio', accent1: '#0B5FFF' } } }, { theme: 'studio', colorScheme: 'studio' });
	document.catalogs.default = { source: gallery.source };
	assert.deepEqual(errors(document), []);
	const { colorScheme } = resolveDesignRecords(document, 0, { catalogs });
	assert.deepEqual([colorScheme.accent1, colorScheme.accent2], ['#0B5FFF', gallery.colorSchemes.studio.accent2]);
});

test('it draws as the full copy does', () => {
	const { name: _name, extends: _extends, ...changes } = acme.colorSchemes.acme;
	const { $schema, id, summary, description, keywords, preview, ...copy } = gallery.colorSchemes.studio;
	const full = deck({ colorSchemes: { acme: { ...copy, ...changes, name: 'Acme colors' } } }, { theme: 'studio', colorScheme: 'acme' }), short = deck({ colorSchemes: acme.colorSchemes }, { theme: 'studio', colorScheme: 'acme' });
	assert.deepEqual(resolveDesignRecords(short, 0, { catalogs }).colorScheme, resolveDesignRecords(full, 0, { catalogs }).colorScheme);
});

test('objects combine key by key, a list and a background replace what is below', () => {
	const base = { name: 'Base', background: { gradient: { stops: ['accent1', 'accent2'] } }, variants: [{ id: 'light', name: 'Light', variant: 'light1' }], design: { align: 'start', title: { align: 'start', rule: 'above' }, footer: { fontSize: 10 } } };
	const top = { name: 'Top', extends: 'base', background: { color: '#102030' }, variants: [{ id: 'dark', name: 'Dark', variant: 'dark1' }], design: { title: { align: 'center' } } };
	const found = resolveReference({ catalogs: { custom: { themes: { base, top } } } }, 'themes', 'top');
	assert.deepEqual(found.record, { name: 'Top', background: { color: '#102030' }, variants: top.variants, design: { align: 'start', title: { align: 'center', rule: 'above' }, footer: { fontSize: 10 } } });
	const origins = recordValueOrigins(found);
	assert.deepEqual(['/background', '/design/title/align', '/design/title/rule', '/design/align', '/name'].map((path) => origins.get(path).id), ['top', 'top', 'base', 'base', 'top']);
	assert.deepEqual([...recordValueOrigins(resolveReference({}, 'themes', 'studio', { catalogs })).values()].every((entry) => entry.id === 'studio' && entry.origin === 'host'), true);
});

test("a base theme's schemes stay the ones of its own catalog", () => {
	const document = {
		catalogs: {
			acme: { source: 'https://acme.example/c', themes: { brand: { name: 'Brand', colorScheme: 'ocean' } }, colorSchemes: { ocean: { name: 'Ocean', accent1: '#0000FF' } } },
			custom: { themes: { ours: { name: 'Ours', extends: 'acme:brand' } }, colorSchemes: { ocean: { name: 'Another ocean', accent1: '#FF0000' } } },
		},
		design: { theme: 'ours' }, slides: [{ title: 'T' }],
	};
	assert.equal(resolveDesignRecords(document, 0).colorScheme.accent1, '#0000FF');
});

test('a fonts scheme keeps its type for the fonts it was written for', () => {
	const custom = { fontSchemes: { base: { name: 'Base', heading: 'Lora', body: 'Lora', type: 'serif' }, top: { name: 'Top', extends: 'base', heading: 'Inter' } } };
	assert.deepEqual(resolveDesignRecords(deck(custom, { fontScheme: 'top' }), 0).fontSchemeFamilies, ['Lora', 'Lora']);
});

test('a chain that comes back, or is longer than eight, is an error, and nothing throws', () => {
	const loop = deck({ themes: { acme: { name: 'A', extends: 'b' }, b: { name: 'B', extends: 'acme' } } });
	assert.deepEqual(errors(loop), [['opf/extends-chain', '/catalogs/custom/themes/acme/extends'], ['opf/extends-chain', '/catalogs/custom/themes/b/extends']]);
	assert.deepEqual(errors(deck({ themes: { acme: { name: 'A', extends: 'acme' } } })), [['opf/extends-chain', '/catalogs/custom/themes/acme/extends']]);
	const chain = (length) => Object.fromEntries(Array.from({ length }, (_, at) => [`s${at}`, { name: `S${at}`, ...(at < length - 1 ? { extends: `s${at + 1}` } : { accent1: '#123456' }) }]));
	assert.deepEqual(errors(deck({ colorSchemes: chain(9) }, { colorScheme: 's0' })), []);
	assert.equal(resolveDesignRecords(deck({ colorSchemes: chain(9) }, { colorScheme: 's0' }), 0).colorScheme.accent1, '#123456');
	assert.deepEqual(errors(deck({ colorSchemes: chain(10) }, { colorScheme: 's0' })), [['opf/extends-chain', '/catalogs/custom/colorSchemes/s0/extends']]);
	for (const document of [loop, deck({ colorSchemes: chain(30) }, { colorScheme: 's0' })]) assert.ok(resolveDesignRecords(document, 0, { catalogs }).colorScheme.accent1);
});

test('a missing base is an unresolved reference, and the engine default fills the gaps', () => {
	const document = deck({ fontSchemes: { acme: { name: 'Acme', extends: 'aptoss', heading: 'Georgia' } } }, { fontScheme: 'acme' });
	const found = validate(document, { catalogs }).findings.filter((entry) => entry.ruleId === 'opf/unresolved-reference');
	assert.deepEqual(found.map((entry) => [entry.path, entry.suggestions?.[0]?.value]), [['/catalogs/custom/fontSchemes/acme/extends', 'aptos']]);
	const { fontScheme } = resolveDesignRecords(document, 0, { catalogs });
	assert.equal(fontScheme.heading, 'Georgia');
	assert.ok(fontScheme.body);
	const host = [{ source: 'https://acme.example/c', themes: { acme: { name: 'Acme', extends: 'gone' } } }];
	assert.deepEqual(validate({ design: { theme: 'acme' }, slides: [{ title: 'T' }] }, { catalogs: host }).findings.filter((entry) => entry.ruleId === 'opf/unresolved-reference').map((entry) => entry.path), ['/design/theme']);
});

test('fonts are required only where a scheme builds on nothing; layouts do not build on each other', () => {
	assert.ok(errors(deck({ fontSchemes: { acme: { name: 'Acme', heading: 'Georgia' } } }, {})).length);
	assert.ok(errors(deck({ layouts: { mine: { name: 'Mine', extends: 'hero' } } }, {})).length);
	for (const version of [0, 1.5, '2']) assert.ok(errors(deck({ colorSchemes: { acme: { name: 'Acme', version } } }, {})).length, String(version));
});

test('embed takes every record of the chain as written, and the deck then draws the same with no catalog', () => {
	const host = [{ source: 'https://acme.example/c', ...acme, themes: { ...acme.themes, studio: gallery.themes.studio }, colorSchemes: { ...acme.colorSchemes, studio: gallery.colorSchemes.studio }, fontSchemes: gallery.fontSchemes }];
	const document = { design: { theme: 'acme' }, slides: [{ title: 'T' }] }, { document: whole, added, unresolved } = embed(document, { catalogs: host });
	assert.deepEqual(unresolved, []);
	assert.deepEqual(added.filter(({ kind }) => kind !== 'fontSchemes').map(({ kind, id }) => `${kind}:${id}`).sort(), ['colorSchemes:acme', 'colorSchemes:studio', 'themes:acme', 'themes:studio']);
	assert.deepEqual(whole.catalogs.default.colorSchemes.acme, acme.colorSchemes.acme);
	const records = (value) => { const { theme, colorScheme, fontScheme } = value; return [theme, colorScheme, fontScheme].map(({ $schema, id, ...record }) => record); };
	assert.deepEqual(records(resolveDesignRecords(whole, 0)), records(resolveDesignRecords(document, 0, { catalogs: host })));
	assert.deepEqual(embed(whole).added, []);
});

test('copying slides and moving a record to custom keep the chain', () => {
	const source = { design: { theme: 'studio' }, slides: [{ title: 'T', design: { colorScheme: 'acme' } }], catalogs: { custom: { colorSchemes: { acme: { name: 'Acme', extends: 'base' }, base: { name: 'Base', accent1: '#111111' } } } } };
	const target = { slides: [{ title: 'Other' }], catalogs: { custom: { colorSchemes: { base: { name: 'Their base', accent1: '#222222' } } } } };
	const { document } = copySlides(source, target, [0]);
	assert.equal(resolveDesignRecords(document, 1).colorScheme.accent1, '#111111');
	const named = { design: { colorScheme: 'c:acme' }, slides: [{ title: 'T' }], catalogs: { c: { source: 'https://c.example/c', colorSchemes: { acme: { name: 'Acme', extends: 'base' }, base: { name: 'Base', accent1: '#333333' } } } } };
	const moved = moveToCustom(named, { kind: 'colorSchemes', reference: 'c:acme' });
	assert.equal(moved.document.catalogs.custom.colorSchemes.acme.extends, 'c:base');
	assert.equal(resolveDesignRecords(moved.document, 0).colorScheme.accent1, '#333333');
	assert.deepEqual(applyPatch(named, moved.patch), moved.document);
});

test('an update says which version the deck has and which one the catalog is at', () => {
	const host = (version) => [{ source: 'https://acme.example/c', colorSchemes: { acme: { name: 'Acme', version, accent1: `#00000${version}` } } }];
	const { document } = embed({ design: { colorScheme: 'acme' }, slides: [{ title: 'T' }] }, { catalogs: host(3) });
	assert.deepEqual(updateFromCatalog(document, host(3)).changes, []);
	const [change] = updateFromCatalog(document, host(4)).changes;
	assert.deepEqual([change.reference, change.embeddedVersion, change.currentVersion], ['acme', 3, 4]);
	assert.deepEqual(updateFromCatalog(document, host(2)).changes, [], 'an older catalog has no update');
});
