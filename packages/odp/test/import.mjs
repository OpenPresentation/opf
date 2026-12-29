// fromOdp: OpenDocument presentations to OPF (adapted from officeParser's ODP reader, MIT; see DEPENDENCY-NOTES.md).
// A small package built here covers each mapping; the retained LibreOffice file checks a real one against fromPptx.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {strToU8, zipSync} from 'fflate';
import {fromOdp} from '../src/index.js';
import {pictureData} from '../../pptx/test/helpers/inline-pictures.mjs';
import {validate} from '@openpresentation/opf';

const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:chart="urn:oasis:names:tc:opendocument:xmlns:chart:1.0"';
// A 1x1 PNG.
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

const styles = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS}>
 <office:font-face-decls><style:font-face style:name="Inter" svg:font-family="'Inter'"/></office:font-face-decls>
 <office:styles>
  <style:style style:name="Default-outline1" style:family="presentation"><style:text-properties fo:font-size="24pt" style:font-name="Inter"/></style:style>
  <style:style style:name="standard" style:family="graphic"><style:graphic-properties draw:fill="solid" draw:fill-color="#729FCF" draw:stroke="solid" svg:stroke-color="#3465A4"/></style:style>
 </office:styles>
 <office:automatic-styles>
  <style:page-layout style:name="PM1"><style:page-layout-properties fo:page-width="10in" fo:page-height="5.625in"/></style:page-layout>
  <style:style style:name="Mdp1" style:family="drawing-page"><style:drawing-page-properties draw:fill="solid" draw:fill-color="#102030"/></style:style>
 </office:automatic-styles>
 <office:master-styles><style:master-page style:name="Default" style:page-layout-name="PM1" draw:style-name="Mdp1"/></office:master-styles>
</office:document-styles>`;

const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS}>
 <office:automatic-styles>
  <style:style style:name="dp2" style:family="drawing-page"><style:drawing-page-properties presentation:visibility="hidden" draw:fill="solid" draw:fill-color="#ffffff"/></style:style>
  <style:style style:name="pr1" style:family="presentation" style:parent-style-name="Default-outline1"/>
  <style:style style:name="T1" style:family="text"><style:text-properties fo:font-weight="bold" fo:color="#c00000"/></style:style>
  <style:style style:name="gr1" style:family="graphic" style:parent-style-name="standard"><style:graphic-properties draw:stroke="none"/></style:style>
  <style:style style:name="gr2" style:family="graphic" style:parent-style-name="standard"><style:graphic-properties draw:fill="none" draw:stroke="none"/></style:style>
  <style:style style:name="gr3" style:family="graphic"><style:graphic-properties draw:fill="solid" draw:fill-color="#ccd6ff" draw:stroke="solid" svg:stroke-color="#000000"/></style:style>
  <style:style style:name="gr5" style:family="graphic" style:parent-style-name="gr3"><style:graphic-properties draw:textarea-horizontal-align="center"/><style:paragraph-properties fo:text-align="center"/></style:style>
  <style:style style:name="P1" style:family="paragraph"><style:paragraph-properties fo:text-align="end"/></style:style>
  <style:style style:name="P2" style:family="paragraph"><style:paragraph-properties fo:text-align="left" style:writing-mode="rl-tb"/></style:style>
  <style:style style:name="gr4" style:family="graphic"><style:graphic-properties draw:fill="none" draw:stroke="solid" svg:stroke-color="#3465a4" draw:marker-end="Arrow"/></style:style>
  <text:list-style style:name="L1"><text:list-level-style-bullet text:level="1" text:bullet-char="●"/><text:list-level-style-bullet text:level="2" text:bullet-char="–"/></text:list-style>
  <text:list-style style:name="L2"><text:list-level-style-number text:level="1" style:num-format="1" style:num-suffix="."/></text:list-style>
 </office:automatic-styles>
 <office:body><office:presentation>
  <draw:page draw:name="One" draw:master-page-name="Default">
   <draw:frame presentation:class="title" svg:x="1cm" svg:y="1cm" svg:width="20cm" svg:height="2cm"><draw:text-box><text:p>Plan for <text:span text:style-name="T1">Q3</text:span></text:p></draw:text-box></draw:frame>
   <draw:frame presentation:class="subtitle" svg:x="1cm" svg:y="3cm" svg:width="20cm" svg:height="1cm"><draw:text-box><text:p>Three moves</text:p></draw:text-box></draw:frame>
   <draw:frame presentation:class="outline" presentation:style-name="pr1" svg:x="1cm" svg:y="5cm" svg:width="20cm" svg:height="6cm"><draw:text-box>
    <text:list text:style-name="L1">
     <text:list-item><text:p>Hire <text:span text:style-name="T1">two</text:span> engineers</text:p>
      <text:list><text:list-item><text:p>One<text:s text:c="2"/>for import</text:p></text:list-item></text:list></text:list-item>
     <text:list-item><text:p>Ship the checklist</text:p></text:list-item>
    </text:list>
   </draw:text-box></draw:frame>
   <draw:custom-shape draw:style-name="gr1" svg:x="0cm" svg:y="12cm" svg:width="25.4cm" svg:height="2cm"><draw:enhanced-geometry draw:type="ooxml-roundRect"/></draw:custom-shape>
   <draw:custom-shape draw:style-name="gr1" draw:transform="rotate (-1.5707963267949) translate (5cm 2cm)" svg:width="2cm" svg:height="4cm"><text:p>Turned</text:p><draw:enhanced-geometry draw:type="ellipse"/></draw:custom-shape>
   <draw:custom-shape draw:style-name="gr2" svg:x="15cm" svg:y="12.5cm" svg:width="8cm" svg:height="1cm"><text:p>A text box shape</text:p><draw:enhanced-geometry draw:type="mso-spt202"/></draw:custom-shape>
   <draw:custom-shape draw:style-name="gr1" svg:x="1cm" svg:y="13cm" svg:width="2cm" svg:height="1cm"><draw:enhanced-geometry draw:type="non-primitive"/></draw:custom-shape>
   <draw:frame presentation:class="page-number" svg:x="20cm" svg:y="13cm" svg:width="2cm" svg:height="1cm"><draw:text-box><text:p>1</text:p></draw:text-box></draw:frame>
   <presentation:notes>
    <draw:frame presentation:class="page-number"><draw:text-box><text:p>1</text:p></draw:text-box></draw:frame>
    <draw:frame presentation:class="notes"><draw:text-box><text:p>Open with the customer story.</text:p><text:p>Pause for questions.</text:p></draw:text-box></draw:frame>
   </presentation:notes>
  </draw:page>
  <draw:page draw:name="Two" draw:style-name="dp2" draw:master-page-name="Default">
   <draw:frame presentation:class="title" svg:x="1cm" svg:y="1cm" svg:width="20cm" svg:height="2cm"><draw:text-box><text:p>Numbers</text:p></draw:text-box></draw:frame>
   <draw:frame svg:x="1cm" svg:y="4cm" svg:width="10cm" svg:height="4cm"><table:table>
    <table:table-header-rows><table:table-row><table:table-cell><text:p>Fix</text:p></table:table-cell><table:table-cell><text:p>Owner</text:p></table:table-cell></table:table-row></table:table-header-rows>
    <table:table-row><table:table-cell><text:p>Checklist</text:p></table:table-cell><table:table-cell><text:p>Support</text:p></table:table-cell><table:table-cell table:number-columns-repeated="3"/></table:table-row>
    <table:table-row><table:table-cell table:number-columns-spanned="2"><text:p>Both</text:p></table:table-cell><table:covered-table-cell/></table:table-row>
   </table:table></draw:frame>
   <draw:frame svg:x="12cm" svg:y="4cm" svg:width="10cm" svg:height="6cm"><draw:object xlink:href="./Object 1"/><draw:image xlink:href="./ObjectReplacements/Object 1"/></draw:frame>
   <draw:frame svg:x="1cm" svg:y="9cm" svg:width="3cm" svg:height="3cm"><draw:image xlink:href="Pictures/dot.png"/><svg:title>A dot</svg:title></draw:frame>
   <draw:frame svg:x="5cm" svg:y="9cm" svg:width="3cm" svg:height="3cm"><draw:image xlink:href="Pictures/logo.wmf"/></draw:frame>
   <draw:frame svg:x="1cm" svg:y="12cm" svg:width="10cm" svg:height="2cm"><draw:text-box><text:list text:style-name="L2"><text:list-item><text:p>First</text:p></text:list-item><text:list-item><text:p>Second</text:p></text:list-item></text:list></draw:text-box></draw:frame>
  </draw:page>
  <draw:page draw:name="Three" draw:master-page-name="Default">
   <draw:frame presentation:class="title" svg:x="1cm" svg:y="1cm" svg:width="20cm" svg:height="2cm"><draw:text-box><text:p>Flow</text:p></draw:text-box></draw:frame>
   <draw:frame draw:style-name="gr3" draw:id="a" svg:x="1cm" svg:y="5cm" svg:width="4cm" svg:height="2cm"><draw:text-box><text:p>Draft</text:p></draw:text-box></draw:frame>
   <draw:frame draw:style-name="gr5" draw:id="b" svg:x="10cm" svg:y="5cm" svg:width="4cm" svg:height="2cm"><draw:text-box><text:p>Review</text:p></draw:text-box></draw:frame>
   <draw:polyline draw:style-name="gr4" svg:x="15cm" svg:y="5cm" svg:width="2cm" svg:height="2cm" svg:viewBox="0 0 2000 2000" draw:points="0,0 2000,0 2000,2000"/>
   <draw:connector draw:style-name="gr4" draw:type="line" svg:x1="5cm" svg:y1="6cm" svg:x2="10cm" svg:y2="6cm" draw:start-shape="a" draw:start-glue-point="1" draw:end-shape="b" draw:end-glue-point="3" svg:d="M5000 6000l5000 0"><text:p>[1]</text:p></draw:connector>
   <draw:connector draw:style-name="gr4" svg:x1="12cm" svg:y1="7cm" svg:x2="3cm" svg:y2="7cm" draw:start-shape="b" draw:start-glue-point="2" draw:end-shape="a" draw:end-glue-point="2" svg:d="M12000 7000v1000h-9000v-1000"/>
   <draw:line draw:style-name="gr4" svg:x1="20cm" svg:y1="8cm" svg:x2="18cm" svg:y2="10cm"/>
   <draw:measure svg:x1="1cm" svg:y1="13cm" svg:x2="5cm" svg:y2="13cm"/>
   <draw:frame draw:style-name="gr2" svg:x="15cm" svg:y="11cm" svg:width="6cm" svg:height="3cm"><draw:text-box><text:p text:style-name="P1">Owner</text:p><text:p text:style-name="P1">Due</text:p><text:p text:style-name="P2">ملاحظة</text:p><text:p>Note</text:p></draw:text-box></draw:frame>
  </draw:page>
 </office:presentation></office:body>
</office:document-content>`;

const chart = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS}>
 <office:automatic-styles><style:style style:name="ch1" style:family="chart"><style:chart-properties chart:stacked="true"/></style:style></office:automatic-styles>
 <office:body><office:chart><chart:chart chart:class="chart:bar">
  <chart:title><text:p>Days per stage</text:p></chart:title>
  <chart:plot-area chart:style-name="ch1">
   <chart:axis chart:dimension="x" chart:name="primary-x"><chart:title><text:p>Stage</text:p></chart:title></chart:axis>
   <chart:axis chart:dimension="y" chart:name="primary-y"/>
   <chart:series/><chart:series/>
  </chart:plot-area>
  <table:table table:name="local-table">
   <table:table-header-rows><table:table-row><table:table-cell/><table:table-cell office:value-type="string"><text:p>Median</text:p></table:table-cell><table:table-cell office:value-type="string"><text:p>Worst</text:p></table:table-cell></table:table-row></table:table-header-rows>
   <table:table-rows>
    <table:table-row><table:table-cell><text:p>Import</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="7"><text:p>7</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="12"><text:p>12</text:p></table:table-cell></table:table-row>
    <table:table-row><table:table-cell><text:p>Review</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="5"><text:p>5</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="NaN"><text:p>NaN</text:p></table:table-cell></table:table-row>
   </table:table-rows>
  </table:table>
 </chart:chart></office:chart></office:body>
</office:document-content>`;

const meta = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta ${NS}><office:meta><dc:title>Q3 plan</dc:title><meta:initial-creator>Ana</meta:initial-creator><dc:language>en-US</dc:language></office:meta></office:document-meta>`;

const odp = (members) => zipSync({
  mimetype: [strToU8('application/vnd.oasis.opendocument.presentation'), {level: 0}],
  'content.xml': strToU8(content), 'styles.xml': strToU8(styles), 'meta.xml': strToU8(meta),
  'Object 1/content.xml': strToU8(chart), 'Pictures/dot.png': PNG, 'Pictures/logo.wmf': new Uint8Array(8),
  ...members,
});

const diagnostics = [];
const deck = await fromOdp(odp(), {onDiagnostic: (diagnostic) => diagnostics.push(diagnostic)});
assert.equal(validate(deck, {only: ['format']}).valid, true, 'fromOdp returns valid OPF');
assert.equal(deck.name, 'Q3 plan');
assert.equal(deck.author, 'Ana');
assert.equal(deck.language, 'en-US');
assert.deepEqual(deck.design.dimensions, {widthInches: 10, heightInches: 5.625});
assert.equal(deck.slides.length, 3);

const [one, two, three] = deck.slides;
assert.equal(one.title, 'Plan for Q3');
assert.equal(one.subtitle, 'Three moves');
// The master page's fill is the slide's background; the slide number frame is page furniture, not content.
assert.deepEqual(one.design, {background: '#102030'});
assert.equal(one.notes, 'Open with the customer story.\nPause for questions.');
assert.equal(one.hidden, undefined);
// The outline's bullets, nested with their level; runs carry the span's formatting and the frame's style chain (24 pt Inter).
const base = {fontSize: 24, fontFamily: 'Inter'};
assert.deepEqual(one.blocks[0], {type: 'list', list: [
  [{text: 'Hire ', ...base}, {text: 'two', bold: true, color: '#C00000', ...base}, {text: ' engineers', ...base}],
  {text: [{text: 'One  for import', ...base}], level: 1},
  [{text: 'Ship the checklist', ...base}],
]});
// A shape with no fill and no line is text; a freeform's outline is left out (it has no preset).
assert.deepEqual(one.blocks.slice(1), [{type: 'text', text: 'A text box shape'}]);
assert.equal(one.shapes.length, 2);
assert.deepEqual(one.shapes[0], {x: 0, y: round(12 / 2.54 / 5.625), width: 1, height: round(2 / 2.54 / 5.625), shape: { name: 'roundedRectangle', fill: '#729FCF', stroke: 'none', decorative: true }, layer: 'back'});
// rotate(-pi/2) about the corner (5cm, 2cm): a 2 x 4 cm box turned 90 degrees clockwise, its centre at (3cm, 3cm).
const turned = one.shapes[1];
assert.equal(turned.shape.name, 'ellipse');
assert.equal(turned.shape.rotate, 90);
assert.equal(turned.text, 'Turned');
assert.deepEqual([turned.x, turned.y], [round(2 / 2.54 / 10), round(1 / 2.54 / 5.625)]);

assert.equal(two.hidden, true);
assert.deepEqual(two.design, {background: '#FFFFFF'});
assert.equal(two.title, 'Numbers');
const byType = (type) => two.blocks.filter((block) => block.type === type);
// Header rows are the columns; trailing empty repeated cells are not columns; a covered cell is empty.
assert.deepEqual(byType('table'), [{type: 'table', table: {columns: ['Fix', 'Owner'], rows: [['Checklist', 'Support'], ['Both', '']]}}]);
// ODF's bar class is a column chart unless chart:vertical; chart:stacked makes it stacked; NaN is a gap.
assert.deepEqual(byType('chart'), [{type: 'chart', chart: {
  type: 'stacked-column',
  data: {columns: ['Category', 'Median', 'Worst'], rows: [['Import', 7, 12], ['Review', 5, null]]},
  alt: 'Days per stage', legend: 'none', dataLabels: 'none', axes: {category: { title: 'Stage' }},
}}]);
assert.equal(byType('image').length, 1);
assert.match(byType('image')[0].image.src, /^data:image\/png;base64,/);
assert.equal(byType('image')[0].image.alt, 'A dot');
assert.deepEqual(byType('list'), [{type: 'list', list: ['First', 'Second'], numbering: 'numbers'}]);

// A diagram slide (one with lines or connectors) keeps its drawing: framed text boxes stay where they were as overlay
// shapes, a straight connector glued to the middle of two of them is an OPF connector between them, its text a label
// beside it, a bent connector is drawn along its own route, a polyline is its outline, a loose line a line shape.
assert.equal(three.title, 'Flow');
assert.equal(three.blocks, undefined);
const cm = (value, edge) => round(value / 2.54 / edge);
const [draft, review, polyline, connector, label, bent, loose, aside, ...rest] = three.shapes;
assert.deepEqual(rest, []);
assert.deepEqual(draft, {id: 'odp-3-a', x: cm(1, 10), y: cm(5, 5.625), width: cm(4, 10), height: cm(2, 5.625), shape: { name: 'rectangle', fill: '#CCD6FF', stroke: {color: '#000000'}, verticalAlign: 'top' }, text: 'Draft', align: 'start'});
// Text keeps its horizontal alignment: a frame's paragraphs align to the start by default (OpenDocument's default),
// centered where the frame's style centers them (OPF's default, so no align); paragraphs that differ from the most
// common alignment carry their own on their first run, and left in right-to-left text is the end.
assert.equal(review.id, 'odp-3-b');
assert.deepEqual([review.text, review.align], ['Review', undefined]);
assert.equal(aside.align, 'end');
assert.deepEqual(aside.text, [{text: 'Owner\nDue\nملاحظة\n'}, {text: 'Note', align: 'start'}]);
assert.deepEqual(polyline.shape.path, {d: 'M0 0 L2000 0 L2000 2000', viewBox: '0 0 2000 2000'});
assert.deepEqual([polyline.shape.fill, polyline.shape.stroke], ['none', {color: '#3465A4', end: {type: 'triangle'}}]);
assert.deepEqual(connector, {connector: { from: { id: 'odp-3-a', site: 3 }, to: { id: 'odp-3-b', site: 1 }, route: 'straight', stroke: {color: '#3465A4', end: {type: 'triangle'}} }});
assert.equal(label.text, '[1]');
assert.equal(label.y, cm(6, 5.625), 'the label starts at the line and sits below it, not over it');
assert.deepEqual(bent.shape.path, {d: 'M12000 7000v1000h-9000v-1000', viewBox: '3000 7000 9000 1000'});
assert.deepEqual([bent.x, bent.y, bent.width], [cm(3, 10), cm(7, 5.625), cm(9, 10)]);
// From (20, 8) down to the left to (18, 10): the line preset flipped, its arrowhead still at the end.
assert.deepEqual(loose, {x: cm(18, 10), y: cm(8, 5.625), width: cm(2, 10), height: cm(2, 5.625), shape: { name: 'line', stroke: {color: '#3465A4', end: {type: 'triangle'}}, flip: 'horizontal', decorative: true }});

assert.deepEqual(diagnostics.map((d) => d.code).sort(), ['odp-custom-shape-skipped', 'odp-line-skipped', 'odp-picture-skipped']);
assert.equal(diagnostics.find((d) => d.code === 'odp-line-skipped').slide, 3, 'a dimension line is still left out');
assert.equal(diagnostics.find((d) => d.code === 'odp-picture-skipped').path, 'Pictures/logo.wmf');

// Inputs that are not an ODP fail with a code, never a crash.
await assert.rejects(fromOdp(new Uint8Array([1, 2, 3])), {code: 'invalid-odp'});
await assert.rejects(fromOdp('deck.odp'), {code: 'invalid-odp'});
await assert.rejects(fromOdp(odp({mimetype: strToU8('application/vnd.oasis.opendocument.text')})), {code: 'invalid-odp', message: /not an OpenDocument presentation/});
await assert.rejects(fromOdp(odp({'content.xml': strToU8('<office:document-content')})), {code: 'invalid-odp'});
await assert.rejects(fromOdp(odp({'content.xml': strToU8('<!DOCTYPE x [<!ENTITY a "b">]><x/>')})));
await assert.rejects(fromOdp(odp(), {onDiagnostic: 'no'}), {code: 'invalid-options'});

// A file LibreOffice wrote: the same deck as fromPptx reads from the PPTX it came from (text, lists, chart data, table, picture).
const bytes = await readFile(new URL('../../pptx/test/fixtures/libreoffice/first-deck-starter-libreoffice.odp', import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'), '3935f6e5e4dc8e6d8f7f3d1f89cdebbadd710b05d91a736e439e96ba5a8ea7b4', 'the retained LibreOffice file is unchanged');
const saved = await fromOdp(bytes);
assert.equal(saved.name, 'Q3 customer onboarding review');
assert.deepEqual(saved.slides.map((slide) => slide.title), ['Cut onboarding time by a third', 'Only 41% of customers go live on target', 'Import and review take most of the time', 'Three fixes, one owner each', 'What customers see on day one']);
assert.ok(saved.slides.every((slide) => slide.design?.background === '#011842'));
const plainText = (value) => (typeof value === 'string' ? value : value.map((run) => (typeof run === 'string' ? run : run.text)).join(''));
const list = saved.slides[0].blocks.find((block) => block.type === 'list');
assert.deepEqual(list.list.map(plainText), ['Median time to first value is 18 days; the target is 12', 'Most of the delay sits in data import and security review', 'Ask: fund two import engineers and a self-serve checklist']);
const chartBlock = saved.slides[2].blocks.find((block) => block.type === 'chart');
assert.deepEqual(chartBlock.chart.data, {columns: ['Category', 'Median days'], rows: [['Kickoff', 2], ['Data import', 7], ['Security review', 5], ['Training', 2], ['Go live', 2]]});
assert.equal(chartBlock.chart.type, 'column');
const table = saved.slides[3].blocks.find((block) => block.type === 'table').table;
assert.deepEqual(table.rows.at(-1), ['Two import engineers', 'Engineering', '2 days']);
const picture = saved.slides[4].blocks.find((block) => block.type === 'image').image.src;
assert.equal(picture, 'asset:onboarding-dashboard-four', 'a picture is stored in assets');
assert.match(pictureData(saved, picture), /^data:image\/png;base64,/);
assert.equal(Object.keys(saved).at(-1), 'assets');

function round(value) { return Math.round(value * 10000) / 10000; }
console.log('odp-import: ok');
