// LH-110: editable explicit references, current native edits, and lossless uncertainty boundaries.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import { composeSlide } from '@openpresentation/opf/composition';
import { toPptx, fromPptx } from '../dist/index.js';
import { encodeTextTag, decodeTextTag } from '../dist/code-provenance.js';
import { chartOrderProblems } from './helpers/chart-schema-order.mjs';
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false }),
  arr = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const data = {
    columns: ['Quarter', 'Actual'],
    rows: [
      ['Q1', 10],
      ['Q2', 20],
      ['Q3', 30],
    ],
  },
  ref = { value: 25, label: 'Target', stroke: { color: '#BC1234', width: 2, dash: 'dash' } };
const doc = (type = 'line', refs = [ref], extra = {}) => ({
  design: { fontScheme: 'roboto' },
  slides: [{ title: 'Results', chart: { type, data: structuredClone(data), referenceLines: structuredClone(refs), ...extra } }],
});
const chartOf = (d) => d.slides[0].chart ?? d.slides[0].blocks?.find((b) => b.chart)?.chart;
async function exported(d, options = {}) {
  const diagnostics = [],
    bytes = await toPptx(d, { ...options, onDiagnostic: (d) => diagnostics.push(d) }),
    entries = unzipSync(bytes),
    xml = strFromU8(entries['ppt/charts/chart1.xml']);
  return { bytes, entries, xml, diagnostics };
}
async function imported(bytes) {
  const diagnostics = [],
    document = await fromPptx(bytes, { onDiagnostic: (d) => diagnostics.push(d) });
  return { document, chart: chartOf(document), diagnostics };
}
const rewrite = (e, path, fn) => {
  const copy = { ...e };
  const before = strFromU8(copy[path]),
    after = fn(before);
  assert.notEqual(after, before, 'control actually edits ' + path);
  copy[path] = strToU8(after);
  return zipSync(copy);
};
const series = (xml) => [...xml.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map((m) => m[0]);
const helper = (s) => s.includes('opf:reference ');
const editHelpers = (xml, fn) => xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (s) => (helper(s) ? fn(s) : s));
const nref = (r) => ({
  value: r.value,
  axis: r.axis ?? 'value',
  ...(r.label ? { label: r.label } : {}),
  stroke: {
    color: (r.stroke?.color ?? '#BC1234').toUpperCase(),
    width: r.stroke?.width ?? 4 / 3,
    dash: r.stroke?.dash ?? 'dash',
  },
});
for (const type of ['column', 'line', 'line-with-markers', 'area'])
  test(`${type}: native helpers, workbook, order, bounds and import`, async () => {
    const e = await exported(doc(type)),
      out = await imported(e.bytes),
      parts = series(e.xml),
      h = parts.find(helper);
    assert.equal(parts.length, 2);
    assert.ok(h);
    assert.match(h, /<c:symbol val="none"/);
    assert.match(h, /<a:ln w="19050"/);
    assert.match(h, /<a:prstDash val="dash"/);
    assert.match(h, /<a:srgbClr val="BC1234"/);
    // RR-105: at 25 the label's end (Q3, 30) is inside the last column or the area above and below the line, so core puts it at Q1;
    // the import still returns the authored end (nref: "end").
    assert.match(h, new RegExp(`<c:idx val="${type === 'column' || type === 'area' ? 0 : 2}"/><c:tx>`));
    assert.match(h, /<a:t>Target<\/a:t>/);
    assert.deepEqual(chartOrderProblems(e.xml), []);
    assert.deepEqual(out.chart.data, data);
    assert.equal(out.chart.type, type);
    assert.deepEqual(out.chart.referenceLines, [nref(ref)]);
    assert.equal(out.document.slides[0].shapes?.length ?? 0, 0);
    const workbook = unzipSync(e.entries['ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx']),
      sheet = strFromU8(workbook['xl/worksheets/sheet1.xml']);
    assert.match(sheet, /r="C2"[^>]*>[\s\S]*?<v>25<\/v>/);
    assert.match(sheet, /r="C4"[^>]*>[\s\S]*?<v>25<\/v>/);
    assert.match(e.xml, /<c:min val="0"/);
    const nativeAxis = arr(parser.parse(e.xml)['c:chartSpace']['c:chart']['c:plotArea']['c:valAx'])[0],
      composed = composeSlide(doc(type).slides[0], { width: 1280, height: 720, presentation: doc(type) }).items.find(
        (i) => i.field === 'chart',
      ).chart.valueAxis;
    assert.equal(Number(nativeAxis['c:scaling']['c:max'].val), composed.max);
  });
test('solid main line, independent dot/solid/dash refs; optional labels, duplicate values and legend exclusions', async () => {
  const refs = [
      ref,
      { value: 15, stroke: { color: '#012345', width: 3, dash: 'dot' } },
      { value: 25, label: { text: 'Other', position: 'start' }, stroke: { color: '#654321', width: 1, dash: 'solid' } },
    ],
    e = await exported(doc('line', refs, { legend: 'bottom' })),
    out = await imported(e.bytes),
    [main, ...hs] = series(e.xml);
  assert.doesNotMatch(main, /<a:prstDash val="(?:dash|dot)"/);
  assert.equal(hs.length, 3);
  assert.match(hs[1], /prstDash val="dot"/);
  assert.doesNotMatch(hs[1], /<c:dLbl>/);
  assert.match(hs[2], /<c:idx val="0"\/><c:tx>/);
  for (const h of hs)
    assert.match(e.xml, new RegExp('<c:legendEntry><c:idx val="' + /<c:idx val="(\d+)"/.exec(h)[1] + '"/><c:delete val="1"/>'));
  assert.deepEqual(out.chart.referenceLines, refs.map(nref));
  assert.deepEqual(out.chart.data, data);
});
test('references beyond data extend the pinned native axis, including all-null data', async () => {
  for (const rows of [
    data.rows,
    [
      ['Q1', null],
      ['Q2', null],
      ['Q3', null],
    ],
  ]) {
    const e = await exported(doc('line', [{ ...ref, value: 100 }], { data: { columns: data.columns, rows } }));
    const axis = arr(parser.parse(e.xml)['c:chartSpace']['c:chart']['c:plotArea']['c:valAx'])[0];
    assert.ok(Number(axis['c:scaling']['c:max'].val) >= 100);
    assert.equal((await imported(e.bytes)).chart.referenceLines[0].value, 100);
  }
});
test('percent secondary combo uses the SAME composed native axes and retains association', async () => {
  const d = doc(
    'combo',
    [
      { value: 0.9, axis: 'secondary', label: '90%', stroke: ref.stroke },
      { value: 50, label: 'Capacity', stroke: ref.stroke },
    ],
    {
      data: {
        columns: ['Q', 'Sales', { name: 'Margin', format: '0%' }],
        rows: [
          ['A', 10, 0.2],
          ['B', 20, 0.3],
        ],
      },
      lineSeries: ['Margin'],
      secondaryAxis: ['Margin'],
    },
  );
  const e = await exported(d),
    out = await imported(e.bytes),
    plot = parser.parse(e.xml)['c:chartSpace']['c:chart']['c:plotArea'],
    axes = arr(plot['c:valAx']);
  assert.equal(axes.length, 2);
  assert.ok(axes.some((a) => Number(a['c:scaling']['c:max'].val) >= 0.9 && Number(a['c:scaling']['c:max'].val) < 2));
  assert.ok(axes.some((a) => Number(a['c:scaling']['c:max'].val) >= 50));
  assert.deepEqual(out.chart.referenceLines, d.slides[0].chart.referenceLines.map(nref));
  assert.equal(out.chart.data.columns.length, 3);
  assert.deepEqual(out.chart.data.rows, d.slides[0].chart.data.rows);
  const helpers = series(e.xml).filter(helper);
  assert.match(helpers[1], /<c:formatCode>0%<\/c:formatCode>/, 'secondary helper cache uses associated percentage format');
  const book = unzipSync(e.entries['ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx']),
    sheet = strFromU8(book['xl/worksheets/sheet1.xml']),
    styles = parser.parse(strFromU8(book['xl/styles.xml'])).styleSheet,
    cell = /<c r="E2"[^>]*\bs="(\d+)"/.exec(sheet);
  assert.ok(cell, 'secondary helper workbook cell has a format style');
  const xf = arr(styles.cellXfs.xf)[Number(cell[1])],
    fmt = arr(styles.numFmts.numFmt).find((f) => String(f.numFmtId) === String(xf.numFmtId));
  assert.equal(fmt.formatCode, '0%');
});
test('native constant edits restore CURRENT value/label/style/endpoint; primary dataset provenance remains usable', async () => {
  const d = doc();
  d.datasets = { metrics: data };
  d.slides[0].chart.data = { dataset: 'metrics' };
  const e = await exported(d),
    bytes = rewrite(e.entries, 'ppt/charts/chart1.xml', (x) =>
      editHelpers(x, (s) =>
        s
          .replace(/<c:v>25<\/c:v>/g, '<c:v>22</c:v>')
          // RR-105: the helper is also named after its label; the edit changes the label's run, not the series name.
          .replace('<a:t>Target</a:t>', '<a:t>Revised</a:t>')
          .replace('w="19050"', 'w="28575"')
          .replace('val="BC1234"', 'val="123456"')
          .replace('val="dash"', 'val="dot"')
          .replace('<c:idx val="2"/><c:tx>', '<c:idx val="0"/><c:tx>'),
      ),
    ),
    out = await imported(bytes);
  assert.deepEqual(out.chart.data, { dataset: 'metrics' });
  assert.deepEqual(out.chart.referenceLines, [
    { value: 22, axis: 'value', label: { text: 'Revised', position: 'start' }, stroke: { color: '#123456', width: 3, dash: 'dot' } },
  ]);
  assert.ok(!out.diagnostics.some((d) => d.code === 'chart-data-provenance-changed'));
});
for (const type of ['area', 'line', 'column'])
  test(`${type}: nonconstant helpers become ALL ordinary data with no stale refs/duplicate shapes`, async () => {
    const e = await exported(doc(type)),
      out = await imported(
        rewrite(e.entries, 'ppt/charts/chart1.xml', (x) => editHelpers(x, (s) => s.replace('<c:v>25</c:v>', '<c:v>26</c:v>'))),
      );
    assert.equal(out.chart.referenceLines, undefined);
    assert.equal(out.chart.data.columns.length, 3);
    assert.deepEqual(
      out.chart.data.rows.map((r) => r[1]),
      [10, 20, 30],
    );
    assert.deepEqual(
      out.chart.data.rows.map((r) => r[2]),
      [26, 25, 25],
    );
    assert.equal(out.document.slides[0].shapes?.length ?? 0, 0);
    assert.ok(out.diagnostics.some((d) => d.code === 'chart-reference-ownership-uncertain'));
    if (type === 'area') assert.ok(out.diagnostics.some((d) => /area.*columns/.test(d.message)));
  });
test('stripped area ownership preserves BOTH groups and every row, never infers from constant values or names', async () => {
  const e = await exported(doc('area')),
    out = await imported(
      rewrite(e.entries, 'ppt/charts/chart1.xml', (x) =>
        x.replace(/<c:ext uri="urn:openpresentation:chart-references:v1">[\s\S]*?<\/c:ext>/g, ''),
      ),
    );
  assert.equal(out.chart.referenceLines, undefined);
  assert.equal(out.chart.type, 'combo');
  assert.equal(out.chart.data.columns.length, 3);
  assert.deepEqual(
    out.chart.data.rows.map((r) => r.slice(1)),
    [
      [10, 25],
      [20, 25],
      [30, 25],
    ],
  );
  assert.ok(out.diagnostics.some((d) => /area.*columns/.test(d.message)));
});
test('duplicate helper identity is refused rather than consuming either copy', async () => {
  const e = await exported(doc('area')),
    out = await imported(
      rewrite(e.entries, 'ppt/charts/chart1.xml', (x) =>
        x.replace(/(<c:ser>[\s\S]*?<\/c:ser>)/g, (s) => (helper(s) ? s + s : s)),
      ),
    );
  assert.equal(out.chart.referenceLines, undefined);
  assert.equal(out.chart.data.columns.length, 4);
  assert.deepEqual(out.chart.data.rows[0].slice(1), [10, 25, 25]);
});
for (const type of ['bar', 'column'])
  test(`${type === 'column' ? 'singleton' : 'horizontal'}: exact unchanged overlay recovery + current-edit refusal`, async () => {
    const d = doc(type, [{ ...ref, value: 17.123456789 }]);
    if (type === 'column') d.slides[0].chart.data.rows = [['Only', 20]];
    const e = await exported(d),
      out = await imported(e.bytes);
    assert.equal(series(e.xml).length, 1);
    assert.deepEqual(out.chart.referenceLines, [nref({ ...ref, value: 17.123456789 })]);
    assert.equal(out.document.slides[0].shapes?.length ?? 0, 0);
    for (const mode of ['lineGeometry', 'lineStyle', 'labelText', 'plot', 'axis', 'receipt']) {
      const edit = (xml) =>
        mode === 'plot'
          ? xml.replace(/(<c:plotArea>[\s\S]*?<c:x val=")[^"]+/, (_m, a) => a + '0.1')
          : mode === 'axis'
            ? xml.replace(/(<c:max val=")[^"]+/, (_m, a) => a + '100')
            : xml.replace(/<c:ext uri="urn:openpresentation:chart-references:v1">[\s\S]*?<\/c:ext>/g, '');
      let bytes;
      if (['plot', 'axis', 'receipt'].includes(mode)) bytes = rewrite(e.entries, 'ppt/charts/chart1.xml', edit);
      else
        bytes = rewrite(e.entries, 'ppt/slides/slide1.xml', (x) =>
          x.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (s) =>
            mode === 'labelText' && s.includes(':0 label')
              ? s.replace('Target', 'Changed')
              : s.includes(':0 line')
                ? mode === 'lineGeometry'
                  ? s.replace(/(<a:off x=")(\d+)/, (_m, a, v) => a + (Number(v) + 9525))
                  : mode === 'lineStyle'
                    ? s.replace('val="BC1234"', 'val="123456"')
                    : s
                : s,
          ),
        );
      const changed = await imported(bytes);
      assert.equal(changed.chart.referenceLines, undefined, mode);
      assert.ok((changed.document.slides[0].shapes?.length ?? 0) >= 2, 'uncertain line and label stay visible ' + mode);
      assert.deepEqual(changed.chart.data, d.slides[0].chart.data);
    }
  });
test('overlay labels are native text boxes with explicit zero insets', async () => {
  for (const type of ['bar', 'column']) {
    const d = doc(type);
    if (type === 'column') d.slides[0].chart.data.rows = [['Only', 20]];
    const e = await exported(d);
    const slide = strFromU8(e.entries['ppt/slides/slide1.xml']);
    const labels = [...slide.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)]
      .map(match => match[0]).filter(shape => /name="OPF chart 1:0 label"/.test(shape));
    assert.equal(labels.length, 1, type + ': exactly one generated reference label');
    assert.match(labels[0], /<p:cNvSpPr\b[^>]*\btxBox="1"/, type + ': native accessible text box');
    const body = /<a:bodyPr\b[^>]*>/.exec(labels[0])?.[0];
    assert.ok(body, type + ': explicit body properties');
    for (const inset of ['lIns', 'tIns', 'rIns', 'bIns'])
      assert.match(body, new RegExp('\\b' + inset + '="0"'), type + ': ' + inset);
    const out = await imported(e.bytes);
    assert.deepEqual(out.chart.referenceLines, [nref(ref)]);
    assert.deepEqual(out.chart.data, d.slides[0].chart.data);
    assert.equal(out.document.slides[0].shapes?.length ?? 0, 0);
  }
});
test('overlay ownership does not depend on host locale collation', async () => {
  const compare = String.prototype.localeCompare;
  String.prototype.localeCompare = function () { throw new Error('Host locale collation is forbidden for reference ownership'); };
  try {
    for (const type of ['bar', 'column']) {
      const d = doc(type);
      if (type === 'column') d.slides[0].chart.data.rows = [['Only', 20]];
      const e = await exported(d), out = await imported(e.bytes);
      assert.deepEqual(out.chart.referenceLines, [nref(ref)]);
      assert.deepEqual(out.chart.data, d.slides[0].chart.data);
      assert.equal(out.document.slides[0].shapes?.length ?? 0, 0);
    }
  } finally {
    String.prototype.localeCompare = compare;
  }
});
test('structural identification is retained with provenance false/references', async () => {
  for (const provenance of [false, 'references-only'])
    for (const type of ['line', 'bar']) {
      const e = await exported(doc(type), { provenance }),
        out = await imported(e.bytes);
      assert.deepEqual(out.chart.data, data);
      assert.deepEqual(out.chart.referenceLines, [nref(ref)]);
      assert.equal(out.document.slides[0].shapes?.length ?? 0, 0);
    }
});
test('legacy V1 references, labels and bands remain ordinary VISIBLE shapes', async () => {
  const e = await exported(doc('bar')),
    copy = { ...e.entries };
  for (const [p, b] of Object.entries(copy))
    if (/^ppt\/tags\/opfReference\d+\.xml$/.test(p))
      copy[p] = strToU8(
        strFromU8(b).replace(/name="OPF_CHART_REFERENCE_V1" val="([^"]+)"/g, (_m, h) => {
          const r = decodeTextTag(h);
          return `name="OPF_CHART_MARK_V1" val="${encodeTextTag({ v: 1, chart: r.key, role: r.role === 'line' ? 'reference' : 'reference-label' })}"`;
        }),
      );
  copy['ppt/charts/chart1.xml'] = strToU8(
    e.xml.replace(/<c:ext uri="urn:openpresentation:chart-references:v1">[\s\S]*?<\/c:ext>/g, ''),
  );
  const out = await imported(zipSync(copy));
  assert.equal(out.chart.referenceLines, undefined);
  assert.equal(out.document.slides[0].shapes.length, 2);
  assert.ok(out.diagnostics.some((d) => d.code === 'legacy-chart-reference-overlay'));
});
test('title/subtitle cannot add, remove, move or restyle explicit references', async () => {
  const a = doc();
  a.slides[0].subtitle = 'Neutral subtitle';
  const b = structuredClone(a);
  b.slides[0].title = 'Actual target 900';
  b.slides[0].subtitle = 'Benchmark is 5';
  const x = await exported(a),
    y = await exported(b);
  assert.equal(x.xml, y.xml);
  const c = doc('line', []);
  c.slides[0].title = 'Target threshold 25';
  assert.equal(series((await exported(c)).xml).length, 1);
  assert.equal((await imported((await exported(c)).bytes)).chart.referenceLines, undefined);
});
test('representative authored example exports every chart without helper data/duplicate shapes', async () => {
  const d = JSON.parse(
      readFileSync(new URL('../../../examples/technical/explicit-chart-reference-lines.opf.json', import.meta.url)),
    ),
    e = await exported(d),
    out = await fromPptx(e.bytes);
  assert.equal(out.slides.length, d.slides.length);
  for (let i = 0; i < d.slides.length; i++) {
    assert.equal(chartOf({ slides: [out.slides[i]] }).referenceLines.length, d.slides[i].chart.referenceLines.length);
    assert.equal(out.slides[i].shapes?.length ?? 0, 0);
  }
  assert.ok(createHash('sha256').update(e.bytes).digest('hex'));
});

test('ColorRef alpha, transform, theme/variable resolution and zero-width are retained by native and overlay paint', async () => {
  for (const type of ['line', 'bar'])
    for (const color of ['#12345680', { color: '#204060', lighten: 0.2 }, 'accent1', 'var:reference']) {
      const d = doc(type, [{ value: 20, label: 'Color', stroke: { color, width: 0, dash: 'dot' } }]);
      d.variables = { reference: { type: 'color', value: '#45678980' } };
      const e = await exported(d),
        out = await imported(e.bytes);
      assert.ok(out.chart.referenceLines, JSON.stringify({ type, color, diagnostics: out.diagnostics }));
      const paint = out.chart.referenceLines[0].stroke;
      assert.equal(paint.width, 0);
      assert.equal(paint.dash, 'dot');
      assert.deepEqual(paint.color, color, 'unchanged owned paint preserves the original authored ColorRef');
      const nativeColor = typeof color === 'object' ? '<a:srgbClr val="204060"><a:lumMod val="80000"/><a:lumOff val="20000"/><a:alpha val="0"/></a:srgbClr>'
        : color === 'accent1' ? '<a:schemeClr val="accent1"><a:alpha val="0"/></a:schemeClr>'
        : `<a:srgbClr val="${color === 'var:reference' ? '456789' : '123456'}"><a:alpha val="0"/></a:srgbClr>`;
      const native = type === 'line' ? e.xml : strFromU8(e.entries['ppt/slides/slide1.xml']);
      const zeroLines = native.match(/<a:ln w="0"[^>]*>[\s\S]*?<\/a:ln>/g) ?? [];
      assert.ok(zeroLines.some(line => line.includes(`<a:solidFill>${nativeColor}</a:solidFill>`) && line.includes('<a:prstDash val="dot"/>')), `native zero-width paint preserves scheme identity/transforms and remains transparent: ${type} ${JSON.stringify(color)}`);
    }
});
test('RTL start/end native endpoints and singleton overlay labels follow logical category order', async () => {
  for (const type of ['line', 'column', 'bar']) {
    const d = doc(type, [
      { ...ref, label: { text: ref.label, position: 'start' } },
      { ...ref, value: 15, label: { text: ref.label, position: 'end' } },
    ]);
    d.language = 'ar';
    if (type === 'column') d.slides[0].chart.data.rows = [['Only', 20]];
    const e = await exported(d),
      out = await imported(e.bytes);
    assert.deepEqual(
      out.chart.referenceLines.map((r) => r.label.position ?? 'end'),
      ['start', 'end'],
    );
    assert.deepEqual(
      out.chart.referenceLines.map((r) => r.value),
      [25, 15],
    );
    if (type === 'line')
      assert.deepEqual(
        series(e.xml)
          .filter(helper)
          .map((h) => Number(/<c:dLbl><c:idx val="(\d+)"/.exec(h)[1])),
        [0, 2],
      );
  }
});
test('unknown marker, unsupported dash and invalid helper point counts are retained as ordinary data or refused by maintained cache guards', async () => {
  const e = await exported(doc('area'));
  for (const fn of [
    (s) => s.replace('symbol val="none"', 'symbol val="circle"'),
    (s) => s.replace('prstDash val="dash"', 'prstDash val="notADash"'),
    (s) => s.replace(/(<c:val>[\s\S]*?<c:ptCount val=")3"/, '$1' + '100001"'),
  ]) {
    let out;
    try {
      out = await imported(rewrite(e.entries, 'ppt/charts/chart1.xml', (x) => editHelpers(x, fn)));
    } catch (error) {
      assert.equal(error.code, 'invalid-chart-cache');
      continue;
    }
    if (out.chart === undefined) continue; // the over-limit count: the cache guard now costs the chart, not the deck (opf#1477)
    assert.equal(out.chart.referenceLines, undefined);
    assert.equal(out.chart.data.columns.length, 3);
    assert.deepEqual(
      out.chart.data.rows.map((r) => r[1]),
      [10, 20, 30],
    );
  }
});

test('native label deletion/clearing never resurrects stale authored text', async () => {
  const e = await exported(doc());
  for (const fn of [
    // Deleting the labels: CT_DLbls then holds c:delete in place of the show flags (RR-105: never both).
    (s) => s.replace('</c:dLbl><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/><c:showLeaderLines val="0"/></c:dLbls>', '</c:dLbl><c:delete val="1"/></c:dLbls>'),
    (s) => s.replace('<a:t>Target</a:t>', '<a:t> </a:t>'),
  ]) {
    const out = await imported(rewrite(e.entries, 'ppt/charts/chart1.xml', (x) => editHelpers(x, fn)));
    assert.equal(out.chart.referenceLines.length, 1);
    assert.equal(out.chart.referenceLines[0].label, undefined);
    assert.equal(out.chart.referenceLines[0].value, 25);
  }
});
test('ordinary data edits cannot be overwritten by a primary dataset receipt while native references remain explicit', async () => {
  const d = doc();
  d.datasets = { metrics: data };
  d.slides[0].chart.data = { dataset: 'metrics' };
  const e = await exported(d),
    out = await imported(
      rewrite(e.entries, 'ppt/charts/chart1.xml', (xml) =>
        xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (s) => (helper(s) ? s : s.replace('<c:v>10</c:v>', '<c:v>11</c:v>'))),
      ),
    );
  assert.equal(out.chart.data.rows[0][1], 11);
  assert.equal(out.chart.referenceLines[0].value, 25);
  assert.ok(out.diagnostics.some((d) => d.code === 'chart-data-provenance-changed'));
});
test('fully stripped overlays stay visible ordinary drawings, never synthetic reference data', async () => {
  const e = await exported(doc('bar')),
    copy = { ...e.entries };
  copy['ppt/charts/chart1.xml'] = strToU8(
    e.xml.replace(/<c:ext uri="urn:openpresentation:chart-references:v1">[\s\S]*?<\/c:ext>/g, ''),
  );
  copy['ppt/slides/slide1.xml'] = strToU8(
    strFromU8(copy['ppt/slides/slide1.xml']).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, ''),
  );
  const out = await imported(zipSync(copy));
  assert.equal(out.chart.referenceLines, undefined);
  assert.equal(out.document.slides[0].shapes.length, 2);
  assert.deepEqual(out.chart.data, data);
});

test('same-axis edited helpers remain lines; marker adaptations are explicit', async () => {
  for (const type of ['line', 'line-with-markers']) {
    const e = await exported(doc(type)),
      out = await imported(
        rewrite(e.entries, 'ppt/charts/chart1.xml', (x) => editHelpers(x, (s) => s.replace('<c:v>25</c:v>', '<c:v>26</c:v>'))),
      );
    assert.equal(out.chart.type, type);
    assert.equal(out.chart.lineSeries, undefined);
    assert.deepEqual(
      out.chart.data.rows.map((r) => r.slice(1)),
      [
        [10, 26],
        [20, 25],
        [30, 25],
      ],
    );
    if (type === 'line-with-markers') assert.ok(out.diagnostics.some((d) => /mixed native marker/.test(d.message)));
  }
});
test('secondary helpers without an ordinary secondary data line are retained as ordinary data', async () => {
  const d = doc('combo', [{ ...ref, value: 0.9, axis: 'secondary' }], {
    data: {
      columns: ['Q', 'Sales', 'Margin'],
      rows: [
        ['A', 10, 0.2],
        ['B', 20, 0.3],
      ],
    },
    secondaryAxis: ['Margin'],
  });
  const e = await exported(d),
    bytes = rewrite(e.entries, 'ppt/charts/chart1.xml', (xml) =>
      xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (s) => (!helper(s) && s.includes('<c:v>Margin</c:v>') ? '' : s)),
    );
  const out = await imported(bytes);
  assert.equal(out.chart.referenceLines, undefined);
  assert.equal(out.chart.type, 'combo');
  assert.deepEqual(out.chart.data.rows, [
    ['A', 10, 0.9],
    ['B', 20, 0.9],
  ]);
  assert.ok(out.diagnostics.some((d) => d.code === 'chart-reference-ownership-uncertain'));
});
test('native labels carry explicit legible paint/body font on light and dark backgrounds', async () => {
  for (const background of ['#FFFFFF', '#101820']) {
    const d = doc();
    d.design.background = background;
    d.design.colorScheme = {
      id: 'cool-horizon',
      dark1: background === '#FFFFFF' ? '#101820' : '#FFFFFF',
      light1: background === '#FFFFFF' ? '#101820' : '#FFFFFF',
      text: background === '#FFFFFF' ? '#101820' : '#FFFFFF',
      dark2: background,
      light2: background,
    };
    const e = await exported(d),
      h = series(e.xml).find(helper),
      run = parser.parse(h)['c:ser']['c:dLbls']['c:dLbl']['c:tx']['c:rich']['a:p']['a:r']['a:rPr'];
    assert.ok(run['a:solidFill']);
    assert.ok(run['a:latin']?.typeface);
    // The East Asian slot repeats the latin face, or names its theme slot where the latin face is the theme's (+mn-lt, +mn-ea).
    assert.equal(run['a:ea'].typeface, run['a:latin'].typeface.replace(/^(\+m[jn]-)lt$/, '$1ea'));
    if (background === '#101820') assert.notEqual(run['a:solidFill']?.['a:srgbClr']?.val, '000000');
  }
});
test('native multiline labels use hard breaks and current a:br edits preserve all words', async () => {
  const d = doc('line', [{ ...ref, label: 'Target\n2027' }]),
    e = await exported(d),
    h = series(e.xml).find(helper),
    rich = parser.parse(h)['c:ser']['c:dLbls']['c:dLbl']['c:tx']['c:rich'];
  assert.equal(arr(rich['a:p']).length, 2);
  assert.equal((await imported(e.bytes)).chart.referenceLines[0].label, 'Target\n2027');
  const out = await imported(
    rewrite(e.entries, 'ppt/charts/chart1.xml', (x) =>
      editHelpers(x, (s) => s.replace('<a:t>Target</a:t>', '<a:t>New</a:t></a:r><a:br/><a:r><a:t>Target</a:t>')),
    ),
  );
  assert.equal(out.chart.referenceLines[0].label, 'New\nTarget\n2027');
  const unsupported = await imported(
    rewrite(e.entries, 'ppt/charts/chart1.xml', (x) =>
      editHelpers(x, (s) => s.replace('<a:t>Target</a:t>', '<a:fld id="field"><a:t>Field text</a:t></a:fld>')),
    ),
  );
  assert.equal(unsupported.chart.referenceLines, undefined);
  assert.equal(unsupported.chart.data.columns.length, 3);
});
test('malformed explicit ownership records preserve ordinary series without crashing', async () => {
  const e = await exported(doc('area')),
    out = await imported(
      rewrite(e.entries, 'ppt/charts/chart1.xml', (xml) =>
        xml.replace(/(<opf:references[^>]*data=")([^"]+)(")/, (_m, a, h, b) => {
          const r = decodeTextTag(h);
          r.helpers = [null];
          return a + encodeTextTag(r) + b;
        }),
      ),
    );
  assert.equal(out.chart.referenceLines, undefined);
  assert.equal(out.chart.data.columns.length, 3);
});
test('maximum stroke width survives native EMU quantization on custom landscape and portrait canvases', async () => {
  for (const type of ['line', 'bar'])
    for (const dimensions of [
      { widthInches: 9.123456, heightInches: 5.123456 },
      { widthInches: 5.123456, heightInches: 9.123456 },
    ]) {
      const d = doc(type, [{ ...ref, stroke: { ...ref.stroke, width: 64 } }]);
      d.design.dimensions = dimensions;
      const out = await imported((await exported(d)).bytes);
      assert.equal(out.chart.referenceLines?.length, 1);
      assert.equal(out.chart.referenceLines[0].stroke.width, 64);
    }
});
test('actual legacy band rectangle retains its native fill and frame as a visible ordinary overlay', async () => {
  const e = await exported(doc('bar')),
    copy = { ...e.entries },
    slide = strFromU8(copy['ppt/slides/slide1.xml']),
    line = [...slide.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].find((m) => m[0].includes(':0 line'))[0];
  const band = line
    .replace(/(<p:cNvPr[^>]*id=")[^"]+/, (_m, a) => a + '999')
    .replace('name="OPF chart 1:0 line"', 'name="Legacy band rectangle"')
    .replace(/<a:ext cx="[^"]+" cy="[^"]+"\/>/, '<a:ext cx="952500" cy="476250"/>')
    .replace('prst="line"', 'prst="rect"')
    .replace('<a:noFill/>', '')
    .replace(/<a:ln/, '<a:solidFill><a:srgbClr val="123456"/></a:solidFill><a:ln')
    .replace(/<p:tags r:id="[^"]+"\/>/, '<p:tags r:id="rIdLegacyBandTest"/>');
  copy['ppt/slides/slide1.xml'] = strToU8(slide.replace('</p:spTree>', band + '</p:spTree>'));
  copy['ppt/slides/_rels/slide1.xml.rels'] = strToU8(
    strFromU8(copy['ppt/slides/_rels/slide1.xml.rels']).replace(
      '</Relationships>',
      '<Relationship Id="rIdLegacyBandTest" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags" Target="../tags/legacyBandTest.xml"/></Relationships>',
    ),
  );
  copy['ppt/tags/legacyBandTest.xml'] = strToU8(
    '<p:tagLst xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:tag name="OPF_CHART_MARK_V1" val="' +
      encodeTextTag({ v: 1, chart: 'OPF chart 1', role: 'band' }) +
      '"/></p:tagLst>',
  );
  copy['[Content_Types].xml'] = strToU8(
    strFromU8(copy['[Content_Types].xml']).replace(
      '</Types>',
      '<Override PartName="/ppt/tags/legacyBandTest.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tags+xml"/></Types>',
    ),
  );
  const out = await imported(zipSync(copy)),
    shape = out.document.slides[0].shapes.find((s) => s.fill === '#123456');
  assert.ok(shape);
  assert.equal(shape.shape, 'rect');
  assert.equal(shape.width, 0.078125);
  assert.equal(shape.height, 0.069444);
  assert.ok(out.diagnostics.some((d) => d.code === 'legacy-chart-reference-overlay'));
  assert.equal(out.chart.referenceLines.length, 1);
});

test('moving a constant helper onto an unused secondary axis never yields an invalid secondary reference', async () => {
  const d = doc('combo', [{ ...ref, value: 0.5 }], {
    data: {
      columns: ['Q', 'Sales', 'Margin'],
      rows: [
        ['A', 10, 0.2],
        ['B', 20, 0.3],
      ],
    },
    secondaryAxis: ['Margin'],
  });
  const e = await exported(d),
    groups = [...e.xml.matchAll(/<c:lineChart>[\s\S]*?<\/c:lineChart>/g)].map((m) => m[0]),
    oldSecondary = groups.find((g) => g.includes('<c:v>Margin</c:v>')),
    [secondaryAxes] = [oldSecondary.match(/<c:axId[^>]*\/>/g).join('')];
  const bytes = rewrite(e.entries, 'ppt/charts/chart1.xml', (xml) =>
    xml.replace(/<c:lineChart>[\s\S]*?<\/c:lineChart>/g, (g) =>
      helper(g)
        ? g.replace(/<c:axId[^>]*\/>/g, '').replace('</c:lineChart>', secondaryAxes + '</c:lineChart>')
        : g.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (s) => (s.includes('<c:v>Margin</c:v>') ? '' : s)),
    ),
  );
  const out = await imported(bytes);
  assert.equal(out.chart.referenceLines, undefined);
  assert.deepEqual(out.chart.data.rows, [
    ['A', 10, 0.5],
    ['B', 20, 0.5],
  ]);
  assert.ok(out.diagnostics.some((d) => d.code === 'chart-reference-ownership-uncertain'));
});
test('separate-axis ordinary line groups disclose required primary-column adaptation and retain all values/roles', async () => {
  const d = doc('combo', [{ ...ref, value: 0.5 }], {
      data: {
        columns: ['Q', 'Sales', 'Margin'],
        rows: [
          ['A', 10, 0.2],
          ['B', 20, 0.3],
        ],
      },
      secondaryAxis: ['Margin'],
    }),
    e = await exported(d),
    out = await imported(
      rewrite(e.entries, 'ppt/charts/chart1.xml', (xml) => xml.replace(/<c:barChart>[\s\S]*?<\/c:barChart>/g, '')),
    );
  assert.equal(out.chart.referenceLines, undefined);
  assert.equal(out.chart.type, 'combo');
  assert.deepEqual(out.chart.data.rows, [
    ['A', 0.2, 0.5],
    ['B', 0.3, 0.5],
  ]);
  assert.ok(out.diagnostics.some((d) => /first current series 'Margin'.*primary-axis columns/.test(d.message)));
  assert.ok(!out.chart.lineSeries?.includes('Margin'));
  assert.ok(!out.chart.secondaryAxis?.includes('Margin'));
});
test('native stroke above the mathematically rounded schema maximum remains ordinary data', async () => {
  const d = doc('line', [{ ...ref, stroke: { ...ref.stroke, width: 64 } }]);
  d.design.dimensions = { widthInches: 9.123456, heightInches: 5.123456 };
  const e = await exported(d),
    out = await imported(
      rewrite(e.entries, 'ppt/charts/chart1.xml', (xml) =>
        editHelpers(xml, (s) => s.replace(/(<a:ln w=")(\d+)/, (_m, a, n) => a + (Number(n) + 1))),
      ),
    );
  assert.equal(out.chart.referenceLines, undefined);
  assert.equal(out.chart.data.columns.length, 3);
  assert.deepEqual(
    out.chart.data.rows.map((r) => r[1]),
    [10, 20, 30],
  );
});

test('actual bar and singleton labels use full native label paint while default stroke stays quiet', async () => {
  for (const background of ['#FFFFFF', '#101820']) {
    const design = {
        background,
        colorScheme: {
          id: 'cool-horizon',
          dark1: background === '#FFFFFF' ? '#101820' : '#FFFFFF',
          light1: background === '#FFFFFF' ? '#101820' : '#FFFFFF',
          text: background === '#FFFFFF' ? '#101820' : '#FFFFFF',
          dark2: background,
          light2: background,
        },
      },
      line = doc('line', [{ value: 20, label: 'Target' }]);
    Object.assign(line.design, design);
    const native = await exported(line),
      nativeRich = parser.parse(series(native.xml).find(helper))['c:ser']['c:dLbls']['c:dLbl']['c:tx']['c:rich'],
      expected = arr(nativeRich['a:p'])[0]['a:r']['a:rPr']['a:solidFill'];
    for (const type of ['bar', 'column']) {
      const d = doc(type, [{ value: 20, label: 'Target' }]);
      Object.assign(d.design, design);
      if (type === 'column') d.slides[0].chart.data.rows = [['Only', 25]];
      const e = await exported(d),
        shapes = arr(parser.parse(strFromU8(e.entries['ppt/slides/slide1.xml']))['p:sld']['p:cSld']['p:spTree']['p:sp']),
        label = shapes.find((s) => s['p:nvSpPr']?.['p:cNvPr']?.name === 'OPF chart 1:0 label'),
        paint = arr(label['p:txBody']['a:p'])[0]['a:r']['a:rPr']['a:solidFill'],
        stroke = shapes.find((s) => s['p:nvSpPr']?.['p:cNvPr']?.name === 'OPF chart 1:0 line')['p:spPr']['a:ln']['a:solidFill'];
      assert.deepEqual(paint, expected);
      assert.notDeepEqual(stroke, paint, 'default stroke remains chart-neutral, independent from full label text');
    }
  }
});

test('divergent ordinary group category caches are diagnosed without losing numeric series or claiming category parity', async () => {
  const e = await exported(doc('area')),
    out = await imported(
      rewrite(e.entries, 'ppt/charts/chart1.xml', (xml) =>
        editHelpers(xml, (s) => s.replace('<c:v>Q1</c:v>', '<c:v>Different category</c:v>')),
      ),
    );
  assert.equal(out.chart.referenceLines, undefined);
  assert.deepEqual(out.chart.data.rows, [
    ['Q1', 10, 25],
    ['Q2', 20, 25],
    ['Q3', 30, 25],
  ]);
  assert.ok(
    out.diagnostics.some(
      (d) => d.option === 'category' && /first series.*labels/.test(d.message) && /numeric.*retained/.test(d.message),
    ),
  );
});

test('current native auto-label, leader-line and manual-placement edits remain ordinary data rather than lose visible labels', async () => {
  for (const mode of ['auto-value', 'auto-category', 'leader', 'manual']) {
    const e = await exported(doc('line', mode === 'auto-value' ? [{ value: 25, stroke: ref.stroke }] : [ref])),
      out = await imported(
        rewrite(e.entries, 'ppt/charts/chart1.xml', (xml) =>
          editHelpers(xml, (s) =>
            mode === 'auto-value'
              ? s.replace('<c:dLbls><c:delete val="1"/></c:dLbls>', '<c:dLbls><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/></c:dLbls>')
              : mode === 'auto-category'
                ? s.replace('<c:showCatName val="0"/>', '<c:showCatName val="1"/>')
                : mode === 'leader'
                  ? s.replace(
                      '</c:dLbls>',
                      '<c:showLeaderLines val="1"/><c:leaderLines><c:spPr><a:ln w="9525"/></c:spPr></c:leaderLines></c:dLbls>',
                    )
                  : s.replace(
                      /<c:dLblPos val="[tb]"\/>/,
                      '<c:layout><c:manualLayout><c:x val="0.25"/><c:y val="0.25"/></c:manualLayout></c:layout><c:dLblPos val="t"/>',
                    ),
          ),
        ),
      );
    assert.equal(out.chart.referenceLines, undefined, mode);
    assert.equal(out.chart.type, 'line');
    assert.deepEqual(
      out.chart.data.rows.map((r) => r.slice(1)),
      [
        [10, 25],
        [20, 25],
        [30, 25],
      ],
    );
    assert.ok(
      out.diagnostics.some((d) => d.code === 'chart-reference-ownership-uncertain' && /auto-label|leader|manual/.test(d.message)),
      mode,
    );
  }
});

for(const grouping of ['stacked','percentStacked'])test('edited '+grouping+' multi-helper groups retain ordinary data instead of restoring raw thresholds',async()=>{
 const refs=[{value:5,label:'Low',stroke:ref.stroke},{value:10,label:'High',stroke:ref.stroke}],e=await exported(doc('line',refs)),out=await imported(rewrite(e.entries,'ppt/charts/chart1.xml',xml=>xml.replace(/<c:lineChart>[\s\S]*?<\/c:lineChart>/g,g=>helper(g)?g.replace('<c:grouping val="standard"/>','<c:grouping val="'+grouping+'"/>'):g)));
 assert.equal(out.chart.referenceLines,undefined);assert.deepEqual(out.chart.data.rows.map(r=>r.slice(1)),[[10,5,10],[20,5,10],[30,5,10]]);assert.ok(out.diagnostics.some(d=>d.code==='chart-reference-ownership-uncertain'&&/grouping/.test(d.message)));
});

test('explicit helpers still restore under an omitted standard/default native grouping',async()=>{
 const e=await exported(doc('line',[ref,{value:15,label:'Low',stroke:ref.stroke}])),out=await imported(rewrite(e.entries,'ppt/charts/chart1.xml',xml=>xml.replace(/<c:lineChart>[\s\S]*?<\/c:lineChart>/g,g=>helper(g)?g.replace('<c:grouping val="standard"/>',''):g)));assert.deepEqual(out.chart.referenceLines.map(r=>r.value),[25,15]);assert.deepEqual(out.chart.data,data);
});
