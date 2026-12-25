// #1905: the export writes the preview's place of every combo label as that label's own position, and an import still reads the author's words.
import assert from 'node:assert/strict';
import { strFromU8, unzipSync } from 'fflate';
import { fromPptx, toPptx } from '@openpresentation/opf-pptx';

const chart = extra => ({ type: 'combo', dataLabels: 'all', data: { columns: ['Quarter', 'Revenue', 'Plan'], rows: [['Q1', 12, 13], ['Q2', 15, 15], ['Q3', 22, 20], ['Q4', 18, 19]] }, ...extra });
const read = async slideChart => {
  const bytes = await toPptx({ name: 'Combo', language: 'en-US', slides: [{ title: 'Revenue and plan', chart: slideChart }] }, { seed: 1 });
  const entries = unzipSync(new Uint8Array(bytes)), part = Object.keys(entries).find(name => /charts\/chart\d+\.xml$/.test(name));
  const xml = strFromU8(entries[part]);
  const series = [...xml.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(([ser]) => ({
    own: [...ser.matchAll(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g)].map(([label]) => ({ index: Number(/<c:idx val="(\d+)"/.exec(label)[1]), position: /dLblPos val="(\w+)"/.exec(label)[1] })),
    rest: /dLblPos val="(\w+)"/.exec(ser.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g, ''))?.[1],
  }));
  return { bytes, series };
};

const { bytes, series: [columns, line] } = await read(chart());
assert.deepEqual(columns.own.map(label => label.index), [0, 1, 2, 3], 'every column label has its own place');
assert.equal(new Set(columns.own.map(label => label.position)).size, 1);
assert.notEqual(columns.own[0].position, 'outEnd');
assert.equal(columns.rest, 'outEnd', 'the series keeps the default');
assert.equal(line.rest, 't');
for (const provenance of [undefined, 'ignore']) {
  const imported = await fromPptx(bytes, provenance ? { provenance } : {});
  assert.equal(imported.slides[0].chart.dataLabels, 'all', 'the places are not read as the author\'s');
}

const written = await read(chart({ dataLabels: { position: 'inside-end' } }));
assert.ok(written.series.every(ser => ser.own.length === 0), 'a position the author names is kept');
console.log('#1905 combo label places: ok');
