// opf#1828, part 2: a slide that keeps its arrangement also keeps the text formatting it takes from its layout, master and deck. The native
// body reader puts that formatting beside each run (INHERITED, body-text-import.js); this module writes what OPF would not draw by itself:
// a heading's shared look as design.title or design.subtitle, and everything else on the runs, whose own formatting always wins.
import {colorContrast} from '@openpresentation/opf/composition';
import {INHERITED} from './body-text-import.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const words = value => (typeof value === 'string' ? value : Array.isArray(value) ? value.map(words).join('') : value?.text ?? '');
const FLAGS = ['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript'];
const HEADING_KEYS = ['fontSize', 'fontWeight', 'color', 'letterSpacing', 'caps'];
const HEADING_WEIGHT = {title: 700, subtitle: 400}; // the engine's defaults
const READABLE = 1.5; // under this contrast a color was drawn over something the import does not have

/** A run list as it is written: plain runs are strings, neighbors with one look are one run, and a list of strings is a string. */
function tidy(runs) {
  const out = [];
  for (const run of runs) {
    const {text, ...style} = object(run) ? run : {text: run};
    const last = out.at(-1), key = JSON.stringify(Object.entries(style).sort());
    if (last && (last.key === key || /^\n+$/.test(text))) last.text += text; // a paragraph break has no look of its own
    else out.push({key, text, style});
  }
  const list = out.map(({text, style}) => (Object.keys(style).length ? {text, ...style} : text));
  return list.every(run => typeof run === 'string') ? list.join('') : list;
}

/**
 * The size, in points, that the lists of a slide are set in: the middle one of their entries' sizes, or undefined without a size in every list.
 * OPF scales the gaps, blank entries and bullets of a list, and the room it reserves for a line, with the size of the list and not of its runs.
 */
export function listSize(slide) {
  const sizes = (slide.blocks ?? []).filter(block => block.type === 'list').map(block => block.items.map(item => (Array.isArray(item) ? item : item?.text)).filter(Array.isArray).map(runs => Math.max(...runs.map(run => run?.fontSize ?? 0))).filter(size => size > 0));
  if (!sizes.length || sizes.some(list => !list.length)) return undefined;
  const all = sizes.flat().sort((a, b) => a - b);
  return all[Math.floor((all.length - 1) / 2)];
}

/** Where a block may hold runs, as paths into it. */
function* textFields(block) {
  if (Array.isArray(block.text)) yield ['text'];
  if (Array.isArray(block.items)) for (const [index, item] of block.items.entries()) {
    if (Array.isArray(item)) yield ['items', index];
    else if (object(item)) for (const key of ['text', 'description']) if (Array.isArray(item[key])) yield ['items', index, key];
  }
}
const ownerOf = (block, path) => path.slice(0, -1).reduce((value, key) => value?.[key], block);

/** Runs without the reader's inherited formatting, as the reader gives them when it is not asked for it. */
export function withoutInherited(runs) {
  return runs.map(run => {
    if (!object(run) || !run[INHERITED]) return run;
    const {[INHERITED]: _, ...own} = run;
    return Object.keys(own).length > 1 ? own : own.text;
  });
}

/**
 * Take the inherited formatting out of a slide's blocks, which then import as they do without it, and return it for applyInherited:
 * `[{block, path, runs}]`, the runs of each text by block index and path into the block.
 */
export function takeInherited(slide) {
  const taken = [];
  for (const [block, value] of (slide.blocks ?? []).entries()) for (const path of [...textFields(value)]) {
    const owner = ownerOf(value, path), key = path.at(-1), runs = owner[key];
    if (!runs.some(run => run?.[INHERITED])) continue;
    taken.push({block, path, runs});
    const plain = withoutInherited(runs);
    owner[key] = plain.every(run => typeof run === 'string') ? plain.join('') : plain;
  }
  return taken;
}

/**
 * Write the inherited formatting of a slide. `texts` is what takeInherited took from its blocks, `headings` are the native runs of its title and subtitle, `families` the deck's heading and body
 * font, `scale` the slide's short edge over 7.5 inches (a design size is drawn times that, a run's size as it is), `resolve(name)` a color name's '#RRGGBB' on this slide and `backdrop(field)` the solid color behind a heading or block index
 * (undefined when it is a picture or a gradient). `lost()` is called when a color is left out because it cannot be read on that backdrop.
 */
export function applyInherited(slide, {texts, headings, families, scale, resolve, backdrop, lost}) {
  const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();
  const settle = (run, family, behind, defaultColor) => {
    const {[INHERITED]: inherited, ...own} = run, style = {...inherited?.style};
    if (style.color !== undefined) {
      const hidden = behind !== undefined && colorContrast(style.color.slice(0, 7), behind) < READABLE;
      if (hidden) lost();
      if (hidden || same(style.color, defaultColor)) { delete style.color; delete style._opfScheme; }
    }
    if (same(style.fontFamily, family)) delete style.fontFamily;
    for (const flag of FLAGS) if (style[flag] === false) delete style[flag];
    if (style.caps === 'none') delete style.caps;
    return {...own, ...style};
  };

  for (const {block: position, path, runs} of texts) {
    const block = slide.blocks?.[position], owner = block && ownerOf(block, path), key = path.at(-1);
    if (!owner || words(owner[key]) !== words(runs)) continue;
    const aligns = new Set(runs.filter(run => run?.[INHERITED] && run.text.trim()).map(run => run[INHERITED].align));
    const mixed = block.type === 'text' && aligns.size > 1, behind = backdrop(position), color = resolve('text');
    if (block.type === 'text' && aligns.size === 1 && !aligns.has('start')) block.align = [...aligns][0];
    owner[key] = tidy(runs.map(run => (run?.[INHERITED] ? {...settle(run, families.body, behind, color), ...(mixed ? {align: run[INHERITED].align} : {})} : run)));
  }

  for (const [field, runs] of Object.entries(headings ?? {})) {
    const visible = runs?.filter(run => run?.[INHERITED] && run.text.trim()) ?? [];
    if (!visible.length) continue;
    const settled = runs.map(run => {
      if (!run?.[INHERITED]) return run;
      const {bold, ...style} = settle(run, families.heading, backdrop(field), field === 'title' ? resolve('text') : undefined);
      const weight = style.fontWeight ?? ((bold ?? run[INHERITED].style.bold) ? 700 : 400);
      for (const flag of FLAGS) if (style[flag] === false) delete style[flag];
      return {...style, fontWeight: weight};
    });
    const shown = settled.filter((_, index) => visible.includes(runs[index])), design = {};
    for (const key of HEADING_KEYS) {
      const [first] = shown;
      if (shown.some(run => run[key] !== first[key])) continue;
      const slot = first._opfScheme;
      if (first[key] !== undefined && !(key === 'fontWeight' && first[key] === HEADING_WEIGHT[field])) design[key] = key === 'color' && slot && same(resolve(slot), first.color) ? slot : first[key];
      for (const run of settled) if (object(run)) { delete run[key]; if (key === 'color') delete run._opfScheme; }
    }
    // Of runs in several sizes, the smallest is the heading's: a line is as tall as its tallest run, and never less than the heading's own size.
    const sizes = shown.map(run => run.fontSize).filter(size => size !== undefined);
    if (sizes.length === shown.length) design.fontSize ??= Math.min(...sizes);
    const aligns = new Set(visible.map(run => run[INHERITED].align));
    const align = aligns.size === 1 && !aligns.has('start') ? {align: [...aligns][0]} : {};
    if (aligns.size === 1 && slide.design?.[field]) delete slide.design[field].align;
    if (words(settled) === words(slide[field])) slide[field] = tidy(settled);
    if (design.fontSize) design.fontSize = Math.round(design.fontSize / scale * 100) / 100;
    const look = {...slide.design?.[field], ...design, ...align};
    if (Object.keys(look).length) slide.design = {...slide.design, [field]: look};
    else if (slide.design?.[field]) delete slide.design[field];
  }
}
