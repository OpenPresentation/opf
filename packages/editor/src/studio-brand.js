// Small self-contained marks, with no fonts or external image requests.
// A logo can be a single asset or shapes with light and dark versions.
export function sampleMark(name, shape = "full", dark = false) {
  const market = name === "Orchard";
  if (!market && name !== "Harbor") throw new Error("Choose a sample mark.");
  const ink = dark ? "#ffffff" : market ? "#095449" : "#173763";
  const mark = market
    ? '<circle cx="42" cy="55" r="31" fill="#f38435"/><path d="M42 25Q7 29 8 4Q38 0 42 25M44 25Q49 0 77 4Q77 28 44 25" fill="' + ink + '"/>'
    : '<path d="M38 5V60H6ZM44 17L77 60H44Z" fill="' + ink + '"/><path d="M6 66H78L61 83H23Z" fill="#269fc4"/>';
  const letters = {
    O: "M12 0Q0 0 0 16T12 32T24 16T12 0Z",
    R: "M0 32V0H12C26 0 26 17 12 17H0M11 17L23 32",
    C: "M22 4Q20 0 12 0Q0 0 0 16T12 32Q20 32 22 28",
    H: "M0 0V32M22 0V32M0 16H22",
    A: "M0 32L12 0L24 32M5 21H19",
    D: "M0 0V32H9Q23 32 23 16T9 0Z",
    B: "M0 0V32H12C27 32 27 16 12 16H0H12C25 16 25 0 12 0Z",
  };
  const word = [...name.toUpperCase()].map((char, i) =>
    '<path transform="translate(' + (i * 35) + ' 0)" d="' + letters[char] + '"/>').join("");
  const width = shape === "icon" ? 88 : 102 + name.length * 35;
  const label = shape === "icon" ? "" : '<g transform="translate(98 30)" stroke="' + ink + '" fill="none" stroke-width="5" stroke-linejoin="round">' + word + '</g>';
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
