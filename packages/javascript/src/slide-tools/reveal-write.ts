// toReveal: an OPF deck as a reveal.js page. Internal module of `@openpresentation/opf/reveal`.
import type { Obj } from "../convert/shared.js";
import type { RevealPlace } from "../reveals.js";
import type { Presentation } from "../types.js";
import { escapeHtml } from "./page.js";
import { fromReveal } from "./reveal-read.js";
import { type Composed, type Tool, type ToSlideToolOptions, type ToSlideToolResult, compose, facts, safeJson, sheet, zones } from "./write.js";

export interface ToRevealOptions extends ToSlideToolOptions {
  /** Where reveal.js is, such as `reveal.js/dist` for a copy beside the page. Default: version 6.0.2 on the jsDelivr network, each file checked by its hash. */
  revealPath?: string;
}

const NETWORK = "https://cdn.jsdelivr.net/npm/reveal.js@6.0.2/dist";
const HASHES: Record<string, string> = {
  "reset.css": "eEwBkZrOoy1kAZn00sDVAezj2h5GAr6zv/XHy9KFt+7ios1iEkSMZObfrISpChg5",
  "reveal.css": "rKClnwfQQ2b7LYSOAhRvm5m4LS7QKciQTAXBpVvr30y6oGB+ZBBXlpDnvFqlv5Eu",
  "reveal.js": "UilXW7W77EPIY5TmQGBrjhBPcfX40NqGwuIC8DGs6OeGTCxKy36B+DiOXtfqgk9S",
  "plugin/notes.js": "XUVoTb/UbE06yoCUaqswCPKSUvPq3q4heijGsemnUSS/JEgW1lNnK0rKlNwjuz7O",
  "plugin/highlight.js": "Hu5Et6ig8WykZO/HryhvXlqMZc6g2Fcp+UnHZWh+IbbV1Y6ZdJ6R6f+sYcaKVlNx",
  "plugin/highlight/monokai.css": "0rrWATPYzlkqxkUhsXu1QkrO6K3rq4d6FqJQhcCJ7jQcZhb6plkpODMjpoiAYidE",
};

/** Convert an OPF deck to a reveal.js page: `text` is the HTML, `files` the pictures and fonts beside it. */
export function toReveal(presentation: Presentation | Record<string, unknown>, options: ToRevealOptions): ToSlideToolResult {
  const folder = `${options?.name ?? "slides"}-media/`, path = options?.revealPath?.replace(/\/+$/, "");
  return compose(presentation, options, {
    name: "reveal", markdown: false, frames: true, mermaid: false, folder, address: folder, hides: true,
    steps: { wrap: (content, place) => `<div${fragment(place)}>\n${content}\n</div>`, point: fragment },
    slideLink: (_number, id) => `#/${id}`,
    read: (text) => fromReveal(text, { validate: false }),
    write: (deck, kept) => ({ text: write(deck, kept, path) }),
  } satisfies Tool, "toReveal");
}

/** The attributes of what comes with a click. */
const fragment = ({ step, effect }: RevealPlace): string => ` class="fragment${effect === "wipe" ? " custom wipe" : effect === "appear" ? " at-once" : ""}" data-fragment-index="${step - 1}"`;
const TRANSITIONS: Record<string, string> = { fade: "fade", morph: "fade", push: "slide", wipe: "slide", cover: "slide" };
const attribute = (text: string): string => escapeHtml(text).replaceAll('"', "&quot;");

function write(deck: Composed, kept: { deck: Obj; slides: (Obj | undefined)[] }, path: string | undefined): string {
  const { slides, width, height, rtl } = deck, about = facts(deck.presentation), code = slides.some(({ page }) => page.body.includes("<pre>")), uses = (name: string) => slides.some(({ page }) => page.body.includes(`class="fragment${name}"`));
  const file = (name: string) => (path === undefined ? `"${NETWORK}/${name}" integrity="sha384-${HASHES[name]}" crossorigin="anonymous"` : `"${attribute(path)}/${name}"`);
  const css = [
    deck.fontFaces,
    ".reveal .slides { text-align: start; }",
    ".reveal .slides section { box-sizing: border-box; height: 100%; overflow: hidden; }",
    ".reveal section p { margin: 0; }",
    ".reveal section img { margin: 0; }",
    ".reveal section :is(strong, b) { font-weight: 700; color: inherit; }",
    ".reveal section :is(em, i) { font-style: italic; }",
    ".reveal section sup, .reveal section sub { font-size: 65%; line-height: 0; }",
    ".reveal section sup { vertical-align: super; }",
    ".reveal section sub { vertical-align: sub; }",
    ".reveal section > header.opf, .reveal section > footer.opf { position: absolute; left: 0; top: 0; width: 0; height: 0; overflow: visible; white-space: nowrap; }",
    ...(uses(" at-once") ? [".reveal .fragment.at-once { transition: none; }"] : []),
    ...(uses(" custom wipe") ? [`.reveal .fragment.wipe { clip-path: inset(0 ${rtl ? "0 0 100%" : "100% 0 0"}); transition: clip-path 0.5s; }`, ".reveal .fragment.wipe.visible { clip-path: inset(-8px); }"] : []),
    sheet(deck.shared, ".reveal .slides section"),
    ...deck.own.map((rules, index) => sheet(rules, `.reveal .slides section.slide${index + 1}`)),
  ].filter(Boolean).join("\n");
  const sections = slides.map(({ page, slide, number, transition, first }, index) => {
    const furniture = (["header", "footer"] as const).flatMap((kind) => { const words = zones(page[kind].map((part) => ({ ...part, number: false })), escapeHtml); return words ? [`<${kind} class="opf">${words}</${kind}>`] : []; });
    const attrs = [
      ...(typeof slide.id === "string" ? [`id="${attribute(slide.id)}"`] : []), `class="slide${index + 1}"`, `data-background-color="${page.color}"`, `data-transition="${first ? "none" : (TRANSITIONS[transition] ?? "none")}"`, ...(slide.hidden === true ? ['data-visibility="hidden"'] : []),
      ...(kept.slides[index] ? [`data-opf-slide="${attribute(JSON.stringify(kept.slides[index]))}"`] : []),
    ];
    const notes = typeof slide.notes === "string" && slide.notes.trim() ? `<aside class="notes">${slide.notes.split("\n").map(escapeHtml).join("<br>")}</aside>` : "";
    return `<section ${attrs.join(" ")}>\n${[page.body, ...furniture, notes].filter(Boolean).join("\n")}\n</section>`;
  });
  const plugins = ["RevealNotes", ...(code ? ["RevealHighlight"] : [])];
  return `<!doctype html>
<html lang="${attribute(about.language ?? "en")}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(about.title ?? "Slides")}</title>
${[about.description ? `<meta name="description" content="${attribute(about.description)}">\n` : "", about.author ? `<meta name="author" content="${attribute(about.author)}">\n` : ""].join("")}<link rel="stylesheet" href=${file("reset.css")}>
<link rel="stylesheet" href=${file("reveal.css")}>${code ? `\n<link rel="stylesheet" href=${file("plugin/highlight/monokai.css")}>` : ""}
<style>
${css}
</style>
</head>
<body>
<div class="reveal"${rtl ? ' dir="rtl"' : ""}>
<div class="slides">
${sections.join("\n")}
</div>
</div>
<script type="application/json" id="opf-deck">${safeJson(kept.deck)}</script>
<script src=${file("reveal.js")}></script>
<script src=${file("plugin/notes.js")}></script>${code ? `\n<script src=${file("plugin/highlight.js")}></script>` : ""}
<script>
Reveal.initialize({ width: ${width}, height: ${height}, margin: 0, center: false, hash: true, controls: true, progress: true${rtl ? ", rtl: true" : ""}, plugins: [${plugins.join(", ")}] });
</script>
</body>
</html>
`;
}
