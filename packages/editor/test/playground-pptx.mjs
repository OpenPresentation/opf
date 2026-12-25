import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { fromPptx, toPptx } from '@openpresentation/opf-pptx';
import { embed, validate } from '@openpresentation/opf';
import { gallery as defaultCatalog } from '@openpresentation/gallery';
// RR-17: jszip is a test dependency of its own (opf-pptx 0.13 no longer installs it).
import JSZip from 'jszip';

const root = fileURLToPath(new URL('../artifacts/playground/', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
    const target = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    const relative = path.relative(root, target);
    if (relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403).end(); return; }
    const body = await readFile(target);
    res.writeHead(200, { 'Content-Type': types[path.extname(target)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ channel: process.platform === 'win32' && !process.env.CI ? 'msedge' : undefined });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const errors = [], networkWrites = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => { if (!['GET', 'HEAD'].includes(request.method())) networkWrites.push(request.url()); });
  const button = name => page.getByRole('button', { name, exact: true });
  // RR-98: PowerPoint is one item of the Export menu; the download is the converter's file.
  const exportPptx = async () => {
    const event = page.waitForEvent('download', { timeout: 120000 });
    await button('Export').click();
    await page.getByRole('menuitem', { name: /^PowerPoint/ }).click();
    return event;
  };
  const source = async () => {
    await button('Source').click();
    const presentation = JSON.parse(await page.locator('#json').inputValue());
    await button('Close source editor').click();
    return presentation;
  };
  const deck = {
    name: 'Local browser PowerPoint', design: { theme: 'studio', fontScheme: 'roboto' },
    slides: [{ id: 'decision', title: 'An editable decision', composition: { mode: 'row', weights: [2, 1] }, blocks: [
      { text: 'Keep the evidence editable.' },
      { table: { columns: ['Decision', 'Owner'], rows: [[{ value: 'Shared ownership', colSpan: 2, style: { fill: '#E9E3FF', align: 'center' } }, null], ['Review', 'Team']] } },
    ] }],
  };
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
  await page.locator('#preview svg').waitFor();
  await page.locator('.opf-export-trigger').waitFor();
  // FF-31: the default font scheme previews with faces fetched on demand from the page's own fonts/ directory (DD-07b: studio's
  // Figtree). Preview a draft in the default scheme while still online so its faces are loaded (and held by the document); everything
  // after runs offline, including the imported decks that name no font scheme.
  {
    await button('Source').click();
    await page.locator('#json').fill(JSON.stringify({ name: 'Default preload', slides: [{ id: 'default', title: 'Default preview', text: 'Loads Figtree.' }] }));
    await page.waitForFunction(() => [...document.fonts].some(face => face.family.replace(/"/g, '') === 'Figtree' && face.status === 'loaded') && document.fonts.status === 'loaded', undefined, { timeout: 60000 });
    await button('Close source editor').click();
  }
  await page.context().setOffline(true);
  // Responsive CSS hides the button text on small screens. Keep names and actions usable.
  for (const viewport of [{ width: 1280, height: 720 }, { width: 540, height: 960 }]) {
    await page.setViewportSize(viewport);
    // RR-25: on a phone the document's header buttons sit behind the More button.
    if (await page.locator('#more-actions').isVisible() && await page.locator('#more-actions').getAttribute('aria-expanded') !== 'true') await page.locator('#more-actions').click();
    for (const name of ['Import', 'Source', 'Save OPF', 'Export']) {
      assert.equal(await button(name).count(), 1, `${name} keeps its accessible name at ${viewport.width}px`);
      assert.equal(await button(name).isVisible(), true);
    }
    // CE-30: Copy OPF is a button, or, on a desktop width without room for it, the header's ⋯ menu lists it under the same name.
    const copyInMore = await page.evaluate(() => window.opfEditor.toolbar.menuItems().some((group) => group.items.some((item) => item.label === 'Copy OPF')));
    assert.ok(await button('Copy OPF').isVisible() || copyInMore, `Copy OPF is reachable at ${viewport.width}px`);
    await button('Source').click();
    assert.equal(await page.locator('#json').isVisible(), true);
    await button('Close source editor').click();
    await button('Import').click();
    assert.equal(await page.getByRole('tab', { name: 'File', exact: true }).isVisible(), true);
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await button('Source').click();
  await page.locator('#json').fill(JSON.stringify(deck));
  await page.waitForFunction(() => !document.querySelector('#apply-json').disabled && document.querySelector('#source-preview').textContent.includes('An editable decision'));
  await button('Apply changes').click();
  assert.deepEqual(await source(), deck);
  await page.locator('#preview [data-canvas-target][data-opf-path="slides.0.title"]').dblclick();
  await page.getByRole('textbox', { name: 'Edit title inline', exact: true }).fill('Edited before export');
  // Exporting commits the active canvas draft.
  const download = await exportPptx();
  assert.equal(await download.failure(), null);
  assert.equal(download.suggestedFilename(), 'Local-browser-PowerPoint.pptx');
  const bytes = await readFile(await download.path());
  assert.ok(bytes.length > 1000);
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file('ppt/slides/slide1.xml').async('string');
  assert.match(xml, /Edited before export/);
  assert.match(xml, /<a:tbl>/); // Actual native table, not a slide screenshot.
  assert.match(xml, /gridSpan="2"/);
  const expectedImport = await fromPptx(bytes);
  assert.equal(validate(expectedImport, { only: ["format"] }).valid, true);
  assert.match(await page.locator('.opf-export-status').innerText(), /^Local-browser-PowerPoint\.pptx\s[\s\S]*1 slide · \d+ KB/, 'the status card reports the file');
  const edited = await source();
  assert.equal(edited.slides[0].title, 'Edited before export');
  await button('Undo').click();
  assert.deepEqual(await source(), deck);
  await button('Redo').click();
  assert.deepEqual(await source(), edited);
  await button('Import').click();
  await page.getByRole('tab', { name: 'File', exact: true }).click();
  await page.locator('#opf-file').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: bytes });
  await page.getByLabel('Import as', { exact: true }).selectOption('replace');
  await page.waitForFunction(() => !document.querySelector('#import-apply').disabled || document.querySelector('#import-error').textContent);
  assert.equal(await page.locator('#import-error').innerText(), '');
  assert.equal(await page.locator('#import-conversion').isVisible(), true);
  assert.match(await page.locator('#import-preview').innerText(), /Edited before export/);
  await page.locator('#import-apply').click();
  const imported = await source();
  assert.deepEqual(imported, expectedImport);
  await button('Undo').click();
  assert.deepEqual(await source(), edited);
  await button('Redo').click();
  assert.deepEqual(await source(), imported);
  const opfEvent = page.waitForEvent('download');
  await button('Save OPF').click();
  // FA-23: the saved file embeds every catalog record it uses, so it renders the same where no catalog is registered.
  const saved = JSON.parse(await readFile(await (await opfEvent).path(), 'utf8'));
  assert.deepEqual(saved, embed(imported, { catalogs: [defaultCatalog] }).document);
  assert.deepEqual(validate(saved, { only: ['opf/unresolved-reference'] }).findings, [], 'the saved file resolves with no catalog registered');

  // Failed conversion cannot replace the current document or leave Apply enabled.
  await button('Import').click();
  await page.getByRole('tab', { name: 'File', exact: true }).click();
  await page.locator('#opf-file').setInputFiles({ name: 'broken.pptx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a zip archive') });
  await page.waitForFunction(() => !!document.querySelector('#import-error').textContent);
  assert.equal(await page.locator('#import-apply').isDisabled(), true);
  await button('Close import dialog').click();
  assert.deepEqual(await source(), imported);

  // A valid PNG with a large ancillary text chunk compresses inside PPTX but
  // expands beyond 20 MB when represented as embedded OPF base64. Its pixels
  // remain a tiny image; this catches accidental reuse of the paste-size cap.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB3sAAAAASUVORK5CYII=', 'base64');
  const ancillary = Buffer.concat([Buffer.from('tEXtComment\0'), Buffer.alloc(16 * 1024 * 1024, 65)]);
  let crc = 0xffffffff;
  for (const byte of ancillary) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(ancillary.length - 4); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  const image = Buffer.concat([png.subarray(0, -12), length, ancillary, checksum, png.subarray(-12)]);
  const imageDeck = { name: 'Expanded image import', slides: [{ title: 'Large embedded image', image: { src: 'data:image/png;base64,' + image.toString('base64') } }] };
  const imagePptx = await toPptx(imageDeck);
  assert.ok(imagePptx.length < 20 * 1024 * 1024);
  const imageOpf = await fromPptx(imagePptx);
  assert.ok(Buffer.byteLength(JSON.stringify(imageOpf)) > 20 * 1024 * 1024);
  await button('Import').click();
  await page.getByRole('tab', { name: 'File', exact: true }).click();
  await page.locator('#opf-file').setInputFiles({ name: 'image-heavy.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: Buffer.from(imagePptx) });
  await page.getByLabel('Import as', { exact: true }).selectOption('replace');
  await page.waitForFunction(() => !document.querySelector('#import-apply').disabled || document.querySelector('#import-error').textContent, undefined, { timeout: 60000 });
  assert.equal(await page.locator('#import-error').innerText(), '');
  // Opening a document of over 20 MB takes about 10 s here and three times that on a slow macOS runner; the click waits for it.
  await page.locator('#import-apply').click({ timeout: 90000 });
  assert.deepEqual(await source(), imageOpf);
  await button('Undo').click();
  assert.deepEqual(await source(), imported);
  // Shared quote geometry must keep displayed punctuation separate from source
  // editing, and one-page pagination must commit its readability policy.
  const quoteDeck={design:{fontScheme:'roboto'},slides:[{title:'Quote integration',quote:{text:'Original body',attribution:'Reviewer',source:'Recorded interview'}}]};
  await button('Source').click();
  await page.locator('#json').fill(JSON.stringify(quoteDeck));
  await page.waitForFunction(()=>!document.querySelector('#apply-json').disabled && document.querySelector('#source-preview').textContent.includes('Quote integration'));
  await button('Apply changes').click();
  await page.locator('#preview [data-canvas-target][data-opf-path="slides.0.quote.text"]').dblclick();
  const quoteInput=page.getByRole('textbox',{name:'Edit text inline',exact:true});
  assert.equal(await quoteInput.inputValue(),'Original body','Generated quotation marks must not enter the editable source');
  await quoteInput.fill('Edited quote body');
  await quoteInput.press('Control+Enter');
  const editedQuote=await source();
  assert.equal(editedQuote.slides[0].quote.text,'Edited quote body');
  await button('Undo').click(); assert.deepEqual(await source(),quoteDeck);
  await button('Redo').click(); assert.deepEqual(await source(),editedQuote);
  await page.getByRole('tab',{name:'Design',exact:true}).click();
  await page.locator('#paginate').click();
  const paginatedQuote=await source();
  assert.equal(paginatedQuote.slides.length,1);
  assert.equal(paginatedQuote.slides[0].composition.minFontSizePx,24);
  assert.equal(await page.locator('#preview g[data-opf-path="slides.0.quote"] > text').getAttribute('font-size'),'24');
  await page.locator('#paginate').click();
  await button('Undo').click(); assert.deepEqual(await source(),editedQuote,'Repeating pagination must not add a history entry');
  await button('Redo').click(); assert.deepEqual(await source(),paginatedQuote);
  const quoteDownload=await exportPptx();
  assert.equal(await quoteDownload.failure(),null);
  const quoteBytes=await readFile(await quoteDownload.path());
  const quoteImport=await fromPptx(quoteBytes);
  assert.equal(validate(quoteImport, { only: ["format"] }).valid,true);
  assert.equal(quoteImport.slides.length,1);
  // Before opf-pptx#90 these native lines imported as plain strings. Since then it
  // keeps current native run formatting, so a styled line is a schema-valid TextRun[].
  // Both shapes are valid OPF text; the contract here is the exact visible text and
  // block order, so project each value to its concatenated run text.
  const visible=text=>Array.isArray(text)?text.map(run=>typeof run==='string'?run:run.text).join(''):text;
  const quoteSlide=quoteImport.slides[0];
  if(quoteSlide.quote!==undefined){
    // opf-pptx with content topology (spec-gap P1) returns the root quote payload as slides.0.quote.
    const restored=quoteSlide.quote;
    assert.deepEqual([visible(restored.text),restored.attribution,restored.source],['Edited quote body','Reviewer','Recorded interview']);
  } else if(quoteSlide.blocks[0].type==='quote'){
    // opf-pptx 0.11.4 and later (FF-57) tag each native quote line, so an unchanged export
    // re-imports as the quote payload with its attribution and source kept apart.
    assert.equal(quoteImport.slides[0].blocks.length,1);
    const restored=quoteImport.slides[0].blocks[0].quote;
    assert.deepEqual([visible(restored.text),restored.attribution,restored.source],['Edited quote body','Reviewer','Recorded interview']);
  } else {
    // Earlier opf-pptx releases imported the native lines as text blocks.
    assert.deepEqual(quoteImport.slides[0].blocks.map(block=>visible(block.text)),['\u201cEdited quote body\u201d','Reviewer \u2013 Recorded interview']);
  }
  // The font scheme and pagination policy are not part of the quote provenance. Keep this boundary explicit in evidence.
  assert.ok(quoteSlide.quote===undefined||quoteSlide.blocks===undefined,'The quote is one payload: the root field or one block, never both');
  const quoteXml=await (await JSZip.loadAsync(quoteBytes)).file('ppt/slides/slide1.xml').async('string');
  assert.match(quoteXml,/Reviewer \u2013 Recorded interview/);
  assert.match(quoteXml,/sz="1800"/,'Native source text uses the accepted 24px/18pt size');
  await button('Import').click();
  await page.getByRole('tab',{name:'File',exact:true}).click();
  await page.locator('#opf-file').setInputFiles({name:'quote.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:Buffer.from(quoteBytes)});
  await page.getByLabel('Import as',{exact:true}).selectOption('replace');
  await page.waitForFunction(()=>!document.querySelector('#import-apply').disabled || document.querySelector('#import-error').textContent);
  assert.equal(await page.locator('#import-error').innerText(),'');
  await page.locator('#import-apply').click();
  assert.deepEqual(await source(),quoteImport);
  await button('Undo').click(); assert.deepEqual(await source(),paginatedQuote);
  assert.deepEqual(errors, []);
  assert.deepEqual(networkWrites, []);
  await mkdir(new URL('../artifacts/browser-evidence/', import.meta.url), { recursive: true });
  await writeFile(new URL('../artifacts/browser-evidence/export.pptx', import.meta.url), bytes);
  await page.screenshot({ path: fileURLToPath(new URL('../artifacts/browser-evidence/editor.png', import.meta.url)), fullPage: true });
  console.log(JSON.stringify({ passed: true, browser: browser.version(), offlineAfterLoad: true, pptxBytes: bytes.length, nativeTable: true, mergedCells: true, exportCommitsDraft: true, importUndoRedo: true, expandedImageImport: true, quoteSourceEditingUndo: true, onePageReadabilityUndo: true, quoteTextReimportUndo: true, quoteSemanticsRestored: false, malformedInputPreservesDocument: true, networkWrites: networkWrites.length }, null, 2));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
