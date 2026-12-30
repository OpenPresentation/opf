// opf#1480: some programs (Keynote among them) keep every shape's name but drop the tags import rebuilds OPF blocks from. The names OPF
// writes say which block a text box belongs to and which line of it the box holds, so in a file without any tag part they are read as a
// second source: titles, text, lists, code, metrics, quotes and timelines come back as blocks instead of one loose text per drawn line.
// Only what the file still shows is restored; the current text is always the text of the shapes. A group whose lines do not add up stays
// ordinary content.
import {textWidthMeasurer} from '@openpresentation/opf/composition';
import {rejoinDetachedSpace} from './content-topology.js';
import {isMonospaceFamily} from './import-signals.js';
import {headingValue, unwrapQuoteRuns} from './rich-heading.js';
import {isListNumber} from './generated-text.js';

const PATH = String.raw`slides\.\d+(?:\.[A-Za-z0-9_:+-]+)*`;
const LINES = {
  heading: new RegExp(`^OPF heading (${PATH}\\.(title|subtitle|tag)) line (\\d+)$`),
  text: new RegExp(`^OPF text (${PATH}\\.text) line (\\d+)$`),
  list: new RegExp(`^OPF list (${PATH}) line (\\d+)$`)
};
const METRIC = /^OPF metric (\d+) (value|label|description|delta) line (\d+)$/;
const CODE = /^OPF code (\d+) (?:(panel)|(language|body) line (\d+))$/;
const QUOTE = /^OPF quote (\d+) part (\d+) line (\d+)$/;
const TIMELINE = /^OPF timeline (\d+) part (\d+) line (\d+)$/;
// Drawings of a block or a layout that hold no text of the author: the export draws them again from the restored content.
const DRAWING = [
  new RegExp(`^OPF (?:title rule|block rule|list rule|card|tag chip) ${PATH}(?: \\d+)?$`),
  new RegExp(`^OPF (?:icon|arrangement|steps) ${PATH}(?: part \\d+)?(?: [a-z-]+)+(?: \\d+)?$`),
  /^OPF (?:timeline|metric|code) \d+ [a-z][a-z -]*(?: \d+)?$/,
  /^OPF quote rule \d+$/,
  // The names and swatches a stacked chart shows beside its last column.
  /^OPF chart \d+ mark (?:over|under) \d+ stack-swatch$/
];
// Text the export writes from the content: the number in a list's chip or a step's badge, the series names beside a stacked chart.
const NUMBERED = [new RegExp(`^OPF number chip ${PATH} \\d+$`), new RegExp(`^OPF steps ${PATH}(?: part \\d+)? [a-z]+(?: \\d+)?$`)];
const GENERATED = [/^OPF chart \d+ mark (?:over|under) \d+ stack-name$/];
const OPENING_MARK = /^[“„«‹「『"']$/u;
// Scripts whose lines break between letters, without a space.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\u3000-\u303F\uFF00-\uFFEF]/u;

/** Whether the package lost every tag part, so names are the only record left. */
export const tagsAreGone = entries => !Object.keys(entries).some(path => /^ppt\/tags\//i.test(path));

const spaced = (before, after) => UNSPACED.test(before.at(-1)) && UNSPACED.test(after[0]) ? '' : ' ';

/** Every line 0..n-1 (or 1..n) exactly once, in order; undefined when one is missing or there twice. */
function inOrder(lines, start = 0) {
  const sorted = [...lines].sort((a, b) => a.line - b.line);
  return sorted.length && sorted.every((item, index) => item.line === index + start) ? sorted : undefined;
}

const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const asRuns = value => (Array.isArray(value) ? value : [value]).map(run => typeof run === 'string' ? {text: run} : {...run});

/** The look most characters share: what the export wrote on every run, not a style the author gave a word. */
function commonLook(parts) {
  const runs = parts.filter(run => run.text?.trim()), look = {};
  for (const key of ['bold', 'color', 'fontSize', 'fontFamily']) {
    const counts = new Map();
    for (const run of runs) counts.set(run[key], (counts.get(run[key]) ?? 0) + run.text.length);
    // A code face marks words even where they are most of a short text.
    const code = value => key === 'fontFamily' && isMonospaceFamily(value ?? '');
    const [value] = [...counts].sort((a, b) => code(a[0]) - code(b[0]) || b[1] - a[1])[0] ?? [];
    if (value !== undefined) look[key] = value;
  }
  return {bold: false, ...look};
}

/** The common look without what an author must have chosen: body text and list text are drawn in no accent color, and body text is not bold. */
function plainLook(parts, inks, list = false) {
  const look = commonLook(parts), {color} = look, [r, g, b] = (/^#[0-9A-F]{6}$/i.test(color ?? '') ? color.slice(1).match(/../g) : []).map(value => parseInt(value, 16));
  const ink = color === undefined || inks.has(color.toUpperCase()) || Math.max(r, g, b) - Math.min(r, g, b) < 12
    || parts.some(run => run.color === color && /^(?:text|background|dark[12]|light[12])$/.test(run._opfScheme ?? ''));
  const {color: _color, ...rest} = look;
  return {...rest, ...(list ? {} : {bold: false}), ...(ink && color !== undefined ? {color} : {})};
}

/** The text and background colors of the file's theme, as '#RRGGBB'. */
export function themeInks(themeXml) {
  return new Set([...String(themeXml ?? '').matchAll(/<a:(?:dk|lt)[12]>\s*<a:\w+Clr [^>]*?(?:lastClr|val)="([0-9A-Fa-f]{6})"/g)].map(([, hex]) => `#${hex.toUpperCase()}`));
}

export function importNamedGroups({shapes, paragraphs, pictures = [], readBody, readPicture = () => undefined, unwrapQuote, statusOf = () => undefined, inks = new Set(), valid, report}) {
  const consumed = new Set(), consumedPictures = new Set(), items = [], groups = new Map(), drawings = [], retyped = new Set();
  const nameOf = shape => String(shape?.['p:nvSpPr']?.['p:cNvPr']?.name ?? '');
  // A title is one text whose wrapped lines may be paragraphs of one box; elsewhere a paragraph is a line of its own.
  const seam = (index, before, after) => !LINES.heading.test(nameOf(shapes[index])) ? '\n' : /\s$/u.test(before) || /^\s/u.test(after) ? '' : spaced(before, after);
  const textOf = index => (paragraphs[index] ?? []).map(paragraph => paragraph.text ?? '').reduce((all, text, at, list) => at ? all + seam(index, list[at - 1], text) + text : text, '');
  // What a line break in the file stands for. Most wrapped lines keep the space they broke after. A plain line of text loses it, so there
  // the next word decides: one that had no room left in the box was wrapped, one that would have fitted follows a break the author wrote.
  // Titles are wrapped to even lines, long before the box is full, so a title's lines are one line of text.
  const gap = (before, after) => {
    const text = textOf(before.index), next = textOf(after.index);
    if (!text || !next) return '\n';
    if (/[\s\u200B-]$/u.test(text) || /^\s/u.test(next)) return '';
    return !before.field && hasRoom(before, next) ? '\n' : spaced(text, next);
  };
  // Whether the next line's first word would have fitted after this line. Keynote shrinks a box to its text, which hides the room there
  // was: then a line that ends a sentence is taken for the end of a paragraph.
  const hasRoom = (before, next) => {
    const text = textOf(before.index).trimEnd(), {size, run} = factsOf(before.index);
    const unspaced = UNSPACED.test(text.at(-1)) && UNSPACED.test(next[0]), word = unspaced ? next[0] : /^\S+/u.exec(next)?.[0] ?? '';
    const width = Number(before.shape['p:spPr']?.['a:xfrm']?.['a:ext']?.cx) / 9525, px = size * 4 / 3;
    if (!(width > 0) || !(px > 0)) return true;
    const measure = textWidthMeasurer({fontFamily: run?.fontFamily ?? 'Arial', fontWeight: run?.bold ? 700 : 400});
    if (measure(`${text}${unspaced ? '' : ' '}${word}`, px) < width * .93) return true;
    return shrunk && /[.!?:;…。！？]["”’)]?$/u.test(text);
  };
  // A paragraph's size, level and marker, which Keynote writes in the box's list style instead of the paragraph.
  const facts = new Map();
  const factsOf = index => {
    if (facts.has(index)) return facts.get(index);
    const paragraph = paragraphs[index]?.[0] ?? {}, body = asArray(shapes[index]['p:txBody'])[0], own = asArray(body?.['a:p'])[0]?.['a:pPr'];
    const level = Number(own?.lvl ?? 0), style = body?.['a:lstStyle']?.[`a:lvl${level + 1}pPr`], runs = readBody(index, {formatting: true})?.[0]?.richText;
    const marker = [own, style].find(properties => ['a:buNone', 'a:buChar', 'a:buAutoNum', 'a:buBlip'].some(key => properties?.[key] !== undefined)), numbers = marker?.['a:buAutoNum'];
    const size = Math.max(paragraph.maxFontSize ?? 0, ...asRuns(runs ?? '').map(run => run.fontSize ?? 0));
    const value = {size, level, run: asRuns(runs ?? '')[0], bullet: Boolean(marker) && marker['a:buNone'] === undefined, ...(numbers ? {autoNum: {type: numbers.type, startAt: numbers.startAt}} : {})};
    facts.set(index, value);
    return value;
  };
  const shrunk = shapes.some((shape, index) => {
    if (!/^OPF (?:text|list|metric|quote|timeline) .* line \d+$/.test(nameOf(shape))) return false;
    const {size, run} = factsOf(index), width = Number(shape['p:spPr']?.['a:xfrm']?.['a:ext']?.cx) / 9525, text = textOf(index).trimEnd();
    return text.length > 3 && text.length < 30 && Math.abs(textWidthMeasurer({fontFamily: run?.fontFamily ?? 'Arial', fontWeight: run?.bold ? 700 : 400})(text, size * 4 / 3) / width - 1) < .12;
  });
  const frameOf = shape => {
    const xfrm = shape['p:spPr']?.['a:xfrm'], [x, y, w, h] = [xfrm?.['a:off']?.x, xfrm?.['a:off']?.y, xfrm?.['a:ext']?.cx, xfrm?.['a:ext']?.cy].map(value => Number(value) / 9525);
    return {x, y, w, h, center: x + w / 2, middle: y + h / 2};
  };
  // In a list without bullets a line goes on with the entry above it when it stands right under it and the line above was full.
  const continues = (before, after) => {
    if (gap(before, after) === '') return true;
    const [a, b] = [frameOf(before.shape), frameOf(after.shape)], size = factsOf(before.index).size * 4 / 3;
    return Math.min(Math.abs(a.x - b.x), Math.abs(a.center - b.center)) < size / 2 && b.y > a.y && b.y - a.y < size * 1.5 && gap(before, after) !== '\n';
  };
  const add = (kind, id, member) => {
    const key = `${kind} ${id}`;
    if (!groups.has(key)) groups.set(key, {kind, members: []});
    groups.get(key).members.push(member);
  };
  for (const [index, shape] of shapes.entries()) {
    const name = nameOf(shape), member = {index, shape};
    if (!name.startsWith('OPF ')) continue;
    let match;
    if ((match = LINES.heading.exec(name))) add('heading', match[1], {...member, field: match[2], line: Number(match[3])});
    else if ((match = LINES.text.exec(name))) add('text', match[1], {...member, line: Number(match[2])});
    else if ((match = LINES.list.exec(name))) add('list', match[1], {...member, line: Number(match[2])});
    else if ((match = METRIC.exec(name))) add('metric', match[1], {...member, role: match[2], line: Number(match[3])});
    else if ((match = CODE.exec(name))) add('code', match[1], {...member, role: match[2] ?? match[3], line: Number(match[4] ?? 0)});
    else if ((match = QUOTE.exec(name))) add('quote', match[1], {...member, part: Number(match[2]), line: Number(match[3])});
    else if ((match = TIMELINE.exec(name))) add('timeline', match[1], {...member, part: Number(match[2]), line: Number(match[3])});
    // A badge or chip someone typed words into is theirs, not the export's drawing.
    else if (NUMBERED.some(pattern => pattern.test(name)) && !isListNumber(textOf(index))) retyped.add(shape);
    else if (NUMBERED.some(pattern => pattern.test(name)) || GENERATED.some(pattern => pattern.test(name)) || DRAWING.some(pattern => pattern.test(name)) && !textOf(index).trim()) drawings.push(member);
  }

  // The current runs of a group's lines, joined where the export wrapped them, without the look they all share.
  const richLines = (members, look) => {
    const parts = [];
    for (const [position, member] of members.entries()) {
      const body = readBody(member.index, {formatting: true});
      if (!body?.length) return undefined;
      if (position && !gap(members[position - 1], member)) rejoinDetachedSpace(parts, asRuns(body[0].richText ?? body[0].text ?? '')[0]);
      for (const [index, paragraph] of body.entries()) {
        const runs = asRuns(paragraph.richText ?? paragraph.text ?? '');
        const between = index ? seam(member.index, parts.at(-1)?.text ?? '', runs[0]?.text ?? '') : position ? gap(members[position - 1], member) : '';
        // The space or break goes with the run before it: it has no look of its own.
        if (between && parts.length) parts.at(-1).text += between;
        parts.push(...runs);
      }
    }
    return {parts, value: headingValue(parts, look ?? commonLook(parts))};
  };
  const plainText = members => members.reduce((all, member, index) => all + (index ? gap(members[index - 1], member) : '') + textOf(member.index), '');
  // The runs only when they read as the same words as the shapes' own text.
  const styled = (members, look) => {
    const text = plainText(members), rich = richLines(members, look)?.value;
    return Array.isArray(rich) && asRuns(rich).map(run => run.text).join('') === text ? rich : text;
  };
  const parts = members => {
    const byPart = new Map();
    for (const member of members) byPart.set(member.part, [...(byPart.get(member.part) ?? []), member]);
    const list = [...byPart].sort((a, b) => a[0] - b[0]);
    return list.every(([part], index) => part === index) ? list.map(([, lines]) => inOrder(lines)) : [undefined];
  };
  const isBold = index => {
    const runs = (readBody(index, {formatting: true}) ?? []).flatMap(paragraph => asRuns(paragraph.richText ?? paragraph.text ?? '')).filter(run => run.text?.trim());
    return runs.length > 0 && runs.every(run => run.bold === true || run.fontWeight >= 600);
  };
  const shorten = value => Object.keys(value).length === 1 ? Object.values(value)[0] : value;
  const flowed = (members, value) => {
    const first = paragraphs[members[0].index]?.[0];
    if (!first) return undefined;
    const {richText: _own, ...line} = first, text = asRuns(value).map(run => run.text).join('');
    return {paragraphs: [{...line, text, bullet: false, level: 0, ...(Array.isArray(value) ? {richText: value} : {})}], richText: value};
  };

  /**
   * The numbers a layout drew beside a list's entries, which the file holds only as badges (circles) or as bare numbers: the first one,
   * and the circle as the numbering's chip. One per entry, counting up; a badge with other words in it has its neighbors' word for it.
   */
  const badgeNumbers = (path, count) => {
    const badges = shapes.flatMap((shape, index) => {
      const [, part = 0, role, at] = nameOf(shape).startsWith(`OPF steps ${path} `) ? /^(?: part (\d+))? (badge|numeral) (\d+)$/.exec(nameOf(shape).slice(`OPF steps ${path}`.length)) ?? [] : [];
      return role ? [{index, shape, role, order: Number(part) * 1000 + Number(at)}] : [];
    }).sort((a, b) => a.order - b.order);
    if (!count || badges.length !== count) return undefined;
    const starts = new Set(badges.flatMap(({index}, at) => /^\d{1,5}$/.test(textOf(index).trim()) ? [Number(textOf(index)) - at] : isListNumber(textOf(index)) ? [NaN] : []));
    const [start] = starts;
    if (starts.size !== 1 || !(start >= 1)) return undefined;
    const fill = badges[0].shape['p:spPr']?.['a:solidFill']?.['a:schemeClr']?.val;
    return {start, ...(badges.every(({role}) => role === 'badge') ? {chip: {shape: 'ellipse', ...(/^accent[1-6]$/.test(fill ?? '') ? {fill} : {})}} : {})};
  };

  const readers = {
    heading(members) {
      const lines = inOrder(members);
      const read = lines && flowed(lines, styled(lines));
      return read && {...read, field: lines[0].field};
    },
    text(members) {
      const lines = inOrder(members);
      return lines && flowed(lines, styled(lines, plainLook(richLines(lines)?.parts ?? [], inks)));
    },
    list(members, path) {
      const lines = inOrder(members);
      if (!lines) return undefined;
      const native = lines.map(member => paragraphs[member.index]?.[0] && {...paragraphs[member.index][0], ...factsOf(member.index)});
      if (native.some(paragraph => !paragraph)) return undefined;
      const size = Math.max(...native.map(paragraph => paragraph.size)), bulleted = native.some(paragraph => paragraph.bullet);
      // A cycle, an org chart, a matrix or a row of steps draws one shape per entry, with the entry's lines inside it.
      const nodes = shapes.filter(shape => [`OPF arrangement ${path} node `, `OPF steps ${path} chip `].some(name => nameOf(shape).startsWith(name))).map(frameOf);
      const nodeOf = lines.map(({shape}) => { const {center, middle} = frameOf(shape); return nodes.findIndex(node => center > node.x && center < node.x + node.w && middle > node.y && middle < node.y + node.h); });
      const drawn = !bulleted && nodes.length > 0 && !nodeOf.includes(-1);
      const entries = [];
      lines.forEach((member, index) => {
        const paragraph = native[index], entry = entries.at(-1), own = frameOf(member.shape), above = index ? frameOf(lines[index - 1].shape) : undefined;
        // A blank line is part of the text around it, whatever its size.
        const blank = entry && !textOf(member.index).trim(), small = !blank && paragraph.size < size - .01 && !paragraph.bullet;
        // An answer beside its question: the description starts to the right, level with the entry's first line.
        const beside = !bulleted && !drawn && entry && !entry.description.length && own.x >= above.x + above.w && Math.abs(own.y - frameOf(entry.text[0].shape).y) < own.h / 2;
        const goesOn = entry?.description.length > 0 && Math.abs(own.x - above.x) < 2 && own.y - above.y < own.h * 1.5 && !paragraph.bullet && (small || entry.beside);
        const starts = !entry || paragraph.bullet || !blank && !small && !beside && !goesOn && (drawn ? nodeOf[index] !== nodeOf[index - 1] : entry.description.length > 0 || !bulleted && !continues(lines[index - 1], member));
        if (starts) entries.push({paragraph, text: [member], description: []});
        else if (beside) Object.assign(entry, {beside, description: [member]});
        else (small || entry.description.length ? entry.description : entry.text).push(member);
      });
      const looks = Object.fromEntries(['text', 'description'].map(role => [role, plainLook(entries.flatMap(entry => entry[role].length ? asRuns(richLines(entry[role])?.parts ?? []) : []), inks, true)]));
      const numbered = native.some(paragraph => paragraph.autoNum) ? undefined : badgeNumbers(path, entries.length);
      return {list: true, paragraphs: entries.map(({paragraph, text, description}, index) => {
        const {richText: _own, run: _run, size, ...line} = paragraph, value = styled(text, looks.text);
        return {...line, ...(numbered ? {number: {type: 'arabicPlain', value: numbered.start + index}, ...(numbered.chip ? {numberChip: numbered.chip} : {})} : {}), maxFontSize: size, bullet: true, text: plainText(text), ...(Array.isArray(value) ? {richText: value} : {}), ...(description.length ? {description: styled(description, looks.description)} : {})};
      })};
    },
    code(members) {
      const role = name => members.filter(member => member.role === name), body = inOrder(role('body'), 1), language = inOrder(role('language'), 1);
      if (!body || role('panel').length > 1) return undefined;
      // A code line too long for the panel was wrapped after a space.
      const source = body.reduce((all, member, index) => all + (index && !(/ $/.test(textOf(body[index - 1].index)) && !hasRoom(body[index - 1], textOf(member.index))) ? '\n' : '') + textOf(member.index), '');
      return {payload: {type: 'code', code: language ? {language: plainText(language), source} : source}};
    },
    metric(members) {
      const metric = {};
      for (const role of ['value', 'label', 'description', 'delta']) {
        const own = members.filter(member => member.role === role), lines = inOrder(own, 1);
        if (own.length && !lines) return undefined;
        if (lines) metric[role] = plainText(lines);
      }
      return metric.value === undefined ? undefined : {payload: {type: 'metric', metric: shorten(metric)}};
    },
    quote(members, id) {
      const list = parts(members);
      if (list.some(lines => !lines)) return undefined;
      let mark = false;
      if (list.length > 1 && list.at(-1).length === 1 && OPENING_MARK.test(textOf(list.at(-1)[0].index).trim())) { list.pop(); mark = true; }
      if (list.length > 2) return undefined;
      const [body, footer] = list, quote = {text: unwrapQuote(plainText(body), mark)}, rich = styled(body);
      if (Array.isArray(rich)) {
        const runs = asRuns(rich);
        if (mark) runs.unshift({text: textOf(members.find(member => member.part === list.length).index).trim()});
        const unwrapped = unwrapQuoteRuns(runs);
        if (Array.isArray(unwrapped) && asRuns(unwrapped).map(run => run.text).join('') === quote.text) quote.text = unwrapped;
      }
      if (footer) {
        // The name, then the role on its own line and the source after a dash; a pull line reads "— Name, role – source".
        const lines = footer.map(member => textOf(member.index)), caption = lines.reduce((all, line, index) => all + (index && !/\s$/u.test(lines[index - 1]) ? '\n' : '') + line, '');
        const pull = caption.startsWith('— '), [head, ...tail] = (pull ? caption.slice(2) : caption).split(pull ? ', ' : '\n');
        const from = (tail.length ? tail.join(pull ? ', ' : '\n') : head).split(' – '), last = from.shift(), source = from.join(' – ');
        Object.assign(quote, tail.length ? {attribution: head, role: last} : {attribution: last}, source ? {source} : {});
      }
      const photo = pictures.find(picture => picture?.['p:nvPicPr']?.['p:cNvPr']?.name === `OPF quote photo ${id}`), image = photo && readPicture(photo)?.payload?.image;
      if (image) quote.photo = image;
      return {payload: {type: 'quote', quote: shorten(quote)}, ...(image ? {pictures: [photo]} : {})};
    },
    // The parts run event by event: when, what (bold), description. A bold part first is the timeline's name; the event the timeline
    // marks as current has a ring around its marker.
    timeline(members, id) {
      const list = parts(members);
      if (list.some(lines => !lines)) return undefined;
      const named = role => new Map(shapes.flatMap((shape, index) => {
        const match = new RegExp(`^OPF timeline ${id} ${role} (\\d+)(?: line \\d+)?$`).exec(nameOf(shape));
        return match ? [[Number(match[1]), {shape, index}]] : [];
      }));
      const markers = named('marker'), ranges = named('range'), rings = named('ring'), words = named('status'), count = markers.size || ranges.size;
      const read = list.map(lines => ({text: plainText(lines), bold: isBold(lines[0].index)}));
      const eventsFrom = at => {
        const events = [];
        while (at < read.length && events.length < count) {
          const [when, what, description, next] = read.slice(at, at + 4);
          if (when.bold || !what?.bold) return undefined;
          const described = description && !description.bold && !next?.bold;
          events.push({when: when.text, what: what.text, ...(described ? {description: description.text} : {})});
          at += described ? 3 : 2;
        }
        return at === read.length && events.length === count ? events : undefined;
      };
      for (const [title, description] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        if (title && !read[0]?.bold || description && read[title]?.bold !== false) continue;
        const events = count ? eventsFrom(title + description) : undefined;
        if (!events) continue;
        events.forEach((event, index) => {
          const status = rings.has(index) ? 'current' : statusOf(words.has(index) ? textOf(words.get(index).index).trim() : '');
          if (status) event.status = status;
        });
        const head = {...(title ? {name: read[0].text} : {}), ...(description ? {description: read[title].text} : {})};
        return {payload: {type: 'timeline', timeline: title + description ? {...head, events} : events}, also: [...words.values()]};
      }
      return undefined;
    }
  };

  const kinds = new Map();
  for (const [key, {kind, members}] of groups) {
    const read = readers[kind](members, key.slice(kind.length + 1));
    if (!read || read.payload && !valid(read.payload)) continue;
    const own = [...members, ...(read.also ?? [])].map(member => member.shape);
    for (const shape of own) consumed.add(shape);
    for (const picture of read.pictures ?? []) consumedPictures.add(picture);
    items.push({...read, kind: read.payload?.type ?? 'text', shapes: own, pictures: read.pictures ?? []});
    kinds.set(kind === 'heading' ? members[0].field : kind, (kinds.get(kind === 'heading' ? members[0].field : kind) ?? 0) + 1);
  }
  if (items.length) {
    for (const {shape} of drawings) consumed.add(shape);
    report({code: 'structure-from-names', message: `This file kept OPF's shape names but not its tags, so ${[...kinds].map(([kind, count]) => `${count} ${kind}`).join(', ')} came back from the names and the current text. Styles and settings the tags held${drawings.length ? `, and ${drawings.length} drawn part${drawings.length === 1 ? '' : 's'} (cards, rules, icons, markers)` : ''} are not restored.`});
  }
  return {consumed, consumedPictures, items, retyped};
}
