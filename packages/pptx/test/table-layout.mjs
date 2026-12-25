import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import { composeSlide } from '@openpresentation/opf/composition';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
// OPF 0.15: the gallery ids these decks name (roboto, classic) resolve from the registered default catalog.
import { toSvg, toPptx } from './helpers/default-catalog.mjs';
import { withThemeFamilies } from './helpers/theme-fonts.mjs';

const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: false });
const fonts = await loadFonts({pack: 'office'});
const array = value => value == null ? [] : Array.isArray(value) ? value : [value];
function find(value, key) {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap(item => find(item, key));
  return Object.entries(value).flatMap(([name, child]) => name === key ? array(child) : find(child, key));
}
// FF-24c: default table chrome is a theme reference; resolve it through the exported clrScheme and the vendored master map.
import {colorHex, clrMapOf, themeColorsOf} from './helpers/scheme-colors.mjs';
let checked = 0, shrunk = 0, grown = 0;
for (const scale of [1, 0.5]) {
for (const [fontScheme, family, chosen] of [['roboto', 'Roboto', 'Roboto'], [{major:'Calibri',minor:'Calibri'}, 'Carlito', 'Calibri']]) {
for (const align of ['start', 'center', 'end']) {
  for (const withHeaders of [true, false]) {
    const table = {
      ...(withHeaders ? { columns: ['Region', 'Description'] } : {}),
      rows: [
        ['North America', 'A detailed description that must shrink to fit this narrow table cell.'],
        [false, 0],
        [null],
      ],
    };
    const deck = { design: { fontScheme, theme: 'studio', align: align, dimensions: {widthInches: 1280 * scale / 96, heightInches: 720 * scale / 96} }, slides: [{
      title: 'Measured table', composition: { mode: 'row', weights: [1, 4], minFontSizePx: 14 },
      blocks: [{ composition: { mode: 'column', minFontSizePx: 8 }, blocks: [{ table }] }, { text: 'Supporting context' }],
    }] };
    const geometry = composeSlide(deck.slides[0], { width: 1280 * scale, height: 720 * scale, fontFamilies: {body:family,heading:family}, textMeasurement: fonts.textMeasurement });
    const item = geometry.items.find(item => item.field === 'table');
    const svg = parser.parse(toSvg(deck, 1, { trace: true, fonts }));
    const bytes = await toPptx(deck, { fonts });
    const themeXml = new TextDecoder().decode(unzipSync(bytes)['ppt/theme/theme1.xml']);
    // RR-105 (opf#1293): theme font references read as their theme's families.
    const xml = parser.parse(withThemeFamilies(unzipSync(bytes), 'ppt/slides/slide1.xml'));
    const themeSlots = themeColorsOf(themeXml), masterMap = clrMapOf(new TextDecoder().decode(unzipSync(bytes)['ppt/slideMasters/slideMaster1.xml']));
    const frame = find(xml, 'p:graphicFrame').find(frame => find(frame, 'a:tbl').length);
    const transform = frame['p:xfrm'];
    for (const [attribute, expected] of [['x', item.box.x], ['y', item.box.y]]) {
      assert.ok(Math.abs(Number(transform['a:off'][`@_${attribute}`]) / 9525 - expected) < 0.001, 'Native table origin matches shared geometry');
    }
    assert.ok(Math.abs(Number(transform['a:ext']['@_cx']) / 9525 - item.box.width) < 0.001, 'Native table width matches shared geometry');
    const nativeTable = find(xml, 'a:tbl')[0];
    // WI-5 (P20): column widths follow content (core's layoutTable), and the native grid writes the ones the preview draws.
    for (const [index, column] of array(nativeTable['a:tblGrid']['a:gridCol']).entries()) {
      const firstRow = withHeaders ? `${item.path}.columns.${index}` : `${item.path}.rows.0.${index}`;
      const preview = find(svg, 'rect').find(rect => rect['@_data-opf-path'] === firstRow);
      assert.ok(Math.abs(Number(column['@_w']) / 9525 - Number(preview['@_width'])) < 0.01, 'Native column widths match preview cells');
    }

    const rows = array(nativeTable['a:tr']);
    const expectedRows = withHeaders ? [table.columns, ...table.rows] : table.rows;
    assert.equal(rows.length, expectedRows.length);
    for (const [r, row] of rows.entries()) {
      const firstPath = withHeaders && r === 0 ? `${item.path}.columns.0` : `${item.path}.rows.${r - Number(withHeaders)}.0`;
      const rectangle = find(svg, 'rect').find(rect => rect['@_data-opf-path'] === firstPath);
      const rowHeight = Number(rectangle['@_height']);
      assert.ok(Math.abs(Number(row['@_h']) / 9525 - rowHeight) < 0.001, 'Native row geometry matches preview');
      if (rowHeight > 54 * scale + .001) grown++;
      const cells = array(row['a:tc']);
      assert.equal(cells.length, 2, 'Ragged rows retain every table column');
      for (const [c, cell] of cells.entries()) {
        const path = withHeaders && r === 0 ? `${item.path}.columns.${c}` : `${item.path}.rows.${r - Number(withHeaders)}.${c}`;
        const text = find(svg, 'text').filter(text => text['@_data-opf-path'] === path);
        const rectangle = find(svg, 'rect').find(rect => rect['@_data-opf-path'] === path);
        // RR-96: a scheme color resolves through the master color map and its luminance transforms.
        const nativeColor = fill => fill['a:srgbClr']?.['@_val'] ?? colorHex({'a:schemeClr': {val: fill['a:schemeClr']['@_val'], ...(fill['a:schemeClr']['a:lumMod'] && {'a:lumMod': {val: fill['a:schemeClr']['a:lumMod']['@_val']}}), ...(fill['a:schemeClr']['a:lumOff'] && {'a:lumOff': {val: fill['a:schemeClr']['a:lumOff']['@_val']}})}}, themeSlots, masterMap);
        // DD-23: a plain body cell has no fill in the preview and none in the native table.
        if (rectangle['@_fill'] === 'none') assert.ok(cell['a:tcPr']['a:noFill'] !== undefined && cell['a:tcPr']['a:solidFill'] === undefined, 'Native cell has no fill, as the preview');
        else assert.equal(nativeColor(cell['a:tcPr']['a:solidFill']), rectangle['@_fill'].slice(1), 'Native cell fill matches the theme preview');
        // WI-5 (P20): horizontal rules only, in the preview and in the native table.
        const rules = find(svg, 'line').filter(line => line['@_data-opf-path'] === path);
        assert.ok(rules.length >= 1 && rules.every(line => line['@_y1'] === line['@_y2']), 'The preview draws a rule under every cell and no vertical rule');
        assert.ok(cell['a:tcPr']['a:lnL']['a:noFill'] !== undefined && cell['a:tcPr']['a:lnR']['a:noFill'] !== undefined, 'Native cell has no vertical rule');
        assert.equal(nativeColor(cell['a:tcPr']['a:lnB']['a:solidFill']), rules.at(-1)['@_stroke'].slice(1), 'Native cell rule matches the theme preview');
        const value = expectedRows[r][c];
        assert.equal(find(cell, 'a:t').join(''), String(value ?? ''), 'Native cells preserve original values without inserting wrap characters');
        if (!text.length) continue;
        const expectedSize = Number(text[0]['@_font-size']);
        const props = find(cell, 'a:rPr');
        for (const prop of props) {
          assert.equal(Number(prop['@_sz']), Math.round(expectedSize * 75), `${path} uses the preview font size`);
          // FF-31: Carlito measures Calibri for the preview; the package names Calibri.
          assert.equal(find(prop, 'a:latin')[0]['@_typeface'], chosen);
        }
        const pPr = find(cell, 'a:pPr')[0];
        assert.equal(pPr['@_algn'] ?? 'l', {start:'l',center:'ctr',end:'r'}[align], 'Native alignment matches the SVG anchor');
        assert.ok(find(pPr, 'a:spcPts').length, 'Native cell must carry measured line spacing');
        assert.equal(Number(find(pPr, 'a:spcPts')[0]['@_val']), Math.round(expectedSize * 1.22 * 75), 'Native line spacing matches measured lines');
        const margins = cell['a:tcPr'];
        // opf#1916: a line that fills its cell takes at most TABLE_LINE_ROOM (0.09) of its size from the margins its text does not stand against.
        const [left, right] = ['@_marL', '@_marR'].map(side => 10 * scale - Number(margins[side]) / 9525), given = left + right;
        assert.ok(left > -.01 && right > -.01 && given <= .09 * expectedSize + .02, `${path} gives at most the line's room`);
        if (align === 'center') assert.ok(Math.abs(left - right) < .01, 'Centered text keeps its middle');
        else assert.ok(Math.abs(align === 'start' ? left : right) < .01, 'The margin the text stands against is the preview\'s');
        assert.equal(Number(margins['@_marT']), 6 * scale * 9525); // DD-23: even insets (TABLE_CELL_PADDING)
        if (expectedSize < 15 * scale) shrunk++;
        checked++;
      }
    }
  }
}
}
}
assert.ok(grown >= 24, 'Wrapped rows must use available height instead of shrinking readable text');
console.log(`Table layout passed: ${checked} cells, ${shrunk} shrink cases, ${grown} content-sized rows, Roboto/Calibri substitution, two canvas sizes, header/no-header tables, alignment, native rows and source text preservation.`);
