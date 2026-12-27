// Small self-contained marks, with no fonts or external image requests.
// A logo can be a single asset or shapes with light and dark versions.
export function sampleMark(name, shape = "full", dark = false) {
  const market = name === "Orchard";
  if (!market && name !== "Harbor") throw new Error("Choose a sample mark.");
  const ink = dark ? "#ffffff" : market ? "#095449" : "#173763";
  const mark = market
    ? '<circle cx="42" cy="55" r="31" fill="#f38435"/><path d="M42 25Q7 29 8 4Q38 0 42 25M44 25Q49 0 77 4Q77 28 44 25" fill="' + ink + '"/>'
    : '<path d="M38 5V60H6ZM44 17L77 60H44Z" fill="' + ink + '"/><path d="M6 66H78L61 83H23Z" fill="#269fc4"/>';
  // One path for the word: each letter starts at its own place and is relative from there, which keeps the file under the length
  // the check asks to move to `assets`.
  const letters = {
    O: [12, 0, "q-12 0-12 16t12 16 12-16-12-16z"],
    R: [0, 32, "v-32h12c14 0 14 17 0 17h-12m11 0l12 15"],
    C: [22, 4, "q-2-4-10-4-12 0-12 16t12 16q8 0 10-4"],
    H: [0, 0, "v32m22-32v32m-22-16h22"],
    A: [0, 32, "l12-32 12 32m-19-11h14"],
    D: [0, 0, "v32h9q14 0 14-16t-14-16z"],
    B: [0, 0, "v32h12c15 0 15-16 0-16h-12 12c13 0 13-16 0-16z"],
  };
  const word = [...name.toUpperCase()].map((char, i) => {
    const [x, y, path] = letters[char];
    return "M" + (i * 35 + x) + " " + y + path;
  }).join("");
  const width = shape === "icon" ? 88 : 102 + name.length * 35;
  const label = shape === "icon" ? "" : '<g transform="translate(98 30)" stroke="' + ink + '" fill="none" stroke-width="5" stroke-linejoin="round"><path d="' + word + '"/></g>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="92" viewBox="0 0 ' + width + ' 92">' + mark + label + '</svg>';
  return { src: "data:image/svg+xml;base64," + btoa(svg), mediaType: "image/svg+xml", alt: name + " " + shape };
}

export function brandObjects(deck, index, family) {
  const result = [];
  const org = deck?.organization;
  if ((!family || family === "logo") && org) {
    (Array.isArray(org) ? org : [org]).forEach((item, i) => {
      if (item?.logo != null) result.push({ family: "logo", path: Array.isArray(org) ? "organization." + i + ".logo" : "organization.logo",
        value: item.logo, organization: i });
    });
  }
  for (const [owner, path] of [[deck?.slides?.[index], "slides." + index + ".design."], [deck, "design."]]) {
    for (const key of ["header", "footer", "watermark"]) {
      const kind = key === "watermark" ? key : "furniture";
      if ((!family || family === kind) && owner?.design?.[key] != null) {
        result.push({ family: kind, path: path + key, value: owner.design[key], key });
      }
    }
  }
  return result;
}

export function brandStudy(key, value, name) {
  const base = { name, language: "en-US" };
  if (key === "logo") return { ...base, organization: { id: "sample", name, logo: value },
    slides: [{ title: name, subtitle: "Seasonal collection" }, { title: name, subtitle: "After hours", design: { theme: "night" } }] };
  if (!["header", "footer", "watermark"].includes(key)) throw new Error("Unknown brand setting.");
  return { ...base, design: { [key]: value }, slides: [
    { section: "Harvest", title: "The first fruit of the season", blocks: [{ text: "Apricots and early cherries arrive this week." }] },
    { section: "Delivery", title: "Saturday pickup", blocks: [{ text: "Find the farm stand by the north gate from 8 am to noon." }] },
  ] };
}

export const brandStarters = {
  furniture: [
    ["Page numbers", "footer", { start: { text: "Orchard growers" }, end: { text: "{{slide.number}} / {{deck.slideCount}}" }, fontSize: 16 }],
    ["Section and date", "header", { start: { text: "{{slide.section}}" }, end: { date: "2026-05-09" }, fontWeight: 700 }],
  ],
  watermark: [
    ["Draft", "watermark", { text: "DRAFT", opacity: 0.12 }],
    ["Review", "watermark", { text: "IN REVIEW", opacity: 0.08 }],
    ["Orchard stamp", "watermark", { src: sampleMark("Orchard").src, opacity: 0.15 }],
  ],
  logo: ["Orchard", "Harbor"].map((name) => [name, "logo", {
    full: { onLight: sampleMark(name), onDark: sampleMark(name, "full", true) },
    icon: sampleMark(name, "icon"),
  }]),
};
