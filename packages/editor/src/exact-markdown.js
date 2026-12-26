// Write a changed document back into the Markdown it was read from (opf#1274), slide by slide: a slide that did not change keeps its text
// byte for byte wherever it moved, and so do the separators and the front matter (whose YAML is changed in place). A slide that changed is
// written the way OPF writes it. The result is always read back: when it is not the document exactly, null is returned and the caller
// writes the whole document instead.
import { fromMarkdown } from "@openpresentation/opf/markdown";
import { parse as parseYaml } from "yaml";
import { MAX_EXACT_SOURCE_LENGTH } from "./exact-source.js";
import { equal, matchItems, movesAssetsLast, updateYamlSource } from "./exact-yaml.js";
import { documentSymbols } from "./source-symbols.js";

const read = (text) => fromMarkdown(text, { validate: false }).presentation;
const FRONT = /^---\n([\s\S]*?\n)---[ \t]*(?=\n|$)/;

/** The text before the first slide, the slides' own texts and what stands between them; null when the slides cannot be told apart. */
function partsOf(text, count) {
  const slides = documentSymbols("md", text).filter((symbol) => symbol.kind === "slide");
  if (slides.length !== count || !count) return null;
  return {
    head: text.slice(0, slides[0].from),
    slides: slides.map((slide) => text.slice(slide.from, slide.to)),
    gaps: slides.slice(1).map((slide, index) => text.slice(slides[index].to, slide.from)),
    tail: text.slice(slides[slides.length - 1].to),
  };
}

// The `opf-assets` fence stands after the slides, so its `assets` are compared with the tail; front matter `assets` with the head.
const rest = (deck, tailed) => { const { slides, ...other } = deck; if (tailed) delete other.assets; return other; };
const ASSETS = /^(?:`{3,}|~{3,})opf-assets\b/m;

/** `source` (Markdown) with `document` in it, or null when that cannot be done. `canonical` is the Markdown OPF writes for `document` (`toMarkdown`). */
export function updateMarkdownSource(source, canonical) {
  if (source.length > MAX_EXACT_SOURCE_LENGTH || source.includes("\r") || source.startsWith("\ufeff")) return null;
  try {
    const before = read(source), after = read(canonical);
    if (equal(before, after) && !movesAssetsLast(before, after)) return source;
    const old = partsOf(source, before.slides?.length ?? 0), own = partsOf(canonical, after.slides?.length ?? 0);
    if (!old || !own) return null;
    let head = old.head;
    const tailed = !before.assets || ASSETS.test(old.tail);
    if (!equal(rest(before, tailed), rest(after, tailed))) {
      const front = FRONT.exec(old.head), ownFront = FRONT.exec(own.head);
      const yaml = front && ownFront ? updateYamlSource(front[1], parseYaml(ownFront[1]), ownFront[1]) : null;
      head = yaml === null ? own.head : `---\n${yaml}---${old.head.slice(front[0].length)}`;
    }
    const from = matchItems(before.slides, after.slides);
    const slides = from.map((index, at) => (index >= 0 && equal(before.slides[index], after.slides[at]) ? old.slides[index] : own.slides[at]));
    const inPlace = from.length === old.slides.length && !from.includes(-1);
    let result = head;
    slides.forEach((text, at) => {
      if (at) result += inPlace ? old.gaps[at - 1] : from[at] > 0 && from[at - 1] === from[at] - 1 ? old.gaps[from[at - 1]] : "\n\n---\n\n";
      result += text;
    });
    result += tailed && !equal(before.assets, after.assets) ? own.tail : old.tail;
    const back = read(result);
    return equal(back, after) && !movesAssetsLast(back, after) ? result : null;
  } catch { return null; }
}
