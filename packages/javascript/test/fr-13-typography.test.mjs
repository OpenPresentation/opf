// FR-13 (docs/rich-text.md, "Typography"): weight, tracking and caps on runs and as block defaults, lineSpacing and paragraphSpacing on
// text, and the eyebrow style design.tag with its chain (slide, deck, theme, layout record, engine default).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { composeSlide, resolveTagStyle, runWeight, smallCapsParts, styledText, textWidthMeasurer, SMALL_CAPS_SCALE, EYEBROW_TRACKING, EYEBROW_TAG_SIZE } from '../dist/composition.js';

const size = { width: 1280, height: 720, slideIndex: 0 };
const compose = (slide, options = {}) => composeSlide(slide, { ...size, ...options });
const item = (geometry, path) => geometry.items.find((entry) => entry.path === path);
const rules = (deck) => validate(deck).findings.map((finding) => `${finding.ruleId} ${finding.path}`);

test('a default slide tag keeps its look: 22 px, bold, capitals with 0.08 em tracking and no requested weight', () => {
  const tag = item(compose({ tag: 'Section one', title: 'A title' }), 'slides.0.tag');
  assert.equal(EYEBROW_TAG_SIZE, 22);
  assert.equal(tag.textStyle.fontWeight, 700);
  assert.equal(tag.textStyle.caps, true);
  assert.equal(tag.textStyle.tracking, EYEBROW_TRACKING);
  assert.equal(tag.textStyle.requestedWeight, undefined, 'an engine weight is not an asked one');
  assert.equal(compose({ tag: 'Section one', title: 'A title' }).design.tag, undefined);
});

test('design.tag: each field takes the first level that sets it (slide, deck, theme, layout record), and the engine default fills the rest', () => {
  assert.deepEqual(resolveTagStyle([{ weight: 500 }, { weight: 700, caps: 'none' }, { color: 'accent2', size: 18 }, { tracking: 0.1 }]), { weight: 500, caps: 'none', color: 'accent2', size: 18, tracking: 0.1 });
  assert.equal(resolveTagStyle([undefined, undefined, undefined, undefined]), undefined);
  assert.deepEqual(resolveTagStyle([{ weight: 450, size: 500 }, { weight: 600 }]), { weight: 600 }, 'an invalid value falls through to the next level');
  const geometry = compose({ tag: 'Quarterly review', title: 'A quiet title', design: { tag: { weight: 500, caps: 'none', size: 18 } } }, { presentation: { design: { tag: { color: 'textSecondary', caps: 'all', tracking: 0.12 } } }, themeDesign: { tag: { weight: 800 } } });
  assert.deepEqual(geometry.design.tag, { weight: 500, caps: 'none', size: 18, color: 'textSecondary', tracking: 0.12 });
  const tag = item(geometry, 'slides.0.tag');
  assert.equal(tag.textStyle.requestedWeight, 500);
  assert.equal(tag.textStyle.caps, undefined, 'caps none draws the tag as written');
  assert.equal(tag.textStyle.tracking, 0.12);
  assert.ok(tag.text.fontSize <= 18);
  // Capitals keep the eyebrow tracking unless the tag sets its own.
  const capitals = item(compose({ tag: 'Quarterly review', title: 'T', design: { tag: { weight: 400 } } }), 'slides.0.tag');
  assert.equal(capitals.textStyle.caps, true);
  assert.equal(capitals.textStyle.tracking, EYEBROW_TRACKING);
  assert.equal(capitals.textStyle.requestedWeight, 400);
});

test('a tag run keeps its own keys over design.tag', () => {
  const geometry = compose({ tag: [{ text: 'Draft', weight: 800, caps: 'small' }], title: 'T', design: { tag: { weight: 500, caps: 'none' } } });
  const fragment = item(geometry, 'slides.0.tag').text.richLines[0].fragments[0];
  assert.equal(fragment.style.requestedWeight, 800);
  assert.equal(fragment.style.smallCaps, true);
});

test('weight wins over bold, bold true is 700 and false 400', () => {
  assert.equal(runWeight({ text: 'a', bold: true }), 700);
  assert.equal(runWeight({ text: 'a', bold: false }), 400);
  assert.equal(runWeight({ text: 'a', weight: 300, bold: true }), 300);
  assert.equal(runWeight({ text: 'a' }), undefined);
  assert.deepEqual(rules({ slides: [{ title: 'T', text: [{ text: 'a', weight: 300, bold: true }, { text: 'b', weight: 600, bold: true }, { text: 'c', weight: 700, bold: false }] }] }).filter((rule) => rule.startsWith('opf/run-weight-bold')),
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

test('tracking widens or tightens the measured text; an explicit 0 keeps it untracked', () => {
  const measure = (tracking) => textWidthMeasurer({ fontFamily: 'x', fontWeight: 400, ...(tracking === undefined ? {} : { tracking }) })('Tracked label', 40);
  assert.ok(measure(0.1) > measure(undefined));
  assert.ok(measure(-0.05) < measure(undefined));
  assert.equal(measure(0), measure(undefined));
});

test('a block weight, tracking and caps reach its text, a list and a shape; an overlay too', () => {
  const geometry = compose({ title: 'T', blocks: [{ text: 'Body copy', weight: 300, tracking: 0.05, caps: 'small' }, { items: ['One', 'Two'], caps: 'all', weight: 600 }, { shape: 'roundRect', text: 'Shape', caps: 'all', tracking: 0.1 }],
    shapes: [{ shape: 'rect', x: 0.1, y: 0.85, width: 0.3, height: 0.1, text: 'Overlay', weight: 300, caps: 'small' }] });
  const text = item(geometry, 'slides.0.blocks.0.text');
  assert.deepEqual([text.textStyle.requestedWeight, text.textStyle.tracking, text.textStyle.smallCaps], [300, 0.05, true]);
  const list = item(geometry, 'slides.0.blocks.1.items');
  assert.equal(list.text.listEntries[0].text.richLines?.[0]?.fragments[0]?.style.caps ?? list.textStyle?.caps, true);
  const overlay = geometry.overlayShapes.find((entry) => entry.kind === 'shape');
  assert.equal(overlay.textStyle.smallCaps, true);
  assert.equal(overlay.textStyle.requestedWeight, 300);
});

test('lineSpacing sets the pitch and paragraphSpacing adds space before each later paragraph; a fitted block measures with them', () => {
  const plain = item(compose({ title: 'T', blocks: [{ text: 'First paragraph.\nSecond paragraph.' }] }), 'slides.0.blocks.0.text');
  const spaced = item(compose({ title: 'T', blocks: [{ text: 'First paragraph.\nSecond paragraph.', lineSpacing: 1.5, paragraphSpacing: 1 }] }), 'slides.0.blocks.0.text');
  assert.equal(plain.text.richLines, undefined, 'a plain text keeps its plain fit');
  const [first, second] = spaced.text.richLines;
  assert.equal(spaced.text.lineHeight, spaced.text.fontSize * 1.5);
  assert.ok(Math.abs(second.y - first.y - spaced.text.fontSize * 2.5) < 0.01, 'the next paragraph starts one pitch and one size lower');
  // A text that no longer fits at its size with the wider pitch shrinks.
  const long = 'A sentence that wraps across the column more than once. '.repeat(6);
  const tight = item(compose({ title: 'T', text: long }), 'slides.0.text');
  const loose = item(compose({ title: 'T', text: long, lineSpacing: 2.5 }), 'slides.0.text');
  assert.ok(loose.text.fontSize <= tight.text.fontSize);
});

test('the schema: ranges, the bold and weight warning, and where the keys go', () => {
  assert.deepEqual(rules({ slides: [{ title: 'T', text: [{ text: 'a', weight: 450 }] }] }).filter((rule) => !rule.startsWith('opf/missing-language')), ['opf/schema /slides/0/text/0/weight']);
  assert.deepEqual(rules({ slides: [{ title: 'T', text: [{ text: 'a', tracking: 0.6 }] }] }).filter((rule) => !rule.startsWith('opf/missing-language')), ['opf/schema /slides/0/text/0/tracking']);
  assert.deepEqual(rules({ slides: [{ title: 'T', blocks: [{ items: ['a'], lineSpacing: 1.3 }] }] }).filter((rule) => !rule.startsWith('opf/missing-language')), ['opf/text-option-unsupported-payload /slides/0/blocks/0/lineSpacing']);
  assert.deepEqual(rules({ design: { tag: { size: 20, weight: 500, color: 'textSecondary', tracking: 0, caps: 'none' } }, slides: [{ title: 'T', tag: 'Eyebrow' }] }).filter((rule) => !rule.startsWith('opf/missing-language')), []);
  assert.deepEqual(rules({ design: { tag: { chip: true } }, slides: [{ title: 'T' }] }).filter((rule) => !rule.startsWith('opf/missing-language')), ['opf/schema /design/tag/chip']);
});

test('Markdown and YAML: run, block and overlay typography and design.tag round-trip', async () => {
  const { fromMarkdown, toMarkdown } = await import('../dist/markdown.js');
  const { fromYaml, toYaml } = await import('../dist/yaml.js');
  const deck = { name: 'Typography', language: 'en-US', design: { tag: { size: 20, weight: 500, color: 'textSecondary', tracking: 0, caps: 'none' } },
    slides: [
      { tag: 'Quarterly review', title: [{ text: 'A quiet title', weight: 300 }], text: [{ text: 'Section label', caps: 'all', tracking: 0.12 }, ' and ', { text: 'Small Caps', caps: 'small', weight: 600 }] },
      { title: 'Spacing', blocks: [{ text: 'Orders held steady.\nMargins rose.', lineSpacing: 1.3, paragraphSpacing: 0.6, weight: 300 }, { items: ['North', 'South'], caps: 'small' }],
        shapes: [{ shape: 'rect', x: 0.1, y: 0.8, width: 0.3, height: 0.1, text: 'Draft', weight: 500, tracking: 0.1 }] },
    ] };
  const markdown = toMarkdown(deck).markdown;
  assert.match(markdown, /\{caps=all tracking=0\.12\}|\{tracking=0\.12 caps=all\}/);
  assert.match(markdown, /weight=600/);
  for (const back of [fromYaml(toYaml(deck).yaml), fromMarkdown(markdown, {})]) {
    assert.deepEqual(back.findings.filter((finding) => finding.severity === 'error'), []);
    assert.deepEqual(back.presentation.design, deck.design);
    assert.deepEqual(back.presentation.slides.map(({ tag, title, text, blocks, shapes }) => ({ tag, title, text, blocks, shapes })), deck.slides.map(({ tag, title, text, blocks, shapes }) => ({ tag, title, text, blocks, shapes })));
  }
  const bad = fromMarkdown('# T\n\n[x]{weight=450 caps=upper}\n', {});
  assert.equal(bad.findings.filter((finding) => finding.code === 'markdown/span-attributes' || finding.ruleId === 'markdown/span-attributes').length, 2);
});
