// toSlidev: an OPF deck as a Slidev deck. Internal module of `@openpresentation/opf/slidev`.
import type { Obj } from "../convert/shared.js";
import type { Css } from "./page.js";
import type { Presentation } from "../types.js";
import { escapeHtml } from "./page.js";
import { fromSlidev } from "./slidev-read.js";
import { type Composed, type SlideToolFile, type Tool, type ToSlideToolOptions, type ToSlideToolResult, compose, facts, safeJson, sheet, zones } from "./write.js";

/** Convert an OPF deck to a Slidev deck: `text` is the Markdown; `files` holds `style.css` and the pictures and fonts under `public/`. */
export function toSlidev(presentation: Presentation | Record<string, unknown>, options: ToSlideToolOptions): ToSlideToolResult {
  const name = `${options?.name ?? "slides"}-media/`;
  return compose(presentation, options, tool(name), "toSlidev");
}

const tool = (name: string): Tool => ({
  name: "slidev", markdown: true, frames: true, mermaid: false, folder: `public/${name}`, address: `/${name}`, hides: true,
  steps: {
    wrap: (content, { step, effect }) => `<div v-click${effect === "appear" ? ".none" : ""}="${step}"${effect === "wipe" ? ' class="wipe"' : ""}>\n\n${content}\n\n</div>`,
    list: (content, first) => `<v-clicks at="${first}">\n\n${content}\n\n</v-clicks>`,
  },
  slideLink: (number) => `/${number}`,
  read: (text) => fromSlidev(text, { validate: false }),
  write,
});
const TRANSITIONS: Record<string, string> = { fade: "fade", morph: "fade", push: "slide-left", wipe: "slide-left", cover: "slide-left" };
/** Slidev reads `{{ }}` as code of its own. */
const plain = (text: string): string => text.replaceAll("{{", "{\u200b{");

/** Slidev's own look of a code block is marked as important, so ours is too; its light or dark colors follow our panel. */
function coded(rules: Map<string, Css>): Map<string, Css> {
  const out = new Map(rules);
  for (const [selector, css] of rules) {
    if (!/\bpre$/.test(selector)) continue;
    out.set(selector, Object.fromEntries(Object.entries(css).map(([key, value]) => [key, ["font-size", "line-height", "padding", "font-family"].includes(key) ? `${value} !important` : value])));
    const [r = 255, g = 255, b = 255] = (/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(css.background ?? "") ?? []).slice(1).map((part) => Number.parseInt(part, 16));
    if (css.background) out.set(`${selector}.shiki span`, { color: `var(--shiki-${0.3 * r + 0.59 * g + 0.11 * b < 128 ? "dark" : "light"})` });
  }
  return out;
}

function write(deck: Composed, kept: { deck: Obj; slides: (Obj | undefined)[] }): { text: string; files: SlideToolFile[] } {
  const { slides, width, height } = deck, about = facts(deck.presentation), scalar = (value: string) => JSON.stringify(value);
  const css = [
    deck.fontFaces,
    ".opf { position: relative; box-sizing: border-box; height: 100%; overflow: hidden; }",
    ".opf p { margin: 0; opacity: 1; }",
    ".opf h1 + p { opacity: 1; }",
    ".opf p:has(> img, > a > img) { margin: 0 !important; padding: 0 !important; line-height: 0 !important; }",
    ".opf footer.opf, .opf header.opf { position: absolute; left: 0; top: 0; width: 0; height: 0; padding: 0; overflow: visible; white-space: nowrap; }",
    ".opf .slidev-code-wrapper { margin: 0 !important; }",
    ".opf .slidev-code-block-title { display: none; }",
    ...(slides.some(({ page }) => page.body.includes(' class="wipe">')) ? [`.opf .wipe { clip-path: inset(-8px); transition: clip-path 0.5s; }`, `.opf .wipe.slidev-vclick-hidden { opacity: 1 !important; clip-path: inset(0 ${deck.rtl ? "0 0 100%" : "100% 0 0"}); }`] : []),
    sheet(coded(deck.shared), ".opf"),
    ...deck.own.map((rules, index) => sheet(coded(rules), `.opf.slide${index + 1}`)),
  ].filter(Boolean).join("\n");
  const pages = slides.map(({ page, slide, transition, first }, index) => {
    const front = [
      ...(first ? [
        "theme: none", ...(about.title ? [`title: ${scalar(about.title)}`] : []), ...(about.description ? [`info: ${scalar(about.description)}`] : []), ...(about.author ? [`author: ${scalar(about.author)}`] : []), ...(about.keywords ? [`keywords: ${scalar(about.keywords.join(", "))}`] : []),
        `aspectRatio: ${width}/${height}`, `canvasWidth: ${width}`, "fonts:\n  provider: none", ...(about.language ? [`htmlAttrs:\n  lang: ${scalar(about.language)}`] : []), `opf: ${safeJson(kept.deck)}`,
      ] : []),
      "layout: default", `class: opf slide${index + 1}`, ...(TRANSITIONS[transition] && !first ? [`transition: ${TRANSITIONS[transition]}`] : []), ...(slide.hidden === true ? ["hide: true"] : []), ...(kept.slides[index] ? [`opfSlide: ${safeJson(kept.slides[index])}`] : []),
    ];
    const furniture = (["header", "footer"] as const).flatMap((kind) => { const words = zones(page[kind], (text) => plain(escapeHtml(text)), { number: "<SlideCurrentNo />", total: "<SlidesTotal />" }); return words ? [`<${kind} class="opf">${words}</${kind}>`] : []; });
    const notes = typeof slide.notes === "string" && slide.notes.trim() ? `<!--\n${slide.notes.replaceAll("-->", "--\\>")}\n-->` : "";
    return `---\n${front.join("\n")}\n---\n\n${[plain(page.body), ...furniture, notes].filter(Boolean).join("\n\n")}\n`;
  });
  return { text: pages.join("\n"), files: [{ name: "style.css", type: "text/css", bytes: new TextEncoder().encode(`${css}\n`) }] };
}
