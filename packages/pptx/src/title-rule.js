// LH-130 in the PPTX export and import: the rule core sets with a title (`SlideComposition.titleRule`, core composition.ts; OPF 0.38:
// design.title.rule, or design.opener.title.rule on an opener, above or below it) or a subtitle (`subtitleRule`, design.subtitle.rule),
// drawn as one native rectangle at core's box, as the preview draws it, in the rule's own color or the tag's color (the primary, or the
// text color where the primary is under 4.5:1 on the slide). The shape carries an OPF_TITLE_RULE_V1 tag naming its heading's path, and
// import consumes the tagged shape: it is the drawing of the heading, which a reflowed document gets back from its design (the style
// objects return with the document's record), not content.
import {XMLParser} from 'fast-xml-parser';
import {attachTextTags, decodeTextTag} from './code-provenance.js';

const RULE_TAG = 'OPF_TITLE_RULE_V1', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const decoder = new TextDecoder('utf-8', {fatal: true}), array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Draw a slide's title or subtitle rule (core `geometry.titleRule`, `subtitleRule`) in `color` (a PptxGenJS color); `tags` collects its name and record. */
export function addTitleRule(slide, rule, color, tags) {
  if (!rule) return;
  const objectName = `OPF title rule ${rule.path}`;
  slide.addShape('rect', {objectName, x: rule.box.x / 96, y: rule.box.y / 96, w: rule.box.width / 96, h: rule.box.height / 96, fill: {color}, line: {type: 'none'}});
  tags.set(objectName, {v: 1, path: rule.path});
}

/**
 * OPF 0.38 (F5): draw the chip behind the slide tag (core `geometry.tagChip`, design.tag.chip) as its native preset at core's box, under the
 * tag's text box, in `fill` (a PptxGenJS color). It is the heading's drawing like a rule, so it carries the same tag with the tag's path
 * and import consumes it: a reflowed document gets it back from design.tag.chip.
 */
export function addTagChip(slide, chip, fill, tags) {
  if (!chip) return;
  const objectName = `OPF tag chip ${chip.path}`;
  slide.addShape(chip.shape, {objectName, x: chip.box.x / 96, y: chip.box.y / 96, w: chip.box.width / 96, h: chip.box.height / 96, fill: {color: fill}, line: {type: 'none'}});
  tags.set(objectName, {v: 1, path: chip.path});
}

/** Bind each title rule to its title with a native tag (export, after the package is written). */
export function attachTitleRuleTags(entries, tags) {
  attachTextTags(entries, tags, RULE_TAG, 'opfTitleRule', 'title rule');
}

/** Import: the shapes of a slide that carry a valid OPF_TITLE_RULE_V1 tag (consumed: the layout's drawing, not content). */
export function importTitleRules(shapes, relationships, entries) {
  const consumed = new Set();
  for (const shape of shapes) {
    for (const link of array(shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags'])) {
      const rel = relationships.get(link['r:id']);
      if (rel?.type !== REL || rel.targetMode === 'External' || !entries[rel.path]) continue;
      try {
        for (const tag of array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag'])) {
          if (String(tag.name ?? '').toUpperCase() !== RULE_TAG) continue;
          const record = decodeTextTag(tag.val);
          if (record?.v === 1 && typeof record.path === 'string') consumed.add(shape);
        }
      } catch { /* an unreadable tag leaves the shape as ordinary content */ }
    }
  }
  return consumed;
}
