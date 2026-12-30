// Current ordinary native body text only. This reader never reads OPF tags or
// recovers authoring boundaries across separate native text shapes.
import {paragraphLevel} from './xml-text.js';
import {XMLParser} from './xml.js';
import {DISPLAY_LETTER_SPACING, EYEBROW_LETTER_SPACING, unbindNoBreak} from '@openpresentation/opf/composition';
import {drawingObject, readSlideTheme} from './background-import.js';
import {readBackgroundColor} from './background.js';
import {nativeRunLanguage, nativeRunStyle, mergeNativeRunProperties, nativeTypeface} from './native-text-style.js';
import {nativeAutofit, scaledNativeRun, reportNativeAutofit} from './native-autofit.js';
import {mathText} from './code-provenance.js';

/** An equation OPF cannot take (readMath left it in its mc:AlternateContent) is read by its words: the fallback's runs, else its own letters. */
const equationWords = node => {
  const alternate = node['mc:AlternateContent'], zones = nodes(alternate, 'mc:Choice').flatMap(choice => nodes(choice['mc:Choice'], 'a14:m'));
  if (!zones.length) return [node];
  const runs = nodes(alternate, 'mc:Fallback').flatMap(fallback => nodes(fallback['mc:Fallback'], 'a:r'));
  return runs.some(run => text(child(run['a:r'], 'a:t'))) ? runs : [{'a:r': [{'a:t': [{'#text': mathText(zones.flatMap(zone => zone['a14:m']))}]}]}];
};

const parser = new XMLParser({ignoreAttributes:false, attributeNamePrefix:'', preserveOrder:true, parseAttributeValue:false, parseTagValue:false, trimValues:false, htmlEntities:true});
const nodes = (tree, tag) => (tree ?? []).filter(node => Object.hasOwn(node, tag));
const child = (tree, tag) => nodes(tree, tag)[0]?.[tag];
// LH-32, LH-189: the letter spacing OPF composes and the export writes (spc, hundredths of a point) for a run of `sz`: the display letterSpacing
// of a large line, or the eyebrow's of a label in capitals. It is drawing, not authored style: import leaves it with no finding, as it
// leaves OPF's own line breaks.
const composedSpacing = properties => {
  const size = Number(properties.sz) / 100, spc = Number(properties.spc);
  return Number.isFinite(size) && size > 0 && [DISPLAY_LETTER_SPACING, EYEBROW_LETTER_SPACING].some(letterSpacing => Math.round(letterSpacing * size * 100) === spc);
};
// LH-11: a no-break space the exporter wrote where core's line breaker never breaks is the space again.
const text = tree => unbindNoBreak((tree ?? []).map(node => node['#text'] ?? '').join(''));
// Match nativeTextShapes/nativeShapeParagraphs indexing; positional ordering is
// still performed by the existing slide importer, not by this reader.
const shapes = tree => [...nodes(tree, 'p:sp').map(node => node['p:sp']), ...nodes(tree, 'p:grpSp').flatMap(node => shapes(node['p:grpSp']))];
const LATIN_ONLY = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}]*$/u;
const value = runs => runs.some(run => typeof run !== 'string') ? runs : runs.join('');
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const bulletKeys = ['a:buNone', 'a:buChar', 'a:buBlip', 'a:buAutoNum'];

// Only current, unambiguous body-placeholder bindings can inherit styles.
// Undefined is an ordinary text box; null is an unresolved Body binding.
function bodyInheritedStyles(shape, context, archive, slidePath) {
  const ph = drawingObject(child(shape, 'p:nvSpPr'))['p:nvPr']?.['p:ph'];
  if (!ph || Array.isArray(ph) || ph.type !== 'body') return undefined;
  const placeholder = (root, reference) => {
    const candidates = array(root?.['p:cSld']?.['p:spTree']?.['p:sp']).filter(shape => {
      const current = shape['p:nvSpPr']?.['p:nvPr']?.['p:ph'];
      return current && !Array.isArray(current) && String(current.idx ?? '0') === String(reference.idx ?? '0');
    });
    return candidates.length === 1 && candidates[0]['p:nvSpPr']['p:nvPr']['p:ph'].type === 'body' ? candidates[0] : undefined;
  };
  const related = (part, type) => [...archive.relationships(part).values()].filter(rel => rel.type.endsWith('/' + type));
  const layouts = related(slidePath, 'slideLayout');
  if (layouts.length !== 1 || layouts[0].targetMode === 'External') return null;
  const masters = related(layouts[0].path, 'slideMaster');
  if (masters.length !== 1 || masters[0].targetMode === 'External') return null;
  const layout = context.chain.find(part => part.path === layouts[0].path)?.root;
  const master = context.chain.find(part => part.path === masters[0].path)?.root;
  if (!layout || !master) return null;
  const layoutShape = placeholder(layout, ph);
  if (!layoutShape) return null;
  const masterShape = placeholder(master, layoutShape['p:nvSpPr']['p:nvPr']['p:ph']);
  // The master's body is found by its type (a layout numbers its own bodies from 10): enough for the bullets.
  if (!masterShape) return {bulletStyles: [layoutShape['p:txBody']?.['a:lstStyle'], master['p:txStyles']?.['p:bodyStyle']]};
  return {styles: [layoutShape['p:txBody']?.['a:lstStyle'], masterShape?.['p:txBody']?.['a:lstStyle'], master['p:txStyles']?.['p:bodyStyle']],
    bodyProperties: [layoutShape['p:txBody']?.['a:bodyPr'], masterShape['p:txBody']?.['a:bodyPr']]};
}

const contentPlaceholder = shape => {
  const ph = shape?.['p:nvSpPr']?.['p:nvPr']?.['p:ph'];
  return ph !== undefined && !Array.isArray(ph) && [undefined, 'obj'].includes(ph.type);
};

function inheritedRunDefaults(styles, level) {
  if (!styles || !Number.isInteger(level) || level < 1 || level > 9) return undefined;
  const levels = [...styles].reverse().flatMap(style => [style?.['a:defPPr'], style?.[`a:lvl${level}pPr`]]);
  if (styles.some(Array.isArray) || levels.some(value => Array.isArray(value) || Array.isArray(value?.['a:defRPr']))) return undefined;
  return mergeNativeRunProperties(...levels.map(value => value?.['a:defRPr']));
}
export const joinNativeParagraphs = paragraphs => value(paragraphs.flatMap((paragraph, index) => [
  ...(index ? ['\n'] : []), ...(Array.isArray(paragraph.richText) ? paragraph.richText : [paragraph.richText ?? paragraph.text])
]));

/** DrawingML's underline and strikethrough styles besides the plain single line (ST_TextUnderlineType, ST_TextStrikeType). */
const LINE_VARIANTS = /^(?:words|dbl|heavy|(?:dotted|dash|dashLong|dotDash|dotDotDash|wavy)(?:Heavy)?|wavyDbl|dblStrike)$/;

// FA-13: a run language that differs from the deck language comes back as TextRun.language; a run in the design's code family
// comes back as an inline code run. `extras` is {deckLang, codeFamily} (either may be absent).
function bodyRunStyle(properties, context, relationships, report, extras = {}) {
  const supported = {...properties};
  for (const key of ['b', 'i']) if (properties[key] !== undefined && !['1','0','true','false','on','off'].includes(properties[key])) {
    report('unsupported-body-text-style', `The native ${key} value is not a supported boolean; current text was retained.`);
    delete supported[key];
  }
  for (const [key, allowed] of [['u', ['none','sng']], ['strike', ['noStrike','sngStrike']]]) if (properties[key] !== undefined && !allowed.includes(properties[key])) {
    // opf#2059: a double, dotted or wavy line is still a line: it comes back as the plain one OPF has.
    const drawn = LINE_VARIANTS.test(properties[key]);
    report('unsupported-body-text-style', drawn ? `The native ${key} variant ${properties[key]} was imported as a single plain line, the only one OPF has.`
      : `The native ${key} variant is not represented by an OPF boolean; current text was retained.`);
    if (drawn) supported[key] = allowed[1]; else delete supported[key];
  }
  if (properties.sz !== undefined && (!Number.isFinite(Number(properties.sz)) || Number(properties.sz) <= 0)) {
    report('unsupported-body-text-style', 'The native font size is not a positive finite value; current text was retained.');
    delete supported.sz;
  }
  if (properties.baseline !== undefined) {
    const baseline = Number(properties.baseline);
    if (!Number.isFinite(baseline)) {
      report('unsupported-body-text-style', 'The native baseline is not finite; current text was retained.');
      delete supported.baseline;
    } else if (![0,30000,-30000].includes(baseline)) {
      report('approximate-body-text-baseline', 'OPF retains the native baseline direction, but cannot represent its exact offset.');
    }
  }
  for (const key of ['a:latin','a:solidFill','a:hlinkClick']) if (Array.isArray(properties[key])) {
    report('unsupported-body-text-style', `Repeated native ${key} properties are ambiguous; current text was retained.`);
    delete supported[key];
  }
  const latin = nativeTypeface(properties['a:latin']?.typeface, context)?.trim().toLowerCase();
  for (const key of ['a:ea','a:cs','a:sym']) if (properties[key]?.typeface && (extras.inheritedBody
    ? !latin || nativeTypeface(properties[key].typeface, context)?.trim().toLowerCase() !== latin
    // RR-105 (opf#1293): a theme reference names its theme's family (the export writes +mn-lt for a run whose cs slot keeps the name).
    : properties[key].typeface !== properties['a:latin']?.typeface && (nativeTypeface(properties[key].typeface, context) === undefined
      || nativeTypeface(properties[key].typeface, context) !== nativeTypeface(properties['a:latin']?.typeface, context)))) {
    report('unsupported-body-font', 'Script-specific native faces cannot be represented by one OPF run font family; the Latin face and current text were retained.');
  }
  if (properties['a:hlinkMouseOver']) report('unsupported-body-link', 'A native mouse-over action cannot be represented by an OPF run URL.');
  // FR-13: capitals (cap all or small) and letter spacing (spc, hundredths of a point, read as em of the run's size) are run properties,
  // except what OPF composes itself: the display and eyebrow letterSpacing, and the capitals of an eyebrow written with its letterSpacing.
  const size = Number(properties.sz) / 100, spc = Number(properties.spc);
  const tracked = properties.spc !== undefined && Number.isFinite(spc) && spc !== 0 && !composedSpacing(properties);
  const eyebrow = properties.cap === 'all' && properties.spc !== undefined && Number.isFinite(size) && size > 0 && Math.round(EYEBROW_LETTER_SPACING * size * 100) === spc;
  const typography = {};
  if ((properties.cap === 'all' || properties.cap === 'small') && !eyebrow) typography.caps = properties.cap;
  if (tracked && Number.isFinite(size) && size > 0) {
    const letterSpacing = Math.round(spc / 100 / size * 1000) / 1000;
    if (letterSpacing >= -0.1 && letterSpacing <= 0.5) typography.letterSpacing = letterSpacing;
    else report('unsupported-body-text-style', 'The native letter spacing is outside the range of OPF letterSpacing (-0.1 to 0.5 em); current text was retained.');
  }
  if (['a:uLn', 'a:uFill', 'a:highlight', 'a:effectLst', 'a:effectDag', 'a:ln'].some(key => properties[key]) || (tracked && !(Number.isFinite(size) && size > 0))) {
    report('unsupported-body-text-style', 'Native text effects, spacing without a size or underline decoration are not represented by OPF run properties; current text was retained.');
  }
  const style = Object.assign(nativeRunStyle(supported, context, relationships, report, 'body'), typography);
  // A native explicit override remains authored even when no unprotected base run votes, or when it equals the base.
  Object.assign(style, nativeRunLanguage(properties, extras));
  const family = typeof style.fontFamily === 'string' ? style.fontFamily.trim().toLowerCase() : undefined;
  if (family && extras.codeFamily && family === extras.codeFamily.trim().toLowerCase()
    && !['a:majorFont', 'a:minorFont'].some(key => context.fonts?.[key]?.['a:latin']?.typeface?.trim().toLowerCase() === family)) {
    style.code = true;
    delete style.fontFamily;
  }
  return style;
}

/** On a run read with `formatting`: what its paragraph and text look like through inheritance, where the run itself does not say. */
export const INHERITED = Symbol('opf.inheritedFormatting');
const INHERITED_KEYS = ['bold', 'fontWeight', 'italic', 'underline', 'strikethrough', 'caps', 'letterSpacing', 'fontSize', 'fontFamily', 'color'];
const NATIVE_ALIGNMENTS = {l: 'start', just: 'start', dist: 'start', ctr: 'center', r: 'end'};
function inheritedFormatting(own, full, algn, rtl) {
  const said = key => own[key] !== undefined || (key === 'bold' && own.fontWeight !== undefined) || (key === 'fontWeight' && own.bold !== undefined)
    || (key === 'color' && own.link !== undefined) || (key === 'fontFamily' && own.code);
  const style = Object.fromEntries(INHERITED_KEYS.filter(key => full[key] !== undefined && !said(key)).map(key => [key, full[key]]));
  if (style.color !== undefined && full._opfScheme) style._opfScheme = full._opfScheme;
  const align = NATIVE_ALIGNMENTS[algn] ?? 'start';
  return {style, align: rtl && algn !== undefined && align !== 'center' ? (align === 'start' ? 'end' : 'start') : align};
}

export function nativeBodyReader(slidePath, archive, relationships, report, extras = {}) {
  let bodies, context, inheritedStyles, shapeLinks, shapeObjects;
  // opf#1415: `shapeLink` (default true): a text box's click link (one a:hlinkClick in its p:cNvPr, which the export writes for a box
  // whose whole text is one link, such as a footer social line) is the link of every run that has none of its own. A caller that reads
  // the shape's link itself (an OPF shape block) passes false.
  // opf#1828: `formatting` (with `extras.inherited`) adds to every run, under INHERITED, the formatting it takes from its layout, master and deck.
  return (index, {languageOnly = false, onlyScaled = false, shapeLink = true, formatting = false} = {}) => {
    if (!bodies) {
      const tree = archive.part(slidePath, parser);
      const currentShapes = shapes(child(child(child(tree, 'p:sld'), 'p:cSld'), 'p:spTree'));
      bodies = currentShapes.map(shape => child(shape, 'p:txBody'));
      shapeLinks = currentShapes.map(shape => {
        const links = nodes(child(child(shape, 'p:nvSpPr'), 'p:cNvPr'), 'a:hlinkClick');
        return links.length === 1 ? {...links[0][':@']} : undefined;
      });
      shapeObjects = currentShapes.map(drawingObject);
      context = readSlideTheme(slidePath, archive);
      inheritedStyles = currentShapes.map(shape => bodyInheritedStyles(shape, context, archive, slidePath));
    }
    const body = bodies[index];
    if (!body) return undefined;
    const listStyle = drawingObject(child(body, 'a:lstStyle'));
    const bodyReport = (code, message) => report({code, message, path: `shapes.${index}.body`});
    const pending = [];
    const fit = nativeAutofit([drawingObject(body)['a:bodyPr'], ...(inheritedStyles[index]?.bodyProperties ?? [])], (code, message) => pending.push({code, message}));
    if (onlyScaled && fit.scale === 1) return undefined;
    for (const {code, message} of pending) bodyReport(code, message);
    if (!languageOnly) reportNativeAutofit(fit, bodyReport);
    return nodes(body, 'a:p').map((paragraph, paragraphIndex) => {
      const content = paragraph['a:p'], pPr = drawingObject(child(content, 'a:pPr'));
      const level = paragraphLevel(nodes(content, 'a:pPr')[0]?.[':@']?.lvl) + 1;
      const inheritedBody = inheritedStyles[index] !== undefined;
      const defaults = mergeNativeRunProperties(inheritedRunDefaults(inheritedStyles[index]?.styles, level), listStyle['a:defPPr']?.['a:defRPr'], listStyle[`a:lvl${level}pPr`]?.['a:defRPr'], pPr['a:defRPr']);
      // Membership alone follows native paragraph/shape/layout/master precedence.
      // A local buNone cancels all
      // inherited bullets; missing bindings never recover stored source words.
      const inherited = Number.isInteger(level) && level >= 1 && level <= 9 ? inheritedStyles[index]?.styles ?? inheritedStyles[index]?.bulletStyles ?? [] : [];
      const bulletProperties = [pPr, listStyle[`a:lvl${level}pPr`], listStyle['a:defPPr'],
        ...inherited.flatMap(style => [style?.[`a:lvl${level}pPr`], style?.['a:defPPr']])]
        .find(properties => properties && !Array.isArray(properties) && bulletKeys.some(key => Object.hasOwn(properties, key)))
        // PowerPoint's content placeholder has no type (or `obj`): its bullets come from the layout and the master's body style.
        ?? (contentPlaceholder(shapeObjects[index]) && level >= 1 && level <= 9 ? extras.inherited?.(shapeObjects[index], level).bullet : undefined);
      const membership = bulletProperties ? {bullet: !Object.hasOwn(bulletProperties, 'a:buNone'), level: level - 1,
        ...(bulletProperties['a:buAutoNum'] ? {autoNum: {type: bulletProperties['a:buAutoNum'].type, startAt: bulletProperties['a:buAutoNum'].startAt}} : {})} : {};
      const runs = [], direct = mergeNativeRunProperties(listStyle['a:defPPr']?.['a:defRPr'], listStyle[`a:lvl${level}pPr`]?.['a:defRPr'], pPr['a:defRPr']);
      const base = formatting && level >= 1 && level <= 9 ? extras.inherited?.(shapeObjects[index], level) : undefined;
      const said = nodes(content, 'a:pPr')[0]?.[':@'] ?? {}, paragraphAlign = said.algn ?? listStyle[`a:lvl${level}pPr`]?.algn ?? listStyle['a:defPPr']?.algn ?? base?.align;
      let runIndex = 0;
      // LH-118: a right-to-left deck's paragraph without a letter (a number such as "+16%") is exported left to right, its number an en-US run.
      const letterless = extras.rtlDeck === true && !/[\p{L}\p{Nl}]/u.test(nodes(content, 'a:r').map(node => text(child(node['a:r'], 'a:t'))).join(''));
      for (const node of content.flatMap(equationWords)) {
        const tag = ['a:r','a:fld','a:br'].find(name => Object.hasOwn(node, name));
        if (!tag) continue;
        const path = `shapes.${index}.paragraphs.${paragraphIndex}.runs.${runIndex++}`;
        const current = tag === 'a:br' ? '\n' : text(child(node[tag], 'a:t'));
        const own = mergeNativeRunProperties(defaults, drawingObject(node[tag])['a:rPr']);
        const properties = shapeLink && shapeLinks[index] && tag !== 'a:br' && !own['a:hlinkClick'] ? {...own, 'a:hlinkClick': shapeLinks[index]} : own;
        // RR-05: a Latin phrase of a right-to-left paragraph is its own en-US run; its East Asian/complex-script slots can render nothing in it, so the face loss is not reported.
        // LH-118: so is a number (core numberRanges), in a right-to-left paragraph or a letterless one.
        // The legacy splitter writes no alternate language. Unowned alternate pairs stay observed; owned pairs were normalized in the read view.
        const phrase = (nodes(content, 'a:pPr')[0]?.[':@']?.rtl === '1' || letterless) && properties.lang === 'en-US' && properties.altLang === undefined && LATIN_ONLY.test(current);
        const runExtras = {...extras, inheritedBody, ...(phrase ? {deckLang: undefined} : {})};
        const effective = !languageOnly && current && (tag !== 'a:br' || Number(properties.sz) > 0) ? scaledNativeRun(properties, fit, (code, message) => report({code, message, path})) : properties;
        const style = languageOnly ? nativeRunLanguage(properties, runExtras) : bodyRunStyle(effective, context, relationships, (code, message) => { if (!(phrase && code === 'unsupported-body-font')) report({code,message,path}); }, runExtras);
        // Supported canonical forms may intentionally omit a resolved family
        // (code:true) or the resolved theme hyperlink color (link without color).
        const resolvedFill = style.color !== undefined || style.link && properties['a:solidFill'] && readBackgroundColor(properties['a:solidFill'], context);
        if (!languageOnly && current && inheritedBody && (!(style.fontFamily || style.code) || style.fontSize === undefined || !resolvedFill)) report({code: 'unsupported-body-inherited-style', path,
          message: 'The current Body font family, point size or fill could not be fully resolved from its explicit styles and unambiguous layout/master cascade; current text was retained.'});
        if (current && base && tag !== 'a:br') {
          const drawn = mergeNativeRunProperties(base.run, direct, drawingObject(node[tag])['a:rPr']);
          const full = bodyRunStyle(scaledNativeRun(drawn, fit, () => {}), context, relationships, () => {}, runExtras);
          runs.push({text: current, ...style, [INHERITED]: inheritedFormatting(style, full, paragraphAlign, said.rtl === '1')});
        } else if (current) runs.push(Object.keys(style).length ? {text:current,...style} : current);
      }
      // FR-17: the paragraph's own alignment (a:pPr algn) and direction, for a shape's `align` (shape-import.js shapeAlignments).
      const own = nodes(content, 'a:pPr')[0]?.[':@'], algn = typeof own?.algn === 'string' ? own.algn : undefined;
      return {text:runs.map(run => typeof run === 'string' ? run : run.text).join(''), richText:value(runs), ...membership, ...(algn ? {algn, ...(own.rtl === '1' ? {rtl: true} : {})} : {}), ...(fit.scale !== 1 ? {nativeFontScale: fit.scale} : {})};
    });
  };
}
