// Opening a deck of many slides on a page that starts with one face and loads the rest on demand (`splitStartupFaces`, as `loadPreviewFonts`
// does). The editor measures each slide about once, not once before and once after the faces arrive. Counted, so no machine decides.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import { bundleWorkspace, startWorkspacePage } from './support/workspace-page.mjs';

const origin = 'http://localhost:9999', SLIDES = 40, bytes = new Map();
const faces = (await loadFonts({ pack: 'office' })).registry.embeddedFonts.map(({ family, weight, italic, dataUrl }) => {
  const data = Buffer.from(dataUrl.split(',')[1], 'base64'), sha256 = createHash('sha256').update(data).digest('hex');
  bytes.set(`/host/${sha256}`, data);
  return { family, weight, italic: Boolean(italic), url: `${origin}/host/${sha256}`, sha256 };
});
const app = await startWorkspacePage();
const { page, errors } = app;
try {
  await page.route(`${origin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><div id="host" style="width:1200px;height:800px"></div>' });
    const body = bytes.get(pathname) ?? await readFile(new URL(`../../render/${pathname.slice('/lazy/'.length)}`, import.meta.url));
    return route.fulfill({ body });
  });
  await page.goto(`${origin}/`);
  await page.addScriptTag({ content: await bundleWorkspace({ extraEntry: "import { splitStartupFaces } from '@openpresentation/opf-render/fonts-browser'; window.splitStartupFaces = splitStartupFaces;" }) });
  const found = await page.evaluate(async ({ faces: all, count, base }) => {
    const { startup, rest } = window.splitStartupFaces(all);
    const fonts = await window.opfWs.loadFonts({ faces: startup, extraLazyFonts: rest, substitutionPolicy: 'visual', fallbackFamily: 'Roboto', lazyFontsBaseUrl: `${base}/lazy/` });
    const deck = { name: 'Long', language: 'en-US', slides: Array.from({ length: count }, (_, index) => ({ id: `s${index}`, title: `Region ${index + 1}`, blocks: [{ id: `l${index}`, list: [`Revenue of region ${index + 1}`, '**Costs** held'] }, { id: `t${index}`, text: 'Growth was steady.' }] })) };
    const editor = window.opfWs.createOpfEditor(document.getElementById('host'), { fonts, catalogs: [window.opfWs.gallery], document: deck, layout: 'studio' });
    await editor.ready;
    const { slides, metricSlides, designs } = fonts.analysisStats;
    const result = { designs, measured: slides + metricSlides, pending: fonts.pending(editor.session.presentation, { catalogs: [window.opfWs.gallery] }), drawn: document.querySelector('[data-opf-slot="canvas"] svg')?.textContent.includes('Region 1') };
    editor.destroy();
    return result;
  }, { faces, count: SLIDES, base: origin });
  assert.equal(found.drawn, true, 'the first slide is drawn');
  assert.deepEqual(found.pending, [], 'every face of the deck is loaded');
  assert.ok(found.measured < 1.75 * SLIDES, `each slide is measured about once: ${found.measured} for ${SLIDES} slides`);
  assert.ok(found.designs <= SLIDES, `each slide's design is resolved once: ${found.designs} for ${SLIDES} slides`);
  assert.deepEqual(errors, []);
  console.log(`long-deck-fonts-browser: ok (${found.measured} slides measured for ${SLIDES})`);
} finally {
  await app.close();
}
