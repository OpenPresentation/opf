// opf#509: where equations meet the slide. Layout sees an equation as one sign of a text, the object replacement character, with a width, a
// rise and a depth of its own; a block that is an equation is a text that holds nothing else. The drawing engine is large, so it is loaded
// only for decks that hold an equation (`loadMath` of @openpresentation/opf-render) and says here that it is there.
import { mathToMathML, mathToText, parseMath } from "./math.js";

/** An equation as the engine draws it, in em: `d` is SVG path data from the start of the baseline, y down. */
export interface DrawnMath { width: number; ascent: number; descent: number; d: string }
export interface MathEngine {
  name: string;
  draw(mathml: string, display: boolean): DrawnMath;
}
/** An equation's place in a text. `d` is absent while no engine is loaded: the size is then an estimate and the words are drawn. */
export interface MathBox { tex: string; display: boolean; width: number; ascent: number; descent: number; d?: string; words: string }

/** The sign that stands for an equation in the characters of a text. */
export const MATH_SIGN = "\ufffc";
/** Every such sign: the one above, and the private characters an engine that writes files gives each equation (`lowerMath`). */
export const MATH_SIGNS = /[\ufffc\u{108000}-\u{10fffd}]/gu;
export const isMathSign = (text: string): boolean => text.includes(MATH_SIGN) || /[\udbe0-\udbff]/.test(text);
/** An equation that stands alone is drawn this much larger than the text around it. */
export const MATH_DISPLAY_SCALE = 1.25;

// One engine for every copy of core in a program: a page can hold core and a bundle that has core inside.
const KEY = Symbol.for("openpresentation.math-engine");
const shared = globalThis as unknown as Record<symbol, MathEngine | undefined>;
/** Gives layout and drawing the engine for equations. `undefined` takes it away. */
export function registerMathEngine(engine: MathEngine | undefined): void { shared[KEY] = engine; }
export const mathEngine = (): MathEngine | undefined => shared[KEY];

const boxes = new WeakMap<object, Map<string, MathBox>>(), WITHOUT = {};
/** The size and drawing of an equation, for 1 em of text. */
export function mathBox(tex: string, display: boolean): MathBox {
  const engine = shared[KEY], known = boxes.get(engine ?? WITHOUT) ?? new Map<string, MathBox>(), key = `${display ? "d" : "i"}${tex}`;
  boxes.set(engine ?? WITHOUT, known);
  let box = known.get(key);
  if (!box) {
    const { node, issue } = parseMath(tex), words = issue ? tex.trim() : mathToText(node);
    if (engine && !issue) box = { tex, display, words, ...engine.draw(mathToMathML(node, { display }), display) };
    else box = { tex, display, words, width: [...words].length * 0.52, ascent: 0.75, descent: 0.25 };
    if (known.size > 500) known.clear();
    known.set(key, box);
  }
  return box;
}

/**
 * A width measurer for the characters of a text with equations, whose signs it gives the widths the equations are drawn at. It meets them in
 * order, so one measurer reads the text once.
 */
export function withEquations(value: unknown, measure: (text: string, size: number) => number): (text: string, size: number) => number {
  const equations = Array.isArray(value) ? value.filter((run): run is { math: string; display?: boolean } => typeof run?.math === "string") : [];
  let next = 0;
  return equations.length ? (text, size) => {
    const parts = text.split(MATH_SIGNS);
    return parts.reduce((sum, part, index) => {
      const equation = index ? equations[next++] : undefined;
      return sum + (equation ? mathBox(equation.math, equation.display === true).width * size : 0) + (part ? measure(part, size) : 0);
    }, 0);
  } : measure;
}

type Rec = Record<string, unknown>;
const isRecord = (value: unknown): value is Rec => value !== null && typeof value === "object" && !Array.isArray(value);
const SKIPPED = new Set(["extensions", "comments", "catalogs", "datasets", "datasources", "assets", "variables", "source", "madeFrom"]);
/** Whether anything in a document or a part of it is an equation, so that a host knows to load the engine. */
export function hasMath(value: unknown, depth = 0): boolean {
  if (value === null || typeof value !== "object" || depth > 64) return false;
  if (Array.isArray(value)) return value.some((entry) => hasMath(entry, depth + 1));
  return typeof (value as Rec).math === "string" || Object.entries(value as Rec).some(([key, entry]) => !SKIPPED.has(key) && hasMath(entry, depth + 1));
}

/** Every equation of a slide, blocks and those in a text, with its JSON pointer. */
export function mathPlaces(slide: unknown, path: string): { path: string; tex: string }[] {
  const out: { path: string; tex: string }[] = [];
  const walk = (value: unknown, at: string, depth: number) => {
    if (value === null || typeof value !== "object" || depth > 64) return;
    if (Array.isArray(value)) { for (const [index, entry] of value.entries()) walk(entry, `${at}/${index}`, depth + 1); return; }
    for (const [key, entry] of Object.entries(value as Rec)) {
      if (key === "math" && typeof entry === "string") out.push({ path: `${at}/math`, tex: entry });
      else if (!SKIPPED.has(key)) walk(entry, `${at}/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`, depth + 1);
    }
  };
  walk(slide, path, 0);
  return out;
}

type Lowered = { value: object; moved: string[] };
const lowered = new WeakMap<object, Lowered>();
/** The slide or deck with its equations as signs of a text. `moved`: the blocks that were an equation, from the object given. */
function lower(from: object, sign: (tex: string, display: boolean) => string): Lowered {
  const moved: string[] = [];
  const walk = (value: unknown, at: string, block: boolean, depth: number): unknown => {
    if (value === null || typeof value !== "object" || depth > 64) return value;
    if (Array.isArray(value)) return value.map((entry, index) => walk(entry, `${at}.${index}`, block, depth + 1));
    const record = value as Rec;
    if (!block && typeof record.math === "string") return typeof record.text === "string" ? record : { ...record, text: sign(record.math, false) };
    const next = Object.fromEntries(Object.entries(record).map(([key, entry]) => [key, SKIPPED.has(key) ? entry : walk(entry, `${at}.${key}`, key === "blocks" || key === "slides", depth + 1)]));
    if (block && typeof next.math === "string") {
      const { math, type: _type, ...rest } = next, run = { text: sign(math as string, true), math, display: true };
      // Beside a text of the slide itself the equation is that text's last paragraph.
      if (rest.text !== undefined) return { ...rest, text: [...(Array.isArray(rest.text) ? rest.text : [rest.text]), "\n", run] };
      moved.push(at);
      return { ...rest, text: [run] };
    }
    return next;
  };
  return { value: walk(from, "", !("slides" in from), 0) as object, moved };
}
/** A deck for an engine that writes files: each equation is a run of text whose one character, which `sign` gives, stands for it. */
export function lowerMath<T extends object>(deck: T, sign: (tex: string, display: boolean) => string): T {
  return hasMath(deck) ? (lower(deck, sign).value as T) : deck;
}
/**
 * A slide as layout reads it: an equation in a text gets the sign that stands for it, and a block that is an equation becomes a text that
 * holds only that. `path` gives a place in that text its name in the author's slide. Undefined without an equation.
 */
export function slideWithMath(slide: unknown, base: string): { slide: Rec; path: (value: string) => string } | undefined {
  if (!isRecord(slide) || !hasMath(slide)) return undefined;
  let own = lowered.get(slide);
  if (!own) { own = lower(slide, () => MATH_SIGN); lowered.set(slide, own); }
  const from = own.moved.map((at) => `${base}${at}.text`);
  return {
    slide: own.value as Rec,
    path: (value) => {
      const hit = from.find((path) => value === path || value.startsWith(`${path}.`));
      return hit ? `${hit.slice(0, -4)}math` : value;
    },
  };
}
