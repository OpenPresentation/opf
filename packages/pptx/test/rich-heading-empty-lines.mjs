// A tagged heading needs a text shape even for a line with no runs.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {fromPptx, toPptx} from '../src/index.js';

const options = {catalogs: [gallery]};
const heading = [{text: 'Alpha\n\nBeta', bold: true}];
const fields = ['title', 'subtitle', 'tag'];
const slides = fields.map(field => ({layout: 'cover', title: 'Title', subtitle: 'Subtitle', [field]: heading}));
const bytes = await toPptx({name: 'Test', language: 'en-US', slides}, options);
const files = unzipSync(bytes);
const imported = await fromPptx(bytes, options);
for (const [i, field] of fields.entries()) {
  const xml = strFromU8(files[`ppt/slides/slide${i + 1}.xml`]);
  const lines = [...xml.matchAll(/name="OPF heading ([^"]+) line (\d+)"/g)].filter(match => match[1].endsWith(`.${field}`));
  // The native title and subtitle may use one box with fixed breaks. The
  // per-line tag needs all three shapes, including the empty middle line.
  assert.deepEqual(lines.map(match => Number(match[2])), field === 'tag' ? [0, 1, 2] : [0]);
  const value = imported.slides[i][field];
  const text = Array.isArray(value) ? value.map(run => typeof run === 'string' ? run : run.text).join('') : value;
  assert.equal(text, heading[0].text);
}
