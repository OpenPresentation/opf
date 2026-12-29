// fromOdp keeps a file's own look: backgrounds, the artwork of the master page, fonts and title style, and the place of what a slide lays out.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { validate } from '@openpresentation/opf';
import { strToU8, zipSync } from 'fflate';
import { fromOdp } from '../src/index.js';

const NS = ['office:urn:oasis:names:tc:opendocument:xmlns:office:1.0', 'style:urn:oasis:names:tc:opendocument:xmlns:style:1.0', 'text:urn:oasis:names:tc:opendocument:xmlns:text:1.0', 'draw:urn:oasis:names:tc:opendocument:xmlns:drawing:1.0', 'fo:urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0', 'xlink:http://www.w3.org/1999/xlink', 'presentation:urn:oasis:names:tc:opendocument:xmlns:presentation:1.0', 'svg:urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0', 'smil:urn:oasis:names:tc:opendocument:xmlns:smil-compatible:1.0']
  .map((entry) => { const at = entry.indexOf(':'); return `xmlns:${entry.slice(0, at)}="${entry.slice(at + 1)}"`; }).join(' ');
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

/** A 10 by 5.625 inch file: its short edge is three quarters of the 7.5 inches OPF counts title sizes on. */
const file = (pages, { background = 'draw:fill="solid" draw:fill-color="#102030"', art = '' } = {}) => zipSync({
  mimetype: [strToU8('application/vnd.oasis.opendocument.presentation'), { level: 0 }],
  'styles.xml': strToU8(`<office:document-styles ${NS}>
    <office:styles><draw:gradient draw:name="G1" draw:style="linear" draw:start-color="#ff0000" draw:end-color="#0000ff" draw:angle="0"/><draw:gradient draw:name="G2" draw:style="radial" draw:cx="50%" draw:cy="50%" draw:start-color="#ff0000" draw:end-color="#0000ff"/></office:styles>
    <office:automatic-styles><style:page-layout style:name="PM1"><style:page-layout-properties fo:page-width="10in" fo:page-height="5.625in"/></style:page-layout>
    <style:style style:name="Mdp1" style:family="drawing-page"><style:drawing-page-properties ${background}/></style:style>
    <style:style style:name="Mgr1" style:family="graphic"><style:graphic-properties draw:fill="solid" draw:fill-color="#ffcc00" draw:stroke="none"/></style:style></office:automatic-styles>
    <office:master-styles><style:master-page style:name="Default" style:page-layout-name="PM1" draw:style-name="Mdp1">${art}</style:master-page></office:master-styles></office:document-styles>`),
  'content.xml': strToU8(`<office:document-content ${NS}><office:automatic-styles>
    <style:style style:name="dp1" style:family="drawing-page"><style:drawing-page-properties presentation:transition-type="automatic" presentation:duration="PT5S" smil:type="pushWipe" smil:subtype="fromRight"/></style:style>
    <style:style style:name="T1" style:family="text"><style:text-properties fo:font-size="36pt" fo:font-weight="bold" fo:color="#ffffff" fo:font-family="Inter"/></style:style>
    <style:style style:name="gr1" style:family="graphic"><style:graphic-properties draw:fill="solid" draw:fill-color="#ccd6ff" draw:stroke="none"/></style:style>
    </office:automatic-styles><office:body><office:presentation>${pages.map((page, i) => `<draw:page draw:name="P${i}" draw:master-page-name="Default" ${page.style ? `draw:style-name="${page.style}"` : ''}>${page.xml}</draw:page>`).join('')}</office:presentation></office:body></office:document-content>`),
  'Pictures/a.png': PNG,
});
const at = (x, y, width, height) => `svg:x="${x}in" svg:y="${y}in" svg:width="${width}in" svg:height="${height}in"`;
const words = (text, place, cls) => `<draw:frame ${place} ${cls ? `presentation:class="${cls}"` : ''}><draw:text-box><text:p><text:span text:style-name="T1">${text}</text:span></text:p></draw:text-box></draw:frame>`;
const open = async (...args) => {
  const codes = [], deck = await fromOdp(file(...args), { onDiagnostic: (item) => codes.push(item.code) }), report = validate(deck, { catalogs: [gallery] });
  assert.deepEqual(report.findings.filter((item) => item.severity === 'error'), []);
  return { deck, codes };
};

// A cover: the title stays where it stood, as the slide's title.
const cover = await open([{ style: 'dp1', xml: words('Annual review', at(1, 3, 5, 1), 'title') + words('What we learned', at(1, 4.1, 5, 0.5), 'subtitle') }], { art: `<draw:rect draw:style-name="Mgr1" ${at(0, 0, 10, 0.5)}/>` });
const [first] = cover.deck.slides;
assert.equal(first.title, 'Annual review');
assert.equal(first.subtitle, 'What we learned');
assert.equal(first.layout, 'custom:arrangement-1');
const record = cover.deck.catalogs.custom.layouts['arrangement-1'];
assert.equal(record.type, 'title');
assert.deepEqual(record.regions.map((region) => region.size), [53.3, 17.8, 1.8, 8.9, 18.2]);
assert.deepEqual(record.regions[1].regions.map((region) => [region.name, region.size]), [['gap-1', 10], ['title', 50], ['gap-2', 40]]);
assert.equal(first.design.title.fontSize, 48, '36 points on a slide 5.625 inches high are 48 on one of 7.5');
assert.equal(first.design.title.color.toLowerCase(), '#ffffff');
assert.equal((cover.deck.design.background ?? first.design.background), '#102030');
const band = (cover.deck.design.decoration ?? first.design.decoration)[0];
assert.deepEqual([band.x, band.y, band.width, band.shape.fill.toLowerCase()], [0, 0, 1, '#ffcc00']);
assert.equal(first.design.transition, 'push');
assert.equal(first.design.advance.after, 5);

// A slide with its title at the top is composed, and the deck names the shared title style once.
const plain = await open([1, 2].map((n) => ({ xml: words(`Slide ${n}`, at(0.5, 0.3, 9, 0.8), 'title') + words('A line of text', at(0.5, 1.5, 9, 1)) })));
assert.equal(plain.deck.catalogs, undefined);
assert.equal(plain.deck.design.title.fontSize, 48);
assert.equal(plain.deck.slides[0].design?.title, undefined);
assert.equal(plain.deck.slides[0].blocks[0].type, 'text');

// Words set out among shapes, or without a title, stay in place; a title on its side is drawn there.
const label = (x) => words('Label', at(x, 3, 2, 0.5)), icon = (x) => `<draw:ellipse draw:style-name="gr1" ${at(x, 2, 0.5, 0.5)}/>`;
const drawn = await open([{ xml: words('Steps', at(0.5, 0.3, 9, 0.8), 'title') + [1, 4, 7].map((x) => icon(x) + label(x)).join('') }, { xml: label(1) + label(6) }]);
assert.equal(drawn.deck.slides[0].title, 'Steps');
assert.equal(drawn.deck.slides[0].shapes.length, 6);
assert.deepEqual(drawn.deck.slides[1].shapes.map((shape) => shape.x), [0.1, 0.6]);
const turn = 'draw:transform="rotate (1.5707963267949) translate (0.5in 5in)"';
const side = await open([{ xml: `<draw:frame svg:width="4in" svg:height="1in" ${turn} presentation:class="title"><draw:text-box><text:p>Sideways</text:p></draw:text-box></draw:frame>${icon(4)}<draw:frame svg:width="4in" svg:height="1in" ${turn}><draw:image xlink:href="Pictures/a.png"/></draw:frame>` }]);
const [title, , picture] = side.deck.slides[0].shapes;
assert.equal(title.shape.rotate, -90);
assert.deepEqual([picture.x, picture.width, picture.height].map((value) => Math.round(value * 1000) / 1000), [0.05, 0.1, 0.711], 'a turned picture takes its upright box');

// Gradients: a linear one is itself, a round one becomes linear and says so.
const linear = await open([{ xml: words('One', at(0.5, 0.3, 9, 0.8), 'title') }], { background: 'draw:fill="gradient" draw:fill-gradient-name="G1"' });
assert.ok((linear.deck.slides[0].design?.background ?? linear.deck.design.background).gradient);
assert.deepEqual(linear.codes, []);
const round = await open([{ xml: words('One', at(0.5, 0.3, 9, 0.8), 'title') }], { background: 'draw:fill="gradient" draw:fill-gradient-name="G2"' });
assert.deepEqual(round.codes, ['odp-gradient-adapted']);

// A shape under the words it meets goes behind the content, and takes along what it covered; an empty placeholder holds nothing back.
const oval = (x, y) => `<draw:ellipse draw:style-name="gr1" ${at(x, y, 2, 1)}/>`, joint = '<draw:line svg:x1="8in" svg:y1="1.5in" svg:x2="9in" svg:y2="1.5in"/>', outline = (text) => words(text, at(1, 2, 4, 2), 'outline');
const layers = async (text) => (await open([{ xml: words('Stacked', at(0.5, 0.3, 9, 0.8), 'title') + oval(2.5, 4.2) + oval(2, 3.4) + outline(text) + oval(3, 2.5) + joint }])).deck.slides[0].shapes.filter((shape) => shape.shape?.name === 'ellipse').map((shape) => shape.layer);
assert.deepEqual(await layers('Words'), ['back', 'back', undefined]);
assert.deepEqual(await layers(''), [undefined, undefined, undefined]);
console.log('odp-look: ok');
