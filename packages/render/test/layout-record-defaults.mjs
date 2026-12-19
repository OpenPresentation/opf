// OPF 0.38 (title keys, opf#1690): a gallery layout record drops a design value only when it restates what the engine uses without it
// (decisions.md, "Title keys", row "Gallery record defaults"). In the single order (slide > layout record > deck > theme) a record's value
// beats the deck's, so a record that kept a default would block a deck's own value; a record that dropped a value the engine does not use
// by itself would change its drawing. This test pins every value the records set on main before the title keys (a743b20b7) and dropped
// since, in its 0.38 form: each record's template slides (layout-template-fixture.mjs, twelve per record) draw byte-identical SVG with the
// value added back. It caught agenda-beside's imageFit "cover", which is not that layout's engine value (its pictures were contained),
// so agenda-beside keeps it. A value dropped to change a drawing on purpose belongs in decisions.md, not here.
// The template slides set no deck surface. The records drop surface "none" so that a deck's own surface still reaches them, as it did under
// 0.37's order (decisions.md, "The four records' cards"; title-keys.test.mjs composes them under a deck's surface "card"). This test covers
// only drawings without one.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { toSvg } from '../dist/index.js';
import { templateDeck } from './layout-template-fixture.mjs';

const START = { title: { align: 'start' } };
/** The design values main's records set and the current records do not (0.38 form: a record's design.titleAlignment is design.title.align). */
const DROPPED = {
  'agenda-beside': START,
  closing: START,
  comparison: { surface: 'none' },
  cover: START,
  'cover-split': { ...START, image: { fit: 'cover' } },
  dashboard: { surface: 'none' },
  faq: { surface: 'none' },
  'list-beside': START,
  'metrics-beside': START,
  numbers: START,
  process: { surface: 'none' },
  section: START,
  'section-picture': { ...START, image: { fit: 'cover' } },
  statement: START,
};

const withValues = (design = {}, values) => ({ ...design, ...values, ...(values.title ? { title: { ...design.title, ...values.title } } : {}) });
const draw = (id, record) => {
  const { keys, deck } = templateDeck(id);
  deck.catalogs.custom.layouts[id] = record;
  return { keys, svgs: toSvg(deck, { trace: true }) };
};

let slides = 0;
for (const [id, values] of Object.entries(DROPPED)) {
  const record = gallery.layouts[id];
  assert.ok(record, `${id} is a gallery layout`);
  for (const [key, value] of Object.entries(values)) {
    if (key === 'title') for (const field of Object.keys(value)) assert.equal(record.design?.title?.[field], undefined, `${id} sets design.title.${field} again: remove it from DROPPED`);
    else assert.equal(record.design?.[key], undefined, `${id} sets design.${key} again: remove it from DROPPED`);
  }
  const current = draw(id, record);
  const restored = draw(id, { ...record, design: withValues(record.design, values) });
  for (const [index, key] of current.keys.entries()) {
    assert.equal(restored.svgs[index], current.svgs[index], `${key}: the record draws the same with ${JSON.stringify(values)}`);
    slides += 1;
  }
}
console.log(`layout-record-defaults: ok (${Object.keys(DROPPED).length} records, ${slides} slides)`);
