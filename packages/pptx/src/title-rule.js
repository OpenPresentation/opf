// LH-130 in the PPTX export and import: the short accent rule core sets with a title (`SlideComposition.titleRule`, core composition.ts;
// FR-18: above or below it, from design.titleRule or the layout's title region), drawn as one native rectangle at core's box, as the
// preview draws it, in the rule's own color or the tag's color (the primary, or the text color where the primary is under 4.5:1 on the
// slide). The shape carries an OPF_TITLE_RULE_V1 tag naming the title's path, and import consumes the tagged shape: it is the drawing of
// the heading, which a reflowed document gets back from its layout or design (design.titleRule returns with the document's record), not
// content.
//
// FR-18: a block's rule (`SlideComposition.blockRules`) is a native line through the middle of core's box, as thick as the box, in the
// rule's own color or the scheme's border neutral (as list rows' rules). Each carries an OPF_BLOCK_RULE_V1 tag naming its block's path;
// import consumes the tagged lines (the block's `rule` returns with the slide's content record, which keeps it on its block).
import {XMLParser} from 'fast-xml-parser';
import {attachTextTags, decodeTextTag} from './code-provenance.js';

const RULE_TAG = 'OPF_TITLE_RULE_V1', BLOCK_RULE_TAG = 'OPF_BLOCK_RULE_V1', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const decoder = new TextDecoder('utf-8', {fatal: true}), array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Draw a slide's title rule (core `geometry.titleRule`) in `color` (a PptxGenJS color); `tags` collects its name and record. */
export function addTitleRule(slide, rule, color, tags) {
  if (!rule) return;
  const objectName = `OPF title rule ${rule.path}`;
  slide.addShape('rect', {objectName, x: rule.box.x / 96, y: rule.box.y / 96, w: rule.box.width / 96, h: rule.box.height / 96, fill: {color}, line: {type: 'none'}});
  tags.set(objectName, {v: 1, path: rule.path});
}

/** FR-18: draw a slide's block rules (core `geometry.blockRules`) as native lines, each in `colorOf(rule)`; `tags` collects their names and records. */
export function addBlockRules(slide, rules, colorOf, tags) {
  for (const rule of rules ?? []) {
    const objectName = `OPF block rule ${rule.path}`, middle = rule.box.y + rule.box.height / 2;
    slide.addShape('line', {objectName, x: rule.box.x / 96, y: middle / 96, w: rule.box.width / 96, h: 0, line: {color: colorOf(rule), width: rule.box.height * .75}});
    tags.set(objectName, {v: 1, path: rule.path, position: rule.position});
  }
}

/** Bind each title rule to its title with a native tag (export, after the package is written). */
export function attachTitleRuleTags(entries, tags) {
  attachTextTags(entries, tags, RULE_TAG, 'opfTitleRule', 'title rule');
}

/** FR-18: bind each block rule to its block with a native tag (export, after the package is written). */
export function attachBlockRuleTags(entries, tags) {
  attachTextTags(entries, tags, BLOCK_RULE_TAG, 'opfBlockRule', 'block rule');
}

/** Import: the shapes of a slide that carry a valid OPF_TITLE_RULE_V1 tag (consumed: the layout's drawing, not content). */
export function importTitleRules(shapes, relationships, entries) {
  return taggedShapes(shapes, relationships, entries, RULE_TAG, record => typeof record.path === 'string');
}

/** FR-18 import: the lines of a slide that carry a valid OPF_BLOCK_RULE_V1 tag (consumed: a block's rule, which its content record restores). */
export function importBlockRules(shapes, relationships, entries) {
  return taggedShapes(shapes, relationships, entries, BLOCK_RULE_TAG, record => typeof record.path === 'string' && (record.position === 'above' || record.position === 'below'));
}

function taggedShapes(shapes, relationships, entries, name, valid) {
  const consumed = new Set();
  for (const shape of shapes) {
    for (const link of array(shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags'])) {
      const rel = relationships.get(link['r:id']);
      if (rel?.type !== REL || rel.targetMode === 'External' || !entries[rel.path]) continue;
      try {
        for (const tag of array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag'])) {
          if (String(tag.name ?? '').toUpperCase() !== name) continue;
          const record = decodeTextTag(tag.val);
          if (record?.v === 1 && valid(record)) consumed.add(shape);
        }
      } catch { /* an unreadable tag leaves the shape as ordinary content */ }
    }
  }
  return consumed;
}
