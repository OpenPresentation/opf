// Edit a diagram by its boxes and links: rename, add, remove and connect them, with the change written back to the Mermaid, DOT or PlantUML
// text the deck holds. The text stays the author's: only the words an edit is about change, and comments, styling, order and spacing stay.
//
// Two halves keep this honest. The readers in diagram-text.js find where the text names each box and link. Core's own `diagramParts` says
// what the diagram draws. An edit is refused unless both agree on the diagram before it, and unless the edited text draws exactly the
// parts that were asked for, so a construct the readers do not know can stop an edit but never damage a diagram.
import { diagramParts, diagramPayload } from "@openpresentation/opf/composition";
import { OPFEditorError } from "./index.js";
import { readDiagramText } from "./diagram-text.js";

const refuse = (code, message) => { throw new OPFEditorError(code, message); };
const asText = () => refuse("diagram-text-only", "This diagram uses something that can only be changed in its text.");
const sorted = (rows) => rows.map((row) => JSON.stringify(row)).sort();
const squash = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

/** Parts with every id replaced by the name the source uses, which an edit keeps while drawn ids may be numbered again. */
function named(parts) {
  const names = new Map([...parts.nodes, ...parts.groups].map((part) => [part.id, part.name]));
  return {
    nodes: parts.nodes.map((node) => [node.name, squash(node.label)]),
    groups: parts.groups.map((group) => [group.name, squash(group.label)]),
    links: parts.links.map((link) => [names.get(link.from) ?? link.from, names.get(link.to) ?? link.to, squash(link.label)]),
  };
}
const same = (left, right) => ["nodes", "groups", "links"].every((key) => { const a = sorted(left[key]), b = sorted(right[key]); return a.length === b.length && a.every((row, index) => row === b[index]); });

/** The diagram read both ways, or undefined when it can only be edited as text. */
function open(value) {
  const payload = diagramPayload(value), parts = payload && diagramParts(value);
  if (!parts) return undefined;
  const text = readDiagramText(payload.source, payload.syntax, parts.written);
  if (!text) return undefined;
  const drawn = named(parts), known = new Set([...drawn.nodes, ...drawn.groups].map(([name]) => name));
  if (drawn.nodes.some(([name]) => !text.has(name)) || text.names().some((name) => !known.has(name))) return undefined;
  // Pair each drawn link with the one in the text that joins the same boxes, in order. A drawn link can run against the text (`A <- B`).
  const free = text.links.map((link, index) => ({ ...link, index })), places = new Map();
  for (const against of [false, true]) drawn.links.forEach(([from, to], index) => {
    if (places.has(parts.links[index].id)) return;
    const at = free.findIndex((link) => against ? link.from === to && link.to === from : link.from === from && link.to === to);
    if (at >= 0) places.set(parts.links[index].id, free.splice(at, 1)[0].index);
  });
  if (free.length || places.size !== parts.links.length) return undefined;
  return { payload, parts, text, drawn, places };
}

const opened = (value) => open(value) ?? asText();
const nodeOf = (diagram, id) => diagram.parts.nodes.find((node) => node.id === id) ?? refuse("diagram-part-missing", "That box is no longer in the diagram.");
const linkOf = (diagram, id) => {
  const index = diagram.parts.links.findIndex((link) => link.id === id);
  if (index < 0) refuse("diagram-part-missing", "That link is no longer in the diagram.");
  return { index, link: diagram.parts.links[index], place: diagram.places.get(id) };
};

const cleanLabel = (label) => String(label ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").split("\n").map((line) => line.trim()).join("\n").trim();
const boxLabel = (label) => cleanLabel(label) || refuse("diagram-label-empty", "A box needs some text.");

/** The diagram value with its new source, in the form it had (a string stays a string). */
function rebuilt(value, source, highlight) {
  if (typeof value === "string") return source;
  const next = { ...value, source };
  if (highlight === null) delete next.highlight;
  else if (highlight) next.highlight = highlight;
  return next;
}

/** `highlight` after an edit: `node(name)` and `link(from, to)` give the new name or ends of an entry, or null to drop it. */
function editHighlight(value, node, link) {
  const highlight = typeof value === "object" ? value.highlight : undefined;
  if (!highlight || typeof highlight !== "object") return undefined;
  const next = { ...highlight };
  if (Array.isArray(highlight.nodes)) next.nodes = highlight.nodes.map((name) => typeof name === "string" ? node(name) : name).filter((name) => name !== null);
  if (Array.isArray(highlight.links)) next.links = highlight.links.map((entry) => {
    const at = typeof entry === "string" ? entry.indexOf("->") : -1;
    const ends = typeof entry === "string" ? at > 0 && { from: entry.slice(0, at).trim(), to: entry.slice(at + 2).trim() } : entry;
    if (!ends || typeof ends.from !== "string" || typeof ends.to !== "string") return entry;
    const changed = link(ends.from, ends.to);
    if (!changed) return null;
    if (changed.from === ends.from && changed.to === ends.to) return entry;
    return typeof entry === "string" ? `${changed.from}->${changed.to}` : { ...entry, ...changed };
  }).filter((entry) => entry !== null);
  for (const key of ["nodes", "links"]) if (Array.isArray(next[key]) && !next[key].length) delete next[key];
  return next.nodes || next.links ? next : null;
}

/** The boxes left when only `links` remain: a start or end mark of a state diagram is drawn by its links alone. */
const without = (diagram, links, name) => {
  const marks = new Set(diagram.parts.type === "state" ? diagram.parts.nodes.filter((node) => !node.label).map((node) => node.name) : []);
  return diagram.drawn.nodes.filter(([other]) => other !== name && (!marks.has(other) || links.some(([from, to]) => from === other || to === other)));
};

/** Check the edited text draws `expected`, and give the new value. */
function finish(value, source, expected, highlight) {
  const next = rebuilt(value, source, highlight), parts = diagramParts(next);
  if (!parts || !same(named(parts), expected)) asText();
  return { value: next, parts };
}

/** The boxes and links of a diagram that can be edited one by one, or undefined for a diagram that can only be edited as text. */
export function editableDiagram(value) {
  const diagram = open(value);
  return diagram && { type: diagram.parts.type, nodes: diagram.parts.nodes, groups: diagram.parts.groups, links: diagram.parts.links };
}

/** Give a box (by its drawn id) new text. */
export function renameDiagramNode(value, id, label) {
  const diagram = opened(value), node = nodeOf(diagram, id), text = diagram.text.clean(boxLabel(label));
  if (diagram.parts.type === "state" && !node.label) refuse("diagram-label-fixed", "The start and end marks of a state diagram have no text.");
  if (text === node.label) return value;
  const { source, name } = diagram.text.renameNode(node.name, text);
  const renamed = (other) => other === node.name ? name : other;
  const expected = {
    ...diagram.drawn,
    nodes: diagram.drawn.nodes.map(([other, was]) => other === node.name ? [name, squash(text)] : [other, was]),
    links: diagram.drawn.links.map(([from, to, was]) => [renamed(from), renamed(to), was]),
  };
  // A highlight names a box by its name or its text; the first survives, the second follows the new text.
  const byName = new Set(diagram.drawn.nodes.map(([other]) => other)), alone = diagram.drawn.nodes.filter(([, was]) => was === squash(node.label)).length === 1;
  const follow = (entry) => byName.has(entry.trim()) ? renamed(entry.trim()) : alone && squash(entry) === squash(node.label) ? squash(text) : entry;
  return finish(value, source, expected, editHighlight(value, follow, (from, to) => ({ from: follow(from), to: follow(to) }))).value;
}

/** Give a link new text; empty text takes its label away. */
export function renameDiagramLink(value, id, label) {
  const diagram = opened(value), { index, link, place } = linkOf(diagram, id), text = diagram.text.cleanLink(squash(label));
  if (text === squash(link.label)) return value;
  const source = diagram.text.renameLink(place, text);
  return finish(value, source, { ...diagram.drawn, links: diagram.drawn.links.map((row, at) => at === index ? [row[0], row[1], text] : row) }).value;
}

/** Add a box; `from` links it from another box. Returns the new value and the new box's drawn id. */
export function addDiagramNode(value, { label = "New step", from } = {}) {
  const diagram = opened(value), text = diagram.text.clean(boxLabel(label)), source = from === undefined ? undefined : nodeOf(diagram, from);
  // Boxes of a component or use case diagram are named by their text, so a second "New step" needs a text of its own.
  const taken = new Set([...diagram.drawn.nodes, ...diagram.drawn.groups].map(([name]) => name));
  let own = text;
  if (diagram.text.namedByLabel) for (let count = 2; taken.has(own); count++) own = `${text} ${count}`;
  const added = diagram.text.addNode(own, source?.name, taken);
  const expected = { ...diagram.drawn, nodes: [...diagram.drawn.nodes, [added.name, squash(own)]], links: source ? [...diagram.drawn.links, [source.name, added.name, ""]] : diagram.drawn.links };
  const done = finish(value, added.source, expected);
  return { value: done.value, id: done.parts.nodes.find((node) => node.name === added.name).id };
}

/** Link two boxes. Returns the new value and the new link's drawn id. */
export function connectDiagramNodes(value, from, to) {
  const diagram = opened(value), start = nodeOf(diagram, from), end = nodeOf(diagram, to);
  const done = finish(value, diagram.text.connect(start.name, end.name), { ...diagram.drawn, links: [...diagram.drawn.links, [start.name, end.name, ""]] });
  const before = new Set(diagram.parts.links.map((link) => link.id));
  const joined = done.parts.links.filter((link) => link.from === done.parts.nodes.find((node) => node.name === start.name)?.id && link.to === done.parts.nodes.find((node) => node.name === end.name)?.id);
  return { value: done.value, id: (joined.find((link) => !before.has(link.id)) ?? joined.at(-1)).id };
}

/** Take a box out, with every link to it. */
export function removeDiagramNode(value, id) {
  const diagram = opened(value), node = nodeOf(diagram, id);
  if (diagram.parts.nodes.length === 1) refuse("diagram-last-node", "A diagram needs at least one box. Delete the diagram instead.");
  const links = diagram.drawn.links.filter(([from, to]) => from !== node.name && to !== node.name), expected = { ...diagram.drawn, nodes: without(diagram, links, node.name), links };
  const alone = diagram.drawn.nodes.filter(([, label]) => label === squash(node.label)).length === 1;
  const gone = (entry) => entry.trim() === node.name || alone && squash(entry) === squash(node.label);
  return finish(value, diagram.text.removeNode(node.name), expected, editHighlight(value, (entry) => gone(entry) ? null : entry, (from, to) => gone(from) || gone(to) ? null : { from, to })).value;
}

/** Take a link out. The boxes it joined stay. */
export function removeDiagramLink(value, id) {
  const diagram = opened(value), { index, link, place } = linkOf(diagram, id), [from, to] = diagram.drawn.links[index];
  const links = diagram.drawn.links.filter((_, at) => at !== index), still = links.some((row) => row[0] === from && row[1] === to);
  const labelOf = (end) => squash(diagram.parts.nodes.find((node) => node.id === end)?.label);
  const names = (entry, name, end) => entry.trim() === name || squash(entry) === labelOf(end);
  const highlight = still ? undefined : editHighlight(value, (entry) => entry, (start, end) => names(start, from, link.from) && names(end, to, link.to) ? null : { from: start, to: end });
  return finish(value, diagram.text.removeLink(place), { ...diagram.drawn, nodes: without(diagram, links), links }, highlight).value;
}
