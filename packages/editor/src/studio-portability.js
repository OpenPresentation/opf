// Keep host preferences separate from the OPF schema and the presentation's
// authored design. Never pass arbitrary extension data into a host exporter.
export const exportKey = "org.openpresentation.export";
export const exportChoices = {
  reader: ["powerpoint", "keynote"],
  bodyText: ["measured", "native"],
  slideNumberFields: ["live", "static"],
  typefaces: ["selected", "safe"],
  embedFonts: ["none", "open"],
  provenance: ["full", "references-only", false],
};
export function exportPreferences(deck) {
  const value = deck?.extensions?.[exportKey];
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Use an object for the PowerPoint settings.");
  for (const [key, option] of Object.entries(value)) {
    if (!Object.hasOwn(exportChoices, key)) throw Error("Unknown PowerPoint option " + key + ".");
    if (!exportChoices[key].includes(option)) throw Error("For " + key + " choose " + exportChoices[key].join(" or ") + ".");
  }
  return { ...value };
}
export function withExportSettings(deck, settings = { reader: "powerpoint" }) {
  return { ...deck, extensions: { ...deck.extensions, [exportKey]: settings } };
}
export function exportStudy(settings, name = "PowerPoint settings") {
  return withExportSettings({
    name, language: "en-US", design: { fontScheme: "figtree", footer: { end: { text: "Page {{slide.number}}" } } },
    slides: [
      { title: "Three new farms joined the market", text: "On Saturday we ran the northern route for the first time. The new van delivered 125 boxes before noon." },
      { title: "The morning route", items: ["Load the van", "Collect from each farm", "Deliver to the market"] },
    ],
  }, settings);
}

// Icon sets have distinct dependency and licensing rules in Icon Set Studio.
export const catalogFields = Object.freeze({
  themes: "theme", colorSchemes: "colorScheme", fontSchemes: "fontScheme", layouts: "layout",
  audiences: "audience", purposes: "purpose", tones: "tone", narratives: "narrative",
});
export function portabilityObjects(deck, family) {
  const targets = [];
  if (family !== "export") for (const [group, bucket] of Object.entries(deck?.catalogs ?? {})) {
    for (const kind of Object.keys(catalogFields)) {
      for (const [id, value] of Object.entries(bucket?.[kind] ?? {})) {
        const parts = ["catalogs", group, kind, id];
        targets.push({ family: "catalog", path: parts.join("."), parts, group, kind, id, value });
      }
    }
  }
  if (family !== "catalog" && Object.hasOwn(deck?.extensions ?? {}, exportKey)) {
    targets.push({ family: "export", path: "extensions." + exportKey, parts: ["extensions", exportKey], value: deck.extensions[exportKey] });
  }
  return targets;
}

function palette(name, accent1, light1) {
  return { name, accent1, light1, accent2: "#DC8452", dark1: "#152D36" };
}
function market(name, catalog, design) {
  return [name, { name, language: "en-US", catalogs: catalog, design, slides: [{
    title: "Saturday deliveries", blocks: [
      { chart: { type: "column", data: { columns: ["Week", "Boxes"], rows: [["First", 36], ["Second", 52], ["Third", 79]] }, alt: "Box deliveries rose each week." } },
      { text: "Three farms joined the north route in week two." },
    ],
  }] }];
}
export const portabilityStarters = {
  catalog: [
    market("Harbor palette", { custom: { colorSchemes: { harbor: palette("Harbor", "#1B6B89", "#EDF5FA") } } }, { colorScheme: "harbor" }),
    market("Orchard theme", { custom: {
      themes: { orchard: { name: "Orchard", colorScheme: "fruit", fontScheme: "figtree" } },
      colorSchemes: { fruit: palette("Fruit", "#953447", "#FFF6EC") },
    } }, { theme: "orchard" }),
    market("Named catalog", { market: { source: "https://example.org/market", colorSchemes: { sea: palette("Sea", "#16756A", "#EDF9F4") } } }, { colorScheme: "market:sea" }),
  ],
  export: [
    ["Editable PowerPoint", exportStudy({ reader: "powerpoint", bodyText: "measured" }, "Editable PowerPoint")],
    ["For Keynote", exportStudy({ reader: "keynote" }, "For Keynote")],
    ["Open fonts", exportStudy({ reader: "powerpoint", embedFonts: "open" }, "Open fonts")],
  ],
};
