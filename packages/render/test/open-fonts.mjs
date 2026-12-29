// FF-31: the open families that OPF font schemes select (Open Sans, Montserrat, Poppins, PT Serif, Bebas Neue, Lora,
// Merriweather Sans, Source Sans Pro) and the Red Hat families that the policy names as replacements (Segoe UI, Tahoma)
// draw with vendored faces in the office pack, so a strict registry no longer throws for them.
// FF-43 adds the open replacement families the policy routes to (Barlow, Anton, Figtree, Work Sans, EB Garamond, Archivo Narrow,
// Libre Caslon Text, and Bitter for Rockwell) and completes Red Hat Display (300 to 700 with italics, including 600) and Red Hat Text (italics).
// DD-03 adds upright weight faces from the same pins: Figtree, Montserrat and Work Sans 500 and 600, Raleway 300, 500 and 600, Source Sans 3
// 300, 500, 600 and 900, Red Hat Display 900 and Playfair Display 900; then Inter and DM Sans (400, 500, 600, 700, italics of 400 and 700;
// npm statics, no Reserved Font Name) and Lato (300, 400, 700, 900, italics of 400 and 700; unmodified google/fonts files, it reserves "Lato").
//   - Bitter reserves the name "Bitter Pro". OFL only stops a MODIFIED font from carrying its Reserved Font Name in its name, so the
//     instanced statics (family and files named "Bitter") are allowed (test/font-licenses.mjs implements the name-contains rule).
//   - Libre Caslon Text has no bold italic: upstream's static releases and the Google Fonts instances stop at Regular, Italic and Bold.
//   - Red Hat statics are the @expo-google-fonts instances (OS/2 italic bit and weights correct). The RedHatFont repository's own statics
//     are unusable in resvg: its italics lack the OS/2 italic bit, SemiBold declares weight 707 and Bold 799.
//   - Source Sans Pro is the renamed family Source Sans 3: its requests draw the Source Sans 3 faces and report visual.
//   - Raleway and Playfair Display (FF-43) are bundled as the copyright holders' unmodified STATIC files: googlefonts/Raleway 7e0be84
//     (fonts/TTF, Version 4.026) and clauseggers/Playfair 6e115d7 (tag 1.202, fonts/TTF). Both reserve their own name, so a subset or
//     an instance named Raleway or Playfair Display would be refused; upstream's statics need none (the variable files do, and resvg
//     2.6.2 ignores their weight axis: weights 400 and 700 rendered byte-identically, and Raleway's default instance is Thin).
//   - Faces with a Reserved Font Name are the copyright holder's byte-identical files at a pinned commit.
import assert from 'node:assert/strict';
import {cp, mkdtemp, readFile, readdir, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {toPng} from '../dist/index.js';
// The roboto deck names a gallery font scheme: render with the host catalog registered (the harness default).
import {defaultCatalog, toSvg} from './catalog-harness.mjs';
import {BUNDLED_FONT_MANIFEST, loadFonts} from '../dist/fonts-node.js';
import {fontPolicyFor} from '../dist/fonts.js';
import {isUnmodifiedUpstreamUrl} from '../scripts/font-license.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const root = fileURLToPath(new URL('../', import.meta.url));
const rootPackage = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const SCHEME_FAMILIES = ['Open Sans', 'Montserrat', 'Poppins', 'PT Serif', 'Bebas Neue', 'Lora', 'Merriweather Sans', 'Source Sans Pro'];
// Styles each FF-43 family ships (weight, italic); every other family ships the four standard styles.
const STYLES = {'Anton': [[400, false]], 'Libre Caslon Text': [[400, false], [400, true], [700, false]]};
const open = BUNDLED_FONT_MANIFEST.packages.filter(item => item.pack === 'open');

// Manifest: vendored, pinned, license read from the shipped notice, Reserved Font Names recorded.
assert.equal(open.length, 23);
assert.equal(open.reduce((total, item) => total + item.faces.length, 0), 111);
assert.ok(rootPackage.files.includes('fonts'), 'the published package includes the vendored fonts');
for (const item of open) {
  assert.ok(/^fonts\/[a-z0-9-]+$/.test(item.vendored), item.vendored);
  assert.ok(!rootPackage.dependencies?.[item.name] && !rootPackage.devDependencies?.[item.name], `${item.name} is vendored, not a dependency`);
  const directory = path.join(root, item.vendored);
  const noticeBytes = await readFile(path.join(directory, item.licenseFile)), notice = noticeBytes.toString('utf8');
  assert.equal(sha(noticeBytes), item.licenseSha256, item.name);
  assert.match(notice, /SIL Open Font License,? Version 1\.1/i, `${item.name} ships the OFL 1.1 notice`);
  // Only the listed faces are vendored, each pinned by hash.
  const listed = new Set([item.licenseFile, 'PROVENANCE.json', ...item.faces.map(face => face.file)]);
  assert.deepEqual((await readdir(directory)).sort(), [...listed].sort(), `${item.vendored} holds exactly the listed files`);
  for (const face of item.faces) assert.equal(sha(await readFile(path.join(directory, face.file))), face.sha256, face.file);
  // A family with a Reserved Font Name in its own name must be the copyright holder's byte-identical file at a pinned commit.
  if (item.faces.every(face => face.upstreamFile)) for (const face of item.faces) {
    assert.ok(isUnmodifiedUpstreamUrl(face.upstreamFile.url) && face.upstreamFile.sha256 === face.sha256, `${item.name} ${face.file} is byte-identical to its pinned upstream file`);
  } else assert.ok(!item.reservedFontNames.some(name => [item.faces[0].family, ...item.faces.map(face => face.file)].some(text => text.toLowerCase().includes(name.toLowerCase()))), `${item.name}: an npm-derived (instanced) face must not carry the Reserved Font Name in its family or file name`);
  // PROVENANCE.json says where every byte came from and agrees with the manifest.
  const provenance = JSON.parse(await readFile(path.join(directory, 'PROVENANCE.json'), 'utf8'));
  assert.deepEqual([provenance.license, provenance.licenseSha256, provenance.reservedFontNames, provenance.copyright, provenance.renamedFrom, provenance.upstream.source], [item.license, item.licenseSha256, item.reservedFontNames, item.copyright, item.renamedFrom, item.source]);
  assert.deepEqual(provenance.faces.map(face => [face.file, face.family, face.weight, face.italic, face.sha256]), item.faces.map(face => [face.file, face.family, face.weight, face.italic, face.sha256]));
}
const byName = name => open.find(item => item.name === name);
assert.deepEqual(byName('source-sans-3').reservedFontNames, ['Source']);
assert.equal(byName('source-sans-3').renamedFrom, 'Source Sans Pro');
assert.deepEqual(byName('pt-serif').reservedFontNames, ['PT Sans', 'PT Serif', 'ParaType']);
assert.deepEqual(byName('@expo-google-fonts/red-hat-display').reservedFontNames, []);
assert.deepEqual(byName('@expo-google-fonts/red-hat-display').faces.map(face => [face.weight, face.italic]), [[300, false], [300, true], [400, false], [400, true], [600, false], [600, true], [700, false], [700, true], [900, false]]);
// Raleway and Playfair Display reserve their own names: only the unmodified upstream statics, four styles each plus the DD-03 uprights, with
// exact weights and italic flags.
const UPRIGHTS = {raleway: [300, 500, 600], 'playfair-display': [900]};
for (const [name, family, repository] of [['raleway', 'Raleway', 'googlefonts/Raleway'], ['playfair-display', 'Playfair Display', 'clauseggers/Playfair']]) {
  const item = byName(name);
  assert.deepEqual(item.reservedFontNames, [family]);
  assert.deepEqual(item.faces.map(face => [face.family, face.weight, face.italic]), [[family, 400, false], [family, 400, true], [family, 700, false], [family, 700, true], ...UPRIGHTS[name].map(weight => [family, weight, false])].sort((a, b) => a[1] - b[1] || Number(a[2]) - Number(b[2])));
  assert.ok(item.faces.every(face => face.upstreamFile.url.startsWith(`https://raw.githubusercontent.com/${repository}/${item.version}/fonts/TTF/`) && face.upstreamFile.sha256 === face.sha256), `${family}: byte-identical to the pinned upstream statics`);
}

// Integrity guards on a disposable copy: changed bytes and a missing vendored file are refused.
{
  const copy = await mkdtemp(path.join(tmpdir(), 'opf-open-fonts-'));
  try {
    await writeFile(path.join(copy, 'package.json'), JSON.stringify({type: 'module'}));
    await cp(path.join(root, 'dist'), path.join(copy, 'dist'), {recursive: true});
    await cp(path.join(root, 'fonts'), path.join(copy, 'fonts'), {recursive: true});
    await symlink(path.join(root, 'node_modules'), path.join(copy, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
    const isolated = await import(pathToFileURL(path.join(copy, 'dist/fonts-node.js')));
    await isolated.loadFonts({pack: 'office'});
    const face = path.join(copy, open[0].vendored, open[0].faces[0].file), original = await readFile(face);
    await writeFile(face, Buffer.concat([original, Buffer.from('corrupt')]));
    await assert.rejects(isolated.loadFonts({pack: 'office'}), {code: 'font-integrity-mismatch'});
    await writeFile(face, original);
    const notice = path.join(copy, open[0].vendored, open[0].licenseFile), text = await readFile(notice);
    await writeFile(notice, 'Missing original notice');
    await assert.rejects(isolated.loadFonts({pack: 'office'}), {code: 'font-integrity-mismatch'});
    await writeFile(notice, text);
    await rm(face);
    await assert.rejects(isolated.loadFonts({pack: 'office'}), {code: 'font-resource-unavailable'});
    await writeFile(face, original);
    await isolated.loadFonts({pack: 'office'});
  } finally { await rm(copy, {recursive: true, force: true}); }
}

// Every open family a font scheme of the gallery catalog selects that is bundled resolves to its own exact face in a strict office
// registry.
const strict = (await loadFonts({pack: 'office'})).registry;
const selected = new Set(SCHEME_FAMILIES);
for (const record of Object.values(defaultCatalog.fontSchemes)) for (const family of [record.heading, record.body]) if (fontPolicyFor(family)?.licenseClass === 'open' && !/^Noto /.test(family)) selected.add(family);
for (const family of SCHEME_FAMILIES) assert.ok(selected.has(family) || family === 'Source Sans Pro', `${family} is selected by a font scheme`);
const NEW_FAMILIES = ['Barlow', 'Anton', 'Figtree', 'Work Sans', 'EB Garamond', 'Archivo Narrow', 'Libre Caslon Text', 'Bitter', 'Raleway', 'Playfair Display', 'Inter', 'DM Sans', 'Lato'];
assert.deepEqual(byName('@expo-google-fonts/bitter').reservedFontNames, ['Bitter Pro']);
assert.deepEqual(byName('@expo-google-fonts/inter').reservedFontNames, [], 'rsms/inter v4.1 reserves no font name');
assert.deepEqual(byName('@expo-google-fonts/dm-sans').reservedFontNames, []);
assert.deepEqual(byName('lato').reservedFontNames, ['Lato']);
assert.ok(byName('lato').faces.every(face => face.upstreamFile?.url.startsWith(`https://raw.githubusercontent.com/google/fonts/${byName('lato').version}/ofl/lato/`) && face.upstreamFile.sha256 === face.sha256), 'Lato: byte-identical to the pinned google/fonts statics');
for (const family of new Set([...selected, 'Source Sans 3', 'Red Hat Display', 'Red Hat Text', ...NEW_FAMILIES])) {
  assert.equal(fontPolicyFor(family).licenseClass, 'open', family);
  for (const fontWeight of [400, 700]) for (const italic of [false, true]) {
    const style = {fontFamily: family, fontWeight, italic};
    if (family === 'Source Sans Pro') {
      // The renamed family answers through a built-in alias: real Source Sans 3 faces, reported visual, in any policy.
      const renamed = strict.resolveFont(style);
      assert.deepEqual([renamed.resolvedFamily, renamed.resolvedWeight, renamed.italic, renamed.compatibility, renamed.substitute], ['Source Sans 3', fontWeight, italic, 'visual', true]);
      continue;
    }
    // Bebas Neue and Anton ship one regular upright weight: strict lookup says so for italics.
    if (italic && ['Bebas Neue', 'Anton'].includes(family)) { assert.throws(() => strict.resolveFont(style), {code: 'font-style-unavailable'}); continue; }
    // Libre Caslon Text has no bold italic (upstream stops at Regular, Italic and Bold): the real italic draws at its own weight and is
    // reported visual; bold is never synthesized.
    if (family === 'Libre Caslon Text' && fontWeight === 700 && italic) {
      const approximate = strict.resolveFont(style);
      assert.deepEqual([approximate.resolvedFamily, approximate.resolvedWeight, approximate.italic, approximate.compatibility], ['Libre Caslon Text', 400, true, 'visual']);
      continue;
    }
    const resolved = strict.resolveFont(style);
    assert.equal(resolved.resolvedFamily, family, `${family} ${fontWeight}`);
    assert.equal(resolved.substitute, false, family);
    if (['Bebas Neue', 'Anton'].includes(family) && fontWeight === 700) { assert.equal(resolved.compatibility, 'visual', `${family} ships one regular weight`); continue; }
    assert.equal(resolved.compatibility, 'exact', `${family} ${fontWeight} ${italic}`);
    assert.ok(strict.textMeasurement.measure('Quarterly operating review 1234', 25, style) > 100, family);
  }
}

// Declared policy replacements now draw: Segoe UI and Tahoma with Red Hat, Arial Black with Montserrat Black.
const visual = (await loadFonts({pack: 'office', substitutionPolicy: 'visual'})).registry;
const face = (family, fontWeight = 400, italic = false) => { const resolved = visual.resolveFont({fontFamily: family, fontWeight, italic}); return [resolved.resolvedFamily, resolved.resolvedWeight, resolved.compatibility, resolved.styleFallback === true]; };
assert.deepEqual(face('Segoe UI'), ['Red Hat Display', 400, 'visual', false]);
assert.deepEqual(face('Segoe UI', 700), ['Red Hat Display', 700, 'visual', false]);
assert.deepEqual(face('Segoe UI Light'), ['Red Hat Display', 300, 'visual', false]);
assert.deepEqual(face('Segoe UI Semibold'), ['Red Hat Display', 600, 'visual', false], 'Red Hat Display ships a real 600 face (OS/2 weight 600), so Semibold selects it');
assert.deepEqual(face('Segoe UI Semibold', 400, true), ['Red Hat Display', 600, 'visual', false], 'Semibold italic is the real 600 italic face');
assert.deepEqual(face('Segoe UI Semibold', 700), ['Red Hat Display', 700, 'visual', false], 'the bold style link still selects Bold');
assert.deepEqual(face('Segoe UI', 400, true), ['Red Hat Display', 400, 'visual', false], 'italic is the real Red Hat Display italic, not an upright stand-in');
assert.deepEqual(face('Segoe UI', 700, true), ['Red Hat Display', 700, 'visual', false]);
assert.deepEqual(face('Segoe UI Light', 400, true), ['Red Hat Display', 300, 'visual', false]);
assert.deepEqual(face('Tahoma', 400, true), ['Red Hat Text', 400, 'visual', false]);
assert.deepEqual(face('Tahoma'), ['Red Hat Text', 400, 'visual', false]);
assert.deepEqual(face('Tahoma', 700), ['Red Hat Text', 700, 'visual', false]);
assert.deepEqual(face('Arial Black'), ['Montserrat', 900, 'visual', false]);
assert.equal(face('Verdana')[0], 'Montserrat');
assert.equal(face('Book Antiqua')[0], 'PT Serif');
assert.equal(face('Candara')[0], 'Source Sans 3');
assert.equal(face('Skeena')[0], 'Open Sans', 'Skeena declares Open Sans');
assert.equal(visual.resolveFont({fontFamily: 'Montserrat', fontWeight: 900}).compatibility, 'exact');
// Bodoni MT and Didot declare Playfair Display (visual), which is bundled now (FF-43): they draw it in all four styles instead of the Caladea alternate.
for (const family of ['Bodoni MT', 'Didot']) for (const [weight, italic] of [[400, false], [400, true], [700, false], [700, true]]) assert.deepEqual(face(family, weight, italic), ['Playfair Display', weight, 'visual', false], `${family} ${weight} ${italic}`);

// Packs stay separate: the base pack still has only Roboto and points at the office pack; the office pack can leave the open
// families out.
const base = (await loadFonts({pack: 'base'})).registry;
assert.equal(base.describeFaces().length, 9);
assert.throws(() => base.resolveFont({fontFamily: 'Open Sans', fontWeight: 400}), error => error.code === 'font-unavailable' && error.details.pack === 'office');
assert.throws(() => base.resolveFont({fontFamily: 'Source Sans Pro', fontWeight: 400}), error => error.code === 'font-unavailable' && error.details.packs.includes('office'));
const without = (await loadFonts({pack: 'office', includeOpenFonts: false})).registry;
// 33 office and base faces, plus the four default Noto Sans glyph-fallback faces (fallback-only, embed "used").
assert.equal(without.describeFaces().filter(face => !face.fallbackOnly).length, 33 + 16, 'plus the 16 Intos faces, which are part of the office pack');
assert.equal(without.describeFaces().filter(face => face.fallbackOnly).length, 4);
assert.throws(() => without.resolveFont({fontFamily: 'Montserrat', fontWeight: 400}), {code: 'font-unavailable'});
assert.throws(() => without.resolveFont({fontFamily: 'Source Sans Pro', fontWeight: 400}), {code: 'font-unavailable'});

// SVG size: the eager list stays at the 33 Office/base faces; the open faces are embed:"used" and are embedded only in an SVG
// whose text names their family.
assert.equal(strict.embeddedFonts.length, 33);
assert.ok(strict.embeddedFonts.every(font => font.embed === undefined));
const defaults = await loadFonts({pack: 'office'});
assert.equal(defaults.embeddedFonts.length, 164, 'loadFonts supplies every face (144 office, base, open and Intos faces, plus the four Noto Sans fallback faces); the SVG picks the ones its text uses');
assert.equal(defaults.embeddedFonts.filter(font => font.embed === 'used').length, 111 + 16 + 4, 'the 111 open faces, the 16 Intos faces and the 4 Noto Sans fallback faces');
assert.equal(defaults.fontFiles.length, 164);
assert.equal((await loadFonts({pack: 'base'})).embeddedFonts.length, 9);
const schemeDocument = family => ({
  design: {fontScheme: 'x-open'},
  catalogs: {custom: {fontSchemes: {'x-open': {name: family, app: 'google-slides', scriptGroup: 'latin', languages: [], heading: family, body: family, textSample: 'x', type: 'sans-serif'}}}},
  slides: [{title: 'Quarterly review', text: 'Revenue grew in every region.'}],
});
const embeddedFamilies = svg => [...new Set([...svg.matchAll(/font-family:"([^"]+)"/g)].map(match => match[1]))].sort();
const montserrat = toSvg(schemeDocument('Montserrat'), 1, {fonts: defaults});
assert.deepEqual(embeddedFamilies(montserrat), ['Montserrat'].concat(embeddedFamilies(montserrat).filter(family => family !== 'Montserrat' && !open.some(item => item.faces.some(face => face.family === family)))).sort(), 'only Montserrat of the open families is embedded');
const roboto = toSvg({design: {fontScheme: 'roboto'}, slides: [{title: 'Quarterly review'}]}, 1, {fonts: defaults});
assert.deepEqual(embeddedFamilies(roboto).filter(family => open.some(item => item.faces.some(face => face.family === family))), [], 'a slide that names no open family embeds none of them');
assert.ok(montserrat.length - roboto.length < 3 * 1024 * 1024, `Montserrat adds only its own faces (${((montserrat.length - roboto.length) / 1048576).toFixed(1)} MiB), not the whole open pack (about 9 MiB)`);
const allFaces = toSvg(schemeDocument('Open Sans'), 1, { fonts: {...defaults, embeddedFonts: defaults.registry.selectEmbeddedFonts(() => true)}});
assert.equal(embeddedFamilies(allFaces).filter(family => family === 'Open Sans').length, 1);

// Raster fidelity: for every vendored face, resvg (the Node raster engine) draws exactly that face for the family/weight/style the
// registry writes into the SVG: same pixels with only that file loaded, different pixels without it.
const svgFor = (family, weight, italic) => `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="70"><rect width="700" height="70" fill="white"/><text x="8" y="48" font-family="'${family}'" font-weight="${weight}" font-style="${italic ? 'italic' : 'normal'}" font-size="36">Quarterly review 123 Hamburgefonstiv</text></svg>`;
const rasterOptions = fontFiles => ({ fonts: {fontFiles, useBundledFonts: false}});
const slash = file => file.split(String.fromCharCode(92)).join('/');
for (const item of open) for (const entry of item.faces) {
  const file = defaults.fontFiles.find(candidate => path.basename(candidate) === entry.file && slash(candidate).includes(item.vendored));
  assert.ok(file, entry.file);
  const drawn = svgFor(entry.family, entry.weight, entry.italic);
  const all = sha(await toPng(drawn, rasterOptions(defaults.fontFiles)));
  assert.equal(all, sha(await toPng(drawn, rasterOptions([file]))), `${entry.family} ${entry.weight} ${entry.italic}: resvg draws ${entry.file}`);
  assert.notEqual(all, sha(await toPng(drawn, rasterOptions(defaults.fontFiles.filter(candidate => candidate !== file)))), `${entry.family} ${entry.weight} ${entry.italic}: ${entry.file} is what paints`);
}
// Every face of a family paints distinctly: with the whole pack loaded, no two faces of a family (300, 400, 600 and 700, upright and italic)
// produce the same pixels, so no face is drawn by another one (for example a 600 by the Bold, or an italic by the upright).
for (const item of open) {
  const seen = new Map();
  for (const entry of item.faces) {
    const digest = sha(await toPng(svgFor(entry.family, entry.weight, entry.italic), rasterOptions(defaults.fontFiles)));
    assert.ok(!seen.has(digest), `${entry.family} ${entry.weight}${entry.italic ? 'i' : ''} paints the same pixels as ${seen.get(digest)}`);
    seen.set(digest, `${entry.weight}${entry.italic ? 'i' : ''}`);
  }
}
// Render a deck in each bundled family to PNG: the family's own face paints (not the sans-serif fallback), and each family paints
// differently from the others.
const hashes = new Map();
for (const family of [...SCHEME_FAMILIES, 'Red Hat Display', 'Red Hat Text', ...NEW_FAMILIES]) {
  const svg = toSvg(schemeDocument(family), 1, {fonts: defaults});
  const drawnFamily = family === 'Source Sans Pro' ? 'Source Sans 3' : family;
  // FF-45: a name with a digit-leading word (Source Sans 3) is single-quoted; unquoted it is invalid CSS that a browser drops.
  const cssName = /^[A-Za-z_][\w-]*( [A-Za-z_][\w-]*)*$/.test(drawnFamily) ? drawnFamily : `'${drawnFamily}'`;
  assert.ok(svg.includes(`font-family="${cssName}, sans-serif"`), `${drawnFamily} is named in the SVG`);
  const png = await toPng(svg, {fonts: defaults, scale: 0.5});
  const fallback = await toPng(svg, { fonts: {fontFiles: [], useBundledFonts: false}, scale: 0.5});
  const digest = sha(png);
  assert.notEqual(digest, sha(fallback), `${family} paints with its own face`);
  assert.ok(!hashes.has(digest), `${family} differs from ${hashes.get(digest)}`);
  hashes.set(digest, family);
}
console.log('Open families passed: '+open.length+' vendored packs and '+open.reduce((total, item) => total + item.faces.length, 0)+' pinned faces (RFN families byte-identical to pinned upstream), notices verified, strict mode does not throw, every face paints as itself and distinctly in resvg, open faces embed only when named, Red Hat (300 to 700 with italics) used for Segoe UI and Tahoma.');
