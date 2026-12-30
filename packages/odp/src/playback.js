// What a deck does while it is presented, as OpenDocument says it: how a slide arrives (`design.transition`), when it moves on
// (`design.advance`) and the clips it plays (`video`). The same tables read them back.
import { element } from './odf.js';
import { stepsXml } from './reveals.js';

/** A length of time in seconds, without a floating-point tail. */
const seconds = (value) => String(Number(value.toFixed(3)));
// Each arrives from the end edge: from the right, and from the left in a right-to-left deck.
const TRANSITIONS = {
  fade: () => ({ 'smil:type': 'fade', 'smil:subtype': 'crossfade' }),
  // OpenDocument has no Morph.
  morph: () => ({ 'smil:type': 'fade', 'smil:subtype': 'crossfade' }),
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

/**
 * The slide's animation tree: the exact length of its transition, the clips that start with it, and what each click shows (`steps`, see
 * reveals.js). `page` is the page's id. A clip in a part that waits starts with it (`clip.step`).
 */
export function playbackXml({ transition, rtl, length, first }, clips, page, steps = []) {
  const drawn = TRANSITIONS[transition?.type]?.(rtl), playing = clips.filter((clip) => clip.auto && clip.seconds);
  const arrives = drawn ? element('anim:par', { 'smil:begin': `${page}.begin` }, element('anim:transitionFilter', { 'smil:dur': `${seconds(transition.duration)}s`, ...drawn })) : '';
  const play = (clip, node) => element('anim:par', { 'smil:begin': '0s', 'smil:fill': 'hold', 'presentation:node-type': node, 'presentation:preset-class': 'media-call' },
    element('anim:command', { 'smil:dur': clip.loop ? 'indefinite' : `${seconds(clip.seconds)}s`, 'smil:fill': 'hold', 'smil:targetElement': clip.id, 'anim:command': 'play' }));
  const plays = playing.filter((clip) => !clip.step).map((clip, index) => play(clip, index ? 'with-previous' : 'after-previous')).join('');
  const groups = (plays ? element('anim:par', { 'smil:begin': '0s', 'smil:fill': 'hold' }, element('anim:par', { 'smil:begin': '0s', 'smil:fill': 'hold' }, plays)) : '') +
    (steps.length ? stepsXml(steps, { rtl, length, first, plays: (step) => playing.filter((clip) => clip.step === step).map((clip) => play(clip, 'with-previous')).join('') }) : '');
  const sequence = groups ? element('anim:seq', { 'smil:dur': 'indefinite', 'presentation:node-type': 'main-sequence' }, groups) : '';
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
