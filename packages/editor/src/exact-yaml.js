// Write a changed document back into the YAML it was read from (opf#1274). Only the lines of values that changed are written; comments,
// blank lines, key order, quoting and indentation of everything else stay as the author wrote them. New and changed values take the form
// OPF's own writer gives them. The result is always read back: when it is not the document exactly, null is returned and the caller writes
// the whole document instead.
import { isAlias, isCollection, isMap, isPair, isScalar, isSeq, parseDocument, visit } from "yaml";
import { MAX_EXACT_SOURCE_LENGTH } from "./exact-source.js";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isContainer = (value) => value !== null && typeof value === "object";
const isEmpty = (value) => (Array.isArray(value) ? value.length : Object.keys(value).length) === 0;

/** The same data, whatever the order of the keys. */
export function equal(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, index) => equal(item, b[index]));
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]));
}

/** Whether `after` keeps `assets` last where `before` does not: the one order of keys that is an edit (`opf/assets-not-last`). */
export const movesAssetsLast = (before, after) => isObject(before) && isObject(after) && Object.hasOwn(before, "assets") && Object.keys(before).at(-1) !== "assets" && Object.keys(after).at(-1) === "assets";

function read(text) {
  const doc = parseDocument(text, { schema: "core", keepSourceTokens: true, uniqueKeys: true });
  if (doc.errors.length || !isMap(doc.contents)) return null;
  let plain = true;
  visit(doc, {
    Node(_key, node) { if (isAlias(node) || node.anchor) { plain = false; return visit.BREAK; } },
    Pair(_key, pair) { if (!isScalar(pair.key) || typeof pair.key.value !== "string") { plain = false; return visit.BREAK; } },
  });
  return plain ? doc : null;
}

const lineStart = (text, at) => text.lastIndexOf("\n", at - 1) + 1;
const lineEnd = (text, at) => { const end = text.indexOf("\n", at); return end < 0 ? text.length : end; };
const columnOf = (text, at) => at - lineStart(text, at);
const isComment = (line) => /^\s*#/.test(line);

/** Where the text of a value ends: before the trailing comment, the line break of a block scalar and whatever follows a collection. */
function contentEnd(text, node, empty) {
  if (!node || (isScalar(node) && node.range[0] === node.range[1])) return empty;
  if (isCollection(node) && !node.flow) {
    const last = node.items[node.items.length - 1];
    return isPair(last) ? pairEnd(text, last) : contentEnd(text, last, node.range[1]);
  }
  let end = node.range[1];
  while (end > node.range[0] && text[end - 1] === "\n") end--;
  return end;
}
const pairEnd = (text, pair) => contentEnd(text, pair.value, text.indexOf(":", pair.key.range[1]) + 1);

/** The source of a value written on one line, for a place inside `[ ]` or `{ }`. */
function flow(value) {
  if (Array.isArray(value)) return `[${value.map(flow).join(", ")}]`;
  if (isObject(value)) return isEmpty(value) ? "{}" : `{ ${Object.entries(value).map(([key, item]) => `${flowKey(key)}: ${flow(item)}`).join(", ")} }`;
  return JSON.stringify(value);
}
const flowKey = (key) => (/^[A-Za-z][\w-]*$/.test(key) && !/^(?:y|n|yes|no|on|off|true|false|null)$/i.test(key) ? key : JSON.stringify(key));

/** Text copied from one column to another: every line after the first moves by the difference. */
function reindent(text, from, to) {
  return text.split("\n").map((line, index) => {
    if (!index || !line.trim()) return line;
    if (line.slice(0, from).trim()) throw new Error("A line is indented less than its block.");
    return " ".repeat(to) + line.slice(from);
  }).join("\n");
}

function applySplices(text, splices, from, to) {
  let out = "", at = from;
  for (const splice of splices.filter((item) => item.from >= from && item.to <= to).sort((a, b) => a.from - b.from || a.to - b.to)) {
    if (splice.from < at) throw new Error("Overlapping edits.");
    out += text.slice(at, splice.from) + splice.text;
    at = splice.to;
  }
  return out + text.slice(at, to);
}

/**
 * How the entries of the new list or map follow from the old ones: for each new entry its old index, or -1 for a new one.
 * Equal items keep their identity wherever they moved; what is left is paired in order (an edited item), then added or removed.
 */
export function matchItems(before, after) {
  const used = new Set(), from = after.map(() => -1);
  let head = 0;
  while (head < before.length && head < after.length && equal(before[head], after[head])) { from[head] = head; used.add(head); head++; }
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && equal(before[before.length - 1 - tail], after[after.length - 1 - tail])) {
    tail++;
    from[after.length - tail] = before.length - tail;
    used.add(before.length - tail);
  }
  after.forEach((value, index) => {
    if (from[index] >= 0) return;
    const at = before.findIndex((item, old) => !used.has(old) && equal(item, value));
    if (at >= 0) { from[index] = at; used.add(at); }
  });
  // An item with an id is the item with that id, edited; without one, the next one left.
  const idOf = (value) => (isObject(value) && typeof value.id === "string" ? value.id : undefined);
  after.forEach((value, index) => {
    const id = from[index] < 0 ? idOf(value) : undefined;
    if (id === undefined) return;
    const at = before.findIndex((item, old) => !used.has(old) && idOf(item) === id);
    if (at >= 0) { from[index] = at; used.add(at); }
  });
  const rest = before.map((_, old) => old).filter((old) => !used.has(old));
  const open = from.map((old, index) => (old < 0 ? index : -1)).filter((index) => index >= 0);
  const pairs = Math.min(rest.length, open.length);
  for (let index = 0; index < pairs; index++) {
    const a = idOf(before[rest[index]]), b = idOf(after[open[index]]);
    if (a === undefined || b === undefined || a === b) from[open[index]] = rest[index];
  }
  return from;
}

function createWriter(source, canonical, canonicalDoc) {
  const splices = [];
  const splice = (from, to, text) => splices.push({ from, to, text });
  const restOfLine = (at) => source.slice(at, lineEnd(source, at));
  /** The source of a range with the edits made in it so far. */
  const own = (from, to) => applySplices(source, splices, from, to);
  /** One edit in place of those made in the range, which `text` already holds. */
  const replaceRange = (from, to, text) => {
    for (let index = splices.length - 1; index >= 0; index--) if (splices[index].from >= from && splices[index].to <= to) splices.splice(index, 1);
    splice(from, to, text);
  };

  // The canonical spelling of the entry at `path`: a map's `key: value` or a list's item, moved to `column`.
  // A string of several lines is quoted on one line where a comment follows (`after` is the source right behind it) or its last lines are blank.
  function written(path, column, after = "") {
    const last = path[path.length - 1], parent = canonicalDoc.getIn(path.slice(0, -1), true) ?? canonicalDoc.contents;
    const value = canonicalDoc.getIn(path), short = typeof value === "string" && value.includes("\n") && (value.endsWith("\n\n") || isComment(after));
    if (short) return typeof last === "number" ? JSON.stringify(value) : `${canonical.slice(...parent.items.find((item) => item.key.value === last).key.range.slice(0, 2))}: ${JSON.stringify(value)}`;
    if (typeof last === "number") {
      const node = parent.items[last], start = node.range[0];
      const base = isCollection(node) && !node.flow ? columnOf(canonical, start) : columnOf(canonical, start) - 2;
      return reindent(canonical.slice(start, contentEnd(canonical, node, start)), base, isCollection(node) && !node.flow ? column : column - 2);
    }
    const pair = parent.items.find((item) => item.key.value === last), start = pair.key.range[0];
    return reindent(canonical.slice(start, pairEnd(canonical, pair)), columnOf(canonical, start), column);
  }

  /** A changed string, number, boolean or null in the author's style where that can hold it. */
  function scalar(node, value, path, inFlow) {
    const from = node.range[0], to = contentEnd(source, node, node.range[1]);
    if (typeof value !== "string") return splice(from, to, JSON.stringify(value));
    const single = !/[\n\r\t\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value), quoted = JSON.stringify(value);
    if (node.type === "QUOTE_SINGLE" && single) return splice(from, to, `'${value.replaceAll("'", "''")}'`);
    if (node.type === "QUOTE_DOUBLE") return splice(from, to, quoted);
    const model = canonicalDoc.getIn(path, true);
    const text = canonical.slice(model.range[0], contentEnd(canonical, model, model.range[1]));
    if (inFlow) return splice(from, to, model.type === "PLAIN" && !/[,[\]{}]/.test(text) ? text : quoted);
    if (!text.includes("\n")) return splice(from, to, text);
    // Several lines: a block under the line that holds the key or the dash, unless a comment follows or the block cannot end the way the text does.
    if (/^\s|\n\n$/.test(value) || isComment(restOfLine(to))) return splice(from, to, quoted);
    const keyLine = (body, at) => { const line = body.slice(lineStart(body, at), at); return /^(?:\s*- )*\s*/.exec(line)[0].length; };
    const dash = typeof path[path.length - 1] === "number" ? 2 : 0;
    return splice(from, to, reindent(text, keyLine(canonical, model.range[0]) - dash, keyLine(source, from) - dash));
  }

  /** The entries of a block list or map as pieces of the source, each with the comment lines right above it and below it that are its own. */
  function piecesOf(node, root) {
    const starts = isSeq(node)
      ? node.srcToken.items.filter((item) => item.start.some((token) => token.type === "seq-item-ind")).map((item) => item.start.find((token) => token.type === "seq-item-ind").offset)
      : node.items.map((pair) => pair.key.range[0]);
    if (starts.length !== node.items.length) throw new Error("The entries cannot be told apart.");
    const column = columnOf(source, starts[0]);
    const pieces = node.items.map((item, index) => {
      let start = starts[index], end = lineEnd(source, isPair(item) ? pairEnd(source, item) : contentEnd(source, item, starts[index] + 1));
      const first = lineStart(source, start);
      if (!source.slice(first, start).trim() && !(root && index === 0)) {
        // Comment lines at the same indent, with no blank line between, are about this entry.
        for (let at = first; at > 0;) {
          const above = lineStart(source, at - 1), line = source.slice(above, at - 1);
          if (!isComment(line) || line.search(/\S/) !== column) break;
          start = above + column;
          at = above;
        }
      }
      // Comment lines indented deeper than the entry are inside it.
      while (end < source.length) {
        const line = source.slice(end + 1, lineEnd(source, end + 1));
        if (!isComment(line) || line.search(/\S/) <= column) break;
        end += line.length + 1;
      }
      return { start, end };
    });
    pieces.forEach((piece, index) => { if (index && piece.start <= pieces[index - 1].end) throw new Error("Entries share a line."); });
    return { pieces, column };
  }

  /** Write a block list or map again from the pieces that stay and the entries that are new. */
  function rebuild(node, from, pathOf, root) {
    const { pieces, column } = piecesOf(node, root);
    const gaps = pieces.slice(1).map((piece, index) => source.slice(pieces[index].end, piece.start));
    const gapText = `${gaps.length && gaps.every((gap) => /\n[ \t]*\n/.test(gap)) ? "\n" : ""}\n${" ".repeat(column)}`;
    const same = from.length === pieces.length && !from.includes(-1);
    let out = "";
    from.forEach((old, index) => {
      if (index) {
        const previous = from[index - 1];
        let gap = gapText;
        if (same) gap = gaps[index - 1];
        else if (old > 0 && previous < old) {
          // The comments that stand on their own between two entries stay, also when an entry beside them goes.
          const between = gaps.slice(Math.max(previous, 0), old);
          gap = previous === old - 1 ? gaps[previous] : between.findLast((text) => text.includes("#")) ?? gapText;
          if (previous === -1) gap = gaps[old - 1];
        }
        out += gap;
      }
      const path = pathOf(index);
      if (old >= 0) out += own(pieces[old].start, pieces[old].end);
      else out += isSeq(node) ? `- ${written(path, column + 2)}` : written(path, column);
    });
    const start = pieces[0].start, end = pieces[pieces.length - 1].end;
    replaceRange(start, end, out);
  }

  /** Write a one-line list or map again from the text of its entries. */
  function reflow(node, entries) {
    const from = node.range[0], to = contentEnd(source, node), pad = /^[[{]\s/.test(source.slice(from, to)) ? " " : "";
    replaceRange(from, to, `${source[from]}${pad}${entries.join(", ")}${pad}${source[to - 1]}`);
  }

  /** Change `node`, which holds `before`, so that it holds `after`. `replace` writes the whole entry anew where the value cannot be changed in place. */
  function edit(node, before, after, path, inFlow, replace) {
    const assetsMove = !path.length && movesAssetsLast(before, after);
    if (equal(before, after) && !assetsMove) return;
    if (!isContainer(before) && !isContainer(after)) {
      if (!isScalar(node) || node.range[0] === node.range[1]) return replace();
      return scalar(node, after, path, inFlow);
    }
    const list = Array.isArray(before) && Array.isArray(after), map = isObject(before) && isObject(after);
    if ((!list && !map) || isEmpty(before) || isEmpty(after)) return replace();
    const flowing = inFlow || Boolean(node.flow);
    if (list) {
      const from = matchItems(before, after), stays = from.length === before.length && from.every((old, index) => old === index);
      from.forEach((old, index) => {
        if (old < 0) return;
        const item = node.items[old], itemPath = [...path, index];
        edit(item, before[old], after[index], itemPath, flowing, () => {
          if (item.range[0] === item.range[1]) throw new Error("An empty item has no place to write to.");
          splice(item.range[0], contentEnd(source, item), flowing ? flow(after[index]) : written(itemPath, columnOf(source, item.range[0]), restOfLine(contentEnd(source, item))));
        });
      });
      if (!stays && flowing) reflow(node, from.map((old, index) => (old < 0 ? flow(after[index]) : own(node.items[old].range[0], contentEnd(source, node.items[old])))));
      else if (!stays) rebuild(node, from, (index) => [...path, index], false);
      return;
    }
    const names = node.items.map((pair) => pair.key.value);
    const kept = names.filter((name) => Object.hasOwn(after, name)), added = Object.keys(after).filter((name) => !Object.hasOwn(before, name));
    const stays = kept.length === names.length && !added.length && !assetsMove;
    for (const name of kept) {
      const pair = node.items[names.indexOf(name)], pairPath = [...path, name];
      edit(pair.value, before[name], after[name], pairPath, flowing, () => {
        if (flowing) {
          if (!pair.value || pair.value.range[0] === pair.value.range[1]) throw new Error("An empty value has no place to write to.");
          return splice(pair.value.range[0], contentEnd(source, pair.value), flow(after[name]));
        }
        splice(pair.key.range[0], pairEnd(source, pair), written(pairPath, columnOf(source, pair.key.range[0]), restOfLine(pairEnd(source, pair)) || restOfLine(source.indexOf(":", pair.key.range[1]) + 1)));
      });
    }
    if (stays) return;
    if (flowing) {
      const old = kept.map((name) => { const pair = node.items[names.indexOf(name)]; return own(pair.key.range[0], pairEnd(source, pair)); });
      return reflow(node, [...old, ...added.map((name) => `${flowKey(name)}: ${flow(after[name])}`)]);
    }
    // A new key goes after the key OPF writes before it.
    const canonicalNames = canonicalDoc.getIn(path, true)?.items.map((pair) => pair.key.value) ?? canonicalDoc.contents.items.map((pair) => pair.key.value);
    const order = [...kept];
    canonicalNames.forEach((name, index) => {
      if (Object.hasOwn(before, name)) return;
      const previous = canonicalNames.slice(0, index).findLast((other) => order.includes(other));
      order.splice(previous === undefined ? 0 : order.indexOf(previous) + 1, 0, name);
    });
    if (assetsMove) order.push(...order.splice(order.indexOf("assets"), 1));
    rebuild(node, order.map((name) => names.indexOf(name)), (index) => [...path, order[index]], !path.length);
  }
  return { edit, splices };
}

/**
 * `source` (YAML text) with `document` in it, or null when that cannot be done in place (the source does not parse, uses anchors, or an
 * edit does not read back exactly). `canonical` is the YAML OPF writes for `document` (`toYaml`).
 */
export function updateYamlSource(source, document, canonical) {
  if (source.length > MAX_EXACT_SOURCE_LENGTH) return null;
  const crlf = source.includes("\r\n"), text = crlf ? source.replaceAll("\r\n", "\n") : source;
  if (text.includes("\r") || text.startsWith("\ufeff")) return null;
  try {
    const doc = read(text), canonicalDoc = doc && read(canonical);
    if (!doc || !canonicalDoc) return null;
    const before = doc.toJS(), after = JSON.parse(JSON.stringify(document));
    if (equal(before, after) && !movesAssetsLast(before, after)) return source;
    const writer = createWriter(text, canonical, canonicalDoc);
    writer.edit(doc.contents, before, after, [], false, () => { throw new Error("The document has another root."); });
    const result = applySplices(text, writer.splices, 0, text.length), back = read(result);
    if (!back || !equal(back.toJS(), after)) return null;
    return crlf ? result.replaceAll("\n", "\r\n") : result;
  } catch { return null; }
}

/**
 * The YAML (or Markdown) texts of a document's earlier states, so Undo and Redo bring the exact text back. A remembered text is given out only while
 * the text shown is the newest one noted: a text the pane does not know may hold changes the older texts miss.
 */
export function createTextMemory(limit = 64, maxLength = 8_000_000) {
  const texts = new Map();
  let last = null, length = 0;
  const forget = (key) => { length -= texts.get(key)?.length ?? 0; texts.delete(key); };
  return {
    /** The newest text noted, or null. */
    get text() { return last ? last.text : null; },
    /** `text` is what is shown for `document` now. New text for the same document (a comment was written) makes the older texts out of date. */
    note(document, text) {
      if (last?.text === text) return;
      const key = JSON.stringify(document);
      if (last?.key === key) { texts.clear(); length = 0; }
      last = { key, text };
      forget(key);
      if (text.length > MAX_EXACT_SOURCE_LENGTH) return;
      texts.set(key, text);
      length += text.length;
      while (texts.size > 1 && (texts.size > limit || length > maxLength)) forget(texts.keys().next().value);
    },
    /** The text `document` had, when `source` is the newest text noted; else undefined. */
    recall(source, document) { return last?.text === source ? texts.get(JSON.stringify(document)) : undefined; },
    reset() { texts.clear(); length = 0; last = null; },
  };
}
