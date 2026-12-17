// 0.38: OPF's own diagram families. PowerPoint has no native chart for a chord diagram, a circle packing, an arc diagram or a tile map, and
// pele has no family for them, so OPF reads their Mermaid-style text and lays them out itself, in pele's SVG dialect: the painter, the
// preview and the PPTX export treat the drawing as one of pele's.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DIAGRAM_SHAPE_FAMILIES, OPF_DIAGRAM_FAMILIES, checkDiagram, composeSlide, diagramPalette, diagramsPending, layoutDiagram, paintDiagram} from '../dist/composition.js';
import {fromMarkdown, toMarkdown} from '../dist/markdown.js';
import {validate} from '../dist/index.js';

const measure = (text, size, style) => Array.from(text).length * size * (style.mono ? .6 : style.bold ? .58 : .52);
const deck = slides => ({$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Families', language: 'en-US', slides});
const lay = (source, options = {}) => layoutDiagram(source, {width: 1100, height: 520, nominal: 32, floor: 16, measure, idPrefix: 'f', ...options});
const issue = source => {
  const result = checkDiagram(source);
  assert.equal(result.ok, false, `${source} should not draw`);
  return result.issue;
};

export const SOURCES = {
  chord: 'chord-beta\nAlpha,Beta,12\nAlpha,Gamma,8\nBeta,Gamma,5\nGamma,Delta,4\nDelta,Alpha,3',
  pack: 'pack-beta\n"Fruit"\n  "Apples": 30\n  "Pears": 12\n"Vegetables"\n  "Leeks": 9\n  "Roots"\n    "Carrots": 6\n    "Beets": 3',
  arc: 'arc-beta\nnodes North, East, South, West\nNorth,South,5\nEast,West,2\nNorth,East,1\nSouth,West',
  tilemap: 'tilemap-beta\nNW,1,1,10\nNE,2,1,40\nSW,1,2,-5\nSE,2,2,25.5',
};
const count = (svg, pattern) => (svg.match(pattern) ?? []).length;
const luminance = hex => [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((sum, c, at) => sum + c * [0.2126, 0.7152, 0.0722][at], 0);
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('four OPF families, named on the first line with or without -beta, drawn as shapes in PowerPoint', () => {
  assert.deepEqual([...OPF_DIAGRAM_FAMILIES], ['chord', 'pack', 'arc', 'tilemap']);
  for (const [family, source] of Object.entries(SOURCES)) {
    assert.deepEqual(checkDiagram(source), {ok: true, type: family}, family);
    assert.deepEqual(checkDiagram(source.replace(`${family}-beta`, family)), {ok: true, type: family}, `${family} without -beta`);
    assert.deepEqual(checkDiagram(`%% a comment\n\n${source}`), {ok: true, type: family}, `${family} after a comment`);
    assert.ok(DIAGRAM_SHAPE_FAMILIES.includes(family), `${family} is written as shapes`);
  }
  // They are Mermaid sources: a string or { source } with the default syntax; nothing waits for a pele type.
  assert.deepEqual(checkDiagram({source: SOURCES.chord}), {ok: true, type: 'chord'});
  assert.deepEqual(diagramsPending(deck(Object.values(SOURCES).map(source => ({diagram: source})))), []);
  // A pele family keeps its own reader: `chordDiagram` or `packet` is not one of OPF's.
  assert.deepEqual(checkDiagram('packet\n0-15: "Source port"'), {ok: true, type: 'packet'});
});

test('malformed sources are findings with their line and column', () => {
  assert.deepEqual(issue('chord-beta\nA,B'), {code: 'diagram-syntax', message: 'A row is written source,target,value.', line: 2, column: 1});
  assert.deepEqual(issue('chord-beta\nA,B,many'), {code: 'diagram-syntax', message: 'The value is a number: "many".', line: 2, column: 5});
  assert.deepEqual(issue('chord-beta\nA,B,0'), {code: 'diagram-syntax', message: 'The value is a number above 0: "0".', line: 2, column: 5});
  assert.deepEqual(issue('chord-beta\n"A,B,3'), {code: 'diagram-syntax', message: 'A quoted field is not closed with ".', line: 2, column: 1});
  assert.deepEqual(issue('chord-beta\n,B,3'), {code: 'diagram-syntax', message: 'The source has no name.', line: 2, column: 1});
  assert.equal(issue('chord-beta').message, 'The chord diagram has no rows; write source,target,value on each line.');
  assert.deepEqual(issue('arc-beta\nA,B\nnodes A, B'), {code: 'diagram-syntax', message: 'The nodes line comes first, before any link, and once.', line: 3, column: 1});
  assert.deepEqual(issue('arc-beta\nnodes A, B, A'), {code: 'diagram-syntax', message: 'The node "A" is listed twice.', line: 2, column: 13});
  assert.deepEqual(issue('pack-beta\n"Group": 4\n  "Leaf": 2'), {code: 'diagram-syntax', message: '"Group" has a value, so it cannot hold circles; give the value to the circles inside it.', line: 3, column: 1});
  assert.deepEqual(issue('pack-beta\n"Group"\n"Other": 3'), {code: 'diagram-syntax', message: '"Group" has neither a value nor indented circles inside it.', line: 2, column: 1});
  assert.deepEqual(issue('pack-beta\n"Leaf" 3'), {code: 'diagram-syntax', message: 'Write a value after a colon: "Leaf": 12.', line: 2, column: 8});
  assert.deepEqual(issue('tilemap-beta\nA,1,1\nB,1,1'), {code: 'diagram-syntax', message: 'The tile "B" is on the cell of "A" (column 1, row 1).', line: 3, column: 3});
  assert.deepEqual(issue('tilemap-beta\nA,1.5,1'), {code: 'diagram-syntax', message: 'The column is a whole number from 1 to 100: "1.5".', line: 2, column: 3});
  assert.deepEqual(issue('tilemap-beta\nA,1,101'), {code: 'diagram-syntax', message: 'The row is a whole number from 1 to 100: "101".', line: 2, column: 5});
  assert.equal(issue('tilemap-beta\nA,1').message, 'A tile is written label,column,row or label,column,row,value.');
  // Limits: a slide holds one readable drawing.
  const rows = Array.from({length: 501}, (_, index) => `n${index},m${index},1`).join('\n');
  assert.equal(issue(`chord-beta\n${rows}`).code, 'diagram-limit');
  assert.equal(issue(`tilemap-beta\n${Array.from({length: 501}, (_, index) => `t${index},${1 + index % 100},${1 + Math.floor(index / 100)}`).join('\n')}`).code, 'diagram-limit');
  assert.equal(issue(`pack-beta\n${Array.from({length: 17}, (_, depth) => `${'  '.repeat(depth)}"L${depth}"`).join('\n')}: 1`).code, 'diagram-limit');
  assert.equal(issue(`chord-beta\n${'A,B,1\n'.repeat(4000)}`).code, 'diagram-limit');
});

test('the drawing is in pele\'s SVG dialect: CSS variables, node and label classes, the root aliases', () => {
  for (const [family, source] of Object.entries(SOURCES)) {
    const laid = lay(source);
    assert.equal(laid.type, family);
    assert.match(laid.svg, new RegExp(`^<svg xmlns="http://www.w3.org/2000/svg" class="pele pele-${family}" viewBox="0 0 ${laid.width} ${laid.height}"`));
    assert.match(laid.svg, /style="--_bg:var\(--pele-bg,#fff\);--_fg:var\(--pele-fg,#1f1f1f\);/);
    assert.ok(count(laid.svg, /class="pele-node /g) > 0, `${family} has nodes`);
    assert.ok(!/NaN|Infinity/.test(laid.svg), `${family} has finite numbers`);
    assert.ok(laid.fontSize >= 16 && laid.smallestText >= 12, `${family} is readable`);
  }
  const chord = lay(SOURCES.chord).svg;
  assert.equal(count(chord, /class="pele-node pele-chord-group"/g), 4, 'one arc per group');
  assert.equal(count(chord, /class="pele-chord-ribbon"/g), 5, 'one ribbon per pair');
  assert.match(chord, /data-id="Alpha-&gt;Beta" data-from="Alpha" data-to="Beta" d="M[^"]+Q0,0 [^"]+Z" fill="var\(--pele-series-1\)"/, 'a ribbon in its source\'s series color, through the center');
  assert.equal(count(lay('chord-beta\nA,B,2\nB,A,3').svg, /class="pele-chord-ribbon"/g), 1, 'both directions of a pair are one ribbon');
  const pack = lay(SOURCES.pack).svg;
  assert.equal(count(pack, /pele-pack-leaf/g), 5);
  assert.equal(count(pack, /pele-pack-group/g), 3, 'Fruit, Vegetables and Roots');
  assert.match(pack, /fill="contrast-color\(var\(--pele-series-1\)\)">Apples<\/text>/, 'a leaf label in the text color its fill needs');
  const arc = lay(SOURCES.arc).svg;
  assert.deepEqual([...arc.matchAll(/class="pele-node pele-arc-node" data-id="([^"]+)"/g)].map(match => match[1]), ['North', 'East', 'South', 'West'], 'the nodes line orders the nodes');
  assert.equal(count(arc, /class="pele-arc-link"/g), 4);
  const tiles = lay(SOURCES.tilemap).svg;
  assert.match(tiles, /data-id="NE"><rect [^>]*fill="color-mix\(in srgb, var\(--pele-series-1\) 100%, var\(--_bg\)\)"/, 'the highest value is the full series color');
  assert.match(tiles, /data-id="SW"><rect [^>]*fill="color-mix\(in srgb, var\(--pele-series-1\) 12%, var\(--_bg\)\)"/, 'the lowest the faintest shade');
  assert.match(tiles, />25\.5<\/text>/, 'the value as written');
  assert.match(lay('tilemap-beta\nA,1,1').svg, /fill="var\(--_s\)" stroke="var\(--_b\)"/, 'without values, tiles are the node fill');
});

test('circle packing: siblings never overlap and every circle sits inside its group', () => {
  const leaves = Array.from({length: 24}, (_, index) => `    "L${index}": ${1 + (index * 7) % 13}`).join('\n');
  const source = `pack-beta\n"Root"\n  "A"\n${leaves}\n  "B"\n    "x": 40\n    "y": 2\n  "C": 9`;
  const svg = lay(source).svg;
  const circles = [...svg.matchAll(/data-id="([^"]+)"><circle cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)"/g)].map(([, id, x, y, r]) => ({id, x: +x, y: +y, r: +r}));
  assert.equal(circles.length, 1 + 3 + 24 + 2);
  const byId = Object.fromEntries(circles.map(circle => [circle.id, circle]));
  const inside = (inner, outer) => Math.hypot(inner.x - outer.x, inner.y - outer.y) + inner.r <= outer.r + 0.05;
  for (const id of ['A', 'B', 'C']) assert.ok(inside(byId[id], byId.Root), `${id} inside Root`);
  for (let index = 0; index < 24; index++) assert.ok(inside(byId[`L${index}`], byId.A), `L${index} inside A`);
  const siblings = Array.from({length: 24}, (_, index) => byId[`L${index}`]);
  for (const [at, p] of siblings.entries()) for (const q of siblings.slice(at + 1)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= p.r + q.r - 0.05, `${p.id} and ${q.id} do not overlap`);
  // Area is value: 40 against 2 is a radius twenty times the square root apart.
  assert.ok(Math.abs(byId.x.r / byId.y.r - Math.sqrt(20)) < 0.01);
  // The same source draws the same picture.
  assert.equal(lay(source).svg, svg);
});

test('the painter resolves contrast-color and color-mix, so the drawing is plain colors in the deck\'s palette', () => {
  for (const variant of [{surface: '#FFFFFF', text: '#1A1A1A'}, {surface: '#1E1E24', text: '#F4F4F4'}]) {
    const palette = diagramPalette({...variant, fonts: {body: 'Inter', code: 'Fira Code'}});
    for (const source of Object.values(SOURCES)) {
      const laid = lay(source);
      const painted = paintDiagram(laid, palette, {width: 800, height: 400});
      assert.ok(!/var\(|color-mix|contrast-color/.test(painted), painted.slice(0, 300));
      assert.match(painted, /font-family="Inter, sans-serif"/);
    }
    // A leaf's text keeps 4.5:1 on its fill.
    const painted = paintDiagram(lay(SOURCES.pack), palette, {width: 800, height: 400});
    const leaf = /<circle [^>]*fill="(#[\dA-F]{6})"\/><text [^>]*fill="(#[\dA-F]{6})">Apples/i.exec(painted);
    assert.ok(leaf, 'the Apples leaf and its label');
    assert.ok(contrast(leaf[1], leaf[2]) >= 4.5, `${leaf[2]} on ${leaf[1]}`);
  }
});

test('composition draws each family with a derived alt, and validate reports a malformed source at its line', () => {
  for (const [family, source] of Object.entries(SOURCES)) {
    const composed = composeSlide({title: family, diagram: source}, {width: 1920, height: 1080, scale: 1.5});
    const item = composed.items.find(entry => entry.field === 'diagram');
    assert.equal(item.diagram.type, family);
    assert.equal(item.diagram.issue, undefined);
  }
  assert.equal(lay(SOURCES.chord).alt, 'Chord diagram: Alpha, Beta, Gamma, Delta');
  assert.equal(lay(SOURCES.pack).alt, 'Circle packing: Fruit, Apples, Pears, Vegetables, Leeks, Roots, Carrots, Beets');
  assert.equal(lay(SOURCES.arc).alt, 'Arc diagram: North, East, South, West');
  assert.equal(lay(SOURCES.tilemap).alt, 'Tile map: NW, NE, SW, SE');
  assert.equal(lay({source: SOURCES.chord, alt: 'Alpha leads.'}).alt, 'Alpha leads.');
  const report = validate(deck(Object.values(SOURCES).map((source, index) => ({title: `Slide ${index + 1}`, diagram: source}))));
  assert.equal(report.schemaValid, true);
  assert.deepEqual(report.findings.filter(finding => finding.severity !== 'info'), []);
  const broken = validate(deck([{title: 'Tiles', diagram: 'tilemap-beta\nA,1,1\nB,x,1'}]));
  assert.ok(broken.findings.some(finding => finding.path === '/slides/0/diagram' && /line 3, column 3\): The column is a number: "x"/.test(finding.message)), JSON.stringify(broken.findings));
});

test('a tile map too large for the floor is drawn smaller with a text-overflow that does not suggest a direction', () => {
  const tiles = Array.from({length: 120}, (_, index) => `Region ${index},${1 + index % 30},${1 + Math.floor(index / 30)},${index}`).join('\n');
  const composed = composeSlide({title: 'Too many', diagram: `tilemap-beta\n${tiles}`}, {width: 1280, height: 720});
  const overflow = composed.diagnostics.find(entry => entry.code === 'text-overflow' && /diagram/.test(entry.path));
  assert.ok(overflow, JSON.stringify(composed.diagnostics));
  assert.doesNotMatch(overflow.message, /flowchart LR/);
  // A circle packing keeps its size and drops the labels that do not fit: the alt text still names every circle.
  const leaves = Array.from({length: 120}, (_, index) => `  "Item ${index}": ${1 + index % 9}`).join('\n');
  const packed = lay(`pack-beta\n"All"\n${leaves}`);
  assert.equal(packed.overflow, undefined);
  assert.ok(count(packed.svg, />Item \d+<\/text>/g) < 120);
  assert.match(packed.alt, /^Circle packing: All, Item 0, Item 1,/);
});

test('Markdown: a ```mermaid fence holds an OPF family and writes back unchanged', () => {
  const presentation = deck([{title: 'Teams', diagram: SOURCES.chord}, {title: 'Tiles', diagram: {source: SOURCES.tilemap, alt: 'Four regions.'}}]);
  const {markdown, report} = toMarkdown(presentation);
  assert.equal(report.lossless, true);
  assert.ok(markdown.includes('```mermaid\nchord-beta\nAlpha,Beta,12'));
  const back = fromMarkdown(markdown);
  assert.equal(back.presentation.slides[0].diagram, SOURCES.chord);
  assert.deepEqual(back.presentation.slides[1].diagram, {source: SOURCES.tilemap, alt: 'Four regions.'});
});

test('the example deck draws every family without a finding', () => {
  const example = JSON.parse(readFileSync(new URL('../../../examples/technical/diagram-families.opf.json', import.meta.url), 'utf8'));
  assert.deepEqual(example.slides.map(slide => checkDiagram(slide.diagram).type), ['chord', 'pack', 'arc', 'tilemap']);
  const report = validate(example);
  assert.deepEqual(report.findings.filter(finding => finding.severity !== 'info'), []);
});

test('fuzz: random mutations of the family sources never throw, never run long, and every source that reads is drawn', () => {
  const sources = Object.values(SOURCES);
  const walk = value => { if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') { const diagram = value.diagram; if (diagram) sources.push(typeof diagram === 'string' ? diagram : diagram.source); Object.values(value).forEach(walk); } };
  walk(JSON.parse(readFileSync(new URL('../../../examples/technical/diagram-families.opf.json', import.meta.url), 'utf8')));
  let seed = 0x5eed38;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 0x100000000; };
  const pick = list => list[Math.floor(random() * list.length)];
  const junk = ['"', '""', ',', ',,', ':', ' ', '  ', '\t', '\n', '\n  ', '-', '0', '-1', '1e309', 'NaN', '.5', '1_000', 'nodes ', '%%', '\u0000', '\u00e9', '<', '&', '9999'];
  let slowest = 0, drawn = 0;
  for (let round = 0; round < 400; round++) {
    let text = pick(sources);
    for (let edit = 1 + Math.floor(random() * 4); edit > 0; edit--) {
      const at = Math.floor(random() * (text.length + 1)), kind = random();
      if (kind < .4) text = text.slice(0, at) + pick(junk) + text.slice(at);
      else if (kind < .65) text = text.slice(0, at) + text.slice(at + 1 + Math.floor(random() * 12));
      else if (kind < .85) text = text.slice(0, at) + text.slice(Math.floor(random() * text.length));
      else text = text.slice(0, at) + text.slice(Math.floor(random() * (at + 1)), at).repeat(1 + Math.floor(random() * 6)) + text.slice(at);
    }
    const before = performance.now();
    const checked = checkDiagram(text);
    if (checked.ok) {
      const laid = lay(text);
      assert.ok(laid.svg.startsWith('<svg') && !/\s(?:x|y|cx|cy|r|width|height|d|viewBox|transform|stroke-width)="[^"]*(?:NaN|Infinity)/.test(laid.svg), `a drawing with no stray numbers for ${JSON.stringify(text)}`);
      drawn++;
    } else assert.ok(checked.issue.message.length > 0);
    slowest = Math.max(slowest, performance.now() - before);
  }
  assert.ok(drawn > 50, `${drawn} mutated sources drew`);
  assert.ok(slowest < 400, `the slowest source took ${slowest} ms`);
});
