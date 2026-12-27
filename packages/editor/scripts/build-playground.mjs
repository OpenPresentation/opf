import { build } from 'esbuild';
import { mkdir, readdir, readFile, stat, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as renderFonts from '@openpresentation/opf-render/fonts-node';
const require = createRequire(import.meta.url);

const root = new URL('../', import.meta.url);
// OPF_PLAYGROUND_OUT builds somewhere else (the tests build a second copy); OPF_PLAYGROUND_SPLIT_FONTS=1 (or --split-fonts) starts the page
// with Roboto Regular only and serves the other eager faces as separate hash-pinned files listed in base-fonts.json (FF-41).
const output = process.env.OPF_PLAYGROUND_OUT ? pathToFileURL(path.resolve(process.env.OPF_PLAYGROUND_OUT) + path.sep) : new URL('artifacts/playground/', root);
const splitFonts = process.env.OPF_PLAYGROUND_SPLIT_FONTS === '1' || process.argv.includes('--split-fonts');
await mkdir(output, { recursive: true });
await build({
  entryPoints: [fileURLToPath(new URL('examples/playground.js', root))],
  outfile: fileURLToPath(new URL('playground.js', output)),
  bundle: true, platform: 'browser', format: 'esm', minify: true,
});
// RR-98: the source pane harness, a second small page next to the playground.
await build({
  entryPoints: [fileURLToPath(new URL('examples/source-pane.js', root))],
  outfile: fileURLToPath(new URL('source-pane.js', output)),
  bundle: true, platform: 'browser', format: 'esm', minify: true,
});
// The source pane's worker (the text checks off the main thread), bundled as its own script next to the page: the harness starts it with
// `new Worker('./source-worker.js', { type: 'module' })`. A host does the same with `@openpresentation/opf-editor/source-worker`.
await build({
  entryPoints: [fileURLToPath(new URL('src/source-worker.js', root))],
  outfile: fileURLToPath(new URL('source-worker.js', output)),
  bundle: true, platform: 'browser', format: 'esm', minify: true,
});
// RR-99: the layout editor harness, another small page next to the playground.
await build({
  entryPoints: [fileURLToPath(new URL('examples/layout-editor.js', root))],
  outfile: fileURLToPath(new URL('layout-editor.js', output)),
  bundle: true, platform: 'browser', format: 'esm', minify: true,
});
// CE-20: the Studio harness, another page next to the playground (`createOpfEditor(el, { layout: "studio" })`).
await build({
  entryPoints: [fileURLToPath(new URL('examples/studio.js', root))],
  outfile: fileURLToPath(new URL('studio.js', output)),
  bundle: true, platform: 'browser', format: 'esm', minify: true,
});
// The renderer's fonts handle for the Office pack: its registry's eager faces are the page's startup faces, its registry lists the vendored ones.
const officeFonts = await renderFonts.loadFonts({ pack: 'office' });
const isStartup = face => face.family === 'Roboto' && face.weight === 400 && !face.italic;
if (splitFonts) {
  const base = [];
  for (const face of officeFonts.registry.embeddedFonts.filter(face => !isStartup(face))) {
    const bytes = Buffer.from(face.dataUrl.split(',')[1], 'base64'), sha256 = createHash('sha256').update(bytes).digest('hex');
    const file = `${face.family.replace(/[^a-z0-9]+/gi, '-')}-${face.weight}-${face.italic ? 'italic' : 'normal'}-${sha256.slice(0, 12)}.ttf`;
    await writeFile(new URL(file, output), bytes);
    base.push({ family: face.family, weight: face.weight, italic: Boolean(face.italic), license: face.license, file, sha256 });
  }
  await writeFile(new URL('base-fonts.json', output), JSON.stringify(base));
} else await writeFile(new URL('base-fonts.json', output), '[]');
await writeFile(new URL('fonts.json', output), JSON.stringify(splitFonts ? officeFonts.registry.embeddedFonts.filter(isStartup) : officeFonts.registry.embeddedFonts));
// FF-31: the vendored preview faces (Intos for the Aptos scheme, the open families) are not in fonts.json. They are served next to
// the page at their package-relative paths (fonts/intos/..., fonts/<family>/...) and fetched on demand, only for the font
// families a document resolves, hash-verified by the renderer (fonts.ensure). Never a font CDN.
let lazyFaces = 0;
const lazyFonts = officeFonts.registry.lazyFonts;
if (lazyFonts.length) {
  const renderRoot = path.dirname(require.resolve('@openpresentation/opf-render/package.json'));
  for (const directory of new Set(lazyFonts.map(face => path.posix.dirname(face.file)))) {
    for (const name of (await readdir(path.join(renderRoot, directory))).sort()) {
      const target = new URL(`${directory}/${name}`, output);
      await mkdir(new URL('./', target), { recursive: true });
      await copyFile(path.join(renderRoot, directory, name), target);
    }
  }
  for (const face of lazyFonts) {
    if (createHash('sha256').update(await readFile(new URL(face.file, output))).digest('hex') !== face.sha256) throw new Error(`${face.file} differs from the reviewed font manifest.`);
    lazyFaces++;
  }
}
// FF-19: the pinned script faces (OFL Noto) are served next to the page and fetched lazily, only for the scripts a
// document draws, hash-verified by the renderer. Never a font CDN.
let scriptFaces = 0;
{
  for (const pkg of renderFonts.scriptFontPackages('all')) {
    let directory;
    try { directory = path.dirname(require.resolve(`${pkg.name}/package.json`)); }
    catch { throw new Error(`Install ${pkg.name}@${pkg.version} to build the playground with script fonts.`); }
    for (const face of pkg.faces) {
      const bytes = await readFile(path.join(directory, face.file));
      if (createHash('sha256').update(bytes).digest('hex') !== face.sha256) throw new Error(`${pkg.name}/${face.file} differs from the reviewed font manifest.`);
      const target = new URL(`script-fonts/${pkg.name.split('/').pop()}/${face.file}`, output);
      await mkdir(new URL('./', target), { recursive: true });
      await writeFile(target, bytes);
      scriptFaces++;
    }
  }
}
// RR-65, RR-64 (opf-editor#141): harfbuzzjs's two WASM modules, served next to the page. The browser fonts handle takes them as
// `subsetWasm` (SVG downloads embed each face cut to the slide's glyphs instead of whole) and `shapeWasm` (outlined text is shaped by
// HarfBuzz). They are the copies the installed renderer depends on (harfbuzzjs, MIT), so the page runs the version the renderer was tested with.
const renderRequire = createRequire(require.resolve('@openpresentation/opf-render/package.json'));
for (const name of ['harfbuzz-subset.wasm', 'harfbuzz.wasm']) await copyFile(renderRequire.resolve(`harfbuzzjs/dist/${name}`), new URL(name, output));
// RR-63: the gallery's icon files the page registers (examples/playground-catalogs.js), served next to it in opf-icons/. Only the set-level
// files: each set's index, whole set and search keywords (a handful of files, not one per icon); fetchIcons reads the whole set when a
// per-icon file is not served.
const iconFiles = path.join(path.dirname(require.resolve('@openpresentation/gallery/package.json')), 'dist', 'icons');
const { GALLERY_ICON_SETS } = await import('@openpresentation/gallery/icon-sets');
await mkdir(new URL('opf-icons/', output), { recursive: true });
for (const id of GALLERY_ICON_SETS) for (const name of [`${id}.json`, `${id}.icons.json`, `${id}.keywords.json`]) await copyFile(path.join(iconFiles, name), new URL(`opf-icons/${name}`, output));
for (const [source, destination] of [['playground.html', 'index.html'], ['playground.css', 'playground.css'], ['galleries.json', 'galleries.json']]) {
  await copyFile(new URL('examples/' + source, root), new URL(destination, output));
}
// RR-98: the same styles.css the package ships (tokens, then src/styles/*.css); the page links it before its own harness layout.
// In a source checkout it is built from src/styles; the packed-install check runs this script beside an installed copy, where
// `dist` is the published package and already holds styles.css.
const stylesSource = new URL('src/styles/', root);
const sourceCheckout = await stat(stylesSource).then(entry => entry.isDirectory(), () => false);
await writeFile(new URL('styles.css', output), sourceCheckout ? (await (await import('./build-styles.mjs')).buildStyles(stylesSource)).css : await readFile(new URL('dist/styles.css', root)));
// RR-98: the source pane harness page (it links the same styles.css).
await copyFile(new URL('examples/source-pane.html', root), new URL('source-pane.html', output));
await copyFile(new URL('examples/layout-editor.html', root), new URL('layout-editor.html', output));
await copyFile(new URL('examples/studio.html', root), new URL('studio.html', output));
console.log(`Browser editor built in ${fileURLToPath(output)} (${splitFonts ? 'eager faces split: Roboto Regular at start, the rest on demand; ' : ''}${scriptFaces} lazy script faces, ${lazyFaces} lazy preview faces)`);
