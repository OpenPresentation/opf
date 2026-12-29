// opf#1541, opf#1494: `mixedCharts: "picture"`, for Keynote. Keynote 16.0 draws a chart that combines chart groups on fixed axes (bands,
// a bullet chart's target, reference lines) and a column chart whose highlighted columns are series of their own wrong: bands stacked on
// the data, the target gone, half-width columns beside their names. The live chart stays in the file as the mc:Choice of an
// mc:AlternateContent, which PowerPoint shows and edits; the mc:Fallback is a picture of OPF's preview of the chart, which Keynote
// shows. The chart's own overlay shapes (reference lines, stacked names) are in the picture, so each goes into an mc:Choice without a
// fallback and is not drawn twice. Written last, after every record has sealed the slide; the import takes the wrapping off first
// (readChartPictures), so every later step reads the slide as it was sealed.

const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
// The Choice asks for the extended-chart namespace of PowerPoint 2016, which Keynote does not know.
const REQUIRES = 'xmlns:cx1="http://schemas.microsoft.com/office/drawing/2015/9/8/chartex" Requires="cx1"';
const RELATIONSHIP = 'rIdOpfChartPicture';
const OPEN = `<mc:AlternateContent xmlns:mc="${MC}"><mc:Choice ${REQUIRES}>`;
const FRAME = /<p:graphicFrame>(?:(?!<\/p:graphicFrame>)[\s\S])*<\/p:graphicFrame>/g;
const SHAPE = /<p:sp>(?:(?!<\/p:sp>)[\s\S])*<\/p:sp>/g;
const nameOf = xml => /<p:cNvPr\b[^>]*?\sname="([^"]*)"/.exec(xml)?.[1];

/** The chart of `charts` an overlay shape belongs to ("OPF chart 3:1 line", "OPF chart 3 mark over 2 stack-name"), or undefined. */
const chartOfOverlay = (name, charts) => {
  const chart = /^(OPF chart \d+)(?::\d+ (?:line|label)$| mark (?:under|over) )/.exec(name ?? '')?.[1];
  return chart !== undefined && charts.has(chart) ? chart : undefined;
};

/** The slide XML with each chart of `pictures` (frame name to relationship id) over its picture, and its overlay shapes hidden with it. */
export function writeChartPictures(xml, pictures) {
  let id = Math.max(0, ...[...xml.matchAll(/<p:cNvPr\b[^>]*?\sid="(\d+)"/g)].map(match => Number(match[1])));
  const framed = xml.replace(FRAME, frame => {
    const relationship = pictures.get(nameOf(frame));
    if (relationship === undefined) return frame;
    const transform = /<p:xfrm\b[^>]*>([\s\S]*?)<\/p:xfrm>/.exec(frame)?.[1];
    if (!transform) throw new Error('Generated chart frame has no transform.');
    const description = /<p:cNvPr\b[^>]*?(\sdescr="[^"]*")/.exec(frame)?.[1] ?? '';
    const picture = `<p:pic><p:nvPicPr><p:cNvPr id="${++id}" name="${nameOf(frame)}"${description}/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
      + `<p:blipFill><a:blip xmlns:r="${R}" r:embed="${relationship}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm>${transform}</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    return `${OPEN}${frame}</mc:Choice><mc:Fallback>${picture}</mc:Fallback></mc:AlternateContent>`;
  });
  return framed.replace(SHAPE, shape => chartOfOverlay(nameOf(shape), pictures) === undefined ? shape : `${OPEN}${shape}</mc:Choice></mc:AlternateContent>`);
}

/**
 * Write the pictures into the finished package. `pictures` maps a chart's frame name to its PNG bytes and its slide's part;
 * `read`, `write` take a part's text, `add` its bytes.
 */
export function attachChartPictures(pictures, {read, write, add}) {
  const slides = new Map();
  for (const [name, {part, png}] of pictures) slides.set(part, [...(slides.get(part) ?? []), [name, png]]);
  for (const [part, entries] of slides) {
    const number = /(\d+)\.xml$/.exec(part)[1], relationships = `ppt/slides/_rels/slide${number}.xml.rels`;
    const ids = new Map(), added = [];
    for (const [index, [name, png]] of entries.entries()) {
      const media = `opf-chart-picture-${number}-${index + 1}.png`;
      ids.set(name, `${RELATIONSHIP}${index + 1}`);
      added.push(`<Relationship Id="${ids.get(name)}" Type="${R}/image" Target="../media/${media}"/>`);
      add(`ppt/media/${media}`, png);
    }
    write(part, writeChartPictures(read(part), ids));
    write(relationships, read(relationships).replace('</Relationships>', `${added.join('')}</Relationships>`));
  }
  const types = read('[Content_Types].xml');
  if (!/<Default\b[^>]*\bExtension="png"/i.test(types)) write('[Content_Types].xml', types.replace(/<Types\b[^>]*>/, open => `${open}<Default Extension="png" ContentType="image/png"/>`));
}

/** Take the wrapping off an opened package in place: each live chart and overlay shape stands where it was, without its picture. */
export function readChartPictures(entries, decode, encode) {
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(path)) continue;
    const xml = decode(entries[path]);
    if (!xml.includes(OPEN)) continue;
    const wrapped = new RegExp(`${OPEN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}((?:(?!</mc:Choice>)[\\s\\S])*)</mc:Choice>(?:<mc:Fallback>((?:(?!</mc:Fallback>)[\\s\\S])*)</mc:Fallback>)?</mc:AlternateContent>`, 'g');
    const next = xml.replace(wrapped, (all, choice, fallback) =>
      fallback === undefined ? /^<p:sp>/.test(choice) ? choice : all : /^<p:graphicFrame>/.test(choice) && fallback.includes(`r:embed="${RELATIONSHIP}`) ? choice : all);
    if (next === xml) continue;
    entries[path] = encode(next);
    const relationships = path.replace(/([^/]+)$/, '_rels/$1.rels');
    if (!entries[relationships]) continue;
    const rels = decode(entries[relationships]);
    entries[relationships] = encode(rels.replace(new RegExp(`<Relationship\\b[^>]*\\bId="${RELATIONSHIP}(\\d+)"[^>]*/>`, 'g'), (relationship, index) => {
      if (next.includes(`"${RELATIONSHIP}${index}"`)) return relationship;
      const media = /\bTarget="\.\.\/(media\/opf-chart-picture-[\d-]+\.png)"/.exec(relationship)?.[1];
      if (media) delete entries[`ppt/${media}`];
      return '';
    }));
  }
}
