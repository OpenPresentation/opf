// opf#1865: what runs in an exported web page (`toWebPage`): the slideshow over the slides the export drew. The build bundles it without the
// renderer (`scripts/build-web-page.mjs`); `document.getElementById("deck")` holds the drawings.
import { present } from "./player.js";
import { prepareSlideSvg, sanitizeSvgTree } from "./deck-runtime.js";
import { revealSteps } from "./reveal-steps.js";

const data = JSON.parse(document.getElementById("deck").textContent);
const start = document.getElementById("start"), cover = document.getElementById("cover");
const addresses = new Map();

/** The address of a clip, its captions or a 3D model: a file in the page becomes a blob, which a browser plays and seeks better than a data URI. */
function address(source) {
  const file = Object.hasOwn(data.media, source) ? data.media[source] : undefined;
  if (file === undefined || !file.startsWith("data:")) return file === undefined ? undefined : new URL(file, document.baseURI).href;
  if (!addresses.has(source)) {
    const comma = file.indexOf(","), text = atob(file.slice(comma + 1)), bytes = new Uint8Array(text.length);
    for (let at = 0; at < text.length; at++) bytes[at] = text.charCodeAt(at);
    addresses.set(source, URL.createObjectURL(new Blob([bytes], { type: file.slice(5, file.indexOf(";")) })));
  }
  return addresses.get(source);
}

const slideAt = (index) => data.slides[index];
const store = {
  document: { name: data.name, language: data.language, duration: data.duration, slides: data.slides.map(({ id, hidden, title }) => ({ id, hidden, title })) },
  diagnostics: [], continued: [], baseUrl: undefined, address,
  ready: async () => {},
  pages: (index) => slideAt(index).pages.length,
  steps(index, page = 0) { return revealSteps(this.svg(index, page)).length; },
  svg(index, page = 0, view) {
    const slide = slideAt(index), at = view === undefined ? 0 : slide.views?.indexOf(view) ?? 0;
    const drawings = at > 0 ? slide.others[at - 1] : slide.pages;
    return drawings[Math.min(Math.max(page, 0), drawings.length - 1)].replace(/"opf-file:(\d+)"/g, (_, number) => `"${data.files[Number(number)]}"`);
  },
  info(index) { const { id, title, hasTitle, notes = "", section, hidden = false } = slideAt(index); return { index, id, title, hasTitle, notes, section, hidden }; },
  views: (index) => slideAt(index).views ?? [],
  advance: (index) => slideAt(index).advance,
  transition: (index) => slideAt(index).transition,
  fail: () => false,
  invalidate() {},
};

const sequence = data.slides.flatMap((slide, index) => (slide.hidden ? [] : [index]));
let at = 0;
function showCover() {
  const template = document.createElement("template");
  template.innerHTML = prepareSlideSvg(store.svg(sequence[at]), { idPrefix: "cover-" });
  const node = template.content.firstElementChild;
  if (node) { sanitizeSvgTree(node); cover.replaceChildren(node); }
}
async function begin() {
  const session = await present(store.document, { store, startSlide: at + 1, returnFocus: start, ...(globalThis.OPFModels ? { models: () => globalThis.OPFModels } : {}) });
  session.addEventListener("close", ({ detail }) => { at = Math.max(0, sequence.indexOf(detail.index)); showCover(); }, { once: true });
}
// The show starts with a click or a key: a browser gives full screen and sound only then.
start.addEventListener("click", () => { begin(); });
showCover();
start.focus();
