// The overlay entries of one `group` (opf#1954) as one native group (p:grpSp), so they move together in PowerPoint and stay editable one by one.
//
// Core hands the members of a group over next to each other (per layer), so in the finished slide part they are a run of shapes, pictures,
// connectors and shape-and-icon groups. The group carries the name the deck gives it, and its transform is the identity (chOff and chExt
// equal off and ext): every member keeps its box, its name and its id, and a connector stays glued. Decoration is written ungrouped,
// since the export moves it to the slide master shape by shape.
import {connectorName} from './connectors.js';

const escape = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[char]));
const layerOf = entry => entry.kind === 'shape' && entry.layer === 'back' ? 'back' : 'front';

/** The groups of one layer of a slide's overlay (core geometry.overlayShapes) as `{ name, members }`, the members by their native names. */
export function overlayGroupMembers(entries, layer) {
  const groups = new Map();
  for (const entry of entries) {
    if (entry.group === undefined || layerOf(entry) !== layer || /\.design\.decoration\./.test(entry.path)) continue;
    groups.set(entry.group, [...groups.get(entry.group) ?? [], entry.kind === 'shape' ? `OPF shape ${entry.path}` : connectorName(entry.path)]);
  }
  return [...groups].map(([name, members]) => ({name, members}));
}

// The top elements of a slide's shape tree: `{ start, end, xml }` of each.
function topElements(xml) {
  const from = xml.indexOf('</p:grpSpPr>') >= 0 ? xml.indexOf('</p:grpSpPr>') + '</p:grpSpPr>'.length : xml.indexOf('<p:grpSpPr/>') + '<p:grpSpPr/>'.length;
  const tags = /<(\/?)(p:(?:sp|pic|cxnSp|grpSp|graphicFrame|contentPart)|mc:AlternateContent)(?=[\s>/])[^>]*?(\/?)>/g, out = [];
  tags.lastIndex = from;
  let depth = 0, start = 0;
  for (let match = tags.exec(xml); match; match = tags.exec(xml)) {
    if (match[3]) continue;
    if (match[1]) { if (--depth === 0) out.push({start, end: tags.lastIndex, xml: xml.slice(start, tags.lastIndex)}); }
    else if (depth++ === 0) start = match.index;
  }
  return out;
}

// The box an element takes on the slide, in EMU: its own frame turned about its center.
function extentOf(xml) {
  const match = /<a:xfrm\b([^>]*)><a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(xml);
  if (!match) return undefined;
  const [x, y, cx, cy] = match.slice(2).map(Number), angle = Number(/\brot="(-?\d+)"/.exec(match[1])?.[1] ?? 0) / 60000 * Math.PI / 180;
  const w = Math.abs(cx * Math.cos(angle)) + Math.abs(cy * Math.sin(angle)), h = Math.abs(cx * Math.sin(angle)) + Math.abs(cy * Math.cos(angle));
  return [x + (cx - w) / 2, y + (cy - h) / 2, x + (cx + w) / 2, y + (cy + h) / 2].map(Math.round);
}

/** Put every group of `groups` (overlayGroupMembers) whose members this slide part holds into one p:grpSp. */
export function groupOverlays(xml, groups) {
  for (const {name, members} of groups ?? []) {
    const names = members.map(member => `name="${escape(member)}"`);
    if (!names.some(own => xml.includes(own))) continue;
    const elements = topElements(xml), own = elements.map((element, index) => names.some(member => element.xml.includes(member)) ? index : -1).filter(index => index >= 0);
    if (own.length < 2) continue;
    const run = elements.slice(own[0], own.at(-1) + 1), boxes = run.map(element => extentOf(element.xml)).filter(Boolean);
    const x = Math.min(...boxes.map(box => box[0])), y = Math.min(...boxes.map(box => box[1])), cx = Math.max(...boxes.map(box => box[2])) - x, cy = Math.max(...boxes.map(box => box[3])) - y;
    const id = Math.max(0, ...[...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => Number(match[1]))) + 1;
    const group = `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${escape(name)}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/><a:chOff x="${x}" y="${y}"/><a:chExt cx="${cx}" cy="${cy}"/></a:xfrm></p:grpSpPr>${run.map(element => element.xml).join('')}</p:grpSp>`;
    xml = xml.slice(0, run[0].start) + group + xml.slice(run.at(-1).end);
  }
  return xml;
}
