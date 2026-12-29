import {XMLParser} from './xml.js';
import {normalizeCrop, withoutSvgBlip} from './svg-image.js';
import {attachTextTags, decodeTextTag} from './code-provenance.js';
import {currentTags, upgradeTag} from './legacy-tags.js';
import {BLOCK_SIZE_KEY} from '@openpresentation/opf/composition';
import {geometryXml} from './shape-blocks.js';
import {writeFrameAlt} from './frame-alt.js';

// FA-23 (OPF 0.15): image blocks and image backgrounds as native pictures.
//
// Every image block (core ComposedItem.image) exports as one native picture at core's frame. Its fit and focus are an
// a:srcRect; its treatments keep the DrawingML mapping 0.14's slide image used: the mask is a:prstGeom with core's guide
// values, the stroke an a:ln with every stroke property (SH-02, src/shape-blocks.js lineXml), and the recolor and opacity a:grayscl or
// a:duotone then a:alphaModFix on the blip. An overlay is one native shape directly above its picture.
//
// An image background (core SlideComposition.backgroundImage) with alt text is a full-slide picture at the back of the
// slide (screen readers read its descr); without alt it is the native slide background fill (src/background.js), and its
// overlay is the first shape of the slide.
//
// OPF_IMAGE_V1 binds a picture to the image block's (or background's) own authored fields and the exact native geometry it
// was written with, so an unchanged picture imports back with its treatments and placement while an edited one stays an
// ordinary picture. OPF_IMAGE_OVERLAY_V1 does the same for an overlay shape: an edited overlay drops only the overlay.
export const IMAGE_TAG = 'OPF_IMAGE_V1', IMAGE_OVERLAY_TAG = 'OPF_IMAGE_OVERLAY_V1';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const EMUS_PER_INCH = 914400;
const parser = new XMLParser({ignoreAttributes:false, attributeNamePrefix:'', parseTagValue:false, trimValues:false});
const decoder = new TextDecoder('utf-8', {fatal:true}), encoder = new TextEncoder();
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
// Whitespace-only text between elements is not identity: the package writer indents, PowerPoint drops it on save.
export const canonical = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().filter(key => !(key === '#text' && typeof item[key] === 'string' && !item[key].trim())).map(key => [key, item[key]])) : item);

/** An image block's own fields (everything but its type, asset, id, caption and extensions). FR-21's size is one: an unchanged picture reads back with it. */
export const IMAGE_TREATMENT_KEYS = Object.freeze(['fit', 'focus', 'shape', 'adjust', 'stroke', 'opacity', 'recolor', 'overlay', 'aspectRatio', 'placement', 'portrait', BLOCK_SIZE_KEY]);
/** What an overlay picture (`image` in a slide's `shapes`) states beside its image, id, layer and anchor, which the overlay record keeps. */
export const OVERLAY_PICTURE_KEYS = Object.freeze(['x', 'y', 'width', 'height', 'shape', 'adjust', 'path', 'fit', 'focus', 'recolor', 'opacity', 'stroke', 'alt', 'decorative', 'hidden', 'extensions']);
/** An image background's own fields besides its source. */
export const BACKGROUND_IMAGE_KEYS = Object.freeze(['alt', 'fit', 'focus', 'opacity', 'recolor', 'overlay']);

/**
 * RR-94: the authored `src` an image block records so a re-import can give it back instead of a data: URI: an http(s) URL, as
 * authored. I4 (decks study): a relative path is not recorded, and one an earlier export recorded is not given back, because it
 * resolves only beside the source deck; a picture authored from a path imports as its embedded bytes, as a picture PowerPoint
 * created does. Anything else (a data: URI, an `asset:` reference, a file: URL, an absolute path) is not recorded either.
 */
export function recordableImageSource(value) {
  const src = typeof value === 'string' ? value : object(value) && typeof value.src === 'string' ? value.src : undefined;
  if (src === undefined || src.length === 0 || src.length > 2048 || /[\u0000-\u001f\u007f]/.test(src)) return undefined;
  return /^https?:\/\/[^/\s]+/i.test(src) ? src : undefined;
}

export const imageName = number => `OPF image ${number}`;
export const imageOverlayName = pictureName => `${pictureName} overlay`;
export const backgroundImageName = slide => `OPF background ${slide}`;
export const backgroundOverlayName = slide => `OPF background overlay ${slide}`;

// The four connection sites of a picture's frame (top, left, bottom, right), as core attaches a connector to a picture: an outline of its
// own has none in the file unless it states them, and a connector names a site by its index.
const frameSites = ({width, height}) => [{x: width / 2, y: 0, angle: 270}, {x: 0, y: height / 2, angle: 180}, {x: width / 2, y: height, angle: 90}, {x: width, y: height / 2, angle: 0}];

// DrawingML for the shared treatment: preset geometry (core guide values), a centered solid line, and blip
// recolor/alpha effects applied in that order.
// E7: a mask no preset draws (core's `custom`, a bled rounded picture squared at the slide's edge) is a:custGeom of its outline in `frame`
// (slide pixels), which PowerPoint scales to the picture's frame.
// A picture cut along its block's edge (core shape.line) is filled along the cut outline and lined along what is left of its own.
const presetXml = (shape, frame) => shape?.preset === 'custom' && frame ? geometryXml({box: frame, ...(shape.line === undefined ? {sites: frameSites(frame)} : {}), paths: shape.line === undefined ? [{d: shape.path, fill: 'norm', stroke: true}] : [{d: shape.path, fill: 'norm', stroke: false}, ...(shape.line ? [{d: shape.line, fill: 'none', stroke: true}] : [])]}) : `<a:prstGeom prst="${shape?.preset ?? 'rect'}"><a:avLst>${Object.entries(shape?.adjust ?? {}).map(([name, value]) => `<a:gd name="${name}" fmla="val ${value}"/>`).join('')}</a:avLst></a:prstGeom>`;
const colorXml = ({hex, alpha}, extraAlpha = 1) => {
  const value = Math.round(alpha * extraAlpha * 100000);
  return `<a:srgbClr val="${hex}">${value < 100000 ? `<a:alpha val="${value}"/>` : ''}</a:srgbClr>`;
};
/**
 * The frame (inches) and crop of a picture cut along its block's edge (core shape.line): the part of core's frame the cut outline spans.
 * PowerPoint stretches a picture over the bounds of its outline, not over its frame, so a frame larger than the outline squeezes it.
 */
function cutFrame(frame, box, shape) {
  if (shape?.line === undefined || frame.rotation || frame.flipH || frame.flipV || /A/i.test(shape.path)) return frame;
  const values = (shape.path.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(value => Number(value) / 96);
  if (values.length < 6) return frame;
  const span = (axis, start, size) => {
    const points = values.filter((_, index) => index % 2 === axis), from = Math.max(start, Math.min(...points)), to = Math.min(start + size, Math.max(...points));
    return to > from ? [from, to] : [start, start + size];
  };
  const [left, right] = span(0, box.x, box.w), [top, bottom] = span(1, box.y, box.h), crop = frame.crop ?? {l: 0, t: 0, r: 0, b: 0};
  const across = 100000 - crop.l - crop.r, down = 100000 - crop.t - crop.b;
  return {...frame, x: left, y: top, w: right - left, h: bottom - top, crop: {
    l: Math.round(crop.l + across * (left - box.x) / box.w), t: Math.round(crop.t + down * (top - box.y) / box.h),
    r: Math.round(crop.r + across * (box.x + box.w - right) / box.w), b: Math.round(crop.b + down * (box.y + box.h - bottom) / box.h)}};
}
const CUT_PICTURE = 'OPF shape ';
/**
 * A picture cut along its block's edge that has a line, as a shape filled with the picture: PowerPoint draws the open line of a p:pic twice as
 * wide and past the cut, and that of a shape as it is. The last step of the export; `picturesFromCutShapes` is its reverse, the import's first.
 */
export const cutPicturesAsShapes = xml => !xml.includes('fill="none"') ? xml : xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, picture => {
  const name = /<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(picture)?.[1], blip = /<p:blipFill\b[^>]*>([\s\S]*?)<\/p:blipFill>/.exec(picture);
  if (!name?.startsWith(CUT_PICTURE) || !blip || !/<a:path\b[^>]*\bfill="none"[\s\S]*?<\/a:custGeom>\s*<a:ln\b/.test(picture)) return picture;
  return picture.replace(blip[0], '').replace('</a:custGeom>', () => `</a:custGeom><a:blipFill>${blip[1]}</a:blipFill>`)
    .replace(/<p:cNvPicPr\b[^>]*\/>|<p:cNvPicPr\b[\s\S]*?<\/p:cNvPicPr>/, '<p:cNvSpPr><a:spLocks noChangeAspect="1"/></p:cNvSpPr>')
    .replace(/(<\/?)p:nvPicPr>/g, '$1p:nvSpPr>').replace(/(<\/?)p:pic>/g, '$1p:sp>');
});
/** The reverse of `cutPicturesAsShapes`; a shape someone wrote text on stays a shape. */
export const picturesFromCutShapes = xml => !xml.includes('</a:custGeom><a:blipFill') ? xml : xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
  const name = /<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(shape)?.[1], blip = /<\/a:custGeom><a:blipFill\b[^>]*>([\s\S]*?)<\/a:blipFill>/.exec(shape);
  if (!name?.startsWith(CUT_PICTURE) || !blip || /<a:t>[^<]/.test(shape)) return shape;
  return shape.replace(blip[0], '</a:custGeom>').replace(/<p:txBody>[\s\S]*?<\/p:txBody>/, '').replace('</p:nvSpPr>', () => `</p:nvSpPr><p:blipFill>${blip[1]}</p:blipFill>`)
    .replace(/<p:cNvSpPr\b[^>]*\/>|<p:cNvSpPr\b[\s\S]*?<\/p:cNvSpPr>/, '<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>')
    .replace(/(<\/?)p:nvSpPr>/g, '$1p:nvPicPr>').replace(/(<\/?)p:sp>/g, '$1p:pic>');
});
function blipEffects(effects) {
  let xml = '';
  if (effects?.recolor?.type === 'grayscale') xml += '<a:grayscl/>';
  if (effects?.recolor?.type === 'duotone') xml += `<a:duotone>${colorXml({...effects.recolor.dark, alpha: 1})}${colorXml({...effects.recolor.light, alpha: 1})}</a:duotone>`;
  if (typeof effects?.opacity === 'number') xml += `<a:alphaModFix amt="${Math.round(effects.opacity * 100000)}"/>`;
  return xml;
}

// Whether a picture's bytes are the exported ones: its PNG's, or its SVG's where PowerPoint kept only that.
const sameMedia = (manifest, key) => key !== undefined && (key === manifest.media || key === manifest.svg);

// Native blip fill without its package-local relationship id.
export function blipFillIdentity(blipFill) {
  const {['a:blip']: blip, ...rest} = normalizeCrop(blipFill) ?? {};
  const {['r:embed']: _embed, ...blipRest} = withoutSvgBlip(blip) ?? {};
  return {...rest, 'a:blip': blipRest};
}

// The focus point in the stored picture's own axes. DrawingML crops (a:srcRect) the picture before it flips and turns it
// (the EXIF orientation is written as the frame's rot/flipH/flipV), so a point the author placed on the displayed
// picture maps back through that orientation.
function storedFocus({x, y}, orientation) {
  switch (orientation) {
    case 2: return {x: 1 - x, y};
    case 3: return {x: 1 - x, y: 1 - y};
    case 4: return {x, y: 1 - y};
    case 5: return {x: y, y: x};
    case 6: return {x: y, y: 1 - x};
    case 7: return {x: 1 - y, y: 1 - x};
    case 8: return {x: 1 - y, y: x};
    default: return {x, y};
  }
}

const srcRectValue = value => Math.round(value * 100000) || 0;

/** Whether native dimensions can represent the raster's unchanged aspect. */
export function samePictureAspect(cx, cy, width, height) {
  if (![cx, cy, width, height].every(value => Number.isSafeInteger(value) && value > 0)) return false;
  // Native writers may round an aspect-preserving frame directly to EMUs.
  if (Math.round(cx * height / width) === cy || Math.round(cy * width / height) === cx) return true;
  // pictureFrame passes inches to core fitImage, whose roundBox rounds each
  // dimension to 1e-6 input units, before placeImages rounds to whole EMUs.
  // Invert that actual serialization, rather than allowing a visual tolerance.
  const microinches = extent => {
    // 914400 / 1e6 = 1143 / 1250. A rounded EMU k covers
    // [1250*k-625, 1250*k+625) / 1143 integer microinches.
    const scaled = BigInt(extent) * 1250n;
    const lower = (scaled - 625n + 1142n) / 1143n;
    const upper = (scaled + 625n + 1142n) / 1143n;
    const result = [];
    // Include adjacent integers for a floating-point half-EMU tie, then keep
    // only dimensions that reproduce the writer's actual numeric operation.
    for (let value = lower - 1n; value <= upper; value++) {
      const numeric = Number(value);
      if (numeric > 0 && Number.isSafeInteger(numeric) && Math.round(numeric / 1e6 * EMUS_PER_INCH) === extent) result.push(value);
    }
    return result;
  };
  const w = BigInt(width), h = BigInt(height);
  // q=round(x*1e6) represents [q-.5,q+.5). These two half-open
  // intervals must overlap at the raster's exact rational aspect. Strict
  // overlap excludes a boundary where only one rounding cell contains it.
  return microinches(cx).some(x => microinches(cy).some(y =>
    (2n * x - 1n) * h < (2n * y + 1n) * w && (2n * y - 1n) * w < (2n * x + 1n) * h));
}

/**
 * The native frame and crop of a picture: `box` (inches) is core's picture frame, `fit` cover | contain | stretch,
 * `focus` core's focus point, `metadata` the embedded raster (width, height, orientation). `fitImage` is core's shared
 * fit math. A plain contain picture (`shrink`: a rectangle with no line or overlay) is framed by the picture itself, as
 * 0.14 content images were; every other picture keeps the frame and pads with negative a:srcRect insets, so the mask,
 * line and overlay apply to core's frame.
 */
export function pictureFrame(metadata, {box, fit, focus = {x: .5, y: .5}, shrink = false}, fitImage) {
  const orientation = metadata.orientation ?? 1;
  const target = orientation >= 5 ? {x: box.x + (box.w - box.h) / 2, y: box.y + (box.h - box.w) / 2, w: box.h, h: box.w} : box;
  const rotation = [0, 0, 0, 180, 0, 90, 90, 90, 270][orientation];
  const transform = {rotation, flipH: orientation === 2 || orientation === 7, flipV: orientation === 4 || orientation === 5};
  // A tiled picture fills its frame with the picture at its intrinsic size; nothing is cropped.
  if (fit === 'tile') return {...target, crop: null, ...transform};
  const placed = fitImage({x: target.x, y: target.y, width: target.w, height: target.h}, fit, metadata.width / metadata.height, storedFocus(focus, orientation));
  if (shrink && fit === 'contain') return {x: placed.image.x, y: placed.image.y, w: placed.image.width, h: placed.image.height, crop: null, ...transform};
  const crop = {l: srcRectValue(placed.crop.left), t: srcRectValue(placed.crop.top), r: srcRectValue(placed.crop.right), b: srcRectValue(placed.crop.bottom)};
  return {...target, crop: Object.values(crop).some(Boolean) ? crop : null, ...transform};
}

/**
 * Place each generated image picture at its frame, write its treatment, place its overlay shape, then bind the tagged
 * ones to their manifests. Runs after the package writer embedded the bytes (the frame needs the raster's own size).
 * images: Map<objectName, {slide, role: 'block' | 'background', path, box (inches), fit, focus, shrink, effects, treatment}>;
 * `treatment` (the authored fields) is stored in OPF_IMAGE_V1 when present.
 * overlays: Map<objectName, {slide, owner, box (reference px), shape, hex, alpha, opacity, overlay}>; `owner` is the
 * picture's objectName, or 'background' for the overlay of a native slide background fill; `overlay` (the authored value)
 * is stored in OPF_IMAGE_OVERLAY_V1.
 */
export function placeImages(entries, images, overlays, {metadataFor, fail, fitImage, mediaKeyFor, finish = (_part, xml) => xml}) {
  if (!images.size && !overlays.size) return;
  const manifests = new Map(), overlayManifests = new Map(), placed = new Set(), shaped = new Set();
  for (const part of Object.keys(entries).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path))) {
    const xml = decoder.decode(entries[part]);
    let next = xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, picture => {
      const name = picture.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
      const image = images.get(name);
      if (!image) return picture;
      const embed = picture.match(/<a:blip\b[^>]*r:embed="([^"]+)"/)?.[1];
      const metadata = metadataFor(part, embed);
      if (!metadata) fail(image.path);
      const whole = pictureFrame(metadata, image, fitImage), frame = cutFrame(whole, image.box, image.effects?.shape);
      const emu = value => Math.round(value * EMUS_PER_INCH);
      const attributes = `${frame.rotation ? ` rot="${frame.rotation * 60000}"` : ''}${frame.flipH ? ' flipH="1"' : ''}${frame.flipV ? ' flipV="1"' : ''}`;
      picture = picture.replace(/<a:xfrm\b[^>]*>[\s\S]*?<\/a:xfrm>/, `<a:xfrm${attributes}><a:off x="${emu(frame.x)}" y="${emu(frame.y)}"/><a:ext cx="${emu(frame.w)}" cy="${emu(frame.h)}"/></a:xfrm>`);
      picture = picture.replace(/<a:srcRect\b[^>]*\/>/, '');
      if (frame.crop) picture = picture.replace('<a:stretch>', `<a:srcRect l="${frame.crop.l}" t="${frame.crop.t}" r="${frame.crop.r}" b="${frame.crop.b}"/><a:stretch>`);
      if (image.fit === 'tile') picture = picture.replace(/<a:stretch>[\s\S]*?<\/a:stretch>|<a:stretch\/>/, `<a:tile tx="0" ty="0" sx="${srcRectValue((metadata.dpiX ?? 96) / 96)}" sy="${srcRectValue((metadata.dpiY ?? 96) / 96)}" flip="none" algn="tl"/>`);
      const effects = image.effects;
      if (effects) {
        picture = picture.replace(/<a:prstGeom\b[\s\S]*?<\/a:prstGeom>/, presetXml(effects.shape, frame === whole ? {x: image.box.x * 96, y: image.box.y * 96, width: image.box.w * 96, height: image.box.h * 96} : {x: frame.x * 96, y: frame.y * 96, width: frame.w * 96, height: frame.h * 96}) + (effects.fillXml ?? '') + (effects.strokeXml ?? '') + (effects.effectXml ?? ''));
        const blip = blipEffects(effects);
        if (blip) picture = picture.replace(/<a:blip\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:blip>)/, (_, attributes, inner = '') => `<a:blip${attributes}>${blip}${inner}</a:blip>`);
      }
      // RR-96: the colors the treatment wrote become scheme colors before the manifest fingerprints the shape.
      picture = finish(part, picture);
      if (image.hidden) picture = picture.replace(/<p:cNvPr\b/, '$& hidden="1"');
      if (image.decorative) picture = writeFrameAlt(picture, '');
      placed.add(name);
      if (image.treatment !== undefined) {
        const node = parser.parse(picture)['p:pic'];
        const media = mediaKeyFor ? mediaKeyFor(part, embed) : undefined;
        // PowerPoint drops the PNG beside an SVG when it saves (opf#1316), so an SVG's picture is known by either.
        const svg = media === undefined ? undefined : picture.match(/<asvg:svgBlip\b[^>]*r:embed="([^"]+)"/)?.[1], svgKey = svg && mediaKeyFor(part, svg);
        manifests.set(name, {v: 1, role: image.role, slide: image.slide, path: image.path, treatment: image.treatment, properties: node['p:spPr'], blipFill: blipFillIdentity(node['p:blipFill']),
          ...(media !== undefined ? {media} : {}), ...(svgKey ? {svg: svgKey} : {}), ...(media !== undefined && image.src !== undefined ? {src: image.src} : {})});
      }
      return picture;
    });
    next = next.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
      const name = shape.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1];
      const overlay = overlays.get(name);
      if (!overlay) return shape;
      const emu = value => Math.round(value / 96 * EMUS_PER_INCH);
      shape = shape.replace(/<p:spPr>[\s\S]*?<\/p:spPr>/, `<p:spPr><a:xfrm><a:off x="${emu(overlay.box.x)}" y="${emu(overlay.box.y)}"/><a:ext cx="${emu(overlay.box.width)}" cy="${emu(overlay.box.height)}"/></a:xfrm>${presetXml(overlay.shape, overlay.box)}<a:solidFill>${colorXml(overlay, overlay.opacity)}</a:solidFill><a:ln><a:noFill/></a:ln></p:spPr>`);
      shape = finish(part, shape);
      const node = parser.parse(shape)['p:sp'];
      overlayManifests.set(name, {v: 1, slide: overlay.slide, owner: overlay.owner, overlay: overlay.overlay, properties: node['p:spPr']});
      shaped.add(name);
      return shape;
    });
    if (next !== xml) entries[part] = encoder.encode(next);
    // The fingerprints are of the shapes as the finished slide has them: a color on a picture under it is written as its theme slot.
    const own = names => [...names.keys()].filter(name => next.includes(`name="${name}"`));
    if (own(manifests).length || own(overlayManifests).length) {
      for (const [piece, tag] of finish(part, next).matchAll(/<p:(pic|sp)>[\s\S]*?<\/p:\1>/g)) {
        const name = piece.match(/<p:cNvPr\b[^>]*\bname="([^"]+)"/)?.[1], manifest = tag === 'pic' ? manifests.get(name) : overlayManifests.get(name);
        if (manifest) manifest.properties = parser.parse(piece)[`p:${tag}`]['p:spPr'];
      }
    }
  }
  if (placed.size !== images.size) throw new Error('Missing generated image picture.');
  if (shaped.size !== overlays.size) throw new Error('Missing generated image overlay.');
  attachTextTags(entries, currentTags(manifests), IMAGE_TAG, 'opfImage', 'image', {pictures: true});
  attachTextTags(entries, currentTags(overlayManifests), IMAGE_OVERLAY_TAG, 'opfImageOverlay', 'image overlay');
}

// ---------------------------------------------------------------------------
// Import

function readTags(container, relationships, entries) {
  const tags = [];
  let unreadable = false;
  for (const link of array(container?.['p:tags'])) {
    const rel = relationships.get(link['r:id']);
    if (rel?.type !== REL || rel.targetMode === 'External' || !entries[rel.path]) { unreadable = true; continue; }
    try { tags.push(...array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag'])); } catch { unreadable = true; }
  }
  return {tags, unreadable};
}

// The one tag of `name` on a shape, decoded, or null (absent); throws when it is ambiguous or sits beside another OPF tag.
function ownTag(container, relationships, entries, name) {
  const {tags, unreadable} = readTags(container, relationships, entries);
  const own = tags.filter(tag => tag.name?.toUpperCase() === name);
  if (!own.length) return null;
  if (unreadable || own.length !== 1 || tags.some(tag => /^OPF_/i.test(tag.name) && tag.name.toUpperCase() !== name)) throw Error('Ambiguous image identity.');
  return upgradeTag(decodeTextTag(own[0].val), 'image');
}

const pick = (value, keys) => Object.fromEntries(keys.filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]]));

/**
 * FR-26: what the unchanged pictures of `design.decoration` stated (their fit, mask, line and exact place), as Map<picture, {fields, src}>. They stand
 * on the slide master or a layout, under another name than they were tagged with.
 */
export function importDecorationPictures({pictures, relationships, entries, mediaKeyOf}) {
  const found = new Map();
  for (const picture of pictures) {
    let manifest;
    try { manifest = ownTag(picture['p:nvPicPr']?.['p:nvPr']?.['p:custDataLst'], relationships, entries, IMAGE_TAG); } catch { continue; }
    if (manifest?.v !== 1 || manifest.role !== 'overlay' || !object(manifest.treatment) || !/\.design\.decoration\.\d+$/.test(manifest.path)) continue;
    if (canonical(picture['p:spPr']) !== canonical(manifest.properties) || canonical(blipFillIdentity(picture['p:blipFill'])) !== canonical(normalizeCrop(manifest.blipFill))) continue;
    const own = typeof manifest.media === 'string' && sameMedia(manifest, mediaKeyOf(picture)) && recordableImageSource(manifest.src) === manifest.src ? manifest.src : undefined;
    found.set(picture, {fields: pick(manifest.treatment, OVERLAY_PICTURE_KEYS), ...(own !== undefined ? {src: own} : {})});
  }
  return found;
}

/**
 * Recover image blocks and an image background from unchanged tagged pictures and overlays of one slide.
 * - `blocks`: Map<picture index, fields> to merge into the ordinary image block read from that picture;
 * - `overlayPictures`: Map<picture index, fields> of the unchanged overlay pictures (FR-24);
 * - `background`: the slide's image background from its tagged back picture, with the picture's index in `consumed`;
 * - `backgroundOverlay`: the authored overlay of a native slide background fill;
 * - `consumedShapes`: the overlay shapes recovered (they are no content).
 * readPicture(picture) returns the ordinary imported image payload; `valid(kind, value)` checks a recovered image block
 * (`kind` 'block') or background (`kind` 'background') against the OPF format.
 */
export function importImages({pictures, shapes, relationships, entries, slideIndex, readPicture, valid, report, mediaKeyOf = () => undefined}) {
  const slide = `slides.${slideIndex}`;
  const blocks = new Map(), sources = new Map(), overlayPictures = new Map(), consumed = new Set(), consumedShapes = new Set();
  let background, backgroundOverlay;
  const invalid = (path, message) => report({code: 'invalid-image-provenance', path, message});
  // Overlay shapes first: each names the picture (or the slide background) it belongs to.
  const overlays = new Map();
  for (const [index, shape] of shapes.entries()) {
    let manifest;
    try { manifest = ownTag(shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst'], relationships, entries, IMAGE_OVERLAY_TAG); }
    catch { invalid(slide, 'A tagged OPF image overlay is ambiguous; it was imported as an ordinary shape.'); continue; }
    if (manifest === null) continue;
    const name = shape['p:nvSpPr']?.['p:cNvPr']?.name;
    const expected = manifest?.owner === 'background' ? backgroundOverlayName(slide) : typeof manifest?.owner === 'string' ? imageOverlayName(manifest.owner) : undefined;
    if (manifest?.v !== 1 || manifest.slide !== slide || name !== expected || !object(manifest.overlay) || canonical(shape['p:spPr']) !== canonical(manifest.properties)) {
      overlays.set(manifest?.owner, {index, edited: true});
      continue;
    }
    if (overlays.has(manifest.owner)) { overlays.set(manifest.owner, {index, edited: true}); continue; }
    overlays.set(manifest.owner, {index, overlay: manifest.overlay});
  }
  const takeOverlay = (owner, path) => {
    const found = overlays.get(owner);
    if (!found) return undefined;
    if (found.edited) {
      invalid(path, 'The tagged OPF image overlay is missing, edited or ambiguous, so the image is recovered without its overlay; the remaining native shape is imported as ordinary content.');
      return undefined;
    }
    consumedShapes.add(found.index);
    return found.overlay;
  };
  const restoredSource = (manifest, picture) => {
    return typeof manifest.media === 'string' && sameMedia(manifest, mediaKeyOf(picture)) && recordableImageSource(manifest.src) === manifest.src ? manifest.src : undefined;
  };
  const edges = new Set();
  for (const [index, picture] of pictures.entries()) {
    let manifest;
    try { manifest = ownTag(picture['p:nvPicPr']?.['p:nvPr']?.['p:custDataLst'], relationships, entries, IMAGE_TAG); }
    catch { invalid(slide, 'A tagged OPF image is ambiguous; it was imported as an ordinary picture.'); continue; }
    if (manifest === null) continue;
    const name = picture['p:nvPicPr']?.['p:cNvPr']?.name;
    const role = manifest?.role;
    // RR-94: a plain block (no treatment) carries a tag only for its source and its crop to stay quiet. Once its bytes are another
    // picture's (Change Picture), or it was moved or resized, the tag has nothing to give back: it reads as the ordinary picture.
    const plain = role === 'block' && object(manifest?.treatment) && Object.keys(manifest.treatment).length === 0;
    if (plain && typeof manifest.media === 'string' && !sameMedia(manifest, mediaKeyOf(picture))) continue;
    const path = role === 'background' ? `${slide}.design.background` : slide;
    try {
      if (manifest?.v !== 1 || manifest.slide !== slide || !['block', 'background', 'overlay'].includes(role) || !object(manifest.treatment)) throw Error('Invalid image manifest.');
      if (role === 'overlay' ? name !== `OPF shape ${manifest.path}` || !new RegExp(`^${slide.replace('.', '\\.')}\\.(?:shapes|design\\.decoration)\\.\\d+$`).test(manifest.path) : role === 'block' ? !/^OPF image \d+$/.test(name ?? '') : name !== backgroundImageName(slide)) throw Error('Image identity changed.');
      if (canonical(picture['p:spPr']) !== canonical(manifest.properties) || canonical(blipFillIdentity(picture['p:blipFill'])) !== canonical(normalizeCrop(manifest.blipFill))) throw Error('Image geometry or effects changed.');
    } catch {
      if (plain) continue;
      invalid(path, `An edited, ambiguous or invalid tagged OPF ${role === 'background' ? 'background picture' : 'image'} was imported as an ordinary picture; its OPF ${role === 'background' ? 'background' : 'treatment and placement'} are not reconstructed.`);
      continue;
    }
    if (role === 'background') {
      const item = readPicture(picture);
      // RR-94: an unchanged picture (its bytes still hash as exported) gives back the authored relative path or URL.
      const src = restoredSource(manifest, picture) ?? item?.payload?.image?.src;
      const fields = pick(manifest.treatment, BACKGROUND_IMAGE_KEYS.filter(key => key !== 'overlay'));
      const overlay = takeOverlay(name, `${path}.image.overlay`);
      const value = {type: 'image', src, ...fields, ...(overlay ? {overlay} : {})};
      if (typeof src !== 'string' || background || !valid('background', value)) { invalid(path, 'A tagged OPF background picture does not form a valid image background; it was imported as an ordinary picture.'); continue; }
      background = value;
      consumed.add(index);
      continue;
    }
    if (role === 'overlay') {
      const fields = pick(manifest.treatment, OVERLAY_PICTURE_KEYS), image = readPicture(picture)?.payload?.image, src = restoredSource(manifest, picture);
      if (!image || !valid('overlay', {x: 0, y: 0, width: 1, height: 1, ...fields, image})) { invalid(slide, 'A tagged OPF overlay picture is not valid; it was imported as an ordinary picture on the overlay.'); continue; }
      overlayPictures.set(index, fields);
      if (src !== undefined) sources.set(index, src);
      continue;
    }
    const fields = pick(manifest.treatment, IMAGE_TREATMENT_KEYS.filter(key => key !== 'overlay'));
    const overlay = takeOverlay(name, `${path}.overlay`);
    if (overlay) fields.overlay = overlay;
    // At most one placed block per edge: a copied tagged picture keeps its other fields and flows.
    const edge = fields.placement?.edge;
    if (edge !== undefined && edges.has(edge)) { delete fields.placement; invalid(path, `Two tagged OPF images are placed on the ${edge} edge; the second imports without its placement.`); }
    else if (edge !== undefined) edges.add(edge);
    const item = readPicture(picture);
    const source = restoredSource(manifest, picture);
    const candidate = {...item?.payload, ...fields, ...(source !== undefined && object(item?.payload?.image) ? {image: {...item.payload.image, src: source}} : {})};
    if (!item?.payload || !valid('block', candidate)) { invalid(path, 'A tagged OPF image does not form a valid image block; it was imported as an ordinary picture.'); if (edge !== undefined) edges.delete(edge); continue; }
    blocks.set(index, fields);
    if (source !== undefined && object(item.payload.image)) sources.set(index, source);
  }
  // The overlay of a native slide background fill.
  backgroundOverlay = takeOverlay('background', `${slide}.design.background.image.overlay`);
  const backgroundOverlayShape = backgroundOverlay ? overlays.get('background').index : undefined;
  for (const [owner, found] of overlays) if (!found.edited && !consumedShapes.has(found.index) && owner !== 'background') {
    invalid(`${slide}`, 'A tagged OPF image overlay no longer has its picture; it was imported as an ordinary shape.');
  }
  return {blocks, sources, overlayPictures, background, backgroundOverlay, backgroundOverlayShape, consumed, consumedShapes};
}

// opf-pptx#221: the "Image unavailable" placeholder of an image block whose source could not be embedded (a remote URL is never
// fetched) is one native group, `OPF image placeholder N group`, that carries the panel's accessible name (descr) and holds the
// dashed panel `OPF image placeholder N` and its label lines (`... text line i`) or cross strokes (`... icon i`), each an
// editable shape. In `full` mode the panel carries OPF_IMAGE_PLACEHOLDER_V1: the slide, the block path, the authored image value
// and the block's own fields. Import turns an intact tagged panel back into that image block and consumes its label shapes;
// without a valid tag (provenance false or references-only, a damaged tag) the shapes stay ordinary content, as before.
// An image block whose asset has a drawing in the deck's colors is the same group, `OPF image drawing N group`: a clear panel of the
// picture's size and one shape per mark (`... mark i`, background-drawing.js).
export const IMAGE_PLACEHOLDER_TAG = 'OPF_IMAGE_PLACEHOLDER_V1';
export const imagePlaceholderGroupName = panel => `${panel} group`;
const PLACEHOLDER_PANEL = /^OPF image (?:placeholder|drawing) \d+$/;
const PLACEHOLDER_GROUP = /^OPF image (?:placeholder|drawing) \d+ group$/;
const BLOCK_PATH = /^slides\.\d+(?:\.[A-Za-z0-9_:+-]{1,64}){1,32}$/;
const placeholderPart = (panel, name) => typeof name === 'string' && name.startsWith(`${panel} `) && /^(?:text line|icon|mark) \d+$/.test(name.slice(panel.length + 1));

/** Whether a native group is an exported image placeholder group with an identity transform (its children keep their boxes). */
export function isImagePlaceholderGroup(group) {
  if (!PLACEHOLDER_GROUP.test(String(group?.['p:nvGrpSpPr']?.['p:cNvPr']?.name ?? ''))) return false;
  const xfrm = group?.['p:grpSpPr']?.['a:xfrm'];
  return ['x', 'y'].every(key => String(xfrm?.['a:off']?.[key]) === String(xfrm?.['a:chOff']?.[key]))
    && ['cx', 'cy'].every(key => String(xfrm?.['a:ext']?.[key]) === String(xfrm?.['a:chExt']?.[key]));
}

/**
 * Recover the image blocks of tagged unavailable-image placeholders on one slide. `shapes` are the slide's native text shapes
 * (nativeTextShapes order, group members included); `valid(payload)` checks a recovered image block against the OPF format.
 * Returns `items`: [{panel (shape index), members (shape indexes, the panel first), payload}] and `consumed`, every member index.
 */
export function importImagePlaceholders({shapes, relationships, entries, slideIndex, valid, report}) {
  const slide = `slides.${slideIndex}`;
  const items = [], consumed = new Set();
  const names = shapes.map(shape => shape?.['p:nvSpPr']?.['p:cNvPr']?.name);
  const invalid = message => report({code: 'invalid-image-provenance', path: slide, message});
  for (const [index, shape] of shapes.entries()) {
    let manifest;
    try { manifest = ownTag(shape?.['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst'], relationships, entries, IMAGE_PLACEHOLDER_TAG); }
    catch { invalid('A tagged OPF image placeholder is ambiguous; its shapes were imported as ordinary content.'); continue; }
    if (manifest === null) continue;
    const name = names[index];
    const image = manifest?.image;
    const treatment = manifest?.treatment ?? {};
    if (manifest?.v !== 1 || manifest.slide !== slide || typeof manifest.path !== 'string' || !BLOCK_PATH.test(manifest.path) || !manifest.path.startsWith(`${slide}.`)
      || !PLACEHOLDER_PANEL.test(name ?? '') || !(typeof image === 'string' || object(image)) || !object(treatment)
      || Object.keys(treatment).some(key => !IMAGE_TREATMENT_KEYS.includes(key))) {
      invalid('An edited or invalid tagged OPF image placeholder was imported as ordinary content; its image block is not reconstructed.');
      continue;
    }
    const payload = {type: 'image', image: structuredClone(image), ...structuredClone(treatment)};
    if (!valid(payload)) { invalid('A tagged OPF image placeholder does not form a valid image block; its shapes were imported as ordinary content.'); continue; }
    const members = [index, ...names.flatMap((other, position) => position !== index && placeholderPart(name, other) ? [position] : [])];
    for (const member of members) consumed.add(member);
    items.push({panel: index, members, payload});
  }
  return {items, consumed};
}
