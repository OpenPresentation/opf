// FR-26: the drawings of a slide layout and its slide master (bars, lines, logos, pictures, fixed texts) as `design.decoration`.
//
// PowerPoint draws them behind the content of every slide that uses the layout; showMasterSp="0" on the slide or the layout leaves out the
// levels above it. Placeholders and header and footer furniture are read elsewhere. Each part is read once for all the slides that show it in
// the same colors, and where most slides show the same drawings, the deck states them (settleDecoration).
import {isDrawingShape} from './background-drawing.js';
import {INHERITED} from './body-text-import.js';
import {overlayEntry} from './floating-text.js';
import {drawsLook, placement, readConnector, readDrawnShapes, readShape, shapeText} from './shape-import.js';
import {settleShape} from './shape-restore.js';

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const enc = new TextEncoder(), dec = new TextDecoder();
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const array = value => value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];
const off = value => value === '0' || value === 'false' || value === false;
const attribute = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const round = (value, digits = 6) => Math.round(value * 10 ** digits) / 10 ** digits;

/** A name this export gives a decoration shape: on the master or a layout, or on a slide whose background picture would cover those. */
export const decorationName = name => /^(?:OPF decoration \d+|OPF shape slides\.\d+\.design\.decoration\.\d+)$/.test(String(name));

/**
 * A layout or master read as a slide: its drawings under a slide's root with the slide's color map, and its own relationships with one to a
 * layout, so that every reader of a slide's shapes, pictures, colors and text reads them too. `{path, entries}`.
 */
function asSlide(part, colorMap, entries, relationshipsPath) {
  const xml = dec.decode(entries[part.path]), folder = part.path.replace(/[^/]+$/, ''), path = `${folder}opfDrawing.xml`;
  const [open] = /<p:(?:sldLayout|sldMaster|sld)\b[^>]*>/.exec(xml), tree = /<p:cSld\b[\s\S]*<\/p:cSld>/.exec(xml)[0];
  const slide = `${open.replace(/<p:\w+/, '<p:sld').replace(/\s(?:showMasterSp|showMasterPhAnim|type|preserve|userDrawn|matchingName)="[^"]*"/g, '')}${tree}${colorMap}</p:sld>`;
  const own = entries[relationshipsPath(part.path)], relationships = own ? dec.decode(own) : `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
  const joined = relationships.replace(/<Relationships\b([^>]*?)\/>/, '<Relationships$1></Relationships>')
    .replace(/<Relationship\b[^>]*\/slideLayout"[^>]*\/>/g, '')
    .replace('</Relationships>', `<Relationship Id="opfLayout" Type="${REL}/slideLayout" Target="/${attribute(part.layout)}"/></Relationships>`);
  return {path, entries: {...entries, [path]: enc.encode(slide), [relationshipsPath(path)]: enc.encode(joined)}};
}

/** The text of a drawing, every run with the size and the color it is drawn in, and the edge it stands on. */
function drawnText(paragraphs, {same, bodyFont}) {
  const aligns = [], sized = paragraphs?.map(paragraph => ({...paragraph, algn: undefined, nativeFontScale: undefined, richText: array(paragraph.richText ?? paragraph.text).map(run => {
    if (!object(run)) return run;
    const {[INHERITED]: inherited, _opfScheme, ...own} = run, {fontSize, color} = inherited?.style ?? {};
    // A theme color by its name.
    if (_opfScheme !== undefined && same(_opfScheme, own.color)) own.color = _opfScheme;
    if (inherited && run.text.trim()) aligns.push(inherited.align);
    if (own.fontFamily !== undefined && own.fontFamily === bodyFont) delete own.fontFamily;
    return {...(fontSize !== undefined ? {fontSize} : {}), ...(color !== undefined && !same(color, 'text') ? {color} : {}), ...own};
  })}));
  return {text: shapeText(sized, undefined, ['fontSize', 'fontFamily']), align: aligns[0] ?? 'start'};
}

/**
 * The decoration entries of one part. `context`: entries, slide size in EMU and px, rtl, colorMap, `readers` (the package's slide readers) and
 * report; `take(name)` whether a drawing of that name is read.
 */
function readPart(part, context) {
  const {readers, size, rtl, report, slideIndex, take} = context, {path, entries} = asSlide(part, context.colorMap, context.entries, readers.relationshipsPath);
  const relationships = readers.relationships(entries, path), theme = readers.theme(entries, path), resolve = readers.colors(theme);
  const same = (a, b) => { const x = resolve(a), y = resolve(b); return x !== undefined && x === y; };
  const width = size.width * 9525, height = size.height * 9525, scale = Math.min(size.width, size.height) / 720, where = `slides.${slideIndex}.design.decoration`;
  const shapeContext = {width, height, scale, rtl, mapping: theme.mapping, format: theme.format, relationships, slideIndex};
  const drop = (code, name, message) => report({code, path: where, shape: name, message: `The ${part.kind} drawing ${JSON.stringify(name)} ${message}`});
  const found = readers.pictures(entries, path), pictures = new Map(found.map(picture => [Number(picture['p:nvPicPr']?.['p:cNvPr']?.id), picture]));
  const treated = readers.treatments(entries, found, relationships);
  let boxes, body;
  // The outline a picture is cut to: a preset or a custom one.
  const maskOf = drawn => {
    const {shape, adjust, path: outline} = readShape(drawn, shapeContext).fields;
    return outline ? {path: outline} : shape && shape !== 'rect' ? {shape, ...(adjust ? {adjust} : {})} : {};
  };
  const pictureOf = (picture, drawn, name) => {
    const read = readers.picture(entries, picture, path, relationships, diagnostic => { if (diagnostic.code !== 'unsupported-image-crop' || !treated.has(picture)) report({...diagnostic, path: where}); });
    if (!read?.payload || read.placeholder) { drop('shape-not-imported', name, 'has a picture OPF cannot show; it was not imported.'); return undefined; }
    const {alt: _alt, title: _title, ...image} = read.payload.image, treatment = treated.get(picture);
    if (treatment) return {...placement(drawn.frame, shapeContext), image: treatment.src !== undefined ? {...image, src: treatment.src} : image, ...treatment.fields};
    const alpha = Number(array(picture['p:blipFill']?.['a:blip']?.['a:alphaModFix'])[0]?.amt ?? 100000) / 100000;
    return {...placement(drawn.frame, shapeContext), image, ...(read.nativeStretch ? {fit: 'stretch'} : {}), ...(alpha < 1 ? {opacity: round(alpha, 3)} : {})};
  };
  return readDrawnShapes(dec.decode(entries[path])).flatMap(drawn => {
    if (drawn.tag === 'p:graphicFrame') { drop('shape-not-imported', 'table or chart', 'is a table or a chart, which OPF draws on slides only; it was not imported.'); return []; }
    if (!drawn.frame) return [];
    if (drawn.tag === 'p:pic') {
      const picture = pictures.get(drawn.nativeId), nv = picture?.['p:nvPicPr'], name = String(nv?.['p:cNvPr']?.name ?? 'picture');
      if (!picture || nv?.['p:nvPr']?.['p:ph'] !== undefined || !take(name)) return [];
      const entry = pictureOf(picture, drawn, name), turn = round(((drawn.frame.rot / 60000) % 360 + 360) % 360, 3);
      if (entry && turn) drop('shape-property-dropped', name, 'is turned, which an OPF picture is not; it is shown upright.');
      return entry ? [treated.has(picture) ? entry : {...entry, ...maskOf(drawn)}] : [];
    }
    const nv = drawn.props['p:nvSpPr'] ?? drawn.props['p:nvCxnSpPr'] ?? {}, name = String(nv['p:cNvPr']?.name ?? 'shape');
    if (nv['p:nvPr']?.['p:ph'] !== undefined || !take(name)) return [];
    const spPr = drawn.props['p:spPr'] ?? {}, look = drawsLook(drawn.props);
    if (drawn.tag === 'p:sp' && object(spPr['a:blipFill'])) {
      // A shape filled with a picture is that picture, in the shape's outline.
      const entry = pictureOf({'p:nvPicPr': {'p:cNvPr': nv['p:cNvPr']}, 'p:blipFill': spPr['a:blipFill'], 'p:spPr': spPr}, drawn, name);
      if (!entry) return [];
      return [{...entry, ...maskOf(drawn)}];
    }
    // A slide number or date in a plain text box says something else on every slide.
    const field = /"a:fld"/.test(JSON.stringify(drawn.props['p:txBody'] ?? {}));
    if (field) drop('shape-property-dropped', name, 'has a field (a slide number or a date) that is no placeholder; its text was not imported.');
    body ??= readers.body(entries, path, relationships);
    const paragraphs = drawn.tag === 'p:sp' && !field ? body(drawn.index, {shapeLink: false, formatting: true}) : undefined;
    const words = paragraphs?.some(paragraph => paragraph.text?.trim() || array(paragraph.richText).some(run => (run?.text ?? run ?? '').trim()));
    if (!look.visible && !words) return [];
    const {text, align} = words ? drawnText(paragraphs, {same, bodyFont: readers.bodyFont(theme)}) : {};
    const box = words && !look.visible ? (boxes ??= readers.boxes(entries, path)).get(`sp:${drawn.index}`) : undefined;
    const {fields, dropped} = drawn.tag === 'p:sp' ? readShape(drawn, shapeContext) : readConnector(drawn, shapeContext).shape;
    for (const property of dropped) if (!['locks', 'custom data', 'autofit', 'text wrapping'].includes(property)) drop('shape-property-dropped', name, `has ${property}, which OPF does not represent; it was dropped.`);
    const {alt: _alt, decorative: _decorative, ...own} = fields;
    const entry = box ? overlayEntry({text, align}, box, {size, scale, rtl, back: false})
      : {...placement(drawn.frame, shapeContext), ...own, ...(text !== undefined ? {text, ...(align !== 'center' ? {align} : {})} : {})};
    settleShape(entry, resolve);
    return [entry];
  });
}

/** `read(slideIndex, slide)`: the decoration a slide shows, `[]` when it shows none. `slide`: its root, the paths of its layout and master, rtl, and
 * `ownOnly` to read only what this export wrote. */
export function decorationReader({entries, size, readers, report}) {
  // A program that saved an exported file without its tags leaves the furniture as plain drawings.
  const memo = new Map(), tagged = Object.keys(entries).some(path => path.startsWith('ppt/tags/'));
  return (slideIndex, {root, layout, master, rtl, ownOnly}) => {
    if (!layout) return [];
    const slidePath = readers.slidePath(slideIndex), slideXml = dec.decode(entries[slidePath]), ownSlide = {path: slidePath, layout, kind: 'slide'};
    const parts = slideXml.includes('.design.decoration.') ? [ownSlide] : off(root.showMasterSp) ? [] : [...(master && !off(readers.root(layout)?.showMasterSp) ? [{path: master, layout, kind: 'slide master'}] : []), {path: layout, layout, kind: 'slide layout'}];
    const colorMap = /<p:clrMapOvr>[\s\S]*?<\/p:clrMapOvr>/.exec(slideXml)?.[0];
    return parts.flatMap(part => {
      // A slide that states no colors of its own has its layout's.
      const own = part !== ownSlide && colorMap && !/<a:masterClrMapping\s*\/>/.test(colorMap) ? colorMap : '';
      const key = JSON.stringify([part.path, own, rtl, ownOnly]);
      if (!memo.has(key)) memo.set(key, readPart(part, {entries, size, readers, report, rtl, slideIndex, colorMap: own,
        take: name => decorationName(name) || part !== ownSlide && !ownOnly && !(tagged && (/^OPF furniture /.test(name) || isDrawingShape(name)))}));
      return structuredClone(memo.get(key));
    });
  };
}

/**
 * Write each slide's decoration (`lists[i]`): once on the deck where at least half of the slides show the same, on the slide where it differs,
 * and nowhere it is what the slide's layout record or theme gives already (`inherited(i)`). A picture stated more than once is an asset.
 */
export function settleDecoration(imported, lists, inherited) {
  const keys = lists.map(list => JSON.stringify(list)), counts = new Map();
  for (const key of keys) if (key !== '[]') counts.set(key, (counts.get(key) ?? 0) + 1);
  if (!counts.size) return;
  const [common, count] = [...counts].reduce((best, item) => item[1] > best[1] ? item : best);
  const stated = [], put = (owner, list) => { const own = structuredClone(list); owner.design = {...owner.design, decoration: own}; stated.push(own); };
  if (count * 2 >= lists.length && !lists.every((_, index) => JSON.stringify(inherited(index)) === keys[index])) put(imported, JSON.parse(common));
  imported.slides.forEach((slide, index) => { if (JSON.stringify(inherited(index)) !== keys[index]) put(slide, lists[index]); });
  const uses = new Map();
  for (const entry of stated.flat()) if (entry.image?.src?.startsWith('data:')) uses.set(entry.image.src, [...(uses.get(entry.image.src) ?? []), entry]);
  let number = 0;
  for (const [src, entries] of uses) {
    if (entries.length < 2) continue;
    let id = Object.entries(imported.assets ?? {}).find(([, asset]) => (asset?.src ?? asset) === src)?.[0];
    if (id === undefined) {
      do id = `decoration-${++number}`; while (Object.hasOwn(imported.assets ?? {}, id));
      imported.assets = {...imported.assets, [id]: {src}};
    }
    for (const entry of entries) entry.image = {...entry.image, src: `asset:${id}`};
  }
}
