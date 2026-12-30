// The Morph transition: PowerPoint pairs two objects of neighboring slides when both have the same name and it starts with `!!`. The export
// gives the parts core says are the same one (`slideMorph`) such a name last of all, and keeps the object's own name beside it for the import.
import {morphKey, slideMorph} from '@openpresentation/opf';
import {slideObjects} from './reveals.js';

const URI = '{6F70662D-6D6F-4270-A86E-6F626A656374}', NS = 'https://openpresentation.org/pptx/morph';
const PATH = /\bslides(?:\.[\w:+-]+)+/;
const HEAD = /<p:cNvPr\b[^>]*?(?:\/>|>[\s\S]*?<\/p:cNvPr>)/;

/** Name the objects of a slide that glide to or from the slide beside it. `drawn` names the objects of each payload and `parts` those of a part of one. */
export function nameMorphObjects(xml, presentation, index, {catalogs, drawn = [], parts = new Map()} = {}) {
  const glides = slideMorph(presentation, index, {catalogs});
  if (!glides.length) return xml;
  const paths = new Map(drawn.flatMap(({path, names}) => names.map(name => [name, path]))), counts = new Map();
  const pathOf = name => parts.get(name)?.path ?? paths.get(name) ?? PATH.exec(name)?.[0];
  let out = '', from = 0;
  for (const object of slideObjects(xml)) {
    const path = [object.name, ...object.inside].map(pathOf).find(Boolean), key = path && morphKey(glides, path);
    if (!key) continue;
    const order = counts.get(key) ?? 0, start = xml.indexOf(object.xml, from), head = HEAD.exec(object.xml);
    counts.set(key, order + 1);
    const own = /\bname="([^"]*)"/.exec(head[0])[1], ext = `<a:ext uri="${URI}"><opf:object xmlns:opf="${NS}" name="${own}"/></a:ext>`;
    const named = head[0].replace(/\bname="[^"]*"/, `name="!!opf ${key} ${order + 1}"`);
    const next = named.endsWith('/>') ? `${named.slice(0, -2)}><a:extLst>${ext}</a:extLst></p:cNvPr>`
      : /<\/a:extLst>\s*<\/p:cNvPr>$/.test(named) ? named.replace(/<\/a:extLst>\s*<\/p:cNvPr>$/, `${ext}</a:extLst></p:cNvPr>`) : named.replace(/<\/p:cNvPr>$/, `<a:extLst>${ext}</a:extLst></p:cNvPr>`);
    out += xml.slice(from, start) + object.xml.slice(0, head.index) + next;
    from = start + head.index + head[0].length;
  }
  return out + xml.slice(from);
}

/** The slide as it was before `nameMorphObjects`: each object with its own name again. */
export function restoreMorphNames(xml) {
  if (!xml.includes(URI)) return xml;
  return xml.replace(new RegExp(HEAD, 'g'), head => {
    const ext = new RegExp(`<a:ext uri="\\${URI.slice(0, -1)}\\}">\\s*<opf:object\\b[^>]*?\\bname="([^"]*)"[^>]*?(?:/>|>\\s*</opf:object>)\\s*</a:ext>`).exec(head);
    if (!ext) return head;
    const plain = head.replace(ext[0], '').replace(/<a:extLst>\s*<\/a:extLst>/, '').replace(/\bname="[^"]*"/, () => `name="${ext[1]}"`);
    return plain.replace(/>\s*<\/p:cNvPr>$/, (end, at) => (plain.slice(0, at + 1).endsWith('/') || /<p:cNvPr\b[^>]*$/.test(plain.slice(0, at)) ? '/>' : end));
  });
}
