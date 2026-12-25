// The empty path identifies the whole presentation. A group owns its
// children, while a composition only owns the instructions for arranging them.
export function structureObjects(deck, index, family) {
  const slide = deck?.slides?.[index];
  if (!slide) return [];
  const result = [];
  function include(kind, path, value) {
    if (!family || family === kind) result.push({ family: kind, path, value });
  }
  include("deck", "", deck);
  include("slide", "slides." + index, slide);
  function visit(node, path) {
    if (node.composition) include("composition", path + ".composition", node.composition);
    if (!Array.isArray(node.blocks)) return;
    node.blocks.forEach((child, i) => {
      if (!Array.isArray(child?.blocks)) return;
      const group = path + ".blocks." + i;
      include("group", group, child);
      visit(child, group);
    });
  }
  visit(slide, "slides." + index);
  return result;
}

const harvest = {
  title: "This week at the market", section: "In season",
  composition: { mode: "grid", columns: 2, gap: 0.03 },
  blocks: ["Apricots", "Green beans", "Yellow squash", "Sweet corn"].map((text) => ({ text, surface: { preset: "card" } })),
};
const route = {
  title: "Two stops on Saturday", section: "Delivery",
  composition: { mode: "row", gap: 0.04 },
  blocks: [["8 am", "North market"], ["11 am", "Station square"]].map(([time, place]) => ({
    composition: { mode: "column", gap: 0.02 },
    surface: { preset: "card" }, blocks: [{ text: time }, { text: place }],
  })),
};
const stand = {
  title: "Before the gates open", section: "Preparation",
  blocks: [{ composition: { mode: "row", gap: 0.04 }, blocks: [
    { text: "Check the stock" },
    { composition: { mode: "column" }, blocks: [{ text: "Weigh each basket" }, { text: "Write the prices" }] },
  ] }],
};
const sales = {
  id: "market", title: "Saturday sales and next week's orders",
  composition: { mode: "row", gap: 0.04 },
  blocks: [
    { id: "sales", chart: { type: "column", legend: "bottom", data: {
      columns: ["Fruit", "Sales ($)"], rows: [["Apples", 380], ["Pears", 245], ["Plums", 190]],
    } } },
    { id: "orders", table: { columns: ["Fruit", "Crates to order"], rows: [["Apples", "12"], ["Pears", "8"], ["Plums", "6"]] } },
  ],
};
export const structureStarters = {
  deck: [["Market guide", harvest, route], ["Opening day", stand, harvest, route], ["Sales chart and order table", sales]],
  slide: [["Seasonal produce", harvest], ["Morning checklist", stand]],
  composition: [["Two columns", harvest], ["Two stops", route]],
  group: [["Paired cards", route], ["Nested steps", stand]],
};
