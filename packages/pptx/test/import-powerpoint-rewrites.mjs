// I6 (decks study, native testing): a PowerPoint save rewrites parts of an OPF export without changing what they show. The importer
// normalizes those rewrites before it compares the native evidence with the records, on import only, so that each normalization is the
// identity on the exporter's own output and no export byte moves:
// 1. a chart's cached format code on a series whose labels are hidden, rewritten to `General` (and `$` re-spelled as `\$`, opf#385):
//    the series takes back the code its column has in the record (src/data-provenance.js seriesCodesFromRecord);
// 2. a line break in a cached category, written LF by the export and CR LF by the save (canonicalValue): a chart highlight that names
//    the category returns;
// 3. a table's shared cell edges, which the save leaves as one line, the left or upper cell's: a cell without its own line takes its
//    neighbor's (sharedEdges);
// 4. a picture crop's zero edges, which the save drops, and the element when no edge is left (document-provenance.js withCropEdges);
// 5. the whitespace the export writes inside a back picture, which the save removes (withPictureSpaces).
// Each case is written by hand in the form PowerPoint writes (the native-testing notes). A real change still counts: another code, a
// `General` code on a series whose labels show values, another line on a shared edge, another crop. One case stays open (an export
// change, so a reseal decision): two cells whose styles state different lines for their shared edge. Its current result is pinned below
// so the export change flips it on purpose. The last section pins the export bytes of the four decks: the importer's normalizations change no export.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';
import {chartEvidence, seriesCodesFromRecord} from '../dist/data-provenance.js';
import {breaksChart, decks, exportDecks, formatsChart, ruledTable} from './helpers/powerpoint-rewrite-decks.mjs';

const read = async files => {
  const diagnostics = [];
  const imported = await fromPptx(zipSync(files), {onDiagnostic: item => diagnostics.push(item)});
  return {imported, diagnostics};
};
const codes = diagnostics => diagnostics.map(item => item.code).filter(code => /provenance-changed|reference-changed/.test(code));
const edit = (files, pattern, change) => {
  const next = {...files};
  let count = 0;
  for (const path of Object.keys(files).filter(name => pattern.test(name))) {
    const before = strFromU8(files[path]), after = change(before);
    if (after !== before) { next[path] = strToU8(after); count++; }
  }
  return {files: next, count};
};
const CHART = /^ppt\/charts\/chart\d+\.xml$/, SLIDE = /^ppt\/slides\/slide\d+\.xml$/;

const exported = await exportDecks(toPptx);
let checks = 0;

// 1. Chart caches. PowerPoint's save re-spells the `$` code and rewrites the code of a series whose labels are hidden to `General`.
{
  const files = unzipSync(exported.charts);
  const chartPaths = Object.keys(files).filter(path => CHART.test(path)).sort();
  assert.equal(chartPaths.length, 2);
  const [hidden, labeled] = chartPaths;
  assert.match(strFromU8(files[hidden]), /<c:showVal val="0"\/>/, 'the first chart hides its value labels');
  assert.doesNotMatch(strFromU8(files[hidden]), /<c:showVal val="1"\/>/);
  assert.match(strFromU8(files[labeled]), /<c:showVal val="1"\/>/, 'the second chart shows its value labels');
  assert.doesNotMatch(strFromU8(files[hidden]), /<c:formatCode>General<\/c:formatCode>/, 'the export writes each column code, never General, on these series');
  // PowerPoint's form: the first series' code re-spelled, the second rewritten to General, where the labels are hidden.
  const powerPointSave = xml => {
    let series = 0;
    return xml.replace(/<c:formatCode>([^<]*)<\/c:formatCode>/g, (_match, code) => `<c:formatCode>${series++ === 0 ? code.replace(/^\$/, '\\$') : 'General'}</c:formatCode>`);
  };
  const {files: saved, count} = edit(files, new RegExp(`^${hidden}$`), powerPointSave);
  assert.equal(count, 1);
  const {imported, diagnostics} = await read(saved);
  assert.deepEqual(codes(diagnostics), [], 'no chart-data-provenance-changed');
  assert.deepEqual(imported.slides[0].chart.data, formatsChart.data, 'the authored data and formats return');
  checks += 3;

  // The same rewrite on the series whose labels show values is a change: their code is on the slide.
  const shown = await read(edit(files, new RegExp(`^${labeled}$`), powerPointSave).files);
  assert.deepEqual(codes(shown.diagnostics), ['chart-data-provenance-changed'], 'General on a series that shows its values is a change');
  // A code changed to another code is a change on any series, labels hidden or not.
  const recoded = await read(edit(files, new RegExp(`^${hidden}$`), xml => xml.replace(/(<c:ser>[\s\S]*?<c:formatCode>)[^<]*(<\/c:formatCode>)/, '$10.00$2')).files);
  assert.deepEqual(codes(recoded.diagnostics), ['chart-data-provenance-changed'], 'another code is a change');
  assert.deepEqual(recoded.imported.slides[0].chart.data.columns[1], {name: 'Plan', format: '0.00'}, 'the chart imports the code its cache now shows');
  // A value edited after the save is a data change.
  const revalued = await read(edit(saved, new RegExp(`^${hidden}$`), xml => xml.replace('<c:v>120</c:v>', '<c:v>121</c:v>')).files);
  assert.deepEqual(codes(revalued.diagnostics), ['chart-data-provenance-changed']);
  checks += 4;

  // seriesCodesFromRecord on its own: only General, only on series without value labels, only by a name the record holds.
  const series = (name, code, labels = '') => `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>${name}</c:v></c:pt></c:strCache></c:strRef></c:tx>${labels}<c:val><c:numRef><c:numCache><c:formatCode>${code}</c:formatCode><c:pt idx="0"><c:v>12</c:v></c:pt></c:numCache></c:numRef></c:val></c:ser>`;
  const part = (body, axis = '0') => `<c:chartSpace><c:chart><c:plotArea><c:barChart>${body}</c:barChart><c:valAx><c:numFmt formatCode="0" sourceLinked="${axis}"/></c:valAx></c:plotArea></c:chart></c:chartSpace>`;
  const recorded = new Map([['Plan', '0.0']]);
  const hiddenLabels = '<c:dLbls><c:showVal val="0"/></c:dLbls>', shownLabels = '<c:dLbls><c:showVal val="1"/></c:dLbls>';
  assert.equal(seriesCodesFromRecord(part(series('Plan', 'General', hiddenLabels)), recorded), part(series('Plan', '0.0', hiddenLabels)), 'hidden labels: the recorded code');
  assert.equal(seriesCodesFromRecord(part(series('Plan', 'General')), recorded), part(series('Plan', '0.0')), 'no labels at all: the recorded code');
  for (const [label, xml] of [
    ['labels that show values', part(series('Plan', 'General', shownLabels))],
    ['group labels that show values', part(`${series('Plan', 'General')}<c:dLbls><c:showVal val="1"/></c:dLbls>`)],
    ['a code that is not General', part(series('Plan', '0.00', hiddenLabels))],
    ['a series the record does not name', part(series('Forecast', 'General', hiddenLabels))],
    ['an axis that shows the cached code', part(series('Plan', 'General', hiddenLabels), '1')]
  ]) {
    assert.equal(seriesCodesFromRecord(xml, recorded), xml, `${label}: unchanged`);
    checks++;
  }
  // The identity on the exporter's own output: every export part hashes the same with and without it.
  for (const path of chartPaths) assert.equal(chartEvidence(seriesCodesFromRecord(strFromU8(files[path]), new Map([['Plan', '$#,##0'], ['Actual', '#,##0" units"']]))), chartEvidence(strFromU8(files[path])));
  checks += 4;
}

// 2. A category with a line break, cached CR LF by the save: the highlight that names it returns.
{
  const files = unzipSync(exported.breaks);
  const {files: saved, count} = edit(files, CHART, xml => xml.replace(/<c:v>([^<]*)\n([^<]*)<\/c:v>/g, '<c:v>$1&#13;\n$2</c:v>'));
  assert.equal(count, 1, 'the cached categories carry their line breaks');
  const {imported, diagnostics} = await read(saved);
  assert.deepEqual(codes(diagnostics), []);
  assert.deepEqual(imported.slides[0].chart.highlight, breaksChart.highlight, 'the highlight returns');
  assert.deepEqual(imported.slides[0].chart.data, breaksChart.data);
  // A category renamed after the save is a change.
  const renamed = await read(edit(saved, CHART, xml => xml.replace('Search&#13;\nqueries', 'Search&#13;\nterms')).files);
  assert.deepEqual(codes(renamed.diagnostics), ['chart-data-provenance-changed']);
  checks += 5;
}

// 3. Shared table edges. The save leaves each shared edge as one line, the left or upper cell's: the right cell's a:lnL and the lower
// cell's a:lnT go, and every a:gridCol and a:tr gains its a16 identity extension (handled since opf-pptx#241).
{
  const files = unzipSync(exported.tables);
  const slides = Object.keys(files).filter(path => SLIDE.test(path)).sort();
  const cellsOf = xml => [...xml.matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)].map(match => [...match[0].matchAll(/<a:tc\b[\s\S]*?<\/a:tc>/g)].map(cellMatch => cellMatch[0]));
  const lineOf = (tc, side) => tc.match(new RegExp(`<a:${side}\\b[^>]*?(?:/>|>[\\s\\S]*?</a:${side}>)`))?.[0];
  const ids = xml => xml.replace(/<a:gridCol w="(\d+)"\/>/g, (_match, width) => `<a:gridCol w="${width}"><a:extLst><a:ext uri="{9D8B030D-6E8A-4147-A177-3AD203B41FA5}"><a16:colId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" val="1000"/></a:ext></a:extLst></a:gridCol>`);
  // PowerPoint's form of a table: each shared edge one line, the left or upper cell's.
  const oneLine = xml => {
    const rows = cellsOf(xml);
    let next = xml, dropped = 0;
    rows.forEach((row, r) => row.forEach((tc, c) => {
      let saved = tc;
      for (const [edge, shared] of [['lnL', c > 0], ['lnT', r > 0]]) {
        const own = shared && lineOf(saved, edge);
        if (own) { saved = saved.replace(own, ''); dropped++; }
      }
      next = next.replace(tc, saved);
    }));
    assert.ok(dropped > 0);
    return ids(next);
  };
  const disagreeing = xml => {
    const rows = cellsOf(xml), side = (tc, edge) => lineOf(tc, edge)?.replace(/a:ln[LRTB]\b/g, 'a:ln');
    return rows.reduce((sum, row, r) => sum + row.filter((tc, c) => (c > 0 && side(row[c - 1], 'lnR') !== side(tc, 'lnL')) || (r > 0 && side(rows[r - 1][c], 'lnB') !== side(tc, 'lnT'))).length, 0);
  };
  const [ruled, mixed] = slides.map(path => strFromU8(files[path]));
  assert.equal(disagreeing(ruled), 0, 'the ruled table states one agreeing line for every shared edge');
  assert.ok(disagreeing(mixed) > 0, 'the mixed table states two different lines for some shared edges');
  const saved = {...files, [slides[0]]: strToU8(oneLine(ruled)), [slides[1]]: strToU8(oneLine(mixed))};
  const {imported, diagnostics} = await read(saved);
  const tableCodes = (items, slide) => items.filter(item => /^table-/.test(item.code) && item.path?.startsWith(`slides.${slide}.`)).map(item => item.code);
  assert.deepEqual(tableCodes(diagnostics, 0), [], 'the ruled table keeps its record');
  assert.deepEqual(imported.slides[0].table.columns, ruledTable.columns, 'its column formats return');
  assert.deepEqual(imported.slides[0].table.rows, ruledTable.rows, 'its authored cells return');
  // A save that leaves both lines, each the left or upper cell's, is the export itself for an agreeing table.
  const both = await read({...files, [slides[0]]: strToU8(ids(ruled))});
  assert.deepEqual(imported.slides[0].table, both.imported.slides[0].table);
  // Open (an export defect, a reseal decision): where the export states two different lines, the save keeps one and the cells it
  // dropped read as edited, so the mixed table's authored borders do not all return.
  assert.deepEqual(tableCodes(diagnostics, 1), ['table-data-provenance-changed'], 'open: two cells with different lines on a shared edge');
  // Another line on a shared edge after the save is an edit.
  const recolored = oneLine(ruled).replace(/(<a:lnR\b[^>]*>[\s\S]*?<a:srgbClr val=")[0-9A-F]{6}/, '$1FF0000');
  assert.notEqual(recolored, oneLine(ruled));
  const edited = await read({...files, [slides[0]]: strToU8(recolored)});
  assert.deepEqual(tableCodes(edited.diagnostics, 0), ['table-data-provenance-changed'], 'a recolored shared edge is an edit');
  checks += 8;
}

// 4. Picture crops. The save drops a crop's zero edges, and the element when no edge is left.
{
  const files = unzipSync(exported.backgrounds);
  const slides = Object.keys(files).filter(path => SLIDE.test(path)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)[1]) - Number(/(\d+)\.xml$/.exec(b)[1]));
  const [cropped, uncropped, back] = slides.map(path => strFromU8(files[path]));
  assert.match(cropped, /<p:bg>[\s\S]*<a:srcRect l="\d+" r="\d+"\/>/, 'a cropped fill writes its nonzero edges');
  assert.match(uncropped, /<p:bg>[\s\S]*<a:srcRect\/>/, 'an uncropped fill writes an empty crop');
  assert.match(back, /<p:pic>[\s\S]*<a:srcRect l="\d+" t="0" r="\d+" b="0"\/>/, 'a back picture writes all four edges');
  const dropZeroEdges = xml => xml.replace(/<a:srcRect\b([^>]*)\/>/g, (_match, attributes) => {
    const kept = attributes.replace(/\s[ltrb]="0"/g, '');
    return kept.trim() ? `<a:srcRect${kept}/>` : '';
  });
  const background = (imported, index) => imported.slides[index].design?.background;
  // The fill and the back picture with their zero edges and empty crops dropped, the back picture's whitespace kept.
  const saved = Object.fromEntries(slides.map(path => [path, strToU8(dropZeroEdges(strFromU8(files[path])))]));
  assert.notEqual(strFromU8(saved[slides[1]]), uncropped);
  assert.notEqual(strFromU8(saved[slides[2]]), back);
  const {imported, diagnostics} = await read({...files, ...saved});
  assert.deepEqual(codes(diagnostics), [], 'no design-reference-changed');
  // The picture itself imports as its bytes (a data: URI, I4); the background's other keys return as authored.
  const withoutSource = ({image: {src, ...picture}, ...rest}) => ({...rest, picture, source: /^data:image\/png;base64,/.test(src)});
  for (const index of [0, 1, 2]) assert.deepEqual(withoutSource(background(imported, index)), withoutSource({image: {...decks.backgrounds.slides[index].design.background.image, src: 'data:image/png;base64,'}}));
  // Another crop is a change.
  const recropped = await read({...files, [slides[0]]: strToU8(cropped.replace(/<a:srcRect l="(\d+)"/, '<a:srcRect l="1000"'))});
  assert.deepEqual(codes(recropped.diagnostics), ['design-reference-changed']);
  // The save also removes the whitespace the export writes inside the back picture.
  assert.match(back, /<p:pic>\s+<p:nvPicPr>/, 'the export writes whitespace inside the back picture');
  const spaceless = dropZeroEdges(back).replace(/>\s+</g, '><');
  const stripped = await read({...files, [slides[2]]: strToU8(spaceless)});
  assert.deepEqual(codes(stripped.diagnostics), [], 'whitespace inside a back picture');
  assert.deepEqual(withoutSource(background(stripped.imported, 2)), withoutSource({image: {...decks.backgrounds.slides[2].design.background.image, src: 'data:image/png;base64,'}}));
  // Another crop of it is still a change.
  const moved = await read({...files, [slides[2]]: strToU8(spaceless.replace(/(<p:pic>[\s\S]*?<a:srcRect l=")\d+"/, (_all, start) => `${start}1000"`))});
  assert.deepEqual(codes(moved.diagnostics), ['design-reference-changed']);
  checks += 12;
}

// 5. No export byte moves: the four decks export as before the importer's normalizations (measured on the base of this change and on
// this change). A later change that moves these bytes on purpose re-pins them in that change and says why.
{
  const BEFORE = {
    // Following PowerPoint's background styles re-pinned all four: grays are changes of a theme role, text on a fill that stays names its slot,
    // and a slide's plain background is the master's. Each color is the one it was (color-map-follow.mjs).
    // Chart theme fonts: chart text names the theme's body font slots (+mn-lt, +mn-ea, +mn-cs) in place of the face, so a theme font
    // change reaches it; only typeface values in the chart parts moved (charts, breaks).
    // The visual review's wider bars re-pinned charts and breaks: only a chart's gap width moved (80, was 150).
    // opf#1847: a chart that states colors or shown data labels gets a data record; the slides and charts keep their content.
    // The gap under the category names (c:lblOffset 0) re-pinned charts and breaks: one element more in a chart's category axis.
    // opf#1536: a chart without a legend and labels states its plot area too: one manual layout in chart1.xml.
    charts: 'a629daacc7c7f3dbfd7b7735df22dee7726efc9e3780155d14248a2f0ac18bf4',
    // FR-20 (E5): the categories' written line breaks start new lines, so the plot's manual layout leaves them two lines (c:h 0.8446 to
    // 0.7973); nothing else in the deck moves.
    breaks: '344c81eeb57449440923b43954a32fe666b36e8478bb8b3bd0eb6966706efe3d',
    tables: '707701145e0b02b1ed9c88dcebc6fa94e122ef7b4e5e8c5de828f242d3ffd91e',
    // OPF 0.40 re-pinned backgrounds: only the stored slide records (ppt/tags) moved, to the new background form; every slide part is the same.
    backgrounds: '57f4dc4bf45cc649a74f47e0f90e65a73a992bf12d6fc971fba7c52c52e5a70e'
  };
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  assert.deepEqual(Object.fromEntries(Object.entries(exported).map(([name, bytes]) => [name, sha(bytes)])), BEFORE);
  checks++;
}

console.log(`import-powerpoint-rewrites passed (${checks} checks): saved chart caches, CR LF categories, shared table edges and zero crop edges and back pictures keep their records; one open case pinned.`);
