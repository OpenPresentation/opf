// I1 (decks study, shapes program): the deck's and each slide's `design.variant` survive import.
// - The master's default color map is the `light1` variant: a light deck on a scheme whose engine default is dark (the default deck
//   background was the dark2 slot before DD-07b made it studio's light1) used to come back dark, and text set explicitly dark vanished on it.
// - A variant the source stated returns as written (the document and slide records keep it as a top-level `variant` key) while the
//   package's color map is still the one in force, also where the design implies the same map.
// - A color map changed in PowerPoint is imported as observed, and a deck that stated no variant gains none.
// - The records keep a variant only where the written color maps would not give it back (the map alone carries the rest).
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const scheme = {name: 'Paper and ink', dark1: '#1B2430', light1: '#FAF7F0', dark2: '#3A4250', light2: '#EDE6D8', accent1: '#C4683A', accent2: '#5A7D6A', accent3: '#2F5D8A', accent4: '#D9B44A', accent5: '#8E6C8A', accent6: '#6B7F5A'};
const deck = (variant, slides) => ({name: 'Variant round trip', language: 'en-US', design: {colorScheme: scheme, fontScheme: 'roboto', ...(variant !== undefined ? {variant} : {})}, slides});
const slides = [
  {title: 'Quarterly review', text: [{text: 'Ink text on paper', color: 'dark1'}]},
  {title: 'Second slide', design: {variant: 'light2'}, text: 'A slide on the second light slot.'},
  {title: 'Dark section', design: {variant: 'dark1'}, text: 'One dark slide.'},
  {title: 'Same as the deck', design: {variant: 'light1'}, text: 'Stated again on the slide.'}
];
const roundTrip = async (document, options = {}) => {
  const diagnostics = [];
  const imported = await fromPptx(await toPptx(document, options.export), {onDiagnostic: d => diagnostics.push(d)});
  return {imported, diagnostics};
};

// 1. A light deck on a scheme whose default is dark keeps light1, with and without the stored records.
{
  const {imported} = await roundTrip(deck('light1', slides));
  assert.equal(imported.design.variant, 'light1', 'the stated light1 deck variant returns');
  assert.deepEqual(imported.slides.map(slide => slide.design?.variant), [undefined, 'light2', 'dark1', 'light1'], 'each stated slide variant returns, also one equal to the deck variant');
  assert.deepEqual(imported.slides[0].text, [{text: 'Ink text on paper', color: 'dark1'}], 'text set dark stays dark on the light deck');
  const bare = await fromPptx(await toPptx(deck('light1', slides), {provenance: false}));
  // DD-07b: the engine default deck background is studio's light1 now, so without the records light1 is implied and stated by none; a dark2
  // deck (the former default) keeps its map without the records instead.
  assert.equal(bare.design?.variant, undefined, 'the default map is light1 without the records too');
  assert.equal((await fromPptx(await toPptx(deck('dark2', slides), {provenance: false}))).design.variant, 'dark2', 'a dark2 deck stays dark without the records');
  assert.deepEqual(bare.slides.map(slide => slide.design?.variant), [undefined, 'light2', 'dark1', undefined], 'without records a slide repeats no deck variant');
}

// 2. Variants the design implies come back when the source stated them, and only then.
{
  // dark2 was the engine default deck background before DD-07b (light1 is now); a stated dark2 returns either way.
  assert.equal((await roundTrip(deck('dark2', [slides[0]]))).imported.design.variant, 'dark2', 'a stated dark2 returns');
  assert.equal((await roundTrip(deck(undefined, [slides[0]]))).imported.design?.variant, undefined, 'a deck without a variant gains none');
  const object = {background: 'dark1', accents: ['accent3', 'accent1', 'accent2', 'accent4', 'accent5', 'accent6']};
  assert.deepEqual((await roundTrip(deck(object, [slides[0]]))).imported.design.variant, object, 'the object form returns whole');
}

// 3. A message-only slide that states the deck's variant keeps it (without it core would give the slide an accent surface).
{
  const message = [{title: 'Opening'}, {title: 'One message', design: {variant: 'light2'}, text: 'Short.'}];
  const {imported} = await roundTrip(deck('light2', message));
  assert.equal(imported.slides[1].design?.variant, 'light2');
}

// 4. A map changed in PowerPoint (Design > Variants writes the master's clrMap) is imported as observed; the stored variant is not restored.
{
  // A stated variant other than the default ground (DD-07b: light1 is the default now, so the stated one is dark2).
  const files = unzipSync(await toPptx(deck('dark2', [slides[0]])));
  const master =strFromU8(files['ppt/slideMasters/slideMaster1.xml']).replace(/<p:clrMap [^>]*\/>/, '<p:clrMap bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>');
  const imported = await fromPptx(zipSync({...files, 'ppt/slideMasters/slideMaster1.xml': strToU8(master)}));
  assert.equal(imported.design.variant, 'dark1', 'the edited map wins');
}

// 5. A stored variant that is not a variant invalidates its record (reported), and the import keeps the observed map.
{
  // DD-07b: a stated dark2 deck (light1 is the implied default ground now).
  const files = unzipSync(await toPptx(deck('dark2', [slides[0]])));
  const tag = Object.keys(files).find(name => /^ppt\/tags\/opfDocument\.xml$/.test(name));
  const xml = strFromU8(files[tag]), hex = xml.match(/val="([0-9A-F]+)"/)[1];
  const record = JSON.parse(Buffer.from(hex, 'hex').toString('utf8'));
  record.variant = 'purple';
  const tampered = xml.replace(hex, Buffer.from(JSON.stringify(record), 'utf8').toString('hex').toUpperCase());
  const diagnostics = [];
  const imported = await fromPptx(zipSync({...files, [tag]: strToU8(tampered)}), {onDiagnostic: d => diagnostics.push(d)});
  assert.ok(diagnostics.some(d => d.code === 'invalid-document-provenance' && /variant/.test(d.message)), JSON.stringify(diagnostics.map(d => d.code)));
  assert.equal(imported.design.variant, 'dark2', 'the observed map still gives dark2');
}

// 6. A variant is recorded only where the package's color maps cannot carry it, and that record brings it back.
{
  const records = files => {
    const found = {document: [], slides: []};
    for (const [name, bytes] of Object.entries(files)) {
      if (!/^ppt\/tags\/.+\.xml$/.test(name)) continue;
      for (const [, tag, hex] of strFromU8(bytes).matchAll(/<p:tag name="(OPF_DOCUMENT_V1|OPF_SLIDE_V1)" val="([0-9A-F]+)"/g)) {
        found[tag === 'OPF_DOCUMENT_V1' ? 'document' : 'slides'].push(JSON.parse(Buffer.from(hex, 'hex').toString('utf8')));
      }
    }
    return found;
  };
  // DD-07b swapped the two cases: studio's light1 is the engine default deck background now. A dark2 deck is not implied by the design: the
  // master's map carries the deck variant, as do the slides' own overrides.
  const carried = records(unzipSync(await toPptx(deck('dark2', slides.slice(0, 3)))));
  assert.equal(carried.document.length, 1);
  assert.equal(carried.document[0].variant, undefined, 'a deck variant the master map gives back is not recorded');
  assert.ok(carried.slides.every(record => record.variant === undefined), 'slide variants their overrides give back are not recorded');
  // light1 is implied by the design (import would drop it as the engine default), and a slide repeating the deck's variant writes no override:
  // neither map can say they were stated, so the records do.
  const statedLight1 = deck('light1', [slides[0], {title: 'Same as the deck', design: {variant: 'light1'}, text: 'Stated again on the slide.'}]);
  const files = unzipSync(await toPptx(statedLight1));
  const needed = records(files);
  assert.equal(needed.document[0].variant, 'light1', 'an implied deck variant is recorded');
  assert.deepEqual(needed.slides.map(record => record.variant).filter(Boolean), ['light1'], 'a slide variant equal to the deck variant is recorded');
  const imported = await fromPptx(zipSync(files));
  assert.equal(imported.design.variant, 'light1', 'the recorded deck variant returns');
  assert.deepEqual(imported.slides.map(slide => slide.design?.variant), [undefined, 'light1'], 'the recorded slide variant returns');
  const bare = await fromPptx(await toPptx(statedLight1, {provenance: false}));
  assert.equal(bare.design?.variant, undefined, 'without the record the maps alone lose the stated light1');
}

console.log('import-variants passed: light decks stay light, stated variants return, edited maps win, invalid records are reported, records only where maps cannot carry a variant.');
