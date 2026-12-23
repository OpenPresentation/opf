// OPF's writer for pictures (p:pic). src/package-writer.js stores the image, gives the picture its id and numbers its image and link.
// `pictureWriterPlan` checks every option and value and names what the writer does not know. The XML, white space included, is that of
// PptxGenJS (pptxgenjs-plus 4.3.4, MIT; see DEPENDENCY-NOTES.md), which wrote pictures before: the later rewrites in index.js (crops,
// masks, recolors, SVG parts, alternative text) find the text they expect.
import {emu, isExtent, isPlace} from './shape-writer.js';
import {isLink, isText, linkXml, unknownOption} from './text-writer.js';
import {escapeXmlText as escape} from './xml-text.js';

const PICTURE_OPTIONS = {
  objectName: value => isText(value) && value !== '', x: isPlace, y: isPlace, w: value => value > 0 && isExtent(value), h: value => value > 0 && isExtent(value),
  // For an SVG, index.js gives its PNG and adds the SVG itself.
  data: value => isText(value) && /^data:image\/\w+;base64,/.test(value),
  altText: isText, hyperlink: isLink,
};

/** What the writer needs to write a picture, or why it cannot: `{plan}` or `{reason}`. Takes the argument of `addImage`. */
export function pictureWriterPlan(options = {}) {
  const unknown = unknownOption(options, PICTURE_OPTIONS);
  if (unknown) return {reason: unknown};
  const missing = ['objectName', 'data', 'x', 'y', 'w', 'h'].find(key => options[key] === undefined);
  if (missing) return {reason: `no option ${missing}`};
  const {data: _data, ...plan} = options;
  return {plan};
}

/** The picture of a plan with the slide's `id` for it, its image's relationship number and `link`, the number of its link's. */
export function pictureXml({objectName, altText, hyperlink, ...box}, id, image, link) {
  const [x, y, width, height] = [box.x, box.y, box.w, box.h].map(emu);
  // index.js replaces the description of a picture without alternative text (context.pictureText).
  const properties = `<p:cNvPr id="${id}" name="${escape(objectName)}" descr="${escape(altText || 'preencoded.png')}"`;
  return `<p:pic>  <p:nvPicPr>${hyperlink ? `${properties}>${linkXml(hyperlink, link)}</p:cNvPr>` : `${properties}/>`}    <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr></p:nvPr>  </p:nvPicPr>`
    + `<p:blipFill><a:blip r:embed="rId${image}"></a:blip>  <a:stretch><a:fillRect/></a:stretch></p:blipFill>`
    + `<p:spPr> <a:xfrm>  <a:off x="${x}" y="${y}"/>  <a:ext cx="${width}" cy="${height}"/> </a:xfrm> <a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}
