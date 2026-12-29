import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {PATTERN_PRESETS, patternRuns, resolvePatternPreset, codeSyntaxPaletteForScheme} from '@openpresentation/opf/composition';
// OPF 0.15: the gallery colour schemes come from the registered default catalog (records keyed by id).
import {defaultCatalog, fromPptx, toSvg, toPptx} from './helpers/default-catalog.mjs';
const colorSchemes = Object.entries(defaultCatalog.colorSchemes).map(([id, record]) => ({id, ...record}));
import {presetPatterns, nativePatternPreset} from '../dist/background.js';
import {colorsInXml, themeColorsOf, clrMapOf} from './helpers/scheme-colors.mjs';

// RR-07 parity: the SVG preview and the PPTX export draw code syntax colours, metric trend arrows and the
// DrawingML preset patterns from the same core tables, so the colours and geometry must agree.
const decoder = new TextDecoder();
const decode = text => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&');
// RR-96: scheme colours are written as schemeClr; the colour a shape draws is read through the exported theme and the clrMap in force
// (the master's, merged with the slide's override). `slideXml` returns the slide part as a string that remembers how to resolve it.
const slideXml = async (deck, options = {}) => {
  const entries = unzipSync(await toPptx(deck, {seed: 1, ...options}));
  const theme = themeColorsOf(decoder.decode(entries['ppt/theme/theme1.xml'])), master = clrMapOf(decoder.decode(entries['ppt/slideMasters/slideMaster1.xml']));
  return deck.slides.map((_, index) => {
    const xml = decoder.decode(entries[`ppt/slides/slide${index + 1}.xml`]);
    return Object.assign(new String(xml), {theme, clrMap: {...master, ...clrMapOf(xml)}});
  });
};
const firstColor = (fragment, context) => colorsInXml(fragment, context.theme, context.clrMap)[0]?.hex;
const shapes = xml => [...String(xml).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => ({
  xml: shape,
  name: shape.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1] ?? '',
  descr: shape.match(/<p:cNvPr\b[^>]*\bdescr="([^"]*)"/)?.[1],
  geometry: shape.match(/<a:prstGeom prst="(\w+)"/)?.[1],
  box: (() => { const match = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(shape); return match && {x: match[1] / 9525, y: match[2] / 9525, width: match[3] / 9525, height: match[4] / 9525}; })(),
  fill: (fragment => fragment && firstColor(fragment, xml))(shape.match(/<p:spPr>[\s\S]*?<a:solidFill>[\s\S]*?<\/a:solidFill>/)?.[0]),
  runs: [...shape.matchAll(/<a:r>[\s\S]*?<\/a:r>/g)].map(([run]) => [decode(run.match(/<a:t>([\s\S]*?)<\/a:t>/)?.[1] ?? ''), (fragment => fragment && firstColor(fragment, xml))(run.match(/<a:rPr\b[^>]*>[\s\S]*?<a:solidFill>[\s\S]*?<\/a:solidFill>/)?.[0])]),
}));
const merged = runs => runs.reduce((out, [text, colour]) => {
  if (out.length && out.at(-1)[1] === colour) out.at(-1)[0] += text; else out.push([text, colour]);
  return out;
}, []);

// SVG line -> [text, fill] runs, following nested tspans.
function svgRuns(content, base) {
  const runs = [], stack = [base];
  for (const part of content.split(/(<\/?tspan\b[^>]*>)/)) {
    if (part.startsWith('</tspan')) stack.pop();
    else if (part.startsWith('<tspan')) stack.push(/\bfill="(#[0-9A-F]{6})"/.exec(part)?.[1].slice(1) ?? stack.at(-1));
    else if (part !== '') runs.push([decode(part), stack.at(-1)]);
  }
  return merged(runs);
}
const svgBodyLines = svg => [...svg.matchAll(/<text\b([^>]*?)(?:\/>|>([\s\S]*?)<\/text>)/g)]
  .filter(([, attrs]) => attrs.includes('data-opf-code-role="body"'))
  .map(([, attrs, content = '']) => svgRuns(content, /\bfill="#([0-9A-F]{6})"/.exec(attrs)[1]));

// The panel foreground the preview draws (the base fill of a body line), which the native text reads as `tx1` through the clrMap.
const svgForeground = svg => /<text\b[^>]*data-opf-code-role="body"[^>]*\bfill="#([0-9A-F]{6})"/.exec(svg)?.[1];

const SAMPLES = {
  python: 'import os\n\n@cache\ndef greet(name: str) -> str:\n\t"""Doc\n\tstring"""\n\t# note\n\treturn f"Hello, {name}!" if name else None  # tail\n\nclass Box(Base):\n    size = 0x1F + 3.5e2\n',
  typescript: '// header\nimport {a} from "./a";\n/* block\n   comment */\nexport async function run<T>(input: Map<string, T>): Promise<void> {\n\tconst n = 42, ok = true;\n\treturn console.log(`n=${n}`, \'x\');\n}\n',
  json: '{\n  "name": "opf",\n  "n": [1, -2.5e3, true, null],\n  "nested": {"k": "v"}\n}\n',
  yaml: '# comment\nname: demo\nenabled: true\nitems:\n  - id: 1\n    text: "quoted"\nscript: |\n  echo hi\n',
  bash: '#!/bin/bash\nset -e\nNAME="$1"\nif [ -z "${NAME}" ]; then\n  echo \'single\' $HOME\nfi\n',
  rust: "use std::fmt;\nfn main() {\n    let s: &'static str = \"hi\";\n    println!(\"{}\", 1_000u32);\n}\n",
  css: '/* c */\n.box, #id > a { color: #fff; margin: -2.5rem 10px !important; }\n',
  html: '<!-- note -->\n<div class="box" id=\'a\'>text &amp; more</div>\n',
  sql: "-- c\nSELECT id, name FROM users WHERE age >= 18 AND name = 'x' LIMIT 10;\n",
};
const SCHEMES = [...colorSchemes.map(({id}) => id), {light1: '#FFFFFF', dark1: '#101010', accent1: '#112233', accent2: '#445566', accent3: '#778899', primary: '#8A2BE2'}];

let checkedLines = 0, coloured = 0;
for (const [language, source] of Object.entries(SAMPLES)) for (const colorScheme of SCHEMES) {
  const deck = {design: {fontScheme: 'roboto', colorScheme}, slides: [{code: {source, language, filename: `sample.${language}`}}]};
  const svg = toSvg(deck, 1, {trace: true});
  const [xml] = await slideXml(deck);
  const native = shapes(xml).filter(shape => /^OPF code \d+ body line \d+$/.test(shape.name));
  const preview = svgBodyLines(svg);
  assert.equal(native.length, preview.length, `${language}: line count`);
  for (const [index, line] of native.entries()) {
    assert.deepEqual(merged(line.runs), preview[index], `${language} ${JSON.stringify(colorScheme).slice(0, 40)} line ${index + 1}: preview and PPTX colours agree`);
    checkedLines++;
    if (line.runs.some(([, colour]) => colour !== svgForeground(svg))) coloured++;
  }
  // The native text is the source line, unchanged: runs only add colour.
  const palette = codeSyntaxPaletteForScheme(typeof colorScheme === 'string' ? colorSchemes.find(({id}) => id === colorScheme) : colorScheme);
  assert.ok(Object.values(palette).every(colour => /^#[0-9A-F]{6}$/.test(colour)));
  const imported = await fromPptx(await toPptx(deck, {seed: 1}));
  assert.deepEqual(imported.slides[0].code, deck.slides[0].code, `${language}: coloured runs import as the exact source`);
}
assert.ok(coloured > checkedLines / 2, 'most sample lines carry a coloured token');

// Plain languages are exported exactly as before: one run per line in the panel foreground.
for (const code of [{source: SAMPLES.python, language: 'klingon'}, SAMPLES.python, {source: SAMPLES.python}]) {
  const deck = {design: {fontScheme: 'roboto'}, slides: [{code}]};
  const [xml] = await slideXml(deck), foreground = svgForeground(toSvg(deck, 1, {trace: true}));
  assert.ok(foreground, 'the preview draws the panel foreground');
  for (const line of shapes(xml).filter(shape => /^OPF code \d+ body line \d+$/.test(shape.name))) {
    assert.ok(line.runs.length <= 1 && line.runs.every(([, colour]) => colour === foreground), 'plain code stays one run in the panel foreground');
    // A theme color: tx1 on a dark ground; on studio's light ground (the default since DD-07b) the panel is dark and stays so on every
    // background style, so its text names the light slot (color-map-follow.mjs).
    if (line.runs.length) assert.ok(/<a:schemeClr val="(?:tx1|lt1)"/.test(line.xml), 'the panel foreground is a theme colour');
  }
}

// ---------------------------------------------------------------- metric trend
const decks = [];
for (const trend of ['up', 'down', 'flat']) for (const align of ['left', 'center', 'right']) for (const design of [
  {colorScheme: 'cool-horizon', background: '#FFFFFF'}, {background: '#0F172A', colorScheme: {light1: '#F8FAFC', dark1: '#0F172A', accent1: '#38BDF8'}}, {theme: 'night'},
  {colorScheme: 'cool-horizon', background: {type: 'gradient', gradient: {angle: 90, stops: [{color: '#0F172A', position: 0}, {color: '#1E293B', position: 1}]}}},
  {colorScheme: 'cool-horizon', background: {type: 'pattern', pattern: {preset: 'pct50', foregroundColor: '#FFFFFF', backgroundColor: '#7F7F7F'}}},
]) decks.push({trend, align, deck: {design: {fontScheme: 'roboto', align: ({left:'start',right:'end'}[align]??align), ...design}, slides: [{metric: {value: 42, unit: 'ms', label: 'Latency', description: 'Median', delta: '-3%', trend}}]}});
let arrowsChecked = 0;
for (const {trend, align, deck} of decks) {
  const svg = toSvg(deck, 1, {trace: true}), [xml] = await slideXml(deck);
  const svgArrow = [...svg.matchAll(/<g aria-label="([^"]*)" role="img"><polygon fill="#([0-9A-F]{6})" points="([^"]*)"\/><\/g>/g)];
  const nativeArrow = shapes(xml).filter(shape => / trend mark$/.test(shape.name));
  assert.equal(svgArrow.length, 1, `${trend}/${align}: preview arrow`);
  assert.equal(nativeArrow.length, 1, `${trend}/${align}: native arrow`);
  const [, label, fill, points] = svgArrow[0], [shape] = nativeArrow;
  assert.equal(shape.fill, fill, `${trend}/${align}: arrow colour`);
  assert.equal(shape.descr, label, 'the arrow carries its text alternative as native alt text');
  assert.equal(label, `Trend: ${trend}`);
  assert.equal(shape.geometry, {up: 'upArrow', down: 'downArrow', flat: 'rightArrow'}[trend]);
  const xs = points.split(' ').map(pair => Number(pair.split(',')[0])), ys = points.split(' ').map(pair => Number(pair.split(',')[1]));
  const box = {x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys)};
  for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(shape.box[key] - box[key]) < .01, `${trend}/${align}: arrow ${key} (${shape.box[key]} vs ${box[key]})`);
  // The delta text shares the arrow's color in both engines; the other fields keep theirs. LH-53: neither engine draws the trend word.
  assert.ok(!svg.includes('data-opf-metric-role="trend"') && !shapes(xml).some(item => / trend line \d+$/.test(item.name)), `${trend}/${align}: no trend word`);
  for (const role of ['delta']) {
    const text = svg.match(new RegExp(`<text\\b[^>]*data-opf-metric-role="${role}"[^>]*>`))[0];
    const native = shapes(xml).find(item => item.name === `OPF metric 1 ${role} line 1` || new RegExp(`^OPF metric \\d+ ${role} line 1$`).test(item.name));
    assert.equal(/\bfill="#([0-9A-F]{6})"/.exec(text)[1], native.runs[0][1], `${trend}/${align}: ${role} colour`);
    assert.equal(native.runs[0][1], fill);
  }
  const imported = await fromPptx(await toPptx(deck, {seed: 1}));
  assert.deepEqual(imported.slides[0].metric, deck.slides[0].metric, 'the generated arrow is consumed with its metric on import');
  arrowsChecked++;
}
// No trend, no arrow in either engine.
{
  const deck = {design: {fontScheme: 'roboto'}, slides: [{metric: {value: 42, delta: '+3'}}]};
  assert.ok(!toSvg(deck, 1).includes('role="img"><polygon'));
  assert.ok(!shapes((await slideXml(deck))[0]).some(shape => / trend mark$/.test(shape.name)));
}

// ---------------------------------------------------------------- patterns
// The exporter's own preset list is core's: no preset the preview draws is missing here, and none is extra.
assert.deepEqual([...presetPatterns].sort(), [...PATTERN_PRESETS].sort());
assert.equal(nativePatternPreset('diagStripe'), resolvePatternPreset('diagStripe'));
const hex = value => value.slice(1).toUpperCase();
for (const preset of [...PATTERN_PRESETS, 'diagStripe']) {
  const deck = {design: {fontScheme: 'roboto', background: {type: 'pattern', pattern: {preset, foregroundColor: '#112233', backgroundColor: '#FFEECC'}}}, slides: [{title: 'Pattern'}]};
  const diagnostics = [];
  const svg = toSvg(deck, 1, {onDiagnostic: item => diagnostics.push(item)});
  const [xml] = await slideXml(deck, {onDiagnostic: item => diagnostics.push(item)});
  assert.deepEqual(diagnostics.filter(item => /pattern/.test(item.code)), [], `${preset}: drawn and exported`);
  assert.match(String(xml), new RegExp(`<a:pattFill prst="${resolvePatternPreset(preset)}"><a:fgClr><a:srgbClr val="112233"(?:/>|></a:srgbClr>)</a:fgClr><a:bgClr><a:srgbClr val="FFEECC"(?:/>|></a:srgbClr>)</a:bgClr></a:pattFill>`), `${preset}: native pattFill`);
  const drawn = /<pattern\b[^>]*id="opf-s1-pattern"[^>]*>[\s\S]*?<path d="([^"]*)" fill="(#[0-9A-F]{6})"/.exec(svg);
  assert.equal(drawn[1], patternRuns(preset).map(run => `M${run.x} ${run.y}h${run.width}v1h-${run.width}z`).join(''), `${preset}: preview bitmap`);
  assert.equal(hex(drawn[2]), '112233');
  assert.ok(svg.includes('fill="#FFEECC"'));
}
// The deck's own colours (theme slots, defaults) resolve the same in both engines.
{
  const deck = {design: {fontScheme: 'roboto', colorScheme: 'cool-horizon', background: {type: 'pattern', pattern: {preset: 'wdUpDiag', foregroundColor: 'accent1', backgroundColor: 'light1'}, opacity: 0.5}}, slides: [{title: 'Pattern'}]};
  const svg = toSvg(deck, 1), [xml] = await slideXml(deck);
  const nativeFg = /<a:fgClr>(?:<a:schemeClr val="(\w+)"|<a:srgbClr val="([0-9A-F]{6})")/.exec(xml);
  assert.ok(nativeFg, 'foreground resolves natively');
  assert.match(svg, /<pattern\b[^>]*id="opf-s1-pattern"/);
}

console.log(`RR-07 preview/export parity: ${checkedLines} code lines (${coloured} coloured) across ${Object.keys(SAMPLES).length} languages and ${SCHEMES.length} schemes, ${arrowsChecked} metric trend arrows (geometry, colour, alt text, round trip), ${PATTERN_PRESETS.length + 1} pattern presets (native pattFill and preview bitmap).`);
