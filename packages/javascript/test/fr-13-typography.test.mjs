// FR-13 (docs/rich-text.md, "Typography"): weight, letterSpacing and caps on runs and as block defaults, lineHeight and paragraphSpacing on
// text, and the eyebrow style design.tag with its chain (slide, deck, theme, layout record, engine default).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { composeSlide, resolveTagStyle, runWeight, smallCapsParts, styledText, textWidthMeasurer, SMALL_CAPS_SCALE, EYEBROW_LETTER_SPACING, EYEBROW_TAG_SIZE } from '../dist/composition.js';

const size = { width: 1280, height: 720, slideIndex: 0 };
const compose = (slide, options = {}) => composeSlide(slide, { ...size, ...options });
const item = (geometry, path) => geometry.items.find((entry) => entry.path === path);
const rules = (deck) => validate(deck).findings.map((finding) => `${finding.ruleId} ${finding.path}`);

test('a default slide tag keeps its look: 22 px, bold, capitals with 0.08 em letterSpacing and no requested weight', () => {
  const tag = item(compose({ tag: 'Section one', title: 'A title' }), 'slides.0.tag');
  assert.equal(EYEBROW_TAG_SIZE, 22);
  assert.equal(tag.textStyle.fontWeight, 700);
  assert.equal(tag.textStyle.caps, true);
  assert.equal(tag.textStyle.letterSpacing, EYEBROW_LETTER_SPACING);
  assert.equal(tag.textStyle.requestedWeight, undefined, 'an engine weight is not an asked one');
  assert.equal(compose({ tag: 'Section one', title: 'A title' }).design.tag, undefined);
});

test('design.tag: each field takes the first level that sets it (slide, deck, theme, layout record), and the engine default fills the rest', () => {
  assert.deepEqual(resolveTagStyle([{ fontWeight: 500 }, { fontWeight: 700, caps: 'none' }, { color: 'accent2', fontSize: 13.5 }, { letterSpacing: 0.1 }]), { fontWeight: 500, caps: 'none', color: 'accent2', fontSize: 13.5, letterSpacing: 0.1 });
  assert.equal(resolveTagStyle([undefined, undefined, undefined, undefined]), undefined);
  assert.deepEqual(resolveTagStyle([{ fontWeight: 450, fontSize: -4 }, { fontWeight: 600 }]), { fontWeight: 600 }, 'an invalid value falls through to the next level');
  const geometry = compose({ tag: 'Quarterly review', title: 'A quiet title', design: { tag: { fontWeight: 500, caps: 'none', fontSize: 13.5 } } }, { presentation: { design: { tag: { color: 'textSecondary', caps: 'all', letterSpacing: 0.12 } } }, themeDesign: { tag: { fontWeight: 800 } } });
  assert.deepEqual(geometry.design.tag, { fontWeight: 500, caps: 'none', fontSize: 13.5, color: 'textSecondary', letterSpacing: 0.12 });
  const tag = item(geometry, 'slides.0.tag');
  assert.equal(tag.textStyle.requestedWeight, 500);
  assert.equal(tag.textStyle.caps, undefined, 'caps none draws the tag as written');
  assert.equal(tag.textStyle.letterSpacing, 0.12);
  assert.ok(tag.text.fontSize <= 18);
  // Capitals keep the eyebrow letterSpacing unless the tag sets its own.
  const capitals = item(compose({ tag: 'Quarterly review', title: 'T', design: { tag: { fontWeight: 400 } } }), 'slides.0.tag');
  assert.equal(capitals.textStyle.caps, true);
  assert.equal(capitals.textStyle.letterSpacing, EYEBROW_LETTER_SPACING);
  assert.equal(capitals.textStyle.requestedWeight, 400);
});

test('a tag run keeps its own keys over design.tag', () => {
  const geometry = compose({ tag: [{ text: 'Draft', fontWeight: 800, caps: 'small' }], title: 'T', design: { tag: { fontWeight: 500, caps: 'none' } } });
  const fragment = item(geometry, 'slides.0.tag').text.richLines[0].fragments[0];
  assert.equal(fragment.style.requestedWeight, 800);
  assert.equal(fragment.style.smallCaps, true);
});

test('weight wins over bold, bold true is 700 and false 400', () => {
  assert.equal(runWeight({ text: 'a', bold: true }), 700);
  assert.equal(runWeight({ text: 'a', bold: false }), 400);
  assert.equal(runWeight({ text: 'a', fontWeight: 300, bold: true }), 300);
  assert.equal(runWeight({ text: 'a' }), undefined);
  assert.deepEqual(rules({ slides: [{ title: 'T', text: [{ text: 'a', fontWeight: 300, bold: true }, { text: 'b', fontWeight: 600, bold: true }, { text: 'c', fontWeight: 700, bold: false }] }] }).filter((rule) => rule.startsWith('opf/run-weight-bold')),
    ['opf/run-weight-bold /slides/0/text/0', 'opf/run-weight-bold /slides/0/text/2']);
});

test('caps: all draws capitals, small draws small capitals synthesized at 0.8 of the size, none as written; the string keeps its length', () => {
  assert.equal(styledText('Mixed text', { fontFamily: 'x', fontWeight: 400, caps: true }), 'MIXED TEXT');
  assert.equal(styledText('Mixed text', { fontFamily: 'x', fontWeight: 400, smallCaps: true }), 'MIXED TEXT');
  assert.deepEqual(smallCapsParts('Mixed 2x'), [{ text: 'M', small: false }, { text: 'IXED', small: true }, { text: ' 2', small: false }, { text: 'X', small: true }]);
  assert.equal(SMALL_CAPS_SCALE, 0.8);
  const measure = (style) => textWidthMeasurer({ fontFamily: 'x', fontWeight: 400, ...style })('Mixed text', 40);
  assert.ok(measure({ smallCaps: true }) < measure({ caps: true }), 'small capitals are narrower than capitals');
});

test('letterSpacing widens or tightens the measured text; an explicit 0 keeps it untracked', () => {
  const measure = (letterSpacing) => textWidthMeasurer({ fontFamily: 'x', fontWeight: 400, ...(letterSpacing === undefined ? {} : { letterSpacing }) })('Tracked label', 40);
  assert.ok(measure(0.1) > measure(undefined));
  assert.ok(measure(-0.05) < measure(undefined));
  assert.equal(measure(0), measure(undefined));
});

test('a block weight, letterSpacing and caps reach its text, a list and a shape; an overlay too', () => {
  const geometry = compose({ title: 'T', blocks: [{ text: 'Body copy', fontWeight: 300, letterSpacing: 0.05, caps: 'small' }, { list: ['One', 'Two'], caps: 'all', fontWeight: 600 }, { shape: 'roundedRectangle', text: 'Shape', caps: 'all', letterSpacing: 0.1 }],
    shapes: [{ shape: 'rectangle', x: 0.1, y: 0.85, width: 0.3, height: 0.1, text: 'Overlay', fontWeight: 300, caps: 'small' }] });
  const text = item(geometry, 'slides.0.blocks.0.text');
  assert.deepEqual([text.textStyle.requestedWeight, text.textStyle.letterSpacing, text.textStyle.smallCaps], [300, 0.05, true]);
  const list = item(geometry, 'slides.0.blocks.1.list');
  assert.equal(list.text.listEntries[0].text.richLines?.[0]?.fragments[0]?.style.caps ?? list.textStyle?.caps, true);
  const overlay = geometry.overlayShapes.find((entry) => entry.kind === 'shape');
  assert.equal(overlay.textStyle.smallCaps, true);
  assert.equal(overlay.textStyle.requestedWeight, 300);
});

test('lineHeight sets the pitch and paragraphSpacing adds space before each later paragraph; a fitted block measures with them', () => {
  const plain = item(compose({ title: 'T', blocks: [{ text: 'First paragraph.\nSecond paragraph.' }] }), 'slides.0.blocks.0.text');
  const spaced = item(compose({ title: 'T', blocks: [{ text: 'First paragraph.\nSecond paragraph.', lineHeight: 1.5, paragraphSpacing: 1 }] }), 'slides.0.blocks.0.text');
  assert.equal(plain.text.richLines, undefined, 'a plain text keeps its plain fit');
  const [first, second] = spaced.text.richLines;
  assert.equal(spaced.text.lineHeight, spaced.text.fontSize * 1.5);
  assert.ok(Math.abs(second.y - first.y - spaced.text.fontSize * 2.5) < 0.01, 'the next paragraph starts one pitch and one size lower');
  // A text that no longer fits at its size with the wider pitch shrinks.
  const long = 'A sentence that wraps across the column more than once. '.repeat(6);
  const tight = item(compose({ title: 'T', text: long }), 'slides.0.text');
  const loose = item(compose({ title: 'T', text: long, lineHeight: 2.5 }), 'slides.0.text');
  assert.ok(loose.text.fontSize <= tight.text.fontSize);
});

test('the schema: ranges, the bold and weight warning, and where the keys go', () => {
  assert.deepEqual(rules({ slides: [{ title: 'T', text: [{ text: 'a', fontWeight: 450 }] }] }).filter((rule) => !rule.startsWith('opf/missing-language')), ['opf/schema /slides/0/text/0/fontWeight']);
  assert.deepEqual(rules({ slides: [{ title: 'T', text: [{ text: 'a', letterSpacing: 0.6 }] }] }).filter((rule) => !rule.startsWith('opf/missing-language')), ['opf/schema /slides/0/text/0/letterSpacing']);
  assert.deepEqual(rules({ slides: [{ title: 'T', blocks: [{ list: ['a'], lineHeight: 1.3 }] }] }).filter((rule) => !rule.startsWith('opf/missing-language')), ['opf/text-option-unsupported-payload /slides/0/blocks/0/lineHeight']);
  assert.deepEqual(rules({ design: { tag: { fontSize: 15, fontWeight: 500, color: 'textSecondary', letterSpacing: 0, caps: 'none' } }, slides: [{ title: 'T', tag: 'Eyebrow' }] }).filter((rule) => !rule.startsWith('opf/missing-language')), []);
  assert.deepEqual(rules({ design: { tag: { chip: true } }, slides: [{ title: 'T' }] }).filter((rule) => !rule.startsWith('opf/missing-language')), ['opf/schema /design/tag/chip']);
});

test('Markdown and YAML: run, block and overlay typography and design.tag round-trip', async () => {
  const { fromMarkdown, toMarkdown } = await import('../dist/markdown.js');
  const { fromYaml, toYaml } = await import('../dist/yaml.js');
  const deck = { name: 'Typography', language: 'en-US', design: { tag: { fontSize: 15, fontWeight: 500, color: 'textSecondary', letterSpacing: 0, caps: 'none' } },
    slides: [
      { tag: 'Quarterly review', title: [{ text: 'A quiet title', fontWeight: 300 }], text: [{ text: 'Section label', caps: 'all', letterSpacing: 0.12 }, ' and ', { text: 'Small Caps', caps: 'small', fontWeight: 600 }] },
      { title: 'Spacing', blocks: [{ text: 'Orders held steady.\nMargins rose.', lineHeight: 1.3, paragraphSpacing: 0.6, fontWeight: 300 }, { list: ['North', 'South'], caps: 'small' }],
        shapes: [{ shape: 'rectangle', x: 0.1, y: 0.8, width: 0.3, height: 0.1, text: 'Draft', fontWeight: 500, letterSpacing: 0.1 }] },
    ] };
  const markdown = toMarkdown(deck).markdown;
  assert.match(markdown, /\{caps=all letterSpacing=0\.12\}|\{letterSpacing=0\.12 caps=all\}/);
  assert.match(markdown, /weight=600/);
  for (const back of [fromYaml(toYaml(deck).yaml), fromMarkdown(markdown, {})]) {
    assert.deepEqual(back.findings.filter((finding) => finding.severity === 'error'), []);
    assert.deepEqual(back.presentation.design, deck.design);
    assert.deepEqual(back.presentation.slides.map(({ tag, title, text, blocks, shapes }) => ({ tag, title, text, blocks, shapes })), deck.slides.map(({ tag, title, text, blocks, shapes }) => ({ tag, title, text, blocks, shapes })));
  }
  const bad = fromMarkdown('# T\n\n[x]{weight=450 caps=upper}\n', {});
  assert.equal(bad.findings.filter((finding) => finding.code === 'markdown/span-attributes' || finding.ruleId === 'markdown/span-attributes').length, 2);
});

test('a tracked shape text is fitted with the spacing PowerPoint adds after its last character, so it wraps where PowerPoint does', () => {
  // A host measurement of half an em per character: "Overlay label" at 32 px is 13 x 16 px plus 12 gaps of 0.1 em, 246.4 px, and PowerPoint
  // adds the 13th spacing after the last character, 249.6 px.
  const textMeasurement = { measure: (text, px) => [...text].length * px * 0.5 };
  const lines = (textWidth, letterSpacing) => {
    const geometry = compose({ title: 'T', shapes: [{ shape: 'rectangle', x: 0.1, y: 0.6, width: (textWidth + 19.2) / 1280, height: 0.2, text: 'Overlay label', ...(letterSpacing === undefined ? {} : { letterSpacing }) }] }, { textMeasurement });
    const overlay = geometry.overlayShapes.find((entry) => entry.kind === 'shape');
    assert.equal(overlay.shape.textBox.width, textWidth);
    if (letterSpacing !== undefined) assert.equal(overlay.text.fontSize, 32);
    return overlay.text.lines;
  };
  assert.deepEqual(lines(248, 0.1), ['Overlay ', 'label'], 'room for the spacing between characters but not after the last wraps');
  assert.deepEqual(lines(250, 0.1), ['Overlay label']);
  assert.deepEqual(lines(248), ['Overlay label'], 'untracked text keeps its fit (one line, grown)');
});

test('a connector takes none of the text keys; an overlay shape without text, a slide design.tag without a tag and dropped letterSpacing warn', () => {
  const findings = (deck) => validate({ name: 'D', language: 'en-US', ...deck }).findings.map((finding) => `${finding.ruleId} ${finding.path}`);
  const connector = findings({ slides: [{ title: 'T', blocks: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], shapes: [{ connector: { from: 'a', to: 'b' }, fontWeight: 300, lineHeight: 1.4 }] }] });
  assert.ok(connector.includes('opf/schema /slides/0/shapes/0/fontWeight') && connector.includes('opf/schema /slides/0/shapes/0/lineHeight'), connector.join('\n'));
  const empty = validate({ name: 'D', language: 'en-US', slides: [{ title: 'T', shapes: [{ shape: 'rectangle', x: 0.1, y: 0.7, width: 0.2, height: 0.1, lineHeight: 1.2, caps: 'all' }] }] }).findings.filter((finding) => finding.ruleId === 'opf/text-option-ignored');
  assert.deepEqual(empty.map((finding) => [finding.path, finding.severity]), [['/slides/0/shapes/0/caps', 'warning']]);
  assert.match(empty[0].message, /no text, so caps, lineHeight do nothing/);
  assert.deepEqual(findings({ slides: [{ title: 'T', design: { tag: { caps: 'none' } } }, { tag: 'Tagged', title: 'T', design: { tag: { caps: 'none' } } }] }).filter((rule) => rule.startsWith('opf/text-option-ignored')), ['opf/text-option-ignored /slides/0/design/tag']);
  const joined = findings({ slides: [{ title: 'T', text: [{ text: 'مرحبا بكم', letterSpacing: 0.12 }, ' ', { text: 'Latin', letterSpacing: 0.12 }], blocks: [{ shape: { name: 'rectangle', textDirection: 'stacked' }, text: 'Stacked', letterSpacing: 0.1 }] }] }).filter((rule) => rule.startsWith('opf/text-option-ignored'));
  assert.deepEqual(joined, ['opf/text-option-ignored /slides/0/blocks/0/letterSpacing', 'opf/text-option-ignored /slides/0/text/0/letterSpacing']);
});

test('author letterSpacing is dropped on a joined script and on stacked text; an explicit 0 is kept', () => {
  const runs = compose({ title: 'T', text: [{ text: 'مرحبا بكم', letterSpacing: 0.12 }, ' and ', { text: 'Latin', letterSpacing: 0.12 }] });
  const geometry = compose({ title: 'T', blocks: [{ text: 'نص عربي', letterSpacing: 0.1 }, { shape: { name: 'rectangle', textDirection: 'stacked' }, text: 'Stacked', letterSpacing: 0.1 }, { text: 'Kept', letterSpacing: 0 }] });
  const fragments = item(runs, 'slides.0.text').text.richLines.flatMap((line) => line.fragments);
  assert.equal(fragments.find((fragment) => fragment.text.includes('مرحبا')).style.letterSpacing, undefined, 'the Arabic run is not tracked');
  assert.equal(fragments.find((fragment) => fragment.text.includes('Latin')).style.letterSpacing, 0.12, 'the Latin run keeps its letterSpacing');
  assert.equal(item(geometry, 'slides.0.blocks.0.text').textStyle.letterSpacing, undefined, "an Arabic block's letterSpacing is dropped");
  assert.equal(item(geometry, 'slides.0.blocks.1.shape').textStyle.letterSpacing, undefined, "stacked text's letterSpacing is dropped");
  assert.equal(item(geometry, 'slides.0.blocks.2.text').textStyle.letterSpacing, 0, 'an explicit 0 stays');
});

test('author letterSpacing is kept on everything but a joining script: line breaks, arrows, symbols and scripts that do not join', () => {
  const kept = ['OVERVIEW\nSecond paragraph', 'PLAN → BUILD', 'Brand™ ©\tTab', 'שלום עולם', '概要と計画', 'ภาพรวม', 'Results 🚀'];
  const geometry = compose({ title: 'T', blocks: kept.map((text) => ({ text, letterSpacing: 0.12 })) });
  for (const [index, text] of kept.entries()) assert.equal(item(geometry, `slides.0.blocks.${index}.text`).textStyle.letterSpacing, 0.12, `${JSON.stringify(text)} keeps its letterSpacing`);
  // A list of several entries keeps its block letterSpacing (its entries are read as lines, which the old display rule dropped).
  const list = item(compose({ title: 'T', blocks: [{ list: ['Garden wing', 'Courtyard', 'Street side'], letterSpacing: 0.08 }] }), 'slides.0.blocks.0.list');
  assert.equal(list.textStyle.letterSpacing, 0.08, 'a list keeps its letterSpacing');
  const runs = compose({ title: 'T', text: [{ text: 'PLAN → BUILD', letterSpacing: 0.12 }, ' and ', { text: 'OVERVIEW\nSecond', letterSpacing: 0.12 }] });
  const fragments = item(runs, 'slides.0.text').text.richLines.flatMap((line) => line.fragments).filter((fragment) => /PLAN|OVERVIEW|Second/.test(fragment.text));
  assert.ok(fragments.length >= 2 && fragments.every((fragment) => fragment.style.letterSpacing === 0.12), 'the runs keep their letterSpacing');
  const findings = validate({ name: 'D', language: 'en-US', slides: [{ title: 'T', blocks: kept.map((text) => ({ text, letterSpacing: 0.12 })) }] }).findings.filter((finding) => finding.ruleId === 'opf/text-option-ignored');
  assert.deepEqual(findings, [], 'no warning for text that keeps its letterSpacing');
});

test("design.tag's letterSpacing over a tag in a joining script is dropped and reported", () => {
  const design = { tag: { letterSpacing: 0.1, caps: 'none' } };
  const tagStyle = (geometry) => { const tag = item(geometry, 'slides.0.tag'); return tag.textStyle ?? tag.text.richLines?.[0]?.fragments?.[0]?.style; };
  assert.equal(tagStyle(compose({ tag: 'مراجعة ربع سنوية', title: 'T', design })).letterSpacing, undefined, 'the Arabic tag is not tracked');
  assert.equal(tagStyle(compose({ tag: 'Quarterly review', title: 'T', design })).letterSpacing, 0.1, 'a Latin tag keeps the letterSpacing');
  const findings = (deck) => validate({ name: 'D', language: 'en-US', ...deck }).findings.filter((finding) => finding.ruleId === 'opf/text-option-ignored').map((finding) => finding.path);
  assert.deepEqual(findings({ design, slides: [{ tag: 'مراجعة', title: 'T' }, { tag: 'Review', title: 'T' }] }), ['/slides/0/tag']);
  assert.deepEqual(findings({ slides: [{ tag: 'مراجعة', title: 'T', design: { tag: { letterSpacing: 0.1 } } }] }), ['/slides/0/design/tag/letterSpacing']);
});

test('design.tag.fontSize is in points; a size under the floor is drawn at the floor and warns', () => {
  const sized = item(compose({ tag: 'Quarterly review', title: 'T', design: { tag: { fontSize: 15 } } }), 'slides.0.tag');
  assert.ok(Math.abs(sized.text.fontSize - 20) < 0.01, `15 points is 20 reference pixels: ${sized.text.fontSize}`);
  const raised = item(compose({ tag: 'Quarterly review', title: 'T', design: { tag: { fontSize: 9 } } }), 'slides.0.tag');
  assert.equal(raised.text.fontSize, 16, 'drawn at the 16 px floor');
  assert.deepEqual(rules({ name: 'D', language: 'en-US', design: { tag: { fontSize: 9 } }, slides: [{ tag: 'A', title: 'T' }, { tag: 'B', title: 'U' }, { title: 'No tag' }] }).filter((rule) => rule.startsWith('opf/tag-size-raised')), ['opf/tag-size-raised /design/tag/fontSize']);
  assert.deepEqual(rules({ name: 'D', language: 'en-US', design: { tag: { fontSize: 12 } }, slides: [{ tag: 'A', title: 'T' }] }).filter((rule) => rule.startsWith('opf/tag-size-raised')), []);
});

test('opf/run-weight-bold also checks the runs outside the slides (a reference)', () => {
  const deck = { name: 'D', language: 'en-US', references: [{ id: 'a', text: [{ text: 'Source', fontWeight: 300, bold: true }] }], slides: [{ title: 'T', text: [{ text: 'Cited', cite: 'a' }] }] };
  assert.equal(validate(deck).valid, true);
  assert.deepEqual(rules(deck).filter((rule) => rule.startsWith('opf/run-weight-bold')), ['opf/run-weight-bold /references/0/text/0']);
});
