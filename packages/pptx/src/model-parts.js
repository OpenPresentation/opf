// 3D models in PowerPoint. A model whose file the exporter has becomes PowerPoint's own 3D model (am3d:model3d), which turns by hand and which
// Morph turns between two slides that show the same file. Its still picture stands beside it for every program without 3D models, and the
// names of its parts are ordinary shapes. Works on the finished package parts, by shape name.
import {strFromU8, strToU8} from 'fflate';
import {MODEL_FOV} from '@openpresentation/opf/model-file';
import {attachTextTags, decodeTextTag} from './code-provenance.js';
import {XMLParser} from './xml.js';

const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const AM3D = 'http://schemas.microsoft.com/office/drawing/2017/model3d';
const RELATIONSHIP = 'http://schemas.microsoft.com/office/2017/06/relationships/model3d';
/** EMU in a metre: PowerPoint measures the scene of a model in them. */
const METRE = 36e6;
const MAX_RECORD_BYTES = 256 * 1024;
export const MODEL_TAG = 'OPF_MODEL_V1';

const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const canonical = value => JSON.stringify(value, (_key, item) => object(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
const hasData = value => /^data:/i.test(typeof value === 'string' ? value : value?.src ?? '');
const degrees = value => (((Math.round(value * 60000) % 21600000) + 21600000) % 21600000);
const RADIAN = Math.PI / 180;

/**
 * A view as the three angles of `am3d:rot`. The preview turns the model about its upright axis and then tilts it towards the camera; PowerPoint 16
 * turns it about x, then y, then z, so one tilt and one turn there take all three (measured from a model turned in PowerPoint).
 */
export function nativeRotation({turn, tilt}) {
  const [su, cu, st, ct] = [Math.sin(-turn * RADIAN), Math.cos(-turn * RADIAN), Math.sin(tilt * RADIAN), Math.cos(tilt * RADIAN)];
  // The same view has two forms; the one with x between -90 and 90 degrees is the one PowerPoint's own panel gives.
  const back = cu < 0 ? 180 : 0, y = Math.asin(Math.max(-1, Math.min(1, ct * su))) / RADIAN;
  return {ax: Math.atan2(st, ct * cu) / RADIAN + back, ay: back ? 180 - y : y, az: Math.atan2(st * su, cu) / RADIAN + back};
}

/** The view of `am3d:rot`: the side the camera sees. A roll about the line of sight, which OPF does not have, is left out. */
export function viewOfRotation(rotation) {
  // The camera's direction as the model has it is the last row of Rz Ry Rx, which z does not change.
  const [x, y] = ['ax', 'ay'].map(axis => Number(rotation?.[axis] ?? 0) / 60000 * RADIAN);
  const [right, up, front] = [-Math.sin(y), Math.cos(y) * Math.sin(x), Math.cos(y) * Math.cos(x)];
  return {turn: Math.atan2(right, front) / RADIAN, tilt: Math.asin(Math.max(-1, Math.min(1, up))) / RADIAN};
}

// The light of PowerPoint's own 3D models: a soft white with a warm, a cool and a violet lamp.
const lamp = ([r, g, b], strength, [x, y, z]) => `<am3d:ptLight rad="0"><am3d:clr><a:scrgbClr r="${r}" g="${g}" b="${b}"/></am3d:clr><am3d:intensity n="${strength}" d="1000000"/><am3d:pos x="${x}" y="${y}" z="${z}"/></am3d:ptLight>`;
const LIGHTS = '<am3d:ambientLight><am3d:clr><a:scrgbClr r="50000" g="50000" b="50000"/></am3d:clr><am3d:illuminance n="500000" d="1000000"/></am3d:ambientLight>'
  + lamp([100000, 75000, 50000], 9765625, [21959998, 70920001, 16344003]) + lamp([40000, 60000, 95000], 12250000, [-37964106, 51130435, 57631972]) + lamp([86837, 72700, 100000], 3125000, [-37739122, 58056624, -34769649]);

/**
 * The scene of one model: the camera of the preview, with the model at a size of about a metre, the same on every slide so that Morph
 * moves only the camera. The view stays inside the frame however the model is turned by hand (`winViewport`).
 */
export function modelScene({camera, file, frame, slideHeight, width, height, embed, picture, apart}) {
  const {min, max} = file.pose(0).bounds, size = Math.max(...max.map((value, axis) => value - min[axis]), 1e-9);
  const metres = Math.max(1, Math.round(1e6 / size)), scale = metres / 1e6, emu = value => Math.round(value * scale * METRE);
  // The preview's camera sees MODEL_FOV over the height of the slide; the model's own window is a part of it.
  const angle = 2 * Math.atan(Math.tan(MODEL_FOV * Math.PI / 360) * frame.height / slideHeight) * 180 / Math.PI;
  const [x, y, z] = camera.target, rotation = nativeRotation(camera);
  const move = apart ? `<am3d:extLst><a:ext uri="{9A65AA19-BECB-4387-8358-8AD5134E1D82}"><a3danim:embedAnim xmlns:a3danim="http://schemas.microsoft.com/office/drawing/2018/animation/model3d" animId="${file.apartIndex}"><a3danim:animPr length="${Math.round(file.apartSeconds * 1000)}"/></a3danim:embedAnim></a:ext></am3d:extLst>` : '';
  return `<am3d:model3d r:embed="${embed}"><am3d:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width}" cy="${height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></am3d:spPr>`
    + `<am3d:camera><am3d:pos x="0" y="0" z="${emu(camera.distance)}"/><am3d:up dx="0" dy="${METRE}" dz="0"/><am3d:lookAt x="0" y="0" z="0"/><am3d:perspective fov="${Math.round(angle * 60000)}"/></am3d:camera>`
    + `<am3d:trans><am3d:meterPerModelUnit n="${metres}" d="1000000"/><am3d:preTrans dx="${emu(-x)}" dy="${emu(-y)}" dz="${emu(-z)}"/><am3d:scale><am3d:sx n="1000000" d="1000000"/><am3d:sy n="1000000" d="1000000"/><am3d:sz n="1000000" d="1000000"/></am3d:scale><am3d:rot ax="${degrees(rotation.ax)}" ay="${degrees(rotation.ay)}" az="${degrees(rotation.az)}"/><am3d:postTrans dx="0" dy="0" dz="0"/></am3d:trans>`
    + `<am3d:raster rName="Office3DRenderer" rVer="16.0.8326"><am3d:blip r:embed="${picture}"/></am3d:raster>${move}<am3d:winViewport/>${LIGHTS}</am3d:model3d>`;
}

const slideNumber = path => Number(/^slides\.(\d+)\./.exec(path)?.[1]);

/**
 * The names under which Morph finds a model again on the next slide, and the slides that arrive with that move. `models` maps a shape name to
 * `{path, source, live}`.
 */
export function planModelMoves(models) {
  const names = new Map(), arrivals = new Set(), files = [], slides = new Map(), cameApart = new Set();
  for (const [, {path, source, live, apart}] of models) if (live && apart) cameApart.add(`${slideNumber(path)} ${source}`);
  // PowerPoint 16: a Morph that starts at a model in parts keeps it in parts until its end, and then it jumps together. So after each slide that
  // took a model apart it goes by a new name: a Morph the deck itself asks for then fades it in, and the slide gets none of ours.
  const after = (slide, source) => [...cameApart].filter(key => key.endsWith(` ${source}`) && Number.parseInt(key, 10) < slide).length;
  for (const [name, {path, source, live}] of models) {
    if (!live) continue;
    const slide = slideNumber(path), own = slides.get(slide) ?? new Map(), count = (own.get(source) ?? 0) + 1;
    if (!files.includes(source)) files.push(source);
    own.set(source, count);
    slides.set(slide, own);
    names.set(name, `!!3D model ${files.indexOf(source) + 1}${count > 1 ? `-${count}` : ''}${after(slide, source) ? ` ${after(slide, source) + 1}` : ''}`);
  }
  for (const [slide, own] of slides) if ([...own.keys()].some(source => slides.get(slide - 1)?.has(source) && !cameApart.has(`${slide - 1} ${source}`))) arrivals.add(slide);
  return {names, arrivals};
}

/**
 * Replace the still picture of each live model by the model with that picture as its fallback. `models` maps a shape name to
 * `{source, bytes, file, camera, frame, slideHeight, apart, live}`; equal files share one part, which Morph needs.
 */
export function writeModels(entries, models, names) {
  const parts = new Map();
  for (const path of Object.keys(entries).filter(part => /^ppt\/slides\/slide\d+\.xml$/.test(part)).sort()) {
    const links = new Map(), before = strFromU8(entries[path]);
    if (![...names.keys()].some(name => before.includes(`name="${name}"`))) continue;
    const xml = before.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, picture => {
      const head = /<p:cNvPr\b[^>]*>/.exec(picture)?.[0] ?? '', name = /\bname="([^"]*)"/.exec(head)?.[1], model = models.get(name);
      if (!model?.live) return picture;
      if (!parts.has(model.source)) {
        parts.set(model.source, `opfModel${parts.size + 1}.glb`);
        entries[`ppt/media/${parts.get(model.source)}`] = model.bytes;
      }
      const file = parts.get(model.source);
      if (!links.has(file)) links.set(file, `rIdOpfModelFile${links.size + 1}`);
      const [, x, y] = /<a:off x="(-?\d+)" y="(-?\d+)"/.exec(picture), [, width, height] = /<a:ext cx="(\d+)" cy="(\d+)"/.exec(picture), still = /<a:blip\b[^>]*r:embed="([^"]+)"/.exec(picture)[1];
      const named = head.replace(/\bname="[^"]*"/, `name="${names.get(name)}"`).replace(/\s*\/?>$/, '/>'), own = /<p:nvPr\s*\/>|<p:nvPr>[\s\S]*?<\/p:nvPr>/.exec(picture)?.[0] ?? '<p:nvPr/>';
      const scene = modelScene({...model, width, height, embed: links.get(file), picture: still});
      return `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice xmlns:am3d="${AM3D}" Requires="am3d"><p:graphicFrame><p:nvGraphicFramePr>${named}<p:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></p:cNvGraphicFramePr>${own}</p:nvGraphicFramePr><p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${width}" cy="${height}"/></p:xfrm>`
        + `<a:graphic><a:graphicData uri="${AM3D}">${scene}</a:graphicData></a:graphic></p:graphicFrame></mc:Choice><mc:Fallback>${picture.replace(/(<p:cNvPr\b[^>]*?\bname=")[^"]*"/, `$1${names.get(name)}"`)}</mc:Fallback></mc:AlternateContent>`;
    });
    if (!links.size) continue;
    entries[path] = strToU8(xml);
    const relationships = path.replace('/slides/', '/slides/_rels/') + '.rels';
    entries[relationships] = strToU8(strFromU8(entries[relationships]).replace('</Relationships>', `${[...links].map(([file, id]) => `<Relationship Id="${id}" Type="${RELATIONSHIP}" Target="../media/${file}"/>`).join('')}</Relationships>`));
  }
  if (parts.size) {
    const types = strFromU8(entries['[Content_Types].xml']);
    if (!/Extension="glb"/i.test(types)) entries['[Content_Types].xml'] = strToU8(types.replace(/<Default\b/, '<Default Extension="glb" ContentType="model/gltf.binary"/><Default'));
  }
}

/**
 * What a PowerPoint file keeps of a model, so that import gives back the block: `{v, role: 'model', path, model, embedded?, assets?, seen}`.
 * A source inside the deck (a data URI) is not repeated: the file is in the package (`embedded`). `seen` are the parts whose label is drawn.
 */
export function modelRecord(value, path, assets = {}, {seen, turn, tilt}) {
  const record = {v: 1, role: 'model', path, seen, turn: degrees(-turn), tilt: degrees(tilt), model: object(value) ? {...value} : {src: value}}, used = {};
  for (let source = record.model.src, depth = 0; typeof source === 'string' && depth < 8; depth++) {
    if (hasData(source)) { record.embedded = true; delete record.model.src; Object.keys(used).forEach(id => delete used[id]); break; }
    if (!source.startsWith('asset:')) break;
    const id = source.slice(6), asset = Object.hasOwn(assets, id) ? assets[id] : undefined;
    if (asset === undefined || Object.hasOwn(used, id)) return undefined;
    used[id] = asset;
    source = typeof asset === 'string' ? asset : asset?.src;
  }
  if (hasData(record.model.preview)) delete record.model.preview;
  if (Object.keys(used).length) record.assets = used;
  return JSON.stringify(record).length > MAX_RECORD_BYTES ? undefined : record;
}

/** Tag the models' pictures and the shapes of their labels. `keyFor(part, relationship id)` is the key of a picture's file. */
export function tagModels(entries, records, keyFor) {
  if (!records.size) return;
  const found = new Map(records);
  for (const part of Object.keys(entries).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path)))
    for (const [picture] of strFromU8(entries[part]).matchAll(/<p:pic>[\s\S]*?<\/p:pic>/g)) {
      const name = /<p:cNvPr\b[^>]*\bname="([^"]+)"/.exec(picture)?.[1], record = records.get(name);
      if (record) found.set(name, {...record, still: keyFor(part, /<a:blip\b[^>]*r:embed="([^"]+)"/.exec(picture)[1])});
    }
  attachTextTags(entries, found, MODEL_TAG, 'opfModel', '3D model', {pictures: true});
}

function recordOf(properties, relationships, entries) {
  const tags = [];
  for (const link of array(properties?.['p:custDataLst']?.['p:tags'])) {
    const part = entries[relationships.get(link['r:id'])?.path];
    try { if (part) tags.push(...array(parser.parse(strFromU8(part))['p:tagLst']?.['p:tag'])); } catch { /* read as an ordinary object */ }
  }
  const own = tags.filter(tag => String(tag.name ?? '').toUpperCase() === MODEL_TAG);
  try { return own.length === 1 ? decodeTextTag(own[0].val) : undefined; } catch { return undefined; }
}

const base64 = bytes => { let text = ''; for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768)); return btoa(text); };
const near = (a, b) => { const gap = Math.abs(a - b) % 21600000; return Math.min(gap, 21600000 - gap) < 600; };
const signed = angle => { const value = Math.round(angle / 6000) / 10; return value > 180 ? Math.round((value - 360) * 10) / 10 : value; };

/** The `am3d:model3d` of a graphic frame, or undefined. */
export const modelOfFrame = frame => frame?.['a:graphic']?.['a:graphicData']?.['am3d:model3d'];

/**
 * The 3D models of one imported slide: `{frames: Map<index of the mc:AlternateContent, payload>, pictures: Map<index, payload>, signs: Map<index of the shape, payload>,
 * shapes: Set<index>, names: Map<exported name, source key>, assets}`. A tagged model is its block again, with the turn, the description and the labels it now has;
 * one of another author becomes a block with its file inside. `readable(bytes)` says whether OPF reads a file.
 */
export function importModels({alternates, pictures, shapes, textOf, registry = {}, relationships, entries, slideIndex, keyOf, readable, valid, report}) {
  const found = {frames: new Map(), pictures: new Map(), signs: new Map(), shapes: new Set(), names: new Map(), assets: {}}, restored = new Map(), labels = new Map();
  for (const [index, shape] of shapes.entries()) {
    const record = recordOf(shape?.['p:nvSpPr']?.['p:nvPr'], relationships, entries);
    if (record?.v === 1 && record.role === 'label' && typeof record.path === 'string') labels.set(index, record);
  }
  const texts = path => new Map([...labels].filter(([, label]) => label.path === path && label.shape === 'text').map(([index, label]) => [label.part, textOf(index).trim()]));
  const conflict = record => Object.entries(record.assets ?? {}).some(([id, asset]) => Object.hasOwn(registry, id) && canonical(registry[id]) !== canonical(asset));
  const restore = (record, {bytes, scene, alt}) => {
    if (record?.v !== 1 || record.role !== 'model' || !object(record.model) || !Array.isArray(record.seen)) return undefined;
    const model = {...record.model};
    if (record.embedded) { if (!bytes) return undefined; model.src = `data:model/gltf-binary;base64,${base64(bytes)}`; }
    if (conflict(record)) return undefined;
    // What was changed in PowerPoint wins: the words of a label or a label that is gone, and the side the model is seen from.
    if (object(model.labels)) {
      const now = texts(record.path);
      model.labels = Object.fromEntries(Object.entries(model.labels).flatMap(([part, text]) => !record.seen.includes(part) ? [[part, text]] : now.get(part) ? [[part, now.get(part)]] : []));
      if (!Object.keys(model.labels).length) delete model.labels;
    }
    const turn = scene?.['am3d:trans']?.['am3d:rot'];
    if (turn) {
      const now = viewOfRotation(turn), x = degrees(now.tilt), y = degrees(-now.turn);
      if (!near(x, record.tilt) || !near(y, record.turn)) model.view = {...(object(model.view) ? model.view : {}), turn: signed(degrees(now.turn)), tilt: Math.max(-89, Math.min(89, signed(x)))};
    }
    if (typeof alt === 'string' && alt !== '' && typeof model.alt === 'string' && alt !== model.alt) model.alt = alt;
    const payload = {type: 'model', model: Object.keys(model).length === 1 ? model.src : model};
    if (!valid(payload, record.assets ?? {})) return undefined;
    Object.assign(found.assets, record.assets);
    Object.assign(registry, record.assets);
    return payload;
  };
  const keep = (record, payload, source) => { restored.set(record.path, payload); found.names.set(`OPF media ${record.path} frame`, source); };
  for (const [index, alternate] of alternates.entries()) {
    const frame = array(alternate?.['mc:Choice']).map(node => node?.['p:graphicFrame']).find(modelOfFrame);
    if (!frame) continue;
    const scene = modelOfFrame(frame), properties = frame['p:nvGraphicFramePr'], alt = properties?.['p:cNvPr']?.descr, bytes = entries[relationships.get(scene['r:embed'])?.path];
    const record = recordOf(properties?.['p:nvPr'], relationships, entries), own = restore(record, {bytes, scene, alt});
    if (own) { found.frames.set(index, own); keep(record, own, `alt:${index}`); continue; }
    if (record) report({code: 'model-provenance-changed', path: `slides.${slideIndex}.models.${index}`, message: 'A 3D model was read from its PowerPoint form because its OPF record is not valid here.'});
    if (!bytes || !readable(bytes)) continue;
    const turn = scene['am3d:trans']?.['am3d:rot'], now = viewOfRotation(turn), x = signed(degrees(now.tilt)), y = signed(degrees(now.turn));
    const payload = {type: 'model', model: {src: `data:model/gltf-binary;base64,${base64(bytes)}`, ...(alt ? {alt} : {}), view: {turn: y, tilt: Math.max(-89, Math.min(89, x))}}};
    if (!valid(payload, {})) continue;
    report({code: 'model-adapted', path: `slides.${slideIndex}.models.${index}`, message: 'The 3D model is seen from the side it has in PowerPoint; how close the camera stands is not read.'});
    found.frames.set(index, payload);
  }
  // A program without 3D models saves the picture alone.
  for (const [index, picture] of pictures.entries()) {
    const properties = picture?.['p:nvPicPr'], record = recordOf(properties?.['p:nvPr'], relationships, entries);
    if (!record || record.still === undefined || keyOf(picture['p:blipFill']?.['a:blip']?.['r:embed']) !== record.still) continue;
    const own = restore(record, {alt: properties?.['p:cNvPr']?.descr});
    if (own) { found.pictures.set(index, own); keep(record, own, `pic:${index}`); }
  }
  // The sign that stands for a model without its file.
  for (const [index, shape] of shapes.entries()) {
    const record = recordOf(shape?.['p:nvSpPr']?.['p:nvPr'], relationships, entries), own = record?.role === 'model' ? restore(record, {alt: textOf(index).trim()}) : undefined;
    if (own) { found.signs.set(index, own); keep(record, own, `sp:${index}`); }
  }
  for (const [index, label] of labels) if (restored.has(label.path) || label.shape !== 'text') found.shapes.add(index);
  return found;
}
