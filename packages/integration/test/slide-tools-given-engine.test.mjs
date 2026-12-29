// Marp, Slidev and reveal.js decks written and read by the browser build of `@openpresentation/opf`, with the renderer given as a module.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import * as render from '@openpresentation/opf-render';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import { convert, open } from '../../javascript/dist/browser.js';

const catalogs = [gallery];
const deck = { name: 'Harbor', slides: [{ title: 'Ships', list: ['One', 'Two'] }] };

test('the browser build writes and opens the decks of the slide tools', async () => {
	const fonts = await loadFonts({ pack: 'office', presentation: deck, renderOptions: { catalogs } });
	for (const format of ['marp', 'slidev', 'reveal']) {
		const { files } = await convert(deck, { format, engines: { render }, fonts, catalogs });
		assert.match(files[0].name, new RegExp(`^Harbor\\.${format}\\.(md|html)$`));
		assert.ok(files.length > 1, 'the fonts stand beside the deck');
		const back = await open(files[0].bytes, { from: format, catalogs });
		assert.deepEqual(back.slides, deck.slides);
	}
	await assert.rejects(open(new TextEncoder().encode('x'), { from: 'keynote', catalogs }), /pptx, odp, marp, slidev, reveal/);
});
