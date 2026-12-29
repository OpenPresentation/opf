import {XMLParser} from './xml.js';
import {readNativeBackground, readBackgroundColor, colorTransforms, nativeTileScale, nativeTileAlignment} from './background.js';
import {rasterMetadata} from './image-geometry.js';

const orderedParser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', preserveOrder: true, parseAttributeValue: false, parseTagValue: false, trimValues: false});
const defaultMapping = {bg1:'lt1',tx1:'dk1',bg2:'lt2',tx2:'dk2'};
const children = (nodes, name) => nodes?.find(node => Object.hasOwn(node, name))?.[name];
// I7: an a:path's drawing commands in document order, [name, node] pairs (the object form groups them by element name).
export const pathCommands = Symbol('pathCommands');
const orderedChildren = value => (value ?? []).flatMap(item => Object.keys(item)
  .filter(key => key !== ':@' && key !== '#text')
  .map(key => [key, {...(item[':@'] ?? {}), ...drawingObject(item[key])}]));
export function drawingObject(nodes) {
  const result = Object.create(null);
  for (const node of nodes ?? []) for (const [name, value] of Object.entries(node)) {
    if (name === ':@' || name === '#text') continue;
    const child = {...(node[':@'] ?? {}), ...drawingObject(value)};
    if (['a:srgbClr', 'a:sysClr', 'a:schemeClr'].includes(name)) child[colorTransforms] = orderedChildren(value);
    else if (name === 'a:path') child[pathCommands] = orderedChildren(value);
    if (Array.isArray(result[name])) result[name].push(child);
    else if (Object.hasOwn(result, name)) result[name] = [result[name], child];
    else result[name] = child;
  }
  return result;
}

// Cache by archive entry identity. Weak keys release parsed themes when the
// input archive is collected and avoid reparsing a shared master for every slide.
const parsedParts = new WeakMap();
function parsed(bytes, parse) {
  if (!bytes) return undefined;
  if (!parsedParts.has(bytes)) {
    const tree = parse();
    parsedParts.set(bytes, {tree, value: drawingObject(tree)});
  }
  return parsedParts.get(bytes);
}

// Resolve only relationships inside the input archive; never fetch theme URLs.
export function readSlideTheme(slidePath, {part, relationships, bytes}) {
  const parsedPart = path => parsed(bytes(path), () => part(path, orderedParser));
  const value = path => parsedPart(path)?.value;
  const related = (path, type) => [...relationships(path).values()].find(rel => rel.type.endsWith('/' + type) && bytes(rel.path))?.path;
  const layoutPath = related(slidePath, 'slideLayout');
  const masterPath = layoutPath && related(layoutPath, 'slideMaster');
  const chain = [[slidePath, 'p:sld'], [layoutPath, 'p:sldLayout'], [masterPath, 'p:sldMaster']]
    .filter(([path]) => path).map(([path, root]) => ({path, root:value(path)?.[root]}));
  const master = chain.find(item => item.root?.['p:clrMap'])?.root;
  const masterMapping = {...defaultMapping, ...master?.['p:clrMap']};
  let mapping = masterMapping;
  for (const {root} of [...chain].reverse()) {
    const override = root?.['p:clrMapOvr'];
    if (override?.['a:overrideClrMapping']) mapping = {...defaultMapping, ...override['a:overrideClrMapping']};
    // <a:masterClrMapping/> states no colors of its own: a slide of a layout with other colors (a dark title layout) keeps the layout's, as PowerPoint draws it.
  }
  let colors, fonts, format, formatPath;
  for (const {path} of [...chain].reverse()) {
    for (const type of ['theme', 'themeOverride']) {
      const themePath = related(path, type);
      if (!themePath) continue;
      const doc = value(themePath);
      const elements = type === 'theme' ? doc?.['a:theme']?.['a:themeElements'] : doc?.['a:themeOverride'];
      if (elements?.['a:clrScheme']) colors = elements['a:clrScheme'];
      if (elements?.['a:fontScheme']) fonts = elements['a:fontScheme'];
      if (elements?.['a:fmtScheme']) {format = elements['a:fmtScheme'];formatPath = themePath;}
    }
  }
  return {chain, colors, mapping, masterMapping, fonts, format, formatPath, parsedPart};
}

export function importBackground(slidePath, dimensions, archive, report, deckColors) {
  const {chain, colors, mapping, format, formatPath, parsedPart} = readSlideTheme(slidePath, archive);
  const owner = chain.find(item => item.root?.['p:cSld']?.['p:bg'] !== undefined);
  const background = owner?.root['p:cSld']['p:bg'];
  if (!background) return undefined;
  const unsupported = () => {
    report({code:'unsupported-background-fill',message:'The native background style reference or its theme color could not be resolved from this PPTX archive.'});
    return undefined;
  };
  // Picture relationships belong to the part that holds the fill.
  const context = {colors, mapping, deckColors, image: fill => readImageBackground(fill, owner.path, archive, dimensions, report, {colors, mapping})};
  if (background['p:bgPr']) return readNativeBackground(background['p:bgPr'], dimensions, report, context);
  const reference = background['p:bgRef'];
  if (!/^\d+$/.test(reference?.idx ?? '')) return unsupported();
  const index = Number(reference?.idx);
  if (!Number.isInteger(index) || index < 0) return unsupported();
  if (index === 0 || index === 1000) return {type:'solid',color:'#FFFFFF',opacity:0};
  if (!format || !formatPath) return unsupported();
  // Fill lists can interleave solid, gradient and image fills. Preserve XML
  // child order when indexing them; the normal object parser groups tag names.
  const tree = parsedPart(formatPath).tree;
  const theme = children(tree, 'a:theme');
  const elements = theme ? children(theme, 'a:themeElements') : children(tree, 'a:themeOverride');
  const fmt = children(elements, 'a:fmtScheme');
  const styles = children(fmt, index < 1000 ? 'a:fillStyleLst' : 'a:bgFillStyleLst')?.filter(node => Object.keys(node).some(k => k !== '#text' && k !== ':@'));
  const style = styles?.[index < 1000 ? index - 1 : index - 1001];
  if (!style) return unsupported();
  // The first style of an Office theme is the referenced color itself, as PowerPoint writes a background style: that is read as the solid fill of
  // the same color, so a plain bg1 is the variant's own background here too.
  const plain = drawingObject([style])['a:solidFill']?.['a:schemeClr'];
  if (plain?.val === 'phClr' && Object.keys(plain).every(key => key === 'val')) return readNativeBackground({'a:solidFill': Object.fromEntries(Object.entries(reference).filter(([key]) => key.startsWith('a:')))}, dimensions, report, context);
  context.placeholder = readBackgroundColor(reference, context);
  context.image = fill => readImageBackground(fill, formatPath, archive, dimensions, report, {colors, mapping});
  return readNativeBackground(drawingObject([style]), dimensions, report, context);
}

const imageEffects = new Set(['r:embed', 'r:link', 'cstate', 'a:alphaModFix', 'a:grayscl', 'a:duotone', 'a:lum', 'a:extLst']);
const inset = (rect, key) => Number(rect?.[key] ?? 0) / 100000;
const near = (a, b) => Math.abs(a - b) <= .005;
const focusValue = value => Math.round(Math.max(0, Math.min(1, value)) * 10000) / 10000;

// Import an embedded raster picture fill as an OPF image background ({type: 'image', src, fit, focus, opacity}), the
// inverse of nativeImageBackgroundFill (FA-23): an intrinsic-size top-left tile is `tile`; a crop that keeps the slide's
// aspect is `cover`, with the focus point the crop centers (a crop pinned to an edge cannot say how far past the edge
// the focus was, so it reads as the edge-most focus that gives the same crop); centered fill-rectangle insets that keep
// the picture's aspect are `contain`; an uncropped fill of another aspect is `stretch`. Any other geometry or picture
// effect is imported as the closest fit and reported.
function readImageBackground(fill, partPath, {relationships, bytes}, dimensions, report, context = {}) {
  const blip = fill['a:blip'] ?? {};
  const relationship = blip['r:embed'] && relationships(partPath).get(blip['r:embed']);
  const data = relationship && relationship.targetMode !== 'External' ? bytes(relationship.path) : undefined;
  const metadata = data && rasterMetadata(data);
  if (!metadata) {
    report({code: 'unsupported-background-image', message: 'The native background picture is linked, missing, or not an embedded PNG, JPEG, GIF or WebP raster; its background was not imported.'});
    return undefined;
  }
  const approximate = reason => report({code: 'approximate-background-image', message: `The native background picture ${reason}; it was imported as the closest OPF image background.`});
  const lum = blip['a:lum'];
  if (Object.keys(blip).some(key => !imageEffects.has(key)) || (lum && Object.keys(lum).length)) approximate('uses picture effects outside OPF opacity and recolor');
  // a:grayscl and an a:duotone of two literal colors are the OPF recolor (FA-22 draft 3).
  let recolor;
  if (blip['a:grayscl'] !== undefined) recolor = 'grayscale';
  const duotone = blip['a:duotone'], literal = node => /^[\da-f]{6}$/i.test(node?.val ?? '') && Object.keys(node).every(key => key === 'val' || typeof key === 'symbol') ? `#${node.val.toUpperCase()}` : undefined;
  if (duotone) {
    // RR-96: the two colors are literals or scheme colors (the export writes the scheme-derived ones as schemeClr); a scheme color reads as the color it stands for.
    const kind = ['a:srgbClr', 'a:schemeClr'].find(name => Array.isArray(duotone[name]) && duotone[name].length === 2);
    const colors = kind ? duotone[kind] : [];
    const read = node => { if (kind === 'a:srgbClr') return literal(node); const resolved = readBackgroundColor({[kind]: node}, context); return resolved && resolved.alpha === 1 ? resolved.hex : undefined; };
    const [dark, light] = colors.map(read);
    if (colors.length === 2 && dark && light && Object.keys(duotone).every(key => key === kind || typeof key === 'symbol')) recolor = {dark, light};
    else approximate('uses a duotone recolor that is not two literal colors');
  }
  if (recolor && blip['a:grayscl'] !== undefined && duotone) approximate('uses both a grayscale and a duotone recolor');
  const amount = blip['a:alphaModFix'] ? Number(blip['a:alphaModFix'].amt ?? 100000) / 100000 : 1;
  const opacity = Number.isFinite(amount) ? Math.max(0, Math.min(1, amount)) : 1;
  let fit = 'cover', focus;
  if (fill['a:tile']) {
    fit = 'tile';
    const tile = fill['a:tile'], crop = fill['a:srcRect'];
    const expected = nativeTileScale(metadata);
    const value = (raw, fallback) => raw === undefined ? fallback : Number(raw);
    const scaled = (raw, target) => Math.abs(value(raw, 100000) - target) <= Math.max(2, target * .005);
    const matches = scaled(tile.sx, expected.sx) && scaled(tile.sy, expected.sy)
      && Object.entries(nativeTileAlignment).every(([key, native]) => String(tile[key] ?? native) === native)
      && ['l', 't', 'r', 'b'].every(key => near(inset(crop, key), 0));
    if (!matches) approximate('tiles with a scale, offset, alignment, flip or crop that the OPF tile fit (intrinsic size from the top-left corner) does not express');
  } else {
    const crop = fill['a:srcRect'], box = fill['a:stretch']?.['a:fillRect'];
    const [l, t, r, b] = ['l', 't', 'r', 'b'].map(key => inset(crop, key));
    const [fl, ft, fr, fb] = ['l', 't', 'r', 'b'].map(key => inset(box, key));
    const source = metadata.width * (1 - l - r) / (metadata.height * (1 - t - b));
    const target = dimensions.width * (1 - fl - fr) / (dimensions.height * (1 - ft - fb));
    const aspect = Number.isFinite(source) && Number.isFinite(target) && source > 0 && target > 0 && Math.abs(source / target - 1) <= .005;
    const noCrop = [l, t, r, b].every(value => near(value, 0)), noInset = [fl, ft, fr, fb].every(value => near(value, 0));
    if (noCrop && noInset && !aspect) fit = 'stretch';
    else if (aspect && noInset && Math.min(l, t, r, b) >= -.00002) {
      fit = 'cover';
      // fitImage centers the focus point: visible share v = 1 - l - r, focus x = l + v / 2.
      const x = focusValue(l + (1 - l - r) / 2), y = focusValue(t + (1 - t - b) / 2);
      if (!near(x, .5) || !near(y, .5)) focus = {x, y};
    } else if (aspect && noCrop && near(fl, fr) && near(ft, fb) && Math.min(fl, ft) >= 0) fit = 'contain';
    else approximate('is cropped with padding, distorted or offset');
  }
  const binary = typeof Buffer !== 'undefined' ? Buffer.from(data).toString('base64') : btoa(Array.from(data, byte => String.fromCharCode(byte)).join(''));
  return {type: 'image', src: `data:${metadata.mediaType};base64,${binary}`, ...(fit === 'cover' ? {} : {fit}), ...(focus ? {focus} : {}), ...(opacity === 1 ? {} : {opacity}), ...(recolor ? {recolor} : {})};
}
