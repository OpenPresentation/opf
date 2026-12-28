// What a deck does while it is presented, as OpenDocument says it: how a slide arrives (`design.transition`), when it moves on
// (`design.advance`) and the clips it plays (`video`). The same tables read them back.
import { element } from './odf.js';

const u32 = (bytes, at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
const typeAt = (bytes, at) => String.fromCharCode(bytes[at + 4], bytes[at + 5], bytes[at + 6], bytes[at + 7]);

/** The boxes of an MP4 between two offsets: `{type, start, end}` of each one's content. */
function* boxes(bytes, from, to) {
  for (let at = from; at + 8 <= to; ) {
    let size = u32(bytes, at), head = 8;
    if (size === 1) {
      if (at + 16 > to) return;
      size = u32(bytes, at + 8) * 2 ** 32 + u32(bytes, at + 12); head = 16;
    } else if (size === 0) size = to - at;
    if (size < head || at + size > to) return;
    yield { type: typeAt(bytes, at), start: at + head, end: at + size };
    at += size;
  }
}
const child = (bytes, parent, type) => [...boxes(bytes, parent.start, parent.end)].find((box) => box.type === type);

/** The length in seconds and the picture's size of an MP4, or undefined when the bytes are no MP4 with a picture. */
export function readMp4(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16 || typeAt(bytes, 0) !== 'ftyp') return undefined;
  const moov = child(bytes, { start: 0, end: bytes.length }, 'moov'), header = moov && child(bytes, moov, 'mvhd');
  if (!header || header.end - header.start < 32) return undefined;
  const wide = bytes[header.start] === 1, at = header.start + (wide ? 20 : 12), scale = u32(bytes, at), length = wide ? u32(bytes, at + 4) * 2 ** 32 + u32(bytes, at + 8) : u32(bytes, at + 4);
  if (!(scale > 0 && length > 0)) return undefined;
  for (const track of [...boxes(bytes, moov.start, moov.end)].filter((box) => box.type === 'trak')) {
    const own = child(bytes, track, 'tkhd');
    if (!own || own.end - own.start < 84) continue;
    // 16.16 numbers at the end of the header; a quarter turn in the matrix before them swaps the sides.
    const width = u32(bytes, own.end - 8) / 65536, height = u32(bytes, own.end - 4) / 65536, turned = u32(bytes, own.end - 44) === 0;
    if (width > 0 && height > 0) return { seconds: length / scale, ...(turned ? { width: height, height: width } : { width, height }) };
  }
  return undefined;
}

/** A length of time in seconds, without a floating-point tail. */
const seconds = (value) => String(Number(value.toFixed(3)));
// Each arrives from the end edge: from the right, and from the left in a right-to-left deck.
const TRANSITIONS = {
  fade: () => ({ 'smil:type': 'fade', 'smil:subtype': 'crossfade' }),
  push: (rtl) => ({ 'smil:type': 'pushWipe', 'smil:subtype': rtl ? 'fromLeft' : 'fromRight' }),
  cover: (rtl) => ({ 'smil:type': 'slideWipe', 'smil:subtype': rtl ? 'fromLeft' : 'fromRight' }),
  wipe: (rtl) => ({ 'smil:type': 'barWipe', 'smil:subtype': 'leftToRight', 'smil:direction': rtl ? undefined : 'reverse' }),
};

/** The page style's part of a slide's playback: how it arrives, and after how many seconds it moves on by itself. */
export function playbackStyle({ transition, after, rtl }) {
  const drawn = TRANSITIONS[transition?.type]?.(rtl);
  return {
    ...(after === undefined ? {} : { 'presentation:transition-type': 'automatic', 'presentation:duration': `PT${seconds(after)}S` }),
    ...(drawn ? { ...drawn, 'presentation:transition-speed': transition.duration <= 0.5 ? 'fast' : transition.duration <= 1 ? 'medium' : 'slow' } : {}),
  };
}

/** The slide's animation tree: the exact length of its transition, and the clips that start with it. `page` is the page's id. */
export function playbackXml({ transition, rtl }, clips, page) {
  const drawn = TRANSITIONS[transition?.type]?.(rtl), playing = clips.filter((clip) => clip.auto && clip.seconds);
  const arrives = drawn ? element('anim:par', { 'smil:begin': `${page}.begin` }, element('anim:transitionFilter', { 'smil:dur': `${seconds(transition.duration)}s`, ...drawn })) : '';
  const plays = playing.map((clip, index) =>
    element('anim:par', { 'smil:begin': '0s', 'smil:fill': 'hold', 'presentation:node-type': index ? 'with-previous' : 'after-previous', 'presentation:preset-class': 'media-call' },
      element('anim:command', { 'smil:dur': clip.loop ? 'indefinite' : `${seconds(clip.seconds)}s`, 'smil:fill': 'hold', 'smil:targetElement': clip.id, 'anim:command': 'play' }))).join('');
  const sequence = plays ? element('anim:seq', { 'smil:dur': 'indefinite', 'presentation:node-type': 'main-sequence' }, element('anim:par', { 'smil:begin': '0s', 'smil:fill': 'hold' }, element('anim:par', { 'smil:begin': '0s', 'smil:fill': 'hold' }, plays))) : '';
  return arrives || sequence ? element('anim:par', { 'presentation:node-type': 'timing-root' }, arrives + sequence) : '';
}

const PT = /^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/;
const SPEED = { fast: 0.5, medium: 0.75, slow: 1 };
/** `design.transition` and `design.advance` as a page's style (and its transition filter's length) states them. */
export function readPlayback(property, filterSeconds) {
  const type = { fade: 'fade', pushWipe: 'push', slideWipe: 'cover', barWipe: 'wipe' }[property('smil:type')];
  const [, hours = 0, minutes = 0, rest = 0] = PT.exec(property('presentation:duration') ?? '') ?? [], after = Number(hours) * 3600 + Number(minutes) * 60 + Number(rest);
  const duration = filterSeconds > 0 ? Math.min(10, filterSeconds) : SPEED[property('presentation:transition-speed')];
  return {
    ...(type ? { transition: duration && duration !== 0.5 ? { type, duration } : type } : {}),
    ...(property('presentation:transition-type') === 'automatic' && after > 0 ? { advance: { on: 'click-or-time', after } } : {}),
  };
}
