// 0.38: the preview a map chart's shapes are made from. A `world` chart drawn as a map (core chartMapPlan) is written to PowerPoint as
// the shapes of its drawing in OPF's own preview of the slide, converted like a diagram's drawing (src/diagram-shapes.js). The preview
// is drawn with its text as text (not as glyph outlines, the form the fallback pictures use), so a label becomes a text box.

/** OPF's preview of slide `slideNumber` as a traced SVG with text elements. Throws when @openpresentation/opf-render is not installed. */
export async function mapChartSlideSvg(presentation, slideNumber, options) {
  // In try, so a bundler leaves the optional peer out when the host does not install it (as the other opf-render imports).
  let toSvg;
  try {
    ({toSvg} = await import('@openpresentation/opf-render/svg'));
  } catch (error) {
    throw Object.assign(new Error('it needs the optional peer @openpresentation/opf-render', {cause: error}), {code: 'map-chart-renderer-unavailable'});
  }
  return toSvg(presentation, slideNumber, {trace: true, validate: false, strictAssets: false, onDiagnostic: () => {}, ...(options.catalogs ? {catalogs: options.catalogs} : {}),
    ...(options.date ? {date: options.date} : {}), ...(options.fonts ? {fonts: options.fonts} : {})});
}
