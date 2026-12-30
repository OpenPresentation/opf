// OPF 0.40 (opf#1955): a chart's `quadrants` (two lines and four names) and `comparisons` (brackets with the change on a pill) in PowerPoint.
//
// Core places them (chart-overlays.ts, `ComposedChart.layer`) and the preview draws them there. A native chart has no such marks, so they are
// native shapes in one group with the chart's frame, `<frame> group`, and move and resize with it. The quadrants stand behind the chart, whose
// area is unfilled, and the brackets before it. A quadrant line on a gridline or an axis line stands before the chart, or that paler line would
// cover it.
//
// The names and values of a radial bar chart's rings (src/chart-radial.js) are text boxes in the same kind of group.
//
// Import takes the group apart again and reads the shapes back into the chart's options: where a line stands on the axis, what a name says, which
// two categories a bracket joins. While they show what the chart's record states, the stated options return as written.
import {CHART_COMPARISON_TYPES, chartComparisons, quadrantNameOpacity, radialBarLabel, resolveChartData} from '@openpresentation/opf/composition';
import {ungroupObjects} from './icons.js';

const hex = value => String(value).replace(/^#/, '').toUpperCase().slice(0, 6), inches = value => value / 96;
const box = ({x, y, width, height}) => ({x: inches(x), y: inches(y), w: Math.max(0.001, inches(width)), h: Math.max(0.001, inches(height))});
const unescape = text => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos));/gi, (_match, dec, hexadecimal, name) => name ? {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"}[name.toLowerCase()] : String.fromCodePoint(dec ? Number(dec) : Number.parseInt(hexadecimal, 16)));

// Whether the chart draws a line of its own at `value` of an axis: a gridline (`grid`), or the other axis, which crosses at zero or the end nearest to it.
const onChartLine = (value, axis, grid) => {
  if (!axis) return false;
  const steps = axis.log ? Math.log10(value / axis.min) / Math.log10(axis.majorUnit) : (value - axis.min) / axis.majorUnit;
  return value === Math.min(axis.max, Math.max(axis.min, 0)) || (grid === true && Math.abs(steps - Math.round(steps)) < 1e-6);
};

/** What a bracket says, the alternative text of its shape; import reads the categories and the series from it. */
const said = ({series, from, to, text}) => `Change${series === undefined ? '' : ` in ${series}`} from ${from} to ${to}: ${text}`;

/**
 * Add the overlays of `layer` to the slide, in the order their group has them: `phase` 'under' before the chart's frame is added, 'over' after it.
 * `paint`: `text` (the full text color), `surface` (#RRGGBB), `varied` (a picture or gradient behind the chart), `accent` and `onAccent`.
 * `grid`: whether the chart draws the gridlines at the values of its `x` and `y` axis.
 */
export function addChartOverlays(slide, chart, layer, phase, {name, paint, font, groups, grid, ofPart}) {
  const text = (objectName, value, place, options) => slide.addText(value, {...box(place), objectName, margin: 0, fontFace: font, bold: true, valign: 'middle', fit: 'none', wrap: false, paraSpaceAfter: 0, lineSpacingMultiple: 1, ...options});
  const quadrants = layer?.quadrants, comparisons = layer?.comparisons ?? [], rings = layer?.radialBars?.labels ?? [];
  if (!quadrants && !comparisons.length && !rings.length) return;
  if (!groups.has(name)) groups.set(name, new Map());
  for (const {name: axis, x1, y1, x2, y2} of quadrants?.lines ?? []) {
    const covered = onChartLine(quadrants[axis], axis === 'x' ? layer.numericAxes?.category : layer.numericAxes?.value, grid?.[axis]);
    if (covered === (phase === 'over')) slide.addShape('line', {objectName: `${name} quadrant ${axis}`, x: inches(x1), y: inches(y1), w: inches(x2 - x1), h: inches(y2 - y1), line: {color: hex(paint.text), width: quadrants.strokeWidth * 0.75}});
  }
  if (phase === 'under') {
    if (!quadrants) return;
    const opacity = quadrantNameOpacity(`#${hex(paint.text)}`, paint.surface, paint.varied);
    for (const entry of quadrants.names) text(`${name} quadrant name ${entry.index + 1}`, entry.text, entry.box, {isTextBox: true, align: entry.align, fontSize: quadrants.fontSize * 0.75, color: hex(paint.text), ...(opacity < 1 ? {transparency: Math.round((1 - opacity) * 100)} : {})});
    return;
  }
  for (const entry of rings) text(`${name} ring ${entry.row + 1} label`, radialBarLabel(entry), entry.box, {isTextBox: true, align: 'right', bold: paint.strong?.(entry.row) === true, fontSize: layer.radialBars.fontSize * 0.75, color: hex(paint.text)});
  for (const entry of comparisons) {
    const xs = entry.points.map(([x]) => x), ys = entry.points.map(([, y]) => y), left = Math.min(...xs), top = Math.min(...ys), objectName = `${name} comparison ${entry.index + 1}`;
    slide.addShape('custGeom', {objectName: `${objectName} bracket`, x: inches(left), y: inches(top), w: inches(Math.max(...xs) - left), h: inches(Math.max(...ys) - top),
      points: entry.points.map(([x, y]) => ({x: inches(x - left), y: inches(y - top)})), fill: {type: 'none'}, line: {color: hex(paint.text), width: entry.strokeWidth * 0.75, join: 'miter', endArrowType: 'triangle'}});
    text(`${objectName} label`, entry.text, entry.box, {shape: 'roundRect', rectRadius: inches(entry.box.height / 2), align: 'center', fontSize: entry.fontSize * 0.75, fill: {color: hex(paint.accent)}, line: {type: 'none'}, color: hex(paint.onAccent)});
    for (const part of ['bracket', 'label']) ofPart?.(`${objectName} ${part}`, entry.mark);
    groups.get(name).set(`${objectName} bracket`, said({...entry, series: chart?.comparisons?.[entry.index]?.series}));
  }
}

const nameOf = part => unescape(part.match(/<p:cNvPr\b[^>]*\bname="([^"]*)"/)?.[1] ?? '');
const BOX = /<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\s*\/>/;
const escape = value => value.replace(/[&<>"\r\n\t]/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\r': '&#13;', '\n': '&#10;', '\t': '&#9;'}[character]));
const roleOf = (chart, name) => name.startsWith(`${chart} `) ? /^(?:quadrant (?:x|y|name [1-4])|comparison \d+ (?:bracket|label)|ring \d+ label)$/.exec(name.slice(chart.length + 1))?.[0] : undefined;

const described = (shape, description) => shape.replace(/<p:cNvPr\b([^>]*?)(\/?)>/, (_match, attributes, close) => `<p:cNvPr${attributes} descr="${escape(description)}"${close}>`);

/** In a finished slide part, put each chart of `groups` (frame name to the alternative text of its brackets, by shape name) and its overlays into one group. */
export function groupChartOverlays(xml, groups, apart = new Set()) {
  if (!groups?.size) return xml;
  let next = Math.max(0, ...[...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => Number(match[1]))) + 1;
  for (const frame of [...xml.matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)].map(match => match[0])) {
    const name = nameOf(frame), texts = groups.get(name);
    if (!texts) continue;
    if (apart.has(name)) {
      // opf#250: the chart arrives in parts, so its overlays stay on the slide beside it.
      xml = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => texts.has(nameOf(shape)) ? described(shape, texts.get(nameOf(shape))) : shape);
      continue;
    }
    const under = [], over = [], at = xml.indexOf(frame);
    const rest = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (shape, place) => {
      const own = nameOf(shape), role = roleOf(name, own);
      if (!role) return shape;
      const description = texts.get(own);
      (place < at ? under : over).push(description === undefined ? shape : described(shape, description));
      return '';
    });
    const boxes = [...under, frame, ...over].map(part => BOX.exec(part)?.slice(1).map(Number)).filter(Boolean);
    if (boxes.length < 2) continue;
    const x = Math.min(...boxes.map(place => place[0])), y = Math.min(...boxes.map(place => place[1])), cx = Math.max(...boxes.map(place => place[0] + place[2])) - x, cy = Math.max(...boxes.map(place => place[1] + place[3])) - y;
    xml = rest.replace(frame, () => `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${next++}" name="${name} group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>`
      + `<p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/><a:chOff x="${x}" y="${y}"/><a:chExt cx="${cx}" cy="${cy}"/></a:xfrm></p:grpSpPr>`
      + `${under.join('')}${frame.replace('<a:graphicFrameLocks noGrp="1"/>', '<a:graphicFrameLocks/>')}${over.join('')}</p:grpSp>`);
  }
  return xml;
}

// The objects of a slide or group, in order: `{start, end, xml}` in `xml`.
function objectsOf(xml, from = 0) {
  const objects = [];
  let depth = 0, start = 0;
  for (const match of xml.slice(from).matchAll(/<(\/?)(?:p:(?:sp|pic|cxnSp|graphicFrame|grpSp|contentPart)|mc:AlternateContent)(?=[\s>])[^>]*>/g)) {
    if (match[1]) { depth -= 1; if (depth === 0) objects.push({start, end: from + match.index + match[0].length, xml: xml.slice(start, from + match.index + match[0].length)}); }
    else { if (depth === 0) start = from + match.index; depth += 1; }
  }
  return objects;
}
const overlaps = (a, b) => a && b && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
const boxOf = part => BOX.exec(part)?.slice(1).map(Number);

/**
 * In a finished slide part, put each chart and the shapes that stand at its points into one group, so a callout moves with its chart. `callouts`
 * maps a shape's name to the path of its chart, `frames` a chart's path to its frame's name. A shape stays on the slide where the group would
 * change what covers what: another object lies between it and the chart and touches it.
 */
export function groupChartCallouts(xml, callouts, frames, apart = new Set()) {
  if (!callouts?.size) return xml;
  const charts = new Map();
  for (const [shape, path] of callouts) if (frames.has(path)) charts.set(frames.get(path), [...(charts.get(frames.get(path)) ?? []), shape]);
  for (const [chart, shapes] of charts) {
    if (apart.has(chart)) continue;
    const objects = objectsOf(xml), names = objects.map(object => nameOf(object.xml)), at = names.findIndex(name => name === chart || name === `${chart} group`);
    if (at < 0) continue;
    const taken = new Set([at]);
    // From the chart outwards, so a shape over another callout of the same chart follows it into the group.
    const near = shapes.map(shape => names.indexOf(shape)).filter(index => index >= 0).sort((a, b) => Math.abs(a - at) - Math.abs(b - at));
    for (const index of near) {
      const between = objects.slice(Math.min(at, index) + 1, Math.max(at, index)).filter((_, offset) => !taken.has(Math.min(at, index) + 1 + offset));
      if (between.every(object => !boxOf(object.xml) || !overlaps(boxOf(object.xml), boxOf(objects[index].xml)))) taken.add(index);
    }
    if (taken.size < 2) continue;
    // A connector between two shapes of the group goes with them.
    const ids = new Set([...taken].map(index => /<p:cNvPr\b[^>]*\bid="(\d+)"/.exec(objects[index].xml)?.[1]));
    objects.forEach((object, index) => {
      const ends = [...object.xml.matchAll(/<a:(?:stCxn|endCxn)\b[^>]*\bid="(\d+)"/g)].map(match => match[1]);
      if (object.xml.startsWith('<p:cxnSp') && ends.length === 2 && ends.every(id => ids.has(id))) taken.add(index);
    });
    const grouped = names[at] !== chart, own = objects[at].xml;
    const head = grouped ? /^<p:grpSp>\s*<p:nvGrpSpPr>[\s\S]*?<\/p:nvGrpSpPr>\s*<p:grpSpPr\b[^>]*>[\s\S]*?<\/p:grpSpPr>/.exec(own)?.[0] : undefined;
    if (grouped && !head) continue;
    const inner = grouped ? own.slice(head.length, -'</p:grpSp>'.length) : own.replace('<a:graphicFrameLocks noGrp="1"/>', '<a:graphicFrameLocks/>');
    const members = [...taken].sort((a, b) => a - b).map(index => index === at ? inner : objects[index].xml), boxes = [...taken].map(index => boxOf(objects[index].xml)).filter(Boolean);
    const x = Math.min(...boxes.map(box => box[0])), y = Math.min(...boxes.map(box => box[1])), cx = Math.max(...boxes.map(box => box[0] + box[2])) - x, cy = Math.max(...boxes.map(box => box[1] + box[3])) - y;
    const next = Math.max(0, ...[...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => Number(match[1]))) + 1, id = grouped ? /<p:cNvPr\b[^>]*\bid="(\d+)"/.exec(head)[1] : next;
    const group = `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${chart} group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>`
      + `<p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/><a:chOff x="${x}" y="${y}"/><a:chExt cx="${cx}" cy="${cy}"/></a:xfrm></p:grpSpPr>${members.join('')}</p:grpSp>`;
    xml = objects.reduceRight((text, object, index) => taken.has(index) ? text.slice(0, object.start) + (index === at ? group : '') + text.slice(object.end) : text, xml);
  }
  return xml;
}

// Keynote writes a label as a group of its shape and its text: one shape again.
const joinLabels = xml => ungroupObjects(xml, /^OPF chart \d+ (?:quadrant name|comparison|ring) \d+(?: label)?$/, (members, name) => {
  const box = BOX.exec(members);
  return box ? `<p:sp><p:nvSpPr><p:cNvPr id="0" name="${escape(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm>${box[0]}</a:xfrm></p:spPr><p:txBody><a:bodyPr/>${(members.match(/<a:p>[\s\S]*?<\/a:p>/g) ?? []).join('')}</p:txBody></p:sp>` : members;
});
/** The members of each group that holds a chart or a table, on the slide itself, where the import reads those. A group inside stays one. */
function freeFrames(xml) {
  const tree = /<p:spTree>\s*<p:nvGrpSpPr>[\s\S]*?<\/p:nvGrpSpPr>\s*<p:grpSpPr\b[^>]*?(?:\/>|>[\s\S]*?<\/p:grpSpPr>)/.exec(xml);
  if (!tree || !xml.includes('<p:grpSp>') || !xml.includes('<p:graphicFrame')) return xml;
  const free = (text, start) => objectsOf(text, start).reduceRight((result, object) => {
    if (!object.xml.startsWith('<p:grpSp') || !/<p:graphicFrame[\s>]/.test(object.xml)) return result;
    const properties = /^<p:grpSp\b[^>]*>\s*<p:nvGrpSpPr>[\s\S]*?<\/p:nvGrpSpPr>\s*<p:grpSpPr\b[^>]*>[\s\S]*?<\/p:grpSpPr>/.exec(object.xml)?.[0];
    const own = properties && BOX.exec(properties)?.slice(1).map(Number), child = properties && /<a:chOff x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:chExt cx="(\d+)" cy="(\d+)"\s*\/>/.exec(properties)?.slice(1).map(Number);
    if (!own || !child?.[2] || !child[3]) return result;
    const scaleX = own[2] / child[2], scaleY = own[3] / child[3];
    const members = objectsOf(object.xml, properties.length).map(member => member.xml.replace(BOX, (_match, x, y, cx, cy) => `<a:off x="${Math.round(own[0] + (x - child[0]) * scaleX)}" y="${Math.round(own[1] + (y - child[1]) * scaleY)}"/><a:ext cx="${Math.round(cx * scaleX)}" cy="${Math.round(cy * scaleY)}"/>`)).join('');
    return result.slice(0, object.start) + free(members, 0) + result.slice(object.end);
  }, text);
  return free(xml, tree.index + tree[0].length);
}

/** Import: a slide part with each exported chart group taken apart, `{xml, overlays}`: `overlays` maps a frame's name to its shapes, by role. */
export function ungroupChartOverlays(xml) {
  const overlays = new Map();
  if (!/name="OPF chart \d+ (?:group|quadrant|comparison|ring)\b/.test(xml)) return {xml: freeFrames(xml), overlays};
  const take = (members, chart) => {
    const shapes = new Map();
    const rest = members.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, shape => {
      const role = roleOf(chart, nameOf(shape));
      if (!role) return shape;
      shapes.set(role, {
        box: BOX.exec(shape)?.slice(1).map(Number), text: [...shape.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(match => unescape(match[1])).join('').trim(),
        said: unescape(shape.match(/<p:cNvPr\b[^>]*\bdescr="([^"]*)"/)?.[1] ?? ''), points: [...shape.matchAll(/<a:pt x="(-?\d+)" y="(-?\d+)"\s*\/>/g)].map(match => [Number(match[1]), Number(match[2])]),
        turned: /<a:xfrm\b[^>]*\bflipH="1"/.test(shape),
      });
      return '';
    });
    if (!shapes.size) return members;
    const frame = [...rest.matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)].map(match => match[0]).find(part => nameOf(part) === chart) ?? rest;
    overlays.set(chart, {shapes, frame: BOX.exec(frame.match(/<p:xfrm>[\s\S]*?<\/p:xfrm>/)?.[0] ?? '')?.slice(1).map(Number)});
    return rest;
  };
  let loose = freeFrames(ungroupObjects(joinLabels(xml), /^OPF chart \d+ group$/, (members, group) => take(members, group.slice(0, -' group'.length))));
  // opf#250: the overlays of a chart that arrives in parts are on the slide itself, beside its frame.
  for (const part of loose.match(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g) ?? []) if (/^OPF chart \d+$/.test(nameOf(part)) && !overlays.has(nameOf(part))) loose = take(loose, nameOf(part));
  return {xml: loose, overlays};
}

const number = (xml, tag) => { const value = Number(xml?.match(new RegExp(`<c:${tag} val="([^"]*)"`))?.[1] ?? NaN); return Number.isFinite(value) ? value : undefined; };
// The plot of a chart part in the slide's units, or undefined where PowerPoint chooses it.
function plotOf(xml, frame) {
  const layout = xml.match(/<c:plotArea>\s*<c:layout>([\s\S]*?)<\/c:layout>/)?.[1];
  const [x, y, w, h] = ['x', 'y', 'w', 'h'].map(tag => number(layout, tag));
  return !frame || h === undefined || w === undefined || x === undefined || y === undefined ? undefined : {x: frame[0] + x * frame[2], y: frame[1] + y * frame[3], width: w * frame[2], height: h * frame[3]};
}

// Where a line stands on its axis, to a five-hundredth of it; undefined at the middle, which is where a line stands that says nothing.
function readLine(shape, plot, axis, upright, stated) {
  const {min, max} = axis, span = max - min;
  if (!shape?.box || !plot || !(span > 0)) return stated;
  const [x, y, cx, cy] = shape.box, share = upright ? (x + cx / 2 - plot.x) / plot.width : 1 - (y + cy / 2 - plot.y) / plot.height, value = axis.log ? min * (max / min) ** share : min + share * span, near = other => axis.log ? other > 0 && Math.abs(Math.log(value / other)) <= Math.log(max / min) * 0.003 : Math.abs(value - other) <= span * 0.003;
  const middle = axis.log ? Math.sqrt(min * max) : (min + max) / 2;
  if (near(stated ?? middle)) return stated;
  if (near(middle)) return undefined;
  const step = 10 ** Math.floor(Math.log10(span / 200));
  return Number((Math.round(value / step) * step).toPrecision(12));
}

function readQuadrants(shapes, plot, xml, stated) {
  if (!shapes.has('quadrant x') && !shapes.has('quadrant y')) return undefined;
  const axes = [...xml.matchAll(/<c:valAx>[\s\S]*?<\/c:valAx>/g)].map(match => match[0]), axis = side => { const part = axes.find(entry => side.test(entry)); return {min: number(part, 'min'), max: number(part, 'max'), log: /<c:logBase\b/.test(part ?? '')}; };
  const x = readLine(shapes.get('quadrant x'), plot, axis(/<c:axPos val="[bt]"/), true, stated?.x), y = readLine(shapes.get('quadrant y'), plot, axis(/<c:axPos val="[lr]"/), false, stated?.y);
  const shown = [1, 2, 3, 4].map(index => shapes.get(`quadrant name ${index}`)?.text ?? ''), before = [0, 1, 2, 3].map(index => stated?.names?.[index]?.trim() ?? '');
  const names = shown.every((name, index) => name === before[index]) ? stated?.names : shown.some(Boolean) ? shown : undefined;
  return {...(x === undefined ? {} : {x}), ...(y === undefined ? {} : {y}), ...(names === undefined ? {} : {names})};
}

const plain = text => text.replace(/[^\d%+-]/g, '');
function readComparisons(shapes, plot, chart, stated) {
  const data = resolveChartData(chart);
  if (!data.ok || !CHART_COMPARISON_TYPES.has(chart.type)) return [];
  const rows = data.rows.map(row => String(row[0] ?? '')), columns = data.columns.slice(1).map(String);
  return [...shapes].flatMap(([role, shape]) => {
    const index = Number(/^comparison (\d+) bracket$/.exec(role)?.[1]);
    if (!index) return [];
    // What the bracket says names its categories and its series exactly; one whose categories were renamed says where it stands.
    let found, original;
    for (const series of [undefined, ...columns]) for (const from of rows) {
      const start = `Change${series === undefined ? '' : ` in ${series}`} from ${from} to `;
      if (!shape.said.startsWith(start)) continue;
      const rest = shape.said.slice(start.length), to = rows.find(name => name !== from && rest.startsWith(`${name}: `));
      if (to !== undefined) { found = {from, to, ...(series === undefined ? {} : {series})}; original = rest.slice(to.length + 2); }
    }
    if (!found) {
      const [first, last] = [shape.points[0], shape.points.at(-1)], reach = Math.max(1, ...shape.points.map(([x]) => x));
      if (!plot || !shape.box || !first || !last) return [];
      const at = ([x]) => rows[Math.min(rows.length - 1, Math.max(0, Math.floor((shape.box[0] + (shape.turned ? 1 - x / reach : x / reach) * shape.box[2] - plot.x) / plot.width * rows.length)))];
      found = {from: at(first), to: at(last)};
      if (found.from === found.to) return [];
    }
    const text = shapes.get(`comparison ${index} label`)?.text ?? '', entry = stated?.[index - 1];
    if (entry && entry.from === found.from && entry.to === found.to && entry.series === found.series) return [{index, entry: text === '' || text === original ? entry : {...entry, label: text}}];
    const computed = as => chartComparisons({...chart, comparisons: [{...found, as}]}, data)[0]?.text ?? '';
    const own = text === '' || plain(text) === plain(computed('percentage')) ? {} : plain(text) === plain(computed('difference')) ? {as: 'difference'} : {label: text};
    return [{index, entry: {...found, ...own}}];
  }).sort((a, b) => a.index - b.index).map(({entry}) => entry);
}

/** The `quadrants` and `comparisons` an imported chart shows: `overlay` from ungroupChartOverlays, `xml` its chart part, `stated` the recorded options. */
export function readChartOverlays(overlay, xml, chart, stated = {}) {
  if (!overlay?.shapes.size) return {};
  const plot = plotOf(xml, overlay.frame), quadrants = /^(?:scatter|bubble)/.test(chart.type) ? readQuadrants(overlay.shapes, plot, xml, stated.quadrants) : undefined;
  const comparisons = readComparisons(overlay.shapes, plot, chart, stated.comparisons);
  // The labels beside the rings are names alone where the values are off.
  if (chart.type === 'radial-bar' && stated.dataLabels === undefined) {
    const data = resolveChartData(chart), labels = [...overlay.shapes].flatMap(([role, shape]) => role.startsWith('ring ') ? [[Number(role.split(' ')[1]) - 1, shape.text]] : []);
    if (data.ok && labels.length && labels.every(([row, label]) => data.rows[row]?.[1] == null || label === String(data.rows[row][0] ?? '').trim())) return {dataLabels: 'none'};
  }
  return {...(quadrants ? {quadrants} : {}), ...(comparisons.length ? {comparisons} : {})};
}
