// OPF 0.40 (opf#1953): the preview draws a table's look, its highlighted columns, its gap and the icons in its cells.
import assert from 'node:assert/strict';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {gallery} from '@openpresentation/gallery';
import {ensureIcons} from '@openpresentation/opf/composition';
import {toSvg} from '../dist/index.js';

const icons = galleryIconSets(), catalogs = [gallery, icons];
const columns = ['Plan', 'Free', 'Pro'], rows = [['Seats', 'One', 'Ten'], ['Decks', 'Five', 'Fifty'], ['Help', 'Forum', 'Phone']];
const draw = async (table, deck = {}) => {
  const input = {name: 'T', language: 'en', ...deck, slides: [{title: 'A table', table}]};
  await ensureIcons(input, {catalogs});
  return toSvg(input, 1, {catalogs: [gallery], trace: true});
};
const rects = svg => [...svg.matchAll(/<rect\b[^>]*data-opf-path="slides\.0\.table\.(columns|rows)[^"]*"[^>]*>/g)].map(match => match[0]);
const fillAt = (svg, path) => rects(svg).find(rect => rect.includes(`"slides.0.table.${path}"`))?.match(/fill="([^"]+)"/)[1];
const lines = svg => (svg.match(/<line\b/g) ?? []).length;

const plainLines = await draw({columns, rows});
assert.equal(await draw({style: 'lines', columns, rows}), plainLines, 'the look a table has by default is named, not changed');

const banded = await draw({style: 'banded', columns, rows});
assert.equal(lines(banded), 0);
assert.notEqual(fillAt(banded, 'rows.0.0'), 'none');
assert.equal(fillAt(banded, 'rows.1.0'), 'none');
assert.equal(fillAt(banded, 'rows.2.0'), fillAt(banded, 'rows.0.0'));
assert.equal(await draw({columns, rows}, {design: {table: 'banded'}}), banded, 'design.table draws as table.style');

assert.ok(lines(await draw({style: 'grid', columns, rows})) > lines(plainLines));
assert.equal(fillAt(await draw({style: 'plain', columns, rows}), 'columns.0'), 'none');

const highlighted = await draw({highlight: {columns: ['Pro']}, columns, rows});
assert.notEqual(fillAt(highlighted, 'columns.2'), fillAt(highlighted, 'columns.1'));
assert.notEqual(fillAt(highlighted, 'rows.1.2'), 'none');
assert.equal(fillAt(highlighted, 'rows.1.1'), 'none');

const tiles = await draw({gap: 8, columns: ['', 'Free', 'Pro'], rows});
assert.equal(lines(tiles), 0);
assert.equal(fillAt(tiles, 'columns.0'), 'none');

const withIcons = await draw({columns, rows: [['Seats', {icon: 'lucide:check', alt: 'Yes & "sure"'}, {icon: 'lucide:truck', value: 'Shipped'}]]});
assert.match(withIcons, /<g aria-label="Yes &amp; &quot;sure&quot;" data-opf-icon="slides\.0\.table\.rows\.0\.1\.icon"[^>]* role="img"/);
assert.match(withIcons, /data-opf-icon="slides\.0\.table\.rows\.0\.2\.icon"/);
console.log('table looks passed: lines, banded, grid, plain, a highlighted column, a gap and icons in cells.');
