// Run colors named by a reference (RR-08).
//
// A TextRun color may be a ColorRef: a `var:` variable, a color-scheme slot ('accent2') or a role ('primary'). The
// export resolves it (or writes the theme slot that holds the same color) and PowerPoint has no field for the name, so
// import used to return only the resolved hex. Two sources can name the reference again, and both are gated by the
// imported document's own color resolution: a name is restored only while it still resolves to the run's current color,
// so a color edited in PowerPoint keeps its edited value and nothing is invented.
//
// 1. Provenance (full mode): OPF_SLIDE_V1 `colors` = {n, at: [[slot, reference], ...]}. The slots are the text runs of the
//    slide's content in a fixed order (slideRunSlots: text runs, list item and description runs, the runs of a quote, metric or timeline; regions by name, then
//    blocks and groups in order, or the root payload). `n` is how many slots the authored slide had; the record is used only
//    when the imported slide has exactly that many, so a run can never be matched to another. It holds reference names
//    only, never words.
// 2. A slide with no OPF record (plain PPTX): a run painted with a bare a:schemeClr (no color transform) names that
//    theme slot ('accent2', 'dark1', 'hyperlink'), restored when the document's color scheme holds that exact color for
//    the slot. The exporter writes schemeClr only where the theme holds the color, so this is the same convention.

import {isNamedColor} from '@openpresentation/opf/composition';
import {ROOT_PAYLOAD_FIELDS} from './content-topology.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isGroup = block => object(block) && (block.type === 'group' || (block.type === undefined && Array.isArray(block.blocks)));
export const MAX_COLOR_SLOTS = 100000;

// A reference name: the schema's ColorRef forms other than a hex literal.
const REFERENCE = /^(?:var:[a-z][a-z0-9-]*|accent[1-6]|dark[12]|light[12]|hyperlink|followedHyperlink|primary|secondary|accent|background|surface|text|textSecondary|positive|negative|neutral|highlight|related|muted)$/;
export const isColorReference = value => typeof value === 'string' && REFERENCE.test(value);

/**
 * The payload objects of a slide in the fixed traversal order: blocks (groups depth first), else the slide's root payload. A 0.34 file's
 * cells (slide keys, walked by name) come back from import as blocks in that same order (content-topology `rebuildContent`).
 */
function* leaves(slide) {
  const walk = function* (block) {
    if (!object(block)) return;
    if (isGroup(block)) { for (const child of Array.isArray(block.blocks) ? block.blocks : []) yield* walk(child); return; }
    yield block;
  };
  if (Array.isArray(slide.blocks)) { for (const block of slide.blocks) yield* walk(block); return; }
  yield slide;
}

/** The text runs of the slide's text and list payloads, in order: an object (a run) or null (a plain string). */
// Proven scalar fragments occupy their original one logical slot during import;
// actual native run objects stay intact until color references have settled.
export function slideRunSlots(slide, scalarValues = null, scalarIndexes = null) {
  const slots = [];
  const runs = value => {
    if (scalarValues?.has(value)) { scalarIndexes?.add(slots.length); slots.push(null); return; }
    if (Array.isArray(value)) for (const run of value) slots.push(object(run) ? run : null);
    else if (typeof value === 'string') slots.push(null);
  };
  const texts = (owner, fields) => { if (object(owner)) for (const field of fields) if (Array.isArray(owner[field])) runs(owner[field]); };
  // FA-10: the heading group (tag, title, subtitle) comes first, when it is TextRun[].
  for (const field of ['tag', 'title', 'subtitle']) if (Array.isArray(slide[field])) runs(slide[field]);
  for (const leaf of leaves(slide)) {
    for (const field of ROOT_PAYLOAD_FIELDS) {
      const value = leaf[field];
      if (field === 'text') { if (Array.isArray(value)) runs(value); }
      else if (field === 'quote') texts(value, ['text', 'attribution', 'role', 'source']);
      else if (field === 'metric') texts(value, ['label', 'description']);
      else if (field === 'timeline') {
        texts(value, ['description']);
        const events = Array.isArray(value) ? value : value?.events;
        if (Array.isArray(events)) for (const event of events) texts(event, ['what', 'description']);
      }
      else if ((field === 'list' || field === 'bullets') && Array.isArray(value)) {
        for (const item of value) {
          if (Array.isArray(item) || typeof item === 'string') runs(item);
          else if (object(item)) { runs(item.text); runs(item.description); }
        }
      }
    }
  }
  return slots;
}

/** The record stored for an authored slide, or undefined when no run names a reference. */
export function runColorRecord(slide) {
  const slots = slideRunSlots(slide);
  if (slots.length > MAX_COLOR_SLOTS) return undefined;
  const at = [];
  slots.forEach((run, index) => { if (run && isColorReference(run.color)) at.push([index, run.color]); });
  return at.length ? {n: slots.length, at} : undefined;
}

/** Throws when `value` is not a well-formed colors record. */
export function validateRunColors(value) {
  if (!object(value) || !Number.isSafeInteger(value.n) || value.n < 1 || value.n > MAX_COLOR_SLOTS || !Array.isArray(value.at) || !value.at.length || value.at.length > value.n) throw Error('Invalid run colors record.');
  let previous = -1;
  for (const entry of value.at) {
    if (!Array.isArray(entry) || entry.length !== 2 || !Number.isSafeInteger(entry[0]) || entry[0] <= previous || entry[0] >= value.n || !isColorReference(entry[1])) throw Error('Invalid run color entry.');
    previous = entry[0];
  }
  return value;
}

function* markedRuns(value) {
  if (Array.isArray(value)) { for (const item of value) yield* markedRuns(item); return; }
  if (!object(value)) return;
  if (Object.hasOwn(value, '_opfScheme') || Object.hasOwn(value, '_opfInherited')) yield value;
  for (const item of Object.values(value)) if (item !== null && typeof item === 'object') yield* markedRuns(item);
}

/**
 * Restore run color references on `slides` (the imported document's slides). `info[i]` is
 * {record, structure, content}: the stored OPF_SLIDE_V1 value, whether the slide's arrangement matches it and whether its
 * content structure was restored from it, or undefined for an untagged slide. `resolve(slide, name)` returns the '#RRGGBB'
 * the name resolves to in the document (or undefined). Every transient `_opfScheme` marker is removed.
 * opf-pptx#212: a list run whose color import removed as the list's own (OPF_SLIDE_V1 listRuns) carries `_opfInherited`, that
 * color: a stored reference that resolves to it is restored (an authored `text` role equals the inherited color), and the
 * marker is removed; a run left with only its text becomes a plain string again.
 */
// Visit only real content leaves; metadata paths never address arbitrary objects.
function scalarTargets(slide, index, proof, report) {
  if (!(proof instanceof Map)) return [];
  const result = [], base = 'slides.' + index;
  const visit = (leaf, path) => {
    if (!object(leaf)) return;
    if (isGroup(leaf)) { (leaf.blocks ?? []).forEach((child, i) => visit(child, path + '.blocks.' + i)); return; }
    for (const field of ['list','bullets']) {
      if (!Array.isArray(leaf[field])) continue;
      for (const [item, role] of proof.get(path + '.' + field) ?? []) {
        if (item >= leaf[field].length) continue;
        const get = () => { const current = leaf[field][item]; return role === 'description' ? object(current) ? current.description : undefined : object(current) ? current.text : current; };
        const set = value => { const current = leaf[field][item]; if (role === 'description') { if (object(current)) current.description = value; } else if (object(current)) current.text = value; else leaf[field][item] = value; };
        if (typeof get() === 'string' || Array.isArray(get())) result.push({get, set});
      }
    }
  };
  if (Array.isArray(slide.blocks)) slide.blocks.forEach((block, i) => visit(block, base + '.blocks.' + i));
  else visit(slide, base);
  if (result.length !== [...proof.values()].reduce((n, entries) => n + entries.length, 0)) {
    report?.({code:'list-scalar-reference-changed',path:'slides.'+index,message:'Scalar source paths or item roles no longer match complete current list values; native run boundaries are retained.'});
    return [];
  }
  return result;
}

// A named color of the scheme is written lighter or darker where the fill under the text needs it (textColorContext). The file does not say
// which fill that was, so a stored name is also matched against the values it takes on every shade of gray: only the ground's luminance counts.
const GROUNDS = Array.from({length: 256}, (_, level) => '#' + level.toString(16).padStart(2, '0').toUpperCase().repeat(3));
const drawnOnSomeGround = (resolve, slide, name, hex) => isNamedColor(name) && GROUNDS.some(ground => resolve(slide, name, ground)?.toUpperCase() === hex);

export function restoreRunColors(slides, info, resolve, report) {
  slides.forEach((slide, index) => {
    const tag = info[index];
    const protectedValues=tag?.protectedValues??new Set();
    let scalars = tag?.structure && tag?.content ? scalarTargets(slide, index, tag.scalars, report).filter(target=>!protectedValues.has(target.get())) : [];
    const scalarValues = () => new Set(scalars.map(target => target.get()).filter(Array.isArray));
    const marked = [...markedRuns(slide)];
    const restoreName = (run, name, currentNative = false) => {
      if(protectedValues.has(run)&&!currentNative)return;
      const current = run.color ?? run._opfInherited;
      const hex = typeof current === 'string' && /^#[0-9a-f]{6}$/i.test(current) ? current.toUpperCase() : undefined;
      if (hex && (resolve(slide, name)?.toUpperCase() === hex || !currentNative && drawnOnSomeGround(resolve, slide, name, hex))) run.color = name;
    };
    if (tag?.record?.colors) {
      const {n, at} = tag.record.colors;
      // When the content form was not restored its own diagnostic says why, and the slots cannot be aligned.
      if (tag.structure && tag.content) {
        const scalarIndexes = new Set();
        let slots = slideRunSlots(slide, scalarValues(), scalarIndexes);
        if (at.some(([slot]) => scalarIndexes.has(slot))) {
          report?.({code:'list-scalar-reference-changed',path:'slides.'+index,message:'Scalar source intent conflicts with an authored run color slot; current native run boundaries are retained.'});
          scalars = []; slots = slideRunSlots(slide, null, null);
        }
        if (slots.length !== n) report({code: 'color-reference-changed', path: `slides.${index}`, message: `The slide's text runs no longer match the stored color references (${slots.length} runs now, ${n} at export), so the named run colors of slides.${index} (variables, scheme slots and roles) were not restored; the runs keep their resolved colors.`});
        else for (const [slot, name] of at) if (slots[slot]) restoreName(slots[slot], name);
      }
    }
    // V2 current-rich runs reject source/default replay, but a bare scheme slot
    // read from their CURRENT native fill remains evidence of that current role.
    // Other V1 runs retain the existing no-record-only native-slot behavior.
    for (const run of marked) if ((!tag?.record||protectedValues.has(run))&&typeof run._opfScheme==='string') restoreName(run,run._opfScheme,true);
    for (const run of marked) delete run._opfScheme;
    const inherited = new Set(marked.filter(run => Object.hasOwn(run, '_opfInherited')));
    for (const run of inherited) delete run._opfInherited;
    if (inherited.size) plainInheritedRuns(slide, new Set([...inherited].filter(run=>!protectedValues.has(run))));
    // Color slots settle first. Only proven scalar values with no rich property join.
    for (const target of scalars) { const value = target.get(); if (Array.isArray(value) && value.every(part => typeof part === 'string')) target.set(value.join('')); }
  });
}

// The list values of a slide in which a run of `runs` is left with only its text: that run becomes a string, and a value that
// is then one string is that string (the authored form; the run slots are unchanged).
function plainInheritedRuns(slide, runs) {
  const plain = value => {
    if (!Array.isArray(value) || !value.some(run => runs.has(run))) return value;
    const next = value.map(run => runs.has(run) && Object.keys(run).length === 1 ? run.text : run);
    return next.length === 1 && typeof next[0] === 'string' ? next[0] : next;
  };
  for (const leaf of leaves(slide)) for (const field of ['list', 'bullets']) {
    if (!Array.isArray(leaf[field])) continue;
    leaf[field] = leaf[field].map(item => {
      if (!object(item)) return plain(item);
      const next = {...item, text: plain(item.text)};
      if (item.description !== undefined) next.description = plain(item.description);
      return next;
    });
  }
}
