import { chartNumber, columnName, inlineChartData, inlineTableData } from "./chart-data.js";
import { isRecord } from "./content-walk.js";
import { cellContent, rowCells } from "./table.js";

/**
 * Formulas (docs/templates-and-variables.md, "Formulas"): a number or text variable that is worked out from others. A small closed language:
 * numbers, 'words', {{variables}}, + - * / and brackets, comparisons, and eight functions. No clock, no randomness, no lookups, so a
 * formula gives the same answer everywhere.
 */

export const FORMULA_FUNCTIONS = ["sum", "average", "min", "max", "count", "round", "abs", "if"] as const;
type FunctionName = (typeof FORMULA_FUNCTIONS)[number];
const TOTALS: readonly string[] = ["sum", "average", "min", "max", "count"];

type Operator = "+" | "-" | "*" | "/" | "<" | ">" | "=" | "<=" | ">=" | "<>";
export type Formula =
  | { kind: "number"; value: number }
  | { kind: "words"; value: string }
  | { kind: "variable"; id: string }
  | { kind: "minus"; value: Formula }
  | { kind: "operation"; operator: Operator; left: Formula; right: Formula }
  | { kind: "call"; name: FunctionName; parts: Formula[] };

/** The formula is wrong as written: it can never give an answer. */
export class FormulaError extends Error {}
/** The formula is right, but these values have no answer (a division by zero, an average of nothing). */
export class FormulaNoAnswer extends Error {}

const tokens = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|'([^']*)'|"([^"]*)"|\{\{\s*([a-z][a-z0-9-]*)\s*\}\}|([A-Za-z]+)|(<=|>=|<>|[-+*/()<>=,]))/y;
type Token = { kind: "number" | "words" | "variable" | "name" | "sign"; text: string };

function read(source: string): Token[] {
  const out: Token[] = [];
  tokens.lastIndex = 0;
  while (source.slice(tokens.lastIndex).trim() !== "") {
    const start = tokens.lastIndex;
    const found = tokens.exec(source);
    if (!found) throw new FormulaError(`it cannot be read from '${source.slice(start).trim().slice(0, 20)}' on`);
    const [, number, single, double, variable, name, sign] = found;
    if (number !== undefined) out.push({ kind: "number", text: number });
    else if (variable !== undefined) out.push({ kind: "variable", text: variable });
    else if (name !== undefined) out.push({ kind: "name", text: name });
    else if (sign !== undefined) out.push({ kind: "sign", text: sign });
    else out.push({ kind: "words", text: single ?? double ?? "" });
  }
  return out;
}

const COUNTS: Record<FunctionName, readonly [number, number]> = { sum: [2, 2], average: [2, 2], min: [2, 2], max: [2, 2], count: [2, 2], round: [1, 2], abs: [1, 1], if: [3, 3] };
const SHAPES: Record<FunctionName, string> = { sum: "sum('table id', 'column')", average: "average('table id', 'column')", min: "min('table id', 'column')", max: "max('table id', 'column')", count: "count('table id', 'column')", round: "round(number, decimals)", abs: "abs(number)", if: "if({{a}} < {{b}}, 'down', 'up')" };

/** Reads a formula. Throws `FormulaError` with what is wrong, as the end of a sentence that starts with the formula's name. */
export function parseFormula(source: string): Formula {
  const list = read(source);
  let place = 0;
  const sign = (...texts: string[]) => {
    const token = list[place];
    if (token?.kind !== "sign" || !texts.includes(token.text)) return undefined;
    place += 1;
    return token.text;
  };
  const need = (text: string) => {
    if (!sign(text)) throw new FormulaError(list[place] ? `it needs '${text}' before '${list[place]?.text}'` : `it ends where '${text}' is needed`);
  };
  const binary = (next: () => Formula, ...operators: string[]) => (): Formula => {
    let left = next();
    for (let operator = sign(...operators); operator; operator = sign(...operators)) left = { kind: "operation", operator: operator as Operator, left, right: next() };
    return left;
  };
  function one(): Formula {
    const token = list[place];
    if (!token) throw new FormulaError("it ends too early");
    place += 1;
    if (token.kind === "number") return { kind: "number", value: Number(token.text) };
    if (token.kind === "words") return { kind: "words", value: token.text };
    if (token.kind === "variable") return { kind: "variable", id: token.text };
    if (token.kind === "sign") {
      if (token.text === "-") return { kind: "minus", value: one() };
      if (token.text !== "(") throw new FormulaError(`it has '${token.text}' where a value is needed`);
      const inside = whole();
      need(")");
      return inside;
    }
    const name = token.text as FunctionName;
    if (!FORMULA_FUNCTIONS.includes(name)) throw new FormulaError(list[place]?.text === "(" ? `'${name}' is not a function; the functions are ${FORMULA_FUNCTIONS.join(", ")}` : `'${name}' is written without its marks; write a variable as '{{${name.toLowerCase()}}}' and words as '${name}' in quotes`);
    need("(");
    const parts: Formula[] = [];
    if (!sign(")")) {
      do parts.push(whole()); while (sign(","));
      need(")");
    }
    const [least, most] = COUNTS[name];
    if (parts.length < least || parts.length > most || (TOTALS.includes(name) && parts.some((part) => part.kind !== "words"))) throw new FormulaError(`'${name}' is written as ${SHAPES[name]}`);
    return { kind: "call", name, parts };
  }
  const product = binary(one, "*", "/");
  const total = binary(product, "+", "-");
  function whole(): Formula {
    const left = total();
    const operator = sign("<=", ">=", "<>", "<", ">", "=");
    return operator ? { kind: "operation", operator: operator as Operator, left, right: total() } : left;
  }
  const formula = whole();
  if (place < list.length) throw new FormulaError(`it has '${list[place]?.text}' after its end`);
  return formula;
}

/** The variables a formula names, each once. */
export function formulaVariables(formula: Formula): string[] {
  const found = new Set<string>();
  const visit = (part: Formula): void => {
    if (part.kind === "variable") found.add(part.id);
    else if (part.kind === "minus") visit(part.value);
    else if (part.kind === "operation") { visit(part.left); visit(part.right); }
    else if (part.kind === "call") part.parts.forEach(visit);
  };
  visit(formula);
  return [...found];
}

export interface FormulaValues {
  /** A variable's value. Throws `FormulaError` for one that does not exist or cannot be used. */
  variable(id: string): number | string;
  /** The numbers of a column of a table or chart. */
  column(id: string, column: string): number[];
}

/** Works a formula out. Throws `FormulaError` or `FormulaNoAnswer`. */
export function evaluateFormula(formula: Formula, values: FormulaValues): number | string {
  const number = (part: Formula, where: string): number => {
    const value = evaluate(part);
    if (typeof value !== "number") throw new FormulaError(`${where} needs a number, not ${typeof value === "boolean" ? "a comparison" : `the words '${value}'`}`);
    return value;
  };
  const finite = (value: number): number => {
    if (!Number.isFinite(value)) throw new FormulaNoAnswer("the number is too large");
    return value;
  };
  function evaluate(part: Formula): number | string | boolean {
    switch (part.kind) {
      case "number":
      case "words":
        return part.value;
      case "variable":
        return values.variable(part.id);
      case "minus":
        return -number(part.value, "'-'");
      case "operation": {
        const { operator } = part;
        if (operator === "+" || operator === "-" || operator === "*" || operator === "/") {
          const left = number(part.left, `'${operator}'`);
          const right = number(part.right, `'${operator}'`);
          if (operator === "/" && right === 0) throw new FormulaNoAnswer("it divides by zero");
          return finite(operator === "+" ? left + right : operator === "-" ? left - right : operator === "*" ? left * right : left / right);
        }
        const left = evaluate(part.left);
        const right = evaluate(part.right);
        if (typeof left !== typeof right || typeof left === "boolean") throw new FormulaError(`'${operator}' compares a number with words`);
        if (operator === "=") return left === right;
        if (operator === "<>") return left !== right;
        if (typeof left === "string") throw new FormulaError(`'${operator}' compares numbers; words can only be '=' or '<>'`);
        const other = right as number;
        return operator === "<" ? left < other : operator === ">" ? left > other : operator === "<=" ? left <= other : left >= other;
      }
      case "call": {
        const [first, second, third] = part.parts as [Formula, Formula, Formula];
        if (part.name === "if") {
          const test = evaluate(first);
          if (typeof test !== "boolean") throw new FormulaError("the first part of 'if' is a comparison, such as {{growth}} < 0");
          return evaluate(test ? second : third);
        }
        if (part.name === "abs") return Math.abs(number(first, "'abs'"));
        if (part.name === "round") {
          const places = second ? number(second, "'round'") : 0;
          if (!Number.isInteger(places) || places < 0 || places > 10) throw new FormulaError("'round' takes 0 to 10 decimals");
          const value = number(first, "'round'");
          const size = Math.abs(value);
          // Halves away from zero in decimal, as number formats round.
          return size >= 1e15 || /e/.test(String(size)) ? Number(value.toFixed(places)) : Math.sign(value) * Number(`${Math.round(Number(`${size}e${places}`))}e-${places}`);
        }
        const numbers = values.column((first as { value: string }).value, (second as { value: string }).value);
        if (part.name === "count") return numbers.length;
        if (part.name === "sum") return finite(numbers.reduce((sum, value) => sum + value, 0));
        if (!numbers.length) throw new FormulaNoAnswer("the column has no numbers");
        if (part.name === "average") return finite(numbers.reduce((sum, value) => sum + value, 0) / numbers.length);
        return numbers.reduce((best, value) => (part.name === "min" ? Math.min(best, value) : Math.max(best, value)));
      }
    }
  }
  const value = evaluate(formula);
  if (typeof value === "boolean") throw new FormulaError("it ends in a comparison; put it in 'if' to say what each answer shows");
  // 15 digits, so 0.1 + 0.2 shows as 0.3.
  return typeof value === "number" ? Number(value.toPrecision(15)) + 0 : value;
}

const words = (value: unknown): string => (Array.isArray(value) ? value.map(words).join("") : isRecord(value) ? words(value.text ?? value.name ?? value.value) : value === null || value === undefined ? "" : String(value)).trim();

/** The cells of a named column of the table or chart that has this id. Throws `FormulaError` when there is no such thing. */
export function formulaColumn(document: Record<string, unknown>, id: string, column: string): unknown[] {
  const found: Record<string, unknown>[] = [];
  const visit = (value: unknown, depth: number): void => {
    if (!isRecord(value) || depth > 32) return;
    if (value.id === id && (isRecord(value.table) || isRecord(value.chart))) found.push(value);
    if (Array.isArray(value.blocks)) for (const block of value.blocks) visit(block, depth + 1);
  };
  if (Array.isArray(document.slides)) {
    for (const slide of document.slides) {
      visit(slide, 0);
      if (isRecord(slide)) for (const [key, value] of Object.entries(slide)) if (/^(top|middle|bottom|start|center|end)([+:]|$)/.test(key)) visit(value, 1);
    }
  }
  if (found.length !== 1) throw new FormulaError(found.length ? `'${id}' is the id of ${found.length} tables or charts` : `no table or chart has the id '${id}'`);
  const holder = found[0] as Record<string, unknown>;
  const data = isRecord(holder.table) ? inlineTableData(holder.table, document) : (inlineChartData(holder.chart, document) as Record<string, unknown>).data;
  const columns = isRecord(data) && Array.isArray(data.columns) ? data.columns : [];
  const names = columns.map((entry) => columnName(entry) ?? words(cellContent(entry, true)));
  const index = names.indexOf(column);
  if (index < 0) throw new FormulaError(`'${id}' has no column '${column}'${names.length ? `; its columns are ${names.map((name) => `'${name}'`).join(", ")}` : ""}`);
  if (names.lastIndexOf(column) !== index) throw new FormulaError(`'${id}' has more than one column '${column}'`);
  return (isRecord(data) && Array.isArray(data.rows) ? data.rows : []).map((row) => cellContent(rowCells(row)[index]));
}

/** A cell as a number: a number, or text that is a plain decimal, as in a chart. */
export const formulaNumber = (cell: unknown): number | undefined => chartNumber(cell) ?? undefined;
