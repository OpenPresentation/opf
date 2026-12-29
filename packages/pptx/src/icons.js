// LH-14 in the PPTX export and import: the icons core composes (`SlideComposition.icons`, core composition.ts `ComposedIcon`), drawn as
// native shapes at core's geometry, as the preview draws them:
//
//   chip     an ellipse in core's chip color, under the glyph
//   glyph    a monochrome icon: core's placed path commands (M, L, C, Z) as one custom geometry (a:custGeom) per part, in core's glyph
//            color: filled, or stroked at the part's width with its caps and joins and no fill, or both. Editable in PowerPoint.
//   picture  a multicolor SVG icon: an SVG picture over its PNG fallback, as pictures are, contained in the chip's square, with no chip
//   mark     FR-16: a slide's heading mark (`slides.N.icon`, icon.mark) has no chip (core's chip shape `none`): its glyph or picture fills
//            its box; FR-12: a slide `chip` with a shape draws the mark on that chip, as a group's icon
//
// The chip and the glyph name their color by its theme slot where the deck theme holds it (`a:schemeClr val="accent1"` with core's
// lumMod and lumOff for the chip's tint), so the icon recolors with the theme in PowerPoint; a literal sRGB otherwise. Every shape carries
// an OPF_ICON_V1 tag naming the `icon` field's path, the reference as written and the shape's role. Import consumes the tagged shapes
// (they are the drawing of an `icon`, not content) and gives each reference back to its list entry, metric or group (restoreIcons).
import {XMLParser} from './xml.js';
import {attachTextTags, decodeTextTag} from './code-provenance.js';
import {schemeColorValue} from './theme-colors.js';
import {currentListPath} from './legacy-tags.js';
import {curvedTextName} from './shape-blocks.js';

const ICON_TAG = 'OPF_ICON_V1', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const decoder = new TextDecoder('utf-8', {fatal: true}), array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const hex = value => String(value).replace(/^#/, '').slice(0, 6).toUpperCase();
const EMU = 914400;

/** The shape name of an icon's part: `OPF icon <path> <role>`; an icon drawn several times (a gauge's, OPF 0.40) says which one: `OPF icon <path> <n> <role>`. */
export const iconShapeName = (path, role, index) => `OPF icon ${path} ${index === undefined ? '' : `${index + 1} `}${role}`;

/**
 * A core IconPaint as a package writer color: the theme slot it names where the deck theme holds that exact color (the primary as accent1,
 * `bg1`, `tx1`), with core's luminance transform, so a theme edit recolors the icon; the literal color core computed otherwise.
 */
export function iconColor(paint, context) {
  // FR-12: an author's color (a chip's fill or color, an icon's color, a list marker's color): the theme slot the ColorRef names
  // where the deck theme holds that color, else the literal core resolved (a lighter or darker color included).
  const transformed = paint.satMod !== undefined || paint.lumMod !== undefined || paint.lumOff !== undefined;
  const withTransform = slot => ({baseColor: slot, ...(paint.satMod !== undefined ? {satMod: paint.satMod / 1000} : {}), ...(paint.lumMod !== undefined ? {lumMod: paint.lumMod / 1000} : {}), ...(paint.lumOff !== undefined ? {lumOff: paint.lumOff / 1000} : {})});
  if (paint.role === 'ref' && transformed) {
    const slot = typeof paint.ref === 'string' && paint.base ? schemeColorValue(paint.ref, `#${hex(paint.base)}`, context, {vendor: true}) : undefined;
    return slot ? withTransform(slot) : hex(paint.hex);
  }
  if (paint.role === 'ref') return (typeof paint.ref === 'string' ? schemeColorValue(paint.ref, `#${hex(paint.hex)}`, context, {vendor: true}) : undefined) || hex(paint.hex);
  const role = paint.role === 'primary' ? 'primary' : paint.role === 'bg1' ? 'background' : 'text';
  const base = paint.role === 'primary' ? context.colors?.accent ?? paint.hex : paint.hex;
  const slot = schemeColorValue(role, `#${hex(transformed ? base : paint.hex)}`, context, {vendor: true});
  if (!slot) return hex(paint.hex);
  return transformed ? withTransform(slot) : slot;
}

/** Core's path commands (canvas pixels) as the package writer's custGeom points in EMU, relative to `origin` (canvas pixels). */
export function geometryPoints(commands, origin) {
  const x = value => Math.round((value - origin.x) / 96 * EMU), y = value => Math.round((value - origin.y) / 96 * EMU);
  const points = [];
  let start, closed = false;
  for (const command of commands) {
    // An SVG path may draw on after a close, from the closed subpath's start. PowerPoint drops the whole shape without a moveTo there.
    if (closed && start && command[0] !== 'M' && command[0] !== 'Z') points.push(start);
    closed = command[0] === 'Z';
    if (command[0] === 'M') points.push(start = {x: x(command[1]), y: y(command[2]), moveTo: true});
    else if (command[0] === 'L') points.push({x: x(command[1]), y: y(command[2])});
    else if (command[0] === 'C') points.push({x: x(command[5]), y: y(command[6]), curve: {type: 'cubic', x1: x(command[1]), y1: y(command[2]), x2: x(command[3]), y2: y(command[4])}});
    else points.push({close: true});
  }
  return points;
}

const CAPS = {round: 'rnd', square: 'sq', butt: 'flat'};

/**
 * Draw a slide's icons (core `geometry.icons`), each a chip ellipse and its glyph's custom geometries, or a multicolor icon's picture
 * (`addPicture(icon, box, name)`, which the exporter resolves as an SVG picture with its PNG fallback). `tags` collects each shape's
 * record for attachIconTags.
 */
export async function addIcons(slide, icons, context, tags, addPicture) {
  if (!icons?.length) return;
  for (const icon of icons) {
    // FR-12, OPF 0.38: the record also carries what the import gives back beside the reference: the looks of the icon's levels (`looks`:
    // the `icon` objects of the lists and groups around it and the slide's design.icon, by the path of the node that writes one) and the
    // `icon` itself where it is written as an object ({ name, color, size, chip }; `reference` is its name).
    const record = {v: 1, path: icon.path, owner: icon.owner, reference: icon.reference, ...(icon.looks ? {looks: icon.looks} : {}), ...(isObject(icon.written) ? {icon: icon.written} : {}), ...(icon.shapePadding !== undefined ? {shapePadding: icon.shapePadding} : {})};
    const box = {x: icon.box.x / 96, y: icon.box.y / 96, w: icon.box.width / 96, h: icon.box.height / 96};
    if (icon.picture) {
      const name = iconShapeName(icon.path, 'picture', icon.index);
      if (await addPicture(icon, box, name)) tags.set(name, {...record, role: 'picture'});
      continue;
    }
    const chip = iconShapeName(icon.path, 'chip', icon.index), glyph = iconColor(icon.colors.glyph, context);
    // FR-12: the chip is core's preset (`chip.shape`, the ellipse by default) at its default adjustments, as core outlines it; `none` draws
    // no chip (an author's chipless glyph, or the icon of a shape, which is its own ground).
    if (icon.chip.shape !== 'none') {
      slide.addShape(icon.chip.shape ?? 'ellipse', {x: (icon.chip.cx - icon.chip.radius) / 96, y: (icon.chip.cy - icon.chip.radius) / 96, w: 2 * icon.chip.radius / 96, h: 2 * icon.chip.radius / 96,
        fill: {color: iconColor(icon.colors.chip, context)}, line: {type: 'none'}, objectName: chip});
      tags.set(chip, {...record, role: 'chip'});
    }
    for (const [index, part] of (icon.parts ?? []).entries()) {
      const name = iconShapeName(icon.path, `glyph ${index}`, icon.index);
      // The geometry spans the glyph's square (the 24-unit icon box), so a straight-line icon never has an empty side.
      slide.addShape('custGeom', {...box, pathW: Math.round(box.w * EMU), pathH: Math.round(box.h * EMU), paths: [geometryPoints(part.commands, icon.box)],
        fill: part.fill ? {color: glyph} : {type: 'none'},
        line: part.stroke !== undefined ? {color: glyph, width: part.stroke * .75, cap: CAPS[part.linecap ?? 'butt'], join: part.linejoin ?? 'miter'} : {type: 'none'},
        objectName: name});
      tags.set(name, {...record, role: 'glyph', part: index});
    }
  }
}

/** Bind each icon shape to its `icon` with a native tag (export, after the package is written). Pictures are tagged too. */
export function attachIconTags(entries, tags) {
  attachTextTags(entries, tags, ICON_TAG, 'opfIcon', 'icon', {pictures: true});
}

/**
 * Import: the shapes and pictures of a slide that carry a valid OPF_ICON_V1 tag (consumed: the drawing of an icon, not content) and the
 * references they drew, by the `icon` field's path (`slides.N.blocks.I.list.J.icon`, `….metric.icon`, `….blocks.I.icon`).
 */
export function importIconShapes(shapes, relationships, entries) {
  const consumed = new Set(), references = new Map();
  for (const shape of shapes) {
    const properties = shape['p:nvSpPr'] ?? shape['p:nvPicPr'];
    for (const link of array(properties?.['p:nvPr']?.['p:custDataLst']?.['p:tags'])) {
      const rel = relationships.get(link['r:id']);
      if (rel?.type !== REL || rel.targetMode === 'External' || !entries[rel.path]) continue;
      try {
        for (const tag of array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag'])) {
          if (String(tag.name ?? '').toUpperCase() !== ICON_TAG) continue;
          const record = decodeTextTag(tag.val);
          if (record?.v !== 1 || typeof record.path !== 'string' || typeof record.reference !== 'string' || !/\.icon$/.test(record.path)) continue;
          consumed.add(shape);
          const looks = isObject(record.looks) ? record.looks : undefined;
          const written = isObject(record.icon) && record.icon.name === record.reference ? record.icon : undefined;
          references.set(currentListPath(record.path), looks || written || record.shapePadding !== undefined ? {reference: record.reference, ...(looks ? {looks} : {}), ...(written ? {icon: written} : {}), ...(record.shapePadding !== undefined ? {shapePadding: record.shapePadding} : {})} : record.reference);
        }
      } catch { /* an unreadable tag leaves the shape as ordinary content */ }
    }
  }
  return {consumed, references};
}

/**
 * Import: put each icon reference back on the imported document at its path (`references` from importIconShapes), where the path
 * still names a list entry object, a metric object or a group of the document. A plain-string entry or metric becomes its object form.
 */
export function restoreIcons(document, references) {
  if (!references?.size || !document || typeof document !== 'object') return document;
  const nodeAt = parts => { let node = document; for (const part of parts) { node = node?.[/^\d+$/.test(part) ? Number(part) : part]; if (node === undefined) return undefined; } return node; };
  for (const [path, value] of references) {
    // OPF 0.40: a table's cells get their icons back with the table (data-provenance.js restoreTableData), which knows an edited cell from a kept one.
    if (/\.table\.(?:columns|rows)\./.test(path)) continue;
    // OPF 0.38: the icon as written, its object form ({ name, color, ... }) where the export recorded one, else its name.
    const reference = typeof value === 'string' ? value : value.icon ? structuredClone(value.icon) : value.reference;
    // FR-12, OPF 0.38: each level's look (an `icon` object) back on its list or group, and the slide's design.icon on its design, where that
    // still is an object without an icon.
    if (typeof value === 'object') {
      for (const [at, look] of Object.entries(value.looks ?? {})) {
        if (!isObject(look)) continue;
        const parts = currentListPath(at).split('.');
        let node = nodeAt(parts);
        if (node === undefined && parts.at(-1) === 'design') {
          const slide = nodeAt(parts.slice(0, -1));
          if (slide && typeof slide === 'object' && !Array.isArray(slide)) node = slide.design = {};
        }
        if (node && typeof node === 'object' && !Array.isArray(node) && node.icon === undefined) node.icon = structuredClone(look);
      }
      const owner = nodeAt(path.split('.').slice(0, -1));
      // A shape's padding as written: the insets read back hold the room core made for its glyph.
      if (value.shapePadding !== undefined && owner && typeof owner === 'object' && !Array.isArray(owner)) {
        if (value.shapePadding === null) delete owner.padding;
        else owner.padding = structuredClone(value.shapePadding);
      }
    }
    const keys = path.split('.').slice(0, -1);
    let parent, key, node = document;
    for (const part of keys) {
      parent = node;
      key = /^\d+$/.test(part) ? Number(part) : part;
      node = node?.[key];
      if (node === undefined) break;
    }
    if (node === undefined || parent === undefined) continue;
    if ((typeof node === 'string' || Array.isArray(node)) && keys.at(-2) === 'list') parent[key] = {text: node, icon: reference};
    else if ((typeof node === 'string' || typeof node === 'number') && keys.at(-1) === 'metric') parent[key] = {value: node, icon: reference};
    else if (node && typeof node === 'object' && !Array.isArray(node)) node.icon = reference;
  }
  return document;
}

/** A plain object (not an array, not null). */
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * FR-12, OPF 0.38: the looks along an icon's path in the authored slide (the slide's design.icon at `slides.N.design`, then the `icon`
 * objects of the lists, blocks and groups around the icon; the icon's own is `written`), by the path of the node that writes one
 * (`slides.N…`), for the icon's tag; undefined when none does. The deck's and the theme's design.icon travel with the deck's design.
 */
export function iconChipLevels(slide, slideIndex, iconPath) {
  const prefix = `slides.${slideIndex}`;
  if (!iconPath.startsWith(`${prefix}.`) && iconPath !== prefix) return undefined;
  const looks = {}, steps = iconPath.slice(prefix.length + 1).split('.').slice(0, -2);
  let node = slide, at = prefix;
  if (isObject(slide?.design?.icon)) looks[`${prefix}.design`] = structuredClone(slide.design.icon);
  for (const step of steps) {
    node = Array.isArray(node) ? node[Number(step)] : node?.[step];
    at = `${at}.${step}`;
    if (!node || typeof node !== 'object') break;
    if (!Array.isArray(node) && isObject(node.icon)) looks[at] = structuredClone(node.icon);
  }
  return Object.keys(looks).length ? looks : undefined;
}

/** OPF 0.38: the `icon` at `iconPath` in the authored slide where it is written as an object ({ name, color, ... }), else undefined. */
export function writtenIcon(slide, slideIndex, iconPath) {
  const prefix = `slides.${slideIndex}`;
  if (!iconPath.startsWith(`${prefix}.`)) return undefined;
  let node = slide;
  for (const step of iconPath.slice(prefix.length + 1).split('.')) {
    node = Array.isArray(node) ? node[Number(step)] : node?.[step];
    if (node === undefined || node === null) return undefined;
  }
  return isObject(node) ? structuredClone(node) : undefined;
}

/** FR-12: the name of the group that holds a shape and its icon's glyph (`OPF shape <path> icon group`). */
export const shapeIconGroupName = (shapePath, part = 'icon') => `OPF shape ${shapePath} ${part} group`;

/**
 * FR-12: in a finished slide part, put each shape that has an icon (`OPF shape <path>`, its name in `shapes`) and the icon's glyph shapes
 * or picture written right after it (`OPF icon <path>.icon …`) into one p:grpSp (`OPF shape <path> icon group`), so they move together in
 * PowerPoint; a shape whose text runs along a curve is grouped with that text (`OPF curved text <path>`) the same way (`OPF shape <path> text
 * group`). The transform is the identity (chOff and chExt equal off and ext, the members' union): every member keeps its box and stays
 * an editable shape with its own name and tags.
 */
export function groupShapeIcons(xml, shapes) {
  if (!shapes?.size) return xml;
  let next = Math.max(0, ...[...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => Number(match[1]))) + 1;
  const nameOf = shape => shape.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1] ?? '';
  return xml.replace(/<p:(sp|pic)>[\s\S]*?<\/p:\1>(?:<p:(?:sp|pic)>[\s\S]*?<\/p:(?:sp|pic)>)*/g, run => {
    const members = run.match(/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g);
    let out = '';
    for (let index = 0; index < members.length; index++) {
      const name = nameOf(members[index]), path = name.startsWith('OPF shape ') ? name.slice('OPF shape '.length) : undefined;
      if (path === undefined || !shapes.has(path)) { out += members[index]; continue; }
      const group = [members[index]];
      const own = name => name.startsWith(`OPF icon ${path}.icon `) || name === curvedTextName(path);
      while (index + 1 < members.length && own(nameOf(members[index + 1]))) group.push(members[++index]);
      const boxes = group.map(shape => shape.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/)).filter(Boolean).map(match => match.slice(1).map(Number));
      if (group.length < 2 || !boxes.length) { out += group.join(''); continue; }
      const x = Math.min(...boxes.map(box => box[0])), y = Math.min(...boxes.map(box => box[1]));
      const cx = Math.max(...boxes.map(box => box[0] + box[2])) - x, cy = Math.max(...boxes.map(box => box[1] + box[3])) - y;
      out += `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${next++}" name="${shapeIconGroupName(path, group.some(shape => nameOf(shape).startsWith('OPF icon ')) ? 'icon' : 'text')}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>`
        + `<p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/><a:chOff x="${x}" y="${y}"/><a:chExt cx="${cx}" cy="${cy}"/></a:xfrm></p:grpSpPr>${group.join('')}</p:grpSp>`;
    }
    return out;
  });
}

const nameOfPart = part => part.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1] ?? '';
const escapeAttribute = value => value.replace(/[&<>"\r\n\t]/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\r': '&#13;', '\n': '&#10;', '\t': '&#9;'}[character]));
const BOX = /<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\s*\/>/;
/**
 * OPF 0.40: in a finished slide part, put each table that has icons in its cells (`tables`: frame name to table path) and those icons' shapes into
 * one p:grpSp named `<frame> group` at the table's place, so they move together. The transform is the identity. The frame drops the lock that
 * keeps a table out of a group. `alts` maps an icon's path to what it says, the description of its first shape.
 */
export function groupTableIcons(xml, tables, alts = new Map()) {
  if (!tables?.size) return xml;
  let next = Math.max(0, ...[...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => Number(match[1]))) + 1;
  const frames = [...xml.matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)].map(match => match[0]).filter(frame => tables.has(nameOfPart(frame)));
  for (const frame of frames) {
    const name = nameOfPart(frame), prefix = `OPF icon ${tables.get(name)}.`, icons = [], described = new Set();
    const rest = xml.replace(/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g, shape => {
      const own = nameOfPart(shape);
      if (!own.startsWith(prefix)) return shape;
      const path = own.slice('OPF icon '.length).replace(/\.icon .*$/, '.icon'), alt = alts.get(path);
      icons.push(alt === undefined || described.has(path) ? shape : shape.replace(/<p:cNvPr\b([^>]*?)(\/?)>/, (_match, attributes, close) => `<p:cNvPr${attributes.replace(/\s+descr="[^"]*"/, '')} descr="${escapeAttribute(alt)}"${close}>`));
      described.add(path);
      return '';
    });
    const boxes = [frame, ...icons].map(part => BOX.exec(part)?.slice(1).map(Number)).filter(Boolean);
    if (!icons.length || !boxes.length) continue;
    const x = Math.min(...boxes.map(box => box[0])), y = Math.min(...boxes.map(box => box[1]));
    const cx = Math.max(...boxes.map(box => box[0] + box[2])) - x, cy = Math.max(...boxes.map(box => box[1] + box[3])) - y;
    xml = rest.replace(frame, () => `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${next++}" name="${name} group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>`
      + `<p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/><a:chOff x="${x}" y="${y}"/><a:chExt cx="${cx}" cy="${cy}"/></a:xfrm></p:grpSpPr>`
      + `${frame.replace('<a:graphicFrameLocks noGrp="1"/>', '<a:graphicFrameLocks/>')}${icons.join('')}</p:grpSp>`);
  }
  return xml;
}

/** The members of each group whose name `pattern` matches back on the slide itself, where the group puts them (moved or resized as one), through `take(members, name)`. */
export function ungroupObjects(xml, pattern, take = members => members) {
  return xml.replace(/<p:grpSp>((?:(?!<p:grpSp>)[\s\S])*?)<\/p:grpSp>/g, (group, inner) => {
    if (!pattern.test(nameOfPart(inner))) return group;
    const properties = /^\s*<p:nvGrpSpPr>[\s\S]*?<\/p:nvGrpSpPr>\s*<p:grpSpPr\b[^>]*>[\s\S]*?<\/p:grpSpPr>/.exec(inner)?.[0];
    const own = properties && BOX.exec(properties)?.slice(1).map(Number), child = properties && /<a:chOff x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:chExt cx="(\d+)" cy="(\d+)"\s*\/>/.exec(properties)?.slice(1).map(Number);
    if (!own || !child || !child[2] || !child[3]) return group;
    const scaleX = own[2] / child[2], scaleY = own[3] / child[3], members = inner.slice(properties.length);
    return take(own.every((value, index) => value === child[index]) ? members
      : members.replace(new RegExp(BOX, 'g'), (_match, x, y, cx, cy) => `<a:off x="${Math.round(own[0] + (x - child[0]) * scaleX)}" y="${Math.round(own[1] + (y - child[1]) * scaleY)}"/><a:ext cx="${Math.round(cx * scaleX)}" cy="${Math.round(cy * scaleY)}"/>`), nameOfPart(inner));
  });
}

/** OPF 0.40: import: the members of each exported table-and-icons group back on the slide itself. */
export function ungroupTableIcons(xml) {
  return xml.includes('name="OPF table ') ? ungroupObjects(xml, /^OPF table \d+ group$/) : xml;
}

/** FR-12: whether a native group is an exported shape-and-icon group with an identity transform (its members keep their boxes). */
export function isShapeIconGroup(group) {
  if (!/^OPF shape .+ (?:icon|text) group$/.test(String(group?.['p:nvGrpSpPr']?.['p:cNvPr']?.name ?? ''))) return false;
  const xfrm = group?.['p:grpSpPr']?.['a:xfrm'];
  return ['x', 'y'].every(key => String(xfrm?.['a:off']?.[key]) === String(xfrm?.['a:chOff']?.[key]))
    && ['cx', 'cy'].every(key => String(xfrm?.['a:ext']?.[key]) === String(xfrm?.['a:chExt']?.[key]));
}
