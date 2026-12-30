// opf#1541, opf#1494: `mixedCharts: "picture"`, for Keynote. Keynote 16.0 draws a chart that combines chart groups on fixed axes (bands,
// a bullet chart's target, reference lines) and a column chart whose highlighted columns are series of their own wrong: bands stacked on
// the data, the target gone, half-width columns beside their names. The cases of OPF 0.40 are listed at drawnWrongInKeynote. The live chart stays in the file as the mc:Choice of an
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

// The plots of a chart part, `[type, xml]` in order.
const plotsOf = xml => [...xml.matchAll(/<c:(bar|line|area|doughnut|scatter|bubble)Chart>([\s\S]*?)<\/c:\1Chart>/g)].map(([, type, body]) => [type, body]);
const POINT_LABEL = /<c:dLbl>(?:(?!<\/c:dLbl>)[\s\S])*<\/c:dLbl>/g;

/**
 * Whether Keynote 16.0 draws the finished chart part `xml` wrong (checked slide by slide on 2026-12-29):
 *
 * - bars filled with pictures (icon charts, rounded bars) come out cropped, square or at the edges of the plot;
 * - of several rings only the innermost one is drawn, and a ring with a slice pulled out is about an eighth smaller;
 * - a line over stacked columns becomes one more stacked column;
 * - a style of single bars, columns or line sections (a highlight, a forecast) is dropped, or moves the outer columns;
 * - labels lose their box, a text of their own (names at the end of lines and on bubbles), or all of them when some are left out;
 * - a value axis whose range is no whole number of steps gets other steps, and a second axis with gridlines loses its numbers;
 * - a value axis with steps below 1 (5%, 10%) keeps its first and its last number only (the shares of a percent stacked chart are right);
 * - an area runs on over a gap, and its labels stand at the top of the area and are cut off at the plot's edges;
 * - category names in the labels of bars, columns and lines are left out;
 * - a category axis with a line of its own (thicker, or dashed) gets the usual thin gray one;
 * - stacked lines are drawn from zero, each on its own, or not at all (100%), and a stock chart becomes three or four lines;
 * - a trendline ends at the first and last point where it should run on past them, and beside bars or columns of several series it stands
 *   on its own series' bars and not in the middle of each group (2026-12-30).
 */
export function drawnWrongInKeynote(xml) {
  const plots = plotsOf(xml), of = (...types) => plots.filter(([type]) => types.includes(type)).map(([, body]) => body);
  if (of('bar').some(body => body.includes('<a:blipFill')) || of('bar', 'line', 'area').some(body => body.includes('<c:dPt>'))) return true;
  if (of('doughnut').some(body => body.split('<c:ser>').length > 2)) return true;
  if (of('doughnut').some(body => /<c:explosion val="[1-9]/.test(body))) return true;
  if ([...xml.matchAll(/<c:(cat|date)Ax>([\s\S]*?)<\/c:\1Ax>/g)].some(([, , axis]) => {
    const line = /<c:delete val="0"/.test(axis) && /<c:spPr>\s*<a:ln\b([^>]*)>((?:(?!<\/a:ln>)[\s\S])*)<\/a:ln>/.exec(axis.replace(/<c:(title|majorGridlines|minorGridlines)>[\s\S]*?<\/c:\1>/g, ''));
    // The export's own line is 1 pt.
    return line && !line[2].includes('<a:noFill') && (Number(/\bw="(\d+)"/.exec(line[1])?.[1] ?? 0) > 12700 || /<a:prstDash val="(?!solid")/.test(line[2]));
  })) return true;
  if (xml.includes('<c:stockChart>') || of('line').some(body => /<c:grouping val="(?:stacked|percentStacked)"/.test(body))) return true;
  if (/<c:(?:forward|backward) val="/.test(xml)) return true;
  if (of('bar').some(body => body.includes('<c:trendline>') && /<c:grouping val="clustered"/.test(body) && body.split('<c:ser>').length > 2)) return true;
  if (of('line').length && of('bar').some(body => /<c:grouping val="(?:stacked|percentStacked)"/.test(body))) return true;
  for (const [, labels] of xml.matchAll(/<c:dLbls>([\s\S]*?)<\/c:dLbls>/g)) {
    const own = labels.match(POINT_LABEL) ?? [], rest = labels.replace(POINT_LABEL, '');
    if (/<c:spPr>\s*<a:solidFill>/.test(labels) || own.some(label => label.includes('<c:tx>'))) return true;
    if (own.some(label => /<c:delete val="1"/.test(label)) && /<c:showVal val="1"/.test(rest)) return true;
  }
  const axes = [...xml.matchAll(/<c:valAx>([\s\S]*?)<\/c:valAx>/g)].map(match => match[1]).filter(axis => /<c:delete val="0"/.test(axis));
  const number = (axis, name) => { const value = new RegExp(`<c:${name} val="([^"]+)"`).exec(axis)?.[1]; return value === undefined ? NaN : Number(value); };
  if (axes.some(axis => { const steps = (number(axis, 'max') - number(axis, 'min')) / number(axis, 'majorUnit'); return Number.isFinite(steps) && Math.abs(steps - Math.round(steps)) > 1e-6; })) return true;
  if (!plots.some(([, body]) => /<c:grouping val="percentStacked"/.test(body)) && axes.some(axis => number(axis, 'majorUnit') < 1)) return true;
  if (of('area').some(body => /<c:showVal val="1"/.test(body) || [...body.matchAll(/<c:val>([\s\S]*?)<\/c:val>/g)].some(([, values]) => (values.match(/<c:pt\b/g)?.length ?? 0) < Number(/<c:ptCount val="(\d+)"/.exec(values)?.[1] ?? 0)))) return true;
  if (of('bar', 'line', 'area').some(body => /<c:showCatName val="1"/.test(body))) return true;
  return of('bar', 'line', 'area').length > 0 && axes.slice(1).some(axis => axis.includes('<c:majorGridlines>'));
}

/** The finished chart part with no fill inside the lines of a line radar: Keynote fills it, PowerPoint and the import read the line alone. */
export const radarLinesOnly = xml => /<c:radarStyle val="(?:standard|marker)"\/>/.test(xml)
  ? xml.replace(/(<\/c:tx>\s*<c:spPr>)<a:solidFill>[\s\S]*?<\/a:solidFill>(?=<a:ln\b)/g, '$1<a:noFill/>') : xml;

/** Whether the slide `xml` has brackets with a change over the chart `name`: Keynote centers the chart's title, and they cover it. */
export const hasChangeBracket = (xml, name) => xml.includes(` name="${name} comparison `);

/**
 * The chart of `charts` an overlay shape belongs to ("OPF chart 3:1 line", "OPF chart 3 mark over 2 stack-name", "OPF chart 3 ring 1 label"),
 * or undefined. A shape pinned to a point of the chart is an object of the slide and not in the chart's picture.
 */
const chartOfOverlay = (name, charts) => {
  const chart = /^(OPF chart \d+)(?::\d+ (?:line|label)$| mark (?:under|over) | quadrant (?:x|y|name \d+)$| comparison \d+ (?:bracket|label)$| ring \d+ label$)/.exec(name ?? '')?.[1];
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

const plainText = text => text.replace(/\s+/g, ' ').trim();
const toXml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fromXml = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// Margins this near each other (4 points) are the look of a cell; an icon needs more room.
const SMALL = 50_800;
/** The most frequent of the margins that hold no icon. */
const usualMargin = margins => {
  const plain = margins.filter(margin => margin <= Math.min(...margins) + SMALL), count = margin => plain.filter(entry => entry === margin).length;
  return plain.reduce((best, margin) => count(margin) > count(best) ? margin : best);
};
const TABLES = /<p:grpSp>(?:(?!<\/?p:grpSp>)[\s\S])*<\/p:grpSp>|<p:graphicFrame>(?:(?!<\/p:graphicFrame>)[\s\S])*<\/p:graphicFrame>/g, TABLE_NAME = /^OPF table \d+(?: group)?$/;
const attribute = (xml, name) => Number(new RegExp(`\\s${name}="(-?\\d+)"`).exec(xml)?.[1] ?? 0);

/**
 * The slide XML with a second form, for Keynote, of each table that it draws wrong (checked in 16.0). PowerPoint shows the mc:Choice.
 * - A table with icons beside words (`OPF table N group`): Keynote uses one margin for all cells of a table and drops the indent of a
 *   paragraph, so the icon would stand on the word. In the mc:Fallback the cells have the table's margin and their words start after
 *   no-break spaces as wide as the icon's room. `wrapped` holds, by table name, the lines of each such cell that takes several: these
 *   start with the same room, so none runs under the icon.
 * - A right-to-left table: Keynote puts its right edge where the frame's left edge is, so the frame moves right by the table's width.
 */
export function writeTableFallbacks(xml, wrapped = new Map()) {
  if (!/ name="OPF table \d+"/.test(xml)) return xml;
  let id = Math.max(0, ...[...xml.matchAll(/<p:cNvPr\b[^>]*?\sid="(\d+)"/g)].map(match => Number(match[1])));
  return xml.replace(TABLES, group => {
    if (!TABLE_NAME.test(nameOf(group) ?? '') || group.includes('<mc:AlternateContent')) return group;
    const cells = [...group.matchAll(/<a:tcPr\b[^>]*>/g)].map(match => match[0]);
    const left = usualMargin(cells.map(cell => attribute(cell, 'marL'))), right = usualMargin(cells.map(cell => attribute(cell, 'marR')));
    const lines = new Map((wrapped.get(nameOf(group).replace(/ group$/, '')) ?? []).map(list => [plainText(list.join(' ')), list]));
    let moved = false;
    const fallback = group.replace(/<a:tc\b[^>]*>(?:(?!<\/a:tc>)[\s\S])*<\/a:tc>/g, cell => {
      const properties = /<a:tcPr\b[^>]*>/.exec(cell)?.[0] ?? '', rtl = /<a:pPr\b[^>]*\srtl="1"/.test(cell);
      const room = rtl ? attribute(properties, 'marR') - right : attribute(properties, 'marL') - left;
      if (!(room > SMALL) || !/<a:t>[^<]/.test(cell)) return cell;
      moved = true;
      return cell.replace(properties, () => properties.replace(rtl ? /\smarR="\d+"/ : /\smarL="\d+"/, rtl ? ` marR="${right}"` : ` marL="${left}"`))
        .replace(/<a:p>(?:(?!<\/a:p>)[\s\S])*<\/a:p>/g, paragraph => {
          const [run, rPr = '', text = ''] = /<a:r>\s*(<a:rPr\b(?:(?!<\/a:r>)[\s\S])*?)<a:t>([^<]*)<\/a:t>\s*<\/a:r>/.exec(paragraph) ?? [], size = attribute(rPr, 'sz');
          if (!size) return paragraph;
          // A space is 0.278 em wide in Arial, the face of a file for Keynote.
          const spaces = '\u00a0'.repeat(Math.ceil(room / (size * 127 * 0.278))), own = paragraph.match(/<a:r>/g).length === 1 && lines.get(plainText(fromXml(text)));
          const pieces = own ? own.map(line => toXml(line.trim())) : [text];
          return paragraph.replace(run, () => pieces.map(piece => `<a:r>${rPr}<a:t>${spaces}${piece}</a:t></a:r>`).join(`<a:br>${rPr.trim()}</a:br>`));
        });
    }).replace(/<p:graphicFrame>(?:(?!<\/p:graphicFrame>)[\s\S])*<\/p:graphicFrame>/, frame => {
      if (!/<a:tblPr\b[^>]*\srtl="1"/.test(frame)) return frame;
      moved = true;
      const width = [...frame.matchAll(/<a:gridCol\b[^>]*>/g)].reduce((sum, [column]) => sum + attribute(column, 'w'), 0);
      return frame.replace(/(<p:xfrm\b[^>]*>\s*<a:off x=")(-?\d+)"/, (_, before, x) => `${before}${Number(x) + width}"`);
    }).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/(<p:cNvPr\b[^>]*?\sid=")\d+"/g, (_, before) => `${before}${++id}"`);
    return moved ? `${OPEN}${group}</mc:Choice><mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>` : group;
  });
}

/** Take the wrapping off an opened package in place: each live chart, overlay shape and table stands where it was, without its picture or second form. */
export function readChartPictures(entries, decode, encode) {
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(path)) continue;
    const xml = decode(entries[path]);
    if (!xml.includes(OPEN)) continue;
    const wrapped = new RegExp(`${OPEN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}((?:(?!</mc:Choice>)[\\s\\S])*)</mc:Choice>(?:<mc:Fallback>((?:(?!</mc:Fallback>)[\\s\\S])*)</mc:Fallback>)?</mc:AlternateContent>`, 'g');
    const next = xml.replace(wrapped, (all, choice, fallback) =>
      TABLE_NAME.test(nameOf(choice) ?? '') && fallback !== undefined && nameOf(fallback) === nameOf(choice) ? choice
      : fallback === undefined ? /^<p:sp>/.test(choice) ? choice : all : /^<p:graphicFrame>/.test(choice) && fallback.includes(`r:embed="${RELATIONSHIP}`) ? choice : all);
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
