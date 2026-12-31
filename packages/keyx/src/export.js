// toKeyx: an OPF deck as a Keynote Interchange Format file (.keyx), the documented format of Keynote.
// The slides are drawn by @openpresentation/opf-render, the engine behind OPF's own preview, and every object of that
// drawing becomes the Keynote object it stands for. What the format has no object for is a picture of just that part.
import { hasLocks, inlineDatasets, lockAt, slideAdvance, slideReveal, slideTransition, validate } from '@openpresentation/opf';
import { chartObject } from './chart-write.js';
import { authoredNames, checkOptions, clipFile, equationAt, textAt, webLink } from './deck.js';
import { SlideDrawing } from './draw.js';
import { OPFKeyxError } from './errors.js';
import { fill, pt, resource, typed, writePackage } from './kif.js';
import { Pictures, regionSvg } from './pictures.js';
import { color, readSlideSvg } from './svg-tree.js';

/** The clips Keynote plays. */
const MOVIES = new Set(['video/mp4', 'video/quicktime']);
const LAYOUT = 'opf-slide';

async function renderer() {
  try { return await import('@openpresentation/opf-render'); } catch (error) {
    throw new OPFKeyxError('renderer-missing', 'Saving .keyx needs @openpresentation/opf-render, which draws the slides. Install it beside @openpresentation/opf-keyx.', { cause: error instanceof Error ? error.message : String(error) });
  }
}

/**
 * Exports an OPF deck as a Keynote Interchange Format file.
 *
 * @param {unknown} input The deck.
 * @param {object} [options] See ToKeyxOptions in index.d.ts.
 * @returns {Promise<Uint8Array>} The .keyx file.
 */
export async function toKeyx(input, options = {}) {
  checkOptions(options, 'toKeyx', (message, details) => { throw new OPFKeyxError('invalid-options', message, details); });
  const render = await renderer();
  const { rasterize, chartMode = 'native', onDiagnostic, clipResolver, ...drawing } = options;
  const report = validate(input, { only: ['format'], ...(options.catalogs ? { catalogs: options.catalogs } : {}) });
  if (!report.valid) throw new OPFKeyxError('invalid-opf', 'The presentation is not valid OPF.', { findings: report.findings.filter((finding) => finding.severity === 'error'), report });
  const drawOptions = { ...drawing, ...(onDiagnostic ? { onDiagnostic } : {}), trace: true, text: 'system' };
  // A chart's own copy of its dataset, so that the drawing names each mark's row and column.
  input = inlineDatasets(input);
  const { presentation } = render.resolvePresentation(input, drawing), fonts = options.fonts?.textMeasurement ? options.fonts : undefined;
  const named = authoredNames(fonts), pictures = new Pictures(), used = new Set(), ids = presentation.slides.map((_, i) => `slide-${i + 1}`), byId = new Map(presentation.slides.flatMap((slide, i) => (slide.id ? [[slide.id, ids[i]]] : [])));
  const link = (href) => {
    const slide = /^#?slide:(.+)$/.exec(href ?? '')?.[1];
    if (slide !== undefined) return byId.has(slide) ? typed('hyperlink', { slide_jump: typed('hyperlink.slide-target', { by_identifier: byId.get(slide) }) }) : undefined;
    const url = webLink(href);
    return url && typed('hyperlink', { url });
  };
  const use = (picture) => used.add(picture.path);
  const toPng = async (svg, box) => {
    // Sharp on a large screen: small drawings are counted in more pixels than large ones.
    const scale = Math.min(4, Math.max(2, 1600 / Math.max(box.width, box.height)));
    return rasterize ? rasterize(svg, box) : render.toPng?.(svg, { scale, background: 'rgba(0, 0, 0, 0)', ...(fonts ? { fonts } : {}) }).catch(() => undefined);
  };
  if (hasLocks(presentation)) onDiagnostic?.({ code: 'locks-not-kept', path: '', message: 'Keynote opens every object of a .keyx file unlocked. The locks are in the file for other programs, except a lock on the design alone, which the format does not have.' });
  let size;
  const slides = [];
  let objects = 0;
  for (let index = 0; index < presentation.slides.length; index++) {
    const { svg, geometry } = render.drawSlide(input, index + 1, drawOptions), tree = readSlideSvg(svg), page = { width: geometry.width, height: geometry.height }, path = `slides.${index}`;
    size ??= page;
    const diagnose = (diagnostic) => onDiagnostic?.({ path, ...diagnostic });
    const drawn = new SlideDrawing({
      tree, fonts, named, link, diagnose, items: new Map(geometry.items.map((item) => [item.path, item])), sourceText: (at) => textAt(presentation, at),
      lockOf: (at) => lockAt(presentation, `/${at.replaceAll('.', '/')}`)?.lock, equationOf: (at, words) => equationAt(presentation, at, words), nextId: () => (objects += 1),
      picture: {
        use, embedded: (uri) => pictures.embedded(uri),
        drawn: async (nodes, box) => { const region = regionSvg(tree, nodes, box), png = await toPng(region, box); return png && pictures.add(png, 'image/png', region); },
      },
      clip: async (item) => {
        const file = await clipFile(item, { presentation, clipResolver, diagnose });
        if (!file) return undefined;
        const { clip, movie } = file;
        if (!MOVIES.has(file.type)) { diagnose({ code: 'clip-not-embedded', path: item.path, message: 'Keynote plays MP4 and QuickTime clips only. The clip\'s picture stands for it.' }); return undefined; }
        const dropped = [clip.speed !== 1 && 'its speed', clip.captions !== undefined && 'its captions', clip.play !== 'auto' && 'that it waits for a click'].filter(Boolean);
        if (dropped.length) diagnose({ code: 'keyx-clip-adapted', path: item.path, message: `Keynote's file format has no place for some of the clip's settings: ${dropped.join(', ')}.` });
        const entry = { ...pictures.clip(file.bytes, file.type, file.source), ...movie, loop: clip.loop, muted: clip.muted, trim: clip.trim, alt: clip.alt ?? clip.title };
        use(entry);
        return entry;
      },
      chart: chartMode === 'shapes' ? () => undefined : (slide, node, item) => {
        const chart = chartObject(slide, node, item, { presentation, language: presentation.language });
        if (!chart) diagnose({ code: 'chart-drawn-as-shapes', path: item.path, message: 'The chart is saved as shapes and text: Keynote has no chart of this kind that looks the same.' });
        return chart;
      },
    });
    drawn.page = page;
    // The slide's plain background is the slide's own; anything else is drawn at the back.
    const back = tree.root.children.find((node) => node.name === 'rect' && node.attributes['data-opf-path'] === `${path}.design.background`), plain = back && color(back.style.fill);
    let background = plain && typed('slide-background', { standard: fill(plain) });
    if (back && !plain) {
      const picture = await drawn.picture.drawn([back], { x: 0, y: 0, ...page });
      if (picture) { use(picture); background = typed('slide-background', { standard: typed('fill', { image: typed('fill.image-fill', { resource: resource(picture), technique: 'stretch' }) }) }); }
    }
    if (background) tree.root.children.splice(tree.root.children.indexOf(back), 1);
    const filled = new Set(), contents = (await drawn.children(tree.root)).map(({ object, placeholder, locked }) => {
      // One object fills each placeholder; Keynote drops a second one.
      const fills = placeholder && !filled.has(placeholder);
      if (fills) filled.add(placeholder);
      return typed('slide-object', { is_locked: locked === true, source_kind: fills ? 'placeholder' : 'user', ...(fills ? { placeholder_info: typed('slide-object.placeholder-info', { defined: typed('slide-object.placeholder-info.placeholder-definition', { kind: placeholder, is_visible: true }) }) } : {}), object: typed('canvas-object', object) });
    });
    const slide = presentation.slides[index], { on } = slideAdvance(presentation, index, drawing);
    if (slide.hidden) diagnose({ code: 'hidden-slide-shown', message: 'Keynote\'s file format has no hidden slides: this slide is shown.' });
    if (slideTransition(presentation, index, drawing).type !== 'none' || on !== 'click') diagnose({ code: 'slide-timing-dropped', message: 'Keynote\'s file format has no transitions or timings: the slide appears at once and waits for a click.' });
    if (slideReveal(presentation, index).steps.length) diagnose({ code: 'reveals-dropped', message: 'Keynote\'s file format has no animations: everything on the slide is there from the start.' });
    slides.push(typed('slide', { identifier: ids[index], layout: LAYOUT, background: background ?? null, contents, ...(typeof slide.notes === 'string' && slide.notes.trim() ? { note: typed('text', { string: slide.notes }) } : {}) }));
  }
  const theme = typed('keynote-theme', { name: 'White', locale: 'en_US', slide_layouts: [typed('slide-layout', { identifier: LAYOUT, name: 'OPF', contents: [], slide_objects_layer_with_layout: false })] });
  return writePackage(typed('presentation', { slide_size: typed('size', { width: pt(size.width), height: pt(size.height) }), theme, slides }), pictures.parts.filter((entry) => used.has(entry.path)));
}
