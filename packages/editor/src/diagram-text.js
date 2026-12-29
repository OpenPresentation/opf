// Find the boxes and links of a diagram in its text, and change the text for an edit. One reader for each way of writing a link diagram:
// Mermaid flowcharts and state diagrams, DOT graphs, and PlantUML component, state and use case diagrams.
//
// Every reader gives the same picture of the text: `statements`, each a chain of groups of box mentions joined by links (`A & B --> C`), a
// declaration (`state "Long" as B`) or a line about boxes (`style B fill:#eee`), with the character range of everything in it. The edits
// below work on that picture, so they are the same for every syntax; what a syntax writes differently is in its `rules`.
// The readers only need to be right about what they claim: diagram-edit.js compares them with what core draws before and after each edit.
import { OPFEditorError } from "./index.js";

const textOnly = () => { throw new OPFEditorError("diagram-text-only", "This diagram uses something that can only be changed in its text."); };

/** `source` with each `[start, end, text]` written in. A line break two edits both take goes once, and no new one is left at the end. */
function splice(source, edits) {
  let out = "", at = 0;
  for (const [start, end, text] of [...edits].sort((a, b) => a[0] - b[0] || a[1] - b[1])) { out += source.slice(at, start) + text; at = Math.max(at, end); }
  out += source.slice(at);
  return source.endsWith("\n") ? out : out.replace(/[\r\n]+$/, "");
}

class DiagramText {
  constructor(source, statements, rules) {
    this.source = source;
    this.statements = statements;
    this.rules = rules;
    this.namedByLabel = Boolean(rules.namedByLabel);
    this.newline = source.includes("\r\n") ? "\r\n" : "\n";
    this.links = [];
    for (const statement of statements) statement.links?.forEach((_, k) => {
      for (const a of statement.groups[k].refs) for (const b of statement.groups[k + 1].refs) this.links.push({ ...(statement.back ? { from: b.name, to: a.name } : { from: a.name, to: b.name }), statement, k, a, b });
    });
  }

  refs() { return this.statements.flatMap((statement) => statement.groups ? statement.groups.flatMap((group) => group.refs) : statement.names.map((name) => ({ name, statement, declares: statement.declares }))); }
  names() { return [...new Set(this.statements.flatMap((statement) => statement.groups ? statement.groups.flatMap((group) => group.refs.map((ref) => ref.name)) : statement.declares ? statement.names : []))]; }
  has(name) { return this.names().includes(name); }
  clean(label) { return this.rules.clean?.(label) ?? label; }
  cleanLink(label) { return this.rules.cleanLink?.(label) ?? label; }
  slice(part) { return this.source.slice(part.start, part.end); }

  /** What stands before a statement on its line: its indent, or undefined when another statement does. */
  indent(statement) {
    const lead = this.source.slice(this.source.lastIndexOf("\n", statement.start - 1) + 1, statement.start);
    return /^[ \t]*$/.test(lead) ? lead : undefined;
  }

  /** The edit that puts `pieces` in a statement's place; without pieces the statement goes, and its line when it had one to itself. */
  replace(statement, pieces) {
    const indent = this.indent(statement), { source } = this;
    if (pieces.length) return [statement.start, statement.end, pieces.join(indent === undefined ? "; " : this.newline + indent)];
    const rest = /^[ \t]*;?/.exec(source.slice(statement.end))[0].length, end = statement.end + rest, after = /^[ \t]*(\r?\n|$)/.exec(source.slice(end));
    if (indent === undefined || !after) return [statement.start, end + (/[\s{]$/.test(source.slice(0, statement.start)) ? /^[ \t]*/.exec(source.slice(end))[0].length : 0), ""];
    const start = statement.start - indent.length;
    // The last line goes with the line break before it.
    if (!after[1] && start > 0) return [start - (source[start - 2] === "\r" ? 2 : 1), end + after[0].length, ""];
    return [start, end + after[0].length, ""];
  }

  /** The text of groups `from` to `to` of a chain, without the boxes named in `gone`. */
  run(statement, from, to, gone) {
    const { groups, tail } = statement;
    let out = "";
    for (let at = from; at <= to; at++) {
      const group = groups[at], kept = group.refs.filter((ref) => ref.name !== gone);
      if (at > from) out += this.source.slice(groups[at - 1].end, group.start);
      out += kept.length === group.refs.length ? this.slice(group) : this.rules.group(kept.map((ref) => this.slice(ref)));
    }
    return out + (tail && to > from ? this.source.slice(groups.at(-1).end, tail.end) : "");
  }

  /** The boxes that some statement still names once `changes` ([statement, runs]) are made, before any box is written on its own. */
  kept(changes, gone) {
    const changed = new Set(changes.map(([statement]) => statement)), names = new Set();
    const keep = (ref) => { if (ref.name !== gone) names.add(ref.name); };
    for (const statement of this.statements) if (!changed.has(statement)) { if (statement.groups) statement.groups.forEach((group) => group.refs.forEach(keep)); else if (statement.declares) statement.names.forEach((name) => names.add(name)); }
    for (const [statement, runs] of changes) for (const run of runs) {
      const refs = run.refs ?? statement.groups.slice(run[0], run[1] + 1).flatMap((group) => group.refs);
      refs.filter((ref) => run.refs || run[1] > run[0] || !ref.bare).forEach(keep);
    }
    return names;
  }

  /** `runs` ([from, to] of a chain, or `{ refs, text }` already written) as statements; a box on its own is not written again when it is in `kept`. */
  pieces(statement, runs, kept, gone) {
    return runs.flatMap((run) => {
      if (run.refs) return [run.text];
      if (run[1] > run[0]) return [this.run(statement, run[0], run[1], gone)];
      return statement.groups[run[0]].refs.filter((ref) => ref.name !== gone && !ref.point && !(ref.bare && kept.has(ref.name))).map((ref) => { kept.add(ref.name); return this.rules.alone?.(this.slice(ref)) ?? this.slice(ref); });
    });
  }

  /** The edit that writes a chain as `runs`. */
  rewritten(statement, runs) { return this.replace(statement, this.pieces(statement, runs, this.kept([[statement, runs]]))); }

  /** The links of the group pair `k`, each as a statement of its own: `link` as `text`, or left out. */
  pairs(statement, k, link, text) {
    const between = this.source.slice(statement.groups[k].end, statement.groups[k + 1].start), tail = statement.tail ? this.source.slice(statement.groups.at(-1).end, statement.tail.end) : "";
    return this.links.filter((other) => other.statement === statement && other.k === k && (other !== link || text !== undefined))
      .map((other) => ({ refs: [other.a, other.b], text: other === link ? text : `${this.rules.mention(other.a.name, this)}${between}${this.rules.mention(other.b.name, this)}${tail}` }));
  }

  /** The edit that takes `link` out of its chain, or writes it as `text` in a statement of its own. */
  apart(link, text) {
    const { statement, k } = link;
    return this.rewritten(statement, [[0, k], ...this.pairs(statement, k, link, text), [k + 1, statement.groups.length - 1]]);
  }

  removeLink(index) { return splice(this.source, [this.apart(this.links[index]), ...this.renumbered(new Set([index]))]); }

  removeNode(name) {
    const edits = [], changes = [], gone = new Set(this.links.flatMap((link, index) => link.from === name || link.to === name ? [index] : []));
    for (const statement of this.statements) {
      if (!statement.groups) {
        if (statement.names.includes(name)) edits.push(statement.without ? statement.without(name) ?? this.replace(statement, []) : this.replace(statement, []));
        continue;
      }
      if (!statement.groups.some((group) => group.refs.some((ref) => ref.name === name))) continue;
      const runs = [];
      let from = -1;
      statement.groups.forEach((group, at) => {
        const empty = group.refs.every((ref) => ref.name === name);
        if (!empty && from < 0) from = at;
        if (from >= 0 && (empty || at === statement.groups.length - 1)) { runs.push([from, empty ? at - 1 : at]); from = -1; }
      });
      changes.push([statement, runs]);
    }
    const kept = this.kept(changes, name);
    for (const [statement, runs] of changes) edits.push(this.replace(statement, this.pieces(statement, runs, kept, name)));
    return splice(this.source, [...edits, ...this.renumbered(gone)]);
  }

  /** Lines that count links (Mermaid's linkStyle) after the links in `gone` went. */
  renumbered(gone) {
    if (!gone.size) return [];
    return this.statements.flatMap((statement) => {
      if (!statement.counts) return [];
      const kept = statement.counts.filter((count) => !gone.has(count)).map((count) => count - [...gone].filter((index) => index < count).length);
      return [kept.length ? [statement.countsAt.start, statement.countsAt.end, kept.join(",")] : this.replace(statement, [])];
    });
  }

  /** New statements at the end of the diagram, indented as its last one is. */
  append(lines) {
    const { source, rules } = this, last = this.statements.findLast((statement) => !statement.inner && this.indent(statement) !== undefined), indent = last ? this.indent(last) : "  ";
    const limit = rules.end ?? source.length, end = source.slice(0, limit).trimEnd().length;
    const rest = source.slice(end, limit), text = lines.map((line) => this.newline + indent + line).join("");
    return source.slice(0, end) + text + (rules.end === undefined ? rest : rest.includes("\n") ? rest : this.newline) + source.slice(limit);
  }

  connect(from, to) { return this.append([this.rules.link(this.rules.mention(from, this), this.rules.mention(to, this))]); }

  addNode(label, from, taken) {
    const { rules } = this;
    let name = label;
    if (!rules.namedByLabel) {
      const words = label.normalize("NFKD").replace(/[^A-Za-z0-9 ]/g, "").trim().split(/\s+/).filter(Boolean).slice(0, 3).map((word, at) => at ? word[0].toUpperCase() + word.slice(1) : word.toLowerCase()).join("");
      const base = /^[A-Za-z]/.test(words) && words.length < 25 ? words : "step";
      name = base;
      for (let count = 2; [...taken].some((other) => other.toLowerCase() === name.toLowerCase()) || RESERVED.has(name.toLowerCase()); count++) name = `${base}${count}`;
    }
    return { name, source: this.append(rules.add(name, label, from === undefined ? undefined : rules.mention(from, this))) };
  }

  renameNode(name, label) { return this.rules.rename(this, name, label); }
  renameLink(index, label) { return this.rules.relabel(this, this.links[index], label); }
}

/** Words Mermaid, DOT or PlantUML read as their own. */
const RESERVED = new Set("end graph digraph subgraph flowchart style classdef class click linkstyle direction call href default interpolate acctitle accdescr callback td tb bt rl lr node edge strict state note as root option actor usecase component interface database package title start stop fork join choice".split(" "));

/** A run of statements: `[start, end]` of each line's text, blank lines and `comment` lines left out. */
function linesOf(source, from = 0, to = source.length, comment) {
  const lines = [];
  for (let at = from; at < to;) {
    let stop = source.indexOf("\n", at);
    if (stop < 0 || stop > to) stop = to;
    const text = source.slice(at, stop), start = at + /^\s*/.exec(text)[0].length, end = at + text.trimEnd().length;
    if (end > start && !comment?.test(source.slice(start, end))) lines.push({ start, end });
    at = stop + 1;
  }
  return lines;
}

/** Text for a Mermaid label in double quotes, as core writes one. */
const mermaidText = (text) => text.replace(/[#"<>&\\`]/g, (char) => ({ "#": "#35;", '"': "#quot;", "<": "#lt;", ">": "#gt;", "&": "#amp;", "\\": "#92;", "`": "#96;" })[char]).replace(/\n/g, "<br>");
const mermaidQuoted = (text) => `"${mermaidText(text)}"`;
/** A label as an author would write it: bare when it is plain words and the one before was bare, else quoted. */
const mermaidLabel = (text, before) => (before === undefined || !/^\s*"/.test(before)) && /^[\p{L}\p{N}][\p{L}\p{N} .,'!?+-]*$/u.test(text) && !/\bend\b/i.test(text) ? text : mermaidQuoted(text);

// ---- Mermaid flowcharts.

const FLOW_ID = /(?:[\p{L}\p{N}!"#$%'*+.`?\\_/]|-(?=[^>\-.\s])|=(?!=)(?=\S))+/uy;
const FLOW_SHAPES = [["(((", [")))"]], ["((", ["))"]], ["([", ["])"]], ["(-", ["-)"]], ["(", [")"]], ["[[", ["]]"]], ["[(", [")]"]], ["[|", ["|]"]], ["[/", ["/]", "\\]"]], ["[\\", ["\\]", "/]"]], ["[", ["]"]], ["{{", ["}}"]], ["{", ["}"]], [">", ["]"]]];
const FULL_ARROW = /[<xo]?(?:--+[-xo>]|==+[=xo>]|-\.+-[xo>]?|~~~+)/y;
const OPEN_ARROW = /[<xo]?(?:--|==|-\.)(?=\s*[^\s\-=.>])/y;
const CLOSE_ARROW = { "-": /--+[-xo>]/g, "=": /==+[=xo>]/g, ".": /\.+-[xo>]?/g };

function readFlowchart(source) {
  const front = /^\s*---\r?\n[\s\S]*?\r?\n[ \t]*---[ \t]*(?:\r?\n|$)/.exec(source)?.[0].length ?? 0;
  const statements = [];
  let depth = 0, seenHeader = false;
  const match = (pattern, at) => { pattern.lastIndex = at; return pattern.exec(source); };
  const blanks = (at) => { while (source[at] === " " || source[at] === "\t") at++; return at; };
  /** The end of a text that opened at `at`, closed by one of `closers` outside quotes. */
  const closed = (at, closers) => {
    for (let quoted = false; at < source.length; at++) {
      if (source[at] === '"') quoted = !quoted;
      else if (!quoted) for (const closer of closers) if (source.startsWith(closer, at)) return { at, end: at + closer.length };
    }
    return undefined;
  };
  const reference = (at) => {
    const id = match(FLOW_ID, at);
    if (!id) return undefined;
    const ref = { name: id[0], start: at, idEnd: at + id[0].length, bare: true };
    let end = ref.idEnd;
    if (source.startsWith("@{", end)) {
      const close = closed(end + 2, ["}"]);
      if (!close) return undefined;
      const body = source.slice(end + 2, close.at), label = /(^|[,{\s])label\s*:\s*("[^"]*"|'[^']*'|[^,\n}]+)/.exec(body);
      ref.bare = false;
      ref.data = { start: end + 2, end: close.at, label: label && { start: end + 2 + label.index + label[0].length - label[2].length, end: end + 2 + label.index + label[0].length } };
      end = close.end;
    } else for (const [opener, closers] of FLOW_SHAPES) if (source.startsWith(opener, end)) {
      const close = closed(end + opener.length, closers);
      if (!close) return undefined;
      ref.bare = false;
      ref.label = { start: end + opener.length, end: close.at };
      end = close.end;
      break;
    }
    const css = match(/:::[\w-]+/y, end);
    if (css) { end += css[0].length; ref.bare = false; }
    ref.end = end;
    return ref;
  };
  const group = (at) => {
    const first = reference(at);
    if (!first) return undefined;
    const refs = [first];
    for (;;) {
      const amp = match(/[ \t]*&[ \t]*/y, refs.at(-1).end);
      const next = amp && reference(amp.index + amp[0].length);
      if (!next) return { start: at, end: refs.at(-1).end, refs };
      refs.push(next);
    }
  };
  const arrow = (at) => {
    const own = match(/[A-Za-z][\w-]*@(?=[<xo]?[-=~])/y, at), start = own ? at + own[0].length : at, full = match(FULL_ARROW, start);
    if (full) {
      let end = start + full[0].length;
      const pipe = match(/[ \t]*\|/y, end);
      if (!pipe) return { start: at, end, arrowEnd: end };
      const close = closed(end + pipe[0].length, ["|"]);
      return close && { start: at, end: close.end, arrowEnd: end, label: { start: end + pipe[0].length, end: close.at }, own };
    }
    const open = match(OPEN_ARROW, start);
    if (!open) return undefined;
    const from = start + open[0].length, kind = open[0].at(-1), closing = CLOSE_ARROW[kind];
    const line = source.slice(from, (source.indexOf("\n", from) + 1 || source.length + 1) - 1);
    // An arrow drawn inside quotes is text.
    closing.lastIndex = 0;
    const plain = line.replace(/"[^"]*"/g, (quoted) => " ".repeat(quoted.length)), close = closing.exec(plain);
    if (!close) return undefined;
    const text = line.slice(0, close.index), lead = /^\s*/.exec(text)[0].length;
    return { start: at, end: from + close.index + close[0].length, inline: { open: { start, end: from }, close: { start: from + close.index, end: from + close.index + close[0].length } }, label: { start: from + lead, end: from + text.trimEnd().length } };
  };
  for (let at = front; at < source.length;) {
    at = match(/[\s;]*/y, at).index + match(/[\s;]*/y, at)[0].length;
    if (at >= source.length) break;
    const lineEnd = (source.indexOf("\n", at) + 1 || source.length + 1) - 1, line = source.slice(at, lineEnd);
    const stop = () => { const semi = line.indexOf(";"); return at + (semi < 0 ? line.trimEnd().length : line.slice(0, semi).trimEnd().length); };
    if (/^%%/.test(line)) { at = lineEnd; continue; }
    if (!seenHeader) {
      const header = /^(?:flowchart(?:-elk)?|graph)\b(?:[ \t]+(?:LR|RL|TB|TD|BT))?/.exec(line);
      if (!header) return undefined;
      seenHeader = true;
      at += header[0].length;
      continue;
    }
    if (/^accDescr\s*\{/.test(line)) { at = (source.indexOf("}", at) + 1) || source.length; continue; }
    if (/^acc(?:Title|Descr)\s*:/.test(line)) { at = lineEnd; continue; }
    if (/^subgraph\b/.test(line)) { depth++; at = stop(); continue; }
    if (/^end\b(?!\s*[-=~[({&])/.test(line)) { depth--; at += 3; continue; }
    if (/^(?:direction|classDef|click|href)\b/.test(line)) {
      const click = /^click[ \t]+(\S+)/.exec(line);
      if (click) statements.push({ start: at, end: at + line.trimEnd().length, names: [click[1]] });
      at = lineEnd;
      continue;
    }
    const about = /^(style|class)([ \t]+)([^\s;]+)/.exec(line);
    if (about) {
      const start = at + about[1].length + about[2].length, end = start + about[3].length, names = about[3].split(",");
      statements.push({ start: at, end: stop(), names, without: (name) => { const kept = names.filter((other) => other !== name); return kept.length ? [start, end, kept.join(",")] : undefined; } });
      at = stop();
      continue;
    }
    const styled = /^linkStyle([ \t]+)([\d, ]*\d|default)/.exec(line);
    if (styled) {
      const start = at + 9 + styled[1].length;
      statements.push({ start: at, end: stop(), names: [], ...(styled[2] === "default" ? {} : { counts: styled[2].split(",").map(Number), countsAt: { start, end: start + styled[2].length } }) });
      at = stop();
      continue;
    }
    const first = group(at);
    // Not a box: a line about a link (`e1@{ animate: true }`) or something this reader does not know.
    if (!first) return undefined;
    const statement = { start: at, groups: [first], links: [], inner: depth > 0 };
    for (;;) {
      const link = arrow(blanks(statement.groups.at(-1).end));
      const next = link && group(blanks(link.end));
      if (!next) break;
      statement.links.push(link);
      statement.groups.push(next);
    }
    statement.end = statement.groups.at(-1).end;
    if (!/^[ \t]*(?:;|\r?\n|$)/.test(source.slice(statement.end))) return undefined;
    statements.push(statement);
    at = statement.end;
  }
  if (!seenHeader || depth !== 0) return undefined;
  return new DiagramText(source, statements, FLOWCHART);
}

const FLOWCHART = {
  group: (refs) => refs.join(" & "),
  mention: (name) => name,
  link: (from, to) => `${from} --> ${to}`,
  add: (name, label, from) => [`${from === undefined ? "" : `${from} --> `}${name}[${mermaidLabel(label)}]`],
  rename(text, name, label) {
    const refs = text.refs().filter((ref) => ref.name === name && ref.idEnd), written = refs.filter((ref) => ref.label || ref.data?.label);
    const edits = written.map((ref) => ref.label ? [ref.label.start, ref.label.end, mermaidLabel(label, text.slice(ref.label))] : [ref.data.label.start, ref.data.label.end, mermaidQuoted(label)]);
    if (!edits.length) {
      const data = refs.find((ref) => ref.data), first = refs[0] ?? textOnly();
      edits.push(data ? [data.data.start, data.data.start, ` label: ${mermaidQuoted(label)}${text.slice(data.data).trim() ? "," : " "}`] : [first.idEnd, first.idEnd, `[${mermaidLabel(label)}]`]);
    }
    return { source: splice(text.source, edits), name };
  },
  relabel(text, link, label) {
    const { statement, k } = link, part = statement.links[k];
    const alone = statement.groups[k].refs.length === 1 && statement.groups[k + 1].refs.length === 1;
    let edit;
    if (part.inline) {
      const open = text.slice(part.inline.open), close = text.slice(part.inline.close);
      edit = label ? [part.label.start, part.label.end, mermaidLabel(label, text.slice(part.label))] : [part.inline.open.start, part.inline.close.end, /\.$/.test(open) ? open.slice(0, -1) + close : open.replace(/--$|==$/, "") + close];
    } else edit = part.label ? label ? [part.label.start, part.label.end, mermaidLabel(label, text.slice(part.label))] : [part.arrowEnd, part.end, ""] : [part.arrowEnd, part.arrowEnd, `|${mermaidLabel(label)}|`];
    if (alone) return splice(text.source, [edit]);
    // `A & B -->|x| C` is one label for several links: the link that changes becomes a statement of its own.
    const from = statement.groups[k].end, to = statement.groups[k + 1].start, between = splice(text.source.slice(from, to), [[edit[0] - from, edit[1] - from, edit[2]]]);
    return splice(text.source, [text.apart(link, `${link.a.name}${between}${link.b.name}`)]);
  },
};

// ---- DOT graphs.

function readDot(source) {
  const tokens = [];
  const pattern = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(->|--)|([{}[\]=;,:])|("(?:\\[\s\S]|[^"\\])*"(?:\s*\+\s*"(?:\\[\s\S]|[^"\\])*")*)|(-?(?:\.\d+|\d+(?:\.\d*)?)|[A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*)/uy;
  for (let at = 0; at < source.length;) {
    if (source[at] === "#" && /(^|\n)[ \t]*$/.test(source.slice(0, at))) { at = source.indexOf("\n", at) + 1 || source.length; continue; }
    if (source[at] === "<") {
      let depth = 0, end = at;
      for (; end < source.length; end++) if (source[end] === "<") depth++; else if (source[end] === ">" && --depth === 0) break;
      tokens.push({ kind: "html", start: at, end: end + 1 });
      at = end + 1;
      continue;
    }
    pattern.lastIndex = at;
    const match = pattern.exec(source);
    if (!match) return undefined;
    const end = at + match[0].length;
    if (match[1]) tokens.push({ kind: "edge", start: at, end });
    else if (match[2]) tokens.push({ kind: match[2], start: at, end });
    else if (match[3]) tokens.push({ kind: "id", quoted: true, value: match[3].split(/"\s*\+\s*"/).join("").slice(1, -1).replace(/\\"/g, '"').replace(/\\\r?\n/g, ""), start: at, end });
    else if (match[4]) tokens.push({ kind: "id", value: match[4], start: at, end });
    at = end;
  }
  let at = 0;
  const statements = [], word = (token, value) => token?.kind === "id" && !token.quoted && token.value.toLowerCase() === value;
  if (word(tokens[at], "strict")) at++;
  const directed = word(tokens[at], "digraph");
  if (!directed && !word(tokens[at], "graph")) return undefined;
  at++;
  if (tokens[at]?.kind === "id") at++;
  if (tokens[at++]?.kind !== "{") return undefined;
  let bad = false, close;
  /** Attribute lists from here: the range, and the range of each value by name. */
  const attributes = () => {
    if (tokens[at]?.kind !== "[") return undefined;
    const list = { start: tokens[at].start, values: new Map() };
    while (tokens[at]?.kind === "[") {
      at++;
      while (tokens[at] && tokens[at].kind !== "]") {
        const key = tokens[at++];
        if (key.kind !== "id" && key.kind !== "," && key.kind !== ";") { bad = true; return list; }
        if (tokens[at]?.kind === "=") { at++; list.values.set(String(key.value).toLowerCase(), tokens[at++]); }
      }
      if (!tokens[at]) { bad = true; return list; }
      list.last = tokens[at].start;
      list.end = tokens[at++].end;
    }
    return list;
  };
  const reference = () => {
    const token = tokens[at++], ref = { name: token.value, start: token.start, end: token.end, bare: true };
    while (tokens[at]?.kind === ":") { at += 2; ref.end = tokens[at - 1]?.end ?? ref.end; }
    return ref;
  };
  /** One end of an edge: a box, or `{a b}` when it holds plain boxes only. */
  const group = () => {
    const token = tokens[at];
    if (token?.kind === "id") { const ref = reference(); return { start: ref.start, end: ref.end, refs: [ref] }; }
    if (token?.kind !== "{") return undefined;
    at++;
    const refs = [];
    while (tokens[at] && tokens[at].kind !== "}") {
      if (tokens[at].kind === ";" || tokens[at].kind === ",") { at++; continue; }
      if (tokens[at].kind !== "id" || ["=", "[", "edge"].includes(tokens[at + 1]?.kind) || word(tokens[at], "subgraph")) return undefined;
      refs.push(reference());
    }
    if (!tokens[at]) return undefined;
    return { start: token.start, end: tokens[at++].end, refs };
  };
  const block = (depth) => {
    while (tokens[at] && !bad) {
      const token = tokens[at];
      if (token.kind === "}") { close = token; at++; return; }
      if (token.kind === ";" || token.kind === ",") { at++; continue; }
      if (["graph", "node", "edge"].some((kind) => word(token, kind)) && tokens[at + 1]?.kind === "[") { at++; attributes(); continue; }
      if (token.kind === "id" && tokens[at + 1]?.kind === "=") { at += 3; continue; }
      if (word(token, "subgraph")) {
        at++;
        if (tokens[at]?.kind === "id") at++;
        if (tokens[at++]?.kind !== "{") { bad = true; return; }
        block(depth + 1);
        // A whole subgraph as the end of an edge.
        if (tokens[at]?.kind === "edge") bad = true;
        continue;
      }
      const first = group();
      if (!first) { bad = true; return; }
      const statement = { start: first.start, groups: [first], links: [], inner: depth > 0 };
      while (tokens[at]?.kind === "edge") {
        const link = tokens[at++], next = group();
        if (!next) { bad = true; return; }
        statement.links.push({ start: link.start, end: link.end });
        statement.groups.push(next);
      }
      const own = attributes();
      statement.end = own?.end ?? statement.groups.at(-1).end;
      if (own) {
        statement.attributes = own;
        if (statement.links.length) statement.tail = own;
        else { first.end = own.end; first.refs[0].end = own.end; first.refs[0].bare = false; }
      }
      statements.push(statement);
    }
    bad = true;
  };
  block(0);
  return bad || at < tokens.length ? undefined : new DiagramText(source, statements, { ...DOT, end: close.start, link: (from, to) => `${from} ${directed ? "->" : "--"} ${to};`, directed });
}

const dotQuoted = (text) => `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
const dotName = (name) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !["node", "edge", "graph", "digraph", "subgraph", "strict"].includes(name.toLowerCase()) ? name : `"${name.replace(/"/g, '\\"')}"`;
/** The edit that sets `label` in a statement that ends at `end`; undefined text takes the label away. */
function dotLabel(source, list, end, label) {
  const value = list?.values.get("label") ?? list?.values.get("xlabel");
  if (value) return [value.start, value.end, dotQuoted(label)];
  if (list) return [list.last, list.last, `${source.slice(list.start + 1, list.last).trim() ? ", " : ""}label=${dotQuoted(label)}`];
  return [end, end, ` [label=${dotQuoted(label)}]`];
}
const DOT = {
  group: (refs) => refs.length === 1 ? refs[0] : `{${refs.join(" ")}}`,
  mention: dotName,
  add(name, label, from) { return [`${dotName(name)} [label=${dotQuoted(label)}];`, ...(from === undefined ? [] : [this.link(from, dotName(name))])]; },
  rename(text, name, label) {
    const own = text.statements.filter((statement) => !statement.links.length && statement.groups[0].refs.length === 1 && statement.groups[0].refs[0].name === name);
    const statement = own.findLast((entry) => entry.attributes?.values.has("label")) ?? own.at(-1);
    if (statement) {
      // The fields of a record are more than its text.
      if (/shape\s*=\s*"?m?record/i.test(text.source) && /(^|[^\\])[|{}<]/.test(statement.attributes?.values.get("label")?.value ?? "")) textOnly();
      return { source: splice(text.source, [dotLabel(text.source, statement.attributes, statement.end, label)]), name };
    }
    const first = text.statements.find((entry) => entry.groups.some((group) => group.refs.some((ref) => ref.name === name))) ?? textOnly(), indent = text.indent(first);
    const semicolon = /^[ \t]*;/.exec(text.source.slice(first.end))?.[0].length ?? 0;
    return { source: splice(text.source, [[first.end + semicolon, first.end + semicolon, `${semicolon ? "" : ";"}${indent === undefined ? " " : text.newline + indent}${dotName(name)} [label=${dotQuoted(label)}];`]]), name };
  },
  relabel(text, link, label) {
    const { statement, k } = link, whole = statement.links.length === 1 && statement.groups.every((group) => group.refs.length === 1);
    if (whole) return splice(text.source, [dotLabel(text.source, statement.attributes, statement.end, label)]);
    // The attributes of `a -> b -> c [label=x]` belong to every link of the chain: the link that changes becomes a statement of its own.
    const own = `${dotName(link.a.name)}${text.source.slice(statement.groups[k].end, statement.groups[k + 1].start)}${dotName(link.b.name)}`, tail = statement.attributes;
    const shift = tail && { start: 0, last: tail.last - tail.start, values: new Map([...tail.values].map(([key, value]) => [key, { ...value, start: value.start - tail.start, end: value.end - tail.start }])) };
    const attributes = tail ? text.slice(tail) : "", labeled = own + (tail ? ` ${splice(attributes, [dotLabel(attributes, shift, attributes.length, label)])}` : splice("", [dotLabel("", undefined, 0, label)]));
    return splice(text.source, [text.apart(link, labeled)]);
  },
};

// ---- State diagrams (Mermaid's and PlantUML's, which share their statements).

const range = (line, offset, text) => ({ start: line.start + offset, end: line.start + offset + text.length });
/** A link of two ends found by `match` in a line: the ranges of its ends, and of its label. */
function lineLink(line, text, from, to, toAt, label) {
  const group = (name, part, part2) => ({ ...part, refs: [{ name, ...part, bare: true, ...part2 }] });
  const labelAt = label === undefined ? undefined : text.length - label.length;
  return { ...line, groups: [group(from.name, range(line, 0, from.text), from), group(to.name, range(line, toAt, to.text), to)], links: [{ start: line.start + from.text.length, end: line.start + toAt }], endOfTo: line.start + toAt + to.text.length, labelRange: labelAt === undefined ? undefined : { start: line.start + labelAt, end: line.end } };
}
const relabelLine = (text, link, written) => {
  const { statement } = link;
  return splice(text.source, [written ? statement.labelRange ? [statement.labelRange.start, statement.labelRange.end, written] : [statement.endOfTo, statement.end, ` : ${written}`] : [statement.endOfTo, statement.end, ""]]);
};

function readState(source, plantuml) {
  const statements = [], scopes = [];
  let from = 0, end;
  if (plantuml) {
    const frame = plantumlFrame(source);
    if (!frame) return undefined;
    ({ from, end } = frame);
  } else {
    const header = /^(?:\s*---\r?\n[\s\S]*?\r?\n[ \t]*---[ \t]*\r?\n)?(?:\s*%%[^\n]*\n)*\s*stateDiagram(?:-v2)?[ \t]*(?=\r?\n|$)/.exec(source);
    if (!header) return undefined;
    from = header[0].length;
  }
  const lines = linesOf(source, from, end, plantuml ? /^'/ : /^%%/), unquoted = (name) => name.replace(/^"|"$/g, "");
  const NAMES = plantuml ? String.raw`"[^"]+"|[\w.]+` : String.raw`[^\s:{}"<>\[\]-][^\s:{}"<>\[\]]*?`;
  const link = new RegExp(String.raw`^(\[\*\]|${NAMES})(:::[\w-]+)?\s*(${plantuml ? String.raw`<?-[-\w\[\]#,=]*>?` : "-->"})\s*(\[\*\]|${NAMES})(:::[\w-]+)?\s*(?::\s*(.*))?$`);
  const declared = new RegExp(String.raw`^state\s+("[^"]*"|${NAMES})(?:\s+as\s+("[^"]+"|${NAMES}))?\s*(<<\s*\w+\s*>>)?\s*(\{)?\s*(?::\s*(.*))?$`, "i");
  const described = new RegExp(String.raw`^(${NAMES})\s*:(?!:)\s*(.*)$`), alone = new RegExp(String.raw`^(${NAMES})(:::[\w-]+)?$`);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index], text = source.slice(line.start, line.end), inner = scopes.length > 0;
    let match = link.exec(text);
    if (match) {
      const back = plantuml && match[3][0] === "<" && !match[3].endsWith(">");
      const toAt = text.indexOf(match[4], match[1].length + (match[2]?.length ?? 0) + match[3].length), scope = scopes.at(-1) ?? "root";
      const end = (name, css, tail) => ({ name: name === "[*]" ? `${scope}_${tail ? "end" : "start"}` : unquoted(name), text: name + (css ?? ""), point: name === "[*]", bare: !css });
      statements.push({ ...lineLink(line, text, end(match[1], match[2], back), end(match[4], match[5], !back), toAt, match[6]), inner, back });
      continue;
    }
    match = declared.exec(text);
    if (match) {
      let name = match[2] ?? match[1], label = match[2] && match[1];
      if (match[2]?.startsWith('"')) [name, label] = [match[1], match[2]];
      if (match[4]) scopes.push(unquoted(name));
      const at = label === undefined ? undefined : text.indexOf(label, 5 + (label === match[2] ? match[1].length : 0));
      statements.push({ ...line, names: [unquoted(name)], declares: true, inner, kind: "state", opens: Boolean(match[4]), nameAt: range(line, text.indexOf(match[1], 5), match[1]), ...(label === undefined ? {} : { label: range(line, at, label) }), ...(match[5] === undefined ? {} : { text: { start: line.end - match[5].length, end: line.end } }) });
      continue;
    }
    if (text === "}") { scopes.pop(); continue; }
    match = /^note\s+(?:left|right|top|bottom)\s+of\s+("[^"]+"|[^\s:]+)\s*(:)?/i.exec(text);
    if (match) {
      let last = index;
      if (!match[2]) while (last < lines.length - 1 && !/^end\s*note$/i.test(source.slice(lines[last].start, lines[last].end))) last++;
      statements.push({ start: line.start, end: lines[last].end, names: [unquoted(match[1])], inner });
      index = last;
      continue;
    }
    match = !plantuml && /^(class|style)(\s+)([^\s]+)/.exec(text);
    if (match) {
      const start = line.start + match[1].length + match[2].length, stop = start + match[3].length, names = match[3].split(",");
      statements.push({ ...line, names, inner, without: (name) => { const kept = names.filter((other) => other !== name); return kept.length ? [start, stop, kept.join(",")] : undefined; } });
      continue;
    }
    if (/^(direction|classDef|scale|hide|skinparam|title|accTitle|accDescr|left to right|top to bottom|--+$)/i.test(text)) continue;
    match = described.exec(text);
    if (match) { statements.push({ ...line, names: [unquoted(match[1])], declares: true, inner, kind: "text", text: { start: line.end - match[2].length, end: line.end } }); continue; }
    match = alone.exec(text);
    if (match) { statements.push({ ...line, groups: [{ ...line, refs: [{ name: unquoted(match[1]), ...line, bare: !match[2] }] }], links: [], inner }); continue; }
    return undefined;
  }
  return new DiagramText(source, statements, { ...STATE, plantuml, end, write: plantuml ? plantumlText : (label) => mermaidText(label.replace(/;/g, "\u0000")).replace(/\u0000/g, "#59;") });
}

const STATE = {
  clean(label) { return this.plantuml ? plantumlClean(label) : label; },
  cleanLink(label) { return this.clean(label); },
  mention: (name, text) => {
    if (/_(start|end)$/.test(name) && text.refs().some((ref) => ref.name === name && ref.point)) return name.startsWith("root_") ? "[*]" : textOnly();
    return /^[\w.]+$/.test(name) || !text.rules.plantuml ? name : `"${name}"`;
  },
  link: (from, to) => `${from} --> ${to}`,
  add(name, label, from) { return [`state "${this.write(label)}" as ${name}`, ...(from === undefined ? [] : [`${from} --> ${name}`])]; },
  rename(text, name, label) {
    const { write } = text.rules, own = text.statements.filter((statement) => statement.declares && statement.names[0] === name);
    // The first of `state "text" as B` and `B : text` is the title that is drawn.
    const written = own.find((statement) => statement.label || statement.text);
    if (written) return { source: splice(text.source, [written.label ? [written.label.start, written.label.end, `"${write(label)}"`] : [written.text.start, written.text.end, write(label)]]), name };
    const declared = own.find((statement) => statement.kind === "state");
    if (declared) return { source: splice(text.source, [[declared.nameAt.start, declared.nameAt.end, `"${write(label)}" as ${text.slice(declared.nameAt)}`]]), name };
    const first = text.statements.find((statement) => statement.groups?.some((group) => group.refs.some((ref) => ref.name === name))) ?? textOnly();
    return { source: splice(text.source, [[first.end, first.end, `${text.newline}${text.indent(first) ?? ""}state "${write(label)}" as ${text.rules.mention(name, text)}`]]), name };
  },
  relabel: (text, link, label) => relabelLine(text, link, text.rules.write(label)),
};

// ---- PlantUML component, deployment and use case diagrams.

/** The lines between @startuml and @enduml; undefined with block comments, which can stand inside a line. */
function plantumlFrame(source) {
  const start = /^[ \t]*@startuml[^\n]*\n/im.exec(source), stop = /^[ \t]*@enduml/im.exec(source);
  return start && stop && !source.includes("/'") ? { from: start.index + start[0].length, end: stop.index } : undefined;
}
/** PlantUML has no way to write a straight quote in a quoted name, and reads `#red` after a space as a color. */
const plantumlClean = (text) => text.replace(/"/g, "\u201d").replace(/(^|\s)#(?=\S)/g, "$1# ");
const plantumlText = (text) => plantumlClean(text).replace(/\n/g, "\\n");
const PLANT_NAME = String.raw`(?:"[^"]+"|\[[^\]]+\]|\(\)\s*(?:"[^"]+"|[\w.]+)|\([^)]+\)|:[^:]+:|[\w$\u0080-\uFFFF][\w.$\u0080-\uFFFF]*)`;
const PLANT_KINDS = "component|interface|database|node|cloud|artifact|file|folder|frame|package|queue|storage|actor|person|card|agent|collections|stack|hexagon|label|boundary|control|entity|rectangle|usecase|port|portin|portout";
const PLANT_LINK = new RegExp(String.raw`^(${PLANT_NAME})(\s*(?:"[^"]*"\s*)?(?:<\|?|<<|[*o#x}{+^]|0?[()]0?)?[-.=~]+(?:\[[^\]]*\])?(?:up|down|left|right|[udlr])?[-.=~]*(?:\|>|>>|[>*o#x}{+^]|0?[()]0?)?\s*(?:"[^"]*"\s*)?)(${PLANT_NAME})\s*(?::\s*(.*))?$`, "u");
const PLANT_DECLARED = new RegExp(String.raw`^((?:${PLANT_KINDS})\s+)?(${PLANT_NAME})(\s+as\s+)?("[^"]+"|\([^)]+\)|:[^:]+:|[\w.]+)?((?:\s*<<[^<>]*>>)?(?:\s+#\S+)?)\s*(\{)?$`, "iu");
/** The name inside `[Name]`, `(Name)`, `:Name:`, `() Name` and `"Name"`, and the pair of marks around it. */
const plantName = (text) => {
  const circle = /^\(\)\s*/.exec(text);
  if (circle) { const rest = text.slice(circle[0].length); return { name: rest.replace(/^"|"$/g, ""), marks: ['() "', '"'] }; }
  const marks = { "[": ["[", "]"], "(": ["(", ")"], ":": [":", ":"], '"': ['"', '"'] }[text[0]];
  return marks ? { name: text.slice(1, -1), marks } : { name: text, marks: ["", ""] };
};

function readPlantuml(source, usecase) {
  const frame = plantumlFrame(source);
  if (!frame) return undefined;
  const statements = [], containers = new Map(), lines = linesOf(source, frame.from, frame.end, /^'/);
  let depth = 0;
  const reference = (part, start) => {
    const { name, marks } = plantName(part);
    return { name: containers.get(name) ?? name, start, end: start + part.length, bare: true, marks, text: part };
  };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index], text = source.slice(line.start, line.end), inner = depth > 0;
    if (text === "}") { depth--; continue; }
    if (/^(skinparam|hide|show|scale|title|header|footer|caption|left to right|top to bottom|!theme)\b/i.test(text)) { if (/\{$/.test(text)) return undefined; continue; }
    let match = /^note\s+(?:left|right|top|bottom)\s+of\s+("[^"]+"|\[[^\]]+\]|\([^)]+\)|:[^:]+:|[\w.]+)\s*(:)?/i.exec(text);
    // A note is drawn as a box of its own in a component diagram, which the parts give without a place in the text.
    if (match) return undefined;
    match = PLANT_LINK.exec(text);
    if (match) {
      const from = reference(match[1], line.start), to = reference(match[3], line.start + match[1].length + match[2].length);
      statements.push({ ...lineLink(line, text, { ...from, text: match[1] }, { ...to, text: match[3] }, match[1].length + match[2].length, match[4]), inner, back: /^\s*(?:"[^"]*"\s*)?(?:<\|?|<<|[*o#x}{+^])/.test(match[2]) && !/(?:\|>|>>|[>*o#x}{+^])\s*(?:"[^"]*"\s*)?$/.test(match[2]) });
      continue;
    }
    match = PLANT_DECLARED.exec(text);
    if (!match || Boolean(match[3]) !== Boolean(match[4])) {
      const open = /^(\w+)\s*\{$/.exec(text);
      if (!open) return undefined;
      containers.set(`\u0000${containers.size}`, `g${containers.size}`);
      depth++;
      continue;
    }
    const kindLength = match[1]?.length ?? 0, firstAt = line.start + kindLength, secondAt = firstAt + match[2].length + (match[3]?.length ?? 0);
    const first = { ...reference(match[2], firstAt) }, second = match[4] && reference(match[4], secondAt), swapped = second && /^["(:]/.test(match[4]) && !(usecase && /^\(/.test(match[4]) && /^\(/.test(match[2]));
    const own = second && !swapped ? second : first, label = second ? swapped ? second : first : undefined;
    if (match[6]) { containers.set(own.name, `g${containers.size}`); depth++; continue; }
    if (!match[1] && !second && first.marks[0] === "") return undefined;
    statements.push({ ...line, names: [own.name], declares: true, inner, kind: match[1]?.trim(), own, label });
  }
  return new DiagramText(source, statements, { ...PLANTUML, usecase, end: frame.end });
}

const PLANTUML = {
  namedByLabel: true,
  clean(label) {
    const text = plantumlClean(label).replace(/\n/g, " ");
    return this.usecase ? text.replace(/\(/g, "[").replace(/\)/g, "]").replace(/:/g, "\u2236") : text.replace(/\[/g, "(").replace(/\]/g, ")");
  },
  cleanLink: plantumlClean,
  /** A box as a link names it: as the text already does, else by the short name it was declared with. */
  mention(name, text) {
    const used = text.refs().find((ref) => ref.name === name && ref.text !== undefined);
    if (used) return used.text;
    const own = text.statements.find((statement) => statement.own?.name === name)?.own ?? textOnly();
    return own.marks[0] ? `${own.marks[0]}${name}${own.marks[1]}` : /^[\w.]+$/.test(name) ? name : `"${name}"`;
  },
  link: (from, to) => `${from} --> ${to}`,
  alone(text) { return plantName(text).marks[0] && text[0] !== '"' ? text : `${this.usecase ? "actor" : "component"} ${text}`; },
  add(name, label, from) { const own = this.usecase ? `(${label})` : `[${label}]`; return [from === undefined ? own : `${from} --> ${own}`]; },
  rename(text, name, label) {
    const declared = text.statements.find((statement) => statement.own?.name === name), usecase = text.rules.usecase;
    const wrap = (marks) => marks[0] ? `${marks[0]}${label}${marks[1]}` : `"${label}"`;
    if (declared?.label) return { source: splice(text.source, [[declared.label.start, declared.label.end, wrap(declared.label.marks)]]), name };
    // `database Orders` keeps its name for the links and gets the new text beside it.
    if (declared?.kind && /^[\w.]+$/.test(name)) return { source: splice(text.source, [[declared.own.start, declared.own.end, `${wrap(declared.own.marks)} as ${name}`]]), name };
    // Otherwise the text is the name, so every mention changes.
    const fallback = declared?.own.marks[0] ? declared.own.marks : text.refs().find((ref) => ref.name === name && ref.marks?.[0])?.marks ?? (usecase ? [":", ":"] : ["[", "]"]);
    const mentions = [...text.refs().filter((ref) => ref.name === name && ref.text !== undefined), ...text.statements.filter((statement) => statement.own?.name === name).map((statement) => statement.own)];
    return { source: splice(text.source, mentions.map((ref) => [ref.start, ref.end, wrap(ref.marks[0] ? ref.marks : fallback)])), name: label };
  },
  relabel: (text, link, label) => relabelLine(text, link, plantumlText(label)),
};

/** The boxes and links of a diagram's text, ready to edit; undefined when it is written in a way these readers do not know. */
export function readDiagramText(source, syntax, written) {
  if (syntax === "dot") return readDot(source);
  if (syntax === "plantuml") return written === "state" ? readState(source, true) : readPlantuml(source, written === "usecase");
  return written === "state" ? readState(source, false) : written === "flowchart" ? readFlowchart(source) : undefined;
}
