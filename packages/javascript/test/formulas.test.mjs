import assert from "node:assert/strict";
import { test } from "node:test";
import { fill, listVariables, refresh, resolveVariables, validate } from "../dist/index.js";

const deck = (variables, extra = {}) => ({ name: "Review", variables, slides: [{ id: "one", title: "{{x}}" }], ...extra });
const number = (value) => ({ type: "number", value });
const answer = (formula, others = {}, type = "number", extra) => resolveVariables(deck({ ...others, x: { type, formula } }, extra)).presentation.slides[0].title;
const problems = (formula, others = {}, type = "number", extra) => resolveVariables(deck({ ...others, x: { type, formula } }, extra)).diagnostics.filter((entry) => entry.code.startsWith("variable-formula"));

test("math follows the usual order, and shows no binary dust", () => {
  assert.equal(answer("{{saved}} / {{stores}}", { saved: number(61500), stores: number(15) }), "4100");
  assert.equal(answer("2 + 3 * 4 - -1"), "15");
  assert.equal(answer("(2 + 3) * 4"), "20");
  assert.equal(answer("10 - 4 - 3"), "3");
  assert.equal(answer("0.1 + 0.2"), "0.3");
  assert.equal(answer("round(2.345, 2) + round(-2.5) + abs(-1)"), "0.35");
  assert.equal(answer("{{per-store}} * 2", { "per-store": number(5) }), "10", "a dash in a name is no minus");
});

test("words follow a number", () => {
  const word = "if({{growth}} < 0, 'down', if({{growth}} = 0, 'flat', 'up'))";
  assert.deepEqual([-0.1, 0, 0.2].map((value) => answer(word, { growth: number(value) }, "text")), ["down", "flat", "up"]);
  assert.equal(answer("if({{plan}} = 'Pro', 'paid', 'free')", { plan: { type: "text", value: "Pro" } }, "text"), "paid");
  assert.equal(answer("if({{n}} = 0, 0, 10 / {{n}})", { n: number(0) }), "0", "only the part that counts is worked out");
});

const table = { slides: [{ id: "one", title: "{{x}}", blocks: [{ id: "regions", table: { columns: ["Region", { name: "Saved", format: "$#,##0" }], rows: [["North", 24000], ["South", "21500"], { cells: ["West", { value: 16000 }] }, ["Total", "var:x"]] } }] }] };
test("totals add up a column of a table, a chart or a dataset, without their own cell", () => {
  assert.equal(answer("sum('regions', 'Saved')", {}, "number", table), "61500");
  assert.equal(resolveVariables({ variables: { x: { type: "number", formula: "sum('regions', 'Saved')" } }, ...table }).presentation.slides[0].blocks[0].table.rows[3][1], 61500);
  assert.equal(answer("average('regions', 'Saved') + min('regions', 'Saved') + max('regions', 'Saved') + count('regions', 'Saved')", {}, "number", table), "60503");
  const data = { columns: ["Region", "Saved"], rows: [["North", 1], ["South", null], ["West", 4]] };
  const chart = (data, extra) => ({ slides: [{ id: "one", title: "{{x}}", blocks: [{ blocks: [{ id: "c", chart: { type: "bar", data } }] }] }], ...extra });
  assert.equal(answer("sum('c', 'Saved')", {}, "number", chart(data)), "5");
  assert.equal(answer("sum('c', 'Saved')", {}, "number", chart({ dataset: "d" }, { datasets: { d: data } })), "5");
});

test("a formula that cannot be right is an error, one without an answer a warning and a dash", () => {
  const wrong = [["{{gone}} + 1", /names '\{\{gone\}\}'/], ["{{x}} + 1", /depends on itself: 'x' needs 'x'/], ["1 +", /ends too early/], ["saved / 2", /'\{\{saved\}\}'/], ["today()", /not a function/], ["sum('a')", /written as sum/], ["sum('a', 'b')", /no table or chart has the id 'a'/],
    ["1 < 2", /ends in a comparison/], ["'a' + 1", /needs a number/], ["1 ; 2", /cannot be read from ';/], ["'a'", /is a number/], ["{{d}}", /is a date/], ["(1", /ends where '\)'/]];
  for (const [formula, expected] of wrong) {
    const [found, ...rest] = problems(formula, { d: { type: "date", value: "2027-01-01" } });
    assert.equal(found?.severity, "error", formula);
    assert.match(found.message, expected);
    assert.equal(found.path, "/variables/x/formula");
    assert.deepEqual(rest, []);
  }
  assert.match(problems("sum('regions', 'Cost')", {}, "number", table)[0].message, /no column 'Cost'; its columns are 'Region', 'Saved'/);
  assert.equal(answer("1 / {{n}}", { n: number(0) }), "–");
  assert.deepEqual(problems("1 / {{n}}", { n: number(0) }).map(({ code, severity }) => [code, severity]), [["variable-formula-result", "warning"]]);
  assert.match(problems("sum('regions', 'Region')", {}, "number", table)[0].message, /leaves out 4 cells/);
  const circle = resolveVariables(deck({ x: { type: "number", formula: "{{y}} + 1" }, y: { type: "number", formula: "{{x}} + 1" } })).diagnostics.filter((entry) => entry.severity === "error");
  assert.equal(circle.length, 1);
  assert.match(circle[0].message, /'x' needs 'y' needs 'x'|'y' needs 'x' needs 'y'/);
  assert.equal(resolveVariables(deck({ x: { type: "number", value: 3, formula: "1" } })).diagnostics[0].code, "variable-formula");
});

test("validate says the same: an error for a wrong formula, a warning for no answer", () => {
  const check = (variables) => validate(deck(variables));
  assert.equal(check({ n: number(2), x: { type: "number", formula: "{{n}} * 2" } }).valid, true);
  assert.deepEqual(check({ n: number(2), x: { type: "number", formula: "{{n}} * 2" } }).findings.filter((entry) => entry.ruleId.startsWith("opf/variable")), []);
  const wrong = check({ x: { type: "number", formula: "{{gone}}" } });
  assert.equal(wrong.valid, false);
  assert.ok(wrong.findings.some((entry) => entry.ruleId === "opf/variable-formula" && entry.severity === "error"));
  const none = check({ n: number(0), x: { type: "number", formula: "1 / {{n}}" } });
  assert.equal(none.valid, true);
  assert.ok(none.findings.some((entry) => entry.ruleId === "opf/variable-formula-result" && entry.severity === "warning"));
});

test("fill and refresh work it out again and never write over a formula", () => {
  const template = { template: true, name: "Review", variables: { saved: { type: "number" }, stores: { type: "number" }, x: { type: "number", formula: "{{saved}} / {{stores}}" } }, slides: [{ id: "one", title: "{{x}} per store" }] };
  assert.equal(validate(template).valid, true);
  const filled = fill(template, { saved: 100, stores: 4 }).decks[0].presentation;
  assert.deepEqual(filled.variables.x, template.variables.x);
  assert.equal(resolveVariables(filled).presentation.slides[0].title, "25 per store");
  const next = refresh(filled, { saved: 100, stores: 5, x: 1 });
  assert.equal(resolveVariables(next.presentation).presentation.slides[0].title, "20 per store");
  assert.deepEqual(next.presentation.variables.x, template.variables.x);
  assert.equal(listVariables(filled).find(({ id }) => id === "x").value, 25);
  assert.equal(listVariables(filled).find(({ id }) => id === "x").required, false, "nobody has to fill it in");
  // A part of the values: the formula waits, with all it reads.
  const part = resolveVariables(template, { saved: 100 }, { partial: true });
  assert.equal(part.presentation.slides[0].title, "{{x}} per store");
  assert.deepEqual(part.unfilled, ["stores"]);
  assert.equal(resolveVariables({ ...part.presentation, template: undefined }, { stores: 4 }).presentation.slides[0].title, "25 per store");
});
