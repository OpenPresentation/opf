import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paginateSlide, validate } from '../dist/index.js';
import { CODE_PANEL_BACKGROUND, CODE_SYNTAX_MIN_CONTRAST, codeHighlightBands, codeHighlightColors, codeHighlightLines, codeLineNumbers, codeSyntaxPaletteForScheme, colorContrast, composeSlide, fitRichText, layoutCode, layoutWatermark, resolveCanvasDimensions } from '../dist/composition.js';
import { fromMarkdown, toMarkdown } from '../dist/markdown.js';
import { check, errorsOf, warningsOf } from './support/validation.mjs';

const deckOf = (source) => fromMarkdown(source).presentation;
const markdownOf = (presentation) => toMarkdown(presentation).markdown;

const deck = (slides, extra = {}) => ({ name: 'D', slides, ...extra });
const issuesOf = (document, code) => validate(document, { only: [`opf/${code}`] }).findings;

// --- code.highlight ----------------------------------------------------------------------------------------------

test('code.highlight resolves numbers and inclusive ranges against the source', () => {
  const source = 'a\nb\nc\nd\ne\nf\ng\n';
  const result = codeHighlightLines([3, [5, 7]], source);
  assert.equal(result.lineCount, 7, 'a trailing line break does not start a line');
  assert.deepEqual(result.lines, [3, 5, 6, 7]);
  assert.deepEqual(result.issues, []);
  assert.equal(codeHighlightLines([], 'x').lineCount, 1);
  assert.equal(codeHighlightLines([], 'x\r\ny\rz').lineCount, 3);
  assert.equal(codeHighlightLines([], '').lineCount, 1);
});

test('code.highlight reports out-of-range, reversed and invalid entries and ignores them', () => {
  const result = codeHighlightLines([2, 9, [3, 12], [6, 4], 'x', [1, 2, 3]], 'a\nb\nc\nd');
  assert.deepEqual(result.lines, [2, 3, 4]);
  assert.deepEqual(result.issues.map((issue) => [issue.code, issue.index]), [
    ['code-highlight-out-of-range', 1], ['code-highlight-out-of-range', 2], ['code-highlight-range-reversed', 3],
    ['code-highlight-invalid', 4], ['code-highlight-invalid', 5],
  ]);
});

test('a wrapped source line keeps one number and one band', () => {
  // A boundary says how a displayed line ends: 'soft' wraps into the next displayed line of the same source line.
  const sourceLines = [{ boundary: 'soft' }, { boundary: 'soft' }, { boundary: 'hard' }, { boundary: 'hard' }, { boundary: 'hard' }, { boundary: 'end' }];
  assert.deepEqual(codeLineNumbers(sourceLines), [1, 1, 1, 2, 3, 4]);
  assert.deepEqual(codeHighlightBands(sourceLines, [1, 3, 4]), [{ first: 0, last: 2 }, { first: 4, last: 5 }]);
  assert.deepEqual(codeHighlightBands(sourceLines, []), []);
});

test('highlight colours keep 4.5:1 on the band (marked) and on the panel (dimmed), for every theme', () => {
  const schemes = [{}, { accent1: '#2563EB' }, { accent1: '#F59E0B' }, { accent1: '#111111' }, { accent1: '#FFFFFF' }, { accent1: '#10B981', accent3: '#EF4444' }];
  for (const scheme of schemes) {
    const colors = codeHighlightColors(scheme);
    for (const [name, color] of Object.entries(colors.lit)) {
      assert.ok(colorContrast(color, colors.band) >= CODE_SYNTAX_MIN_CONTRAST, `${JSON.stringify(scheme)} lit ${name} ${color} on ${colors.band}`);
    }
    for (const [name, color] of Object.entries(colors.dim)) {
      assert.ok(colorContrast(color, CODE_PANEL_BACKGROUND) >= CODE_SYNTAX_MIN_CONTRAST, `${JSON.stringify(scheme)} dim ${name} ${color}`);
    }
    assert.notEqual(colors.band.toUpperCase(), CODE_PANEL_BACKGROUND, 'the band differs from the panel');
    const palette = codeSyntaxPaletteForScheme(scheme);
    assert.notEqual(colors.dim.plain, palette.plain, 'unmarked lines are dimmed');
  }
});

test('the band colour follows the theme and is deterministic', () => {
  const blue = codeHighlightColors({ accent1: '#2563EB' }), amber = codeHighlightColors({ accent1: '#F59E0B' });
  assert.notEqual(blue.band, amber.band);
  assert.deepEqual(codeHighlightColors({ accent1: '#2563EB' }), blue);
});

test('validation: schema accepts highlight; warnings name the entry', () => {
  const document = deck([{ title: 'Code', code: { source: 'a\nb\nc', language: 'ts', highlight: { lines: [1, [2, 3]] } } }]);
  const ok = check(document);
  assert.equal(ok.valid, true, JSON.stringify(errorsOf(ok)));
  assert.deepEqual(validate(document).findings.filter((issue) => issue.ruleId.startsWith('opf/code-highlight')), []);

  const bad = deck([{ title: 'Code', code: { source: 'a\nb\nc', highlight: { lines: [2, 7, [3, 1]] } } }]);
  const result = check(bad);
  assert.equal(result.valid, true);
  assert.deepEqual(issuesOf(bad, 'code-highlight-out-of-range').map((issue) => issue.path), ['/slides/0/code/highlight/lines/1']);
  assert.deepEqual(issuesOf(bad, 'code-highlight-range-reversed').map((issue) => issue.path), ['/slides/0/code/highlight/lines/2']);

  const nested = deck([{ title: 'T', layout: 'two-column', blocks: [{ code: { source: 'one', highlight: { lines: [4] } } }] }]);
  assert.equal(issuesOf(nested, 'code-highlight-out-of-range').length, 1, 'blocks are checked too');

  for (const highlight of [{ lines: [] }, { lines: [0] }, { lines: [1.5] }, { lines: [[1]] }, { lines: [[1, 2, 3]] }, { lines: 'x' }, {}, { lines: [1], extra: true }, [1], 'x']) {
    assert.equal(check(deck([{ title: 'C', code: { source: 'a', highlight } }])).valid, false, JSON.stringify(highlight));
  }
});

test('pagination keeps each page\'s marked lines', () => {
  const source = Array.from({ length: 80 }, (_, index) => `line ${index + 1}`).join('\n');
  const slide = { title: 'Long', code: { source, highlight: { lines: [3, [40, 42], 78] } } };
  const pages = paginateSlide(slide, { width: 1280, height: 720 }).slides;
  assert.ok(pages.length > 1, 'the code needs more than one slide');
  const marked = new Set();
  for (const page of pages) {
    const code = page.code ?? page.blocks?.find((block) => block.code)?.code;
    const rows = code.source.split('\n');
    for (const line of codeHighlightLines(code.highlight?.lines, code.source).lines) marked.add(rows[line - 1]);
  }
  // Whatever page a marked line lands on, the same source lines stay marked and no other line becomes marked.
  assert.deepEqual([...marked].filter(Boolean).sort(), ['line 3', 'line 40', 'line 41', 'line 42', 'line 78'].sort());
});

test('layoutCode and composeSlide leave the code geometry unchanged by highlight', () => {
  const plain = layoutCode({ source: 'a\nb\nc', language: 'ts' }, { x: 0, y: 0, width: 600, height: 300 });
  const marked = layoutCode({ source: 'a\nb\nc', language: 'ts', highlight: { lines: [2] } }, { x: 0, y: 0, width: 600, height: 300 });
  assert.deepEqual(marked, plain);
  const a = composeSlide({ title: 'T', code: { source: 'a\nb', language: 'ts' } }, { width: 1280, height: 720 });
  const b = composeSlide({ title: 'T', code: { source: 'a\nb', language: 'ts', highlight: { lines: [1] } } }, { width: 1280, height: 720 });
  assert.deepEqual(b.items.map((item) => item.box), a.items.map((item) => item.box));
});

// --- Watermark.text ----------------------------------------------------------------------------------------------

test('Watermark takes exactly one of src and text', () => {
  const valid = (watermark) => check(deck([{ title: 'T' }], { design: { watermark } })).valid;
  assert.equal(valid({ text: 'DRAFT', opacity: 0.1 }), true);
  assert.equal(valid({ src: 'asset:w', opacity: 0.1 }), true);
  assert.equal(valid('asset:w'), true);
  assert.equal(valid({ text: 'DRAFT', src: 'asset:w', opacity: 0.1 }), false, 'both');
  assert.equal(valid({ opacity: 0.1 }), false, 'neither');
  assert.equal(valid({ text: '', opacity: 0.1 }), false, 'empty text');
  assert.equal(valid({ text: 'DRAFT' }), false, 'opacity is required');
  assert.equal(check(deck([{ title: 'T', design: { watermark: { text: 'CONFIDENTIAL', opacity: 0.08 } } }])).valid, true, 'slide level');
});

test('a text watermark is centered, diagonal and inside every preset', () => {
  for (const preset of ['16:9', '4:3', '16:10', '1:1', '4:5', '9:16', 'letter', 'a4']) {
    const { width, height } = resolveCanvasDimensions(preset);
    for (const text of ['DRAFT', 'CONFIDENTIAL', 'Internal use only - do not distribute']) {
      const layout = layoutWatermark(text, { width, height });
      assert.equal(layout.rotation, -30, 'the text watermark is rotated 30 degrees counter-clockwise');
      assert.ok(layout.textWidth <= width * 0.7 + 0.01, `${preset} ${text} width`);
      assert.ok(layout.fontSize <= Math.min(width, height) * 0.3 + 0.01);
      const { box } = layout, cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      assert.ok(Math.abs(cx - width / 2) < 0.01 && Math.abs(cy - height / 2) < 0.01, 'centered');
      // The rotated box stays on the slide.
      const radians = Math.abs(layout.rotation) * Math.PI / 180;
      const rotatedWidth = box.width * Math.cos(radians) + box.height * Math.sin(radians), rotatedHeight = box.width * Math.sin(radians) + box.height * Math.cos(radians);
      assert.ok(rotatedWidth <= width + 0.01 && rotatedHeight <= height + 0.01, `${preset} ${text} fits (${rotatedWidth.toFixed(0)}x${rotatedHeight.toFixed(0)} in ${width}x${height})`);
    }
  }
  assert.equal(layoutWatermark('  \n ', { width: 100, height: 100 }), undefined);
  assert.equal(layoutWatermark('A\nB', { width: 1000, height: 500 }).text, 'A B');
});

// --- TextRun.code and TextRun.language -------------------------------------------------------------------------------

test('a code run takes the code family; its own fontFamily wins; lang reaches the fragment style', () => {
  const runs = ['See ', { text: 'npm i', code: true }, ' and ', { text: 'x', code: true, fontFamily: 'Courier New' }, { text: ' bonjour', language: 'fr-FR' }];
  const fit = fitRichText(runs, { x: 0, y: 0, width: 900, height: 200 }, 24, 12, { style: { fontFamily: 'Aptos', fontWeight: 400 }, codeFontFamily: 'Consolas' });
  const families = fit.richLines.flatMap((line) => line.fragments).map((fragment) => [fragment.text, fragment.style.fontFamily, fragment.style.lang]);
  assert.deepEqual(families, [['See ', 'Aptos', undefined], ['npm i', 'Consolas', undefined], [' and ', 'Aptos', undefined], ['x', 'Courier New', undefined], [' bonjour', 'Aptos', 'fr-FR']]);
  const without = fitRichText(['a ', { text: 'b', code: true }], { x: 0, y: 0, width: 900, height: 200 }, 24, 12, { style: { fontFamily: 'Aptos', fontWeight: 400 } });
  assert.equal(without.richLines[0].fragments[1].style.fontFamily, 'monospace');
});

test('composeSlide measures an inline code run in the design code font', () => {
  const slide = { title: 'T', text: ['Run ', { text: 'pnpm install', code: true }] };
  // Without fill: LH-09 would draw this short lone text as a display message, in the heading face.
  const composed = composeSlide(slide, { width: 1280, height: 720, fill: false, fontFamilies: { heading: 'Aptos Display', body: 'Aptos', code: 'Consolas' } });
  const text = composed.items.find((item) => item.field === 'text');
  const fragments = text.text.richLines.flatMap((line) => line.fragments);
  assert.equal(fragments.find((fragment) => fragment.text === 'pnpm install').style.fontFamily, 'Consolas');
  assert.equal(fragments.find((fragment) => fragment.text === 'Run ').style.fontFamily, 'Aptos');
});

test('TextRun schema: code is boolean, lang is a BCP-47 tag', () => {
  const valid = (run) => check(deck([{ title: 'T', text: [run] }])).valid;
  assert.equal(valid({ text: 'x', code: true }), true);
  assert.equal(valid({ text: 'x', code: 'yes' }), false);
  assert.equal(valid({ text: 'x', language: 'fr-FR' }), true);
  assert.equal(valid({ text: 'x', language: 'zh-Hant-TW' }), true);
  assert.equal(valid({ text: 'x', language: 'not a tag' }), false);
  assert.equal(valid({ text: 'x', language: '' }), false);
});

test('markdown reads and writes inline code in both directions', () => {
  const doc = deckOf('# T\n\nRun `pnpm install` now, **`bold code`**, and ``a ` b`` too.\n');
  const slide = doc.slides[0];
  assert.deepEqual(slide.text, ['Run ', { text: 'pnpm install', code: true }, ' now, ', { text: 'bold code', bold: true, code: true }, ', and ', { text: 'a ` b', code: true }, ' too.']);
  const markdown = markdownOf(doc);
  assert.ok(markdown.includes('Run `pnpm install` now, **`bold code`**, and ``a ` b`` too.'), markdown);
  assert.deepEqual(deckOf(markdown).slides[0].text, slide.text);
});

test('markdown: an unmatched backtick and an escaped backtick stay text; text with backticks round-trips', () => {
  assert.equal(deckOf('# T\n\nA lone ` tick.\n').slides[0].text, 'A lone ` tick.');
  const doc = deckOf('# T\n\nUse \\`literal\\` ticks.\n');
  assert.equal(doc.slides[0].text, 'Use `literal` ticks.');
  const again = deckOf(markdownOf(doc));
  assert.equal(again.slides[0].text, doc.slides[0].text);
  // Padding rules: a span that begins or ends with a backtick or space.
  const tricky = { slides: [{ title: 'T', text: [{ text: '`x', code: true }, ' ', { text: ' y ', code: true }, ' ', { text: 'z`', code: true }] }] };
  const back = deckOf(markdownOf(tricky)).slides[0].text;
  assert.deepEqual(back, tricky.slides[0].text);
});

test('markdown: a code span in a title is a code run (titles keep inline formatting since FA-10)', () => {
  const doc = deckOf('# The `foo` API\n\nBody\n');
  assert.deepEqual(doc.slides[0].title, ['The ', { text: 'foo', code: true }, ' API']);
  assert.deepEqual(deckOf(markdownOf(doc)).slides[0].title, doc.slides[0].title);
});

test('markdown: lang is a span attribute and round-trips', () => {
  const doc = deckOf('# T\n\nHello [bonjour]{lang=fr-FR} you.\n');
  assert.deepEqual(doc.slides[0].text, ['Hello ', { text: 'bonjour', language: 'fr-FR' }, ' you.']);
  assert.deepEqual(deckOf(markdownOf(doc)).slides[0].text, doc.slides[0].text);
});

test('markdown: a code run holding a line break has no native form and does not corrupt the deck', () => {
  const doc = { slides: [{ title: 'T', text: [{ text: 'a\nb', code: true }] }] };
  const back = deckOf(markdownOf(doc));
  assert.equal(JSON.stringify(back.slides[0].text).includes('a'), true);
});

// --- presets -----------------------------------------------------------------------------------------------------

test('the 1:1, 4:5 and 9:16 presets keep the 7.5 in short edge', () => {
  const inches = (preset) => { const { width, height } = resolveCanvasDimensions(preset); return [width / 96, height / 96]; };
  assert.deepEqual(inches('1:1'), [7.5, 7.5]);
  assert.deepEqual(inches('4:5'), [7.5, 9.375]);
  const [w, h] = inches('9:16');
  assert.equal(w, 7.5);
  assert.ok(Math.abs(h - 40 / 3) < 1e-9);
  assert.deepEqual(inches({ preset: '4:5' }), [7.5, 9.375]);
  assert.deepEqual(inches({ preset: '1:1', widthInches: 5 }), [5, 7.5], 'explicit inches still win');
  for (const preset of ['1:1', '4:5', '9:16']) {
    assert.equal(check(deck([{ title: 'T' }], { design: { dimensions: preset } })).valid, true, preset);
    assert.equal(check(deck([{ title: 'T' }], { design: { dimensions: { preset } } })).valid, true, preset);
  }
});
