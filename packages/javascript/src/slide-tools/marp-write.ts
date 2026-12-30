// toMarp: an OPF deck as a Marp deck. Internal module of `@openpresentation/opf/marp`.
import type { Obj } from "../convert/shared.js";
import type { Presentation } from "../types.js";
import { fromMarp } from "./marp-read.js";
import type { Css, Page, Part } from "./page.js";
import { type Composed, type Tool, type ToSlideToolOptions, type ToSlideToolResult, compose, facts, safeJson, sheet, numbering, zones } from "./write.js";
import { escapeHtml } from "./page.js";

/** Convert an OPF deck to a Marp deck: `text` is the Markdown, `files` the pictures and fonts beside it. */
export function toMarp(presentation: Presentation | Record<string, unknown>, options: ToSlideToolOptions): ToSlideToolResult {
  const folder = `${options?.name ?? "slides"}-media/`;
  return compose(presentation, options, tool(folder), "toMarp");
}

const tool = (folder: string): Tool => ({
  name: "marp", markdown: true, frames: false, mermaid: false, folder, address: folder, hides: false,
  // Marp counts what waits in the order of the page, one click for each.
  steps: { wrap: (content) => `<div data-marpit-fragment="1">\n\n${content}\n\n</div>`, markers: true },
  plays: (waits) => waits.every((step, index) => step === index + 1),
  slideLink: (number) => `#${number}`,
  read: (text) => fromMarp(text, { validate: false }),
  write: (deck, kept) => {
    const named = themed(deck);
    // Marp takes a slide size other than 16:9 and 4:3 from a theme only, in whole pixels.
    return { text: write(deck, kept), ...(named ? { files: [{ name: `${folder}theme.css`, type: "text/css", bytes: new TextEncoder().encode(`/* @theme ${named} */\n@import "default";\nsection { width: ${Math.round(deck.width)}px; height: ${Math.round(deck.height)}px; }\n`) }] } : {}) };
  },
});

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.01;
const themed = ({ width, height }: Composed): string | undefined => (near(width / height, 16 / 9) || near(width / height, 4 / 3) ? undefined : `opf-${Math.round(width)}x${Math.round(height)}`);
/** Where the slide number of a page stands, and its look: Marp draws it by itself. */
const placeOf = (page: Page): Css | undefined => { const kind = (["header", "footer"] as const).find((name) => page[name].some((part) => part.number)); return kind && page.css.get(`${kind} .${page[kind].find((part) => part.number)!.zone}`); };
const TRANSITIONS: Record<string, string> = { fade: "fade", morph: "fade", push: "push", wipe: "wipe", cover: "cover" };
/** The value most slides share. */
function common<T>(values: readonly T[]): T | undefined {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(JSON.stringify(value) ?? "", (counts.get(JSON.stringify(value) ?? "") ?? 0) + 1);
  const [best] = [...counts].sort((a, b) => b[1] - a[1]);
  return best?.[0] ? (JSON.parse(best[0]) as T) : undefined;
}
const scalar = (value: string): string => JSON.stringify(value);

function write(deck: Composed, kept: { deck: Obj; slides: (Obj | undefined)[] }): string {
  const { slides, width, height } = deck, about = facts(deck.presentation), furniture = (parts: readonly Part[]) => zones(parts, escapeHtml);
  const local = slides.map(({ page, transition }) => ({ header: furniture(page.header), footer: furniture(page.footer), paginate: [...page.header, ...page.footer].some((part) => part.number), transition: TRANSITIONS[transition] ?? "" }));
  const shared = { header: common(local.map((entry) => entry.header)) ?? "", footer: common(local.map((entry) => entry.footer)) ?? "", paginate: common(local.map((entry) => entry.paginate)) ?? false, transition: common(local.slice(1).map((entry) => entry.transition)) ?? "" };
  const size = near(width / height, 4 / 3) ? "4:3" : undefined, scale = size === "4:3" ? 960 / width : 1;
  const numbered = slides.flatMap(({ page }) => [...page.header, ...page.footer].filter((part) => part.number).map((part) => ({ page, part })))[0], place = numbered && placeOf(numbered.page);
  const counted = numbered && numbering(numbered.part).map((piece) => (piece === "number" ? "attr(data-marpit-pagination)" : piece === "total" ? "attr(data-marpit-pagination-total)" : `"${piece.text.replace(/["\\]/g, "\\$&")}"`)).join(" ");
  const css = [
    deck.fontFaces,
    `section { display: block; align-content: normal; position: relative; box-sizing: border-box; overflow: hidden; }`,
    ...(scale === 1 ? [] : [`section { width: ${width}px; height: ${height}px; zoom: ${scale}; }`]),
    "section > :first-child, section p { margin: 0; }",
    "section p:has(> img, > a > img) { margin: 0 !important; padding: 0 !important; line-height: 0 !important; }",
    "section header, section footer { position: absolute; inset: 0 auto auto 0; width: 0; height: 0; padding: 0; margin: 0; overflow: visible; white-space: nowrap; }",
    ...(place ? [`section::after { content: ${counted}; padding: 0; inset: auto; ${Object.entries(place).map(([key, value]) => `${key}: ${value};`).join(" ")} }`] : []),
    sheet(deck.shared, "section"),
  ].filter(Boolean).join("\n");
  const front = [
    "marp: true", `theme: ${themed(deck) ?? "default"}`, ...(size ? [`size: ${scalar(size)}`] : []),
    ...(about.title ? [`title: ${scalar(about.title)}`] : []), ...(about.description ? [`description: ${scalar(about.description)}`] : []), ...(about.author ? [`author: ${scalar(about.author)}`] : []), ...(about.keywords ? [`keywords: ${scalar(about.keywords.join(", "))}`] : []), ...(about.language ? [`lang: ${scalar(about.language)}`] : []),
    ...(shared.paginate ? ["paginate: true"] : []), ...(shared.header ? [`header: ${scalar(shared.header)}`] : []), ...(shared.footer ? [`footer: ${scalar(shared.footer)}`] : []), ...(shared.transition ? [`transition: ${shared.transition}`] : []),
    `style: |\n${css.split("\n").map((line) => `  ${line}`).join("\n")}`,
    `opf: ${safeJson(kept.deck)}`,
  ];
  const pages = slides.map(({ page, slide }, index) => {
    const own = local[index]!, about = kept.slides[index], number = numbered && placeOf(page), moved = Object.entries(number ?? {}).filter(([key, value]) => place?.[key] !== value), own_css = [sheet(deck.own[index]!, "section"), moved.length ? `section::after { ${moved.map(([key, value]) => `${key}: ${value};`).join(" ")} }` : ""].filter(Boolean).join("\n");
    const directives = [
      ...(own.paginate === shared.paginate ? [] : [`_paginate: ${own.paginate ? "true" : "false"}`]), ...(own.header === shared.header ? [] : [`_header: ${scalar(own.header)}`]), ...(own.footer === shared.footer ? [] : [`_footer: ${scalar(own.footer)}`]),
      ...(index > 0 && own.transition !== shared.transition ? [`_transition: ${own.transition || "none"}`] : []), ...(about ? ["_class: opf", `opf: ${safeJson(about)}`] : []),
    ];
    const notes = typeof slide.notes === "string" && slide.notes.trim() ? slide.notes : undefined;
    return [directives.length ? `<!--\n${directives.join("\n")}\n-->` : "", page.body, own_css ? `<style scoped>\n${own_css}\n</style>` : "", notes ? `<!--\n${notes.replaceAll("-->", "--\\>")}\n-->` : ""].filter(Boolean).join("\n\n");
  });
  return `---\n${front.join("\n")}\n---\n\n${pages.join("\n\n---\n\n")}\n`;
}
