// The selectors are also used by account readers and tour discovery. Keep
// the map key intact. Both "orders.2026" and "orders" are legal dataset IDs.
export const dataKeys = Object.freeze({ datasets: "dataset", datasources: "data-source", variables: "variable" });

export function dataObjects(deck, family) {
  const targets = [];
  if (!deck || typeof deck !== "object") return targets;
  for (const [key, kind] of Object.entries(dataKeys)) {
    if (family && family !== kind) continue;
    for (const [id, value] of Object.entries(deck[key] ?? {})) {
      targets.push({ family: kind, id, parts: [key, id], path: key + "." + id, value });
    }
  }
  if (deck.template === true && (!family || family === "template")) {
    targets.push({ family: "template", path: "template", parts: ["template"], value: deck });
  }
  return targets;
}

const deliveries = {
  title: "Market deliveries",
  columns: [{ name: "Week", type: "text", role: "dimension" }, { name: "Boxes", type: "number", role: "measure", unit: "boxes" }],
  rows: [["May 1", 24], ["May 8", 32], ["May 15", 41]],
};
const market = {
  name: "Market deliveries", language: "en-US",
  datasets: { "orders.2026": deliveries },
  slides: [{ title: "How many boxes reached the market?", composition: { mode: "row" }, blocks: [
    { chart: { type: "column", data: { dataset: "orders.2026" }, alt: "Weekly deliveries in May" } },
    { table: { data: { dataset: "orders.2026" } } },
  ] }],
};
const stops = {
  name: "Morning routes", language: "en-US",
  datasets: { trips: { title: "Saturday routes", columns: ["Stop", { name: "Arrival", type: "date" }, { name: "Boxes", type: "number" }],
    rows: [["North", "2026-05-09", 39], ["West", "2026-05-16", 28]] } },
  slides: [{ title: "Deliveries by stop", blocks: [{ table: { data: { dataset: "trips", fields: ["Stop", "Boxes"] } } }] }],
};

export function dataStudy(kind, id, value, name) {
  const study = { name, language: "en-US" };
  if (kind === "dataset") return { ...study, datasets: { [id]: value }, slides: [{ title: name, blocks: [{ table: { data: { dataset: id } } }] }] };
  if (kind === "data-source") return {
    ...study, datasources: { [id]: value },
    datasets: { sample: { ...structuredClone(deliveries), datasource: id } },
    slides: [{ title: "Illustrative data", blocks: [{ table: { data: { dataset: "sample" } } }] }],
  };
  if (kind !== "variable") throw new Error("Choose a dataset, data source or variable.");
  const type = typeof value === "string" ? "color" : value.type;
  const token = "var:" + id;
  const block = type === "list" ? { list: [token] }
    : type === "image" ? { image: token, alt: "Image variable" }
    : type === "color" ? { text: "Color sample", surface: { fill: token } }
    : type === "url" ? { text: [{ text: "Open link", link: token }] }
    : { text: "{{" + id + "}}" };
  const slides = [{ title: name, blocks: [block] }];
  for (const language of Object.keys(value.translations ?? {})) {
    if (language !== study.language) slides.push({ title: name, language, blocks: [structuredClone(block)] });
  }
  return { ...study, variables: { [id]: value }, ...(typeof value !== "string" && value.value == null ? { template: true } : {}), slides };
}

export const dataStarters = {
  dataset: [["Chart and table", market], ["Selected fields", stops]],
  "data-source": [
    ["Workbook", { ...market, datasources: { "sales.book": { title: "Weekly orders", kind: "xlsx", src: "orders.xlsx", refreshEvery: "P1W" } },
      datasets: { "orders.2026": { ...deliveries, datasource: "sales.book", query: "Orders!A1:B4", version: "May" } } }],
    ["Survey", { ...stops, datasources: { tally: { title: "Driver survey", kind: "csv", license: "CC0-1.0" } },
      datasets: { trips: { ...stops.datasets.trips, datasource: "tally", generator: { type: "human", name: "Dispatch" } } } }],
  ],
  variable: [
    ["Bilingual heading", { name: "Opening hours", language: "en-US", variables: {
      market: { type: "text", label: "Market name", value: "North Market", maxLength: 32, translations: { fr: { value: "Marché du Nord" } } },
    }, slides: [{ title: "{{market}}", blocks: [{ text: "Open Saturdays from 8 am." }] },
      { language: "fr", title: "{{market}}", blocks: [{ text: "Ouvert le samedi à partir de 8 h." }] }] }],
    ["Weekly total", dataStudy("variable", "boxes", { type: "number", value: 1250, label: "Boxes", format: "#,##0" }, "Boxes delivered")],
    ["Packing list", dataStudy("variable", "supplies", { type: "list", label: "Supplies", value: ["Scales", "Labels", "Baskets"] }, "What to bring")],
  ],
  template: [
    ["Pickup notice", { name: "Pickup notice", language: "en-US", template: true, variables: {
      location: { type: "text", label: "Pickup location", example: "Station square" },
      day: { type: "date", label: "Pickup date", example: "2026-05-09" },
    }, slides: [{ title: "Meet us at {{location}}", blocks: [{ text: "Collection date: {{day}}" }] }] }],
    ["Produce box", { name: "Produce box", language: "en-US", template: true, variables: {
      count: { type: "number", label: "Number of farms", example: 3 },
      produce: { type: "list", label: "Produce", example: ["Peas", "Lettuce", "Chard"] },
    }, slides: [{ title: "This week’s box comes from {{count}} farms", blocks: [{ list: ["var:produce"] }] }] }],
  ],
};
