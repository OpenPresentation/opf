// opf#250: `reveal` as PowerPoint's own animations: one click for each step, on the shapes a point, a block or a chart part became. Import reads
// them back, and brings the animations of any other deck in as the nearest `reveal` it can say.
import {revealPlace, slideReveal} from '@openpresentation/opf';

const unescape = text => text.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const PATH = /\bslides(?:\.[\w:+-]+)+/;

/** The objects PowerPoint can animate on a slide, which are the outermost ones: `{id, name, kind, xml, inside}`, `inside` the names within a group. */
export function slideObjects(xml) {
  const found = [], open = [];
  for (const match of xml.matchAll(/<(\/?)p:(sp|pic|cxnSp|graphicFrame|grpSp|contentPart)>|<p:cNvPr\b[^>]*>/g)) {
    if (match[2] && !match[1]) { open.push({kind: match[2], at: match.index, inside: []}); continue; }
    if (match[2]) {
      const object = open.pop();
      if (!open.length && object?.id !== undefined && !found.some(({id}) => id === object.id)) found.push({...object, xml: xml.slice(object.at, match.index + match[0].length)});
      continue;
    }
    // The slide's own list of objects has a name too, outside every object.
    if (!open.length) continue;
    const name = unescape(/\bname="([^"]*)"/.exec(match[0])?.[1] ?? '');
    if (open.length === 1 && open[0].id === undefined) Object.assign(open[0], {id: /\bid="(\d+)"/.exec(match[0])?.[1], name});
    else open[0].inside.push(name);
  }
  return found;
}

/**
 * What each click of a slide shows, as PowerPoint objects: `[{targets: [{id, effect, chart?}]}]`, `chart` the series or category of a chart
 * frame that arrives in parts, or `'frame'` for its axes. `drawn` names the objects of each payload and `parts` those of a point (`path`) or
 * of a chart's series (`path`, `series`).
 */
export function animatedSteps(xml, presentation, index, {drawn = [], parts = new Map(), seriesOf = (_name, series) => series} = {}) {
  const reveal = slideReveal(presentation, index);
  if (!reveal.steps.length) return [];
  const steps = reveal.steps.map(() => ({targets: []})), paths = new Map(drawn.flatMap(({path, names}) => names.map(name => [name, path])));
  const placeOf = name => {
    const part = parts.get(name), path = part?.path ?? paths.get(name) ?? PATH.exec(name)?.[0];
    return path === undefined ? undefined : revealPlace(reveal, path, part?.series === undefined ? undefined : {series: part.series});
  };
  for (const object of slideObjects(xml)) {
    const places = [object.name, ...object.inside].map(placeOf).filter(Boolean), place = places.sort((a, b) => a.step - b.step)[0], path = paths.get(object.name);
    const pieces = object.kind === 'graphicFrame' && path !== undefined ? reveal.steps.flatMap(({targets}, step) => targets.filter(target => target.path === path && (target.kind === 'series' || target.kind === 'category')).map(target => ({step, target}))) : [];
    if (pieces.length && /<c:chart\b/.test(object.xml)) {
      if (place) steps[place.step - 1].targets.push({object, effect: place.effect, chart: 'frame'});
      for (const {step, target} of pieces) steps[step].targets.push({object, effect: target.effect, chart: target.kind === 'series' ? {series: seriesOf(object, target.index)} : {category: target.index}});
    } else if (place) steps[place.step - 1].targets.push({object, effect: place.effect});
  }
  return steps;
}

/** The objects of the export that are part of a point or of a chart's series, by name: from the lists and charts as they are written (`own`) and from the tags of the drawing around them. */
export function partsOf({revealParts: own, stepTags, arrangementTags, numberChipTags, blockRuleTags}) {
  const parts = new Map(own), badges = [...(stepTags ?? [])].filter(([, tag]) => tag.entry !== undefined && tag.role !== 'check');
  for (const [name, tag] of stepTags ?? []) {
    // An arrow comes with the step it points at.
    const at = tag.role === 'arrow' ? Number(/ (\d+)$/.exec(name)?.[1]) + 1 : undefined;
    parts.set(name, {path: tag.entry ?? (at === undefined ? undefined : badges.filter(([, badge]) => badge.sequence === tag.sequence && badge.path === tag.path && badge.role !== 'chip')[at]?.[1].entry) ?? tag.path});
  }
  const last = new Map();
  for (const [, tag] of arrangementTags ?? []) if (tag.role === 'node') last.set(tag.path, Math.max(last.get(tag.path) ?? 0, tag.index));
  for (const [name, tag] of arrangementTags ?? []) {
    // So do a line of a tree and an arrow of a cycle, with the entry they lead to.
    const index = tag.role === 'connector' ? tag.child : tag.role === 'arrow' ? Math.min(tag.index + 1, last.get(tag.path)) : tag.index;
    parts.set(name, {path: tag.entry ?? (index === undefined ? tag.path : `${tag.path}.${index}`)});
  }
  for (const tags of [numberChipTags, blockRuleTags]) for (const [name, {path}] of tags ?? []) if (!parts.has(name)) parts.set(name, {path});
  return parts;
}

const NOW = '<p:stCondLst><p:cond delay="0"/></p:stCondLst>';
const EFFECTS = {appear: {preset: 1, subtype: () => 0}, fade: {preset: 10, subtype: () => 0, filter: () => 'fade'}, wipe: {preset: 22, subtype: rtl => (rtl ? 2 : 8), filter: rtl => (rtl ? 'wipe(right)' : 'wipe(left)')}};
const chartPart = chart => chart === 'frame' ? {series: -3, category: -3, build: 'gridLegend'} : chart.series === undefined ? {series: -3, category: chart.category, build: 'category'} : {series: chart.series, category: -3, build: 'series'};

/** One shape's way in, `delay` milliseconds after the click or, on a slide that moves by itself, after the slide begins. */
export function entranceXml({object, effect, chart}, {next, node, delay = 0, rtl = false, length}) {
  const {preset, subtype, filter} = EFFECTS[effect], part = chart && chartPart(chart);
  const target = `<p:tgtEl>${part ? `<p:spTgt spid="${object.id}"><p:graphicEl><a:chart seriesIdx="${part.series}" categoryIdx="${part.category}" bldStep="${part.build}"/></p:graphicEl></p:spTgt>` : `<p:spTgt spid="${object.id}"/>`}</p:tgtEl>`;
  const group = built(object) ? ' grpId="0"' : '';
  const id = next();
  const show = `<p:set><p:cBhvr><p:cTn id="${next()}" dur="1" fill="hold">${NOW}</p:cTn>${target}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;
  const move = filter ? `<p:animEffect transition="in" filter="${filter(rtl)}"><p:cBhvr><p:cTn id="${next()}" dur="${length}"/>${target}</p:cBhvr></p:animEffect>` : '';
  return `<p:par><p:cTn id="${id}" presetID="${preset}" presetClass="entr" presetSubtype="${subtype(rtl)}" fill="hold"${group} nodeType="${node}"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>${show}${move}</p:childTnLst></p:cTn></p:par>`;
}

// Text shapes and charts are listed with how they are built; pictures, lines, tables and groups are not.
const isChart = object => object.kind === 'graphicFrame' && /<c:chart\b|<cx:chart\b/.test(object.xml);
const built = object => object.kind === 'sp' || isChart(object);
/** `p:bldLst`: a shape as a whole, a chart as a whole or in the parts it arrives in. `shapes` are the ids of other shapes that appear as a whole. */
export function buildsXml(steps, shapes = []) {
  const seen = new Map();
  for (const {targets} of steps) for (const target of targets) if (built(target.object)) seen.set(target.object.id, [...(seen.get(target.object.id) ?? []), target]);
  const entries = [...seen].map(([id, targets]) => {
    const [{object}] = targets, part = targets.find(({chart}) => chart && chart !== 'frame')?.chart;
    if (isChart(object)) return `<p:bldGraphic spid="${id}" grpId="0">${part ? `<p:bldSub><a:bldChart bld="${part.series === undefined ? 'category' : 'series'}" animBg="${targets.some(({chart}) => chart === 'frame') ? 1 : 0}"/></p:bldSub>` : '<p:bldAsOne/>'}</p:bldGraphic>`;
    const [, properties = ''] = /<p:spPr\b[^>]*>([\s\S]*?)<\/p:spPr>/.exec(object.xml) ?? [], painted = /<a:(?:solidFill|gradFill|pattFill|blipFill)\b/.test(properties);
    return `<p:bldP spid="${id}" grpId="0"${painted || !/<a:t>/.test(object.xml) ? ' animBg="1"' : ''}/>`;
  });
  entries.push(...shapes.map(id => `<p:bldP spid="${id}" grpId="0" animBg="1"/>`));
  return entries.length ? `<p:bldLst>${entries.join('')}</p:bldLst>` : '';
}

// ---- import ----------------------------------------------------------------------------------------------------------

const REVEAL_BY = ['items', 'blocks', 'series', 'categories'], object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
/** A `reveal` as the schema writes it. */
export const isReveal = value => REVEAL_BY.includes(value) || (object(value) && Object.keys(value).length > 0 && Object.entries(value).every(([key, own]) => (key === 'by' ? REVEAL_BY.includes(own) : key === 'step' ? Number.isInteger(own) && own >= 0 : key === 'effect' && own in EFFECTS)));

const PRESETS = {1: 'appear', 10: 'fade', 22: 'wipe'};
/**
 * The animations of a slide that show something: `{clicks: [[{shape, paragraphs?, chart?, effect, exact}]], start, other}`. `clicks` is what each
 * click shows, `start` what comes by itself after the slide begins, one entry for each moment, and `other` counts the animations that show
 * nothing: a way out, an emphasis, a movement, or a click on an object. A clip that plays and a 3D model that comes apart, with its names, are
 * none of these.
 */
export function readAnimations(xml) {
  const timing = /<p:timing\b[\s\S]*?<\/p:timing>/.exec(xml)?.[0] ?? '', clicks = [], start = new Map();
  let other = 0, group = 0;
  const main = /nodeType="mainSeq"[\s\S]*?(?=<p:prevCondLst>|<p:nextCondLst>|<\/p:seq>)/.exec(timing)?.[0] ?? '';
  const modelNames = main.includes('>embedded') ? new Set(slideObjects(xml).filter(({name}) => name.startsWith('OPF model ')).map(({id}) => id)) : new Set();
  // Every node of the sequence in its order: an effect has a `nodeType`, and the group around it the time it starts at.
  for (const match of main.matchAll(/<p:cTn\b([^>]*)>(?:\s*<p:stCondLst>\s*<p:cond\b([^>]*?)\/?>)?/g)) {
    const attribute = name => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(match[1])?.[1], delay = Number(/\bdelay="(\d+)"/.exec(match[2] ?? '')?.[1] ?? 0);
    const node = attribute('nodeType'), family = attribute('presetClass');
    if (!family) { if (attribute('fill') === 'hold' && attribute('dur') === undefined && !node) group = delay; continue; }
    if (family === 'mediacall') { if (node === 'clickEffect') clicks.push([]); continue; }
    if (node === 'clickEffect') clicks.push([]);
    const body = main.slice(match.index + match[0].length), target = /<p:tgtEl>([\s\S]*?)<\/p:tgtEl>/.exec(body)?.[1] ?? '', shape = /<p:spTgt\b[^>]*spid="(\d+)"/.exec(target)?.[1];
    if (modelNames.has(shape) || (family === 'emph' && /<p:attrName>embedded\d+</.test(body.split('presetClass=', 1)[0]))) continue;
    if (family !== 'entr' || shape === undefined) { other += 1; continue; }
    const effect = PRESETS[attribute('presetID')], paragraphs = /<p:pRg\b[^>]*st="(\d+)"[^>]*end="(\d+)"/.exec(target), part = /<a:chart\b[^>]*>/.exec(target)?.[0];
    const chart = part && {series: Number(/seriesIdx="(-?\d+)"/.exec(part)?.[1] ?? -3), category: Number(/categoryIdx="(-?\d+)"/.exec(part)?.[1] ?? -3)};
    const found = {shape, effect: effect ?? 'fade', exact: effect !== undefined, ...(paragraphs ? {paragraphs: [Number(paragraphs[1]), Number(paragraphs[2])]} : {}), ...(chart ? {chart} : {})};
    if (clicks.length) clicks.at(-1).push(found);
    else start.set(group + delay, [...(start.get(group + delay) ?? []), found]);
  }
  // What a click on one object starts; a clip that its own click plays is none of it.
  other += timing.split('nodeType="interactiveSeq"').slice(1).filter(part => /presetClass="(?!mediacall)/.test(part)).length;
  return {clicks: clicks.filter(click => click.length), start: [...start].sort(([a], [b]) => a - b).map(([, shown]) => shown), other};
}

/** What the clicks of a slide show, in a form that an unchanged file repeats: the names of the objects, not their numbers. Undefined without any. */
export function clickSignature(xml) {
  const {clicks, start, other} = readAnimations(xml);
  if (!clicks.length && !start.length && !other) return undefined;
  const names = new Map(slideObjects(xml).map(({id, name}) => [id, name]));
  const written = list => list.map(shown => shown.map(({shape, effect, exact, paragraphs, chart}) => [names.get(shape) ?? shape, exact ? effect : '?', paragraphs?.join('-') ?? '', chart ? `${chart.series}/${chart.category}` : ''].join('|')).sort());
  const text = JSON.stringify([written(clicks), written(start), other]);
  let high = 0x811c9dc5, low = 0x1000193;
  for (let at = 0; at < text.length; at++) { high = Math.imul(high ^ text.charCodeAt(at), 0x01000193); low = Math.imul(low + text.charCodeAt(at), 0x85ebca6b) ^ (low >>> 13); }
  return `${clicks.length + start.length}:${(high >>> 0).toString(36)}${(low >>> 0).toString(36)}`;
}

const pieceOf = block => ['list', 'bullets'].map(key => block[key]).find(Array.isArray) ?? (Array.isArray(block.timeline) ? block.timeline : block.timeline?.events);
const nodeAt = (deck, path) => path.split('.').reduce((node, key) => node?.[key], deck);

/**
 * Settle the `reveal` of an imported slide. The one its record gave back stays while the animations are those the export wrote (`clicks`).
 * Otherwise it is made from the animations: `objects()` gives `[shape number, path of its block]` for the slide's content.
 */
export function importReveals(deck, index, xml, {clicks, timed, objects, report}) {
  const slide = deck.slides[index], signature = clickSignature(xml), base = `slides.${index}`;
  if (signature === undefined && clicks === undefined) return;
  // The number of clicks says whether the blocks got their own `reveal` back.
  if (signature === clicks && slideReveal(deck, index).steps.length >= Number(clicks.split(':')[0])) return;
  const strip = node => { delete node.reveal; for (const block of Array.isArray(node.blocks) ? node.blocks : []) if (object(block)) strip(block); };
  strip(slide);
  if (signature === undefined) return;
  const native = readAnimations(xml), steps = timed ? [...native.start, ...native.clicks] : native.clicks;
  // A slide without content is one title: nothing on it waits.
  const paths = new Map(objects()), groups = slideObjects(xml), found = new Map();
  let adapted = native.other > 0 || (!timed && native.start.length > 0), lost = false;
  const blockOf = shape => {
    const inside = groups.find(({id}) => id === shape), numbers = inside?.kind === 'grpSp' ? [...inside.xml.matchAll(/<p:cNvPr\b[^>]*?\sid="(\d+)"/g)].map(([, id]) => id) : [shape];
    const own = numbers.map(id => paths.get(id)).find(Boolean), chart = own === undefined ? /^(OPF chart \d+) /.exec(inside?.name ?? '')?.[1] : undefined;
    // A bracket or a name beside a chart that arrives in parts comes with the chart.
    return own ?? (chart && paths.get(groups.find(({name}) => name === chart)?.id));
  };
  steps.forEach((shown, at) => {
    for (const {shape, effect, exact, paragraphs, chart} of shown) {
      if (!exact) adapted = true;
      const path = blockOf(shape);
      if (path === undefined) { lost = true; continue; }
      const entry = found.get(path) ?? {parts: []};
      entry.parts.push({step: at + 1, effect, shape, paragraphs, chart});
      found.set(path, entry);
    }
  });
  // The slide holds its content itself, or in blocks.
  const own = path => !/\.blocks\.\d+$/.test(path), said = new Map(), unframed = new Set();
  for (const [path, {parts}] of found) {
    const node = own(path) ? slide : nodeAt(deck, path);
    if (!object(node)) { lost = true; continue; }
    const step = Math.min(...parts.map(part => part.step)), different = new Set(parts.map(part => part.step)).size > 1, {effect} = parts.find(part => part.step === step);
    const inParts = parts.filter(part => part.chart && (part.chart.series >= 0 || part.chart.category >= 0));
    const by = inParts.length ? (inParts.some(part => part.chart.series >= 0 && part.chart.category < 0) ? 'series' : 'categories') : different && pieceOf(node) ? 'items' : undefined;
    if (parts.some(part => part.effect !== effect) || (different && !by)) adapted = true;
    said.set(path, {...(by ? {by} : {}), step, ...(effect === 'fade' ? {} : {effect})});
    // Points and series that come without their card or axes have those there from the start, which a `step` would hold back.
    if (by && !parts.some(({chart}) => chart && chart.series < 0 && chart.category < 0)) unframed.add(path);
  }
  const shape = reveal => JSON.stringify(reveal.steps.map(({targets}) => targets.map(({path, kind, index: part, effect}) => [path, kind, part ?? '', effect].join('|')).sort()));
  const write = (written, form) => { strip(written); for (const [path, reveal] of form) (path === base ? written : nodeAt({slides: {[index]: written}}, path)).reveal = reveal; };
  const clicksOf = form => { const copy = structuredClone(slide); write(copy, form); return slideReveal({...deck, slides: Object.assign([...deck.slides], {[index]: copy})}, index); };
  const trial = form => shape(clicksOf(form));
  if (said.size) {
    const roots = [...said].filter(([path]) => own(path)), effects = new Set([...said.values()].map(({effect}) => effect ?? 'fade'));
    if (roots.length) {
      // One block that is the slide: its points or parts one at a time, or all of it with one click.
      const {by = 'blocks', effect} = roots[0][1];
      write(slide, [[base, effect ? {by, effect} : by]]);
    } else {
      // The short form, when it says the same as a step for each block.
      for (const path of unframed) {
        const {step, ...rest} = said.get(path), without = new Map(said).set(path, rest);
        if (clicksOf([...without]).steps.findIndex(({targets}) => targets.some(target => target.path.startsWith(`${path}.`))) === step - 1) said.set(path, rest);
      }
      const long = [...said].map(([path, reveal]) => [path, Object.keys(reveal).length === 1 && reveal.by ? reveal.by : reveal]), wanted = trial(long), effect = effects.size === 1 ? [...effects][0] : undefined;
      const short = effect && REVEAL_BY.map(by => [[base, effect === 'fade' ? by : {by, effect}]]).find(form => trial(form) === wanted);
      write(slide, short ?? long);
    }
  }
  if (adapted || lost) report?.({code: 'animation-adapted', path: base, message: lost && !adapted ? 'Some objects with an animation, such as the title, are no part of the slide\'s content; they are there from the start.' : 'OPF shows parts of a slide one click at a time with a fade, a wipe or no effect. The other animations of this slide were changed to the nearest of these, or left out.'});
}
