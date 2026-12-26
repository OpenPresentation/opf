// Keep one searchable description for every independently reusable Studio.
// The families mirror docs/programs/studios/inventory.md. Descriptions are
// shown with results so someone who knows a task can find its OPF object.
const directory = {
  "Data visuals": {
    chart: "Chart types, axes, series and error bars",
    table: "Cells, headers and color scales",
    metric: "Numbers, deltas, gauges and targets",
  },
  Relationships: {
    diagram: "Nodes, links and hierarchies",
    timeline: "Dates, events and milestones",
  },
  Structure: {
    deck: "Presentations, sections and library bindings",
    slide: "Titles, notes and slide links",
    layout: "Reusable regions and layout records",
    composition: "Rows, columns, grids and spacing",
    group: "Nested blocks and alignment",
  },
  Design: {
    theme: "Variants and inherited styles",
    "color-scheme": "Palette, accents and color roles",
    "font-scheme": "Font pairs and script fallbacks",
    typography: "Title, subtitle and tag styles",
  },
  Decoration: {
    surface: "Cards, padding and rounded corners",
    background: "Slide colors and backdrops",
    fill: "Gradients, patterns and solid colors",
    stroke: "Borders, lines and arrowheads",
    effect: "Shadow, glow, reflection and blur",
  },
  Drawing: {
    shape: "Presets, paths and adjustments",
    connector: "Lines between shapes and anchors",
    icon: "Symbols, marks and SVG import",
    "icon-set": "Collections of reusable icons",
  },
  Content: {
    text: "Paragraphs, rich text and links",
    list: "Bullets, numbering and levels",
    quote: "Quotations and attribution",
    code: "Source code and syntax",
  },
  Media: {
    image: "Crop, fit, focus and masks",
    video: "Playback links and posters",
    embed: "Web pages and static previews",
    asset: "Shared files and portable images",
  },
  Branding: {
    furniture: "Headers, footers and page numbers",
    logo: "Organization marks and variants",
    watermark: "Repeated text or images",
  },
  "Data authoring": {
    dataset: "Typed rows and columns",
    "data-source": "Queries, provenance and versions",
    variable: "Inputs, limits and substitutions",
    template: "Fill a deck with sample values",
  },
  Intent: {
    narrative: "Story beats and slide coverage",
    audience: "Readers and their needs",
    purpose: "Goals and outcomes",
    tone: "Voice and style",
    language: "Locales and translations",
    "social-platform": "Speaker and organization profiles",
    reference: "Citations and sources",
  },
  Portability: {
    catalog: "Records and embedded dependencies",
    export: "PowerPoint, PPTX import and round trips",
  },
};

function normalize(text) {
  return text.toLowerCase().replaceAll("-", " ").trim();
}

const entries = Object.entries(directory).flatMap(([family, records]) =>
  Object.entries(records).map(([kind, description]) => ({
    item: Object.freeze({ family, kind, description }),
    terms: normalize([family, kind, "Studio", description].join(" ")),
  })),
);

export function searchStudios(query = "") {
  const words = normalize(query).split(/\s+/);
  return entries.filter(({ terms }) => words.every((word) => terms.includes(word))).map(({ item }) => item);
}
