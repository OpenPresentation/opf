/**
 * The hand-written `fix` and example of the accessibility and layout rules, for `explain` (`finding-text-explain.ts`). Internal module.
 */
import { CHART, type ExplainDetail, ex } from "./finding-text-explain-util.js";

const WHITE = { background: { type: "solid", color: "#FFFFFF" } };
const ROADMAP = { name: "Roadmap", overflowRegion: "timeline", regions: [{ name: "title" }, { direction: "row", regions: [{ name: "timeline", accepts: ["timeline"], max: 1 }, { name: "notes", accepts: ["text", "list"], flow: "column" }] }] };
const TIMELINE = { timeline: { events: [{ when: "Q1", what: "Pilot" }, { when: "Q2", what: "Launch" }] } };
const SERIES = (count: number) => ({ columns: ["Quarter", ...Array.from({ length: count }, (_, i) => `S${i + 1}`)], rows: [["Q1", ...Array.from({ length: count }, (_, i) => i + 1)]] });
const LONG_ITEMS = [
  "Enterprise renewals slipped by three weeks in the northern region after the pricing change",
  "Two of the five largest accounts asked for a phased rollout before they commit to the upgrade",
  "Support tickets about the migration tool doubled once the self-serve flow went live in May",
  "The partner channel closed fewer deals than planned because enablement started a quarter late",
  "Hiring for the platform team is behind plan, and two senior roles have been open since March",
  "Cloud spend rose faster than usage, mostly from idle staging environments left running overnight",
];

export const AUDIT_EXPLAIN: Readonly<Record<string, ExplainDetail>> = {
  "opf/text-contrast": ex(
    "Pick a text color with enough contrast against the background (3:1 for large text, 4.5:1 for normal text), or remove the color override so the theme chooses a readable one. The background is what is drawn under the text: a card or emphasis surface, a solid or gradient shape with `layer: \"back\"` that covers the text (its fill composited over the slide by its alpha and opacity; a shape that only overlaps the text counts both colors), else the slide. A fill the check cannot read, such as a picture, is not judged. Colored runs inside `text`, lists and quotes are judged the same way.",
    { design: WHITE, slides: [{ title: "Results", text: [{ text: "Faint note", color: "#CCCCCC" }] }] },
    { design: WHITE, slides: [{ title: "Results", text: [{ text: "Readable note", color: "text" }] }] },
  ),
  "opf/text-on-image": ex(
    "Without an overlay, core draws a scrim behind text on a picture so it reads at 4.5:1 and notes it here. With the scrim turned off (`overlay: \"none\"`), add a full-frame overlay to the background image, or put the text on a solid or gradient background or a card, so contrast does not depend on the picture.",
    { design: WHITE, slides: [{ title: "Welcome", design: { background: { type: "image", src: "https://example.com/hero.jpg", overlay: "none" } } }] },
    { design: WHITE, slides: [{ title: "Welcome", design: { background: { type: "image", src: "https://example.com/hero.jpg", overlay: { color: "#FFFFFF", opacity: 1 } } } }] },
  ),
  "opf/missing-alt-text": ex(
    "Describe the picture in `alt`, or write `alt: \"\"` when it is only decoration.",
    { title: "Team", image: "https://example.com/team.png" },
    { title: "Team", image: { src: "https://example.com/team.png", alt: "The team at the 2026 offsite" } },
  ),
  "opf/poor-alt-text": ex(
    "Write what a person who cannot see the picture needs to know, in plain words and without a leading \"image of\".",
    { title: "Team", image: { src: "https://example.com/team.png", alt: "IMG_2041.png" } },
    { title: "Team", image: { src: "https://example.com/team.png", alt: "Five people around a whiteboard" } },
  ),
  "opf/missing-slide-title": ex(
    "Give the slide a `title`. Screen reader users find slides by title, and PowerPoint's outline uses it.",
    { text: "Revenue grew in every quarter." },
    { title: "Revenue grew", text: "Revenue grew in every quarter." },
  ),
  "opf/duplicate-slide-title": ex(
    "Give each slide a title that tells it apart, for example by adding the part of the story it covers.",
    { slides: [{ title: "Results", text: "Q1" }, { title: "Results", text: "Q2" }] },
    { slides: [{ title: "Results: Q1", text: "Q1" }, { title: "Results: Q2", text: "Q2" }] },
  ),
  // RR-105: cards side by side (a picture over a name) read card by card, so the example is a layout that draws the body above the title.
  "opf/reading-order": ex(
    "Reorder or regroup the blocks so the order they are read in follows the order they appear in, or choose a layout that puts the title first.",
    { catalogs: { custom: { layouts: { upside: { name: "Upside", direction: "column", regions: [{ name: "body", accepts: ["text"], role: "primary" }, { name: "title" }] } } } }, slides: [{ layout: "upside", title: "Results", text: "Revenue grew in every region." }] },
    { catalogs: { custom: { layouts: { upside: { name: "Upside", direction: "column", regions: [{ name: "title" }, { name: "body", accepts: ["text"], role: "primary" }] } } } }, slides: [{ layout: "upside", title: "Results", text: "Revenue grew in every region." }] },
  ),
  "opf/link-text": ex(
    "Make the link text say where the link goes, for example the name of the page or file.",
    { title: "Report", text: ["Read the report: ", { text: "click here", link: "https://example.com/report" }] },
    { title: "Report", text: ["Read ", { text: "the 2026 annual report (PDF)", link: "https://example.com/report" }] },
  ),
  "opf/chart-color-only": ex(
    "Show fewer series, choose more distinct colors, or add data labels or a direct legend so the chart does not depend on telling colors apart.",
    { title: "Trend", chart: { type: "line", alt: "Fourteen series", data: SERIES(14) } },
    { title: "Trend", chart: { type: "line", alt: "Two series", data: SERIES(2) } },
  ),
  "opf/chart-color-contrast": ex(
    "Use a color with at least 3:1 contrast against what the chart stands on (the slide background, or the card of a chart in a card), set `colorContrast` to `adjust`, or remove `colors` to use the palette.",
    { title: "Revenue", chart: { ...CHART, colors: ["#F4F0FF"] } },
    { title: "Revenue", chart: { ...CHART, colors: ["accent1"] } },
  ),
  "opf/chart-color-unresolved": ex(
    "Use a color that resolves: a hex color, a scheme color such as `accent2`, or the id of a color variable the deck defines (`var:<id>`).",
    { title: "Revenue", chart: { ...CHART, colors: ["var:missing"] } },
    { title: "Revenue", chart: { ...CHART, colors: ["accent1"] } },
  ),
  "opf/chart-text-alternative": ex(
    "Write the message the chart carries in `alt`, or add a subtitle, text or table beside it that states what it shows.",
    { title: "Revenue", chart: { type: "column", data: CHART.data } },
    { title: "Revenue", chart: { type: "column", alt: "Revenue rose from 12 to 15 million between Q1 and Q2.", data: CHART.data } },
  ),
  "opf/missing-language": ex(
    "Set the deck's `language` to a BCP 47 tag such as `en-US`. It chooses fonts, text direction and the proofing language, and screen readers pronounce the text with it.",
    { slides: [{ title: "Welcome" }] },
    { language: "en-US", slides: [{ title: "Welcome" }] },
  ),
  "opf/chart-option-adapted": ex(
    "Remove the option, or choose a chart type that can show it. Every engine draws the adapted result.",
    { title: "Share", chart: { type: "pie", alt: "Share by region", data: { columns: ["Region", "Share"], rows: [["EMEA", 60], ["APAC", 40]] }, axisTitles: { value: "Share" } } },
    { title: "Share", chart: { type: "pie", alt: "Share by region", data: { columns: ["Region", "Share"], rows: [["EMEA", 60], ["APAC", 40]] } } },
  ),
  "opf/text-overflow": ex(
    "Shorten the text, give it more space (fewer blocks, a different composition) or split the slide. Raising the readable minimum makes it worse.",
    { title: "Notes", composition: { minFontSizePx: 16 }, blocks: [{ text: "word ".repeat(900).trim() }] },
    { title: "Notes", blocks: [{ text: "The three points that matter." }, { text: "More" }] },
  ),
  "opf/unresolved-content": ex(
    "Supply what the message asks for (for example the organization logo a picture bullet needs), or remove the setting that cannot be honored.",
    { design: { list: { bullet: "image" } }, slides: [{ title: "Steps", items: ["One", "Two"] }] },
    { slides: [{ title: "Steps", items: ["One", "Two"] }] },
  ),
  "opf/layout-failed": ex(
    "Fix the composition setting or the content structure the message names. The checks that need the layout are skipped for that slide until it can be laid out.",
    { catalogs: { custom: { layouts: { broken: { name: "Broken", regions: [{ name: "title" }], composition: { padding: 5 } } } } }, slides: [{ title: "Welcome", layout: "broken" }] },
    { catalogs: { custom: { layouts: { broken: { name: "Broken", regions: [{ name: "title" }] } } } }, slides: [{ title: "Welcome", layout: "broken" }] },
  ),
  "opf/min-font-size": ex(
    "Raise the font size to the readable minimum or more, or shorten the text so it can be drawn larger.",
    { title: "Notes", text: [{ text: "Tiny print", fontSize: 8 }] },
    { title: "Notes", text: [{ text: "Readable print", fontSize: 14 }] },
  ),
  "opf/region-unknown": ex(
    "Pin the block to a region the layout has, or remove `region` so the block is placed by its kind.",
    { catalogs: { custom: { layouts: { roadmap: ROADMAP } } }, slides: [{ layout: "roadmap", blocks: [{ region: "timelin", ...TIMELINE }] }] },
    { catalogs: { custom: { layouts: { roadmap: ROADMAP } } }, slides: [{ layout: "roadmap", blocks: [{ region: "timeline", ...TIMELINE }] }] },
  ),
  "opf/region-kind": ex(
    "Pin the block to a region that accepts its kind, or remove `region`.",
    { catalogs: { custom: { layouts: { roadmap: ROADMAP } } }, slides: [{ layout: "roadmap", blocks: [{ region: "timeline", text: "Note" }] }] },
    { catalogs: { custom: { layouts: { roadmap: ROADMAP } } }, slides: [{ layout: "roadmap", blocks: [{ region: "notes", text: "Note" }] }] },
  ),
  "opf/icon-dropped": ex(
    "Put the icon on an entry, metric or group it can mark (a first-level entry of an unnumbered list), or give the slide room for its chips.",
    { catalogs: { custom: { iconSets: { brand: { name: "Brand", license: "MIT", copyright: "Copyright (c) 2026 Example", viewBox: [0, 0, 24, 24], style: "stroke", icons: { star: "M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z" } } } } }, slides: [{ title: "Steps", items: [{ text: "Sign up", icon: "brand:star" }, { text: "Invite the team" }], numbering: "arabic" }] },
    { catalogs: { custom: { iconSets: { brand: { name: "Brand", license: "MIT", copyright: "Copyright (c) 2026 Example", viewBox: [0, 0, 24, 24], style: "stroke", icons: { star: "M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z" } } } } }, slides: [{ title: "Steps", items: [{ text: "Sign up", icon: "brand:star" }, { text: "Invite the team" }] }] },
  ),
  "opf/rule-not-drawn": ex(
    "Give the slide a title, or remove its `design.title.rule`; a rule above the title gives way to a tag, so put it below the title instead.",
    { text: "Three regions go live in March.", design: { title: { rule: "below" } } },
    { title: "Plan", text: "Three regions go live in March.", design: { title: { rule: "below" } } },
  ),
  "opf/icon-chip-adapted": ex(
    "Give the block more room, or remove the icon's `size` so the chip follows its text. A fill or glyph color must be a color of the deck, and a multicolor icon draws without a chip.",
    { catalogs: { custom: { iconSets: { brand: { name: "Brand", license: "MIT", copyright: "Copyright (c) 2026 Example", viewBox: [0, 0, 24, 24], style: "stroke", icons: { star: "M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z" } } } } }, slides: [{ title: "Why us", items: [{ text: "Rated first by teams", icon: "brand:star" }, { text: "Ships every day", icon: "brand:star" }, { text: "Answers within an hour", icon: "brand:star" }], design: { icon: { size: 400 } } }] },
    { catalogs: { custom: { iconSets: { brand: { name: "Brand", license: "MIT", copyright: "Copyright (c) 2026 Example", viewBox: [0, 0, 24, 24], style: "stroke", icons: { star: "M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z" } } } } }, slides: [{ title: "Why us", items: [{ text: "Rated first by teams", icon: "brand:star" }, { text: "Ships every day", icon: "brand:star" }, { text: "Answers within an hour", icon: "brand:star" }] }] },
  ),
  "opf/heading-gap-ignored": ex(
    "Give the slide a heading over its body, or remove `headingGap`: it is the space between the heading group and the body.",
    { blocks: [{ text: "Riders wait longest at transfers." }, { text: "Evening service runs every fifteen minutes." }], composition: { headingGap: 0.02 } },
    { title: "What riders told us", blocks: [{ text: "Riders wait longest at transfers." }, { text: "Evening service runs every fifteen minutes." }], composition: { headingGap: 0.02 } },
  ),
  "opf/shape-off-slide": ex(
    "Write `x` and `y` as fractions of the slide (0.7 for 70%), so at least part of the shape is on it; a shape may hang over an edge.",
    { title: "Plan", text: "Three regions go live in March.", shapes: [{ shape: "rect", text: "Draft", x: 70, y: 10, width: 0.2, height: 0.1 }] },
    { title: "Plan", text: "Three regions go live in March.", shapes: [{ shape: "rect", text: "Draft", x: 0.7, y: 0.1, width: 0.2, height: 0.1 }] },
  ),
  "opf/block-size-clamped": ex(
    "Ask for a size the cell holds (or a fraction of the cell, up to 1), or give the block a larger cell.",
    { title: "Route", blocks: [{ shape: "rightArrow", size: { widthPx: 1200 }, text: "Ship" }, { text: "The route ends at the dock." }] },
    { title: "Route", blocks: [{ shape: "rightArrow", size: { width: 0.6 }, text: "Ship" }, { text: "The route ends at the dock." }] },
  ),
  "opf/chart-label-collision": ex(
    "Set the line where a bar or the area leaves room beside it at one of its ends, or give each reference its own value, so its label has a free place.",
    { title: "Results", chart: { type: "column", data: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12], ["Q2", 18], ["Q3", 22], ["Q4", 26]] }, referenceLines: [{ value: 6, label: "Floor" }] } },
    { title: "Results", chart: { type: "column", data: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12], ["Q2", 18], ["Q3", 22], ["Q4", 26]] }, referenceLines: [{ value: 15, label: "Floor" }] } },
  ),
  "opf/timeline-period-short": ex(
    "Give the timeline more room, or make its shortest period longer relative to the others.",
    { slides: [{ title: "Plan", timeline: { events: [{ when: "Day 1", what: "Kickoff", duration: 1 }, { when: "Year 3", what: "Delivery", duration: 1000 }] } }] },
    { slides: [{ title: "Plan", timeline: { events: [{ when: "Day 1", what: "Kickoff", duration: 1 }, { when: "Year 3", what: "Delivery", duration: 3 }] } }] },
  ),
  "opf/diagram-highlight-adapted": ex(
    "Highlight a diagram that takes a highlight (a flowchart, graph, sankey, venn, chord, circle packing, arc or tile map), or remove the highlight.",
    { title: "Order flow", diagram: { source: "sequenceDiagram\n  Client->>API: Order\n  API-->>Client: Receipt", highlight: { nodes: ["API"] } } },
    { title: "Order flow", diagram: { source: "flowchart LR\n  Client --> API --> Receipt", highlight: { nodes: ["API"] } } },
  ),
  "opf/arrangement-adapted": ex(
    "Give a matrix exactly four short entries, or choose another layout for another count.",
    { catalogs: { custom: { layouts: { quad: { name: "Quad", regions: [{ name: "title" }, { name: "quadrants", accepts: ["list"], max: 1, arrangement: "matrix" }] } } } }, slides: [{ layout: "quad", title: "Markets", items: ["North", "South", "East"] }] },
    { catalogs: { custom: { layouts: { quad: { name: "Quad", regions: [{ name: "title" }, { name: "quadrants", accepts: ["list"], max: 1, arrangement: "matrix" }] } } } }, slides: [{ layout: "quad", title: "Markets", items: ["North", "South", "East", "West"] }] },
  ),
  "opf/region-full": ex(
    "Pin the block to another region with room, or remove `region` so it is placed by its kind.",
    { catalogs: { custom: { layouts: { roadmap: ROADMAP } } }, slides: [{ layout: "roadmap", blocks: [{ region: "timeline", ...TIMELINE }, { region: "timeline", ...TIMELINE }] }] },
    { catalogs: { custom: { layouts: { roadmap: ROADMAP } } }, slides: [{ layout: "roadmap", blocks: [{ region: "timeline", ...TIMELINE }] }] },
  ),
  "opf/layout-unplaced": ex(
    "Paginate the slide, choose a layout with more room, pin the block to a region with room, or remove a block.",
    { catalogs: { custom: { layouts: { roadmap: ROADMAP } } }, slides: [{ layout: "roadmap", blocks: [{ ...TIMELINE }, { ...TIMELINE }] }] },
    { catalogs: { custom: { layouts: { roadmap: ROADMAP } } }, slides: [{ layout: "roadmap", blocks: [{ ...TIMELINE }] }] },
  ),
  "opf/furniture-wraps": ex(
    "Shorten the header or footer text, or move part of it to another zone. Headers and footers should fit on two lines.",
    { design: { footer: { start: { text: "A footer that keeps going and going and going and going and going and going and going and going and going and going and going and going" }, center: { text: "Confidential" }, end: { text: "{{slide.number}}" } } }, slides: [{ title: "Welcome" }] },
    { design: { footer: { start: { text: "Acme, confidential" }, end: { text: "{{slide.number}}" } } }, slides: [{ title: "Welcome" }] },
  ),
  "opf/font-outside-scheme": ex(
    "Remove `fontFamily` so the text uses the scheme font, or add the family to the deck's font scheme so it follows scheme changes.",
    { design: { fontScheme: "aptos" }, slides: [{ title: "Notes", text: [{ text: "Hand-set", fontFamily: "Comic Sans MS" }] }] },
    { design: { fontScheme: "aptos" }, slides: [{ title: "Notes", text: [{ text: "Hand-set" }] }] },
  ),
  "opf/image-resolution": ex(
    "Use an image with more pixels for the size it is shown at (about 96 per inch), or show it smaller.",
    { title: "Team", image: { src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAABkAAAAAAAAAAAA", alt: "Team" } },
    { title: "Team", image: { src: "https://example.com/team-2400x1350.png", alt: "Team" } },
  ),
  "opf/text-shrunk": ex(
    "Split the slide (`opf paginate`), move detail to the speaker notes, or shorten the text, so it is drawn near its role size.",
    { slides: [{ title: "Findings", blocks: [{ items: LONG_ITEMS }, { items: LONG_ITEMS }, { items: LONG_ITEMS }] }] },
    { slides: [{ title: "Findings", items: LONG_ITEMS.slice(0, 3) }, { title: "Findings (continued)", items: LONG_ITEMS.slice(3) }] },
  ),
  "opf/word-split": ex(
    "Give the block more width (fewer blocks side by side, a stacked layout), set a smaller size, or use a shorter word, so no line ends inside a word or a number.",
    { slides: [{ title: "Themes", composition: { mode: "row" }, blocks: [{ text: "Internationalization" }, { text: "Institutionalization" }, { text: "Telecommunications" }, { text: "Counterintelligence" }, { text: "Interoperability" }, { text: "Misunderstandings" }] }] },
    { slides: [{ title: "Themes", items: ["Internationalization", "Institutionalization", "Telecommunications", "Counterintelligence", "Interoperability", "Misunderstandings"] }] },
  ),
  "opf/variable-overflow": ex(
    "Shorten the value, or raise the limit (`maxLength`, `maxLines`, `maxItems`) in the variable's declaration if the slide has the room. The limit is the room the template was designed for; the deck still draws.",
    { variables: { headline: { type: "text", value: "A headline that runs well past the room the template has for it", maxLength: 24 } }, slides: [{ title: "{{headline}}" }] },
    { variables: { headline: { type: "text", value: "A short headline", maxLength: 24 } }, slides: [{ title: "{{headline}}" }] },
  ),
  "opf/title-slide-style-ignored": ex(
    "Move the keys into `design.title` (and `design.subtitle`) on this slide, or remove `design.titleSlide`: it styles only a title slide, a slide whose layout record says `type: \"title\"` or `type: \"section\"`, such as a cover, a section or a closing.",
    { title: "Revenue grew in every region", items: ["North", "South"], design: { titleSlide: { title: { fontSize: 44 } } } },
    { title: "Revenue grew in every region", items: ["North", "South"], design: { title: { fontSize: 44 } } },
  ),
  "opf/design-precedence": ex(
    "Decide per key: to keep the deck's value on those slides, write it in their own design; to take the layout's value, leave the deck as it is (or remove the deck's key if no slide should take it). A deck written for OPF 0.37 or earlier: `opf fix --written-for 0.37` writes every such value.",
    { design: { surface: "none" }, slides: [{ layout: "two-column", title: "Plans", blocks: [{ text: "Basic" }, { text: "Pro" }] }] },
    { design: { surface: "none" }, slides: [{ layout: "two-column", title: "Plans", blocks: [{ text: "Basic" }, { text: "Pro" }], design: { surface: "none" } }] },
  ),
  "opf/centered-body": ex(
    "Align paragraphs and lists to the start edge (`align: \"start\"`), and keep centering for titles, numbers and one- or two-line statements.",
    { title: "Why now", items: LONG_ITEMS.slice(0, 3), design: { align: "center" } },
    { title: "Why now", items: LONG_ITEMS.slice(0, 3), design: { align: "start" } },
  ),
  "opf/tight-spacing": ex(
    "Keep the default spacing, or raise `composition.gap` and `composition.padding`, so blocks stand at least 0.25 in apart and 0.5 in from the slide edge.",
    { title: "Two options", composition: { gap: 0.01 }, blocks: [{ text: "Build the platform in house." }, { text: "Buy a hosted service." }] },
    { title: "Two options", blocks: [{ text: "Build the platform in house." }, { text: "Buy a hosted service." }] },
  ),
  "opf/layout-monotony": ex(
    "Give the slides the layouts their content asks for (a comparison, a chart, a statement, a picture), or merge or split them so one arrangement does not repeat four times in a row.",
    { slides: ["Hiring", "Budget", "Roadmap", "Risks"].map((title) => ({ title, layout: "list", items: ["One point", "Another point"] })) },
    { slides: [...["Hiring", "Budget", "Roadmap"].map((title) => ({ title, layout: "list", items: ["One point", "Another point"] })), { title: "Risks", layout: "statement", text: "One risk matters." }] },
  ),
  "opf/background-monotony": ex(
    "Change the ground at least every seven slides: a section, statement or quote slide (their layouts draw on the accent or the deck's surface), a picture that fills the slide (`cover-split`, `section-picture`), or a dark or tint `design.variant` (`dark1`, `light2`) on one slide of the run.",
    { slides: ["Hiring", "Budget", "Roadmap", "Risks", "Pricing", "Support", "Partners", "Asks"].map((title) => ({ title, items: ["One point", "Another point"] })) },
    { slides: [...["Hiring", "Budget", "Roadmap", "Risks"].map((title) => ({ title, items: ["One point", "Another point"] })), { title: "Part two", layout: "section" }, ...["Pricing", "Support", "Partners"].map((title) => ({ title, items: ["One point", "Another point"] }))] },
  ),
};
