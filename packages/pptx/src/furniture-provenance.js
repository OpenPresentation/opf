import {XMLParser} from 'fast-xml-parser';
import {attachTextTags, decodeTextTag, encodeTextTag, groupUnchanged} from './code-provenance.js';
import {currentTag, currentTags, upgradeTag} from './legacy-tags.js';
import {sourceLineParagraphs} from './text-provenance.js';
import {DEFAULT_DATE_FORMAT, NATIVE_DATE_FIELDS, dateFormatOfField, foldZoneDate, isBuiltinTemplate, mentionsSlideToken, parseDate, slideNumberTemplate, unfoldZoneDate} from './furniture-fields.js';
import {schemas} from '@openpresentation/opf';
import {resolveLogo} from '@openpresentation/opf/composition';
import {mediaKey} from './media-dedupe.js';
import {NATIVE_PLACEHOLDERS, footerValue, isNativePlaceholderType, readNativePlaceholders} from './native-furniture.js';
import {classifyNativeFooters} from './native-footer-classification.js';

const TAG = 'OPF_FURNITURE_V1';
// A slide has one tag list; it also carries the document's OPF_SLIDE_V1 record.
const SLIDE_TAG = 'OPF_SLIDE_V1';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const NS = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', {fatal: true});
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const kinds = ['header', 'footer'], zones = ['start', 'center', 'end'];
const fields = ['text', 'image', 'socials', 'date'];
const settings = ['dateFormat'];
// FR-18: the text fields of a header or footer (design.footer.fontSize ...), beside its zones. Their effect is on the shapes' runs; the
// values return from the manifest's `styles` (keyed by kind), as design.tag's return from the document record.
const styleFields = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps'];
const styleValue = (field, value) => field === 'fontSize' ? typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 4000
  : field === 'fontWeight' ? Number.isInteger(value) && value >= 100 && value <= 900 && value % 100 === 0
  : field === 'color' ? (typeof value === 'string' && value.length > 0 && value.length <= 200) || object(value)
  : field === 'letterSpacing' ? typeof value === 'number' && Number.isFinite(value) && value >= -0.1 && value <= 0.5
  : field === 'caps' && ['all', 'small', 'none'].includes(value);
// Platform keys follow the Socials schema's propertyNames pattern exactly, so
// every key a valid document can carry re-imports (and nothing else does).
const platformId = new RegExp(schemas.presentation.$defs.Socials.propertyNames.pattern, 'u'), schemes = ['', 'https://'];
// Socials lines show a profile URL without the https:// scheme; the manifest
// keeps only each line's platform id and the stripped scheme, never its words.
const socialLines = part => part.links.map(link => ({platform: link.platform,
  scheme: link.href && !/^[a-z][a-z0-9+.-]*:/i.test(link.text) ? 'https://' : ''}));
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const LOGO_REFERENCE = /^var:organization(?:\.[A-Za-z0-9_-]{1,64}){1,3}$/;
const isLogoReference = value => typeof value === 'string' && value.length <= 200 && LOGO_REFERENCE.test(value);
const key = part => `${part.kind}.${part.zone}.${part.field}`;
// Key order is not meaning: a value merged from native placeholders equals the same value read from a manifest.
const canonical = value => JSON.stringify(value, (key, item) => object(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : item);
const same = (a, b) => canonical(a) === canonical(b);
const check = (condition, message) => { if (!condition) throw Error(message); };

// Change detection, not authentication: editable tags store no cached date words.
function dateLineFingerprint(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    a = Math.imul(a ^ text.charCodeAt(index), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(index), 1597334677);
  }
  return `${text.length}:${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`;
}

// Only the exporter may mark its own supported, whole-date field flattened by
// an accepted soft wrap. Literal dates and unsupported patterns stay ordinary.
export function staticDateFallback(part, field) {
  const format = field.format ?? DEFAULT_DATE_FORMAT;
  if (part.field !== 'date' || field.type !== 'date' || !NATIVE_DATE_FIELDS[format] ||
      field.start !== 0 || field.end !== part.text.length || part.fit.lines.length < 2) return undefined;
  const records = part.fit.sourceLines.map((line, index) => ({index, data: {
    boundary: line.boundary, separator: part.text.slice(line.end, line.nextStart),
  }}));
  if (records.some((record, index) => record.data.boundary !== (index === records.length - 1 ? 'end' : 'soft'))) return undefined;
  try {
    if (sourceLineParagraphs(records, part.fit.lines.map(text => [{text}]))[0].text !== part.text) return undefined;
  } catch { return undefined; }
  return {v: 1, reason: 'wrapped-native-date', format, fingerprints: part.fit.lines.map(dateLineFingerprint)};
}

function unchangedStaticDate(marker, format, ordered, paragraphs) {
  check(object(marker) && Object.keys(marker).sort().join(',') === 'fingerprints,format,reason,v' &&
    marker.v === 1 && marker.reason === 'wrapped-native-date' && typeof marker.format === 'string' &&
    Object.hasOwn(NATIVE_DATE_FIELDS, marker.format) && marker.format === (format.dateFormat ?? DEFAULT_DATE_FORMAT) &&
    ordered.length > 1 && Array.isArray(marker.fingerprints) && marker.fingerprints.length === ordered.length,
  'Invalid static date fallback evidence.');
  check(ordered.every((record, index) => {
    const current = paragraphs[record.index] ?? [];
    return record.data.boundary === (index === ordered.length - 1 ? 'end' : 'soft') && record.data.separator === '' &&
      typeof marker.fingerprints[index] === 'string' && /^\d+:[0-9a-f]{16}$/.test(marker.fingerprints[index]) &&
      current.length === 1 && !current[0].bullet && dateLineFingerprint(current[0].text) === marker.fingerprints[index];
  }), 'Current static date text or boundaries differ from the exported lines.');
}

// This manifest contains topology, identities, inactive flags, format settings, the authored text of a zone whose `text` uses
// built-in variables (`templates`, FA-31; `authored` is the document as given to toPptx, before the deck-wide pass) and the
// organization logo reference of a zone `image` (`images`, RR-71: `{reference, media?, drawn?}` per `kind.zone`). Current native
// shapes supply all words, image bytes and alt text, even after edits; a recorded format, template or logo reference is kept
// only while the current text or picture still matches it exactly.
export function furnitureManifest(presentation, slide, layout, slideIndex, staticDates = new Map(), natives = new Map(), authored) {
  const definitions = {}, formats = {}, templates = {}, images = {}, styles = {}, ownStyles = {};
  for (const kind of kinds) {
    // FR-18: a slide's header or footer draws its own zones only when it names one (or is "none"); a style-only object keeps the deck's.
    const own = slide.design?.[kind];
    const local = own === 'none' || (own !== null && typeof own === 'object' && !Array.isArray(own) && ['start', 'center', 'end'].some(zone => own[zone] !== undefined));
    const source = local ? slide.design[kind] : presentation.design?.[kind];
    // A slide object with only text fields (or none) is drawn with the deck's zones; it is stored on its own so import gives it back.
    if (own !== null && typeof own === 'object' && !Array.isArray(own) && !local) ownStyles[kind] = Object.fromEntries(styleFields.filter(field => own[field] !== undefined).map(field => [field, own[field]]));
    if (source === undefined) continue;
    const value = source === 'none' ? 'none' : {};
    if (value !== 'none') for (const zone of zones) if (source[zone] !== undefined) {
      const zoneSource = unfoldZoneDate(source[zone]);
      value[zone] = {};
      // An organization logo reference (`var:organization.logo.icon`): core lays out an image part with `reference`; the manifest keeps
      // the authored string. With no part (the organization has no logo) the reference is all there is, and import restores it.
      const reference = isLogoReference(zoneSource.image) ? zoneSource.image : undefined;
      const imagePart = layout.parts.find(part => part.kind === kind && part.zone === zone && part.type === 'image');
      if (reference !== undefined) images[`${kind}.${zone}`] = imagePart ? {reference} : {reference, drawn: false};
      for (const field of fields) if (zoneSource[field] !== undefined) {
        const current = zoneSource[field];
        if (field === 'image' && reference !== undefined && !imagePart) continue;
        value[zone][field] = field === 'image' ? 'native' : typeof current === 'string' ? 'literal' : current;
      }
      const format = Object.fromEntries(settings.filter(setting => typeof zoneSource[setting] === 'string').map(setting => [setting, zoneSource[setting]]));
      if (Object.keys(format).length) formats[`${kind}.${zone}`] = format;
      // The authored text with its built-in tokens, so import restores them while the words still match this slide:
      // {{slide.number}} is a native field; {{deck.slideCount}} and {{slide.section}} are fixed words; the deck-wide built-ins
      // ({{organization.name}}) were resolved before export. A text that also uses a user variable is not stored (the filled deck
      // round-trips); then only a slide-scoped token in the resolved text is.
      const original = (local ? authored?.slide?.design?.[kind] : authored?.presentation?.design?.[kind])?.[zone]?.text;
      if (isBuiltinTemplate(original)) templates[`${kind}.${zone}`] = original;
      else if (mentionsSlideToken(zoneSource.text)) templates[`${kind}.${zone}`] = zoneSource.text;
    }
    // The stored manifest keeps its 0.37 encoding of a hidden kind (false), so exported archives stay byte-identical.
    definitions[kind] = {scope: local ? 'local' : 'global', value: value === 'none' ? false : value};
    // FR-18: the header's or footer's own text fields, as written on this level (a farther level's come back with that level).
    const style = value === 'none' ? {} : Object.fromEntries(styleFields.filter(field => source[field] !== undefined).map(field => [field, source[field]]));
    if (Object.keys(style).length) styles[kind] = style;
  }
  if (!Object.keys(definitions).length) return null;
  const organizations = array(presentation.organization);
  const organization = organizations.find(item => item.role === 'primary') ?? organizations[0];
  return {v: 1, role: 'slide', group: String(slideIndex), definitions, ...(Object.keys(formats).length ? {formats} : {}), ...(Object.keys(styles).length ? {styles} : {}),
    ...(Object.keys(templates).length ? {templates} : {}), ...(Object.keys(images).length ? {images} : {}), ...(Object.keys(ownStyles).length ? {ownStyles} : {}),
    ...(layout.parts.some(part => part.field === 'socials') ? {organizationId: organization?.id} : {}),
    parts: layout.parts.map((part, index) => ({kind: part.kind, zone: part.zone, field: part.field,
      type: part.type, count: part.type === 'image' ? 1 : part.fit.lines.length,
      ...(part.field === 'socials' ? {socials: socialLines(part)} : {}),
      ...(staticDates.has(index) ? {staticDate: staticDates.get(index)} : {}),
      // RR-11: this part is a native PowerPoint placeholder (dt, ftr or sldNum); deleting it in PowerPoint's dialog is then intent.
      ...(natives.has(index) ? {ph: natives.get(index)} : {})}))};
}

export function attachFurnitureTags(entries, records, manifests) {
  attachTextTags(entries, currentTags(records), TAG, 'opfFurniture', 'furniture', {pictures: true, signed: true});
  const types = [];
  for (const [path, manifest] of manifests) {
    const part = `ppt/tags/opfFurnitureSlide${manifest.group}.xml`;
    const relPath = path.replace('/slides/', '/slides/_rels/') + '.rels';
    let xml = dec.decode(entries[path]), rels = dec.decode(entries[relPath]);
    // Common-slide customer data follows spTree, before controls/extLst.
    // No invisible/fake shape is necessary for false or empty definitions.
    const ids = new Set([...rels.matchAll(/\bId="([^"]+)"/g)].map(match => match[1]));
    let id = 'rIdOpfFurnitureSlide';
    while (ids.has(id)) id += '_';
    check(!entries[part] && xml.includes('</p:spTree>'), 'Missing slide tree or colliding furniture tag part.');
    xml = xml.replace('</p:spTree>', `</p:spTree><p:custDataLst><p:tags r:id="${id}"/></p:custDataLst>`);
    rels = rels.replace('</Relationships>', `<Relationship Id="${id}" Type="${REL}" Target="../tags/opfFurnitureSlide${manifest.group}.xml"/></Relationships>`);
    entries[part] = enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:tagLst xmlns:p="${NS}"><p:tag name="${TAG}" val="${encodeTextTag(currentTag(manifest))}"/></p:tagLst>`);
    entries[path] = enc.encode(xml);
    entries[relPath] = enc.encode(rels);
    types.push(`<Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tags+xml"/>`);
  }
  if (types.length) entries['[Content_Types].xml'] = enc.encode(dec.decode(entries['[Content_Types].xml']).replace('</Types>', types.join('') + '</Types>'));
}

/**
 * An organization `logo` value reduced to what logo resolution needs (RR-71): the shapes and tones that exist, each as a
 * placeholder string (a stored picture, an asset reference and a path all count), or undefined when it has none.
 */
export function logoShape(value) {
  if (typeof value === 'string') return value.trim() ? 'x' : undefined;
  if (!object(value)) return undefined;
  if (typeof value.src === 'string') return value.src.trim() ? 'x' : undefined;
  if (typeof value.$opfMedia === 'string') return 'x';
  const kept = Object.fromEntries(Object.entries(value).map(([name, item]) => [name, logoShape(item)]).filter(([, item]) => item !== undefined));
  return Object.keys(kept).length ? kept : undefined;
}

// The content key of the embedded bytes of a picture: its main blip's media part.
function pictureKey(picture, relationships, entries) {
  const target = relationships.get(picture?.['p:blipFill']?.['a:blip']?.['r:embed'])?.path;
  return target && entries[target] ? mediaKey(entries[target]) : undefined;
}

/**
 * Finish the `images` of each slide manifest once the package is final (SVG parts, format conversion and media de-duplication
 * change what a picture embeds): the media key of every logo-reference picture, or `drawn: false` when the picture could not be
 * embedded. Rewrites the slide's furniture tag part. `names` maps `<slide part>|<kind>.<zone>` to the picture's object name.
 */
export function stampFurnitureImageKeys(entries, manifests, names, relationshipsOf) {
  for (const [path, manifest] of manifests) {
    if (!manifest.images) continue;
    const xml = dec.decode(entries[path]), relationships = relationshipsOf(entries, path);
    const pictures = [...xml.matchAll(/<p:pic>[\s\S]*?<\/p:pic>/g)].map(match => match[0]);
    for (const [slot, entry] of Object.entries(manifest.images)) {
      if (entry.drawn === false) continue;
      const name = names.get(`${path}|${slot}`);
      const embed = name === undefined ? undefined : pictures.find(picture => picture.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1] === name)?.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
      const target = embed === undefined ? undefined : relationships.get(embed)?.path;
      if (target && entries[target]) entry.media = mediaKey(entries[target]);
      else entry.drawn = false;
    }
    const part = `ppt/tags/opfFurnitureSlide${manifest.group}.xml`;
    if (!entries[part]) throw Error('Missing furniture tag part.');
    entries[part] = enc.encode(dec.decode(entries[part]).replace(/\bval="[^"]*"/, () => `val="${encodeTextTag(currentTag(manifest))}"`));
  }
}

function readTags(container, relationships, entries) {
  const tags = [];
  let unreadable = false;
  for (const link of array(container?.['p:tags'])) {
    const rel = relationships.get(link['r:id']);
    try {
      check(rel?.type === REL && rel.targetMode !== 'External' && entries[rel.path], 'Missing tag relationship.');
      tags.push(...array(parser.parse(dec.decode(entries[rel.path]))['p:tagLst']?.['p:tag']));
    } catch { unreadable = true; }
  }
  return {tags: tags.filter(tag => tag.name?.toUpperCase() === TAG),
    ambiguous: unreadable || tags.filter(tag => /^OPF_/i.test(tag.name) && tag.name.toUpperCase() !== SLIDE_TAG).length !== 1};
}

// RR-72: a part written once on the slide master or a layout is stored under `shared` (keyed by slot, with `on`, the definition's
// flag and its text template or logo reference), so importers that read only slide shapes ignore it. Put it back in place, as a
// part marked `on`, before the manifest is validated as one record.
function withSharedParts(manifest) {
  if (manifest?.shared === undefined) return manifest;
  check(object(manifest.shared) && object(manifest.definitions) && Array.isArray(manifest.parts), 'Invalid shared furniture.');
  const result = {...manifest, definitions: structuredClone(manifest.definitions), parts: [...manifest.parts],
    ...(manifest.templates ? {templates: {...manifest.templates}} : {}), ...(manifest.images ? {images: {...manifest.images}} : {})};
  delete result.shared;
  for (const [slot, entry] of Object.entries(manifest.shared)) {
    check(object(entry) && ['master', 'layout'].includes(entry.on) && slot === key(entry) && entry.ph === undefined, 'Invalid shared furniture part.');
    const {on, flag, template, image, ...part} = entry;
    const zone = result.definitions[entry.kind]?.value?.[entry.zone];
    check(object(zone) && zone[entry.field] === undefined && flag !== undefined, 'Invalid shared furniture part.');
    zone[entry.field] = flag;
    const place = `${entry.kind}.${entry.zone}`;
    if (template !== undefined) { check(entry.field === 'text' && result.templates?.[place] === undefined, 'Invalid shared furniture text.'); (result.templates ??= {})[place] = template; }
    if (image !== undefined) { check(entry.field === 'image' && result.images?.[place] === undefined, 'Invalid shared furniture image.'); (result.images ??= {})[place] = image; }
    result.parts.push({...part, on});
  }
  return result;
}

function validateManifest(manifest) {
  // A stored hidden kind is false (the manifest's own encoding); the rest of the import reads it as 'none'.
  if (object(manifest?.definitions)) for (const definition of Object.values(manifest.definitions)) if (object(definition) && definition.value === false) definition.value = 'none';
  check(manifest?.v === 1 && manifest.role === 'slide' && /^\d{1,10}$/.test(manifest.group), 'Invalid slide identity.');
  check(object(manifest.definitions) && Object.keys(manifest.definitions).length > 0 && Object.keys(manifest.definitions).every(kind => kinds.includes(kind)), 'Invalid furniture definitions.');
  check(Array.isArray(manifest.parts) && manifest.parts.length <= 36, 'Invalid furniture parts.');
  const expected = new Map();
  for (const [kind, definition] of Object.entries(manifest.definitions)) {
    check(object(definition) && ['global', 'local'].includes(definition.scope), 'Invalid furniture scope.');
    const value = definition.value;
    check(value === 'none' || object(value), 'Invalid furniture definition.');
    if (value === 'none') continue;
    check(Object.keys(value).every(zone => zones.includes(zone)), 'Invalid furniture zone.');
    for (const [zone, content] of Object.entries(value)) {
      check(object(content) && Object.keys(content).every(field => fields.includes(field)), 'Invalid furniture fields.');
      for (const [field, flag] of Object.entries(content)) {
        check(field === 'image' ? flag === 'native' : field === 'text' ? flag === 'literal' :
          field === 'date' ? typeof flag === 'boolean' || flag === 'literal' : typeof flag === 'boolean', 'Invalid furniture field intent.');
        if (flag !== false) expected.set(`${kind}.${zone}.${field}`, field === 'image' ? 'image' : 'text');
      }
    }
  }
  if (manifest.images !== undefined) {
    check(object(manifest.images), 'Invalid furniture images.');
    for (const [slot, entry] of Object.entries(manifest.images)) {
      const [kind, zone, extra] = slot.split('.');
      const flag = manifest.definitions[kind]?.value?.[zone]?.image;
      check(extra === undefined && object(manifest.definitions[kind]?.value?.[zone]) && object(entry) && Object.keys(entry).every(name => ['reference', 'media', 'drawn'].includes(name)) &&
        isLogoReference(entry.reference) && (entry.media === undefined || (typeof entry.media === 'string' && /^\d{1,12}:[0-9a-f]{1,32}$/.test(entry.media))) &&
        (entry.drawn === undefined || (entry.drawn === false && entry.media === undefined)) &&
        // A reference with no part at all has no image flag; one with a part has the part's flag.
        (flag === 'native' || (flag === undefined && entry.drawn === false)), 'Invalid furniture image.');
    }
  }
  if (manifest.templates !== undefined) {
    check(object(manifest.templates), 'Invalid furniture texts.');
    for (const [slot, template] of Object.entries(manifest.templates)) {
      const [kind, zone, extra] = slot.split('.');
      check(extra === undefined && manifest.definitions[kind]?.value?.[zone]?.text === 'literal' && typeof template === 'string' &&
        template.length <= 100000 && template.includes('{{'), 'Invalid furniture text.');
    }
  }
  if (manifest.styles !== undefined) {
    check(object(manifest.styles), 'Invalid furniture styles.');
    for (const [kind, style] of Object.entries(manifest.styles))
      check(object(manifest.definitions[kind]?.value) && object(style) && Object.keys(style).length > 0 &&
        Object.entries(style).every(([field, value]) => styleFields.includes(field) && styleValue(field, value)), 'Invalid furniture style.');
  }
  if (manifest.ownStyles !== undefined) {
    check(object(manifest.ownStyles), 'Invalid furniture slide styles.');
    for (const [kind, style] of Object.entries(manifest.ownStyles))
      check(kinds.includes(kind) && object(style) && Object.entries(style).every(([field, value]) => styleFields.includes(field) && styleValue(field, value)), 'Invalid furniture slide style.');
  }
  if (manifest.formats !== undefined) {
    check(object(manifest.formats), 'Invalid furniture formats.');
    for (const [slot, format] of Object.entries(manifest.formats)) {
      const [kind, zone, extra] = slot.split('.');
      check(extra === undefined && object(manifest.definitions[kind]?.value?.[zone]) && object(format) && Object.keys(format).length > 0 &&
        Object.entries(format).every(([setting, value]) => settings.includes(setting) && typeof value === 'string'), 'Invalid furniture format.');
    }
  }
  check(manifest.parts.length === expected.size, 'Incomplete furniture topology.');
  for (const part of manifest.parts) {
    check(object(part) && expected.get(key(part)) === part.type, 'Ambiguous furniture part.');
    check(Number.isSafeInteger(part.count) && part.count >= 1 && part.count <= 10000 && (part.type !== 'image' || part.count === 1), 'Invalid furniture line count.');
    // RR-11: a footer part that is a native PowerPoint placeholder (dt, ftr, sldNum), unique per slide.
    // RR-72: a part drawn once on the slide master or a layout.
    check(part.on === undefined || (['master', 'layout'].includes(part.on) && part.ph === undefined), 'Invalid shared furniture part.');
    if (part.ph !== undefined) check(isNativePlaceholderType(part.ph) && part.kind === 'footer' && part.type === 'text' && part.count === 1 &&
      NATIVE_PLACEHOLDERS[part.ph].field === part.field && manifest.parts.filter(other => other.ph === part.ph).length === 1, 'Invalid native placeholder part.');
    if (part.field === 'socials') check(Array.isArray(part.socials) && part.socials.length >= 1 && part.socials.length <= 100
      && part.socials.every(line => object(line) && platformId.test(line.platform) && schemes.includes(line.scheme))
      && new Set(part.socials.map(line => line.platform)).size === part.socials.length, 'Invalid social profile lines.');
    else check(part.socials === undefined, 'Unexpected social profile lines.');
    expected.delete(key(part));
  }
  if (manifest.parts.some(part => part.field === 'socials')) check(typeof manifest.organizationId === 'string' && /^[a-zA-Z0-9_-]+$/.test(manifest.organizationId), 'Invalid organization identity.');
}

// The native fields of the lines of one tagged text part, with offsets into the text sourceLineParagraphs joins from them.
function orderedFields(ordered, paragraphs) {
  const fields = [];
  let base = 0;
  for (const item of ordered) {
    const current = paragraphs[item.index] ?? [];
    let at = base;
    for (const paragraph of current) {
      for (const field of paragraph.fields ?? []) fields.push({...field, start: at + field.start});
      at += paragraph.text.length + 1;
    }
    base += current.map(paragraph => paragraph.text).join('\n').length + item.data.separator.length;
  }
  return fields;
}

// A zone `text`: the stored template while it still draws exactly the words now on the slide (`position.draw` resolves its
// deck-wide built-ins from the document's own metadata and its slide-scoped tokens for this slide); otherwise the words as they
// stand, with each native slide-number field as `{{slide.number}}`.
function importedZoneText(text, nativeFields, template, position) {
  if (template !== undefined) {
    const drawn = position.draw(template, position);
    if (typeof drawn !== 'string') return slideNumberTemplate(text, nativeFields);
    // A section name is an XML attribute in the native list: tab, LF and CR come back as spaces (src/sections.js).
    const spaced = value => value.replace(/[\t\n\r]/g, ' ');
    if (drawn === text || (position.section !== undefined && spaced(drawn) === spaced(text))) return template;
  }
  return slideNumberTemplate(text, nativeFields);
}

// RR-72: the tagged furniture shapes of the slide's layout and master, by `on` and slot, and whether the slide shows them: a slide
// whose "Hide background graphics" is on (showMasterSp="0") shows neither; a layout with it hides the master's.
function inheritedRecords(context, entries) {
  const inherited = context.inherited?.() ?? {};
  const records = new Map(), damaged = {};
  for (const on of ['layout', 'master']) {
    const source = inherited[on];
    if (!source) continue;
    for (const [type, nodes, properties] of [['text', source.shapes, 'p:nvSpPr'], ['image', source.pictures, 'p:nvPicPr']]) {
      for (const [index, node] of nodes.entries()) {
        const container = node[properties]?.['p:nvPr']?.['p:custDataLst'];
        const result = readTags(container, source.relationships, entries);
        // A tag that cannot be read (a missing part, two identities) leaves the part's shape unknown: that is damage, not a removal.
        if (array(container?.['p:tags']).length && result.tags.length !== 1 && result.ambiguous) damaged[on] = true;
        for (const tag of result.tags) {
          let data;
          try { data = upgradeTag(decodeTextTag(tag.val), 'furniture'); } catch { damaged[on] = true; continue; }
          if (result.ambiguous || data?.v !== 1 || typeof data.slot !== 'string' || data.role !== type) { damaged[on] = true; continue; }
          const slot = `${on}|${data.slot}`;
          records.set(slot, [...(records.get(slot) ?? []), {type, index, data}]);
        }
      }
    }
  }
  const hiddenSlide = context.root?.showMasterSp === '0' || context.root?.showMasterSp === 'false';
  const hiddenLayout = inherited.layout?.root?.showMasterSp === '0' || inherited.layout?.root?.showMasterSp === 'false';
  return {sources: inherited, records, damaged, hidden: {layout: hiddenSlide, master: hiddenSlide || hiddenLayout}};
}

function readSlide(context, entries, slideIndex, slideCount, report, taggedText, section, draw, logoOwner) {
  const {root, shapes, pictures, relationships} = context;
  const candidates = {};
  const records = [];
  let invalidRecord = false;
  for (const [type, nodes, properties] of [['text', shapes, 'p:nvSpPr'], ['image', pictures, 'p:nvPicPr']]) {
    for (const [index, node] of nodes.entries()) {
      const result = readTags(node[properties]?.['p:nvPr']?.['p:custDataLst'], relationships, entries);
      if (type === 'text' && result.tags.length) taggedText.add(index);
      for (const tag of result.tags) try {
        check(!result.ambiguous, 'Multiple identities on a furniture shape.');
        records.push({type, index, data: upgradeTag(decodeTextTag(tag.val), 'furniture')});
      } catch { invalidRecord = true; }
    }
  }
  const tags = readTags(root['p:cSld']?.['p:custDataLst'], relationships, entries);
  if (!tags.tags.length && !records.length && !invalidRecord) return candidates;
  let manifest;
  try {
    check(!tags.ambiguous && tags.tags.length === 1 && !invalidRecord, 'Missing or ambiguous furniture manifest/shape tags.');
    manifest = withSharedParts(upgradeTag(decodeTextTag(tags.tags[0].val), 'furniture'));
    validateManifest(manifest);
    for (const record of records) {
      const data = record.data, part = manifest.parts[data?.part];
      check(data?.v === 1 && data.group === manifest.group && Number.isSafeInteger(data.part) && part && data.role === record.type && part.type === record.type, 'Unmatched furniture identity.');
    }
  } catch (error) { report(slideIndex, error.message); return candidates; }
  const inherited = manifest.parts.some(part => part.on) ? inheritedRecords(context, entries) : undefined;
  for (const kind of kinds) {
    const definition = manifest.definitions[kind];
    if (!definition) continue;
    try {
      const value = definition.value === 'none' ? 'none' : {};
      let removedNative = false;
      // FR-18: the text fields first, then the zones, in the schema's order.
      if (value !== 'none' && manifest.styles?.[kind]) Object.assign(value, manifest.styles[kind]);
      if (value !== 'none') for (const zone of zones) if (definition.value[zone] !== undefined) {
        value[zone] = Object.fromEntries(Object.entries(definition.value[zone]).filter(([, flag]) => flag === false));
      }
      // RR-94: pristine while every tagged text shape still has the geometry and text it was exported with (a picture is not compared).
      const candidate = {scope: definition.scope, value, text: [], pictures: [], socials: [], pristine: true, own: manifest.ownStyles?.[kind]};
      // A logo reference with no part (the organization had no logo to draw) returns as the reference.
      for (const [slot, entry] of Object.entries(manifest.images ?? {})) {
        const [slotKind, slotZone] = slot.split('.');
        if (slotKind === kind && entry.drawn === false && !definition.value?.[slotZone]?.image && value !== 'none') value[slotZone].image = entry.reference;
      }
      for (const [partIndex, part] of manifest.parts.entries()) {
        if (part.kind !== kind) continue;
        // A part on the master or a layout is read there; the slide's own shapes otherwise.
        const source = part.on ? inherited.sources[part.on] : context;
        const group = part.on ? (inherited.hidden[part.on] || !source ? [] : inherited.records.get(`${part.on}|${key(part)}`) ?? []) : records.filter(record => record.data.part === partIndex);
        const {paragraphs, relationships} = source ?? context;
        const logo = part.type === 'image' ? manifest.images?.[`${kind}.${part.zone}`] : undefined;
        // The picture of a logo reference could not be embedded at export: the reference is all there is.
        if (logo?.drawn === false && group.length === 0) { value[part.zone].image = logo.reference; continue; }
        // A native placeholder PowerPoint's Header & Footer dialog removed is a deliberate removal, not damage.
        if (part.ph !== undefined && group.length === 0) { removedNative = true; continue; }
        // So is a master or layout part the slide no longer shows (deleted there, another layout, or the slide's background graphics hidden).
        if (part.on !== undefined && group.length === 0) {
          check(inherited.hidden[part.on] || !inherited.damaged[part.on], 'Damaged furniture tags on the slide master or layout.');
          removedNative = true;
          continue;
        }
        try {
        check(group.length === part.count, 'Incomplete or duplicated furniture part.');
        if (part.type === 'image') {
          // An unchanged picture of an organization logo returns as its reference (the organization is stored with its logo, and the
          // picture still embeds the bytes export drew); an edited, replaced or foreign one is an ordinary image.
          const picture = source.pictures[group[0].index];
          if (logo && logoOwner(logo.reference) && logo.media !== undefined && logo.media === pictureKey(picture, relationships, entries)) value[part.zone].image = logo.reference;
          else {
            const current = source.readPicture(picture);
            check(current?.kind === 'image', 'Furniture image is no longer recoverable.');
            value[part.zone].image = current.payload.image;
          }
          if (!part.on) candidate.pictures.push(group[0].index);
        } else {
          const ordered = Array(part.count);
          for (const record of group) {
            const {line, count} = record.data;
            check(count === part.count && Number.isSafeInteger(line) && line >= 0 && line < part.count && !ordered[line], 'Ambiguous furniture line.');
            ordered[line] = record;
          }
          if (!groupUnchanged(ordered.map(record => ({shape: source.shapes?.[record.index] ?? {}, index: record.index, data: record.data})), paragraphs)) candidate.pristine = false;
          const text = sourceLineParagraphs(ordered, paragraphs)[0].text;
          const format = manifest.formats?.[`${kind}.${part.zone}`] ?? {};
          if (part.field === 'socials') {
            const lines = text.split('\n');
            check(lines.length === part.socials.length && lines.every(line => line.trim()), 'Current social profile lines no longer match their platforms.');
            candidate.socials.push({id: manifest.organizationId, socials: Object.fromEntries(part.socials.map((line, index) => [line.platform, line.scheme + lines[index]]))});
          }
          value[part.zone][part.field] = part.field === 'text' ? importedZoneText(text, orderedFields(ordered, paragraphs), manifest.templates?.[`${kind}.${part.zone}`], {index: slideIndex, count: slideCount, section, draw}) : part.field === 'date' ? importedDate(definition.value[part.zone].date, format, text, ordered.flatMap(record => (paragraphs[record.index] ?? []).flatMap(paragraph => paragraph.fields ?? [])), value[part.zone], part.staticDate, ordered, paragraphs, message => report(slideIndex, `${kind}.${part.zone}.date: ${message}`)) : true;
          if (!part.on) candidate.text.push(...ordered.map(record => record.index));
        }
        } catch (error) {
          // A part on the slide master or a layout is never slide content: when its record no longer reads, its current words (or
          // picture) stay the part's value, as literal text, and the damage is reported.
          candidate.pristine = false;
          if (!part.on) throw error;
          report(slideIndex, `${kind}.${part.zone}.${part.field}: ${error.message} The current ${part.type === 'image' ? 'picture' : 'words'} on the slide master or layout are kept.`);
          if (part.type === 'image') {
            const current = source.readPicture(source.pictures[group[0].index]);
            if (current?.kind === 'image') value[part.zone].image = current.payload.image;
          } else if (part.field !== 'socials') {
            const lines = [...group].sort((a, b) => (Number.isSafeInteger(a.data.line) ? a.data.line : 0) - (Number.isSafeInteger(b.data.line) ? b.data.line : 0) || a.index - b.index);
            value[part.zone][part.field] = lines.map(record => (paragraphs[record.index] ?? []).map(paragraph => paragraph.text).join('\n')).join('\n');
          }
        }
      }
      if (value !== 'none') for (const zone of zones) foldZoneDate(value[zone]);
      check(new Set(candidate.text).size === candidate.text.length && new Set(candidate.pictures).size === candidate.pictures.length, 'Repeated furniture shape identity.');
      if (removedNative) {
        // The slide no longer follows the deck's definition: it is its own override, and the other slides can still agree.
        candidate.scope = 'local';
        candidate.derived = true;
        candidate.pristine = false;
        if (value !== 'none') {
          for (const zone of zones) if (value[zone] !== undefined && !Object.keys(value[zone]).length) delete value[zone];
          // FR-18: text fields alone draw nothing: with no zone left the slide has no footer.
          if (!zones.some(zone => value[zone] !== undefined)) candidate.value = 'none';
        }
      }
      candidates[kind] = candidate;
    } catch (error) { report(slideIndex, `${kind}: ${error.message}`); }
  }
  return candidates;
}

// A current native date field wins. Full-mode static-wrap evidence can recover
// generated OPF intent without turning the existing PPTX text into a live field. A fixed
// date keeps its ISO value and pattern only when the current text round-trips.
// Otherwise the current words import as a literal date.
function importedDate(flag, format, text, nativeFields, zone, marker, ordered, paragraphs, report) {
  if (flag === true) {
    const pattern = nativeFields.length === 1 && nativeFields[0].text === text ? dateFormatOfField(nativeFields[0].type, nativeFields[0].lang) : undefined;
    if (pattern) {
      if (format.dateFormat !== undefined || pattern !== DEFAULT_DATE_FORMAT) zone.dateFormat = pattern;
      return true;
    }
    if (marker !== undefined) try {
      check(nativeFields.length === 0, 'A current native field no longer matches the static date evidence.');
      unchangedStaticDate(marker, format, ordered, paragraphs);
      if (format.dateFormat !== undefined) zone.dateFormat = format.dateFormat;
      return true;
    } catch (error) { report(`${error.message} Keep the current date as literal text.`); }
    return text;
  }
  const iso = format.dateFormat === undefined ? null : parseDate(text, format.dateFormat);
  if (iso) zone.dateFormat = format.dateFormat;
  return iso ?? text;
}

// Reconcile metadata before consuming any shapes. Global inheritance is promoted
// only when every slide has a valid definition/override and all inherited values
// agree. A missing tag must never cause another slide's furniture to reappear.
// `options.sections` are the native section names by slide index (a slide's `{{slide.section}}` is checked against them),
// `options.organizations` the stored organizations (OPF_DOCUMENT_V1) a socials part can name by id, and `options.draw(template,
// {index, count, section})` draws a stored zone text for a slide (its built-in variables resolved from the document's metadata).
export function importFurniture(contexts, entries, onDiagnostic, {sections = [], organizations = [], draw = () => undefined} = {}) {
  // A logo reference returns only while the stored organizations still give it a logo (RR-71): `organizations` carry `logo`.
  const logoOwner = reference => {
    try { return resolveLogo({organization: organizations.filter(item => item.logo !== undefined)}, {}, {reference}) !== null; } catch { return false; }
  };
  const report = (index, message) => onDiagnostic?.({code: 'invalid-furniture-provenance', path: `slides.${index}.design`, message: `${message} Ordinary import retains current native content; no old source words are restored.`});
  const taggedText = contexts.map(() => new Set());
  const candidates = contexts.map((context, index) => readSlide(context, entries, index, contexts.length, report, taggedText[index], sections[index], draw, logoOwner));
  // Social profiles belong to the organization the manifest names by id, which only the stored document metadata can supply
  // (no furniture part shows the organization's name any more); without it (or with disagreeing values) the lines stay
  // ordinary current text.
  const socials = candidates.flatMap(slide => Object.values(slide).flatMap(candidate => candidate.socials));
  const owner = socials.length ? organizations.find(item => item.id === socials[0].id) : undefined;
  if (socials.length && (!owner || socials.some(item => item.id !== owner.id || !same(item, socials[0])))) {
    for (const [index, slide] of candidates.entries()) for (const kind of kinds) if (slide[kind]?.socials.length) {
      delete slide[kind]; report(index, `${kind}: ${owner ? 'Current social profile metadata disagrees across repeated fields.' : 'Social profiles need the stored organization metadata to rebuild organization.socials.'}`);
    }
  }
  // RR-11: PowerPoint's own date, footer and slide-number placeholders that no OPF tag claims (a deck authored in
  // PowerPoint, a placeholder the Header & Footer dialog added, a tag-stripped export) are footer furniture.
  contexts.forEach((context, index) => {
    const slide = candidates[index];
    const claimed = new Set([...taggedText[index], ...Object.values(slide).flatMap(candidate => candidate.text)]);
    const fields = readNativePlaceholders(context, claimed, context.relationshipsOf, context.readPart);
    const existing = slide.footer, accepted = [];
    for (const item of fields) {
      const current = existing && existing.value !== 'none' ? existing.value[item.zone]?.[item.field] : undefined;
      if (existing) existing.pristine = false;
      if (current !== undefined && current !== false) report(index, `footer.${item.zone}.${item.field}: A native PowerPoint placeholder duplicates a furniture part already read; it stays ordinary current text.`);
      else accepted.push(item);
    }
    const occupied = new Set(accepted.filter(item => item.field === 'text').map(item => item.zone));
    for (const zone of zones) if (existing?.value && existing.value[zone]?.text !== undefined && existing.value[zone].text !== false) occupied.add(zone);
    accepted.push(...classifyNativeFooters(context, claimed, accepted, occupied, diagnostic => onDiagnostic?.({...diagnostic, path: `slides.${index}.${diagnostic.path}`})));
    if (!accepted.length) return;
    const merged = footerValue(accepted), indexes = accepted.map(item => item.index);
    if (!existing) slide.footer = {scope: 'native', value: merged, text: indexes, pictures: [], socials: []};
    else {
      if (existing.value === 'none') existing.value = {};
      for (const zone of Object.keys(merged)) existing.value[zone] = {...existing.value[zone], ...merged[zone]};
      existing.text.push(...indexes);
    }
  });
  const result = {design: {}, slides: candidates.map((slide, index) => {
    const values = Object.values(slide);
    return {design: Object.fromEntries(Object.entries(slide).map(([kind, candidate]) => [kind, candidate.value])),
      text: new Set(values.flatMap(candidate => candidate.text)), pictures: new Set(values.flatMap(candidate => candidate.pictures)), taggedText: taggedText[index]};
  })};
  // The organization the socials belong to: its stored identity, with the profiles the slides show now.
  const validSocials = candidates.flatMap(slide => Object.values(slide).flatMap(candidate => candidate.socials));
  if (owner && validSocials.length) result.organization = {id: owner.id, name: owner.name, socials: validSocials[0].socials};
  for (const kind of kinds) {
    const inherited = candidates.map(slide => slide[kind]).filter(candidate => candidate?.scope === 'global');
    if (inherited.length && candidates.every(slide => slide[kind]) && inherited.every(candidate => same(candidate.value, inherited[0].value))) {
      result.design[kind] = inherited[0].value;
      candidates.forEach((slide, index) => { if (slide[kind].scope === 'global') delete result.slides[index].design[kind]; });
    } else if (!inherited.length && candidates.every(slide => slide[kind]?.derived && same(slide[kind].value, candidates[0][kind].value))) {
      // Every slide's inherited definition lost the same native placeholder (the dialog's Apply to All): the deck's footer changed.
      result.design[kind] = candidates[0][kind].value;
      candidates.forEach((slide, index) => delete result.slides[index].design[kind]);
    }
  }
  // FR-18: a slide's own header or footer that names no zone (text fields only) comes back as written over the deck's zones; where
  // the deck's could not be restored, its text fields go over the zones the slide drew.
  candidates.forEach((slide, index) => { for (const kind of kinds) if (slide[kind]?.own !== undefined && slide[kind].scope === 'global') result.slides[index].design[kind] = result.design[kind] !== undefined ? {...slide[kind].own} : {...result.slides[index].design[kind], ...slide[kind].own}; });
  // RR-102: Insert > Header & Footer changed the footers of a deck that had one (Apply to All of a date, a slide's footer turned on,
  // one slide's text retyped) so that no deck value is left that every inheriting slide agrees on: the footer most slides now share
  // (two or more) is the deck's footer again, and every other slide keeps its own.
  const footers = candidates.map(slide => slide.footer);
  if (result.design.footer === undefined && footers.some(candidate => candidate?.scope === 'global' || candidate?.derived) &&
    footers.some(candidate => candidate && candidate.pristine !== true)) {
    const counts = new Map();
    for (const candidate of footers) if (candidate && candidate.value !== 'none') {
      const found = counts.get(canonical(candidate.value)) ?? {value: candidate.value, count: 0};
      counts.set(canonical(candidate.value), {...found, count: found.count + 1});
    }
    const best = [...counts.entries()].sort((a, b) => b[1].count - a[1].count)[0];
    if (best && best[1].count >= 2) {
      result.design.footer = best[1].value;
      footers.forEach((candidate, index) => { if (candidate && candidate.value !== 'none' && canonical(candidate.value) === best[0]) delete result.slides[index].design.footer; });
    }
  }
  // A deck with no OPF footer provenance (PowerPoint's Header & Footer dialog, another tool): the footer most slides share is the
  // deck's footer, a slide without one hides it, and any other slide keeps its own. One slide alone stays that slide's footer.
  const nativeFooters = candidates.map(slide => slide.footer);
  if (nativeFooters.some(Boolean) && nativeFooters.every(candidate => !candidate || candidate.scope === 'native')) {
    const counts = new Map();
    for (const candidate of nativeFooters) if (candidate && candidate.value !== 'none') {
      const found = counts.get(canonical(candidate.value)) ?? {value: candidate.value, count: 0};
      counts.set(canonical(candidate.value), {...found, count: found.count + 1});
    }
    const best = [...counts.entries()].sort((a, b) => b[1].count - a[1].count)[0];
    if (best && (best[1].count >= 2 || contexts.length === 1)) {
      result.design.footer = best[1].value;
      nativeFooters.forEach((candidate, index) => {
        if (!candidate) result.slides[index].design.footer = 'none';
        else if (canonical(candidate.value) === best[0]) delete result.slides[index].design.footer;
      });
    }
  }
  candidates.forEach((slide, index) => { if (Object.values(slide).some(candidate => candidate.pristine !== true)) onDiagnostic?.({code: 'furniture-import-reflow', path: `slides.${index}.design`, message: 'Complete furniture roles retain current text, source line boundaries, image content and unambiguous metadata. Native formatting, positioning, crop and other presentation metadata are not reconstructed; review the reflowed furniture.'}); });
  return result;
}
