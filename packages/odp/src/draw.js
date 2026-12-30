// Drawn objects as OpenDocument: outlines, text frames, pictures, lists and tables.
import { commandsBox, commandsData, outlineOf, transformCommands } from './geometry.js';
import { cm, element, escapeXml, percent } from './odf.js';
import { SlideObjects, turnOf } from './slide-objects.js';
import { FORMULA_TYPE, formulaXml } from './math.js';
import { apply, color, IDENTITY } from './svg-tree.js';
import { above, paragraphXml } from './text-write.js';

const NO_PADDING = { 'fo:padding-top': '0cm', 'fo:padding-bottom': '0cm', 'fo:padding-left': '0cm', 'fo:padding-right': '0cm' };
const PLAIN = { 'draw:stroke': 'none', 'draw:fill': 'none', ...NO_PADDING };
const LINK = { 'xlink:type': 'simple', 'xlink:show': 'embed', 'xlink:actuate': 'onLoad' };

// LibreOffice knows the position and the size as locked; `content` is OpenDocument's own word for the rest, which it leaves out.
const PROTECT = new Map([[true, 'content position size'], ['design', 'position size']]);

/** A box's place on the page as attributes; under a turn, by OpenDocument's `rotate() translate()` of its corner. */
export function place(box, matrix = IDENTITY) {
  const size = { 'svg:width': cm(Math.max(box.width, 0)), 'svg:height': cm(Math.max(box.height, 0)) }, [x, y] = apply(matrix, box.x, box.y), turn = turnOf(matrix);
  if (!turn || Math.abs(turn.angle) < 1e-6) return { ...size, 'svg:x': cm(x), 'svg:y': cm(y) };
  return { ...size, 'draw:transform': `rotate (${Number((-turn.angle).toFixed(6))}) translate (${cm(x)} ${cm(y)})` };
}

/** One slide's objects as the XML of a `draw:page`. */
export class SlideDrawing extends SlideObjects {
  /** `lockOf(path)` is how a part of the deck is locked, `equationOf(path, words)` the equation of a drawn one, and `objects` the package's embedded objects. */
  constructor({ styles, lockOf, equationOf, objects, name, ...slide }) {
    super(slide);
    Object.assign(this, { styles, lockOf, equationOf, objects, name });
  }

  /** What each click shows: `[[{ id, effect, words? }]]`. */
  steps = [];
  /** The click that shows each clip, by the clip's id. */
  clipSteps = new Map();
  #ids = 0;
  id(kind) { return `${this.name}${kind}${this.#ids += 1}`; }

  above = above;

  // ── Looks ──────────────────────────────────────────────────────────────────────────────────────────
  look(paint) {
    return {
      'draw:fill': paint.filled ? 'solid' : 'none', 'draw:fill-color': paint.fill, 'draw:opacity': paint.fillOpacity < 0.995 ? percent(paint.fillOpacity) : undefined,
      'draw:stroke': paint.stroked ? (paint.dash ? 'dash' : 'solid') : 'none', 'draw:stroke-dash': paint.dash && this.dash(paint.dash, paint.cap), 'svg:stroke-width': paint.stroked ? cm(paint.width) : undefined, 'svg:stroke-color': paint.stroke,
      'svg:stroke-opacity': paint.strokeOpacity < 0.995 ? percent(paint.strokeOpacity) : undefined, 'draw:stroke-linejoin': paint.stroked ? paint.join : undefined, 'svg:stroke-linecap': paint.stroked ? paint.cap : undefined,
    };
  }

  /** The line of an outline alone. */
  strokeLook(node) { return Object.fromEntries(Object.entries(this.look(this.paint(node))).filter(([name]) => /stroke/.test(name))); }

  dash(lengths, cap) {
    const [on, off] = [lengths[0] || 1, lengths[1] ?? lengths[0] ?? 1], second = lengths.length >= 4 ? lengths[2] : undefined;
    const values = { 'draw:style': cap === 'round' ? 'round' : 'rect', 'draw:dots1': '1', 'draw:dots1-length': cm(on), 'draw:dots2': second === undefined ? undefined : '1', 'draw:dots2-length': second === undefined ? undefined : cm(second), 'draw:distance': cm(off) };
    return this.styles.add('Dash_', (name) => element('draw:stroke-dash', { 'draw:name': name, ...values }), JSON.stringify(values), true);
  }

  graphic(properties, extra, family = 'graphic') { return this.styles.style(family === 'graphic' ? 'gr' : 'pr', family, { graphic: { ...NO_PADDING, 'style:protect': PROTECT.get(this.lock), ...properties } }, extra); }

  // ── Outlines ───────────────────────────────────────────────────────────────────────────────────────
  straightLine({ x1, y1, x2, y2, paint }) {
    return element('draw:line', { 'draw:style-name': this.graphic(this.look(paint)), 'svg:x1': cm(x1), 'svg:y1': cm(y1), 'svg:x2': cm(x2), 'svg:y2': cm(y2) });
  }

  outline({ kind, radius, even, straight, commands, box, matrix, paint, text, alt }) {
    const content = text ? this.words(text) : '', inner = text ? {
      'fo:padding-left': cm(Math.max(0, text.box.x - box.x)), 'fo:padding-right': cm(Math.max(0, box.x + box.width - text.box.x - text.box.width)), 'fo:padding-top': cm(Math.max(0, text.box.y - box.y)), 'fo:padding-bottom': '0cm',
      'draw:textarea-vertical-align': 'top', 'draw:textarea-horizontal-align': 'justify', 'draw:auto-grow-height': 'false', 'draw:auto-grow-width': 'false', 'fo:wrap-option': 'wrap',
    } : {};
    const values = { 'draw:style-name': this.graphic({ ...this.look(paint), ...inner }), ...place(box, matrix) };
    if (text) {
      // Text wraps in a custom shape only: LibreOffice runs a path's text on in one line.
      const viewBox = `0 0 ${Math.round(box.width * 100)} ${Math.round(box.height * 100)}`, type = kind === 'ellipse' ? 'ellipse' : kind === 'rect' && !radius ? 'rectangle' : 'non-primitive';
      return element('draw:custom-shape', values, content + element('draw:enhanced-geometry', { 'svg:viewBox': viewBox, 'draw:type': type, 'draw:text-areas': viewBox, 'draw:enhanced-path': `${commandsData(commands, box, ' ')} N` }));
    }
    if (straight && kind === 'rect' && (radius === 0 || even)) return element('draw:rect', { ...values, 'draw:corner-radius': radius ? cm(radius) : undefined });
    if (straight && kind === 'ellipse') return element('draw:ellipse', values);
    // An outline of no width or height (a route that runs straight) still needs a box to be measured in.
    const width = Math.max(box.width, 1), height = Math.max(box.height, 1), viewBox = `0 0 ${Math.round(width * 100)} ${Math.round(height * 100)}`;
    return element('draw:path', { ...values, 'svg:width': cm(width), 'svg:height': cm(height), 'svg:viewBox': viewBox, 'svg:d': commandsData(commands, box) }, alt ? element('svg:title', {}, escapeXml(alt)) : '');
  }

  group(alt, objects) { return element('draw:g', {}, (alt ? element('svg:title', {}, escapeXml(alt)) : '') + objects.join('')); }
  linked(target, objects) { return [element('draw:a', { 'xlink:type': 'simple', 'xlink:href': target }, objects.join(''))]; }

  // ── Clicks, locks and equations ────────────────────────────────────────────────────────────────────
  within(path, draw) {
    if (!path) return draw();
    const was = this.lock, back = () => { this.lock = was; };
    this.lock = this.lockOf(path);
    const drawn = draw();
    if (typeof drawn?.finally === 'function') return drawn.finally(back);
    back();
    return drawn;
  }

  /** Only the outermost objects of a page can wait, so several are one group; a placeholder stands in no group. */
  arrive(step, effect, objects) {
    const together = objects.length > 1 && !objects.some((object) => object.includes('presentation:class=')) ? [this.group(undefined, objects)] : objects;
    return together.map((object) => {
      const [start, link = '', name, rest] = /^(<draw:a\b[^>]*>)?<([\w:]+)([^>]*)/.exec(object), known = / draw:id="([^"]*)"/.exec(rest)?.[1], id = known ?? this.id('part');
      this.waits(step, { id, effect });
      for (const [, clip] of object.matchAll(/ draw:id="(clip\d+)"/g)) this.clipSteps.set(clip, step);
      return `${link}<${name}${known ? '' : ` xml:id="${id}" draw:id="${id}"`}${rest}${object.slice(start.length)}`;
    });
  }
  waits(step, target) { (this.steps[step - 1] ??= []).push(target); }

  async equation(node) {
    const found = this.equationOf(node.parent?.attributes?.['data-opf-path'], node.attributes['aria-label']);
    if (!found) return undefined;
    const box = commandsBox(transformCommands(outlineOf(node).commands, node.matrix)), still = await this.picture.still([node], box);
    const size = Number(node.parent.attributes['data-opf-font-size'] ?? 0) || Math.abs(node.matrix[3]) || 24, folder = `Object ${this.objects.length + 1}`;
    this.objects.push({ folder, type: FORMULA_TYPE, ...formulaXml(found, { size: size * 0.75, color: color(node.style.fill) }), still });
    return element('draw:frame', { 'draw:style-name': this.graphic(PLAIN), ...place(box) },
      element('draw:object', { 'xlink:href': `./${folder}`, ...LINK }) + element('draw:image', { 'xlink:href': `./ObjectReplacements/${folder}`, ...LINK }) + element('svg:title', {}, escapeXml(node.attributes['aria-label'])));
  }

  sentence(objects, path) { return [element('draw:g', { 'draw:name': /^slides\.\d+\.title$/.test(path) ? 'Title' : undefined }, objects.join(''))]; }

  // ── Text ───────────────────────────────────────────────────────────────────────────────────────────
  words({ paragraphs, oneLine }) { return paragraphs.map((paragraph) => paragraphXml(paragraph, { styles: this.styles, link: this.link, indent: paragraph.indent, edges: oneLine })).join(''); }
  textFrame(text) { return this.frame({ ...text, xml: this.words(text) }); }

  /** A text frame. `presentation` makes it the slide's title, subtitle or outline, which LibreOffice takes only with a style of that family. */
  frame({ xml, box, matrix, presentation, oneLine }) {
    const style = this.graphic({ ...PLAIN, 'draw:auto-grow-height': 'true', 'draw:auto-grow-width': oneLine ? 'true' : 'false', 'draw:textarea-vertical-align': 'top', ...(oneLine ? { 'draw:textarea-horizontal-align': 'left' } : {}), 'fo:min-height': cm(box.height), 'fo:wrap-option': oneLine ? 'no-wrap' : 'wrap' }, undefined, presentation ? 'presentation' : 'graphic');
    return element('draw:frame', { [presentation ? 'presentation:style-name' : 'draw:style-name']: style, ...place(box, matrix), 'presentation:class': presentation, 'presentation:user-transformed': presentation && 'true' }, element('draw:text-box', { 'fo:min-height': cm(box.height) }, xml));
  }

  listFrame({ box, matrix, presentation, entries, looks, rtl }) {
    // Entries that wait for a click are paragraphs that do, so that the list stays one frame.
    const written = (entry) => entry.paragraphs.map((paragraph) => {
      const id = entry.wait && this.id('entry');
      if (id) this.waits(entry.wait.step, { id, effect: entry.wait.effect, words: true });
      return paragraphXml(paragraph, { styles: this.styles, link: this.link, align: rtl ? 'end' : undefined, id });
    }).join('');
    if (!looks) return this.frame({ xml: entries.map(written).join(''), box, matrix, presentation });
    const style = this.styles.add('L', (name) => element('text:list-style', { 'style:name': name }, looks.map((look, i) => this.listLevel(look, i + 1)).join('')), JSON.stringify(looks));
    return this.frame({ xml: nestedList(entries, style, written), box, matrix, presentation });
  }

  listLevel(look, level) {
    const position = element('style:list-level-properties', { 'text:space-before': cm(look.x), 'text:min-label-width': cm(look.indent) });
    const text = element('style:text-properties', { 'fo:font-family': look.families[0] && `'${this.named(look.families[0])}'`, 'fo:color': look.color, 'fo:font-size': percent(look.size), 'fo:font-weight': look.weight === 400 ? undefined : String(look.weight) });
    return look.format
      ? element('text:list-level-style-number', { 'text:level': String(level), 'style:num-format': look.format, 'style:num-prefix': look.prefix || undefined, 'style:num-suffix': look.suffix || undefined }, position + text)
      : element('text:list-level-style-bullet', { 'text:level': String(level), 'text:bullet-char': look.bullet }, position + text);
  }

  // ── Pictures and clips ─────────────────────────────────────────────────────────────────────────────
  pictureFrame(data, box, matrix, { crop, opacity }, alt) {
    // `fo:clip` cuts in the picture's own size.
    const look = { 'fo:clip': crop && `rect(${[crop.top, crop.right, crop.bottom, crop.left].map((value) => cm(value / crop.scale * data.unit)).join(', ')})`, 'draw:image-opacity': opacity === undefined ? undefined : percent(opacity) };
    return element('draw:frame', { 'draw:style-name': this.graphic({ ...PLAIN, ...look }), ...place(box, matrix) },
      element('draw:image', { 'xlink:href': data.path, ...LINK, 'draw:mime-type': data.type }) + (alt ? element('svg:title', {}, escapeXml(alt)) : ''));
  }

  clipFrame(clip, box, matrix, still) {
    const param = (name, value) => element('draw:param', { 'draw:name': name, 'draw:value': String(value) });
    return element('draw:frame', { 'draw:style-name': this.graphic(PLAIN), 'xml:id': clip.id, 'draw:id': clip.id, ...place(box, matrix) },
      element('draw:plugin', { 'xlink:href': clip.path, ...LINK, 'draw:mime-type': clip.type }, param('Loop', clip.loop) + param('Mute', clip.muted) + param('VolumeDB', 0)) +
      (still ? element('draw:image', { 'xlink:href': still.path, ...LINK, 'draw:mime-type': still.type }) : '') + (clip.alt ? element('svg:title', {}, escapeXml(clip.alt)) : ''));
  }

  // ── Tables ─────────────────────────────────────────────────────────────────────────────────────────
  tableFrame({ box, matrix, xs, ys, grid, header }) {
    const columns = xs.slice(1).map((x, i) => element('table:table-column', { 'table:style-name': this.styles.style('co', 'table-column', { 'table-column': { 'style:column-width': cm(x - xs[i]) } }) })).join('');
    const border = (paint) => (paint ? `${cm(paint.width)} solid ${paint.stroke}` : 'none');
    const rows = grid.map((row, r) => element('table:table-row', { 'table:style-name': this.styles.style('ro', 'table-row', { 'table-row': { 'style:row-height': cm(ys[r + 1] - ys[r]) } }) }, row.map((entry) => {
      if (entry.covered) return element('table:covered-table-cell');
      const { text, borders } = entry, xml = text ? this.words(text) : undefined, paint = this.look(entry.paint);
      const look = {
        graphic: {
          'draw:fill': paint['draw:fill'], 'draw:fill-color': paint['draw:fill-color'], 'draw:opacity': paint['draw:opacity'], 'draw:textarea-vertical-align': 'top',
          'fo:padding-top': cm(text ? Math.max(0, text.box.y - entry.box.y) : 0), 'fo:padding-bottom': '0cm', 'fo:padding-left': cm(text ? Math.max(0, text.box.x - entry.box.x) : 0),
          'fo:padding-right': cm(text ? Math.max(0, entry.box.x + entry.box.width - text.box.x - text.box.width) : 0),
        },
        paragraph: { 'fo:border-top': border(borders.top), 'fo:border-bottom': border(borders.bottom), 'fo:border-left': border(borders.left), 'fo:border-right': border(borders.right) },
      };
      return element('table:table-cell', { 'table:style-name': this.styles.style('ce', 'table-cell', look), 'table:number-columns-spanned': entry.columns > 1 ? String(entry.columns) : undefined, 'table:number-rows-spanned': entry.rows > 1 ? String(entry.rows) : undefined },
        xml ?? element('text:p', { 'text:style-name': this.styles.style('P', 'paragraph', { text: { 'fo:font-size': '2pt', 'style:font-size-asian': '2pt', 'style:font-size-complex': '2pt' } }) }));
    }).join(''))).join('');
    return element('draw:frame', { 'draw:style-name': this.graphic(PLAIN), ...place(box, matrix) }, element('table:table', { 'table:use-first-row-styles': header ? 'true' : undefined }, columns + rows));
  }
}

/** Entries as one `<text:list>`, deeper levels nested in the item above them. */
function nestedList(entries, style, written) {
  let xml = `<text:list text:style-name="${style}">`, depth = 0, open = false;
  for (const entry of entries) {
    const start = entry.start === undefined ? '' : ` text:start-value="${entry.start}"`;
    while (depth < entry.level) { xml += `${open ? '' : '<text:list-item>'}<text:list>`; depth++; open = false; }
    while (depth > entry.level) { xml += '</text:list-item></text:list>'; depth--; open = true; }
    xml += `${open ? '</text:list-item>' : ''}<text:list-item${start}>${written(entry)}`;
    open = true;
  }
  for (; depth > 0; depth--) xml += '</text:list-item></text:list>';
  return `${xml}</text:list-item></text:list>`;
}
