// Whether an edit made in LibreOffice (scripts/native-acceptance/apps/impress/impress-edits.py) is in the deck that OPF reads back
// from LibreOffice's copy. Pure functions: edits.mjs passes the edit's `expect`, the decks and the copy's shapes.
//
//   landed(expect, { before, after, shapes }) -> { ok, detail? }
//     before  the deck OPF reads from LibreOffice's unedited copy    after  the deck it reads from the edited one
//     shapes  { before, after }: the shapes of the edited slide in the two copies (pptx-model.mjs)

/** Every value of a JSON tree for which `test` answers true, containers included. */
export function find(value, test, found = []) {
  if (test(value)) found.push(value);
  if (value && typeof value === "object") for (const child of Object.values(value)) find(child, test, found);
  return found;
}

const MOVE = 36;
const count = (slide, number) => find(slide, (value) => typeof value === "number" && Math.abs(value - number) <= Math.abs(number) * 1e-9).length;

function chartsLanded(charts, before, after) {
  const lost = [];
  for (const slide of new Set(charts.map((chart) => chart.slide))) {
    const here = charts.filter((chart) => chart.slide === slide);
    for (const value of new Set(here.map((chart) => chart.after))) {
      // Two charts of a slide can share a number, and one chart's new number can be another's old one.
      const expected = here.filter((chart) => chart.after === value).length - here.filter((chart) => chart.before === value).length;
      const gained = count(after.slides[slide - 1], value) - count(before.slides[slide - 1], value);
      if (gained < expected) lost.push(`${here.filter((chart) => chart.after === value).map((chart) => chart.chart).join(", ")} on slide ${slide}: ${value}`);
    }
  }
  return lost.length ? { ok: false, detail: `not in the deck OPF reads back: ${lost.join("; ")}` } : { ok: true };
}

// A group is not in the list of shapes, its members are: they all move with it, and nothing else on the slide does.
function moveLanded(name, { before, after }) {
  if (before.length !== after.length) return { ok: false, detail: `the slide has ${after.length} shapes in the edited copy and ${before.length} in the unedited one` };
  const moves = before.map((shape, index) => ({ name: shape.name, x: shape.box && after[index].box ? after[index].box.x - shape.box.x : 0 }));
  const moved = moves.filter((shape) => Math.abs(shape.x - MOVE) <= 1), others = moves.filter((shape) => Math.abs(shape.x) > 1 && !moved.includes(shape));
  if (!moved.length || (moves.some((shape) => shape.name === name) && !moved.some((shape) => shape.name === name))) return { ok: false, detail: `${name} did not move ${MOVE} pt to the right` };
  return others.length ? { ok: false, detail: `${name} moved, and so did ${others.map((shape) => shape.name).join(", ")}` } : { ok: true };
}

export function landed(expect, { before, after, shapes }) {
  if (expect.charts) return chartsLanded(expect.charts, before, after);
  const slide = after.slides[expect.slide - 1];
  if (!slide) return { ok: false, detail: `the deck OPF reads back has no slide ${expect.slide}` };
  if (expect.moved) return moveLanded(expect.moved, shapes);
  if (expect.rows !== undefined) {
    const rows = find(slide, (value) => Array.isArray(value?.rows) && value.rows.every(Array.isArray)).map((table) => table.rows.length + (table.header ? 1 : 0));
    return rows.includes(expect.rows) ? { ok: true } : { ok: false, detail: `no table of ${expect.rows} rows on slide ${expect.slide} (found: ${rows.join(", ") || "none"})` };
  }
  const [kind, wanted] = ["text", "link", "color"].filter((key) => expect[key]).map((key) => [key, expect[key]])[0] ?? [];
  if (!kind) throw new Error(`edit-checks: nothing to look for in ${JSON.stringify(expect)}`);
  const words = kind === "color" ? (value) => value.toUpperCase().includes(wanted) : (value) => value.includes(wanted);
  return find(slide, (value) => typeof value === "string" && words(value)).length ? { ok: true } : { ok: false, detail: `${kind} "${wanted}" is not on slide ${expect.slide} of the deck OPF reads back` };
}

/** Text boxes with a number that OPF drew beside or over a chart: they keep the old number when the chart's data changes. */
export const fixedNumbers = (shapes, chart) => shapes.filter((shape) => shape.name.startsWith(`${chart} `) && shape.kind === "text" && /\p{Nd}/u.test(shape.paragraphs.map((paragraph) => paragraph.text ?? "").join(" "))).length;
