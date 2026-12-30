// What waits for a click (`reveal`) as OpenDocument's animations, in the form LibreOffice writes them, and back.
import { REVEAL_DURATION, slideReveal, stepTimes } from '@openpresentation/opf';
import { element } from './odf.js';

const seconds = (value) => `${Number(value.toFixed(3))}s`;
// The names LibreOffice shows in its list of animations, and what each does. A wipe comes from the side the text starts at.
const EFFECTS = {
  appear: { preset: 'ooo-entrance-appear' },
  fade: { preset: 'ooo-entrance-fade-in', filter: () => ({ 'smil:type': 'fade', 'smil:subtype': 'crossfade' }) },
  wipe: { preset: 'ooo-entrance-wipe', from: (rtl) => (rtl ? 'from-right' : 'from-left'), filter: (rtl) => ({ 'smil:type': 'barWipe', 'smil:subtype': 'leftToRight', 'smil:direction': rtl ? 'reverse' : undefined }) },
};

const group = (begin, inner) => element('anim:par', { 'smil:begin': begin, 'smil:fill': 'hold' }, inner);
function entrance({ id, effect, words }, node, rtl) {
  const { preset, from, filter } = EFFECTS[effect], target = { 'smil:targetElement': id, 'anim:sub-item': words ? 'text' : undefined };
  return element('anim:par', { 'smil:begin': '0s', 'smil:fill': 'hold', 'presentation:node-type': node, 'presentation:preset-class': 'entrance', 'presentation:preset-id': preset, 'presentation:preset-sub-type': from?.(rtl) },
    element('anim:set', { 'smil:begin': '0s', 'smil:dur': '0.001s', 'smil:fill': 'hold', ...target, 'smil:attributeName': 'visibility', 'smil:to': 'visible' }) +
    (filter ? element('anim:transitionFilter', { 'smil:dur': seconds(REVEAL_DURATION), ...target, ...filter(rtl) }) : ''));
}

/**
 * The steps of a slide as groups of its main sequence. `steps` holds what each one shows, `[{ id, effect, words? }]`, and `plays(step)`
 * the clips that start with a step, already written. `length` is how long a slide that moves on by itself lasts: its steps then come by themselves, evenly spaced.
 */
export function stepsXml(steps, { rtl, length, first = 0, plays }) {
  const arrive = (targets, step, start) => targets.map((target, i) => entrance(target, i ? 'with-previous' : start, rtl)).join('') + plays(step);
  if (length === undefined) return steps.map((targets, i) => group('next', group('0s', arrive(targets, i + 1, 'on-click')))).join('');
  const times = stepTimes(length * 1000, steps.length, first);
  return group('0s', steps.map((targets, i) => group(seconds(times[i] / 1000), arrive(targets, i + 1, 'after-previous'))).join(''));
}

// ── Reading ────────────────────────────────────────────────────────────────────────────────────────────
const PRESETS = { 'ooo-entrance-appear': 'appear', 'ooo-entrance-fade-in': 'fade', 'ooo-entrance-wipe': 'wipe' };
const elements = (node) => (node?.children ?? []).filter((child) => child.type === 'element');
const attribute = (node, name) => node.attributes?.[name];
/**
 * A page's animations that show something: `{ clicks: [[{ id, effect, exact }]], start, other }`. `clicks` is what each click shows, `start`
 * what comes by itself, one entry for each moment, and `other` counts the animations that show nothing (a way out, an emphasis, a movement, a click on an object).
 */
export function readAnimations(page) {
  const clicks = [], start = new Map();
  let other = 0;
  const nodes = (from) => { const out = [], stack = [...elements(from)].reverse(); while (stack.length) { const node = stack.pop(); out.push(node); if (node.name.startsWith('anim:')) stack.push(...elements(node).reverse()); } return out; };
  const every = nodes({ children: elements(page).filter((node) => node.name.startsWith('anim:')) });
  other += every.filter((node) => attribute(node, 'presentation:node-type') === 'interactive-sequence').length;
  const main = every.find((node) => attribute(node, 'presentation:node-type') === 'main-sequence');
  for (const [outer, click] of elements(main).entries()) for (const moment of elements(click)) for (const effect of elements(moment)) {
    const node = attribute(effect, 'presentation:node-type'), family = attribute(effect, 'presentation:preset-class');
    if (node === 'on-click') clicks.push([]);
    if (family === 'media-call') continue;
    const target = nodes(effect).map((inner) => attribute(inner, 'smil:targetElement')).find(Boolean);
    if (family !== 'entrance' || !target) { other += 1; continue; }
    const known = PRESETS[attribute(effect, 'presentation:preset-id')], found = { id: target, effect: known ?? 'fade', exact: known !== undefined };
    if (clicks.length) clicks.at(-1).push(found);
    else { const time = `${outer}/${attribute(moment, 'smil:begin')}`; start.set(time, [...(start.get(time) ?? []), found]); }
  }
  return { clicks: clicks.filter((click) => click.length), start: [...start.values()], other };
}

const BY = ['items', 'blocks'];
/**
 * Gives an imported slide the `reveal` its animations say. `placed` holds, for each block, `{ block, parts: [{ ids, entry? }] }`: the
 * objects it was made of, and for a list the entry of each. Returns whether something had to be changed or left out.
 */
export function applyReveals(slide, { clicks, start, other }, placed, timed) {
  const steps = timed ? [...start, ...clicks] : clicks;
  if (!steps.length) return other > 0 || start.length > 0;
  let lost = other > 0 || (!timed && start.length > 0);
  const said = new Map();
  steps.forEach((shown, at) => {
    let known = 0;
    for (const { id, effect, exact } of shown) {
      if (!exact) lost = true;
      const owner = placed.find(({ parts }) => parts.some(({ ids }) => ids.includes(id)));
      if (!owner) continue;
      known += 1;
      said.set(owner.block, [...(said.get(owner.block) ?? []), { step: at + 1, effect }]);
    }
    if (known < shown.length) lost = true;
  });
  if (!said.size) return lost;
  const own = new Map([...said].map(([block, parts]) => {
    const step = Math.min(...parts.map((part) => part.step)), { effect } = parts.find((part) => part.step === step), several = new Set(parts.map((part) => part.step)).size > 1, listed = Array.isArray(block.list);
    if (parts.some((part) => part.effect !== effect) || (several && !listed)) lost = true;
    return [block, { ...(several && listed ? { by: 'items' } : {}), step, ...(effect === 'fade' ? {} : { effect }) }];
  }));
  // The short form, on the slide, when it says the same as a step for each block.
  const write = (form, whole) => { delete slide.reveal; for (const block of slide.blocks) delete block.reveal; if (whole) slide.reveal = whole; else for (const [block, reveal] of form) block.reveal = reveal; };
  const shape = () => JSON.stringify(slideReveal({ slides: [slide] }, 0).steps.map(({ targets }) => targets.filter(({ frame }) => !frame).map(({ path, effect }) => `${path}|${effect}`).sort()));
  write(own);
  const wanted = shape(), effect = [...own.values()][0].effect;
  for (const by of BY) { write(undefined, effect ? { by, effect } : by); if (shape() === wanted) return lost; }
  // Entries that arrive one at a time need no step of their own where they follow what comes before them.
  const plain = new Map([...own].map(([block, { step, ...rest }]) => [block, rest.by ? (rest.effect ? rest : rest.by) : { step, ...rest }]));
  write(plain);
  if (shape() !== wanted) write(own);
  return lost;
}
