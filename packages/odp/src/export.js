// toOdp: an OPF deck as an OpenDocument presentation (.odp) for LibreOffice Impress and other editors that open it.
// The slides are drawn by @openpresentation/opf-render, the engine behind OPF's own preview, and every object of that
// drawing becomes the OpenDocument object it stands for: titles, lists and text that wrap and edit as text, tables,
// charts with their data, pictures and shapes. What OpenDocument has no object for is a picture of just that part.
import { inlineDatasets, lockAt, slideAdvance, slideTransition, validate } from '@openpresentation/opf';
import { chartObject } from './chart-write.js';
import { authoredNames, checkOptions, clipFile, textAt, webLink } from './deck.js';
import { commentsXml, omittedComments } from './comments.js';
import { SlideDrawing } from './draw.js';
import { OPFOdpError } from './errors.js';
import { equationAt } from './math.js';
import { cm, color, element, escapeXml, NAMESPACES, Styles, writePackage } from './odf.js';
import { Pictures, regionSvg } from './pictures.js';
import { playbackStyle, playbackXml } from './playback.js';
import { waitOf } from './slide-objects.js';
import { descendants, readSlideSvg } from './svg-tree.js';

const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';

async function renderer() {
  try { return await import('@openpresentation/opf-render'); } catch (error) {
    throw new OPFOdpError('renderer-missing', 'Saving .odp needs @openpresentation/opf-render, which draws the slides. Install it beside @openpresentation/opf-odp.', { cause: error instanceof Error ? error.message : String(error) });
  }
}

/**
 * Exports an OPF deck as an OpenDocument presentation.
 *
 * @param {unknown} input The deck.
 * @param {object} [options] See ToOdpOptions in index.d.ts.
 * @returns {Promise<Uint8Array>} The .odp file.
 */
export async function toOdp(input, options = {}) {
  checkOptions(options, 'toOdp', (message, details) => { throw new OPFOdpError('invalid-options', message, details); }, ['comments']);
  const render = await renderer();
  const { rasterize, chartMode, onDiagnostic, clipResolver, comments = false, ...drawing } = options;
  const report = validate(input, { only: ['format'], ...(options.catalogs ? { catalogs: options.catalogs } : {}) });
  if (!report.valid) throw new OPFOdpError('invalid-opf', 'The presentation is not valid OPF.', { findings: report.findings.filter((finding) => finding.severity === 'error'), report });
  const drawOptions = { ...drawing, ...(onDiagnostic ? { onDiagnostic } : {}), trace: true, reveals: true, text: 'system' };
  // A chart's own copy of its dataset, so that the drawing names each mark's row and column.
  input = inlineDatasets(input);
  const resolved = render.resolvePresentation(input, drawing), presentation = resolved.presentation;
  const fonts = options.fonts?.textMeasurement ? options.fonts : undefined;
  const named = authoredNames(fonts), styles = new Styles(named), pictures = new Pictures(), objects = [];
  const pageNames = presentation.slides.map((slide, i) => `Slide ${i + 1}`), byId = new Map(presentation.slides.flatMap((slide, i) => (slide.id ? [[slide.id, pageNames[i]]] : [])));
  const link = (href) => {
    const slide = /^#?slide:(.+)$/.exec(href ?? '')?.[1];
    if (slide !== undefined) return byId.has(slide) ? `#${byId.get(slide)}` : undefined;
    return webLink(href);
  };
  const diagnose = (diagnostic) => onDiagnostic?.(diagnostic);
  const pages = [], boxes = [];
  const omitted = comments ? undefined : omittedComments(presentation);
  if (omitted) diagnose(omitted);
  /** The file a clip plays, as the slide's drawing needs it, or undefined (it is then drawn as its picture). */
  const clipOf = (list) => async (item) => {
    const file = await clipFile(item, { presentation, clipResolver, diagnose });
    if (!file) return undefined;
    const { clip, movie } = file;
    const dropped = [clip.trim && 'its trim', clip.speed !== 1 && 'its speed', clip.captions !== undefined && 'its captions'].filter(Boolean);
    if (dropped.length) diagnose({ code: 'odp-clip-adapted', path: item.path, message: `The clip plays whole, at normal speed and without captions: OpenDocument has no place for ${dropped.join(', ')}.` });
    const entry = { ...pictures.clip(file.bytes, file.type, file.source), ...movie, id: `clip${clipCount += 1}`, auto: clip.play === 'auto', loop: clip.loop, muted: clip.muted, alt: clip.alt ?? clip.title };
    list.push(entry);
    return entry;
  };
  let clipCount = 0;
  let size;
  for (let index = 0; index < presentation.slides.length; index++) {
    const { svg, geometry } = render.drawSlide(input, index + 1, drawOptions), tree = readSlideSvg(svg), page = { width: geometry.width, height: geometry.height };
    size ??= page;
    const picture = {
      embedded: (uri) => pictures.embedded(uri),
      drawn: async (nodes, box) => {
        const region = regionSvg(tree, nodes, box);
        // Filters and masks look alike in every reader only as pixels; gradients and patterns stay sharp as an SVG.
        if (/<(?:filter|mask)\b/.test(region)) {
          const png = await (rasterize ? rasterize(region, box) : render.toPng?.(region, { scale: 2, background: 'rgba(0, 0, 0, 0)', ...(fonts ? { fonts } : {}) }).catch(() => undefined));
          if (png) return pictures.add(png, 'image/png', region);
        }
        return pictures.add(new TextEncoder().encode(region), 'image/svg+xml', region);
      },
      still: (nodes, box) => regionSvg(tree, nodes, box),
    };
    const clips = [], drawn = new SlideDrawing({
      tree, styles, fonts, named, link, picture, diagnose, objects, name: `slide${index + 1}`, items: new Map(geometry.items.map((item) => [item.path, item])),
      sourceText: (path) => textAt(presentation, path),
      clip: clipOf(clips),
      lockOf: (path) => lockAt(presentation, `/${path.replaceAll('.', '/')}`)?.lock,
      equationOf: (path, words) => equationAt(presentation, path, words),
      chart: chartMode === 'shapes' ? () => undefined : async (slide, node, item) => {
        // LibreOffice animates a chart only as a whole.
        const wait = [...descendants(node)].map(waitOf).filter(Boolean).sort((a, b) => a.step - b.step)[0];
        if (wait && chartMode === undefined) {
          diagnose({ code: 'chart-drawn-as-shapes', path: item.path, message: 'The chart is saved as shapes and text, so that its parts can arrive one at a time: LibreOffice shows a chart of its own only as a whole.' });
          return undefined;
        }
        const chart = await chartObject(slide, wait ? atOnce(node) : node, item, objects, { presentation, language: presentation.language });
        if (chart && wait) {
          chart.wait = wait;
          diagnose({ code: 'odp-reveal-adapted', path: item.path, message: 'The chart arrives as a whole: LibreOffice cannot show the parts of a chart one at a time.' });
        }
        if (!chart) diagnose({ code: 'chart-drawn-as-shapes', path: item.path, message: 'The chart is saved as shapes and text: OpenDocument has no chart of this kind that looks the same.' });
        return chart;
      },
    });
    drawn.page = page;
    // The slide's plain background is the page's own; anything else is drawn at the back.
    const back = tree.root.children.find((node) => node.name === 'rect' && node.attributes['data-opf-path'] === `slides.${index}.design.background`), fill = back && color(back.style.fill);
    if (fill) tree.root.children.splice(tree.root.children.indexOf(back), 1);
    const slide = presentation.slides[index], body = (await drawn.children(tree.root)).join('');
    const { on, after, hold } = slideAdvance(presentation, index, drawing), first = clips[0];
    // A slide that waits for a clip which is not in the file, or never ends, waits for a click.
    const seconds = on === 'click' || after === undefined ? undefined : typeof after === 'number' ? after + hold : first?.seconds && !first.loop ? first.seconds + hold : undefined;
    if (on !== 'click' && after === 'video' && seconds === undefined) diagnose({ code: 'slide-timing-dropped', path: `slides.${index}`, message: 'The slide waits for a clip that is not in the file, so it waits for a click.' });
    boxes[index] = geometry.items;
    // A click that shows nothing in the file is none.
    const clicks = Object.keys(drawn.steps).map(Number), steps = clicks.map((step) => drawn.steps[step]);
    for (const clip of clips) clip.step = clicks.indexOf((drawn.clipSteps.get(clip.id) ?? 0) - 1) + 1;
    const playback = { transition: slideTransition(presentation, index, drawing), after: seconds, rtl: geometry.direction === 'rtl', length: seconds === undefined ? undefined : seconds - (hold ?? 0), first: after === 'video' && first ? first.step : 0 }, id = `page${index + 1}`, timing = playbackXml(playback, clips, id, steps);
    const style = styles.style('dp', 'drawing-page', {
      'drawing-page': {
        'draw:fill': fill ? 'solid' : 'none', 'draw:fill-color': fill, 'presentation:background-visible': 'true', 'presentation:background-objects-visible': 'true',
        'presentation:display-footer': 'false', 'presentation:display-page-number': 'false', 'presentation:display-date-time': 'false', 'presentation:visibility': slide.hidden ? 'hidden' : undefined, ...playbackStyle(playback),
      },
    });
    const notes = typeof slide.notes === 'string' && slide.notes.trim() ? notesXml(slide.notes, styles) : '';
    pages.push((annotations) => element('draw:page', { 'draw:name': pageNames[index], 'draw:style-name': style, 'draw:master-page-name': 'Default', 'xml:id': timing && id || undefined, 'draw:id': timing && id || undefined }, annotations + body + timing + notes));
  }
  const annotations = comments ? commentsXml(presentation, (slide, path) => blockBox(boxes[slide] ?? [], path)) : new Map();
  const presentationPages = pages.map((page, index) => page(annotations.get(index) ?? '')).join('');
  const content = `${HEAD}<office:document-content ${NAMESPACES} office:version="1.3">${styles.fontFaces}<office:automatic-styles>${styles.xml}</office:automatic-styles><office:body><office:presentation>${presentationPages}</office:presentation></office:body></office:document-content>`;
  const parts = [
    { path: 'content.xml', type: 'text/xml', data: content },
    { path: 'styles.xml', type: 'text/xml', data: stylesXml(styles, size) },
    { path: 'meta.xml', type: 'text/xml', data: metaXml(presentation) },
    ...pictures.parts,
    ...objects.flatMap(({ folder, xml, settings, still, type = 'application/vnd.oasis.opendocument.chart' }) => [
      { path: `${folder}/content.xml`, type: 'text/xml', data: HEAD + xml, folder: `${folder}/`, folderType: type },
      ...(settings ? [{ path: `${folder}/settings.xml`, type: 'text/xml', data: HEAD + settings }] : []),
      ...(still ? [{ path: `ObjectReplacements/${folder}`, type: 'image/svg+xml', data: still }] : []),
    ]),
  ];
  return writePackage(parts);
}

/** A drawing without its clicks: what waits stands where it would. */
const atOnce = (node) => ({ ...node, children: node.children.flatMap((child) => (waitOf(child) ? atOnce(child).children : [child])) });

/** Where a block was drawn: its own item, or the items inside it. */
function blockBox(items, path) {
  const own = items.filter((item) => item.path === path || item.path.startsWith(`${path}.`)).map(({ box }) => box).filter(Boolean);
  return own.length ? { x: Math.min(...own.map(({ x }) => x)), y: Math.min(...own.map(({ y }) => y)) } : undefined;
}

function notesXml(notes, styles) {
  const paragraph = styles.style('P', 'paragraph', { text: { 'fo:font-size': '12pt', 'style:font-size-asian': '12pt', 'style:font-size-complex': '12pt' } });
  const body = notes.split(/\r?\n/).map((line) => element('text:p', { 'text:style-name': paragraph }, escapeXml(line))).join('');
  return element('presentation:notes', {}, element('draw:frame', { 'presentation:class': 'notes', 'svg:x': '2.1cm', 'svg:y': '14.1cm', 'svg:width': '16.8cm', 'svg:height': '12.6cm' }, element('draw:text-box', {}, body)));
}

function stylesXml(styles, { width, height }) {
  const layout = element('style:page-layout', { 'style:name': 'PM1' }, element('style:page-layout-properties', { 'fo:page-width': cm(width), 'fo:page-height': cm(height), 'fo:margin-top': '0cm', 'fo:margin-bottom': '0cm', 'fo:margin-left': '0cm', 'fo:margin-right': '0cm', 'style:print-orientation': width >= height ? 'landscape' : 'portrait' }));
  return `${HEAD}<office:document-styles ${NAMESPACES} office:version="1.3">${styles.fontFaces}<office:styles>${styles.shared}</office:styles><office:automatic-styles>${layout}</office:automatic-styles><office:master-styles>${element('style:master-page', { 'style:name': 'Default', 'style:page-layout-name': 'PM1' })}</office:master-styles></office:document-styles>`;
}

function metaXml(presentation) {
  const text = (name, value) => (typeof value === 'string' && value.trim() ? element(name, {}, escapeXml(value)) : ''), author = Array.isArray(presentation.author) ? presentation.author[0] : presentation.author, name = typeof author === 'string' ? author : author?.name;
  return `${HEAD}<office:document-meta ${NAMESPACES} office:version="1.3"><office:meta>${text('meta:generator', 'OpenPresentation')}${text('dc:title', presentation.name)}${text('dc:description', presentation.description)}${text('meta:initial-creator', name)}${text('dc:creator', name)}${text('dc:language', presentation.language)}</office:meta></office:document-meta>`;
}
