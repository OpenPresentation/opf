// The raster path draws the Indic, Thai and Lao lines as resvg shapes them, and they equal HarfBuzz's own outlines (harfbuzzjs, the
// browser's shaper). Until resvg 0.50 it lost advances inside a cluster (opf-render#189), so OPF pinned every cluster itself; these
// are the lines that showed it, with a Thai leading vowel kerned to its consonant and the Thai sara am.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import * as hb from 'harfbuzzjs';
import {toPng} from '../dist/index.js';
import {dropScriptTextLength, pinScriptClusters} from '../dist/raster-text.js';
import {loadCorpora, loadFaces} from '../scripts/script-corpora.mjs';

const corpora = await loadCorpora();
const {faces} = await loadFaces();
const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const faceOf = script => faces.find(face => face.scripts.includes(script) && face.weight === 400 && !face.italic);
const sample = (script, id) => ({script, ...corpora.groups.find(group => group.script === script).samples.find(item => item.id === id)});
const lines = [
  {script: 'Thai', id: 'issue-189', lang: 'th', text: 'รายได้เติบโตในทุกภูมิภาค'},
  sample('Thai', 'thai-digits'), sample('Laoo', 'laoo-words'), sample('Taml', 'taml-pulli'), sample('Telu', 'telu-zwnj'),
  sample('Thai', 'thai-title'), sample('Thai', 'thai-sara-am'),
  sample('Thai', 'thai-no-spaces'),
];

// Where the lines start. At a whole pixel a stem of the 25 px Thai line falls exactly on a sample boundary, where 0.0002 px decides ten pixels.
const START = 10.03;

// HarfBuzz's pen at the start of each cluster (UTF-16 offset), and its glyphs as outlines, for `text` at `size` from x = 10.
function harfBuzz(face, text, lang, size, y) {
  const buffer = new hb.Buffer();
  buffer.addText(text); buffer.guessSegmentProperties(); buffer.setLanguage(lang);
  hb.shape(face.hbFont, buffer);
  const infos = buffer.getGlyphInfos(), positions = buffer.getGlyphPositions(), scale = size / face.hbFace.upem;
  const starts = new Map();
  let x = START, paths = '';
  for (const [index, info] of infos.entries()) {
    if (!starts.has(info.cluster)) starts.set(info.cluster, x);
    const outline = face.hbFont.glyphToPath(info.codepoint);
    if (outline) paths += `<path transform="translate(${(x + positions[index].xOffset * scale).toFixed(3)} ${(y - positions[index].yOffset * scale).toFixed(3)}) scale(${scale} ${-scale})" d="${outline}"/>`;
    x += positions[index].xAdvance * scale;
  }
  return {starts, paths, width: x - START};
}

let drawnLines = 0;
for (const size of [25, 60]) {
  const width = size * 30, height = Math.round(size * 2.4), y = Math.round(size * 1.6);
  for (const line of lines) {
    drawnLines++;
    const face = faceOf(line.script);
    const reference = harfBuzz(face, line.text, line.lang, size, y);
    const label = `${line.script} ${line.id} at ${size} px`;
    const source = `<text x="${START}" y="${y}" font-family="${face.family}" font-size="${size}" lang="${line.lang}" xml:space="preserve" fill="#000">${escape(line.text)}</text>`;
    assert.equal(await pinScriptClusters(source, {fontFiles: [face.file]}), source, `${label}: the text is left to resvg`);
    // toSvg writes the line's width as textLength, which resvg misreads for these scripts: the raster copy leaves it out.
    const pinned = source.replace(' fill=', ` textLength="${reference.width.toFixed(3)}" lengthAdjust="spacingAndGlyphs" fill=`);
    assert.equal(dropScriptTextLength(pinned), source, `${label}: no textLength reaches resvg`);
    // The raster draws the line as HarfBuzz's outlines through the same resvg: no channel off by more than 64, mean under 0.01.
    const options = {fonts: {fontFiles: [face.file], useBundledFonts: false}};
    const [drawn, outlines] = await Promise.all([
      toPng(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${pinned}</svg>`, options),
      toPng(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${reference.paths}</g></svg>`, options),
    ]);
    const [a, b] = await Promise.all([sharp(drawn).greyscale().raw().toBuffer(), sharp(outlines).greyscale().raw().toBuffer()]);
    let sum = 0, large = 0;
    for (let index = 0; index < a.length; index++) { const difference = Math.abs(a[index] - b[index]); sum += difference; if (difference > 64) large++; }
    assert.ok(large === 0 && sum / a.length < 0.01, `${label}: the raster is HarfBuzz's (${large} values off by more than 64, mean ${(sum / a.length).toFixed(4)})`);
  }
}
console.log(`Raster cluster context: ${lines.length} lines (${drawnLines} drawings) at 25 and 60 px, drawn by resvg like HarfBuzz's outlines.`);
