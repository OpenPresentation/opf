// Faults seeded on purpose (docs/output-comparison.md): each one must be found, as the right kind and at the stage it was put in.
// A fault in the drawing reaches every engine; a fault in one engine's input stands for a mistake of that engine alone.

const only = (svg, pattern, replace) => {
  const found = [...svg.matchAll(pattern)];
  if (!found.length) throw new Error(`the seeded fault finds nothing to change (${pattern})`);
  const [{ 0: whole, index }] = found;
  return svg.slice(0, index) + replace(whole) + svg.slice(index + whole.length);
};
const textWith = (words) => new RegExp(`<text\\b(?:(?!</text>)[\\s\\S])*?>${words}(?:(?!</text>)[\\s\\S])*?</text>`, "gu");

/** `layout` is what the drawing's own check says, `drawn` what a picture shows. */
export const FAULTS = Object.freeze([
  {
    id: "missing-text", case: "charts-1", what: "The axis label Q1 is gone", layout: "missing-ink", drawn: "missing-ink",
    apply: (svg) => only(svg, textWith("Q1"), () => ""),
  },
  {
    id: "shifted-axis", case: "charts-1", what: "The chart's axis lines are 6 px lower", layout: "chart-coordinates", drawn: "chart-coordinates",
    apply: (svg) => only(svg, /<g data-opf-chart=[\s\S]*$/gu, (chart) => chart.replace(/<line\b[^>]*>/gu, (line) => line.replace(/\b(y[12])="([\d.]+)"/gu, (_, name, y) => `${name}="${Number(y) + 6}"`))),
  },
  {
    // Nothing in the drawing's coordinates says that a clip cuts letters, so the drawing only reports that it changed.
    id: "clipped-line", case: "typography-2", what: "A line is cut off at the right", layout: "drawing", drawn: "clipping",
    apply: (svg) => only(svg, textWith("Stays of four nights"), (text) => `<clipPath id="seeded-clip"><rect x="0" y="0" width="420" height="720"/></clipPath><g clip-path="url(#seeded-clip)">${text}</g>`),
  },
  {
    id: "lost-line", case: "typography-2", what: "One line of a paragraph is gone", layout: "line-count", drawn: "line-count",
    apply: (svg) => only(svg, textWith("rooms away from the street"), () => ""),
  },
  {
    id: "lower-baseline", case: "typography-1", what: "The headline sits 3 px lower", layout: "baseline", drawn: "baseline",
    apply: (svg) => only(svg, textWith("Fewer rooms"), (text) => text.replace(/ y="([\d.]+)"/u, (_, y) => ` y="${Number(y) + 3}"`)),
  },
]);
