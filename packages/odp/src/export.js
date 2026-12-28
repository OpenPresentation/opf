// toOdp: an OPF deck as an OpenDocument presentation (.odp) for LibreOffice Impress and other editors that open it.
// The slides are drawn by @openpresentation/opf-render, the engine behind OPF's own preview, and every object of that
// drawing becomes the OpenDocument object it stands for: titles, lists and text that wrap and edit as text, tables,
// charts with their data, pictures and shapes. What OpenDocument has no object for is a picture of just that part.
import { assetSource, clipValue, inlineDatasets, slideAdvance, slideTransition, validate } from '@openpresentation/opf';
import { chartObject } from './chart-write.js';
import { SlideDrawing } from './draw.js';
import { OPFOdpError } from './errors.js';
import { cm, color, element, escapeXml, NAMESPACES, Styles, writePackage } from './odf.js';
import { CLIPS, Pictures, regionSvg } from './pictures.js';
import { playbackStyle, playbackXml, readMp4 } from './playback.js';
import { readSlideSvg } from './svg-tree.js';

const CREATE_OPTIONS = new Set(['fonts', 'catalogs', 'imageResolver', 'clipResolver', 'pictureLuminance', 'pictureSizes', 'variables', 'date', 'strictAssets', 'strictReferences', 'textRasterPadding', 'glyphFallback', 'onDiagnostic', 'rasterize', 'chartMode']);
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';

async function renderer() {
  try { return await import('@openpresentation/opf-render'); } catch (error) {
    throw new OPFOdpError('renderer-missing', 'Saving .odp needs @openpresentation/opf-render, which draws the slides. Install it beside @openpresentation/opf-odp.', { cause: error instanceof Error ? error.message : String(error) });
  }
}

/** The authored value a drawn path names (`slides.0.blocks.1.list.2.text`), as one string, or undefined. */
function textAt(presentation, path) {
  let value = presentation;
  for (const key of String(path ?? '').split('.')) {
    if (value === null || typeof value !== 'object') return undefined;
    value = value[key];
  }
  const flat = (entry) => (typeof entry === 'string' ? entry : typeof entry === 'number' ? String(entry) : Array.isArray(entry) ? (entry.every((run) => typeof run === 'string' || typeof run?.text === 'string') ? entry.map(flat).join('') : undefined) : entry && typeof entry === 'object' && entry.text !== undefined ? flat(entry.text) : undefined);
  return flat(value);
}

/**
 * Exports an OPF deck as an OpenDocument presentation.
 *
 * @param {unknown} input The deck.
 * @param {object} [options] See ToOdpOptions in index.d.ts.
 * @returns {Promise<Uint8Array>} The .odp file.
 */
export async function toOdp(input, options = {}) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) throw new OPFOdpError('invalid-options', 'toOdp options must be an object.');
  for (const key of Object.keys(options)) if (!CREATE_OPTIONS.has(key)) throw new OPFOdpError('invalid-options', `toOdp has no option "${key}".`, { option: key });
  for (const key of ['onDiagnostic', 'rasterize', 'imageResolver', 'clipResolver']) if (options[key] !== undefined && typeof options[key] !== 'function') throw new OPFOdpError('invalid-options', `toOdp ${key} must be a function.`, { option: key });
  if (options.chartMode !== undefined && !['native', 'shapes'].includes(options.chartMode)) throw new OPFOdpError('invalid-options', 'toOdp chartMode must be "native" or "shapes".', { option: 'chartMode' });
  const render = await renderer();
  const { rasterize, chartMode = 'native', onDiagnostic, clipResolver, ...drawing } = options;
  const report = validate(input, { only: ['format'], ...(options.catalogs ? { catalogs: options.catalogs } : {}) });
  if (!report.valid) throw new OPFOdpError('invalid-opf', 'The presentation is not valid OPF.', { findings: report.findings.filter((finding) => finding.severity === 'error'), report });
  const drawOptions = { ...drawing, ...(onDiagnostic ? { onDiagnostic } : {}), trace: true, text: 'system' };
  // A chart's own copy of its dataset, so that the drawing names each mark's row and column.
  input = inlineDatasets(input);
  const resolved = render.resolvePresentation(input, drawing), presentation = resolved.presentation;
  const fonts = options.fonts?.textMeasurement ? options.fonts : undefined;
  const styles = new Styles(), pictures = new Pictures(), objects = [];
  const pageNames = presentation.slides.map((slide, i) => `Slide ${i + 1}`), byId = new Map(presentation.slides.flatMap((slide, i) => (slide.id ? [[slide.id, pageNames[i]]] : [])));
  const link = (href) => {
    const slide = /^#?slide:(.+)$/.exec(href ?? '')?.[1];
    if (slide !== undefined) return byId.has(slide) ? `#${byId.get(slide)}` : undefined;
    return /^(https?:|mailto:|tel:)/i.test(href ?? '') ? href : undefined;
  };
  const diagnose = (diagnostic) => onDiagnostic?.(diagnostic);
  const pages = [];
  /** The file a clip plays, as the slide's drawing needs it, or undefined (it is then drawn as its picture). */
  const clipOf = (list) => async (item) => {
    const clip = clipValue(item.value ?? item.payload?.video);
    if (!clip || !clipResolver) return undefined;
    const source = assetSource(presentation, clip.src);
    let bytes, reason;
    try { bytes = await clipResolver(source, { presentation, path: item.path }); } catch (error) {
      if (error?.name === 'AbortError') throw error;
      reason = error instanceof Error ? error.message : String(error);
    }
    const movie = bytes && readMp4(bytes), type = movie ? 'video/mp4' : clip.mediaType ?? { webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime' }[/\.([a-z0-9]+)(?:[?#]|$)/i.exec(source)?.[1]?.toLowerCase()];
    if (!bytes || !CLIPS[type]) {
      if (bytes || reason) diagnose({ code: 'clip-not-embedded', path: item.path, message: `${reason ?? 'The clip is not an MP4, WebM, Ogg or QuickTime file.'} Its picture stands for it.` });
      return undefined;
    }
    const dropped = [clip.trim && 'its trim', clip.speed !== 1 && 'its speed', clip.captions !== undefined && 'its captions'].filter(Boolean);
    if (dropped.length) diagnose({ code: 'odp-clip-adapted', path: item.path, message: `The clip plays whole, at normal speed and without captions: OpenDocument has no place for ${dropped.join(', ')}.` });
    const entry = { ...pictures.clip(bytes, type, source), ...movie, id: `clip${clipCount += 1}`, auto: clip.play === 'auto', loop: clip.loop, muted: clip.muted, alt: clip.alt ?? clip.title };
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
    };
    const clips = [], drawn = new SlideDrawing({
      tree, styles, fonts, link, picture, diagnose, items: new Map(geometry.items.map((item) => [item.path, item])),
      sourceText: (path) => textAt(presentation, path),
      clip: clipOf(clips),
      chart: chartMode === 'shapes' ? () => undefined : async (slide, node, item) => {
        const chart = await chartObject(slide, node, item, objects, { presentation, language: presentation.language });
        if (!chart) diagnose({ code: 'chart-drawn-as-shapes', path: item.path, message: 'The chart is saved as shapes and text: OpenDocument has no chart of this kind that looks the same.' });
        return chart;
      },
    });
    drawn.page = page;
    // The slide's plain background is the page's own; anything else is drawn at the back.
    const back = tree.root.children.find((node) => node.name === 'rect' && node.attributes['data-opf-path'] === `slides.${index}.design.background`), fill = back && color(back.style.fill);
    if (fill) tree.root.children.splice(tree.root.children.indexOf(back), 1);
    const slide = presentation.slides[index], body = await drawn.children(tree.root);
    const { on, after, hold } = slideAdvance(presentation, index, drawing), first = clips[0];
    // A slide that waits for a clip which is not in the file, or never ends, waits for a click.
    const seconds = on === 'click' || after === undefined ? undefined : typeof after === 'number' ? after + hold : first?.seconds && !first.loop ? first.seconds + hold : undefined;
    if (on !== 'click' && after === 'video' && seconds === undefined) diagnose({ code: 'slide-timing-dropped', path: `slides.${index}`, message: 'The slide waits for a clip that is not in the file, so it waits for a click.' });
    const playback = { transition: slideTransition(presentation, index, drawing), after: seconds, rtl: geometry.direction === 'rtl' }, id = `page${index + 1}`, timing = playbackXml(playback, clips, id);
    const style = styles.style('dp', 'drawing-page', {
      'drawing-page': {
        'draw:fill': fill ? 'solid' : 'none', 'draw:fill-color': fill, 'presentation:background-visible': 'true', 'presentation:background-objects-visible': 'true',
        'presentation:display-footer': 'false', 'presentation:display-page-number': 'false', 'presentation:display-date-time': 'false', 'presentation:visibility': slide.hidden ? 'hidden' : undefined, ...playbackStyle(playback),
      },
    });
    const notes = typeof slide.notes === 'string' && slide.notes.trim() ? slide.notes : undefined;
    pages.push(element('draw:page', { 'draw:name': pageNames[index], 'draw:style-name': style, 'draw:master-page-name': 'Default', 'xml:id': timing && id || undefined, 'draw:id': timing && id || undefined }, body + timing + (notes ? notesXml(notes, styles) : '')));
  }
  const presentationPages = pages.join('');
  const content = `${HEAD}<office:document-content ${NAMESPACES} office:version="1.3">${styles.fontFaces}<office:automatic-styles>${styles.xml}</office:automatic-styles><office:body><office:presentation>${presentationPages}</office:presentation></office:body></office:document-content>`;
  const parts = [
    { path: 'content.xml', type: 'text/xml', data: content },
    { path: 'styles.xml', type: 'text/xml', data: stylesXml(styles, size) },
    { path: 'meta.xml', type: 'text/xml', data: metaXml(presentation) },
    ...pictures.parts,
    ...objects.map(({ folder, xml }) => ({ path: `${folder}/content.xml`, type: 'text/xml', data: HEAD + xml, folder: `${folder}/`, folderType: 'application/vnd.oasis.opendocument.chart' })),
  ];
  return writePackage(parts);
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
