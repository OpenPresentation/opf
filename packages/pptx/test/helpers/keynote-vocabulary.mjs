// A closed comparison view for the sealed native-17 Keynote fixture only.
// Original archive bytes and original whole-model fingerprints remain authority.
import assert from 'node:assert/strict';

export const formerListNames = value => Array.isArray(value) ? value.map(formerListNames) : value && typeof value === 'object'
  ? Object.fromEntries(Object.entries(value).map(([key, entry]) => key === 'list' && Array.isArray(entry) ? ['items', formerListNames(entry)]
    : key === 'numbering' && entry === 'numbers' ? [key, 'arabic'] : [key, formerListNames(entry)])) : value;

export function historicalKeynoteVocabulary(document) {
  const original = JSON.stringify(document), historical = structuredClone(document);
  assert.deepEqual(Object.keys(historical.design.footer).sort(), ['end', 'start']);
  historical.design.footer = Object.fromEntries(Object.entries(historical.design.footer).map(([key, value]) => [key === 'start' ? 'left' : 'right', value]));
  let cells = 0;
  for (const slideIndex of [11, 12]) {
    const table = historical.slides[slideIndex].blocks[0].table;
    assert.equal(table.columns.length, 2);
    assert.equal(table.rows.length, 2);
    for (const row of table.rows) assert.equal(row.length, 2);
    for (const cell of [...table.columns, ...table.rows.flat()]) {
      assert.equal(cell.style.align, 'start');
      cells++;
      // FR-15: a cell's text place is verticalAlign; the sealed fingerprints hold 0.37's style.anchor, right after align.
      assert.equal(cell.style.verticalAlign, 'top');
      assert.equal('anchor' in cell.style, false);
      // OPF 0.38 (cleanup B, B7 and B8): a cell's padding and borders name the logical sides start and end; the sealed fingerprints hold
      // left and right, in the order the importer then wrote them (padding top, right, bottom, left; borders left, right, top, bottom).
      for (const [key, order] of [['padding', ['top', 'right', 'bottom', 'left']], ['borders', ['left', 'right', 'top', 'bottom']]]) {
        const sides = cell.style[key], physical = {...sides, left: sides.start, right: sides.end};
        delete physical.start; delete physical.end;
        assert.deepEqual(Object.keys(physical).sort(), [...order].sort());
        cell.style[key] = Object.fromEntries(order.map(side => [side, physical[side]]));
      }
      const { verticalAlign, ...style } = cell.style;
      cell.style = Object.fromEntries(Object.entries(style).flatMap(([key, value]) => key === 'align' ? [['align', 'left'], ['anchor', verticalAlign]] : [[key, value]]));
    }
  }
  // opf#1479: Keynote wrote the two pictures' object names as their descriptions; the sealed fingerprints hold them as alt text.
  for (const [slideIndex, alt] of [[7, 'OPF image 1'], [8, 'OPF image 2']]) {
    // OPF 0.40: a picture's fit is inside `image`; the sealed fingerprints hold it beside it.
    const block = historical.slides[slideIndex].blocks.find(entry => entry.image), {fit, ...image} = block.image;
    assert.equal('alt' in image, false);
    block.image = {...image, alt};
    if (fit !== undefined) block.fit = fit;
  }
  // OPF 0.38 (B10): a chart that shows no data labels says dataLabels "none"; the sealed fingerprints hold false.
  let charts = 0;
  const walk = value => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== 'object') return;
    if (value.dataLabels === 'none') { value.dataLabels = false; charts++; }
    Object.values(value).forEach(walk);
  };
  walk(historical.slides);
  assert.equal(charts, 2, 'The two unlabeled charts');
  // OPF 0.39: a list's entries are `list` and the 1, 2, 3 style is `numbers`; the sealed fingerprints hold `items` and `arabic`, in the same places.
  historical.slides = historical.slides.map(formerListNames);
  // OPF 0.40: a background of one color is that color; the sealed fingerprints hold { type: 'solid', color }.
  let backgrounds = 0;
  for (const {design} of [historical, ...historical.slides]) if (typeof design?.background === 'string') { design.background = {type: 'solid', color: design.background}; backgrounds++; }
  assert.ok(backgrounds > 0, 'The backgrounds of the slides');
  assert.equal(cells, 12, 'Only twelve known typed cell alignments and their twelve anchors change; two footer keys make twenty-six slots');
  assert.equal(JSON.stringify(document), original, 'The actual current import remains unchanged');
  return historical;
}
