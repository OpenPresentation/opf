// A PowerPoint template opened and saved by the browser build of `@openpresentation/opf`, with opf-pptx given as a module.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import * as pptx from '@openpresentation/opf-pptx';
import { convert, open } from '../../javascript/dist/browser.js';

const catalogs = [gallery];
const deck = { name: 'Harbor', slides: [{ title: 'Ships', list: ['One', 'Two'] }] };
const template = await pptx.toPotx(deck, { catalogs, slides: 'keep' });

test('the browser build starts a deck from a template by its content', async () => {
	const started = await open(template, { engines: { pptx }, catalogs });
	assert.equal(started.slides.length, 1);
	assert.notEqual(started.slides[0].title, 'Ships');
	const kept = await open(template, { from: 'pptx', templateSlides: 'keep', engines: { pptx }, catalogs });
	assert.equal(kept.slides[0].title, 'Ships');
	const { files } = await convert(template, { format: 'json', engines: { pptx }, catalogs });
	assert.match(files[0].name, /\.json$/);
});

test('an opf-pptx without templates is named', async () => {
	const { fromPotx: _fromPotx, ...older } = pptx;
	await assert.rejects(open(template, { engines: { pptx: older }, catalogs }), { code: 'peer-too-old', message: /does not provide fromPotx, which PowerPoint templates need/ });
});
