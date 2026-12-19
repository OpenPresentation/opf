import {readBackgroundColor} from './background.js';
import {splitWeightFace} from './font-weights.js';

const boolean = value => ['1','true','on'].includes(value) ? true : ['0','false','off'].includes(value) ? false : undefined;

const RUN_LANG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;
/** A current native proofing override, shared by body and table readers. */
export function nativeRunLanguage(properties, {deckLang} = {}) {
  const lang = properties.lang;
  return typeof lang === 'string' && RUN_LANG.test(lang) && !/^(?:und|zxx)(?:-|$)/i.test(lang)
    && (properties.altLang === 'en-US' || deckLang && lang.toLowerCase() !== deckLang.toLowerCase()) ? {language: lang} : {};
}

const themeFamilies = context => ['a:majorFont', 'a:minorFont'].map(key => context.fonts?.[key]?.['a:latin']?.typeface?.trim().toLowerCase()).filter(Boolean);

export function nativeTypeface(font, context) {
  if (typeof font !== 'string') return undefined;
  const match = font.match(/^\+(mj|mn)-(lt|ea|cs)$/);
  return match ? context.fonts?.[match[1] === 'mj' ? 'a:majorFont' : 'a:minorFont']?.[{lt:'a:latin',ea:'a:ea',cs:'a:cs'}[match[2]]]?.typeface : font;
}

// A run painted with a bare theme slot (a:schemeClr, no color transform) remembers the slot as the OPF color name: the
// transient `_opfScheme` marker is read, and always removed, by restoreRunColors (run-colors.js) once the document's own
// color scheme can confirm the slot holds that color.
const OPF_SLOTS = {dk1: 'dark1', lt1: 'light1', dk2: 'dark2', lt2: 'light2', hlink: 'hyperlink', folHlink: 'followedHyperlink', accent1: 'accent1', accent2: 'accent2', accent3: 'accent3', accent4: 'accent4', accent5: 'accent5', accent6: 'accent6'};
function nativeSchemeSlot(fill, context) {
  const node = fill?.['a:schemeClr'];
  if (!node || Array.isArray(node) || Object.keys(fill).length !== 1 || Object.keys(node).some(key => key !== 'val') || typeof node.val !== 'string') return undefined;
  // Own keys only: a slot name from the package (`__proto__`, `constructor`) must never reach an inherited property.
  const mapping = context?.mapping, slot = mapping && Object.hasOwn(mapping, node.val) ? mapping[node.val] : node.val;
  return typeof slot === 'string' && Object.hasOwn(OPF_SLOTS, slot) ? OPF_SLOTS[slot] : undefined;
}

export function nativeRunStyle(properties, context, relationships, report, kind = 'table') {
  const result = {};
  for (const [native, opf] of [['b','bold'], ['i','italic']]) {
    const value = boolean(properties[native]);
    if (value !== undefined) result[opf] = value;
  }
  for (const [native, opf] of [['u','underline'], ['strike','strikethrough']]) {
    if (properties[native] !== undefined) result[opf] = properties[native] !== 'none' && properties[native] !== 'noStrike';
  }
  const size = Number(properties.sz);
  if (Number.isFinite(size) && size > 0) result.fontSize = size / 100;
  const baseline = Number(properties.baseline);
  if (Number.isFinite(baseline)) {
    result.superscript = baseline > 0;
    result.subscript = baseline < 0;
  }
  const font = properties['a:latin']?.typeface;
  if (properties['a:latin'] && !font) report(`unsupported-${kind}-font`, 'The native text font has no usable Latin face or theme reference.');
  if (font) {
    const family = nativeTypeface(font, context);
    if (family) {
      result.fontFamily = family;
      // The exporter writes a bundled family's weight faces (Roboto SemiBold) under their
      // native style-link names. OPF runs carry the family plus bold, never the face name.
      // A typeface that is itself a theme font was authored as a family; leave it as is.
      const face = themeFamilies(context).includes(family.trim().toLowerCase()) ? undefined : splitWeightFace(family);
      if (face) {
        result.fontFamily = face.family;
        if (face.italic) result.italic = true;
        // FR-13: a weight OPF holds (a CSS step, 100 to 900) comes back as the run's weight alone (the weight wins over bold, and the
        // exporter writes b="0" beside a named face); a regular or bold face is bold; only a weight between steps (350, 950) is approximated.
        if (face.weight !== 400 && face.weight !== 700 && face.weight % 100 === 0 && face.weight <= 900) {
          result.fontWeight = face.weight;
          delete result.bold;
        } else if (face.weight >= 600) result.bold = true;
        if (face.weight !== 400 && face.weight !== 700 && !result.fontWeight) report(`approximate-${kind}-font-weight`, 'OPF text runs take weights in steps of 100 from 100 to 900; the native weight face was imported as its family, with bold for weights of 600 and above.');
      }
    } else report(`unsupported-${kind}-font`, 'The theme font reference could not be resolved from this archive.');
  }
  if (properties['a:solidFill']) {
    const color = readBackgroundColor(properties['a:solidFill'], context);
    if (color) {
      result.color = color.hex + (color.alpha < 1 ? Math.round(color.alpha * 255).toString(16).padStart(2, '0').toUpperCase() : '');
      const slot = color.alpha === 1 ? nativeSchemeSlot(properties['a:solidFill'], context) : undefined;
      if (slot) result._opfScheme = slot;
    }
    else report(`unsupported-${kind}-text-color`, 'The native text color or its transforms could not be resolved.');
  } else if (properties['a:noFill']) {
    result.color = '#00000000';
  }
  if (['a:gradFill','a:blipFill','a:pattFill','a:grpFill'].some(key => properties[key])) report(`unsupported-${kind}-text-fill`, 'Only solid native text fills are represented by OPF runs.');
  const hyperlink = properties['a:hlinkClick'];
  if (hyperlink) {
    const relationship = relationships.get(hyperlink['r:id']);
    if (relationship?.type.endsWith('/hyperlink') && relationship.targetMode === 'External' && relationship.target && !hyperlink.action) result.link = relationship.target;
    // FR-03: PowerPoint's jump to a slide of the deck is `slide:<id>`.
    else if (hyperlink.action === 'ppaction://hlinksldjump' && relationship?.slideLink) result.link = relationship.slideLink;
    else report(`unsupported-${kind}-link`, 'The native hyperlink action or relationship cannot be represented as a URL.');
  }
  // A link in the theme hyperlink color (what the export writes for a link with no color of its own) is a link with no color.
  if (result.link && result._opfScheme === 'hyperlink') { delete result.color; delete result._opfScheme; }
  return result;
}

// Merge at the native property level before conversion: an explicit normal run
// overrides a bold paragraph default, and a new fill replaces the inherited fill.
export function mergeNativeRunProperties(...levels) {
  const result = {};
  const fills = ['a:solidFill','a:noFill','a:gradFill','a:blipFill','a:pattFill','a:grpFill','_opfUnresolvedTableFill'];
  for (const level of levels) {
    if (!level) continue;
    if (fills.some(key => Object.hasOwn(level, key))) for (const key of fills) delete result[key];
    Object.assign(result, level);
  }
  return result;
}
