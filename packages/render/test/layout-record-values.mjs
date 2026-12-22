// OPF 0.38 (title keys, opf#1690): every design value a gallery layout record keeps must change how the record draws. In the single order
// (slide > layout record > deck > theme) a record's value beats the deck's, so a value that only restates what the engine does without it
// blocks a deck's own value for nothing (decisions.md, "Title keys", row "Gallery record defaults"). For each record and each value of its
// design (each field of design.title, design.subtitle and design.titleSlide), the record is drawn with and without that value: its twelve
// template slides (layout-template-fixture.mjs), a slide with a title and subtitle only, and one slide per kind (picture, list, metric, text)
// with a block of that kind in every region that accepts it. A value whose removal leaves every slide byte-identical fails, unless it is an
// exception below with the decisions.md row that keeps it. The companion layout-record-defaults.mjs proves the values the branch dropped.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { layoutTemplate } from '@openpresentation/opf/composition';
import { toSvg } from '../dist/index.js';
import { payload, templateDeck } from './layout-template-fixture.mjs';

/** Values kept although no probe slide draws differently without them, each with the decisions.md row that keeps it. */
const KEPT = {
  // decisions.md, "Title keys", row "Gallery record defaults": `align: "start"` stays on the records that set it (a metric centers by
  // default, and a deck's centered body must not reach these title slides and beside layouts), although their probe slides draw the same; LH-200's cover-top and cover-middle keep the cover's.
  align: { value: 'start', records: ['agenda-beside', 'closing', 'cover', 'cover-middle', 'cover-split', 'cover-top', 'list-beside', 'section', 'section-picture'], row: 'Gallery record defaults' },
};

const PROBE_KINDS = ['image', 'list', 'metric', 'text'];
/** The probe slides of a record: title and subtitle only, then per kind a block in every region that accepts it. */
function probeSlides(id, record) {
  const regions = layoutTemplate(record).regions.filter((region) => region.name !== 'title' && region.name !== 'subtitle');
  const slides = [{ layout: id, title: 'Probe title', subtitle: 'Probe subtitle' }];
  for (const kind of PROBE_KINDS) {
    const accepting = regions.filter((region) => region.accepts.includes(kind));
    if (accepting.length) slides.push({ layout: id, title: `Probe ${kind}`, blocks: accepting.map((region, index) => ({ region: region.name, ...payload(kind, index, 'short') })) });
  }
  return slides;
}

function draw(id, record) {
  const { deck } = templateDeck(id);
  deck.catalogs.custom.layouts[id] = record;
  deck.slides.push(...probeSlides(id, record));
  return toSvg(deck, { trace: true });
}

const STYLE_OBJECTS = new Set(['title', 'subtitle', 'titleSlide']);
const valuesOf = (design) => Object.entries(design).flatMap(([key, value]) => (STYLE_OBJECTS.has(key) && value && typeof value === 'object' ? Object.keys(value).map((field) => [key, field]) : [[key]]));
const without = (design, [key, field]) => {
  const next = structuredClone(design);
  if (field === undefined) delete next[key];
  else {
    delete next[key][field];
    if (!Object.keys(next[key]).length) delete next[key];
  }
  return next;
};

const redundant = [];
const used = new Set();
let checked = 0;
for (const [id, record] of Object.entries(gallery.layouts)) {
  if (!record.design) continue;
  const base = draw(id, record);
  for (const path of valuesOf(record.design)) {
    const value = path.length === 1 ? record.design[path[0]] : record.design[path[0]][path[1]];
    const svgs = draw(id, { ...record, design: without(record.design, path) });
    checked += 1;
    if (svgs.some((svg, index) => svg !== base[index])) continue;
    const kept = path.length === 1 && KEPT[path[0]];
    if (kept && kept.value === value && kept.records.includes(id)) {
      used.add(`${path[0]} ${id}`);
      continue;
    }
    redundant.push(`${id}: design.${path.join('.')} ${JSON.stringify(value)}`);
  }
}
assert.deepEqual(redundant, [], `These record values change no drawing; drop them (a record value beats the deck's) or name the decisions.md row that keeps them in KEPT:\n${redundant.join('\n')}`);
// The exceptions are exact: each names a record that sets the value and draws the same without it.
for (const [key, { records }] of Object.entries(KEPT)) for (const id of records) assert.ok(used.has(`${key} ${id}`), `KEPT ${key}: ${id} no longer sets the value, or it changes a drawing now; remove it from KEPT`);
console.log(`layout-record-values: ok (${checked} record values each change a drawing or are kept by a decisions.md row)`);
