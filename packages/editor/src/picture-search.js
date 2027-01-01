// Picture search: a search box with a grid of pictures, for "Add content" on the canvas. The editor holds no pictures and asks no server of
// its own accord: the host hands in the search (`pictureSearch`), such as `galleryPictureSearch()` for the public search of opf.gallery.
// A chosen picture is copied into the deck, as an upload is, so that it shows and exports without the network: an asset with its alt text, its
// title and what its license asks for, and an image block that names it.
import { prepareBlockInsert } from "./blocks.js";
import { prepareImageAsset, readImageFile } from "./assets.js";

/** A photo is larger than what people upload by hand, so the cap is higher than an upload's. */
const MAX_BYTES = 8 * 1024 * 1024;
const MOST = 48;

/** The kinds of picture opf.gallery has that fit an image block (its clips are videos). */
export const PICTURE_KINDS = Object.freeze([["", "All pictures"], ["photos", "Photos"], ["graphics", "Graphics"], ["illustrations", "Illustrations"], ["maps", "Maps"], ["icons", "Icons"], ["logos", "Logos"], ["flags", "Flags"], ["stickers", "Stickers"], ["backgrounds", "Backgrounds"]]);

const isHttps = (value) => typeof value === "string" && /^https:\/\/[^\s]+$/.test(value) && value.length <= 2048;
const textOf = (value) => (typeof value === "string" ? value.slice(0, 500) : "");

/** The public search of opf.gallery (`GET /api/pictures`), or of a gallery hosted elsewhere. It sends the words and the kind, nothing else. */
export function galleryPictureSearch(endpoint = "https://opf.gallery/api/pictures", fetcher = (input, init) => fetch(input, init)) {
  return async ({ query, gallery, limit = 12, signal }) => {
    const url = new URL(endpoint);
    // Over all kinds, 20,000 icons would push the photos and drawings off the first page: more is asked for, and icons come last.
    for (const [key, value] of Object.entries({ q: query, gallery, limit: gallery ? limit : MOST })) if (value) url.searchParams.set(key, String(value));
    const response = await fetcher(url.href, { headers: { accept: "application/json" }, credentials: "omit", referrerPolicy: "no-referrer", signal });
    if (!response.ok) throw new Error("The picture search did not answer. Try again in a moment.");
    const answer = await response.json();
    const pictures = (Array.isArray(answer?.pictures) ? answer.pictures : []).filter((entry) => isHttps(entry?.file) && textOf(entry.license) && entry.gallery !== "motion")
      .sort((a, b) => Number(!gallery && a.gallery === "icons") - Number(!gallery && b.gallery === "icons")).slice(0, limit);
    return { total: Number.isInteger(answer?.total) ? answer.total : pictures.length, pictures };
  };
}

/** What the asset says about its source: the library, the license and what the license asks for. */
export function pictureCredit(picture) {
  const author = textOf(picture.author);
  return [`${textOf(picture.library)}, ${textOf(picture.license)}.`, textOf(picture.use) && `${textOf(picture.use)}.`, author && `${author}.`, isHttps(picture.page) && picture.page].filter(Boolean).join(" ");
}

/** The picture's file, checked as an uploaded one is: `{ name, mediaType, bytes, size }`. */
export async function loadPicture(picture, { fetcher = (input, init) => fetch(input, init), signal } = {}) {
  if (!isHttps(picture?.file)) throw new TypeError("This picture has no https address.");
  const response = await fetcher(picture.file, { credentials: "omit", referrerPolicy: "no-referrer", signal });
  if (!response.ok) throw new Error("This picture could not be loaded. Try another one.");
  return { ...(await readImageFile(await response.blob(), { maxBytes: MAX_BYTES })), name: textOf(picture.name).split(":").at(-1) || "picture" };
}

/** The change that puts a loaded picture into a container: its asset and the image block, as one undoable step. */
export function preparePictureInsert(presentation, containerPath, picture, image, index) {
  const title = textOf(picture.title) || "Picture";
  const asset = prepareImageAsset(presentation, image, { alt: title });
  const block = prepareBlockInsert(presentation, containerPath, { image: asset.reference }, index);
  Object.assign(asset.entry, { title, description: pictureCredit(picture) });
  return { ...block, assetId: asset.id, patches: [...asset.patches, ...block.patches] };
}

/** The search box and its results. `onPick(picture, image)` runs when one is chosen and its file is there. */
export function createPictureSearch(doc, { search, onPick, kinds = PICTURE_KINDS, limit = 12 }) {
  const win = doc.defaultView;
  const el = (tag, css, attributes = {}) => {
    const node = doc.createElement(tag);
    node.style.cssText = css;
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };
  const control = "box-sizing:border-box;min-width:0;height:32px;padding:6px;font:inherit;color:inherit;background:var(--opf-ui-surface,white);border:1px solid var(--opf-ui-border-strong,#c3c9d2);border-radius:var(--opf-ui-radius-sm,4px)";
  const root = el("div", "margin-top:12px", { "data-picture-search": "" });
  const row = el("div", "display:flex;gap:6px");
  const input = el("input", `${control};flex:1`, { type: "search", "aria-label": "Search pictures", placeholder: "Search free pictures", autocomplete: "off" });
  const kind = el("select", `${control};width:108px`, { "aria-label": "Kind of picture" });
  for (const [value, label] of kinds) kind.append(Object.assign(doc.createElement("option"), { value, textContent: label }));
  row.append(input, kind);
  const note = el("p", "margin:8px 0 0;color:var(--opf-ui-muted-fg,#5b6472)", { role: "status", "aria-live": "polite" });
  const grid = el("div", "display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px;max-height:200px;overflow:auto", { role: "group", "aria-label": "Pictures" });
  const more = Object.assign(el("button", "display:none;margin-top:8px;padding:5px 8px;border:1px solid var(--opf-ui-border,#d9dde3);border-radius:var(--opf-ui-radius-sm,4px);background:var(--opf-ui-muted-2,#f6f7f9);color:inherit;font:inherit;cursor:pointer", { type: "button" }), { textContent: "Show more" });
  root.append(row, note, grid, more);

  let timer, request, shown = limit;
  const tile = (picture) => {
    const credit = `${textOf(picture.title)}. ${textOf(picture.library)}, ${textOf(picture.license)}${picture.use ? `. ${textOf(picture.use)}` : ""}`;
    const button = el("button", "display:block;height:60px;padding:4px;border:1px solid var(--opf-ui-border,#d9dde3);border-radius:var(--opf-ui-radius-sm,4px);background:#f7f6f3;cursor:pointer", { type: "button", "aria-label": credit, title: credit, "data-picture": textOf(picture.name) });
    button.append(Object.assign(el("img", "display:block;width:100%;height:100%;object-fit:contain", { loading: "lazy", referrerpolicy: "no-referrer" }), { alt: "", src: picture.file }));
    button.onclick = async () => {
      const own = request;
      note.textContent = `Adding ${textOf(picture.title) || "the picture"}…`;
      try {
        const image = await loadPicture(picture, { signal: own.signal });
        if (!own.signal.aborted) onPick(picture, image);
      } catch (error) {
        if (!own.signal.aborted) note.textContent = error?.message || "This picture could not be loaded.";
      }
    };
    return button;
  };
  async function run() {
    win.clearTimeout(timer);
    request?.abort();
    const query = input.value.trim(), own = (request = new win.AbortController());
    if (!query) { grid.replaceChildren(); more.style.display = "none"; note.textContent = ""; return; }
    note.textContent = "Searching…";
    try {
      const found = await search({ query, ...(kind.value ? { gallery: kind.value } : {}), limit: shown, signal: own.signal });
      if (own.signal.aborted) return;
      grid.replaceChildren(...found.pictures.map(tile));
      note.textContent = found.pictures.length ? `${found.total} ${found.total === 1 ? "picture" : "pictures"}. Click one to add it.` : `No picture for “${query}”.`;
      more.style.display = found.total > shown && shown < MOST ? "inline-block" : "none";
    } catch (error) {
      if (own.signal.aborted) return;
      grid.replaceChildren();
      more.style.display = "none";
      note.textContent = error?.message || "The picture search did not answer.";
    }
  }
  const restart = () => { shown = limit; win.clearTimeout(timer); timer = win.setTimeout(run, 300); };
  input.oninput = restart;
  kind.onchange = restart;
  input.onkeydown = (event) => { if (event.key === "Enter") { event.preventDefault(); shown = limit; void run(); } };
  more.onclick = () => { shown += limit; void run(); };
  return { element: root, input, destroy() { win.clearTimeout(timer); request?.abort(); } };
}
