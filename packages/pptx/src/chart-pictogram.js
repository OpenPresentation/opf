// OPF 0.40: the pictogram chart in the PPTX export and import.
//
// It is a native horizontal bar chart. Each bar is filled with a picture of one icon, stacked and scaled (c:pictureFormat stackScale), one
// picture per `per` units, so a value edited in PowerPoint draws its icons, a half one included. The bars are as thick as one icon's place
// is long (c:gapWidth), which keeps the icon's proportions. With a total, a second series behind the first holds the full row in gray.
//
// The part is written in two steps. applyPictogramSeries gives the generated part its series, labels and what an import reads
// (`opf:pictogram`) before the records are sealed; applyPictogramPictures fills the finished bars. Each picture states the fill it replaces, as a
// rounded bar's does (src/chart-form.js), so an import reads plain bars, whatever copied the chart.
import {encodeTextTag, decodeTextTag} from './code-provenance.js';
import {coveragePicture, pictureStatement, plainFill} from './chart-form.js';
import {XMLParser} from './xml.js';

export const PICTOGRAM_URI = 'urn:openpresentation:chart-pictogram:v1';
// The pixels of one icon's place, per reference pixel it covers on the slide. PowerPoint's PDF export draws a stacked picture that an
// earlier slide uses at a larger size cropped where it has 2.9 to 6.3 pixels per reference pixel (16.0 build 20625), and is right below that. So there is
// no smallest picture: it would raise the density of small icons.
const PICTURE_DENSITY = 2.4;
const PICTURE_MAX_SIDE = 480;
const FLATTEN = 12; // the segments of one curve

const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const SERIES = /<c:ser>[\s\S]*?<\/c:ser>/g;
const GROUP = /<c:barChart>[\s\S]*?<\/c:barChart>/;
const ext = (name, record) => `<c:extLst><c:ext uri="${PICTOGRAM_URI}"><opf:${name} xmlns:opf="${PICTOGRAM_URI}" data="${encodeTextTag(record)}"/></c:ext></c:extLst>`;

// ---------------------------------------------------------------------------
// Export: the series

/** The name of the total's series: unique against the data's names, as the columns of its workbook must be. */
export function totalSeries(series, total) {
  const taken = new Set(series.map(entry => String(entry.name ?? '').toLowerCase()));
  let name = 'Total';
  for (let count = 2; taken.has(name.toLowerCase()); count += 1) name = `Total ${count}`;
  return {name, labels: [...series[0].labels], values: series[0].values.map(() => total)};
}

/** The bars of a pictogram chart colored by category, one color each (the writer colors the points of a lone series only). */
export function pictogramPoints(xml, colors) {
  const points = colors.map((hex, index) => `<c:dPt><c:idx val="${index}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill></c:spPr></c:dPt>`).join('');
  return xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/, series => /<c:dPt>/.test(series) ? series : series.replace(/<c:(?:dLbls|cat)>/, at => points + at));
}

/**
 * The generated bar chart as a pictogram's: the total's series first, so it stands behind the values, the gap that makes a bar as thick as one
 * icon's place is long, no axis line, and the value labels at the end of the rows. `form` is `{record, gapWidth, rest?, labels?}`: what an
 * import reads, the color of the total's icons, and the labels as `{size, color, shifts?}` with the shift of each row's label in shares of the chart's frame.
 */
export function applyPictogramSeries(xml, form) {
  const bare = xml.replace(/<c:catAx>[\s\S]*?<\/c:catAx>/, axis => axis.replace(/<a:ln\b[^>]*>[\s\S]*?<\/a:ln>/, '<a:ln><a:noFill/></a:ln>'));
  return bare.replace(GROUP, group => {
    const [values, total] = group.match(SERIES) ?? [];
    if (!values) return group;
    const ordered = (ser, order) => ser.replace(/<c:order val="\d+"\s*\/>/, `<c:order val="${order}"/>`).replace(/<c:extLst>[\s\S]*?<\/c:extLst>\s*(?=<\/c:ser>)/, '');
    const labels = values.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/)?.[0];
    let front = ordered(values, form.rest ? 1 : 0).replace(/<\/c:ser>$/, () => `${ext('pictogram', {v: 1, ...form.record})}</c:ser>`);
    if (labels) front = front.replace(labels, () => form.labels ? styledLabels(labels, form.labels) : '');
    const back = form.rest && total ? ordered(total, 0).replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, '').replace(/<c:dPt>[\s\S]*?<\/c:dPt>\s*/g, '')
      .replace(/<c:spPr>[\s\S]*?<\/c:spPr>/, `<c:spPr><a:solidFill><a:srgbClr val="${form.rest}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>`)
      .replace(/<\/c:ser>$/, () => `${ext('total', {v: 1})}</c:ser>`) : '';
    const rest = group.replace(SERIES, '').replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, '').replace(/<c:gapWidth val="\d+"\s*\/>/, `<c:gapWidth val="${form.gapWidth}"/>`)
      .replace(/<c:overlap val="-?\d+"\s*\/>/, '').replace(/(<c:gapWidth val="\d+"\/>)/, '$1<c:overlap val="100"/>');
    return rest.replace(/(<c:varyColors val="\d"\s*\/>)/, varied => `${varied}${back}${front}`);
  });
}

function styledLabels(block, {size, color, shifts}) {
  // The points' own labels go: every value has the same look.
  const own = block.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>\s*/g, '').replace(/<c:txPr>[\s\S]*?<\/c:txPr>/, text => text.replace(/\bsz="\d+"/g, `sz="${size}"`).replace(/\bb="[01]"/g, 'b="1"')
    .replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/g, `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`));
  if (!shifts) return own;
  const parts = own.slice('<c:dLbls>'.length, -'</c:dLbls>'.length).replace(/<c:showLeaderLines\b[^>]*\/>|<c:leaderLines>[\s\S]*?<\/c:leaderLines>|<c:extLst>(?![\s\S]*c15:spPr)[\s\S]*?<\/c:extLst>/g, '');
  return `<c:dLbls>${shifts.map((shift, index) => shift ? `<c:dLbl><c:idx val="${index}"/><c:layout><c:manualLayout><c:x val="${shift}"/><c:y val="0"/></c:manualLayout></c:layout>${parts}</c:dLbl>` : '').join('')}${own.slice('<c:dLbls>'.length)}`;
}

// ---------------------------------------------------------------------------
// Export: the pictures

/** The straight pieces of a glyph's subpaths in picture pixels: `{points, closed}`. */
function flatten(commands, place) {
  const paths = [];
  let points = [], start;
  const close = closed => { if (points.length > 1) paths.push({points, closed}); points = []; };
  for (const [name, ...values] of commands) {
    const at = index => place(values[index], values[index + 1]);
    if (name === 'M') { close(false); points = [start = at(0)]; continue; }
    if (name === 'Z') { close(true); points = start ? [start] : []; continue; }
    if (name === 'L') { points.push(at(0)); continue; }
    const from = points.at(-1), [one, two, to] = [at(0), at(2), at(4)];
    for (let step = 1; step <= FLATTEN; step += 1) {
      const t = step / FLATTEN, u = 1 - t, mix = axis => u ** 3 * from[axis] + 3 * u * u * t * one[axis] + 3 * u * t * t * two[axis] + t ** 3 * to[axis];
      points.push([mix(0), mix(1)]);
    }
  }
  close(false);
  return paths;
}

/** The distance from a point to a subpath, and its winding around the point. A square-cut end of an open line ends there. */
function measure(path, x, y, cut) {
  const {points, closed} = path, count = points.length;
  let nearest = Infinity, winding = 0;
  for (let index = 0; index < count; index += 1) {
    const last = index === count - 1, [ax, ay] = points[index], [bx, by] = points[last ? 0 : index + 1];
    if ((ay <= y) !== (by <= y) && (bx - ax) * (y - ay) / (by - ay) + ax > x) winding += by > ay ? 1 : -1;
    if (last && !closed) continue;
    const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy, along = length ? ((x - ax) * dx + (y - ay) * dy) / length : 0;
    if (cut && !closed && ((index === 0 && along < 0) || (index === count - 2 && along > 1))) continue;
    const t = Math.min(1, Math.max(0, along)), far = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (far < nearest) nearest = far;
  }
  return {nearest, winding};
}

/**
 * The picture of one icon's place, `side` pixels wide: the glyph (or a circle) in its middle, `share` of the place wide, in one color. `tall`
 * is the bar's thickness in icon places where PowerPoint cannot draw a bar as thin as an icon: the picture fills it, clear above and below.
 */
export function iconPicture({side, tall = 1, parts, share, hex, alpha = 1, statement}) {
  const size = side * share, inset = (side - size) / 2, unit = size / 24, rows = new Uint8Array((side + 1) * side);
  const place = (x, y) => [inset + x * unit, inset + y * unit], within = value => Math.min(1, Math.max(0, value));
  const shapes = parts?.map(part => ({...part, half: part.stroke === undefined ? 0 : part.stroke * unit / 2, cut: (part.linecap ?? 'butt') === 'butt', paths: flatten(part.commands, place)}));
  for (let row = 0; row < side; row += 1) for (let column = 0; column < side; column += 1) {
    const x = column + 0.5, y = row + 0.5;
    let cover = 0;
    if (!shapes) cover = within(size / 2 - Math.hypot(x - side / 2, y - side / 2) + 0.5);
    else for (const shape of shapes) {
      if (cover === 1) break;
      let edge = Infinity, line = Infinity, winding = 0;
      for (const path of shape.paths) {
        const {nearest, winding: around} = measure(path, x, y, false);
        edge = Math.min(edge, nearest); winding += around;
        if (shape.half) line = Math.min(line, shape.cut && !path.closed ? measure(path, x, y, true).nearest : nearest);
      }
      const inside = shape.evenOdd ? winding % 2 !== 0 : winding !== 0;
      if (shape.fill) cover = Math.max(cover, within(inside ? 0.5 + edge : 0.5 - edge));
      if (shape.half) cover = Math.max(cover, within(shape.half - line + 0.5));
    }
    rows[row * (side + 1) + 1 + column] = Math.round(cover * 255);
  }
  const h = Math.max(side, Math.round(side * tall));
  if (h === side) return coveragePicture({w: side, h, rows, hex, alpha, statement});
  const high = new Uint8Array((side + 1) * h);
  high.set(rows, (side + 1) * Math.floor((h - side) / 2));
  return coveragePicture({w: side, h, rows: high, hex, alpha, statement});
}

const solidOf = xml => /<c:spPr>\s*(<a:solidFill>[\s\S]*?<\/a:solidFill>)/.exec(xml)?.[1];
const pointIndex = point => Number(/<c:idx val="(\d+)"/.exec(point)?.[1]);

/**
 * Fills the bars of a finished pictogram part with their icons. `form` is `{step, tall?, parts?, share, per, colors, rest?}`: the length of an icon's place in reference pixels, the glyph, the value one icon
 * stands for, the color of each row and of the total's icons (RRGGBB or RRGGBBAA). `addPicture` stores a picture once and returns its relationship id.
 */
export function applyPictogramPictures(xml, form, addPicture) {
  const drawn = new Map(), side = Math.max(1, Math.round(Math.min(PICTURE_MAX_SIDE, form.step * PICTURE_DENSITY)));
  const picture = (color, fill) => {
    const key = `${color} ${fill}`;
    if (!drawn.has(key)) drawn.set(key, addPicture(iconPicture({side, tall: form.tall, parts: form.parts, share: form.share, hex: color.slice(0, 6), alpha: color.length === 8 ? Number.parseInt(color.slice(6), 16) / 255 : 1, statement: JSON.stringify({icons: true, fill})})));
    return `<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${drawn.get(key)}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill>`;
  };
  const options = `<c:pictureOptions><c:pictureFormat val="stackScale"/><c:pictureStackUnit val="${form.per}"/></c:pictureOptions>`;
  const filled = (properties, color) => {
    const fill = solidOf(properties);
    return plainFill(fill) ? properties.replace(fill, () => picture(color, fill)) : undefined;
  };
  return xml.replace(GROUP, group => group.replace(SERIES, ser => {
    const total = /<opf:total\b/.test(ser), points = [...ser.matchAll(/<c:dPt>[\s\S]*?<\/c:dPt>/g)].map(match => match[0]), pointed = new Set(points.map(pointIndex));
    const present = [...(/<c:val>[\s\S]*?<\/c:val>/.exec(ser)?.[0] ?? '').matchAll(/<c:pt idx="(\d+)"/g)].map(match => Number(match[1]));
    const own = total ? form.rest : form.colors[present.find(index => !pointed.has(index)) ?? present[0] ?? 0] ?? form.colors[0];
    const head = ser.slice(0, ser.search(/<c:(?:invertIfNegative|dPt|dLbls|cat|val)\b/)), painted = own && filled(head, own);
    let next = painted === undefined ? ser : painted + ser.slice(head.length).replace(/^(<c:invertIfNegative\b[^>]*\/>)?/, inverted => inverted + options);
    for (const point of points) {
      const row = filled(point, form.colors[pointIndex(point)] ?? own);
      if (row !== undefined) next = next.replace(point, () => row.replace(/<\/c:dPt>$/, `${options}</c:dPt>`));
    }
    return next;
  }));
}

// ---------------------------------------------------------------------------
// Import

const iconStatement = ({icons, fill}) => icons === true && plainFill(fill) ? {fill} : undefined;

/** A chart part with the pictures of its icons as the plain fills they stand for. `pictureOf(id)` gives the bytes of a picture of the part. */
export function readPictogramPictures(xml, pictureOf) {
  if (!/<c:pictureFormat val="stackScale"\s*\/>/.test(xml)) return xml;
  const fills = new Map();
  const fillOf = id => { if (!fills.has(id)) fills.set(id, pictureStatement(pictureOf(id), iconStatement)?.fill); return fills.get(id); };
  let plain = true;
  const next = xml.replace(/<a:blipFill\b[\s\S]*?<\/a:blipFill>/g, whole => {
    const fill = fillOf(/<a:blip\b[^>]*\br:embed="([^"]+)"/.exec(whole)?.[1]);
    if (fill === undefined) plain = false;
    return fill ?? whole;
  });
  return plain ? next.replace(/<c:pictureOptions>[\s\S]*?<\/c:pictureOptions>/g, '') : next;
}

const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const recordOf = (ser, name) => {
  const entry = asArray(ser?.['c:extLst']?.['c:ext']).find(item => item?.uri === PICTOGRAM_URI && item[`opf:${name}`]);
  if (!entry) return undefined;
  try { const record = decodeTextTag(entry[`opf:${name}`].data); return record?.v === 1 ? record : undefined; } catch { return undefined; }
};
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;

/**
 * Import: a pictogram's part as the ordinary bar chart of its values, with what makes it a pictogram: `{xml, pictogram?}`, where `pictogram` is
 * `{options, labels}` with `labels` "none" or the authored data labels. The total is the one the part holds now.
 */
export function readNativePictogram(xml) {
  if (!String(xml).includes(PICTOGRAM_URI)) return {xml};
  let found, total;
  const next = xml.replace(GROUP, group => {
    const read = (group.match(SERIES) ?? []).map(ser => ({ser, node: parser.parse(ser)['c:ser']})).map(entry => ({...entry, record: recordOf(entry.node, 'pictogram'), total: recordOf(entry.node, 'total')}));
    found = read.find(entry => entry.record)?.record;
    if (!found) return group;
    const back = read.find(entry => entry.total);
    total = back && Number(asArray(back.node['c:val']?.['c:numRef']?.['c:numCache']?.['c:pt'])[0]?.['c:v']);
    return back ? group.replace(back.ser, '') : group;
  });
  if (!found) return {xml};
  const unit = positive(found.unit) ? found.unit : 1, icons = positive(total) ? Math.round(total / unit) : undefined;
  const options = {...(typeof found.icon === 'string' ? {icon: found.icon} : {}), ...(positive(found.per) ? {per: found.per} : {}),
    // A total no row fills was raised to the longest row; the authored one comes back while the part still holds that.
    ...(icons === undefined ? {} : {total: icons === found.icons && positive(found.total) ? found.total : Math.min(100, Math.max(1, icons))})};
  return {xml: next, pictogram: {options, shown: /<c:showVal val="1"\s*\/>/.test(next), ...(found.labels === undefined ? {} : {labels: found.labels})}};
}
