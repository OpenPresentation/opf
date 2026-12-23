import {XMLParser as Parser} from 'fast-xml-parser';

// Each reader of a file (the slide importer and every provenance check) parses the parts it needs itself, so one import or export parsed
// the same slide, relationship and settings parts dozens of times. This parser takes fast-xml-parser's options and gives its trees, and
// answers a part it has parsed before from the kept tree. Every caller gets a copy of its own, so one that changes its tree changes no
// other's. The trees are kept while a file is read or written (keepParsedXml) and only up to a number of characters.
const MAX_CHARACTERS = 8_000_000;
let kept = new Map(), characters = 0, running = 0;

function copy(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const list = new Array(value.length);
    for (let index = 0; index < value.length; index++) list[index] = copy(value[index]);
    return list;
  }
  const node = Object.getPrototypeOf(value) === null ? Object.create(null) : {};
  for (const name in value) node[name] = copy(value[name]);
  return node;
}

export class XMLParser {
  #parser;
  #options;
  constructor(options = {}) {
    // No reader takes the path of a node in its callbacks: without `jPath: false` the parser writes that path out for every element.
    this.#parser = new Parser({...options, jPath: false});
    // Parsers with the same plain options share their trees. One with a callback keeps its own.
    this.#options = Object.values(options).some(value => typeof value === 'function') ? this : JSON.stringify(Object.entries(options).sort(([a], [b]) => a < b ? -1 : 1));
  }
  parse(xml) {
    if (!running || typeof xml !== 'string') return this.#parser.parse(xml);
    let trees = kept.get(this.#options);
    if (!trees) kept.set(this.#options, trees = new Map());
    const known = trees.get(xml);
    if (known !== undefined) return copy(known);
    const tree = this.#parser.parse(xml);
    if (characters + xml.length > MAX_CHARACTERS) {
      forget();
      return tree;
    }
    trees.set(xml, tree);
    characters += xml.length;
    return copy(tree);
  }
}

function forget() {
  kept = new Map();
  characters = 0;
}

/** Runs `work` (the import or the export of one file) with the parsed parts kept until it ends. */
export async function keepParsedXml(work) {
  running++;
  try { return await work(); }
  finally { if (--running === 0) forget(); }
}
