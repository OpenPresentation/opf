// opf#1865: PowerPoint's own playback. A clip whose file the exporter has becomes a native video (a picture with a media part), and
// `design.advance` and `design.transition` become the slide's timing and transition. Works on the finished package parts, by shape name.
import {svgBlipRelationship} from './svg-image.js';
import {strFromU8, strToU8} from 'fflate';
import {attachTextTags, decodeTextTag} from './code-provenance.js';
import {XMLParser} from './xml.js';
import {buildsXml, entranceXml} from './reveals.js';
import {REVEAL_DURATION, stepTimes} from '@openpresentation/opf';

const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P14 = 'http://schemas.microsoft.com/office/powerpoint/2010/main';
const P159 = 'http://schemas.microsoft.com/office/powerpoint/2015/09/main';
const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const escape = text => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const u32 = (bytes, at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
const typeAt = (bytes, at) => String.fromCharCode(...bytes.subarray(at + 4, at + 8));

/** The boxes of an MP4 between two offsets, as `{type, start, end}` of their content. Stops at the first box that does not fit. */
function* boxes(bytes, from, to) {
  for (let at = from; at + 8 <= to;) {
    let size = u32(bytes, at), head = 8;
    if (size === 1) { if (at + 16 > to) return; size = u32(bytes, at + 8) * 2 ** 32 + u32(bytes, at + 12); head = 16; }
    else if (size === 0) size = to - at;
    if (size < head || at + size > to) return;
    yield {type: typeAt(bytes, at), start: at + head, end: at + size};
    at += size;
  }
}

/** The length of an MP4 in seconds from its movie header, or undefined when the bytes are not an MP4 with one. */
export function mp4Seconds(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16 || typeAt(bytes, 0) !== 'ftyp') return undefined;
  const moov = [...boxes(bytes, 0, bytes.length)].find(box => box.type === 'moov');
  const header = moov && [...boxes(bytes, moov.start, moov.end)].find(box => box.type === 'mvhd');
  if (!header || header.end - header.start < 32) return undefined;
  const wide = bytes[header.start] === 1, at = header.start + (wide ? 20 : 12), scale = u32(bytes, at);
  const length = wide ? u32(bytes, at + 4) * 2 ** 32 + u32(bytes, at + 8) : u32(bytes, at + 4);
  return scale > 0 && length > 0 ? length / scale : undefined;
}

/** The size of an MP4's picture in pixels, from its first track that has one. */
export function mp4Size(bytes) {
  const moov = [...boxes(bytes, 0, bytes.length)].find(box => box.type === 'moov');
  for (const track of moov ? [...boxes(bytes, moov.start, moov.end)].filter(box => box.type === 'trak') : []) {
    const header = [...boxes(bytes, track.start, track.end)].find(box => box.type === 'tkhd');
    if (!header || header.end - header.start < 84) continue;
    // 16.16 numbers at the end of the header; a quarter turn in the matrix before them swaps the sides.
    const width = u32(bytes, header.end - 8) / 65536, height = u32(bytes, header.end - 4) / 65536, turned = u32(bytes, header.end - 44) === 0;
    if (width > 0 && height > 0) return turned ? {width: height, height: width} : {width, height};
  }
  return undefined;
}

/** How long the camera takes from one slide's model to the next, in milliseconds, as the web presenter's. */
const MORPH_LENGTH = 1400;
/** A deck's own fade under the Morph of a 3D model. */
const OWN_FADE = '<p:fade thruBlk="0"/>';

const TRANSITIONS = {fade: () => '<p:fade/>', push: dir => `<p:push dir="${dir}"/>`, wipe: dir => `<p:wipe dir="${dir}"/>`, cover: dir => `<p:cover dir="${dir}"/>`};

/**
 * The slide's `p:transition`, or '' when it has neither a transition nor a time. `advance` is `{on, milliseconds}` and `transition`
 * `{type, duration}`. A length in milliseconds is a PowerPoint 2010 attribute, so older readers get the nearest named speed.
 */
export function transitionXml({advance, transition, rtl = false, morph = false}) {
  const milliseconds = advance?.on === 'click' ? undefined : advance?.milliseconds, draw = TRANSITIONS[transition?.type === 'morph' ? 'fade' : transition?.type];
  const timed = Number.isFinite(milliseconds);
  if (!draw && !timed && !morph) return '';
  const attributes = `${timed && advance.on === 'time' ? ' advClick="0"' : ''}${timed ? ` advTm="${Math.max(0, Math.round(milliseconds))}"` : ''}`;
  if (morph && transition?.type !== 'morph') {
    // The slide shows the 3D model of the one before it: Morph moves the camera. The deck's own transition is the fallback. A fade there names
    // its default (`thruBlk`), so import can tell it from the plain fade beside a Morph that the deck itself asks for.
    const length = draw ? Math.round(transition.duration * 1000) : MORPH_LENGTH, speed = length <= 500 ? 'fast' : length <= 1000 ? 'med' : 'slow';
    return `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice xmlns:p159="${P159}" Requires="p159"><p:transition xmlns:p14="${P14}" spd="${speed}" p14:dur="${length}"${attributes}><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="${speed}"${attributes}${draw ? `>${transition.type === 'fade' ? OWN_FADE : draw(rtl ? 'r' : 'l')}</p:transition>` : '/>'}</mc:Fallback></mc:AlternateContent>`;
  }
  if (!draw) return `<p:transition${attributes}/>`;
  const length = Math.round(transition.duration * 1000), speed = length <= 500 ? 'fast' : length <= 1000 ? 'med' : 'slow', body = draw(rtl ? 'r' : 'l');
  // PowerPoint 2019 and later play a Morph; the others the fade beside it.
  if (transition.type === 'morph') return `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice xmlns:p159="${P159}" Requires="p159"><p:transition spd="${speed}" xmlns:p14="${P14}" p14:dur="${length}"${attributes}><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="${speed}"${attributes}>${body}</p:transition></mc:Fallback></mc:AlternateContent>`;
  return `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice xmlns:p14="${P14}" Requires="p14"><p:transition spd="${speed}" p14:dur="${length}"${attributes}>${body}</p:transition></mc:Choice><mc:Fallback><p:transition spd="${speed}"${attributes}>${body}</p:transition></mc:Fallback></mc:AlternateContent>`;
}

/**
 * The slide's `p:timing`: each clip is a media node, and one that plays by itself starts with the slide, or with the click that shows it.
 * `steps` is what each click shows (reveals.js); on a slide that moves by itself they come one after another, sharing its time. A 3D model
 * that comes apart (`{shape, milliseconds, animation, click, labels}`) plays that animation of its file, by itself or on a click, and then its
 * labels appear.
 */
export function timingXml(clips, models = [], {steps = [], advance, rtl = false} = {}) {
  if (!clips.length && !models.length && !steps.length) return '';
  let id = 2;
  const next = () => (id += 1), target = clip => `<p:tgtEl><p:spTgt spid="${clip.shape}"/></p:tgtEl>`, at = delay => `<p:stCondLst><p:cond delay="${delay}"/></p:stCondLst>`, now = at(0);
  const stepOf = clip => steps.findIndex(({targets}) => targets.some(({object}) => object.id === clip.shape));
  const play = (clip, node, delay = 0) => `<p:par><p:cTn id="${next()}" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="${node}">${at(delay)}<p:childTnLst><p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="${next()}" dur="${Math.max(1, Math.round(clip.seconds * 1000))}" fill="hold"/>${target(clip)}</p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par>`;
  const own = clips.filter(clip => clip.play !== 'click'), total = advance?.on === 'click' ? undefined : advance?.milliseconds, timed = steps.length > 0 && Number.isFinite(total);
  const times = timed ? stepTimes(total - (advance.hold ?? 0), steps.length, advance.hold === undefined ? 0 : stepOf(clips[0]) + 1) : [];
  // One start or click: what plays together, and what follows it.
  const group = (condition, ...stages) => `<p:par><p:cTn id="${next()}" fill="hold">${condition}<p:childTnLst>${stages.map(({delay = 0, draw}) => `<p:par><p:cTn id="${next()}" fill="hold">${at(delay)}<p:childTnLst>${draw()}</p:childTnLst></p:cTn></p:par>`).join('')}</p:childTnLst></p:cTn></p:par>`;
  const apart = (model, node, delay = 0) => `<p:par><p:cTn id="${next()}" presetID="100" presetClass="emph" presetSubtype="${model.animation + 1}" fill="hold" nodeType="${node}">${at(delay)}<p:childTnLst><p:anim calcmode="lin" valueType="num"><p:cBhvr><p:cTn id="${next()}" dur="${model.milliseconds}" fill="hold"/>${target(model)}<p:attrNameLst><p:attrName>embedded${model.animation + 1}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:fltVal val="0"/></p:val></p:tav><p:tav tm="100000"><p:val><p:fltVal val="1"/></p:val></p:tav></p:tavLst></p:anim></p:childTnLst></p:cTn></p:par>`;
  const appear = (shape, index) => `<p:par><p:cTn id="${next()}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" grpId="0" nodeType="${index ? 'withEffect' : 'afterEffect'}">${now}<p:childTnLst><p:set><p:cBhvr><p:cTn id="${next()}" dur="1" fill="hold">${now}</p:cTn>${target({shape})}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set><p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${next()}" dur="400"/>${target({shape})}</p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par>`;
  // A model comes apart, and its labels appear once the parts stand still. Labels that a click shows with their block are not shown again.
  const shown = new Set(steps.flatMap(({targets}) => targets.map(({object}) => object.id))), labelsOf = moved => moved.flatMap(model => model.labels).filter(label => !shown.has(label));
  const following = moved => { const labels = labelsOf(moved); return labels.length ? [{delay: Math.max(...moved.map(model => model.milliseconds)), draw: () => labels.map(appear).join('')}] : []; };
  const selves = models.filter(model => !model.click), beginning = selves.filter(model => stepOf(model) < 0);
  const length = REVEAL_DURATION * 1000;
  const arrive = (index, first, delay = 0) => [
    ...steps[index].targets.map((entry, place) => entranceXml(entry, {next, rtl, delay, length, node: place || !first ? 'withEffect' : first})),
    ...own.filter(clip => stepOf(clip) === index).map(clip => play(clip, 'withEffect', delay)),
    ...selves.filter(model => stepOf(model) === index).map(model => apart(model, 'withEffect', delay)),
  ];
  const starting = own.filter(clip => stepOf(clip) < 0), groups = [];
  // What starts with the slide, and on a slide that moves by itself every step at its time.
  if (starting.length || beginning.length || timed) groups.push(group('<p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst>', {draw: () => [
    ...starting.map((clip, index) => play(clip, index ? 'withEffect' : 'afterEffect')),
    ...beginning.map((model, index) => apart(model, index || starting.length ? 'withEffect' : 'afterEffect')),
    ...times.flatMap((time, index) => arrive(index, index || starting.length || beginning.length ? undefined : 'afterEffect', time)),
  ].join('')}, ...following(beginning)));
  if (!timed) steps.forEach((_, index) => groups.push(group(at('indefinite'), {draw: () => arrive(index, 'clickEffect').join('')})));
  for (const model of models.filter(entry => entry.click)) groups.push(group(at('indefinite'), {draw: () => apart(model, 'clickEffect')}, ...following([model])));
  const main = groups.length
    ? `<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${groups.join('')}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>` : '';
  const media = clips.map(clip => `<p:video><p:cMediaNode vol="80000"${clip.muted ? ' mute="1"' : ''}><p:cTn id="${next()}"${clip.loop ? ' repeatCount="indefinite"' : ''} fill="hold" display="0">${at('indefinite')}</p:cTn>${target(clip)}</p:cMediaNode></p:video>`).join('');
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>${main}${media}</p:childTnLst></p:cTn></p:par></p:tnLst>${buildsXml(steps, labelsOf(models))}</p:timing>`;
}

// In `full` provenance the picture of a clip carries OPF_CLIP_V1: {v, path, video (the authored value), assets? (the registry entries it names),
// clip and poster (the keys of the embedded file and of its picture), vector? (the key of that picture's SVG)}. Import restores the block while both files are the exported ones.
export const CLIP_TAG = 'OPF_CLIP_V1';
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];

// The SVG of a picture that carries one beside its PNG.
const vector = picture => /<asvg:svgBlip\b[^>]*r:embed="([^"]+)"/.exec(picture)?.[1];

/** Tag the clips' pictures. `records` maps a shape name to `{v, path, video, assets?}`; `keyFor(part, relationship id)` is the key of a file. */
export function tagClips(entries, records, keyFor) {
  if (!records.size) return;
  const found = new Map();
  for (const part of Object.keys(entries).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path)).sort())
    for (const [picture] of strFromU8(entries[part]).matchAll(/<p:pic>[\s\S]*?<\/p:pic>/g)) {
      const name = /<p:cNvPr\b[^>]*\bname="([^"]+)"/.exec(picture)?.[1], record = records.get(name);
      if (record) found.set(name, {...record, clip: keyFor(part, /<p14:media\b[^>]*r:embed="([^"]+)"/.exec(picture)[1]), poster: keyFor(part, /<a:blip\b[^>]*r:embed="([^"]+)"/.exec(picture)[1]), ...(vector(picture) ? {vector: keyFor(part, vector(picture))} : {})});
    }
  attachTextTags(entries, found, CLIP_TAG, 'opfClip', 'clip', {pictures: true});
}

/**
 * The clips of one imported slide as `{pictures: Map<index, payload>, assets}`. `keyOf(relationship id)` is the key of a file, and `valid`
 * checks a restored block. A tagged picture that was changed is reported and imported as an ordinary picture.
 */
export function importClips({pictures, registry = {}, relationships, entries, slideIndex, keyOf, valid, report}) {
  const found = {pictures: new Map(), assets: {}};
  for (const [index, picture] of pictures.entries()) {
    const own = picture?.['p:nvPicPr']?.['p:nvPr'], tags = [];
    for (const link of array(own?.['p:custDataLst']?.['p:tags'])) {
      const part = entries[relationships.get(link['r:id'])?.path];
      try { if (part) tags.push(...array(parser.parse(strFromU8(part))['p:tagLst']?.['p:tag'])); } catch { /* read as an ordinary picture */ }
    }
    const tag = tags.filter(entry => String(entry.name ?? '').toUpperCase() === CLIP_TAG);
    if (!tag.length) continue;
    let record;
    try { record = tag.length === 1 ? decodeTextTag(tag[0].val) : undefined; } catch { /* reported below */ }
    const media = array(own['p:extLst']?.['p:ext']).map(entry => entry['p14:media']?.['r:embed']).find(Boolean), blip = picture['p:blipFill']?.['a:blip'], poster = blip?.['r:embed'];
    // A PowerPoint save keeps a clip's SVG picture and drops the PNG beside it.
    const drawing = svgBlipRelationship(blip);
    const samePoster = () => poster ? keyOf(poster) === record.poster : Boolean(drawing) && record.vector !== undefined && keyOf(drawing) === record.vector;
    const payload = record && {type: 'video', video: record.video};
    const reason = record?.v !== 1 || !valid(payload, record.assets ?? {}) ? 'its record is not valid' : !media || keyOf(media) !== record.clip ? 'its clip was replaced' : !samePoster() ? 'its picture was replaced'
      : Object.entries(record.assets ?? {}).some(([id, asset]) => Object.hasOwn(registry, id) && JSON.stringify(registry[id]) !== JSON.stringify(asset)) ? 'its stored assets conflict with another video' : undefined;
    if (reason) { report({code: 'clip-provenance-changed', path: `slides.${slideIndex}.pictures.${index}`, message: `A video was imported as a picture because ${reason}.`}); continue; }
    found.pictures.set(index, payload);
    Object.assign(found.assets, record.assets);
    Object.assign(registry, record.assets);
  }
  return found;
}

/**
 * The `design.advance` and `design.transition` a slide's XML states, or undefined for what it does not state or OPF does not have. `changed`
 * names a transition OPF does not have (opf#2059): the slide takes the one the file gives older programs when OPF has that, else none.
 */
export function readPlayback(source) {
  // The Morph the export writes between two slides with one 3D model: the deck's own transition is in its fallback, and its length in the Morph.
  const morph = source.includes('name="!!3D model ') && !/<mc:Fallback\b[^>]*>\s*<p:transition\b[^>]*>\s*<p:fade\s*\/>/.test(source) && /<mc:Choice\b[^>]*>\s*<p:transition\b[^>]*>\s*<p159:morph\b/.exec(source), span = morph && /\bp14:dur="(\d+)"/.exec(morph[0])?.[1];
  const xml = morph ? source.slice(0, morph.index) + source.slice(source.indexOf('<mc:Fallback', morph.index)).replace(/<p:transition\b/, `<p:transition${span ? ` p14:dur="${span}"` : ''}`) : source;
  const element = /<p:transition\b([^>]*?)(?:\/>|>([\s\S]*?)<\/p:transition>)/.exec(xml);
  if (!element) return {};
  const [, attributes, body = ''] = element, attribute = name => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1];
  const named = /<(?:\w+:)?(\w+)\b/.exec(body)?.[1], own = /<p(?:159)?:(fade|push|wipe|cover|morph)\b/, second = /<mc:Fallback\b[^>]*>\s*<p:transition\b[^>]*>([\s\S]*?)<\/p:transition>/.exec(xml)?.[1];
  // A plain cut is what a slide without a transition does.
  const type = (own.exec(body) ?? own.exec(second ?? ''))?.[1], changed = named !== undefined && named !== type && !(named === 'cut' && !/thruBlk="(?:1|true)"/.test(body)) ? named : undefined;
  const time = Number(attribute('advTm')), length = Number(attribute('p14:dur')) || {fast: 500, med: 750, slow: 1000}[attribute('spd') ?? 'fast'];
  return {
    ...(attribute('advTm') !== undefined && time > 0 ? {advance: {on: ['0', 'false'].includes(attribute('advClick')) ? 'time' : 'click-or-time', after: time / 1000}} : {}),
    ...(type ? {transition: {type, duration: length / 1000}} : {}),
    ...(changed ? {changed} : {}),
  };
}

/**
 * Write the playback of every slide into the package. `clips` maps a picture's shape name to `{bytes, seconds, play, loop, muted, trim}` and
 * `slides` holds each slide's `{advance, transition, morph}` in order. `models` maps a picture's shape name to `{milliseconds, animation, click, labels}`,
 * a 3D model that comes apart and the names of its labels' shapes, `reveals` what each click shows (`animatedSteps`). Equal files share one media part.
 */
export function writePlayback(entries, {clips = new Map(), models = new Map(), slides = [], reveals = [], rtl = false} = {}) {
  const media = new Map();
  const partOf = bytes => {
    const known = media.get(bytes);
    if (known) return known;
    const name = `opfClip${media.size + 1}.mp4`;
    entries[`ppt/media/${name}`] = bytes;
    media.set(bytes, name);
    return name;
  };
  for (const [index, playback] of slides.entries()) {
    const path = `ppt/slides/slide${index + 1}.xml`, relationships = `ppt/slides/_rels/slide${index + 1}.xml.rels`;
    if (!entries[path]) continue;
    const source = strFromU8(entries[path]), links = [], timed = [];
    let xml = source.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, picture => {
      const head = /<p:cNvPr\b[^>]*>/.exec(picture)?.[0] ?? '', name = /\bname="([^"]*)"/.exec(head)?.[1], shape = /\bid="(\d+)"/.exec(head)?.[1];
      const clip = [...clips].find(([key]) => escape(key) === name)?.[1];
      if (!clip || !shape) return picture;
      const target = `../media/${partOf(clip.bytes)}`, video = `rIdOpfVideo${links.length + 1}`, embed = `rIdOpfMedia${links.length + 1}`;
      links.push(`<Relationship Id="${video}" Type="${R}/video" Target="${target}"/><Relationship Id="${embed}" Type="http://schemas.microsoft.com/office/2007/relationships/media" Target="${target}"/>`);
      const from = Math.round((clip.trim?.from ?? 0) * 1000), to = clip.trim?.to === undefined ? 0 : Math.max(0, Math.round((clip.seconds - clip.trim.to) * 1000));
      timed.push({...clip, shape, seconds: Math.max(0.001, clip.seconds - (from + to) / 1000)});
      const trim = from || to ? `<p14:trim${from ? ` st="${from}"` : ''}${to ? ` end="${to}"` : ''}/>` : '';
      const file = `<a:videoFile r:link="${video}"/>`, extension = `<p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="${P14}" r:embed="${embed}">${trim}</p14:media></p:ext></p:extLst>`;
      // The click plays the clip; the shape keeps no link of its own.
      const plain = head.replace(/\/?>$/, '');
      const linked = picture.replace(/<p:cNvPr\b[^>]*?(?:\/>|>([\s\S]*?)<\/p:cNvPr>)/, (_all, inner = '') => `${plain}><a:hlinkClick r:id="" action="ppaction://media"/>${inner.replace(/<a:hlinkClick\b[^>]*?(?:\/>|>[\s\S]*?<\/a:hlinkClick>)/, '')}</p:cNvPr>`);
      return linked.replace(/<p:nvPr\s*\/>|<p:nvPr>([\s\S]*?)<\/p:nvPr>/, (_all, inner = '') => `<p:nvPr>${file}${inner}${extension}</p:nvPr>`);
    });
    const shapeOf = name => { const head = [...xml.matchAll(/<p:cNvPr\b[^>]*>/g)].map(([tag]) => tag).find(tag => tag.includes(` name="${escape(name)}"`)); return head && /\bid="(\d+)"/.exec(head)?.[1]; };
    const moved = [...models].flatMap(([name, model]) => { const shape = shapeOf(name); return shape ? [{...model, shape, labels: model.labels.map(shapeOf).filter(Boolean)}] : []; });
    const added = transitionXml({...playback, rtl}) + timingXml(timed, moved, {steps: reveals[index], advance: playback.advance, rtl});
    if (added) {
      // CT_Slide: cSld, clrMapOvr, transition, timing, extLst.
      const at = [/<\/p:clrMapOvr>|<p:clrMapOvr\s*\/>/, /<\/p:cSld>/].map(pattern => pattern.exec(xml)).find(Boolean);
      xml = `${xml.slice(0, at.index + at[0].length)}${added}${xml.slice(at.index + at[0].length)}`;
    }
    if (xml !== source) entries[path] = strToU8(xml);
    if (links.length) entries[relationships] = strToU8(strFromU8(entries[relationships]).replace('</Relationships>', `${links.join('')}</Relationships>`));
  }
  if (media.size) {
    const types = strFromU8(entries['[Content_Types].xml']);
    if (!/Extension="mp4"/i.test(types)) entries['[Content_Types].xml'] = strToU8(types.replace(/<Default\b/, '<Default Extension="mp4" ContentType="video/mp4"/><Default'));
  }
  return media.size;
}
