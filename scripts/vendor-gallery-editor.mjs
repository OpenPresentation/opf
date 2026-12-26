import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, copyFile, rm, realpath, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { consumerPackages, consumerToolchain, existsAtRef, fileAtRef, installConsumer, isVersion, parsePins, pinOverrides, registryManifest, resolveRef } from './registry-consumer.mjs';
import { registryPlan } from './registry-plan.mjs';
import { galleryEditorWasmManifest } from './gallery-editor-wasm.mjs';
import { galleryScriptFontManifestForExample } from './gallery-script-fonts.mjs';
import { galleryLazyFontManifestForExample } from './gallery-lazy-fonts.mjs';
import { linkedLocalAssets, packageAssetSources, versionLinkedAssets, verifyLinkedAssets } from './gallery-editor-assets.mjs';
import { rewriteEditorExampleImports } from './gallery-editor-imports.mjs';
import { exampleUsesBaseFonts, splitBaseFonts, verifyBaseFonts } from './gallery-base-fonts.mjs';

// MR-56: vendors the editor bundle (public/opf-editor) and the schema reference (data/opf-spec.json) into a pptx.gallery checkout from the
// published packages, with no release plan and no sibling checkout but the site.
//   pnpm vendor:gallery-editor --version X.Y.Z [--ref vX.Y.Z] [--site <pptx-gallery checkout>] [--pin <package>=<X.Y.Z> ...]
// The libraries are the published set `--version` names: registryPlan({ tag: 'X.Y.Z' }) (registry-plan.mjs) asks npm for each of the six
// packages at that exact version (all share one version; `--pin` overrides one, for a set that is published but not shared), and they are
// installed into a clean npm consumer (registry-consumer.mjs). The editor example is packages/editor/examples of THIS repository at `--ref`
// (the release tag `vX.Y.Z` for a release; default HEAD). `--site` is the pptx.gallery checkout (default: the sibling ../pptx-gallery); its
// own snippet builders make gallery.json. bump-site.mjs's pptx-gallery leg runs this script (bump-sites.yml).
const root = fileURLToPath(new URL('../', import.meta.url));
const argv = process.argv.slice(2);
const option = (flag) => {
  const at = argv.indexOf(flag);
  if (at === -1) return undefined;
  if (argv[at + 1] === undefined || argv[at + 1].startsWith('--')) throw new Error(`${flag} needs a value`);
  return argv[at + 1];
};
const allOptions = (flag) => argv.flatMap((arg, at) => (arg === flag ? [argv[at + 1]] : []));
const version = option('--version');
if (!isVersion(version)) throw new Error('usage: vendor-gallery-editor.mjs --version X.Y.Z [--ref <git ref>] [--pin <package>=<X.Y.Z>] [--site <dir>]');
const pins = parsePins(allOptions('--pin'));
const site = path.resolve(option('--site') ?? path.join(root, '../pptx-gallery'));
const ref = resolveRef(option('--ref') ?? 'HEAD', { cwd: root });
// The renderer's optional peers (converters, font packages) are read from the published renderer of this set, not from a checkout.
const rendererName = '@openpresentation/opf-render';
const plan = registryPlan({ tag: version, overrides: pinOverrides(pins), refs: false });
const packages = consumerPackages(plan);
const rendererPackage = registryManifest(rendererName, packages.find((item) => item.name === rendererName).version);
const consumerDirectory = path.join(root, 'artifacts/npm/gallery-editor-consumer');
await installConsumer({ directory: consumerDirectory, packages, rendererPackage, cache: path.join(root, 'artifacts/npm/cache') });
const registry = await consumerToolchain(consumerDirectory);
const { build } = registry.esbuild;
const out = path.join(root, 'artifacts/registry-gallery-editor');
const source = path.join(out, 'source');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const exampleSources = {};
const contained = (parent, child) => {
  const relative = path.relative(parent, child);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
};
await mkdir(out, { recursive: true });
const actualRoot = await realpath(root), actualOut = await realpath(out);
if (!contained(actualRoot, actualOut)) throw new Error('Gallery output must stay inside the workspace');
await mkdir(source, { recursive: true });
const actualSource = await realpath(source);
if (!contained(actualOut, actualSource)) throw new Error('Gallery staging must stay inside the output directory');
// base-font-gate.js (FF-41) exists only at editor examples that load base-fonts.json; an older pinned example has none.
const optionalExampleFiles = new Set(['base-font-gate.js']);
// The example files are the playground's page, styles and gallery data plus every example module the playground imports,
// followed transitively, so a new control module in an editor release is staged without editing this list.
const exampleQueue = ['playground.js', 'playground.html', 'playground.css', 'galleries.json', 'base-font-gate.js'];
const exampleSeen = new Set(exampleQueue);
for (let index = 0; index < exampleQueue.length; index += 1) {
  const file = exampleQueue[index];
  const example = `packages/editor/examples/${file}`;
  if (optionalExampleFiles.has(file) && !existsAtRef(ref, example, { cwd: root })) continue;
  const text = fileAtRef(ref, example, { cwd: root });
  const result = { stdout: text };
  if (file.endsWith('.js')) for (const match of result.stdout.matchAll(/(?:from|import\()\s*['"]\.\/([A-Za-z0-9_-]+\.js)['"]/g)) {
    if (!exampleSeen.has(match[1])) { exampleSeen.add(match[1]); exampleQueue.push(match[1]); }
  }
  exampleSources[file] = sha256(result.stdout);
  const content = file.endsWith('.js') ? rewriteEditorExampleImports(result.stdout) : result.stdout;
  await writeFile(path.join(source, file), content);
}
const bundle = await build({
  entryPoints: [path.join(source, 'playground.js')], outfile: path.join(out, 'playground.js'),
  bundle: true, platform: 'browser', format: 'esm', minify: true, metafile: true, legalComments: 'linked',
  plugins: [registry.plugin(true)],
});
// Keep every bundled license in a linked file; normalize only license text,
// never JavaScript or whitespace inside runtime string literals.
const licensePath = path.join(out, 'playground.js.LEGAL.txt');
const licenses = [(await readFile(licensePath, 'utf8')).replace(/[\t ]+$/gm, '')];
const supplements = JSON.parse(await readFile(path.join(root, 'scripts/bundled-license-supplements.json'), 'utf8'));
const ownLicense = await readFile(path.join(root, 'LICENSE'), 'utf8');
const mitTerms = ownLicense.slice(ownLicense.indexOf('Permission is hereby granted'));
if (!mitTerms.startsWith('Permission is hereby granted')) throw new Error('MIT license template is unavailable');
const packageDirectories = new Set();
for (const input of Object.keys(bundle.metafile.inputs)) {
  if (!input.replaceAll('\\', '/').includes('/node_modules/')) continue;
  let directory = path.dirname(path.resolve(input));
  while (directory !== path.dirname(directory)) {
    try {
      const pkg = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
      if (pkg.name || path.basename(directory) === 'pptxgenjs') {
        packageDirectories.add(directory);
        break;
      }
      directory = path.dirname(directory);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      directory = path.dirname(directory);
    }
  }
}
for (const directory of [...packageDirectories].sort()) {
  const pkg = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
  const files = (await readdir(directory)).filter(name => /^(license|copying)(\..*)?$/i.test(name)).sort();
  if (!files.length) {
    const key = `${pkg.name}@${pkg.version}`, supplement = supplements[key];
    if (supplement) {
      if (sha256(supplement.text) !== supplement.sha256) throw new Error(`License supplement hash mismatch: ${key}`);
      licenses.push(`${key} — ${supplement.source}\n\n${supplement.text}`);
    } else {
      const readme = (await readdir(directory)).find(name => /^readme(?:\.[a-z]+)?$/i.test(name));
      const text = readme ? await readFile(path.join(directory, readme), 'utf8') : '';
      const declaration = text.match(/^##? License\s*\r?\n([\s\S]*)$/im)?.[1];
      if (pkg.license !== 'MIT' || !/^\s*\(?MIT\)?(?:\s|$)/.test(declaration ?? '')) throw new Error(`Bundled package has no recognized license notice: ${key}`);
      const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name;
      licenses.push(`${key} — published ${readme} and package.json license declaration: MIT${author ? '\nPackage author: ' + author : ''}\n\n${declaration}${declaration.includes('Permission is hereby granted') ? '' : '\n\nMIT terms:\n' + mitTerms}`);
    }
  }
  for (const file of files) {
    licenses.push(`${pkg.name ?? path.basename(directory)}${pkg.version ? '@' + pkg.version : ''} — ${file}\n\n${(await readFile(path.join(directory, file), 'utf8')).replace(/[\t ]+$/gm, '')}`);
  }
}
await writeFile(licensePath, (licenses.join('\n\n') + '\n').replace(/\r\n?/g, '\n'));
for (const file of Object.keys(bundle.metafile.inputs)) {
  if (/opf-(editor|render|pptx)\/(src|dist)\//.test(file) && !file.includes('node_modules/')) {
    throw new Error(`Unpublished library leaked into gallery bundle: ${file}`);
  }
}
const { loadFonts } = await registry.import('@openpresentation/opf-render/fonts-node');
// FF-41: an example that loads base-fonts.json starts with Roboto Regular and loads the other eager faces on demand from separate
// hash-named files; an older example keeps every eager face in fonts.json. The eager faces are the registry's (the 33 npm faces); the
// handle's own list also holds the vendored faces, which the editor loads from lazy-fonts.json.
const eagerFonts = (await loadFonts({ pack: 'office' })).registry.embeddedFonts;
const baseFonts = exampleUsesBaseFonts(await readFile(path.join(source, 'playground.js'), 'utf8')) ? splitBaseFonts(eagerFonts) : undefined;
if (baseFonts) {
  for (const { file, bytes } of baseFonts.files) await writeFile(path.join(out, file), bytes);
  verifyBaseFonts(baseFonts.base, file => baseFonts.files.find(item => item.file === file).bytes);
  await writeFile(path.join(out, 'base-fonts.json'), JSON.stringify(baseFonts.base));
}
await writeFile(path.join(out, 'fonts.json'), JSON.stringify(baseFonts ? baseFonts.startup : eagerFonts));
// FF-19 script fonts: when the pinned editor example fetches faces from ./script-fonts/, ship the hash-pinned manifest
// (the build fails if the pinned renderer has no script pack). The faces themselves are binaries: the gallery build copies them from
// the pinned npm packages into an untracked path, verifying every hash (see gallery-script-fonts.mjs).
const scriptFontManifest = galleryScriptFontManifestForExample(await registry.import('@openpresentation/opf-render/fonts-node'), await readFile(path.join(source, 'playground.js'), 'utf8'));
if (scriptFontManifest) await writeFile(path.join(out, 'script-fonts.json'), JSON.stringify(scriptFontManifest, null, 2) + '\n');
else await rm(path.join(out, 'script-fonts.json'), { force: true });
// FF-31 vendored faces (Intos for the Aptos scheme, the open families): when the pinned editor example sets lazyFontsBaseUrl, ship
// the hash-pinned manifest only. The faces are binaries the gallery build copies from the pinned renderer package's fonts/ directory
// into an untracked path, verifying every hash (see gallery-lazy-fonts.mjs); fonts.json stays the renderer's eager faces.
const rendererVersion = registry.packages.find(item => item.name === '@openpresentation/opf-render')?.version;
const wasmManifest = galleryEditorWasmManifest({consumer: registry.consumer, rendererVersion});
await writeFile(path.join(out, 'wasm.json'), JSON.stringify(wasmManifest, null, 2) + '\n');
const lazyFontManifest = galleryLazyFontManifestForExample(await registry.import('@openpresentation/opf-render/fonts-node'), rendererVersion, await readFile(path.join(source, 'playground.js'), 'utf8'));
if (lazyFontManifest) await writeFile(path.join(out, 'lazy-fonts.json'), `${JSON.stringify(lazyFontManifest, null, 2)}\n`);
else await rm(path.join(out, 'lazy-fonts.json'), { force: true });
await copyFile(path.join(source, 'playground.css'), path.join(out, 'playground.css'));
await copyFile(path.join(source, 'galleries.json'), path.join(out, 'galleries.json'));
// RR-98: the page links the editor package's own stylesheet (styles.css) beside playground.css; every linked local stylesheet and script
// is staged from what the page links, so an asset a future editor release adds is copied (or the build fails), never dropped.
const pageHtml = await readFile(path.join(source, 'playground.html'), 'utf8');
const linkedAssets = linkedLocalAssets(pageHtml);
const staged = ['playground.js', 'playground.css'];
for (const { file, from } of await packageAssetSources({ linked: linkedAssets, staged, editorDirectory: path.join(registry.consumer, 'node_modules/@openpresentation/opf-editor') })) {
  await copyFile(from, path.join(out, file));
}
const pageAssets = [...new Set([...staged, ...linkedAssets])];
const revision = sha256(Buffer.concat(await Promise.all(pageAssets.map(file => readFile(path.join(out, file)))))).slice(0, 12);
const html = versionLinkedAssets(pageHtml.replace('http://localhost:3101/spec', '/spec'), revision);
await writeFile(path.join(out, 'index.html'), html);
const result = spawnSync(process.execPath, ['scripts/build-gallery-snapshot.mjs', '--registry', '--consumer', consumerDirectory, '--site', site], { cwd: root, stdio: 'inherit' });
if (result.status !== 0) throw new Error('Gallery snapshot build failed');
await copyFile(path.join(root, 'artifacts/editor/gallery.json'), path.join(out, 'gallery.json'));
const { validate } = await registry.import('@openpresentation/opf');
// RR-74: opf-render 0.18 names the deck-level engine toSvg; an older published set (--version 0.17.x) still has renderSvg.
const render = await registry.import('@openpresentation/opf-render');
const toSvg = render.toSvg ?? render.renderSvg;
const gallery = JSON.parse(await readFile(path.join(out, 'gallery.json'), 'utf8'));
for (const { id, opf } of gallery.items) {
  const result = validate(opf, { only: ['format'] });
  if (!result.valid) throw new Error(`Invalid gallery document ${id}: ${JSON.stringify(result.findings)}`);
  toSvg(opf);
}
const { opfSchemas, listSchemaFields } = await registry.import('@openpresentation/opf-editor/schema');
const fields = listSchemaFields();
await writeFile(path.join(out, 'opf-spec.json'), JSON.stringify({
  schemaDigest: sha256(JSON.stringify(opfSchemas)), fieldCount: fields.length, schemas: opfSchemas, fields,
}));
const files = {};
for (const file of ['index.html', 'playground.js', 'playground.js.LEGAL.txt', 'playground.css', ...pageAssets.filter(file => !staged.includes(file)), 'fonts.json', 'galleries.json', 'gallery.json', 'opf-spec.json', 'wasm.json', ...(scriptFontManifest ? ['script-fonts.json'] : []), ...(lazyFontManifest ? ['lazy-fonts.json'] : []), ...(baseFonts ? ['base-fonts.json', ...baseFonts.base.map(face => face.file)] : [])]) {
  files[file] = sha256(await readFile(path.join(out, file)));
}
await writeFile(path.join(out, 'manifest.json'), JSON.stringify({
  source: 'npm', packages: registry.packages,
  editorExamples: { commit: ref, files: exampleSources },
  galleryDocuments: gallery.items.length,
  ...(scriptFontManifest ? { scriptFonts: { packages: scriptFontManifest.packages.length, faces: scriptFontManifest.packages.reduce((total, item) => total + item.faces.length, 0) } } : {}),
  ...(lazyFontManifest ? { lazyFonts: { packages: lazyFontManifest.packages.length, faces: lazyFontManifest.packages.reduce((total, item) => total + item.faces.length, 0) } } : {}),
  ...(baseFonts ? { baseFonts: { startup: baseFonts.startup.length, faces: baseFonts.base.length } } : {}),
  files,
}, null, 2) + '\n');
await verifyLinkedAssets(out);
if (await realpath(source) !== actualSource || await realpath(out) !== actualOut) throw new Error('Gallery staging location changed during build');
await rm(source, { recursive: true });
console.log(`Registry gallery editor built: ${gallery.items.length} validated/rendered documents, ${fields.length} schema fields.`);

// Vendor it: copy every file the manifest lists (the page's linked stylesheets and scripts included, so an asset a build adds is vendored
// without editing a list) and the schema reference into the site. A rebuild replaces the previous set of hash-named base-font files.
const target = pathToFileURL(path.join(site, 'public', 'opf-editor') + path.sep);
await mkdir(target, { recursive: true });
const manifestFiles = Object.keys(JSON.parse(await readFile(path.join(out, 'manifest.json'), 'utf8')).files);
// The script font manifest is committed with the editor files; the faces are not (the gallery build copies them from pinned npm packages).
for (const file of ['script-fonts.json', 'lazy-fonts.json', 'base-fonts.json']) if (!manifestFiles.includes(file)) await rm(new URL(file, target), { force: true });
const previous = new URL('manifest.json', target);
if (existsSync(previous)) {
  for (const file of Object.keys(JSON.parse(await readFile(previous, 'utf8')).files ?? {})) {
    if (/-[0-9a-f]{12}\.ttf$/.test(file) && !manifestFiles.includes(file)) await rm(new URL(file, target), { force: true });
  }
}
for (const file of ['manifest.json', ...manifestFiles]) await copyFile(path.join(out, file), new URL(file, target));
await mkdir(path.join(site, 'data'), { recursive: true });
await copyFile(path.join(out, 'opf-spec.json'), path.join(site, 'data', 'opf-spec.json'));
await verifyLinkedAssets(fileURLToPath(target));
console.log(`Vendored the gallery editor and the schema reference into ${site}.`);
console.log('The editor page reads the gallery icons from ./opf-icons/, which this script does not copy: the site copies them from @openpresentation/gallery/dist/icons (docs/icons.md, "Loading").');
