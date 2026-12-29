// Every color of an exported slide follows PowerPoint's four background styles (Design > Variants > Background Styles).
//
// A background style changes which theme slot the roles bg1, tx1, bg2 and tx2 name; the accents and the slots themselves (dk1, lt1, dk2, lt2)
// stay. So a color that belongs to the page (text, a hairline, a gray) must be written as a role, and a color that belongs to a mark that
// does not change (a label on an accent bar) must be written as a slot, or the two part company when the style changes:
//
// - a gray between the text and the background is a luminance transform of a role that lands on the right gray on both a light and a dark
//   style (followTransform). `tx1` with `lumMod x, lumOff 1 - x`, PowerPoint's own "Text 1, Lighter", only ever gets lighter: it turned a
//   quiet gridline nearly white on a dark style. The transform is opaque, so a gray looks the same over a gridline, a card or a picture.
// - whatever is drawn on a fill that stays (an accent, a picture, a literal color) names its slot (pinToGrounds), as the text of
//   PowerPoint's own accent shapes does (`lt1`).
//
// On the style the deck is written in, every color is what it was: the transforms give the color the preview draws.
import {applyHslTransforms, clrMapAttributes, resolveColorRoles} from '@openpresentation/opf/composition';
import {isDrawingMark} from './background-drawing.js';

const OPPOSITE = Object.freeze({light1: 'dark1', light2: 'dark2', dark1: 'light1', dark2: 'light2'});
const ROLE = /<a:schemeClr val="(bg1|tx1|bg2|tx2)"/g;
/** The largest difference of one channel (0 to 255) at which a transform still counts as the color itself. */
const SAME = 2;
/** How far a gray may lie off the line between the background and the text (a channel, 0 to 255) and still be a mix of the two. */
const ON_LINE = 9;

const channels = hex => [0, 2, 4].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
const toHex = values => values.map(value => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, '0')).join('').toUpperCase();
const six = value => typeof value === 'string' && /^#?[\da-f]{6}/i.test(value) ? value.replace(/^#/, '').slice(0, 6).toUpperCase() : undefined;
const difference = (a, b) => { const other = channels(b); return Math.max(...channels(a).map((value, index) => Math.abs(value - other[index]))); };

function hsl(hex) {
  const [r, g, b] = channels(hex).map(value => value / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return {h: 0, s: 0, l};
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return {h: h * 60, s: l > .5 ? d / (2 - max - min) : d / (max + min), l};
}
function fromHsl({h, s, l}) {
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const channel = turn => { const t = (turn + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); };
  return s === 0 ? toHex([l * 255, l * 255, l * 255]) : toHex([channel(h / 360 + 1 / 3), channel(h / 360), channel(h / 360 - 1 / 3)]);
}
const clamp = value => Math.min(1, Math.max(0, value));

// The order in which a transform's elements are written and applied. A negative lumOff comes before the lumMod, so that a light role is not cut
// off at white between the two.
const TRANSFORMS = ['hue', 'hueOff', 'sat', 'satMod', 'lumMod', 'lumOff'], DARKENING = ['hue', 'hueOff', 'sat', 'satMod', 'lumOff', 'lumMod'];
/** The DrawingML color transforms of a scheme entry (`{hue, hueOff, sat, satMod, lumMod, lumOff}`), and its whole `a:schemeClr`. */
export const transformXml = entry => (entry.lumOff < 0 ? DARKENING : TRANSFORMS).filter(name => entry[name] !== undefined).map(name => `<a:${name} val="${entry[name]}"/>`).join('');
export const schemeXml = (entry, inner = '') => `<a:schemeClr val="${entry.value}">${transformXml(entry)}${inner}</a:schemeClr>`;

/** The RRGGBB that `{hue, hueOff, sat, satMod, lumMod, lumOff}` (DrawingML units, a negative lumOff before lumMod) makes of `hex`. */
export function applyFollowTransform(hex, {hue, hueOff, sat, satMod = 100000, lumMod = 100000, lumOff = 0} = {}) {
  if (hue === undefined && hueOff === undefined && sat === undefined && lumOff >= 0) return six(applyHslTransforms(`#${hex}`, {satMod, lumMod, lumOff}));
  const color = hsl(hex);
  return fromHsl({h: ((hue === undefined ? color.h : hue / 60000) + (hueOff ?? 0) / 60000 + 360) % 360, s: clamp((sat === undefined ? color.s : sat / 100000) * satMod / 100000), l: clamp(lumOff < 0 ? clamp(color.l + lumOff / 100000) * lumMod / 100000 : color.l * lumMod / 100000 + lumOff / 100000)});
}

// The transform nudged by at most 0.4% per value until it gives `target` to the byte: rounding to whole channels leaves the first guess one
// off about half the time. Returns the closest.
const NUDGES = Object.freeze([0, 100, -100, 200, -200, 300, -300, 400, -400]);
function exactTransform(hex, target, transform) {
  let best = {transform, miss: difference(applyFollowTransform(hex, transform), target)};
  if (best.miss === 0 || best.miss > SAME) return best;
  for (const lightness of NUDGES) {
    for (const saturation of NUDGES) {
      const next = {...transform, lumOff: transform.lumOff < 0 ? transform.lumOff + lightness : Math.max(0, transform.lumOff + lightness),
        ...(transform.sat === undefined ? {satMod: Math.max(0, transform.satMod + saturation * 4)} : {sat: Math.max(0, transform.sat + saturation)})};
      const miss = difference(applyFollowTransform(hex, next), target);
      if (miss < best.miss) best = {transform: next, miss};
      if (miss === 0) return best;
    }
  }
  return best;
}

/**
 * The transform of one role that is `own` on the slide as written and close to `other` on the opposite style. `roles` lists the candidates as
 * `{value, own, other}`: a role and the colors it names on the two styles. The lightness comes from both targets (two equations: lumMod and
 * lumOff), the saturation from `own`. Where the role's own hue misses `own`, a small turn of it (`a:hueOff`) keeps the opposite style near its own
 * hue, and a hue far off (a blue gray on cream) is written itself (`a:hue`). Undefined when no role gives `own` to within SAME.
 * `vivid` also takes a color with a hue of its own (a green that is dark on light and light on dark), whose hue and saturation are written
 * themselves, and a lightness beyond the role's (black where the text is a dark gray); it must give `own` to the byte.
 */
export function followTransform(own, other, roles, {vivid = false} = {}) {
  const target = hsl(own), opposite = hsl(other);
  let best;
  for (const role of roles) {
    const from = hsl(role.own), to = hsl(role.other), span = from.l - to.l;
    if (Math.abs(span) < .05) continue;
    const mod = (target.l - opposite.l) / span, off = target.l - mod * from.l;
    if (mod < (vivid ? .001 : 0) || off > 1 || (vivid ? off < -1 : off < -.0005 || (from.s < .001 && target.s > .02))) continue;
    const lightness = {lumMod: Math.round(mod * 100000), lumOff: Math.round((off < 0 ? off / mod : off) * 100000)};
    const base = {satMod: from.s < .001 ? 100000 : Math.round(target.s / from.s * 100000), lumMod: Math.round(mod * 100000), lumOff: Math.max(0, Math.round(off * 100000))};
    const turn = ((target.h - from.h + 540) % 360) - 180;
    for (const guess of [base, ...(from.s >= .001 && Math.abs(turn) <= 40 ? [{hueOff: Math.round(turn * 60000), ...base}] : []), {hue: Math.round(target.h * 60000) % 21600000, ...base},
      ...(vivid ? [target.s < .001 ? {satMod: 0, ...lightness} : {hue: Math.round(target.h * 60000) % 21600000, sat: Math.round(target.s * 100000), ...lightness}] : [])]) {
      const {transform, miss} = exactTransform(role.own, own, guess);
      if (miss > (vivid ? 0 : SAME)) continue;
      const far = difference(applyFollowTransform(role.other, transform), other) + (transform.hue === undefined ? 0 : 12) + (miss ? 15 : 0);
      if (!best || far < best.far) best = {far, entry: {value: role.value, ...transform}};
    }
  }
  return best?.entry;
}

/**
 * What a slide's colors are on its own style and on the opposite one: the roles and neutrals of both, or undefined for a slide whose colors do
 * not follow a style (its own color scheme, a background that is no light or dark slot).
 */
export function followStyles(context) {
  const roles = context.roles, opposite = OPPOSITE[roles?.map?.bg1];
  if (!opposite || context.schemeOverride || !roles.neutrals) return undefined;
  const accents = roles.map.accents, scheme = context.colorScheme ?? {};
  const own = resolveColorRoles(scheme, {variant: {background: roles.map.bg1, accents}}), other = resolveColorRoles(scheme, {variant: {background: opposite, accents}});
  const slot = (map, role, fallback) => six(scheme[map[role]]) ?? six(fallback);
  const pair = (role, name) => ({value: role, own: slot(roles.map, role, own[name]), other: slot(other.map, role, other[name])});
  const candidates = [pair('bg1', 'background'), pair('tx1', 'text')];
  if (candidates.some(role => !role.own || !role.other)) return undefined;
  return {roles, own, other, candidates, map: clrMapAttributes(roles.map),
    inverse: inverseText(scheme, candidates),
    accents: accents.map((name, index) => ({value: `accent${index + 1}`, hex: six(scheme[name])})).filter(accent => accent.hex)};
}

const COUNTERPART = Object.freeze({dk1: ['dark1', 'light1'], lt1: ['light1', 'dark1'], dk2: ['dark2', 'light2'], lt2: ['light2', 'dark2']});

/**
 * The entries of text that names a theme slot (`dk1`) or is plain black or white because no role of the slide's map has its color, for text
 * on a fill that follows the style: the black text of a light card on a dark slide is light once the style turns that card dark.
 */
function inverseText(scheme, candidates) {
  const entries = new Map(), add = (key, own, other) => { const entry = own && other && followTransform(own, other, candidates, {vivid: true}); if (entry) entries.set(key, entry); };
  for (const [slot, [own, other]] of Object.entries(COUNTERPART)) add(slot, six(scheme[own]), six(scheme[other]));
  add('000000', '000000', six(scheme.light1) ?? 'FFFFFF');
  add('FFFFFF', 'FFFFFF', six(scheme.dark1) ?? '000000');
  return entries;
}

/**
 * The entries of the text colors of a slide with a color scheme of its own, whose colors are literal because the file has one theme: its text
 * is written as the deck's text role (`deck` is the deck's color scheme) changed to its own color, so that it stays readable when the slide
 * gets a background style.
 */
export function followOwnText(context, deck) {
  const table = new Map(), roles = context.roles, opposite = OPPOSITE[roles?.map?.bg1];
  if (!opposite || !deck) return table;
  const own = resolveColorRoles(deck, {variant: {background: roles.map.bg1, accents: roles.map.accents}}), other = resolveColorRoles(deck, {variant: {background: opposite, accents: roles.map.accents}});
  const candidates = [{value: 'tx1', own: six(deck[roles.map.tx1]) ?? six(own.text), other: six(deck[other.map.tx1]) ?? six(other.text)}];
  if (!candidates[0].own || !candidates[0].other) return table;
  for (const [hex, target] of [[context.colors?.text, other.text], [context.colors?.mutedText, other.textSecondary]]) {
    const entry = six(hex) && six(target) && !table.has(six(hex)) && (six(hex) === candidates[0].own ? {value: 'tx1'} : followTransform(six(hex), six(target), candidates, {vivid: true}));
    if (entry) table.set(six(hex), entry);
  }
  return table;
}

/** The entry of a color that means the same on every style and is drawn in another shade on dark than on light: a metric's green or red. */
export const followSignal = (own, other, styles) => styles && six(own) && six(other) ? followTransform(six(own), six(other), styles.candidates, {vivid: true}) : undefined;

/** The scheme entry of a neutral (`name` of core SchemeNeutrals) that is a gray between text and background; undefined for a plain role. */
export function followNeutral(name, styles) {
  const own = six(styles.roles.neutrals[name]?.hex), other = six(styles.other.neutrals[name]?.hex);
  return own && other ? followTransform(own, other, styles.candidates) : undefined;
}

/**
 * The scheme entry of a derived literal: a mix of the slide's text and background (a muted bar, a table band, a gauge track) follows the
 * style, and a tint or shade of an accent follows the color scheme. Undefined for any other color.
 */
export function followDerived(hex, styles, {quiet = true} = {}) {
  const [background, text] = styles.candidates, back = channels(background.own), line = channels(text.own).map((value, index) => value - back[index]);
  const length = line.reduce((sum, value) => sum + value * value, 0), color = channels(hex);
  const share = color.reduce((sum, value, index) => sum + (value - back[index]) * line[index], 0) / length;
  if (share > .03 && share < .97 && Math.max(...color.map((value, index) => Math.abs(back[index] + share * line[index] - value))) <= ON_LINE) {
    const from = channels(background.other), to = channels(text.other);
    const entry = followTransform(hex, toHex(from.map((value, index) => value + share * (to[index] - value))), styles.candidates);
    if (entry) return entry;
  }
  const target = hsl(hex);
  if (target.s < .08 || target.l > .97 || target.l < .03) return undefined;
  for (const accent of styles.accents) {
    const from = hsl(accent.hex);
    if (from.s < .05) continue;
    const lighter = target.l >= from.l, share = lighter ? (target.l - from.l) / (1 - from.l) : 0;
    const guess = {satMod: Math.round(target.s / from.s * 100000), lumMod: Math.round((lighter ? 1 - share : target.l / from.l) * 100000), lumOff: Math.round(share * 100000)};
    // A tint or shade the engine derives is never more saturated than its accent; anything else is another color of the same hue.
    if (guess.satMod > 101000) continue;
    const {transform, miss} = exactTransform(accent.hex, hex, guess);
    if (miss === 0) return {value: accent.value, ...transform};
  }
  if (!quiet) return undefined;
  // A quiet tint: a little of an accent over the background. Its own hue and saturation, as light as the background it stands on.
  for (const accent of styles.accents) {
    const over = channels(accent.hex).map((value, index) => value - back[index]), size = over.reduce((sum, value) => sum + value * value, 0);
    if (size < 900) continue;
    const part = color.reduce((sum, value, index) => sum + (value - back[index]) * over[index], 0) / size;
    if (part < .05 || part > .6 || Math.max(...color.map((value, index) => Math.abs(back[index] + part * over[index] - value))) > 1) continue;
    const from = channels(background.other), to = channels(accent.hex);
    const entry = followTransform(hex, toHex(from.map((value, index) => value + part * (to[index] - value))), styles.candidates, {vivid: true});
    if (entry) return entry;
  }
  return undefined;
}

/** `table` with an entry for every derived literal of `xml` it does not hold ({@link followDerived}); the colors in the sets `literal` stay literal. `quiet: false` leaves the quiet tints. */
export function withDerivedColors(table, xml, styles, literal = [], {quiet = true} = {}) {
  if (!styles?.accents || !table.size) return table;
  let result = table;
  for (const [, value] of xml.matchAll(/<a:srgbClr val="([\dA-Fa-f]{6})"/g)) {
    const hex = value.toUpperCase();
    if (result.has(hex) || literal.some(colors => colors.has(hex))) continue;
    const entry = followDerived(hex, styles, {quiet});
    if (!entry) continue;
    if (result === table) result = new Map(table);
    result.set(hex, entry);
  }
  return result;
}

// ---------------------------------------------------------------------------
// What stands on a fill that stays

const pin = (xml, map) => xml.replace(ROLE, (match, role) => map[role] ? `<a:schemeClr val="${map[role]}"` : match);
// Presets whose box is mostly empty: what stands in the middle of a gauge's arc stands on the slide.
const HOLLOW = /<a:prstGeom prst="(?:blockArc|arc|donut|frame|halfFrame|bracePair|bracketPair|noSmoking|chord|corner|diagStripe)"/;
const isRole = value => /^(?:bg|tx)[12]$/.test(value);

// A blend or pattern of an accent and the background follows the style with its text; any other mix of a role and a fixed color stays.
const BLEND = /<a:(gradFill|pattFill)\b[\s\S]*?<\/a:\1>/;
const blendKind = xml => {
  const colors = [...xml.matchAll(/<a:(?:schemeClr|srgbClr|sysClr|prstClr) val="(\w+)"/g)].map(match => match[1]), roles = colors.filter(isRole);
  return roles.length && roles.every(role => role.startsWith('bg')) ? 'role' : roles.length === colors.length && roles.length ? 'role' : 'fixed';
};

/** The fill of a shape's or cell's properties: `role` (it follows the style), `fixed` (it does not) or undefined (none, or mostly see-through). */
function fillKind(properties) {
  const plain = properties.replace(/<a:ln\b[^>]*\/>|<a:ln\b[\s\S]*?<\/a:ln>|<a:ln[LRTB]\b[\s\S]*?<\/a:ln[LRTB]>/g, '');
  if (/<a:blipFill\b/.test(plain)) return 'fixed';
  const blend = BLEND.exec(plain)?.[0];
  if (blend) return blendKind(blend);
  const solid = /<a:solidFill>([\s\S]*?)<\/a:solidFill>/.exec(plain)?.[1];
  if (solid === undefined || Number(/<a:alpha val="(\d+)"/.exec(solid)?.[1] ?? 100000) < 50000) return undefined;
  if (HOLLOW.test(properties)) return undefined;
  return isRole(/<a:schemeClr val="(\w+)"/.exec(solid)?.[1] ?? '') ? 'role' : 'fixed';
}

const number = value => Number(value);
function transformOf(xml) {
  const match = /<(?:a|p):xfrm\b[^>]*>\s*<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>(?:\s*<a:chOff x="(-?\d+)" y="(-?\d+)"\/>\s*<a:chExt cx="(\d+)" cy="(\d+)"\/>)?/.exec(xml);
  if (!match) return undefined;
  const [x, y, width, height, childX, childY, childWidth, childHeight] = match.slice(1).map(value => value === undefined ? undefined : number(value));
  return {x, y, width, height, ...(childX === undefined ? {} : {childX, childY, childWidth, childHeight})};
}

/** The outlines of a freeform's paths as point lists in the box 0 to 1, or undefined for a preset. */
function outlineOf(xml) {
  const geometry = /<a:custGeom>[\s\S]*?<\/a:custGeom>/.exec(xml)?.[0];
  if (!geometry) return undefined;
  const outlines = [];
  for (const [, attributes, body] of geometry.matchAll(/<a:path\b([^>]*)>([\s\S]*?)<\/a:path>/g)) {
    const width = Number(/\bw="(\d+)"/.exec(attributes)?.[1]) || 1, height = Number(/\bh="(\d+)"/.exec(attributes)?.[1]) || 1;
    let current;
    for (const [, name, inner = '', arc = ''] of body.matchAll(/<a:(moveTo|lnTo|cubicBezTo|quadBezTo)>([\s\S]*?)<\/a:\1>|<a:arcTo\b([^>]*)\/>/g)) {
      if (!name) {
        const value = key => Number(new RegExp(`\\b${key}="(-?\\d+)"`).exec(arc)?.[1] ?? 0), radiusX = value('wR'), radiusY = value('hR');
        const start = value('stAng') / 10800000 * Math.PI, sweep = value('swAng') / 10800000 * Math.PI, last = current?.at(-1);
        if (!last) continue;
        const centerX = last[0] - radiusX * Math.cos(start), centerY = last[1] - radiusY * Math.sin(start);
        for (let step = 1; step <= 12; step += 1) current.push([centerX + radiusX * Math.cos(start + sweep * step / 12), centerY + radiusY * Math.sin(start + sweep * step / 12)]);
        continue;
      }
      const points = [...inner.matchAll(/<a:pt x="(-?\d+)" y="(-?\d+)"\s*\/>/g)].map(match => [Number(match[1]), Number(match[2])]);
      if (name === 'moveTo') { current = [...points]; outlines.push({points: current, width, height}); continue; }
      if (!current?.length || !points.length) continue;
      if (name === 'lnTo') { current.push(points[0]); continue; }
      const control = [current.at(-1), ...points];
      for (let step = 1; step <= 8; step += 1) {
        let level = control;
        while (level.length > 1) level = level.slice(1).map((point, index) => point.map((value, axis) => level[index][axis] + (value - level[index][axis]) * step / 8));
        current.push(level[0]);
      }
    }
  }
  return outlines.map(({points, width, height}) => points.map(([x, y]) => [x / width, y / height]));
}
/** Whether the point (in the box 0 to 1) is inside the outlines, by the even-odd rule. */
function insideOutline(outlines, x, y) {
  let inside = false;
  for (const points of outlines) for (let index = 0, last = points.length - 1; index < points.length; last = index, index += 1) {
    const [x1, y1] = points[index], [x2, y2] = points[last];
    if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

const TEXT = /<p:txBody>[\s\S]*?<\/p:txBody>|<a:txBody>[\s\S]*?<\/a:txBody>/g;
// Text on a fill that follows the style, in a color that would not: a bare theme slot, or plain black or white.
const flipText = (xml, inverse, keep) => !inverse?.size ? xml : xml.replace(/<a:schemeClr val="(dk1|lt1|dk2|lt2)"\s*(?:\/>|><\/a:schemeClr>)|<a:srgbClr val="(000000|FFFFFF)"\s*(?:\/>|><\/a:srgbClr>)/g, (match, slot, hex) => {
  const entry = keep?.has(hex) ? undefined : inverse.get(slot ?? hex);
  return entry ? schemeXml(entry) : match;
});
const writeSignals = (xml, signals) => !signals?.size ? xml : xml.replace(/<a:srgbClr val="([\dA-F]{6})"\s*(?:\/>|>([\s\S]*?)<\/a:srgbClr>)/g, (match, hex, inner = '') => signals.has(hex) ? schemeXml(signals.get(hex), inner) : match);

const ITEM = /<p:grpSp>|<\/p:grpSp>|<mc:Fallback\b[\s\S]*?<\/mc:Fallback>|<p:(sp|pic|cxnSp|graphicFrame)>[\s\S]*?<\/p:\1>/g;
// A fill that keeps its color on every style though it is a role on this one: the code panel is a dark card, and a metric's change pill
// carries green or red text that reads on its light fill only.
// A gauge's value arc keeps its accent, and its outline with it, as a slice of PowerPoint's own doughnut does.
const KEEPS_FILL = /^OPF (?:code \d+ (?:panel|highlight)|metric \d+ (?:pill|gauge value$))/;
// A diagram's node drawn as a native shape: on a fill that stays, its outline stays too, as a node of PowerPoint's own SmartArt.
const NODE = /^OPF arrangement .+ (?:node|rear) \d+$/;
/** A hierarchy's front card: light1 at 90% on every background, as in PowerPoint's own hierarchy, with its text. */
const FRONT_CARD = /<a:solidFill>(?:(?!<\/a:solidFill>)[\s\S])*<a:alpha val="90000"/;
/** A Venn circle: half see-through, so the slide shows in it and its text follows the slide's. */
const HALF = /<a:prstGeom prst="ellipse"[\s\S]*?<a:solidFill>(?:(?!<\/a:solidFill>)[\s\S])*<a:alpha val="50000"/;

/**
 * A finished slide part with everything that stands on a fill that stays written in the slide's theme slots (`map`, role to slot): a shape's
 * own text on its fixed fill, and any shape, connector, picture frame or table drawn over one. `onFrame(relationshipId)` is called for a chart
 * whose frame stands on such a fill. Text on a fill that follows the style follows it too (`inverse`, the entries of followStyles; the colors
 * in `keep` are the author's), and so does a metric's change in green or red (`signals`, its color to its entry) that stands on no fill of its
 * own. The marks of a color ramp (`ramps`, the names of its table or diagram) all stay, since a ramp half turned would tell the values wrong. Running it
 * again changes nothing.
 */
export function pinToGrounds(xml, map, onFrame, {inverse, keep, signals, ramps} = {}) {
  const grounds = [], groups = [], letterboxed = new Set();
  const place = box => {
    let {x, y, width, height} = box;
    for (const group of [...groups].reverse()) {
      if (!group?.childWidth || !group.childHeight) continue;
      const scaleX = group.width / group.childWidth, scaleY = group.height / group.childHeight;
      x = group.x + (x - group.childX) * scaleX; y = group.y + (y - group.childY) * scaleY; width *= scaleX; height *= scaleY;
    }
    return {x, y, width, height};
  };
  // The topmost ground that holds the box's center and at least half of it.
  const groundOf = box => {
    const centerX = box.x + box.width / 2, centerY = box.y + box.height / 2;
    for (let index = grounds.length - 1; index >= 0; index -= 1) {
      const ground = grounds[index];
      if (centerX < ground.x || centerX > ground.x + ground.width || centerY < ground.y || centerY > ground.y + ground.height) continue;
      if (ground.outline && !insideOutline(ground.outline, (centerX - ground.x) / ground.width, (centerY - ground.y) / ground.height)) continue;
      const covered = (from, size, start, length) => size <= 0 ? 1 : Math.max(0, Math.min(from + size, start + length) - Math.max(from, start)) / size;
      if (covered(box.x, box.width, ground.x, ground.width) * covered(box.y, box.height, ground.y, ground.height) >= .5) return ground;
    }
    return undefined;
  };
  const written = xml.replace(ITEM, (item, tag, offset) => {
    if (item === '<p:grpSp>') { groups.push(transformOf(/<p:grpSpPr\b[\s\S]*?<\/p:grpSpPr>/.exec(xml.slice(offset, offset + 4000))?.[0] ?? '')); return item; }
    if (item === '</p:grpSp>') { groups.pop(); return item; }
    if (!tag) return item;
    const own = transformOf(item), box = own && place(own);
    const ground = box && groundOf(box), under = ground?.kind;
    if (tag === 'pic') {
      // A picture shown whole leaves its card visible at two sides, under the same text: the card stays as the picture does.
      if (ground?.name && /<a:srcRect\b[^>]*="-\d/.test(item)) letterboxed.add(ground.name);
      if (box && !item.includes('svgBlip')) grounds.push({...box, kind: 'fixed'});
      return under === 'fixed' ? pin(item, map) : item;
    }
    if (tag === 'graphicFrame') {
      const chart = /<(?:c|cx):chart\b[^>]*\br:id="([^"]+)"/.exec(item)?.[1];
      if (chart && under === 'fixed') onFrame?.(chart);
      const ramp = ramps?.has(/<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(item)?.[1]), heading = ramp && /<a:tblPr\b[^>]*\bfirstRow="1"/.test(item) ? item.indexOf('</a:tr>') : -1;
      return item.replace(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/g, (cell, at) => {
        const properties = /<a:tcPr\b[^>]*>[\s\S]*?<\/a:tcPr>/.exec(cell)?.[0] ?? '', kind = fillKind(properties);
        if (under === 'fixed') return pin(cell, map);
        if (ramp && kind && at > heading) return pin(cell, map);
        return kind ? cell.replace(TEXT, body => kind === 'fixed' ? pin(body, map) : flipText(body, inverse, keep)) : cell;
      });
    }
    const name = /<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(item)?.[1] ?? '';
    // A background drawing is part of the slide's ground: text on it follows the slide's style.
    if (isDrawingMark(name)) return item;
    let written = under === 'fixed' || KEEPS_FILL.test(name) || ramps?.has(/^(OPF diagram \d+) node /.exec(name)?.[1])
      || (NODE.test(name) && FRONT_CARD.test(/<p:spPr\b[^>]*>[\s\S]*?<\/p:spPr>/.exec(item)?.[0] ?? '')) ? pin(item, map) : item;
    if (tag === 'sp') {
      const properties = /<p:spPr\b[^>]*>[\s\S]*?<\/p:spPr>/.exec(written)?.[0] ?? '', node = NODE.test(name), half = node && HALF.test(properties);
      const kind = half ? undefined : fillKind(properties);
      if (node && (half || kind === 'fixed')) written = written.replace(/<a:ln\b[^>]*>[\s\S]*?<\/a:ln>/, line => pin(line, map));
      const base = kind ?? under;
      if (base === 'fixed') written = written.replace(TEXT, body => pin(body, map));
      else if (base === 'role') written = written.replace(TEXT, body => flipText(body, inverse, keep));
      // Text in the background's own color stands on something: a chart's mark, whose label is a box over the chart.
      else written = written.replace(TEXT, body => body.replace(/<a:schemeClr val="bg1"/g, `<a:schemeClr val="${map.bg1}"`));
      if (name.startsWith('OPF metric ') && under !== 'fixed') written = writeSignals(written, signals);
      if (kind === 'fixed') written = written.replace(BLEND, blend => pin(blend, map));
      if (kind && box) grounds.push({...box, kind, name, outline: outlineOf(item)});
    }
    return written;
  });
  return letterboxed.size ? written.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => letterboxed.has(/<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(shape)?.[1]) ? pin(shape, map) : shape) : written;
}

/** The parts of a table style (`a:tblStyle`) with the text of each part whose fill stays written in the slide's theme slots (`map`). */
export const pinTableStyle = (parts, map) => parts.replace(/<a:(wholeTbl|band1H|firstRow)>[\s\S]*?<\/a:\1>/g, part =>
  fillKind(part) === 'fixed' ? part.replace(/<a:tcTxStyle\b[\s\S]*?<\/a:tcTxStyle>/, text => pin(text, map)) : part);

/**
 * A finished classic chart part with the labels that stand on a mark of a fixed color written in the slide's theme slots: a label in the
 * background color is always on a mark, and one in the text color where its position is inside the mark. `whole` pins every color (a chart
 * that stands on a fixed fill).
 */
export function pinChartLabels(xml, map, whole = false, {inverse, keep} = {}) {
  if (whole) return pin(xml, map);
  const inside = /<c:dLblPos val="(?:ctr|inEnd|inBase)"\/>/;
  const write = (label, kind, placed) => kind === 'role' ? (placed ? flipText(label, inverse, keep) : label)
    : label.replace(ROLE, (match, role) => role === 'bg1' || (placed && role === 'tx1') ? `<a:schemeClr val="${map[role]}"` : match);
  // Each label by the mark it stands on: a point's own fill (`points`, by index), else the series'.
  const labels = (body, fill, points, round) => {
    const outer = inside.test(body.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g, ''));
    return body.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>|(?:(?!<c:dLbl>)[\s\S])+/g, part => {
      if (!part.startsWith('<c:dLbl>')) return write(part, fill, outer || round);
      return write(part, points.get(/<c:idx val="(\d+)"/.exec(part)?.[1]) ?? fill, inside.test(part) || (round && !part.includes('<c:manualLayout>')));
    });
  };
  return xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (series, offset) => {
    // A ring or pie draws its labels on the slices (outside ones say so, and a ring's are moved there one by one), each slice with a c:dPt fill.
    const start = Math.max(xml.lastIndexOf('<c:pieChart>', offset), xml.lastIndexOf('<c:doughnutChart>', offset));
    const round = start >= 0 && !/<\/c:(?:pie|doughnut)Chart>/.test(xml.slice(start, offset)) && !/<c:dLblPos val="(?:outEnd|bestFit)"\/>/.test(series);
    const fillOf = body => fillKind(/<c:spPr>[\s\S]*?<\/c:spPr>/.exec(body)?.[0] ?? '');
    const points = new Map([...series.matchAll(/<c:dPt>[\s\S]*?<\/c:dPt>/g)].map(([point]) => [/<c:idx val="(\d+)"/.exec(point)?.[1], fillOf(point)]).filter(([, kind]) => kind));
    const kinds = [...points.values()], fill = fillOf(series.replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, '')) ?? (kinds.length && kinds.every(kind => kind === 'role') ? 'role' : 'fixed');
    return series.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, body => labels(body, fill, points, round));
  });
}


// ---------------------------------------------------------------------------
// Backgrounds come from the master

const BACKGROUND = /<p:bg>[\s\S]*?<\/p:bg>/;
const PLAIN = /^<p:bg><p:bgPr><a:solidFill><a:schemeClr val="(\w+)"\s*(?:\/>|><\/a:schemeClr>)<\/a:solidFill><a:effectLst\/><\/p:bgPr><\/p:bg>$|^<p:bg><p:bgRef idx="1001"><a:schemeClr val="(\w+)"\/><\/p:bgRef><\/p:bg>$/;
const plainValue = xml => { const match = PLAIN.exec(BACKGROUND.exec(xml)?.[0] ?? ''); return match?.[1] ?? match?.[2]; };
const inheritsMap = xml => /<p:clrMapOvr>\s*<a:masterClrMapping\/>/.test(xml);

/**
 * Leave out every slide and layout background that only repeats the one it inherits: a background style applied to the slide master (Apply to
 * All) changes the master's, and a layout or slide that states `bg1` of its own never showed it. The master states its background.
 * `read` and `write` access the parts by path, `related(path, type)` gives the path of a part's relationship.
 */
export function inheritPlainBackgrounds(paths, {read, write, related}) {
  const inherited = new Map();
  for (const path of paths.filter(name => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(name))) {
    const xml = read(path);
    if (!BACKGROUND.test(xml)) write(path, xml.replace(/<p:cSld\b[^>]*>/, open => `${open}<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>`));
    inherited.set(path, BACKGROUND.test(xml) ? plainValue(xml) : 'bg1');
  }
  for (const [pattern, parent] of [[/^ppt\/slideLayouts\/slideLayout\d+\.xml$/, 'slideMaster'], [/^ppt\/slides\/slide\d+\.xml$/, 'slideLayout']]) {
    for (const path of paths.filter(name => pattern.test(name))) {
      const xml = read(path), from = inherited.get(related(path, parent)), own = plainValue(xml);
      if (own !== undefined && own === from && inheritsMap(xml)) write(path, xml.replace(BACKGROUND, ''));
      inherited.set(path, BACKGROUND.test(xml) ? own : from);
    }
  }
}
