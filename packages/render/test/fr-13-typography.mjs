// FR-13: the renderer draws the typography keys as core lays them out: small capitals at 0.8 of the size in a tspan, letterSpacing as letter
// spacing, the lines of a spaced text at their own positions, design.tag's color on the slide tag, and a weight the loaded faces do not
// hold drawn with the nearest face and reported once per deck, family and weight.
import {bare} from './bare-theme.mjs';
import assert from 'node:assert/strict';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import sharp from 'sharp';
import {defaultCatalog, toPng, toSvg} from './catalog-harness.mjs';

const fonts = await loadFonts({pack: 'office'});
const white = '#FFFFFF';
// These tests are about the engine's own text settings: a deck that names no theme is drawn in a bare one, not in the default theme's look.
const render = (deck, diagnostics = []) => toSvg(bare(deck), 1, {fonts, trace: true, onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
const textAt = (svg, path) => [...svg.matchAll(/<(text)\b([^>]*)>/g)].filter(([, , attrs]) => attrs.includes(`data-opf-path="${path}"`));

// The default tag is unchanged: the primary color, bold, capitals.
{
  const design = {colorScheme: 'cool-horizon', fontScheme: 'aptos', background: white};
  const svg = render({design, slides: [{tag: 'Quarterly review', title: 'A title'}]});
  const [[, , attrs]] = textAt(svg, 'slides.0.tag');
  // The scheme's primary (accent1), read from the gallery record so a scheme retune does not restate this test.
  assert.match(attrs, new RegExp(`fill="${defaultCatalog.colorSchemes['cool-horizon'].accent1}"`, 'i'));
  assert.match(attrs, /font-weight="700"/);
  assert.match(svg, />QUARTERLY REVIE(?:<tspan letter-spacing="0">)?W</);
}

// design.tag: color, weight, no capitals, no letterSpacing.
{
  const design = {colorScheme: 'cool-horizon', fontScheme: 'aptos', background: white, tag: {color: '#5A6472', fontWeight: 400, caps: 'none', letterSpacing: 0, fontSize: 13.5}};
  const svg = render({design, slides: [{tag: 'Quarterly review', title: 'A title'}]});
  const [[, , attrs]] = textAt(svg, 'slides.0.tag');
  assert.match(attrs, /fill="#5A6472"/i);
  assert.match(attrs, /font-weight="400"/);
  assert.doesNotMatch(attrs, /letter-spacing/);
  assert.match(svg, />Quarterly review</, 'caps none draws the tag as written');
}

// Small capitals: the lower-case stretches drawn as capitals at 0.8 of the size.
{
  const svg = render({design: {fontScheme: 'aptos', background: white}, slides: [{title: 'T', blocks: [{text: 'Small caps', caps: 'small'}]}]});
  const line = svg.match(/<text[^>]*data-opf-path="slides\.0\.blocks\.0\.text"[^>]*font-size="([\d.]+)"[^>]*>(.*?)<\/text>/);
  assert.ok(line, 'the text is drawn');
  const size = Number(line[1]);
  const tspans = [...line[2].matchAll(/<tspan font-size="([\d.]+)">([^<]*)<\/tspan>/g)];
  assert.deepEqual(tspans.map(match => match[2]), ['MALL', 'CAPS']);
  for (const [, small] of tspans) assert.ok(Math.abs(Number(small) - size * 0.8) < 0.02);
}

// Letter spacing: letter spacing in em of the size.
{
  const svg = render({design: {fontScheme: 'aptos', background: white}, slides: [{title: 'T', text: [{text: 'Tracked label', letterSpacing: 0.12}]}]});
  // A line of one run carries it on its text element, a run among others on its tspan.
  const tspan = svg.match(/<(?:text|tspan) data-opf-text-end="13" data-opf-text-start="0"[^>]*font-size="([\d.]+)"[^>]*letter-spacing="([\d.]+)"/);
  assert.ok(tspan, 'the run carries letter spacing');
  assert.ok(Math.abs(Number(tspan[2]) - Number(tspan[1]) * 0.12) < 0.02);
}

// Line and paragraph spacing: the lines of a spaced text keep core's positions.
{
  const svg = render({design: {fontScheme: 'aptos', background: white}, slides: [{title: 'T', blocks: [{text: 'First paragraph.\nSecond paragraph.', lineHeight: 1.5, paragraphSpacing: 1}]}]});
  const group = svg.match(/<g[^>]*data-opf-path="slides\.0\.blocks\.0\.text"[^>]*data-opf-rich-lines="([^"]*)"/);
  assert.ok(group, 'a spaced text draws as runs with traced lines');
  const lines = JSON.parse(group[1].replaceAll('&quot;', '"'));
  const sizes = [...svg.matchAll(/<text data-opf-text-end="\d+" data-opf-text-start="\d+"[^>]*font-size="([\d.]+)"[^>]*y="([\d.]+)">(First|Second) paragraph/g)];
  assert.equal(sizes.length, 2);
  const size = Number(sizes[0][1]);
  assert.ok(Math.abs(lines[1].y - lines[0].y - size * 2.5) < 0.02, 'one pitch of 1.5 and one size of paragraph spacing');
  assert.ok(Math.abs(Number(sizes[1][2]) - Number(sizes[0][2]) - size * 2.5) < 0.02);
}

// Weight: the nearest loaded face, reported once per deck, family and weight; a face the pack holds is not reported.
{
  const diagnostics = [];
  render({design: {fontScheme: 'aptos', background: white}, slides: [
    {title: [{text: 'Light title', fontWeight: 300}], text: [{text: 'Light', fontWeight: 300}, ' and ', {text: 'semibold', fontWeight: 600}, ' and ', {text: 'bold', fontWeight: 700}]},
  ]}, diagnostics);
  const substituted = diagnostics.filter(diagnostic => diagnostic.code === 'font-weight-substituted');
  assert.deepEqual(substituted.map(diagnostic => [diagnostic.fontFamily, diagnostic.weight, diagnostic.drawnWeight]).sort(), [['Intos Display', 300, 400], ['Intos', 300, 400], ['Intos', 600, 700]]);
  for (const diagnostic of substituted) assert.equal(typeof diagnostic.message, 'string');
  // Montserrat ships a 900 face (Arial Black's replacement): asked for, it is drawn and not reported.
  const black = [];
  render({design: {background: white}, slides: [{title: 'T', text: [{text: 'Black', fontWeight: 900, fontFamily: 'Montserrat'}]}]}, black);
  assert.deepEqual(black.filter(diagnostic => diagnostic.code === 'font-weight-substituted'), []);
}

// An author's weight the metric row does not declare (Aptos Display 300) resolves to the declared replacement's nearest weight in
// metric mode, reported visual, without first needing the role's own face; the same weight without an author's request still throws.
{
  const metric = fonts.registry;
  const light = metric.resolveFont({fontFamily: 'Aptos Display', fontWeight: 300, requestedWeight: 300});
  assert.deepEqual([light.resolvedFamily, light.resolvedWeight, light.compatibility], ['Intos Display', 400, 'visual']);
  assert.throws(() => metric.resolveFont({fontFamily: 'Aptos Display', fontWeight: 300}), {code: 'font-unavailable'});
  assert.throws(() => metric.resolveFont({fontFamily: 'Aptos', fontWeight: 500}), {code: 'font-unavailable'});
}

// Untracked small capitals (a title and a run) carry no textLength: their smaller letters are tspans of another size, and resvg garbled a
// textLength over them (the capitals vanished under white blobs).
{
  const deck = caps => ({design: {background: white}, slides: [{title: [{text: 'Small Capitals Title', caps}],
    blocks: [{text: [{text: 'Mixed Case small caps', caps}, ' then plain']}]}]});
  const svg = render(deck('small'));
  const spanned = [...svg.matchAll(/<text\b([^>]*)>((?:(?!<\/text>).)*?)<\/text>/gs)].filter(([, , body]) => body.includes('<tspan font-size='));
  assert.ok(spanned.length >= 2, 'the title and the run draw small capitals in tspans');
  for (const [, attrs] of spanned) assert.doesNotMatch(attrs, /textLength/, 'no textLength over a small-capitals tspan');
  // PNG coverage: the slide rasterizes exactly as the same SVG with every textLength over a small-capitals tspan removed (before the fix
  // resvg dropped the title's capitals and smeared the rest).
  const drawn = toSvg(deck('small'), 1, {fonts});
  const unstretched = drawn.replace(/<text\b([^>]*)>((?:(?!<\/text>).)*?)<\/text>/gs, (whole, attrs, body) =>
    body.includes('<tspan font-size=') ? `<text${attrs.replace(/\s(?:textLength|lengthAdjust)="[^"]*"/g, '')}>${body}</text>` : whole);
  const pixels = async svgText => { const png = await toPng(svgText, {fonts, scale: 0.5}); return sharp(png.data ?? png).raw().toBuffer(); };
  assert.ok((await pixels(drawn)).equals(await pixels(unstretched)), 'small capitals rasterize as drawn, with no textLength stretch');
}

// Capitals on a run that holds a {{ }} token draw the filled-in text in capitals; a rich text variable used whole (var:) keeps its runs' caps.
{
  const plain = svg => [...svg.matchAll(/<text\b[^>]*>((?:(?!<\/text>)[\s\S])*?)<\/text>/g)].map(([, body]) => body.replace(/<[^>]*>/g, ''));
  const variables = {region: {type: 'text', value: [{text: 'North coast', caps: 'all'}]}};
  const token = plain(render({name: 'Spring review', language: 'en-US', design: {background: white}, slides: [{title: 'T', text: [{text: '{{deck.name}}', caps: 'all'}, ' for {{region}}']}], variables}));
  assert.ok(token.some(text => text.includes('SPRING REVIEW')), 'a capitals run holding a token draws its value in capitals');
  assert.ok(token.some(text => text.includes('for North coast')), 'a token inside a plain run takes the variable as plain text');
  const whole = plain(render({name: 'V', language: 'en-US', design: {background: white}, slides: [{title: 'T', text: 'var:region'}], variables}));
  assert.ok(whole.some(text => text.includes('NORTH COAST')), "a variable used whole keeps its runs' capitals");
}

// Author letterSpacing is kept on a line break and on an arrow (only a joining script drops it): every line of both texts carries letter spacing.
{
  const svg = render({design: {background: white}, slides: [{title: 'T', blocks: [{text: 'OVERVIEW\nSecond paragraph', letterSpacing: 0.12}, {text: 'PLAN → BUILD', letterSpacing: 0.12}]}]});
  const elements = [...svg.matchAll(/<text\b[^>]*>(?:(?!<\/text>)[\s\S])*?<\/text>/g)].map(([element]) => element);
  for (const line of ['OVERVIEW', 'Second paragraph', 'PLAN → BUILD']) {
    const drawn = elements.filter(element => element.replace(/<[^>]*>/g, '').includes(line));
    assert.ok(drawn.length > 0, `${JSON.stringify(line)} is drawn`);
    for (const element of drawn) {
      const spacing = [...element.matchAll(/letter-spacing="([\d.]+)"/g)].map(([, value]) => Number(value));
      assert.ok(spacing[0] > 0, `${JSON.stringify(line)} keeps its letter spacing`);
    }
  }
}

console.log('FR-13: small capitals, letterSpacing, spacing, design.tag and weight substitution draw as core lays them out.');
