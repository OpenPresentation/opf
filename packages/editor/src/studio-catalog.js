// Data only. Hosts can enumerate routes without loading the editor or renderer.
export { searchStudios } from "./studio-directory.js";
import { drawingStarters, drawingStudy } from "./studio-drawings.js";
import { structureStarters } from "./studio-structure.js";
import { dataStarters } from "./studio-data.js";
import { brandStarters, brandStudy } from "./studio-brand.js";
import { iconStarters } from "./studio-icons.js";
import { mediaStarters } from "./studio-media.js";
import { intentStarters } from "./studio-intent.js";
import { portabilityStarters } from "./studio-portability.js";
export { catalogFields, exportKey, exportPreferences, exportStudy, portabilityObjects, withExportSettings } from "./studio-portability.js";
export { intentObjects, intentStudy } from "./studio-intent.js";
export { mediaObjects, studioLandscape } from "./studio-media.js";
export { iconObjects, iconSetStudy } from "./studio-icons.js";
export { brandObjects, brandStudy, sampleMark } from "./studio-brand.js";
export { dataObjects, dataStudy, dataKeys } from "./studio-data.js";
export { structureObjects } from "./studio-structure.js";
export { drawingObjects, drawingStudy, studioDrawingKeys } from "./studio-drawings.js";
const shipments = { columns: ["Quarter", "North", "South"], rows: [["Q1", 24, 19], ["Q2", 28, 22], ["Q3", 35, 27], ["Q4", 41, 34]] };
export const studioDesignKeys = Object.freeze({
  theme: "theme", colorScheme: "color-scheme", fontScheme: "font-scheme",
  title: "typography", subtitle: "typography", tag: "typography", background: "background",
});

// Keep the written key in the pointer. A paragraph and its bullets can share
// one block without either copy pulling in the other's content.
export function proseObjects(deck, index, kind) {
  const targets = [];
  function visit(node, path) {
    if (!node || typeof node !== "object") return;
    for (const key of ["text", "items", "bullets"]) {
      const family = key === "text" ? "text" : "list";
      if ((kind && kind !== family) || node[key] == null || node.shape != null || node.path != null) continue;
      const value = { [key]: node[key] };
      if (family === "list" && node.numbering != null) value.numbering = node.numbering;
      for (const style of ["align", "fontWeight", "caps", "letterSpacing", "lineHeight", "paragraphSpacing"]) {
        if (node[style] != null) value[style] = node[style];
      }
      targets.push({ path: path + "." + key, value, family });
    }
    if (Array.isArray(node.blocks)) node.blocks.forEach((child, i) => visit(child, path + ".blocks." + i));
  }
  visit(deck?.slides?.[index], "slides." + index);
  return targets;
}

// The same, neutral content for side-by-side design comparisons and for reuse.
// No content from the source deck is needed to demonstrate a design field.
export function designStudy(field, value) {
  if (!Object.hasOwn(studioDesignKeys, field)) throw new Error("Unknown design field.");
  return {
    name: "Market deliveries", language: "en-US", design: { [field]: value },
    slides: [{
      tag: "Quarterly review", title: "More farms delivered this year",
      subtitle: "Weekly deliveries to the Saturday market",
      blocks: [
        { chart: { type: "column", data: { columns: [...shipments.columns], rows: shipments.rows.map((row) => [...row]) }, alt: "Both regions delivered more each quarter." } },
        { text: "Three new farms joined the northern route in July. By December, both routes were making more than 30 deliveries a week." },
      ],
    }],
  };
}
const samples = {
  layout: [
    ["Chart beside commentary", "market-split", "row"],
    ["Commentary below chart", "market-stack", "column"],
  ],
  chart: ["column", "line", "bar"].map((type) => [type, "Shipments by region", { type, data: shipments, alt: "Shipments rose in both regions, from 24 to 41 in the north and 19 to 34 in the south." }]),
  diagram: [
    ["Order flow", "Which orders need a review?", { source: "flowchart LR\n  A[Order] --> B{In stock?}\n  B -->|Yes| C[Ship]\n  B -->|No| D[Review]", alt: "An order ships when in stock and otherwise goes to review." }],
    ["Review volume", "Which teams review each other’s work?", { source: "chord\nPlatform,Web,38\nPlatform,Mobile,24\nWeb,Mobile,16\nMobile,Platform,21", alt: "Code reviews between three teams." }],
  ],
  table: [
    ["Regional sales", "Shipments by region", shipments],
    ["Delivery options", "Choose a delivery service", { columns: ["Service", "Arrival", "Price"], rows: [["Standard", "3–5 days", "$4"], ["Priority", "2 days", "$8"], ["Express", "Next day", "$15"]] }],
  ],
  metric: [
    ["Delivery rate", "More orders arrived on time", { value: "96%", label: "On-time deliveries", trend: "up", delta: "+4 pp" }],
    ["Lead time", "Orders ship sooner", { value: 18, unit: "hours", label: "Average lead time", trend: "down" }],
  ],
  timeline: [
    ["Harvest", "From the farm to the roaster", { events: [{ when: "May", what: "Pick cherries" }, { when: "June", what: "Wash and dry" }, { when: "August", what: "Ship beans" }, { when: "September", what: "Roast" }] }],
    ["Exhibition", "Opening a new exhibition", { events: [{ when: "Week 1", what: "Select works" }, { when: "Week 2", what: "Install exhibits" }, { when: "Week 3", what: "Open to visitors" }] }],
  ],
  quote: [
    ["Library feedback", "A quiet place between classes", { text: "The reading room is the one place I can hear myself think.", attribution: "Sam", role: "Student" }],
    ["Design review", "What makes a useful map?", { text: "Start with the moment someone needs to make a turn.", attribution: "Robin", role: "Designer" }],
  ],
  code: [
    ["JavaScript", "Count the items in each shipment", { language: "js", filename: "items.js", source: "const items = orders.map(order => order.items.length);\nconsole.log(items);" }],
    ["Python", "Find the largest order", { language: "python", filename: "orders.py", source: "orders = [18, 31, 12, 27]\nprint(max(orders))" }],
  ],
  text: [
    ["Emphasis", "When to pick up your order", { text: [{ text: "Saturday", bold: true }, " from 8 am to noon at the farm stand."] }],
    ["Plain paragraph", "A shorter route", { text: "Three farms now share one van. The new route saves 42 miles each Saturday." }],
    ["Linked text", "Where the slides come from", { text: ["See the ", { text: "OpenPresentation guide", link: "https://www.openpresentation.org/", underline: true }, " for examples."] }],
  ],
  list: [
    ["Packing order", "Pack the boxes", { items: ["Check the order", "Weigh the produce", "Label each box"], numbering: "arabic" }],
    ["Nested bullets", "At the farm stand", { bullets: ["Before opening", { text: "Set out the signs", level: 1 }, { text: "Check the scale", level: 1 }, "Meet the first customers"] }],
    ["Mixed markers", "The Saturday route", { items: [["Load ", { text: "chilled boxes", italic: true }], { text: "Keep them upright", level: 1 }, "Deliver to the market"], numbering: [{ style: "roman-upper", start: 3 }, "none"] }],
  ],
  background: [
    ["Paper", "background", { type: "solid", color: "#F5F0E9" }],
    ["Theme slot", "background", "light2"],
    ["Morning sky", "background", { type: "gradient", gradient: { angle: 90, stops: [{ position: 0, color: "#D6EAF6" }, { position: 1, color: "#FFF5DE" }] } }],
    ["Fine diagonal", "background", { type: "pattern", pattern: { preset: "ltUpDiag", foregroundColor: "#CBD8DD", backgroundColor: "#F8FAFA" } }],
  ],
  surface: [
    ["Rounded card", "A week at the market", { preset: "card", radius: 18, padding: 24 }],
    ["Soft background", "A week at the market", { fill: "light2", padding: 36, radius: 6 }],
  ],
  theme: ["studio", "night", "gazette"].map((id) => [id, "theme", id]),
  "color-scheme": ["studio", "corporate-blue", "gazette"].map((id) => [id, "colorScheme", id]),
  "font-scheme": ["figtree", "lora-figtree", "redhat"].map((id) => [id, "fontScheme", id]),
  typography: [
    ["Strong heading", "title", { fontSize: 48, fontWeight: 700, align: "start" }],
    ["Centered heading", "title", { fontSize: 44, fontWeight: 500, align: "center" }],
    ["Small caps", "tag", { fontWeight: 600, caps: "small", letterSpacing: 0.05 }],
  ],
  ...drawingStarters,
  ...structureStarters,
  ...dataStarters,
  ...brandStarters,
  ...iconStarters,
  ...mediaStarters,
  ...intentStarters,
  ...portabilityStarters,
};
export const studioKinds = Object.freeze(Object.keys(samples));
export function studioTitle(kind) {
  if (!studioKinds.includes(kind)) throw new Error("Unknown Studio.");
  return kind.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ") + " Studio";
}
export function studioExamples(kind) {
  if (!studioKinds.includes(kind)) throw new Error("Unknown Studio.");
  if ([dataStarters, iconStarters, mediaStarters, intentStarters, portabilityStarters].some(group => Object.hasOwn(group, kind))) return samples[kind].map(([label, document]) => ({ label, document: structuredClone(document) }));
  if (Object.hasOwn(brandStarters, kind)) return samples[kind].map(([label, key, value]) => ({ label, document: brandStudy(key, structuredClone(value), label) }));
  if (Object.hasOwn(structureStarters, kind)) return samples[kind].map(([label, ...slides]) => ({
    label, document: { name: label, language: "en-US", slides: structuredClone(slides) },
  }));
  return samples[kind].map(([label, title, value]) => {
    if (Object.hasOwn(drawingStarters, kind)) return { label, document: drawingStudy(kind, value) };
    if (kind === "layout") {
      const record = { name: label, direction: "column", regions: [
        { name: "title" },
        { direction: value, regions: [
          { name: "results", accepts: ["chart"], size: 65, max: 1 },
          { name: "analysis", accepts: ["text"], size: 35, max: 1 },
        ] },
      ] };
      const { slides: [slide] } = designStudy("theme", "studio");
      const [chart, text] = slide.blocks;
      return { label, document: {
        name: label, language: "en-US", catalogs: { custom: { layouts: { [title]: record } } },
        slides: [{ layout: title, title: slide.title, blocks: [{ region: "results", ...chart }, { region: "analysis", ...text }] }],
      } };
    }
    if (studioDesignKeys[title] === kind) return { label, document: designStudy(title, structuredClone(value)) };
    const block = kind === "text" || kind === "list" ? structuredClone(value) : { [kind]: structuredClone(value) };
    if (kind === "surface") block.text = "Saturday deliveries start at 8 am. Pick up your order at the farm stand before noon.";
    return { label, document: { name: title, language: "en-US", slides: [{ title, blocks: [block] }] } };
  });
}
