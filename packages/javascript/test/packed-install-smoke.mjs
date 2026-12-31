import assert from "node:assert/strict";
import { execFile as execFileCallback, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, stat, writeFile, readFile, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import {createHash} from 'node:crypto';
import {packageManagerInvocation} from '../../../scripts/package-manager.mjs';
import {checkPackedTypes} from '../../../scripts/check-packed-types.mjs';
import {packWorkspacePackage} from '../../../scripts/workspace-pack.mjs';
import {assertOneCore} from '../../../scripts/check-one-core.mjs';
import {createRequire} from 'node:module';

const execFile = promisify(execFileCallback);
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(await readFile(path.join(packageRoot,'package.json'),'utf8'));
const registry = process.argv.includes('--registry');
const require = createRequire(import.meta.url);
const nodeTypesVersion = require('@types/node/package.json').version;
// MR-23e: the renderer, editor and PPTX converter, the gallery and the CLI are workspace packages of the same version as core, so
// the packed install holds their `pnpm pack` tarballs (the version under development is not on the registry). A registry install
// (--registry) holds core alone.
const downstream = registry ? [] : ['@openpresentation/opf-render', '@openpresentation/opf-editor', '@openpresentation/opf-pptx', '@openpresentation/opf-odp', '@openpresentation/opf-keyx'].map(name => ({ name }));
assert.ok(!process.env.NODE_OPTIONS&&!process.execArgv.some(arg=>/^(--import|--loader|--experimental-loader|--require|-r)(=|$)/.test(arg)),'Standalone package verification must not use source loaders or module aliases');
const packageSource = registry ? `${manifest.name}@${manifest.version}` : packageRoot;
const tmpRoot = await mkdtemp(path.join(os.tmpdir(), "opf-packed-smoke-"));
const packDir = path.join(tmpRoot, "pack");
const projectDir = path.join(tmpRoot, "project");

async function run(command, args, options = {}) {
  try {
    if (command === 'npm' || command === 'pnpm') ({command,args}=packageManagerInvocation(command,args));
    return await execFile(command, args, {
      maxBuffer: 10 * 1024 * 1024,
      ...options,
    });
  } catch (error) {
    const stdout = error.stdout ? `\nstdout:\n${error.stdout}` : "";
    const stderr = error.stderr ? `\nstderr:\n${error.stderr}` : "";
    error.message = `${error.message}${stdout}${stderr}`;
    throw error;
  }
}

function assertTarIncludes(files, entry) {
  assert.ok(files.includes(entry), `packed tarball should include ${entry}`);
}

try {
  await mkdir(packDir, { recursive: true });
  await mkdir(projectDir, { recursive: true });
  await writeFile(
    path.join(projectDir, "package.json"),
    `${JSON.stringify({ private: true, type: "module", overrides: {'@openpresentation/opf': '$@openpresentation/opf'} }, null, 2)}\n`,
  );

  let tgzName;
  if (registry) {
    const packResult = await run("npm", ["pack", packageSource, "--pack-destination", packDir, '--offline=false', '--prefer-online']);
    tgzName = packResult.stdout.trim().split(/\r?\n/).at(-1);
  } else {
    tgzName = packWorkspacePackage(manifest.name, packDir).filename;
  }
  assert.ok(tgzName?.endsWith(".tgz"), `the pack did not return a tarball name: ${tgzName}`);

  const tgzPath = path.join(packDir, tgzName);
  const tarResult = await run("tar", ["-tzf", path.basename(tgzPath)], { cwd: path.dirname(tgzPath) }); // GNU tar reads C:... after -f as host:path
  const files = tarResult.stdout.trim().split(/\r?\n/).filter(Boolean).sort();

  for (const entry of [
    "package/LICENSE",
    "package/THIRD-PARTY-NOTICES.md",
    "package/README.md",
    "package/package.json",
    "package/dist/index.js",
    "package/dist/schemas.js",
    "package/dist/validator.js",
    "package/dist/types.js",
    "package/dist/spec-files.js",
    "package/dist/examples.js",
    "package/dist/docs.js",
    "package/dist/repo-readme.js",
    "package/dist/spec/openapi.yaml",
    "package/dist/spec/schemas/opf.schema.json",
  ]) {
    assertTarIncludes(files, entry);
  }

  assert.equal(files.some((file) => file.endsWith(".map")), false, "npm package should not ship source maps");
  // RR-78: the catalog records are @openpresentation/gallery's: core ships no /catalog entry and no record files.
  assert.equal(files.some((file) => file === "package/dist/catalog.js" || file.startsWith("package/dist/spec/catalogs/") || file.startsWith("package/dist/spec/previews/")), false, "core ships no catalog records");

  // RR-62: the packed CLI joins the same installation, so it must resolve (and the one-core check finds) the very core
  // under test (one core: the override below points the CLI's dependency at the candidate core tarball).
  let cliTarball, galleryTarball;
  if (!registry) {
    cliTarball = packWorkspacePackage('@openpresentation/cli', path.join(tmpRoot, 'cli-pack')).tarball;
    galleryTarball = packWorkspacePackage('@openpresentation/gallery', path.join(tmpRoot, 'cli-pack')).tarball;
    for (const item of downstream) item.tarball = packWorkspacePackage(item.name, path.join(tmpRoot, 'downstream-pack')).tarball;
  }
  await run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", registry ? packageSource : tgzPath, ...(cliTarball ? [cliTarball] : []), ...(galleryTarball?[galleryTarball]:[]), `@types/node@${nodeTypesVersion}`, ...downstream.map(item => item.tarball)], { cwd: projectDir });
  await checkPackedTypes(projectDir, {downstream: downstream.length > 0, cli: !!cliTarball});
  if (cliTarball) {
    const one = await assertOneCore(path.join(projectDir, 'node_modules'));
    assert.equal(one.version, manifest.version, 'The one installed core is the candidate under test');
  }
  // Resolve and load every runtime export, including newly added subpaths.
  await writeFile(path.join(projectDir, 'exports.mjs'), `
import manifest from '@openpresentation/opf/package.json' with {type: 'json'};
for (const [entry, target] of Object.entries(manifest.exports)) {
  if (typeof target === 'object') await import(manifest.name + (entry === '.' ? '' : entry.slice(1)));
}
`);
  await run(process.execPath, ['exports.mjs'], {cwd: projectDir});
  // FA wave C: the package declares "sideEffects": false, and its code-split entries import some chunks only for
  // evaluation order (`import './chunk-X.js'`), which a consumer's bundler drops. Bundle a consumer of the packed
  // package the way a host does (esbuild, sideEffects honoured, tree shaking on) and require the bundle to compute
  // exactly what the installed package computes, so a chunk whose code is needed but only bare-imported fails here.
  await writeFile(path.join(projectDir, 'bundle-probe.mjs'), `
import {embed, paginate, resolveSlideContext, stats, toMarkdown, fromMarkdown, validate, validationRules, CHART_TYPES} from '@openpresentation/opf';
import {gallery, catalogDisplay} from '@openpresentation/gallery';
import {composeSlide} from '@openpresentation/opf/composition';
import {fromYaml, toYaml} from '@openpresentation/opf/yaml';
import {applyPatch} from '@openpresentation/opf/patch';
const catalogs = [gallery];
const deck = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Bundle probe', language: 'en-US',
  design: {theme: 'studio', colorScheme: 'cool-horizon', fontScheme: 'roboto'},
  slides: [
    {title: 'Cover', subtitle: 'Probe'},
    {layout: 'two-column', title: 'Two columns', blocks: [{region: 'first', text: 'Left'}, {region: 'second', list: ['One', 'Two']}]},
    {title: 'Chart', chart: {type: 'bar', data: {columns: ['Q', 'A'], rows: [['Q1', 1], ['Q2', 3]]}}},
    {title: 'Picture', design: {background: {image: {src: './a.png', recolor: 'grayscale'}}}},
    {title: 'Missing', layout: 'not-a-layout', text: 'Body'},
  ]};
const embedded = embed(deck, {catalogs}).document;
const composed = deck.slides.map((_, index) => { const context = resolveSlideContext(embedded, index, {catalogs: []}); return composeSlide(embedded.slides[index], context.options); });
const markdown = toMarkdown(embedded).markdown;
process.stdout.write(JSON.stringify({
  rules: validationRules.length, chartTypes: CHART_TYPES.length, display: Object.keys(catalogDisplay).sort(),
  findings: validate(deck, {catalogs}).findings.map(finding => finding.ruleId + ' ' + finding.path),
  embedded, composed, pages: paginate(embedded).pages.length, stats: stats(embedded, {catalogs}),
  markdown, back: fromMarkdown(markdown, {catalogs}).presentation, yaml: fromYaml(toYaml(embedded).yaml).presentation,
  patched: applyPatch(embedded, [{op: 'replace', path: '/name', value: 'Patched'}]).name,
}));
`);
  {
    const esbuild = createRequire(createRequire(path.join(packageRoot, 'package.json')).resolve('tsup'))('esbuild');
    const direct = (await run(process.execPath, ['bundle-probe.mjs'], {cwd: projectDir})).stdout;
    const bundled = await esbuild.build({entryPoints: [path.join(projectDir, 'bundle-probe.mjs')], absWorkingDir: projectDir, bundle: true, write: false, format: 'esm', platform: 'node', mainFields: ['module', 'main'], treeShaking: true, minify: true, logLevel: 'silent', banner: {js: "import {createRequire as __cr} from 'node:module'; const require = __cr(import.meta.url);"}, outfile: path.join(projectDir, 'bundle-probe.bundle.mjs')});
    assert.deepEqual(bundled.errors, []);
    // The only expected warning is esbuild's note that it ignores those ordering imports (ignored-bare-import).
    assert.deepEqual([...new Set(bundled.warnings.map(warning => warning.id))].filter(id => id !== 'ignored-bare-import'), [], JSON.stringify(bundled.warnings.map(warning => warning.text)));
    await writeFile(path.join(projectDir, 'bundle-probe.bundle.mjs'), bundled.outputFiles[0].contents);
    const fromBundle = (await run(process.execPath, ['bundle-probe.bundle.mjs'], {cwd: projectDir})).stdout;
    assert.ok(direct.length > 1000, 'the probe computes something');
    assert.equal(fromBundle, direct, 'a sideEffects-honouring bundle of the packed package computes what the package computes');
  }
  if (downstream.length) {
    await writeFile(path.join(projectDir, 'downstream.mjs'), `
import assert from 'node:assert/strict';
import {createEditorSession} from '@openpresentation/opf-editor';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '@openpresentation/opf-pptx';
import {validate} from '@openpresentation/opf';
const editor = createEditorSession({slides: [{title: 'Compiler compatibility'}]});
editor.set('slides.0.title', 'Packed downstream');
assert.equal(validate(editor.presentation, {only: ['format']}).valid, true);
assert.match(toSvg(editor.presentation).join(""), /Packed downstream/);
assert.ok((await toPptx(editor.presentation)).length > 1000);
editor.undo();
assert.equal(editor.presentation.slides[0].title, 'Compiler compatibility');
`);
    await run(process.execPath, ['downstream.mjs'], {cwd: projectDir});
  }
  if (registry) {
    const lock=JSON.parse(await readFile(path.join(projectDir,'package-lock.json'),'utf8'));
    const entry=lock.packages[`node_modules/${manifest.name}`];
    assert.ok(entry.resolved.startsWith('https://registry.npmjs.org/')&&!entry.link);
    assert.equal(entry.integrity,`sha512-${createHash('sha512').update(await readFile(tgzPath)).digest('base64')}`,'Inspected tarball and installed registry dependency must match');
  }
  await writeFile(
    path.join(projectDir, "smoke.mjs"),
    `import assert from "node:assert/strict";
import {
  presentation,
  validate,
  CATALOG_SCHEMA,
} from "@openpresentation/opf";
import { presentation as focusedPresentation } from "@openpresentation/opf/schemas";
import { gallery } from "@openpresentation/gallery";
import { layoutPreviews, getLayoutPreview } from "@openpresentation/gallery/previews";
import { assertValid, validate as focusedValidate } from "@openpresentation/opf/validator";
import * as typesRuntime from "@openpresentation/opf/types";
import { specFileEntries, specFilePaths } from "@openpresentation/opf/spec-files";
import { examples, getExample } from "@openpresentation/opf/examples";
import { docs, getDoc } from "@openpresentation/opf/docs";
import { repoReadme } from "@openpresentation/opf/repo-readme";
import { paginate } from "@openpresentation/opf/pagination";
import rawPresentation from "@openpresentation/opf/spec/schemas/opf.schema.json" with { type: "json" };
import galleryManifest from "@openpresentation/gallery/package.json" with { type: "json" };
import installedManifest from "@openpresentation/opf/package.json" with { type: "json" };
assert.equal(installedManifest.version,${JSON.stringify(manifest.version)});

assert.equal(presentation.$id, "https://openpresentation.org/schema/opf/v1");
assert.equal(focusedPresentation.$id, presentation.$id);
assert.equal(rawPresentation.$id, presentation.$id);
// RR-78: the pptx.gallery catalog is @openpresentation/gallery (core's dependency); core has no /catalog subpath.
assert.equal(galleryManifest.opf.catalogSchema, 5);
assert.equal(CATALOG_SCHEMA, galleryManifest.opf.catalogSchema, "installed core and gallery agree on catalog record contract 5");
assert.ok(gallery.audiences.board && gallery.audiences.executive);
assert.ok(Object.keys(gallery.tones).length > 0);
await assert.rejects(import("@openpresentation/opf/catalog"));
assert.deepEqual(Object.keys(typesRuntime), []);

assert.ok(specFileEntries.length > 0, "spec-files subpath should ship entries");
assert.ok(specFilePaths.includes("openapi.yaml"));
const firstPreviewSlug = Object.keys(layoutPreviews)[0];
assert.ok(firstPreviewSlug, "the gallery's /previews should ship layout previews");
assert.ok(getLayoutPreview(firstPreviewSlug)?.length > 0);
assert.ok(examples.length > 0, "examples subpath should ship example decks");
assert.equal(getExample(examples[0].slug)?.slug, examples[0].slug);
assert.ok(docs.length > 0, "docs subpath should ship reference pages");
assert.equal(getDoc("schema-reference")?.slug, "schema-reference");
assert.ok(repoReadme.length > 100, "repo-readme subpath should ship the upstream README");

const validDeck = {
  name: "Packed Package Smoke",
  audience: ["executive"],
  slides: [{ title: "Smoke Test", list: ["Root import", "Focused import", "Raw JSON import"] }],
};

assert.equal(validate(validDeck).valid, true);
assert.equal(focusedValidate(validDeck, { only: ["format"] }).valid, true);
assert.equal(validate(validDeck).schemaValid, true);
assert.doesNotThrow(() => assertValid(validDeck));

const richTable = {columns: [['Rich ', {text:'header',bold:true}]], rows: Array.from({length:45}, (_,i) => [[{text:'Row '+i,bold:true}]])};
const richDeck = {slides:[{table:richTable}]};
assert.equal(validate(richDeck,{only:['format']}).valid,true,'Installed schema accepts rich cells and headers');
const pages = paginate(richDeck);
assert.ok(pages.presentation.slides.length > 1,'Installed pagination splits rich tables');
assert.deepEqual(pages.presentation.slides.flatMap(slide=>slide.table.rows),richTable.rows,'Installed pagination preserves rich runs');

const invalidDeck = {
  name: "Invalid Packed Package Smoke",
  slides: [{ type: "placeholder" }],
};
const invalidResult = validate(invalidDeck);
assert.equal(invalidResult.valid, false, "invalid deck should fail validation");
assert.ok(invalidResult.findings.some(finding => finding.severity === "error"), "invalid deck should return validation errors");
`,
  );
  await run(process.execPath, ["smoke.mjs"], { cwd: projectDir });
  if(!registry){
    assertTarIncludes(files,'package/dist/validator.js');assertTarIncludes(files,'package/dist/validator.d.ts');
    assert.ok(!files.some(file=>/package\/dist\/(lint|audit)\.(js|d\.ts)$/.test(file)),'The lint and audit subpaths are gone');
    await writeFile(path.join(projectDir,'validate.mjs'),`
import assert from 'node:assert/strict';
import {validate as rootValidate,validationRules as rootRules} from '@openpresentation/opf';
import {validate,validationRules} from '@openpresentation/opf/validator';
globalThis.fetch=()=>{throw new Error('Offline validate must not fetch');};
// RR-75: the root's validate (the Node build) registers the default catalog when a call names none; /validator registers none.
assert.notEqual(rootValidate,validate);assert.equal(rootRules,validationRules);
const twoColumn={slides:[{title:'Default catalog',layout:'two-column'}]};
assert.equal(rootValidate(twoColumn,{only:['references']}).counts.warning,0);
assert.equal(validate(twoColumn,{only:['references']}).counts.warning,1);
for(const gone of ['@openpresentation/opf/lint','@openpresentation/opf/audit'])await assert.rejects(import(gone));
const source='{\\r\\n"slides":[{"layout":"partner","title":"Keep  spaces"}]\\n}';
const options={catalogs:[{source:'pkg:@host/layouts',layouts:{partner:{name:'Partner',regions:[{name:'title',size:1}]}}}]};
assert.equal(validate(source,options).valid,true);
assert.equal(validate(source,{only:['format','references']}).findings.find(issue=>issue.ruleId==='opf/unresolved-reference').location.offset,source.indexOf('"partner"'));
assert.equal(validate('{"slides":[{"title":"First","title":"Second"}]}').valid,false);
const policy=validate(JSON.parse(source),{...options,contracts:[{path:'/slides/*/layout',allowedValues:['text-1x']}]});
assert.equal(policy.valid,true);assert.equal(policy.schemaValid,true);assert.ok(policy.findings.some(issue=>issue.ruleId==='opf/contract'&&issue.category==='policy'));
const deck={name:'Packed validate',language:'en-US',design:{background:{color:'#FFFFFF'}},slides:[{title:'Quarterly results',text:[{text:'faint',color:'#CCCCCC'}]},{text:'No title',image:'https://example.com/a.png'}]};
const report=validate(deck);
assert.equal(report.valid,true);
assert.deepEqual(report.findings.map(issue=>issue.ruleId),['opf/text-contrast','opf/missing-alt-text','opf/missing-slide-title']);
assert.equal(report.checks.backgroundPixels,'not-read');assert.equal(report.checks.layout,'estimated');
assert.equal(validate(deck,{only:['format']}).checks.layout,'not-run');
const text=JSON.stringify(deck,null,1);
const located=validate(text,{only:['opf/missing-alt-text']}).findings[0];
assert.equal(text.slice(located.location.offset,located.location.offset+located.location.length),'"https://example.com/a.png"');
assert.equal(validate('{"slides":[}').schemaValid,null);
console.log('Installed validate: root and subpath entrypoints, rule ids, categories, source ranges, loaded records, duplicate keys and contracts pass offline.');
`);
    const validation=await run(process.execPath,['validate.mjs'],{cwd:projectDir});process.stdout.write(validation.stdout);
    for(const entry of ['patch','diff','format'])assertTarIncludes(files,`package/dist/${entry}.js`);
    await writeFile(path.join(projectDir,'patch-diff-format.mjs'),`
import assert from 'node:assert/strict';
import {applyPatch,invertPatch} from '@openpresentation/opf/patch';
import {diff,merge} from '@openpresentation/opf/diff';
import {format} from '@openpresentation/opf/format';
const a={name:'A',slides:[{id:'x',title:'X'},{id:'y',title:'Y'}]};
const b={name:'B',slides:[{id:'y',title:'Y'},{id:'x',title:'X2'}]};
const changes=diff(a,b);
assert.deepEqual(applyPatch(a,changes.patch),b);
assert.deepEqual(applyPatch(b,invertPatch(a,changes.patch)),a);
assert.equal(merge(a,b,a).clean,true);
assert.equal(merge(a,{...a,name:'1'},{...a,name:'2'}).conflicts.length,1);
assert.equal(format('{"slides":[],"name":"N"}'),'{\\n  "name": "N",\\n  "slides": []\\n}\\n');
console.log('Installed patch, diff, merge and format entrypoints pass offline.');
`);
    const pdf=await run(process.execPath,['patch-diff-format.mjs'],{cwd:projectDir});process.stdout.write(pdf.stdout);
    assertTarIncludes(files,'package/dist/convert.js');assertTarIncludes(files,'package/dist/convert.d.ts');
    await writeFile(path.join(projectDir,'convert.mjs'),`
import assert from 'node:assert/strict';
import {convertContent,contentConversionTargets,mergeSlides,OPFConversionError} from '@openpresentation/opf/convert';
globalThis.fetch=()=>{throw new Error('Offline conversions must not fetch');};
const converted=convertContent({list:['a',{text:'b',description:'bd'}]},'table');
assert.deepEqual(converted.payload,{table:{rows:[['a',null],['b','bd']]}});assert.equal(converted.lossless,true);
assert.deepEqual(contentConversionTargets({text:'a'}).map(target=>target.kind),['list','quote','metric','code','timeline','table']);
assert.throws(()=>convertContent({image:'a.png'},'text'),OPFConversionError);
assert.equal(mergeSlides({slides:[{text:'a'},{text:'b'}]},0).slides[0].blocks.length,2);
console.log('Installed conversions: pure converters, loss reports and refusals work offline.');
`);
    const conversions=await run(process.execPath,['convert.mjs'],{cwd:projectDir});process.stdout.write(conversions.stdout);
    assertTarIncludes(files,'package/dist/markdown.js');assertTarIncludes(files,'package/dist/markdown.d.ts');
    await writeFile(path.join(projectDir,'markdown.mjs'),`
import assert from 'node:assert/strict';
import {fromMarkdown,toMarkdown,OPFMarkdownError} from '@openpresentation/opf/markdown';
globalThis.fetch=()=>{throw new Error('Offline Markdown conversion must not fetch');};
const source='---\\nname: Installed\\n---\\n\\n<!-- slide: id=a -->\\n# One\\n\\n- x\\n- y\\n\\n---\\n\\n# Two\\n\\nNote: speaking\\n';
const converted=fromMarkdown(source);
assert.equal(converted.valid,true);
assert.deepEqual(converted.presentation,{name:'Installed',slides:[{id:'a',title:'One',list:['x','y']},{title:'Two',notes:'speaking'}]});
const written=toMarkdown(converted.presentation);
assert.equal(written.markdown,source);assert.equal(written.report.native,true);
const broken=fromMarkdown('# A\\n\\n<!-- slide: nope=1 -->');
assert.equal(broken.valid,false);assert.deepEqual([broken.findings[0].location.line,broken.findings[0].location.column],[3,1]);
assert.throws(()=>toMarkdown({slides:'x'}),OPFMarkdownError);
console.log('Installed Markdown: dialect conversion, round trip and located errors work offline.');
`);
    const markdown=await run(process.execPath,['markdown.mjs'],{cwd:projectDir});process.stdout.write(markdown.stdout);
    for(const tool of ['marp','slidev','reveal']){assertTarIncludes(files,`package/dist/${tool}.js`);assertTarIncludes(files,`package/dist/${tool}.d.ts`);}
    await writeFile(path.join(projectDir,'slide-tools.mjs'),`
import assert from 'node:assert/strict';
import {fromMarp} from '@openpresentation/opf/marp';
import {fromSlidev} from '@openpresentation/opf/slidev';
import {fromReveal} from '@openpresentation/opf/reveal';
globalThis.fetch=()=>{throw new Error('Offline slide tool conversion must not fetch');};
const wanted=[{title:'One',list:['x','y']},{title:'Two'}],source='# One\\n\\n- x\\n- y\\n\\n---\\n\\n# Two\\n';
assert.deepEqual(fromMarp(source).presentation.slides,wanted);
assert.deepEqual(fromSlidev('---\\nlayout: default\\n---\\n\\n'+source).presentation.slides,wanted);
assert.deepEqual(fromReveal('<div class="slides"><section><h1>One</h1><ul><li>x</li><li>y</li></ul></section><section><h1>Two</h1></section></div>').presentation.slides.map(({title,list})=>({title,...(list?{list}:{})})),wanted);
console.log('Installed Marp, Slidev and reveal.js modules: decks open offline.');
`);
    const slideTools=await run(process.execPath,['slide-tools.mjs'],{cwd:projectDir});process.stdout.write(slideTools.stdout);
    assertTarIncludes(files,'package/dist/yaml.js');assertTarIncludes(files,'package/dist/yaml.d.ts');
    await writeFile(path.join(projectDir,'yaml.mjs'),`
import assert from 'node:assert/strict';
import {fromYaml,toYaml,OPFYamlError} from '@openpresentation/opf/yaml';
globalThis.fetch=()=>{throw new Error('Offline YAML conversion must not fetch');};
const source='name: Installed\\nslides:\\n  - id: a\\n    title: "2026-10-01"\\n    list:\\n      - x\\n      - "yes"\\n';
const converted=fromYaml(source);
assert.equal(converted.valid,true);
assert.deepEqual(converted.presentation,{name:'Installed',slides:[{id:'a',title:'2026-10-01',list:['x','yes']}]});
assert.equal(toYaml(converted.presentation).yaml,source);
const broken=fromYaml('name: x\\nslides:\\n  - title: 5\\n');
assert.equal(broken.valid,false);assert.deepEqual([broken.findings[0].location.line,broken.findings[0].location.column],[3,12]);
assert.equal(fromYaml('a: &x 1\\nb: *x\\n').findings[0].ruleId,'yaml/alias');
assert.throws(()=>toYaml({slides:'x'}),OPFYamlError);
console.log('Installed YAML: strict dialect, canonical writer and located errors work offline.');
`);
    const yamlRun=await run(process.execPath,['yaml.mjs'],{cwd:projectDir});process.stdout.write(yamlRun.stdout);
    assertTarIncludes(files,'package/dist/deck.js');assertTarIncludes(files,'package/dist/deck.d.ts');
    await writeFile(path.join(projectDir,'deck.mjs'),`
import assert from 'node:assert/strict';
import {parse as rootParse,OPFValidationError} from '@openpresentation/opf';
import {parse,stringify,deckFormatOf} from '@openpresentation/opf/deck';
globalThis.fetch=()=>{throw new Error('Offline deck reading must not fetch');};
assert.equal(rootParse,parse);
const deck={name:'Installed',slides:[{id:'a',title:'One'}]};
for(const format of ['json','yaml','markdown'])assert.deepEqual(parse(stringify(deck,{format}),{format}),deck);
assert.equal(deckFormatOf('deck.opf.md'),'markdown');assert.equal(deckFormatOf('deck.md'),'json');
assert.throws(()=>parse('---',{filename:'x.opf.md'}),error=>error instanceof OPFValidationError&&error.findings[0].ruleId.startsWith('markdown/')&&error.findings[0].location.line===1);
console.log('Installed parse/stringify: JSON, YAML and Markdown decks read and write offline.');
`);
    const deckRun=await run(process.execPath,['deck.mjs'],{cwd:projectDir});process.stdout.write(deckRun.stdout);
    // RR-70: one import for every runtime. Under Node the root is the full build: `convert`, `open` and `save` work on files
    // (deck forms need no optional peer), with core's own classes. A browser bundle of the same import reaches the browser build.
    assertTarIncludes(files,'package/dist/browser.js');assertTarIncludes(files,'package/dist/index.d.ts');assertTarIncludes(files,'package/dist/node-engine.js');
    for(const gone of ['package/dist/node.js','package/dist/node.d.ts','package/dist/browser.d.ts'])assert.ok(!files.includes(gone),`${gone} must not ship`);
    await writeFile(path.join(projectDir,'in.opf.json'),JSON.stringify({name:'Runtime',slides:[{title:'One'},{title:'Two'}]}));
    await writeFile(path.join(projectDir,'runtime.mjs'),`
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as opf from '@openpresentation/opf';
import {OPFValidationError} from '@openpresentation/opf/validator';
import {parse} from '@openpresentation/opf/deck';
globalThis.fetch=()=>{throw new Error('Offline conversions must not fetch');};
assert.equal(opf.OPFValidationError,OPFValidationError,'one core: the root and the subpaths share their classes');
assert.equal(opf.parse,parse);
const written=await opf.convert('in.opf.json','out.opf.yaml');
assert.equal(written.files[0].type,'application/yaml');
assert.equal(parse(await readFile('out.opf.yaml','utf8'),{format:'yaml'}).slides.length,2);
const returned=await opf.convert(await opf.open('out.opf.yaml'),{format:'markdown'});
assert.match(new TextDecoder().decode(returned.files[0].bytes),/# Two/);
const saved=await opf.save({slides:[{title:'Saved'}]},'saved.opf.md');
assert.equal(saved.format,'markdown');
assert.deepEqual(opf.parseSlideSelection('2-',3),[2,3]);
await assert.rejects(opf.open('missing.opf.md'),error=>error instanceof opf.OPFApiError&&error.code==='input-not-found');
const engine=await import('@openpresentation/opf/internal/engine');
assert.equal(engine.OPFApiError,opf.OPFApiError,'the CLI engine shares the root build\\'s classes');
await assert.rejects(import('@openpresentation/opf/node'),{code:'ERR_PACKAGE_PATH_NOT_EXPORTED'});
console.log('Installed root under Node: convert, open and save on files and in memory, one set of classes; /node is gone.');
`);
    const runtimeRun=await run(process.execPath,['runtime.mjs'],{cwd:projectDir});process.stdout.write(runtimeRun.stdout);
    {
      const esbuild = createRequire(createRequire(path.join(packageRoot, 'package.json')).resolve('tsup'))('esbuild');
      await writeFile(path.join(projectDir,'browser-probe.mjs'),`import * as opf from '@openpresentation/opf';
export const names = Object.keys(opf).sort();
export const code = await opf.convert('deck.opf.md','deck.pdf').then(() => 'resolved', error => error.code);
export const report = opf.validate({ name: 'Packed', language: 'en-US', slides: [{ title: 'One' }, { title: 3 }] }, { only: ['format'] });
`);
      // CE-01: a worker bundle validates with the validators compiled at build time, a browser bundle with Ajv.
      for (const [label, options, engine] of [['browser', {platform: 'browser'}, 'ajv'], ['worker', {platform: 'neutral', mainFields: ['module', 'main'], conditions: ['worker', 'workerd']}, 'precompiled']]) {
        const bundled = await esbuild.build({entryPoints: [path.join(projectDir, 'browser-probe.mjs')], absWorkingDir: projectDir, bundle: true, write: false, format: 'esm', metafile: true, logLevel: 'silent', ...options});
        const inputs = Object.keys(bundled.metafile.inputs).map(input => input.split('\\').join('/'));
        assert.ok(inputs.includes('node_modules/@openpresentation/opf/dist/browser.js') && !inputs.includes('node_modules/@openpresentation/opf/dist/index.js'), `${label}: the installed root resolves to the browser build`);
        assert.ok(inputs.includes(`node_modules/@openpresentation/opf/dist/schema-engine-${engine}.js`) && !inputs.includes(`node_modules/@openpresentation/opf/dist/schema-engine-${engine === 'ajv' ? 'precompiled' : 'ajv'}.js`), `${label}: the installed package loads the ${engine} schema engine`);
        await writeFile(path.join(projectDir, `browser-probe.${label}.mjs`), bundled.outputFiles[0].contents);
        const probe = await import(pathToFileURL(path.join(projectDir, `browser-probe.${label}.mjs`)).href);
        assert.equal(probe.report.valid, false, `${label}: validate rejects a slide whose title is a number`);
        assert.equal(probe.code, 'node-only', `${label}: convert of a file name rejects with node-only`);
        assert.ok(probe.names.includes('open') && probe.names.includes('parseSlideSelection'), `${label}: the browser build has the same names`);
      }
      // The installed package, run the way Node resolves it under the worker conditions with code generation from strings disallowed
      // (what a Worker does while it handles a request): validate must not compile anything.
      await writeFile(path.join(projectDir,'no-codegen.mjs'),`import * as opf from '@openpresentation/opf';
const report = opf.validate({ name: 'Packed', language: 'en-US', slides: [{ title: 'One' }, { title: 3 }] }, { only: ['format'] });
if (report.valid || !report.findings.length) throw new Error('validate should reject a numeric title');
try { new Function('return 1'); throw new Error('code generation was not disallowed'); } catch (error) { if (!(error instanceof EvalError)) throw error; }
console.log('validate ran with no code generation');
`);
      for (const flags of [['--conditions=workerd'], ['--conditions=edge-light']]) {
        const noCodegen = await run(process.execPath, ['--disallow-code-generation-from-strings', ...flags, 'no-codegen.mjs'], {cwd: projectDir});
        assert.match(noCodegen.stdout, /validate ran with no code generation/, `${flags[0]}: the installed package validates without code generation`);
      }
      const precompiledImport = await writeFile(path.join(projectDir,'precompiled-import.mjs'),`import '@openpresentation/opf/precompiled';\nawait import('./no-codegen.mjs');\n`).then(() => run(process.execPath, ['--disallow-code-generation-from-strings', 'precompiled-import.mjs'], {cwd: projectDir}));
      assert.match(precompiledImport.stdout, /validate ran with no code generation/, '@openpresentation/opf/precompiled: the installed package validates without code generation');
      console.log('Installed root in a browser and a worker bundle: the browser build (Ajv in the browser, precompiled validators in the worker), whose convert of a file name rejects with node-only; validate runs with no code generation under workerd, edge-light and the precompiled import.');
    }
  }
  for (const file of ['quote-layout.test.mjs','quote-composition.test.mjs','code-layout.test.mjs','code-composition.test.mjs']) {
    const source=(await readFile(path.join(packageRoot,'test',file),'utf8'))
      .replaceAll("'../dist/index.js'","'@openpresentation/opf'")
      .replaceAll("'../dist/composition.js'","'@openpresentation/opf/composition'")
      .replaceAll("'../dist/pagination.js'","'@openpresentation/opf/pagination'");
    await writeFile(path.join(projectDir,file),source);
    const result=await run(process.execPath,['--test',file],{cwd:projectDir});
    process.stdout.write(result.stdout);
  }
  if (registry) {
    const signatures=await run('npm',['audit','signatures'],{cwd:projectDir});
    process.stdout.write(signatures.stdout);
  }

  const { size } = await stat(tgzPath);
  process.stdout.write(`${registry?'Registry':'Packed'} install smoke passed for ${tgzName} (${size} bytes).\n`);
  process.stdout.write(`Packed tarball entries checked: ${files.length}.\n`);
} finally {
  if (process.env.OPF_KEEP_PACKED_SMOKE_TMP) {
    process.stdout.write(`Preserved packed smoke temp directory: ${tmpRoot}\n`);
  } else {
    const actual=await realpath(tmpRoot),parent=await realpath(os.tmpdir());
    assert.ok(actual.startsWith(parent+path.sep)&&path.basename(actual).startsWith('opf-packed-smoke-'),'Cleanup must stay inside the created temporary directory');
    await rm(actual, { recursive: true, force: true });
  }
}
