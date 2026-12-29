// SH-05: what the importer settles about the shapes it read, once the document's own colors can be resolved and the content form is
// rebuilt: the values that are only the theme style's (the fill, line, shadow and text color a style gives, which the exporter writes out
// explicitly) go back to absent, and the overlay shapes and connectors are assembled into `slide.shapes` in the order they were drawn.
import {OVERLAY_EDGES, blockSettings, overlayIssues, slideBlockIds, isShapeBlock, shapeStyleLook, shapeTextColor} from '@openpresentation/opf/composition';
import {logicalProvenancePath} from './legacy-tags.js';
import {EFFECT_DEFAULTS} from './effects.js';
import {ROOT_PAYLOAD_FIELDS, TYPOGRAPHY, blockTypography, restoreTypography} from './content-topology.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isGroup = block => object(block) && (block.type === 'group' || (block.type === undefined && Array.isArray(block.blocks)));
const hex6 = value => typeof value === 'string' && /^#[0-9a-f]{6}/i.test(value) ? value.slice(0, 7).toUpperCase() : undefined;
const isColor = value => typeof value === 'string' || (object(value) && value.color !== undefined && value.gradient === undefined && value.pattern === undefined);

/** The shape blocks of a slide, in content order (blocks and groups depth first). */
function* shapeBlocks(slide) {
  const walk = function* (block) {
    if (!object(block)) return;
    if (isGroup(block)) { for (const child of Array.isArray(block.blocks) ? block.blocks : []) yield* walk(child); return; }
    if (block.image === undefined && isShapeBlock(block)) yield block;
  };
  if (Array.isArray(slide.blocks)) for (const block of slide.blocks) yield* walk(block);
}

const near = (a, b, tolerance = 0.01) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tolerance;

// Runs of a shape's text without what composition draws by itself: the text color a reading shape gets, and the intense style's bold.
function settleText(shape, same, resolve, style, look) {
  if (shape.text === undefined || !Array.isArray(shape.text)) return;
  const fill = shape.fill ?? look.fill;
  const middle = stops => stops[Math.floor((stops.length - 1) / 2)]?.color;
  const backdrop = fill === 'none' ? undefined : isColor(fill) ? fill : fill?.gradient ? middle(fill.gradient.stops) : fill?.pattern ? fill.pattern.backgroundColor ?? 'background' : undefined;
  const background = hex6(resolve('background')), text = hex6(resolve('text')), preferred = hex6(resolve(look.text));
  const under = backdrop === undefined ? background : hex6(resolve(backdrop));

  const expected = under && preferred && text && background ? shapeTextColor(under, preferred, text, background)?.toUpperCase() : undefined;
  const runs = shape.text.map(run => {
    if (!object(run)) return run;
    const next = {...run};
    if (expected && typeof next.color === 'string' && next.color.length <= 7 && hex6(resolve(next.color)) === expected) delete next.color;
    if (style === 'intense' && next.bold === true) delete next.bold;
    return Object.keys(next).length === 1 && typeof next.text === 'string' ? next.text : next;
  });
  shape.text = runs.every(run => typeof run === 'string') ? runs.join('') : runs;
}

/** Remove what a theme style gives from one shape (an overlay shape or a shape block), and its effects' defaults. */
export function settleShape(shape, resolve) {
  const style = shape.style ?? 'moderate';
  const look = shapeStyleLook(style);
  const same = (a, b) => { const x = resolve(a), y = resolve(b); return x !== undefined && y !== undefined && x.toUpperCase() === y.toUpperCase(); };
  // The fill.
  if (shape.fill === 'none') { if (look.fill === 'none') delete shape.fill; }
  else if (isColor(shape.fill) && look.fill !== 'none' && same(shape.fill, look.fill)) delete shape.fill;
  // The line.
  const stroke = shape.stroke;
  if (stroke === 'none') { if (!look.stroke) delete shape.stroke; }
  else if (object(stroke)) {
    const color = look.stroke?.color ?? (style === 'none' ? 'text' : {color: 'accent1', darken: 0.5}), width = look.stroke?.width ?? 4 / 3;
    if (stroke.color !== undefined && !stroke.gradient && same(stroke.color, color)) delete stroke.color;
    if (near(stroke.width, width, 0.02)) delete stroke.width;
    if (look.stroke && !Object.keys(stroke).length) delete shape.stroke;
  }
  // The effects: the intense style's own soft shadow, and each default value.
  if (style === 'intense' && shape.shadow === 'soft') delete shape.shadow;
  for (const key of ['shadow', 'innerShadow', 'glow', 'reflection']) {
    const value = shape[key], defaults = EFFECT_DEFAULTS[key];
    if (!object(value) || !defaults) continue;
    for (const [name, standard] of Object.entries(defaults)) {
      if (value[name] === undefined) continue;
      if (name === 'color' ? same(value.color, standard) : near(value[name], standard, 0.01)) delete value[name];
    }
    if (key === 'shadow' && value.size === 1) delete value.size;
  }
  settleText(shape, same, resolve, style, look);
}

/** Settle the shape blocks and the overlay shapes of every slide (`slide.shapes` as assembled). `resolveFor(slide)` gives `resolve(ref)`: the color a ColorRef is in the slide. */
export function restoreShapes(imported, resolveFor) {
  for (const slide of imported.slides) {
    const resolve = resolveFor(slide, imported.slides.indexOf(slide));
    for (const block of shapeBlocks(slide)) settleShape(block, resolve);
    for (const entry of slide.shapes ?? []) {
      if (!object(entry)) continue;
      if (entry.connector) {
        const stroke = entry.stroke;
        if (object(stroke)) {
          const own = resolve(stroke.color), standard = resolve('text');
          if (stroke.color !== undefined && !stroke.gradient && own !== undefined && standard !== undefined && own.toUpperCase() === standard.toUpperCase()) delete stroke.color;
          if (near(stroke.width, 2, 0.02)) delete stroke.width;
          if (stroke.join === 'round') delete stroke.join;
          if (!Object.keys(stroke).length) delete entry.stroke;
        }
      } else settleShape(entry, resolve);
    }
  }
}

const slug = name => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'shape';
const MAX_OVERLAYS = 1000;
const MAX_ID = 256;
const MAX_CUT = 20000;
const clone = value => JSON.parse(JSON.stringify(value));
/** Runs with, of size and face, only the `keys` their text stated. */
const withKeys = (text, keys) => !Array.isArray(text) ? text : text.map(run => {
  if (!object(run)) return run;
  const own = {...run};
  for (const key of ['fontSize', 'fontFamily']) if (!keys.includes(key)) delete own[key];
  return Object.keys(own).length === 1 ? own.text : own;
});

/**
 * The record an exported slide stores for its overlay: `[[index, {id?, at?}]]`, one row per entry of `slide.shapes` that has an id (a connector
 * names its ends by it) or is placed against a block (`at`: the native shape holds only the frame it was composed at). No words, only names
 * and numbers; undefined when no entry has either. An entry cut along its block (`at.clip`) also records the shape it was cut from (`cut`),
 * since the native outline is what the cut left, and the only member of a `group` its name, since a native group holds two or more.
 */
export function overlayRecord(slide) {
  const rows = [], layerOf = entry => entry.layer === 'back' && !object(entry.connector) ? 'back' : 'front';
  const groupSize = entry => slide.shapes.filter(other => object(other) && other.group === entry.group && layerOf(other) === layerOf(entry)).length;
  (Array.isArray(slide?.shapes) ? slide.shapes : []).forEach((entry, index) => {
    if (!object(entry)) return;
    const row = {};
    if (typeof entry.id === 'string' && entry.id.length <= MAX_ID) row.id = entry.id;
    if (entry.layer === 'back') row.layer = 'back';
    // FR-13: the overlay's own typography (fontWeight, letterSpacing, caps, lineHeight, paragraphSpacing); its runs carry the look natively.
    const typo = blockTypography(entry);
    if (typo) row.typo = typo;
    // Which of size and face the text states on its runs: the export writes both on every run, so the native text cannot tell.
    const sized = ['fontSize', 'fontFamily'].filter(key => Array.isArray(entry.text) && entry.text.some(run => run?.[key] !== undefined));
    if (sized.length) row.sized = sized;
    const {adjust} = object(entry.connector) ? blockSettings(entry) : {};
    if (object(adjust) && Object.values(adjust).every(Number.isFinite)) row.adjust = clone(adjust);
    if (object(entry.at) && typeof entry.at.block === 'string' && entry.at.block.length <= MAX_ID) row.at = clone(entry.at);
    if (row.at?.clip === true && entry.image === undefined) {
      const flat = blockSettings(entry), ends = object(flat.stroke) ? Object.fromEntries(['start', 'end'].filter(key => flat.stroke[key] !== undefined).map(key => [key, clone(flat.stroke[key])])) : {};
      row.cut = {...Object.fromEntries(['shape', 'path', 'adjust'].filter(key => flat[key] !== undefined).map(key => [key, clone(flat[key])])), ...ends};
      if (JSON.stringify(row.cut).length > MAX_CUT) delete row.cut;
    }
    if (typeof entry.group === 'string' && entry.group.length <= MAX_ID && groupSize(entry) === 1) row.group = entry.group;
    // A connector's sites are the pair that face each other unless it names them: which of the two it named (a row for every connector also says its route is the export's own, not PowerPoint's).
    if (object(entry.connector)) row.sites = [object(entry.connector.from) && entry.connector.from.site !== undefined ? 1 : 0, object(entry.connector.to) && entry.connector.to.site !== undefined ? 1 : 0];
    if (Object.keys(row).length) rows.push([index, row]);
  });
  return rows.length && rows.length <= MAX_OVERLAYS ? rows : undefined;
}

/** Throws when `value` is not a well-formed overlay record (untrusted input). Returns it otherwise. */
export function validateOverlayRecord(value) {
  if (!Array.isArray(value) || !value.length || value.length > MAX_OVERLAYS) throw Error('Invalid overlay record.');
  let previous = -1;
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 2 || !Number.isSafeInteger(row[0]) || row[0] <= previous || !object(row[1]) || !Object.keys(row[1]).length) throw Error('Invalid overlay record row.');
    previous = row[0];
    const {id, at, sites, layer, adjust, typo, sized, cut, group, ...rest} = row[1];
    if (group !== undefined && (typeof group !== 'string' || !group || group.length > MAX_ID)) throw Error('Invalid overlay group.');
    if (cut !== undefined && (!object(cut) || at?.clip !== true || JSON.stringify(cut).length > MAX_CUT || Object.keys(cut).some(key => !['shape', 'path', 'adjust', 'start', 'end'].includes(key)))) throw Error('Invalid overlay cut.');
    if (sized !== undefined && (!Array.isArray(sized) || !sized.length || new Set(sized).size !== sized.length || !sized.every(key => ['fontSize', 'fontFamily'].includes(key)))) throw Error('Invalid overlay text sizes.');
    if (typo !== undefined && (!object(typo) || !Object.keys(typo).length || Object.entries(typo).some(([key, value]) => !TYPOGRAPHY[key]?.(value)))) throw Error('Invalid overlay typography.');
    if (adjust !== undefined && (!object(adjust) || !Object.values(adjust).every(Number.isFinite))) throw Error('Invalid overlay adjust.');
    if (layer !== undefined && layer !== 'back') throw Error('Invalid overlay layer.');
    if (sites !== undefined && (!Array.isArray(sites) || sites.length !== 2 || !sites.every(site => site === 0 || site === 1))) throw Error('Invalid overlay connector sites.');
    if (Object.keys(rest).length || (id !== undefined && (typeof id !== 'string' || !id || id.length > MAX_ID))) throw Error('Invalid overlay record entry.');
    if (at !== undefined && (!object(at) || typeof at.block !== 'string' || !at.block || at.block.length > MAX_ID || !OVERLAY_EDGES.includes(at.edge)
      || Object.keys(at).some(key => !['block', 'edge', 'offset', 'width', 'height', 'widthPx', 'heightPx', 'point', 'series', 'column', 'row', 'clip'].includes(key)) || ['offset', 'width', 'height', 'widthPx', 'heightPx'].some(key => at[key] !== undefined && !Number.isFinite(at[key])))) throw Error('Invalid overlay anchor.');
    const pointKey = key => typeof key === 'string' && key.length > 0 || Number.isSafeInteger(key) && key >= 0;
    if (at && (at.point !== undefined && !pointKey(at.point) || at.series !== undefined && (!pointKey(at.series) || at.point === undefined))) throw Error('Invalid chart point anchor.');
    if (at && (['column', 'row'].some(key => at[key] !== undefined && (!pointKey(at[key]) || at.point !== undefined)) || at.clip !== undefined && typeof at.clip !== 'boolean')) throw Error('Invalid table cell anchor.');
  }
  return value;
}

/** The ids a slide's blocks, groups and overlay shapes already use. */
function usedIds(slide) {
  const ids = new Set();
  const walk = block => {
    if (!object(block)) return;
    if (typeof block.id === 'string') ids.add(block.id);
    if (Array.isArray(block.blocks)) block.blocks.forEach(walk);
  };
  if (Array.isArray(slide.blocks)) slide.blocks.forEach(walk);
  for (const entry of slide.shapes ?? []) if (typeof entry?.id === 'string') ids.add(entry.id);
  return ids;
}

// The block (or group) a native shape's name points at in the rebuilt slide: `OPF shape slides.0.blocks.1.shape` and `OPF card slides.0.blocks.1.text`
// name a block's item, whose block is the path before the field.
const PAYLOAD_SEGMENTS = new Set([...ROOT_PAYLOAD_FIELDS, 'shape', 'path']);
function blockAtName(slide, name) {
  const match = /^OPF (?:shape|card) slides\.\d+\.((?:[A-Za-z0-9+:_-]+\.)*[A-Za-z0-9+:_-]+)$/.exec(name);
  if (!match) return undefined;
  const current = logicalProvenancePath('slides.0.' + match[1]).slice('slides.0.'.length);
  let node = slide;
  for (const segment of current.split('.')) {
    if (PAYLOAD_SEGMENTS.has(segment) && node !== slide && !Array.isArray(node)) break;
    const next = Array.isArray(node) ? node[Number(segment)] : node?.[segment];
    if (!object(next) && !Array.isArray(next)) break;
    node = next;
  }
  return object(node) && node !== slide && !Array.isArray(node) ? node : undefined;
}

// The block a native shape or picture became (`key`: `sp:N` or `pic:N`, the importer's own): the flat block that read it, and where the rebuilt
// content put that block (`paths`: flat index to path), or the flat block itself when the content was not rebuilt.
function blockAtKey(slide, context, key, paths) {
  const flat = key === undefined ? -1 : (context?.signalSources?.blocks ?? []).findIndex(block => block.sources?.includes(key));
  if (flat < 0) return undefined;
  if (!paths) return object(slide.blocks?.[flat]) && !isGroup(slide.blocks[flat]) ? slide.blocks[flat] : undefined;
  const path = paths.get(flat);
  if (typeof path !== 'string') return undefined;
  let node = slide;
  for (const segment of path.split('.')) node = Array.isArray(node) ? node[Number(segment)] : node?.[segment];
  return object(node) && !isGroup(node) ? node : undefined;
}

/**
 * Put the overlay shapes and connectors a slide's native shapes were into `slide.shapes`, in the order they were drawn. A connector whose
 * two ends are connected to shapes the importer knows (overlay shapes, or blocks of the rebuilt content, found by the exported names) is a
 * connector bound to them by id; a connector with a free end is a line shape. `contexts[i].shapeImport` is the state importNativeShape kept,
 * `restored[i]` whether the slide's content form was rebuilt from the stored record (the names of exported shapes then point at the blocks),
 * and `records[i]` the stored overlay record (ids and anchors) while the slide's native structure is as it was exported.
 */
export function assembleOverlayShapes(imported, contexts, restored, records = [], contentPaths = [], report = () => {}) {
  // Slide and payload ids are unique in the whole presentation, so a generated id avoids every slide's ids, not only its own slide's
  // (opf#1103: a copy re-saved by another app keeps no stored ids, and two slides' connected blocks were both named `blocks-0-shape`).
  const taken = new Set();
  for (const slide of imported.slides) {
    if (typeof slide?.id === 'string') taken.add(slide.id);
    for (const id of usedIds(slide)) taken.add(id);
  }
  imported.slides.forEach((slide, index) => {
    const state = contexts[index]?.shapeImport;
    if (!state || (!state.overlays.length && !state.connectors.length)) return;
    const unique = name => { let id = slug(name), n = 1; while (taken.has(id)) id = `${slug(name)}-${++n}`; taken.add(id); return id; };
    const rows = new Map(records[index] ?? []);
    // The stored ids come first, so a generated one never takes a stored one's name.
    for (const item of [...state.overlays, ...state.connectors]) {
      const row = item.index !== undefined ? rows.get(item.index) : undefined;
      if (row?.id !== undefined && !taken.has(row.id)) { taken.add(row.id); item.id = row.id; }
    }
    const overlays = new Map(state.overlays.map(overlay => [overlay.nativeId, overlay]));
    const endOf = nativeId => {
      const overlay = overlays.get(nativeId);
      if (overlay) { overlay.entry.id ??= overlay.id ?? unique(overlay.name); return overlay.entry.id; }
      const name = state.names.get(nativeId);
      const block = (restored[index] && name ? blockAtName(slide, name) : undefined) ?? blockAtKey(slide, contexts[index], state.keys.get(nativeId), contentPaths[index]);
      if (block) { block.id ??= unique(name?.replace(/^OPF \w+ slides\.\d+\./, '') ?? 'block'); return block.id; }
      return undefined;
    };
    const entries = [];
    for (const overlay of state.overlays) {
      const row = overlay.index !== undefined ? rows.get(overlay.index) : undefined;
      const entry = overlay.entry;
      if (overlay.id !== undefined) entry.id = overlay.id;
      if (row?.layer === 'back' || !records[index] && overlay.behind) entry.layer = 'back';
      if (row?.sized !== undefined && entry.text !== undefined) entry.text = withKeys(overlay.sizedText?.() ?? entry.text, row.sized);
      if (row?.typo !== undefined) restoreTypography(entry, row.typo);
      // An anchor returns only where the block it names is there: the native frame is where composition put the shape.
      if (row?.at !== undefined && slideBlockIds(slide, 'slides.' + index).has(row.at.block)) {
        const current = {...slide, shapes: [{...entry, at: row.at}]};
        delete current.shapes[0].x; delete current.shapes[0].y; delete current.shapes[0].width; delete current.shapes[0].height;
        const named = row.at.point !== undefined || row.at.column !== undefined || row.at.row !== undefined;
        if (!named || !overlayIssues(current, 'slides.' + index, imported).some(issue => issue.code === 'shape-anchor-missing')) {
          delete entry.x; delete entry.y; delete entry.width; delete entry.height; entry.at = clone(row.at);
          if (row.cut !== undefined) {
            const {start, end, ...geometry} = clone(row.cut);
            delete entry.shape; delete entry.path; delete entry.adjust;
            Object.assign(entry, geometry);
            if (object(entry.stroke)) Object.assign(entry.stroke, {...(start !== undefined ? {start} : {}), ...(end !== undefined ? {end} : {})});
            overlay.uncut = true;
          }
        } else report({code: 'shape-property-dropped', path: 'slides.' + index + '.shapes.' + overlay.index, ...(row.at.point === undefined ? {property: 'table cell anchor', message: 'The saved table row or column no longer exists in the current native table; the current native shape position was kept.'} : {property: 'chart point anchor', message: 'The saved chart point no longer exists in the current native chart; the current native shape position was kept.'})});
      }
      if (row?.group !== undefined) entry.group = row.group;
      if (!overlay.uncut) for (const report of overlay.cutReports ?? []) report();
      entries.push({z: overlay.z, entry});
    }
    for (const connector of state.connectors) {
      const {read, free} = connector;
      const from = read.from && endOf(read.from.id), to = read.to && endOf(read.to.id);
      // OPF's connector draws the presets with up to three segments; a longer route PowerPoint drew (curvedConnector4, bentConnector5 and the like) stays a shape with its preset and adjust values, which draws it as it was.
      if (from && to && read.route && from !== to && !/Connector[45]$/.test(read.preset)) {
        const {stroke, alt, decorative, hidden} = read.shape.fields;
        const row = connector.index !== undefined ? rows.get(connector.index) : undefined;
        // The route PowerPoint drew is kept as `adjust`; the export's own connector recomputes the same route, so it states none.
        const kept = read.adjust !== undefined && !(connector.index !== undefined && records[index]);
        entries.push({z: connector.z, entry: {...(connector.id !== undefined ? {id: connector.id} : {}), ...(row?.adjust ? {adjust: row.adjust} : kept ? {adjust: read.adjust} : {}), connector: {from: row?.sites?.[0] === 0 ? from : {id: from, site: read.from.site}, to: row?.sites?.[1] === 0 ? to : {id: to, site: read.to.site}, ...(read.route !== 'straight' ? {route: read.route} : {}),},
          ...(stroke !== undefined ? {stroke} : {}), ...(alt !== undefined ? {alt} : {}), ...(decorative ? {decorative} : {}), ...(hidden ? {hidden} : {})}});
      } else entries.push({z: connector.z, entry: connector.id !== undefined ? {id: connector.id, ...free} : free});
    }
    entries.sort((a, b) => a.z - b.z);
    // A native group whose members are all overlay entries is their `group`, by its name (a second group of a name takes its own).
    const groupNames = new Set();
    for (const {name, members} of state.groups ?? []) {
      const own = entries.filter(item => members.includes(item.z));
      if (own.length < 2 || own.length !== members.length) continue;
      const layers = ['back', 'front'].filter(layer => own.some(item => (item.entry.layer === 'back' ? 'back' : 'front') === layer));
      let key = name, n = 1;
      while (layers.some(layer => groupNames.has(`${layer} ${key}`))) key = `${name} ${++n}`;
      for (const layer of layers) groupNames.add(`${layer} ${key}`);
      for (const item of own) item.entry.group = key;
    }
    slide.shapes = entries.map(item => item.entry);
  });
}
