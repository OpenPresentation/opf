// Data only. Hosts can enumerate routes without loading the editor or renderer.
const shipments = { columns: ["Quarter", "North", "South"], rows: [["Q1", 24, 19], ["Q2", 28, 22], ["Q3", 35, 27], ["Q4", 41, 34]] };
const samples = {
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
};
export const studioKinds = Object.freeze(Object.keys(samples));
export function studioTitle(kind) {
  if (!studioKinds.includes(kind)) throw new Error("Unknown Studio.");
  return kind[0].toUpperCase() + kind.slice(1) + " Studio";
}
export function studioExamples(kind) {
  if (!studioKinds.includes(kind)) throw new Error("Unknown Studio.");
  return samples[kind].map(([label, title, value]) => ({
    label, document: { name: title, language: "en-US", slides: [{ title, blocks: [{ [kind]: structuredClone(value) }] }] },
  }));
}
