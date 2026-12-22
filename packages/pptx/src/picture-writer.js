// OPF's own writer for pictures (p:pic). It replaces the output of the vendored PptxGenJS fork: the fork still stores the image, gives
// the picture its place in the slide, its id and the relationships of its image and link, from a stand-in picture, and
// `attachOwnPictures` puts this writer's picture in its place before any other rewrite of the slide.
//
// A picture is written whole by one writer. `pictureWriterPlan` names the reason a picture is not covered, and
// test/picture-writer.mjs and scripts/compare-writers.mjs report every picture the fork still writes. The XML is byte-identical to the
// fork's (pptxgenjs-plus 4.3.4, MIT, vendor/pptxgenjs/LICENSE), its white space included, so every later rewrite in index.js (crops,
// masks, recolors, SVG parts, alternative text) finds the text it expects.
import {emu, isExtent, isPlace} from './shape-writer.js';
import {isLink, isText, linkXml, unknownOption} from './text-writer.js';
import {escapeXmlText as escape} from './xml-text.js';

/** Internal option of toPptx for the comparison tools, not public API; as CHART_WRITER (chart-writer.js), with `{picture, covered, reason}`. */
export const PICTURE_WRITER = Symbol.for('@openpresentation/opf-pptx/picture-writer');

const PICTURE_OPTIONS = {
  objectName: value => isText(value) && value !== '', x: isPlace, y: isPlace, w: value => value > 0 && isExtent(value), h: value => value > 0 && isExtent(value),
  // An SVG takes two relationships in the fork; index.js gives it a PNG and adds the SVG itself.
  data: value => isText(value) && /^data:image\/\w+;base64,/.test(value),
  altText: isText, hyperlink: isLink,
};

/** What the writer needs to write a picture, or why it does not: `{plan}` or `{reason}`. Takes the argument of `addImage`. */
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
  // The fork describes a picture without alternative text by a file name, which index.js replaces (context.pictureText).
  const properties = `<p:cNvPr id="${id}" name="${escape(objectName)}" descr="${escape(altText || 'preencoded.png')}"`;
  return `<p:pic>  <p:nvPicPr>${hyperlink ? `${properties}>${linkXml(hyperlink, link)}</p:cNvPr>` : `${properties}/>`}    <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr></p:nvPr>  </p:nvPicPr>`
    + `<p:blipFill><a:blip r:embed="rId${image}"></a:blip>  <a:stretch><a:fillRect/></a:stretch></p:blipFill>`
    + `<p:spPr> <a:xfrm>  <a:off x="${x}" y="${y}"/>  <a:ext cx="${width}" cy="${height}"/> </a:xfrm> <a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}

export const standInPictureName = number => `OPF stand-in picture ${number}`;

/** Puts OPF's own pictures (`pictures`: from a stand-in's name to the function that writes the picture with an id and an image) in the place of their stand-ins, in one slide's XML; takes each out of `pictures`. */
export function attachOwnPictures(xml, pictures) {
  return xml.replace(/<p:pic>\s*<p:nvPicPr><p:cNvPr id="(\d+)" name="(OPF stand-in picture \d+)"[\s\S]*?<a:blip r:embed="rId(\d+)"[\s\S]*?<\/p:pic>/g, (standIn, id, name, image) => {
    const write = pictures.get(name);
    if (!write) return standIn;
    pictures.delete(name);
    return write(id, image);
  });
}
