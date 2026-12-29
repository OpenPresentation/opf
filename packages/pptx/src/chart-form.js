import {strFromU8, strToU8, zlibSync} from 'fflate';

// OPF 0.40: the form of a chart's bars, slices and data labels (chart.bars, chart.slices, dataLabels.fontSize, color and chip) in the PPTX
// export and import.
//
// PowerPoint has the bars' width (c:gapWidth), the hole, the first slice's angle and a pulled slice of its own. It has no rounded bars: each
// bar is filled with a picture of a rounded one, stretched over the bar (c:pictureFormat stretch), so the chart stays a native chart and a
// value edited in PowerPoint stretches the corners with its bar. The picture states what it stands for in a PNG text chunk, the radius
// and the fill the bar had, so an import reads a plain bar and its radius again, from any copy of the chart.

const PICTURE_KEY = 'opf-bar';
const PICTURE_RELATIONSHIP = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const PICTURE_SCALE = 3; // picture pixels per slide pixel
const PICTURE_MAX = 1500; // the longest side of a picture
const MAX_PICTURE_BYTES = 4 * 1024 * 1024;
// The only fills an import takes from a picture: one solid color with its transforms.
const FILL = /^<a:solidFill><a:(srgbClr|schemeClr) val="[A-Za-z0-9]{1,12}"(?:\/>|>(?:<a:(?:alpha|tint|shade|hue|hueOff|sat|satMod|lumMod|lumOff) val="-?\d{1,8}"\/>)*<\/a:\1>)<\/a:solidFill>$/;

// ---------------------------------------------------------------------------
// Slices

/** The hole, the first slice's angle and the slices pulled out, on a generated pie or doughnut (core chartSliceForm). */
export function applySliceForm(xml, {hole, startAngle, pulled, explosion}) {
  return xml.replace(/<c:(pieChart|doughnutChart)>[\s\S]*?<\/c:\1>/g, group => group
    .replace(/<c:firstSliceAng val="\d+"\/>/, `<c:firstSliceAng val="${startAngle}"/>`)
    .replace(/<c:holeSize val="\d+"\/>/, `<c:holeSize val="${Math.round(hole * 100)}"/>`)
    .replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, point => pulled.includes(Number(/<c:idx val="(\d+)"/.exec(point)?.[1])) ? point.replace(/\s*<c:spPr>/, `<c:explosion val="${explosion}"/>$&`) : point));
}

const asArray = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const number = node => { const value = Number(node?.val); return node?.val !== undefined && Number.isFinite(value) ? value : undefined; };

/**
 * Import: `{bars?, slices?}` of a parsed classic chart group. `gapWidth(chart, seriesCount, grouping)` is core's chartBarGapWidth, so a width
 * is read as the shortest share that is written as the same gap; a gap of the export's own default is no option. `names` are the category labels.
 */
export function chartFormFromClassic(node, {type, combo = false, seriesCount, names, gapWidth, radius}) {
  const out = {};
  if (combo || /^(?:(?:100pct-)?stacked-)?(?:column|bar)$/.test(type)) {
    const stacked = /tacked/.test(node?.['c:grouping']?.val ?? ''), grouping = stacked ? 'stacked' : 'clustered', bars = {};
    const gap = number(node?.['c:gapWidth']), overlap = number(node?.['c:overlap']) ?? 0;
    // A share of the category space states the gap of bars that touch; bars that overlap or stand apart keep the default.
    if (gap !== undefined && gap >= 0 && gap <= 500 && (stacked || overlap === 0 || seriesCount === 1) && gap !== gapWidth({}, seriesCount, grouping)) {
      const count = stacked ? 1 : seriesCount, share = count / (count + gap / 100);
      const width = [2, 3, 4].map(digits => Number(share.toFixed(digits))).find(value => value > 0 && gapWidth({bars: {width: value}}, seriesCount, grouping) === gap);
      if (width !== undefined) bars.width = width;
    }
    if (radius && !stacked) bars.radius = radius;
    if (combo && stacked) bars.arrange = 'stacked';
    if (Object.keys(bars).length) out.bars = bars;
  }
  if (type === 'pie' || type === 'doughnut') {
    const slices = {}, hole = number(node?.['c:holeSize']), angle = number(node?.['c:firstSliceAng']), series = asArray(node?.['c:ser']);
    if (type === 'doughnut' && hole !== undefined && hole !== 50 && hole >= 10 && hole <= 90) slices.hole = hole / 100;
    if (angle !== undefined && angle % 360 !== 0 && angle > 0 && angle < 360) slices.startAngle = angle;
    if (series.length === 1) {
      const all = number(series[0]?.['c:explosion']) ?? 0, points = new Map(asArray(series[0]?.['c:dPt']).map(point => [number(point?.['c:idx']), number(point?.['c:explosion']) ?? all]));
      const pulled = names.filter((name, index) => (points.get(index) ?? all) > 0);
      if (pulled.length && new Set(names).size === names.length) slices.pulled = pulled;
    }
    if (Object.keys(slices).length) out.slices = slices;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Data labels

/**
 * The labels' own size (hundredths of a point), text color and box color (hex without #), on every label a generated chart part shows of its
 * values. A label with a box takes the room the preview gives it (a quarter of the text size at its sides) and rounded corners; without
 * `wrap="none"` PowerPoint cuts the text of a filled label. Labels that name a series (ring names) keep their own text.
 */
export function applyLabelStyle(xml, {size, color, chip}, textSize) {
  const points = (size ?? textSize) * 127, inset = Math.round(points * 0.25), above = Math.round(points * 0.14);
  const box = chip && `<c:spPr><a:solidFill><a:srgbClr val="${chip}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>`;
  const shape = '<c:extLst><c:ext uri="{CE6537A1-D6FC-4f65-9D91-7224C49458BB}" xmlns:c15="http://schemas.microsoft.com/office/drawing/2012/chart"><c15:spPr xmlns:c15="http://schemas.microsoft.com/office/drawing/2012/chart"><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom></c15:spPr></c:ext></c:extLst>';
  const text = properties => {
    let next = properties;
    if (size !== undefined) next = next.replace(/\bsz="\d+"/g, `sz="${size}"`);
    if (color !== undefined) next = next.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/g, `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`);
    if (chip !== undefined) next = next.replace(/<a:bodyPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:bodyPr>)/, `<a:bodyPr wrap="none" lIns="${inset}" tIns="${above}" rIns="${inset}" bIns="${above}" anchor="ctr"><a:spAutoFit/></a:bodyPr>`);
    return next;
  };
  const styled = block => {
    if (!/<c:show(?:Val|CatName|Percent) val="1"\/>/.test(block)) return block;
    let next = block.replace(/<c:(txPr|rich)>[\s\S]*?<\/c:\1>/g, text);
    if (box) { next = next.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/, box); if (!next.includes('<c15:spPr')) next = next.replace(/(<\/c:dLbls?>)$/, `${shape}$1`); }
    return next;
  };
  return xml.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g, block => {
    // The points' labels, then the block's own properties, which follow them.
    const at = block.lastIndexOf('</c:dLbl>'), cut = at < 0 ? '<c:dLbls>'.length : at + '</c:dLbl>'.length;
    return block.slice(0, cut).replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g, styled) + styled(block.slice(cut));
  });
}

/** Import: `{chip?, color?, fontSize?}` that the first labels of a parsed classic chart show beyond the export's own: a filled box with its text. */
export function labelStyleFromClassic(block, {textSizes, readColor}) {
  const paint = solid => { const color = solid && readColor(solid); return color && !color.dropped?.length && color.alpha === 1 ? color.ref : undefined; };
  const run = asArray(block?.['c:txPr']?.['a:p'])[0]?.['a:pPr']?.['a:defRPr'], chip = paint(block?.['c:spPr']?.['a:solidFill']), size = Number(run?.sz);
  const color = chip === undefined ? undefined : paint(run?.['a:solidFill']);
  return {...(Number.isFinite(size) && size >= 100 && size <= 40000 && textSizes.length && !textSizes.includes(size) ? {fontSize: size / 100} : {}), ...(color === undefined ? {} : {color}), ...(chip === undefined ? {} : {chip})};
}

// ---------------------------------------------------------------------------
// Rounded bars

const CRC = Uint32Array.from({length: 256}, (_, value) => { let crc = value; for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1; return crc >>> 0; });
function pngChunk(type, data) {
  const out = new Uint8Array(data.length + 12), view = new DataView(out.buffer);
  view.setUint32(0, data.length); out.set(strToU8(type), 4); out.set(data, 8);
  let crc = ~0;
  for (let at = 4; at < data.length + 8; at += 1) crc = CRC[(crc ^ out[at]) & 255] ^ (crc >>> 8);
  view.setUint32(data.length + 8, ~crc >>> 0);
  return out;
}

/** The picture of one rounded bar, one color with the corners' coverage as its transparency. `statement` is the text it carries. */
function barPicture({width, height, corner, direction, hex, alpha, statement}) {
  const scale = Math.min(PICTURE_SCALE, PICTURE_MAX / Math.max(width, height)), w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale)), r = Math.min(corner * scale, w, h);
  const rows = new Uint8Array((w + 1) * h).fill(255);
  for (let y = 0; y < h; y += 1) rows[y * (w + 1)] = 0;
  const edge = Math.ceil(r);
  // The two corners at the bar's value end.
  const cover = (x, y, dx, dy) => { const far = Math.hypot(Math.max(0, r - dx - 0.5), Math.max(0, r - dy - 0.5)); rows[y * (w + 1) + 1 + x] = Math.round(255 * Math.min(1, Math.max(0, r - far + 0.5))); };
  for (let a = 0; a < edge; a += 1) for (let b = 0; b < edge; b += 1) {
    if (direction === 'up' || direction === 'left') cover(a, b, a, b);
    if (direction === 'up' || direction === 'right') cover(w - 1 - a, b, a, b);
    if (direction === 'down' || direction === 'left') cover(a, h - 1 - b, a, b);
    if (direction === 'down' || direction === 'right') cover(w - 1 - a, h - 1 - b, a, b);
  }
  return coveragePicture({w, h, rows, hex, alpha, statement});
}

/** A PNG of one color whose transparency is `rows`: per line a 0 and a coverage of 0 to 255 per pixel. `statement` is the text it carries. */
export function coveragePicture({w, h, rows, hex, alpha, statement}) {
  const color = [0, 2, 4].map(at => Number.parseInt(hex.slice(at, at + 2), 16));
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, w); view.setUint32(4, h); head.set([8, 3, 0, 0, 0], 8);
  const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), pngChunk('IHDR', head), pngChunk('PLTE', Uint8Array.from({length: 768}, (_, at) => color[at % 3])),
    pngChunk('tRNS', Uint8Array.from({length: 256}, (_, at) => Math.round(at * alpha))), pngChunk('tEXt', strToU8(`${PICTURE_KEY}\0${statement}`)), pngChunk('IDAT', zlibSync(rows, {level: 9})), pngChunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/** What a picture written by coveragePicture states, read by `check` (undefined where it is not what the caller wrote), or undefined for any other file. */
export function pictureStatement(bytes, check) {
  if (!bytes || bytes.length > MAX_PICTURE_BYTES || bytes.length < 45 || bytes[0] !== 137 || bytes[1] !== 80) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 8, count = 0; at + 12 <= bytes.length && count < 64; count += 1) {
    const length = view.getUint32(at), type = strFromU8(bytes.subarray(at + 4, at + 8));
    if (type === 'IEND' || at + 12 + length > bytes.length) return undefined;
    if (type === 'tEXt' && length < 1024) {
      const [key, value] = strFromU8(bytes.subarray(at + 8, at + 8 + length), true).split('\0');
      if (key === PICTURE_KEY) {
        try {
          return check(JSON.parse(value));
        } catch { return undefined; }
      }
    }
    at += 12 + length;
  }
  return undefined;
}

/** Whether a text is a fill the export writes: one solid color with its transforms. */
export const plainFill = value => typeof value === 'string' && FILL.test(value);
const roundedStatement = ({radius, fill}) => typeof radius === 'number' && radius > 0 && radius <= 1000 && (fill === undefined || plainFill(fill)) ? {radius, fill} : undefined;
const solidOf = xml => /<c:spPr>\s*(<a:solidFill>[\s\S]*?<\/a:solidFill>)/.exec(xml)?.[1];
const pointIndex = point => Number(/<c:idx val="(\d+)"/.exec(point)?.[1]);

/**
 * Fills every bar of a finished chart part with the picture of a rounded one. `form` is `{radius, corner, bars}`: the radius as authored,
 * the bars per series and category as `{width, height, corner, direction, hex, alpha}` in slide pixels and the color the slide draws, or
 * null. `addPicture` stores a picture once and returns its relationship id in this part.
 */
export function applyRoundedBars(xml, form, addPicture) {
  return xml.replace(/<c:barChart>[\s\S]*?<\/c:barChart>/g, group => /<c:grouping val="clustered"\/>/.test(group) ? group.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
    // A lone series can be split into several, by the color of its points (src/chart-point-series.js).
    const bars = form.bars.length === 1 ? form.bars[0] : form.bars[pointIndex(ser)], own = solidOf(ser.slice(0, ser.search(/<c:(?:dPt|dLbls|cat|val)>/)));
    if (!bars) return ser;
    const values = new Set([...(/<c:val>[\s\S]*?<\/c:val>/.exec(ser)?.[0] ?? '').matchAll(/<c:pt idx="(\d+)"/g)].map(match => Number(match[1])));
    const points = new Map([...ser.matchAll(/<c:dPt>[\s\S]*?<\/c:dPt>/g)].map(match => [pointIndex(match[0]), match[0]]));
    bars.forEach((bar, index) => {
      const point = points.get(index), fill = (point && solidOf(point)) ?? own;
      if (!bar || !values.has(index) || !fill || !FILL.test(fill)) return;
      const id = addPicture(barPicture({...bar, statement: JSON.stringify({radius: form.radius, ...(point ? {fill} : {})})}));
      const picture = `<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${id}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill>`;
      points.set(index, (point ?? `<c:dPt><c:idx val="${index}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${fill}</c:spPr></c:dPt>`)
        .replace(/(<c:spPr>\s*)<a:solidFill>[\s\S]*?<\/a:solidFill>/, (_, head) => head + picture)
        .replace(/<\/c:spPr>/, '</c:spPr><c:pictureOptions><c:pictureFormat val="stretch"/></c:pictureOptions>'));
    });
    const bare = ser.replace(/<c:dPt>[\s\S]*?<\/c:dPt>\s*/g, ''), at = bare.search(/<c:(?:dLbls|trendline|errBars|cat|val)>/);
    return bare.slice(0, at) + [...points].sort(([a], [b]) => a - b).map(([, point]) => point).join('') + bare.slice(at);
  }) : group);
}

/** A part's relationships with the pictures of its bars added: `add(bytes)` gives the id, `xml()` the relationships part. */
export function pictureRelationships(rels, target) {
  const ids = new Map();
  let xml = rels ?? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  return {
    add(bytes) {
      const path = target(bytes);
      if (!ids.has(path)) {
        const id = `rIdBar${ids.size + 1}`;
        ids.set(path, id);
        xml = xml.replace('</Relationships>', `<Relationship Id="${id}" Type="${PICTURE_RELATIONSHIP}" Target="../media/${path}"/></Relationships>`);
      }
      return ids.get(path);
    },
    xml: () => xml,
  };
}

/**
 * Import: a chart part with its rounded bars as plain ones, `{xml, radius?}`. A bar whose picture states the fill it had takes it back; one
 * that states none had its series' fill. `pictureOf(id)` gives the bytes of a picture of the part.
 */
export function readRoundedBars(xml, pictureOf) {
  if (!/<c:pictureOptions>/.test(xml)) return {xml};
  const statements = new Map();
  const statementOf = id => { if (!statements.has(id)) statements.set(id, pictureStatement(pictureOf(id), roundedStatement)); return statements.get(id); };
  let radius;
  const plain = xml.replace(/<c:dPt>(?:(?!<\/c:dPt>)[\s\S])*?<c:pictureOptions>[\s\S]*?<\/c:dPt>/g, point => {
    const statement = statementOf(/<a:blip\b[^>]*\br:embed="([^"]+)"/.exec(point)?.[1]);
    if (!statement) return point;
    radius ??= statement.radius;
    return statement.fill === undefined ? '' : point.replace(/<a:blipFill\b[\s\S]*?<\/a:blipFill>/, () => statement.fill).replace(/<c:pictureOptions>[\s\S]*?<\/c:pictureOptions>/, '');
  });
  return {xml: plain, ...(radius === undefined ? {} : {radius})};
}
