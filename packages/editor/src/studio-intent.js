// The same paths drive the workspace, tour links and pinned library selectors.
export function intentObjects(deck, index, kind) {
  const out = [];
  function add(family, path, value, extra = {}) {
    if ((!kind || kind === family) && value != null) out.push({ family, path, value, ...extra });
  }
  for (const key of ["narrative", "audience", "purpose", "tone", "language"]) {
    const value = deck?.[key];
    if (key === "audience" && Array.isArray(value)) value.forEach((item, i) => add(key, key + "." + i, item));
    else add(key, key, value);
  }
  const slide = deck?.slides?.[index];
  add("language", "slides." + index + ".language", slide?.language);
  for (const owner of ["organization", "speaker"]) {
    const people = deck?.[owner];
    (Array.isArray(people) ? people : [people]).forEach((person, i) => {
      const base = owner + (Array.isArray(people) ? "." + i : "") + ".socials.";
      for (const [platform, handle] of Object.entries(person?.socials ?? {})) {
        add("social-platform", base + platform, { [platform]: handle }, { owner, platform });
      }
    });
  }
  if (Array.isArray(deck?.references)) deck.references.forEach((item, i) => add("reference", "references." + i, item));
  return out;
}

export function intentStudy(kind, value, name, owner = "organization") {
  const deck = { name, language: "en-US", slides: [{ title: "Which route should we try first?",
    text: "The north route reaches six more farms. The south route saves one hour per trip." }] };
  if (kind === "social-platform") {
    deck[owner] = { id: "sample", name: "Market team", socials: value };
    if (owner === "organization") deck.design = { footer: { start: { socials: true } } };
  } else if (kind === "reference") {
    deck.references = [value];
    deck.slides = [{ title: "Where to look next", text: [{ text: "Read the source for more detail.", cite: value.id }] }];
  } else {
    deck[kind] = value;
    if (kind === "language") deck.slides = [{ title: "Weekly deliveries", blocks: [{ metric: { value: 1250, label: "Boxes delivered" } }] }];
  }
  return deck;
}

function examples(kind, pairs) {
  return pairs.map(([name, value, owner]) => [name, intentStudy(kind, value, name, owner)]);
}
function plan(label, ref, points) {
  const deck = intentStudy("narrative", ref, label);
  deck.slides = points.map(([beat, title, text]) => ({ beat, title, text }));
  return [label, deck];
}
export const intentStarters = {
  narrative: [
    plan("A market decision", "scqa", [
      ["situation", "We serve twelve farms", "Two drivers make the Saturday run."],
      ["complication", "Six more farms want in", "Both vans already fill up by noon."],
      ["question", "Where should the new van go?", "Compare coverage and travel time."],
      ["answer", "Try the north route", "Start with a four-week trial."],
      ["key-arguments", "One trip reaches all six farms", "The south route saves time but reaches fewer growers."],
      ["supporting-evidence", "The test run took 95 minutes", "That leaves 25 minutes for loading."],
    ]),
    plan("A market story", "classic-story", [
      ["opening", "The first Saturday", "Five growers shared a van."],
      ["context", "The market grew", "Twelve farms now share two vans."],
      ["villain", "The boxes kept piling up", "We ran out of room before noon."],
      ["despair", "Six growers had to wait", "Another season was about to start."],
      ["hero", "A neighbor offered a van", "We could finally test another route."],
      ["plan", "Try the north route", "Track delivery times for four weeks."],
      ["closing", "Make room for six more farms", "Meet at the market on Saturday."],
    ]),
  ],
  audience: examples("audience", [["Leadership", "executive"], ["Two audiences", [{ id: "board", attentionBudgetMinutes: 15 }, "engineering-team"]]]),
  purpose: examples("purpose", [["Choose a route", { id: "decide", outcome: "Approve one route for a four-week trial." }], ["Explain the options", "inform"]]),
  tone: examples("tone", [["Formal briefing", "formal"], ["Team discussion", { id: "conversational", voiceCues: ["Use short sentences.", "Ask one question at a time."] }]]),
  language: examples("language", [["English", "en-US"], ["Arabic numerals", "ar-SA"], ["Latin digits in Arabic", { bcp47: "ar-SA-u-nu-latn" }]]),
  "social-platform": examples("social-platform", [["Organization footer", { github: "OpenPresentation" }], ["Speaker profile", { linkedin: "example" }, "speaker"]]),
  reference: examples("reference", [["Linked source", { id: "guide", text: "OpenPresentation documentation", link: "https://www.openpresentation.org/" }],
    ["Printed source", { id: "log", text: ["Market team, ", { text: "Saturday route log", italic: true }] }]]),
};
