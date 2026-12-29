// OPF 0.40 (opf#1950): `fromPotx`, a PowerPoint template as an OPF deck that starts from it. The deck holds the template's design (colors,
// fonts, slide size, background, the logos and shapes behind its slides), each of its slide layouts as an embedded layout record, and one
// title slide. The layouts are read through sample slides (template-probe.js), so a template is read with the importer's own rules.
import {resolveReference} from '@openpresentation/opf';
import {gallery} from '@openpresentation/gallery';
import {packageLayouts, probePackage, SAMPLE, SAMPLE_PIXEL, PROVEN_KEYS, templateDrawings, templateRecord, writtenByOpf} from './template-probe.js';
import {readLayoutTag} from './template-layouts.js';

const SLOTS = ['light1', 'dark1', 'light2', 'dark2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];
const TITLE_TYPES = {title: 'title', secHead: 'section', titleOnly: 'titleOnly'};
// What a placeholder of each kind takes: the region's name, the content it accepts and whether one block fills it.
const KINDS = {
  pic: {name: 'picture', accepts: ['image'], single: true},
  chart: {name: 'chart', accepts: ['chart'], single: true},
  tbl: {name: 'table', accepts: ['table'], single: true},
  media: {name: 'media', accepts: ['video'], single: true},
  dgm: {name: 'diagram', accepts: ['diagram', 'list'], single: true},
  body: {name: 'text', accepts: ['text', 'list', 'quote', 'metric', 'code']},
  obj: {name: 'content'},
};
const HEADINGS = new Set(['title', 'ctrTitle', 'subTitle']);
const BLANK = {regions: [{name: 'content'}]};
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const slugOf = text => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').replace(/^(?=\d)/, 'layout-').slice(0, 48).replace(/-+$/, '');
function uniqueId(name, taken) {
  const base = slugOf(name) || 'layout';
  let id = base;
  for (let number = 2; taken.has(id); number += 1) id = `${base}-${number}`;
  taken.add(id);
  return id;
}

/** The number of the sample a block holds, from its text or its picture's alternative text. */
const sampleOf = block => Number(new RegExp(`${SAMPLE}(\\d+)`).exec(JSON.stringify(block))?.[1] ?? NaN);

function mostCommon(values) {
  const counts = new Map();
  for (const value of values) { const key = JSON.stringify(value) ?? ''; counts.set(key, (counts.get(key) ?? 0) + 1); }
  const [key] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [''];
  return key ? JSON.parse(key) : undefined;
}

const hexOf = color => (/^#[0-9a-f]{6}/i.test(color ?? '') ? color.slice(0, 7).toUpperCase() : undefined);
const luminance = hex => { const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const isDark = hex => luminance(hex) < 0.18;

/** Whether the body text of a layout is light, so written for a dark ground: often one that its own drawings make. */
function lightText(slide, scheme) {
  let light = 0, dark = 0;
  (function walk(value) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (plain(value) && typeof value.text === 'string') {
      const color = value.color?.color ?? value.color ?? 'dark1', hex = hexOf(scheme[color] ?? color);
      if (hex && luminance(hex) > 0.4) light += 1; else dark += 1;
    } else if (plain(value)) walk(value.text ?? value.list ?? []);
  })(slide.blocks ?? []);
  return light > dark;
}

// The regions of an arrangement the importer kept, as the regions of a layout: named by what they hold, and its empty places closed to content.
function layoutRegions(entries, kindOf, names, spaces) {
  return entries.map(entry => {
    if (entry.regions) return {...entry, regions: layoutRegions(entry.regions, kindOf, names, spaces)};
    if (entry.name === 'title' || entry.name === 'subtitle') return entry;
    const kind = kindOf(entry.name);
    if (!kind) {
      // An empty place keeps its room. Every region takes some content; this one takes the rarest, and only after all others.
      const region = {name: `space-${spaces.length + 1}`, size: entry.size, accepts: ['embed'], role: 'supporting', max: 1, empty: 'keep'};
      spaces.push(region);
      return region;
    }
    const count = (names.get(kind.name) ?? 0) + 1;
    names.set(kind.name, count);
    return {name: count === 1 ? kind.name : `${kind.name}-${count}`, size: entry.size, ...(kind.accepts ? {accepts: kind.accepts} : {}), ...(kind.name === 'picture' ? {role: 'media'} : {}),
      ...(kind.single ? {max: 1} : {}), ...(entry.anchor ? {anchor: entry.anchor} : {}), empty: 'keep'};
  });
}

const splitHolds = (regions, region) => regions.some(entry => entry === region || (entry.regions && splitHolds(entry.regions, region)));
// The place below the title of a layout that has only a title: where its reader puts the content.
function openPlace(regions) {
  const at = regions.findIndex(entry => entry.name === 'title' || entry.regions?.some(inner => inner.name === 'title'));
  return regions.slice(at + 1).filter(entry => entry.name?.startsWith('space-')).sort((a, b) => b.size - a.size)[0];
}
const titleTop = regions => { let top = 0; for (const entry of regions) { if (entry.name === 'title' || (entry.regions && splitHolds(entry.regions, entry.regions.find(inner => inner.name === 'title')))) return top; top += entry.size ?? 0; } return 0; };

/** A layout has one alignment for its text: that of its largest text block. */
function mainAlignment(layout, slide) {
  const sized = (slide.blocks ?? []).filter(block => !block.image).map(block => ({align: block.align ?? 'start', area: layout.placeholders[sampleOf(block)]?.area ?? 0}));
  return sized.reduce((largest, block) => (block.area > largest.area ? block : largest), {align: 'start', area: 0}).align;
}

/** One layout record from a layout's sample slide. */
function layoutRecord(layout, slide, arrangement) {
  const blocks = new Map((slide.blocks ?? []).filter(block => block.region).map(block => [block.region, layout.placeholders[sampleOf(block)]]));
  const kindOf = name => { const placeholder = blocks.get(name); return placeholder && (KINDS[placeholder.type] ?? KINDS.obj); };
  const headings = layout.placeholders.filter(({type}) => HEADINGS.has(type)), body = layout.placeholders.filter(({type}) => !HEADINGS.has(type));
  let type = TITLE_TYPES[layout.type] ?? (layout.placeholders.some(({type: kind}) => kind === 'ctrTitle') ? 'title' : undefined);
  if (!arrangement) {
    const [only] = layout.placeholders;
    if (layout.placeholders.length === 1 && only.type === 'pic') return {complete: true, record: {composition: {padding: 0}, regions: [{name: 'picture', accepts: ['image'], role: 'media', max: 1, bleed: true}]}};
    return {complete: !layout.placeholders.length, record: layout.placeholders.length ? {...(headings.length ? {regions: [{name: 'title'}, {name: 'content'}]} : BLANK)} : BLANK};
  }
  const {name: _name, design, ...record} = arrangement, spaces = [];
  const regions = layoutRegions(record.regions, kindOf, new Map(), spaces);
  if (headings.length && !body.length && type !== 'title' && type !== 'section') {
    if ((record.direction ?? 'column') === 'column' && titleTop(regions) > 25) type = 'section';
    else {
      const open = openPlace(regions);
      if (open) { delete open.accepts; delete open.role; delete open.max; open.name = 'content'; }
    }
  }
  if (type === 'titleOnly') type = undefined;
  return {complete: blocks.size === body.length, record: {...(type ? {type} : {}), ...(design ? {design} : {}), ...record, regions}};
}

// The ground of a layout: a color variant where it is a color of the scheme, else a picture or fill behind everything, on the side its text is written for.
function groundOf(background, scheme, textColor) {
  if (background === undefined) return {};
  const {color: named, gradient, image, opacity} = plain(background) ? background : {color: background};
  const color = named === undefined ? undefined : hexOf(named) ?? (SLOTS.includes(named) ? named : undefined);
  const slot = SLOTS.find(name => name === color || hexOf(scheme[name]) === color);
  if (slot && (opacity === undefined || opacity === 1)) return {variant: slot};
  const text = hexOf(scheme[textColor] ?? textColor), dark = color ? isDark(color) : text ? !isDark(text) : false;
  const frame = {x: 0, y: 0, width: 1, height: 1}, src = pictureOf(background);
  const drawn = image !== undefined ? src && {...frame, image: {src, fit: 'cover'}}
    : named !== undefined ? {...frame, shape: {name: 'rectangle', style: 'none', fill: named}}
      : gradient ? {...frame, shape: {name: 'rectangle', style: 'none', fill: {gradient, ...(opacity === undefined ? {} : {opacity})}}} : undefined;
  return {variant: dark ? 'dark1' : 'light1', ...(drawn ? {drawn} : {lost: true})};
}

/** The source of a background's picture. */
const pictureOf = background => background?.image?.src ?? background?.image;

const assetsNamed = value => new Set([...JSON.stringify(value).matchAll(/"asset:([^"]+)"/g)].map(match => match[1]));
const renamed = (value, names) => (names.size ? JSON.parse(JSON.stringify(value).replace(/"asset:([^"]+)"/g, (text, id) => (names.has(id) ? `"asset:${names.get(id)}"` : text))) : value);

/**
 * Reads a template. `readDeck(entries, options)` is the importer of a package (index.js); `finish` closes and checks a document.
 */
export async function readTemplate(entries, options, {readDeck, finish, fail}) {
  const report = options.onDiagnostic ?? (() => {});
  // A layout OPF wrote is its record while its drawings are where OPF put them; one changed in PowerPoint, or a copy, is read as any other.
  const record = templateRecord(entries), seen = new Set();
  const layouts = packageLayouts(entries).map(layout => {
    const tag = readLayoutTag(entries, layout.path), key = tag && `${tag.group}:${tag.id}`;
    const written = Boolean(tag) && !seen.has(key) && (record ? record.layouts?.[key] === templateDrawings(entries, layout.path) : true);
    if (written) seen.add(key);
    return {...layout, tag, written};
  }).filter(({tag, name, placeholders}) => !(seen.size && !tag && name === 'Blank' && !placeholders.length)); // the exporter's own Blank layout: a slide without a layout
  if (!layouts.length) throw fail('PowerPoint template has no slide layouts.');
  const slides = Object.keys(entries).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path)).length;
  // A deck OPF saved with its slides holds its own records: it is read as any presentation, and starts over from its design without them.
  if (slides && !record && writtenByOpf(entries) && seen.size) {
    const whole = await readDeck(entries, options);
    if (options.slides === 'keep') return finish(whole);
    const referenceOf = ({tag}) => (tag.group === 'default' && whole.catalogs?.default === undefined ? tag.id : `${tag.group}:${tag.id}`);
    const typeOf = layout => resolveReference(whole, 'layouts', referenceOf(layout), {catalogs: options.catalogs ?? [gallery]})?.record?.type;
    const start = layouts.find(layout => layout.written && typeOf(layout) === 'title') ?? layouts.find(({written}) => written);
    leftOut(report, slides);
    const {assets, slides: _slides, ...deck} = whole, used = assetsNamed([deck.organization, deck.design, deck.catalogs]), named = Object.fromEntries(Object.entries(assets ?? {}).filter(([id]) => used.has(id)));
    return finish({...Object.fromEntries(['$schema', 'name', 'language', 'organization', 'design', 'catalogs'].filter(key => deck[key] !== undefined).map(key => [key, deck[key]])),
      slides: [{layout: referenceOf(start), title: whole.name}], ...(Object.keys(named).length ? {assets: named} : {})});
  }
  const proven = record?.masters !== undefined && plain(record.design) && record.masters === templateDrawings(entries);
  const probe = await readDeck(probePackage(entries, layouts), {...options, signals: undefined, arrangement: 'keep', onDiagnostic: diagnostic => {
    // Findings about the samples themselves say nothing about the template.
    const [, index, rest] = /^slides\.(\d+)\.?(.*)$/.exec(diagnostic.path ?? '') ?? [];
    if (index === undefined ? /^arrangement/.test(diagnostic.code) : !/^design\b/.test(rest)) return;
    if (proven && diagnostic.code === 'design-reference-changed' && !PROVEN_KEYS.includes(diagnostic.path.split('.')[1])) return;
    report(index === undefined ? diagnostic : {...diagnostic, path: `layouts.${layouts[index].name ?? Number(index) + 1}${rest ? `.${rest}` : ''}`});
  }});
  const custom = probe.catalogs?.custom?.layouts ?? {}, scheme = schemeOf(probe, options.catalogs);
  const foreign = layouts.map((layout, index) => ({layout, slide: probe.slides[index]})).filter(({layout}) => !layout.written);
  const design = {...probe.design}, drawings = design.decoration ?? [];
  if (proven) {
    for (const key of Object.keys(design)) if (!PROVEN_KEYS.includes(key)) delete design[key];
    Object.assign(design, record.design);
  }
  const sampleGround = value => { const src = pictureOf(value), asset = probe.assets?.[String(src).replace(/^asset:/, '')]; return src !== undefined && String(asset?.src ?? asset ?? src).endsWith(SAMPLE_PIXEL); };
  // The ground most layouts have is the deck's. A picture or fill of its own is drawn as the first thing behind the slide, where a layout
  // can put another in its place; a layout cannot replace design.background.
  const background = foreign.length ? mostCommon(foreign.map(({slide}) => slide.design?.background).filter(value => !sampleGround(value))) : undefined;
  const titles = foreign.filter(({layout, slide}) => slide.design?.title && layout.placeholders.some(({type}) => type === 'title'));
  const ground = groundOf(background, scheme, mostCommon(titles.filter(({slide}) => same(slide.design.background, background)).map(({slide}) => slide.design.title.color)));
  if (foreign.length && !proven && design.background === undefined) {
    if (ground.variant && ground.variant !== 'light1') design.variant ??= ground.variant;
    if (ground.drawn) design.decoration = [ground.drawn, ...drawings];
  }
  const taken = new Set(Object.keys(custom).filter(id => !id.startsWith('arrangement-'))), records = Object.fromEntries([...taken].map(id => [id, custom[id]])), references = [];
  for (const [index, layout] of layouts.entries()) {
    const slide = probe.slides[index];
    if (layout.written) {
      const reference = slide.layout ?? `${layout.tag.group}:${layout.tag.id}`;
      references.push({reference, type: resolveReference(probe, 'layouts', reference, {catalogs: options.catalogs ?? [gallery]})?.record?.type});
      continue;
    }
    const {complete, record} = layoutRecord(layout, slide, custom[String(slide.layout ?? '').replace(/^custom:/, '')]);
    const name = layout.name ?? `Layout ${index + 1}`, id = uniqueId(name, taken);
    if (!complete && !sampleGround(slide.design?.background)) report({code: 'template-layout-simplified', path: `catalogs.custom.layouts.${id}`, message: `The layout "${name}" has placeholders over each other or in places OPF's regions cannot follow; its closest arrangement was imported.`});
    const {title, subtitle, variant} = slide.design ?? {}, align = mainAlignment(layout, slide);
    const look = {...record.design, ...(title ? {title} : {}), ...(subtitle ? {subtitle} : {}), ...(align === 'start' ? {} : {align})};
    const {background: ownGround} = slide.design ?? {}, behindText = sampleGround(ownGround);
    const titleHex = hexOf(scheme[title?.color] ?? title?.color);
    // Light words for a picture that is not there yet stand on a dark slide until it is.
    const own = behindText && titleHex && luminance(titleHex) > 0.4 ? {variant: 'dark1'} : behindText || same(ownGround, background) ? {...ground} : groundOf(ownGround, scheme, title?.color);
    if (behindText) report({code: 'template-layout-simplified', path: `catalogs.custom.layouts.${id}`, message: `The layout "${name}" has a picture behind its text; give a slide on it the picture as design.background.`});
    if (lightText(slide, scheme) && (own.variant ?? 'light1').startsWith('light')) {
      own.drawn ??= {x: 0, y: 0, width: 1, height: 1, shape: {name: 'rectangle', style: 'none', fill: hexOf(scheme[own.variant ?? 'light1']) ?? '#FFFFFF'}};
      own.variant = 'dark1';
    }
    if (own.lost) report({code: 'template-background-lost', path: `catalogs.custom.layouts.${id}.design`, message: `The background of the layout "${name}" has no OPF form; the layout has a plain one.`});
    const drawn = [...(own.drawn ? [own.drawn] : []), ...(slide.design?.decoration ?? drawings)], shade = variant ?? own.variant ?? 'light1';
    if (shade !== (design.variant ?? 'light1')) look.variant = shade;
    if (!same(drawn, design.decoration ?? [])) look.decoration = drawn;
    records[id] = {name, ...(record.type ? {type: record.type} : {}), ...record, ...(Object.keys(look).length ? {design: look} : {})};
    references.push({reference: `custom:${id}`, type: record.type, titled: layout.placeholders.some(({type}) => type === 'title' || type === 'ctrTitle')});
  }
  // The title of the slides without a layout is the one most layouts have, in what each of them states: a layout cannot take back a color.
  if (design.title === undefined && titles.length) {
    const looks = foreign.filter(({layout}) => layout.placeholders.some(({type}) => type === 'title')).map(({slide}) => slide.design?.title ?? {}), common = mostCommon(looks);
    const shared = Object.fromEntries(Object.entries(common).filter(([key]) => looks.every(look => look[key] !== undefined)));
    if (Object.keys(shared).length) design.title = shared;
  }
  for (const [id, record] of Object.entries(records)) if (record.type === undefined && record.design?.title && same(record.design.title, design.title)) records[id] = {...record, design: Object.fromEntries(Object.entries(record.design).filter(([key]) => key !== 'title'))};

  const start = references.find(({type}) => type === 'title') ?? references.find(({titled}) => titled) ?? references[0];
  const deck = {$schema: probe.$schema, name: probe.name, ...(probe.language !== undefined ? {language: probe.language} : {}), ...(probe.organization !== undefined ? {organization: probe.organization} : {}),
    design, slides: [{layout: start.reference, title: probe.name}],
    catalogs: {...probe.catalogs, ...(Object.keys(records).length ? {custom: {...probe.catalogs?.custom, layouts: records}} : {})}};
  if (!Object.keys(records).length && deck.catalogs.custom) delete deck.catalogs.custom;
  const used = assetsNamed(deck), assets = Object.fromEntries(Object.entries(probe.assets ?? {}).filter(([id]) => used.has(id)));

  // A template `toPotx` wrote has one slide, the empty title slide this deck starts with too.
  const samples = record && slides === 1 ? 0 : slides;
  if (samples && options.slides === 'keep') return finish(withSlides(await readDeck(entries, options), deck, assets));
  if (samples) leftOut(report, samples);
  return finish({...deck, ...(Object.keys(assets).length ? {assets} : {})});
}

const leftOut = (report, count) => report({code: 'template-slides-left-out', path: 'slides', message: `The template's ${count === 1 ? 'sample slide was' : `${count} sample slides were`} left out; import with slides: "keep" to have ${count === 1 ? 'it' : 'them'}.`});

// The template's own slides in place of the title slide. Both imports number their pictures, so a name both use goes to one of them.
function withSlides(kept, deck, assets) {
  const names = new Map(), all = {...kept.assets};
  for (const [id, asset] of Object.entries(assets)) {
    if (all[id] === undefined || same(all[id], asset)) { all[id] = asset; continue; }
    let name = `template-${id}`;
    for (let number = 2; all[name] !== undefined; number += 1) name = `template-${id}-${number}`;
    names.set(id, name);
    all[name] = asset;
  }
  const {design, catalogs} = renamed({design: deck.design, catalogs: deck.catalogs}, names);
  const custom = {...catalogs.custom, ...kept.catalogs?.custom, layouts: {...catalogs.custom?.layouts, ...kept.catalogs?.custom?.layouts}};
  return {...kept, design: {...design, ...kept.design}, catalogs: {...catalogs, ...kept.catalogs, ...(Object.keys(custom.layouts).length ? {custom} : {})}, ...(Object.keys(all).length ? {assets: all} : {})};
}

function schemeOf(deck, catalogs) {
  const scheme = deck.design?.colorScheme, reference = typeof scheme === 'string' ? scheme : scheme?.id;
  let base;
  if (reference) try { base = resolveReference(deck, 'colorSchemes', reference, {catalogs: catalogs ?? [gallery]})?.record; } catch { base = undefined; }
  return {...base, ...(plain(scheme) ? scheme : {})};
}

