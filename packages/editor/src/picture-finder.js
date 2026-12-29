// CE-12: the panel that chooses a picture, beside the slide and never over the page: search the host's pictures, or upload one from this computer, and say what it shows.
import { IMAGE_ACCEPT, imageDataUri } from "./assets.js";
import { searchPictures, storePicture } from "./asset-store.js";

const WAIT = 250;

/**
 * Open the finder. `open(element, onClose)` shows an element in the side panel and returns `{ close() }`. `store` is a resolved asset store. Resolves with `{ src, alt }`, `{ image, alt }` for a picture the deck keeps, or
 * null when it is closed or something else takes the panel. `onError(message)` hears what went wrong, besides the line in the panel.
 */
export function openPictureFinder(dom, open, { store = {}, title = "Choose a picture", maxBytes, onError } = {}) {
  const { el, prefix: p } = dom, win = el("span", "").ownerDocument.defaultView, titleId = `${p}-pictures-title`;
  return new Promise((resolve) => {
    let picked = null, cursor, timer = 0, request = null, closed = false, side = null;
    const panel = el("section", `${p}-pictures`, { "aria-labelledby": titleId });
    const head = el("div", `${p}-dialoghead`), search = el("input", `${p}-input`, { type: "search", placeholder: "Search pictures", "aria-label": "Search pictures" });
    const dismiss = dom.button(`${p}-iconbutton`, { label: "Close", iconName: "X" });
    head.append(el("h2", `${p}-dialog-title`, { id: titleId, text: title }), dismiss);
    const file = el("input", "", { type: "file", accept: IMAGE_ACCEPT, "aria-label": "Upload a picture", tabindex: "-1" });
    file.hidden = true;
    const upload = dom.button(`${p}-action`, { text: "Upload", iconName: "Plus" });
    const tools = el("div", `${p}-pictures-tools`);
    tools.append(...(store.search ? [search] : [el("p", `${p}-pictures-note`, { text: "PNG, JPEG, GIF, WebP or SVG. You can also drop a file here." })]), upload, file);
    const grid = el("div", `${p}-pictures-grid`, { role: "listbox", "aria-label": "Pictures" });
    const more = dom.button(`${p}-action`, { text: "Show more" });
    more.hidden = true;
    const status = el("p", `${p}-pictures-note`, { role: "status" });
    const altLabel = el("label", `${p}-pictures-alt`), alt = el("input", `${p}-input`, { type: "text", placeholder: "What the picture shows" });
    altLabel.append(el("span", "", { text: "Description for people who can't see it" }), alt);
    const use = dom.button(`${p}-action`, { text: "Use picture" }), actions = el("div", `${p}-actions`);
    use.disabled = true;
    actions.append(use);
    panel.append(head, tools, grid, more, status, altLabel, actions);
    grid.hidden = !store.search;

    const close = (value) => {
      if (closed) return;
      closed = true;
      win.clearTimeout(timer);
      request?.abort();
      side?.close();
      resolve(value);
    };
    const problem = (error) => { const message = error?.message || "Something went wrong."; status.textContent = message; onError?.(message); };
    const choose = (option, value) => {
      for (const other of grid.children) other.setAttribute("aria-selected", String(other === option));
      picked = value;
      alt.value = value.alt ?? "";
      use.disabled = false;
    };
    const finish = () => { if (picked) close({ ...(picked.image ? { image: picked.image } : { src: picked.src }), alt: alt.value.trim() }); };

    function option(item, value) {
      const node = el("button", `${p}-picture`, { type: "button", role: "option", "aria-selected": "false", "aria-label": item.title ?? item.alt ?? "Picture", title: item.title });
      if (item.thumbnail) { const image = el("img", "", { alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" }); image.src = item.thumbnail; node.append(image); }
      if (item.title) node.append(el("span", "", { text: item.title }));
      node.addEventListener("click", () => choose(node, value));
      node.addEventListener("dblclick", () => { choose(node, value); finish(); });
      return node;
    }
    async function find(next) {
      if (!store.search) return;
      request?.abort();
      const own = request = new win.AbortController();
      status.textContent = "Looking for pictures…";
      try {
        const page = await searchPictures(store, { text: search.value, cursor: next ? cursor : undefined, signal: own.signal });
        if (closed || own.signal.aborted) return;
        const options = page.items.map((item) => option(item, item));
        if (next) grid.append(...options); else { grid.replaceChildren(...options); if (!picked?.image) { picked = null; use.disabled = true; } }
        cursor = page.cursor;
        more.hidden = cursor === undefined;
        status.textContent = grid.children.length ? "" : search.value.trim() ? `Nothing found for "${search.value.trim()}".` : "There are no pictures here yet.";
      } catch (error) { if (!closed && !own.signal.aborted) problem(error); }
    }
    async function take(chosen) {
      if (!chosen) return;
      status.textContent = `Adding ${chosen.name}…`;
      upload.disabled = true;
      try {
        const stored = await storePicture(store, chosen, { maxBytes, alt: alt.value });
        if (closed) return;
        const node = option({ title: chosen.name, thumbnail: stored.image ? imageDataUri(stored.image.bytes, stored.image.mediaType) : win.URL.createObjectURL(chosen) }, { ...stored, alt: stored.alt ?? alt.value });
        grid.hidden = false;
        grid.prepend(node);
        choose(node, { ...stored, alt: stored.alt ?? alt.value });
        status.textContent = `${chosen.name} is ready.`;
        alt.focus();
      } catch (error) { if (!closed) problem(error); } finally { upload.disabled = false; }
    }

    dismiss.addEventListener("click", () => close(null));
    use.addEventListener("click", finish);
    upload.addEventListener("click", () => file.click());
    file.addEventListener("change", () => { const chosen = file.files?.[0]; file.value = ""; take(chosen); });
    more.addEventListener("click", () => find(true));
    search.addEventListener("input", () => { win.clearTimeout(timer); timer = win.setTimeout(() => find(false), WAIT); });
    panel.addEventListener("dragover", (event) => { event.preventDefault(); panel.dataset.over = "true"; });
    panel.addEventListener("dragleave", (event) => { if (!panel.contains(event.relatedTarget)) delete panel.dataset.over; });
    panel.addEventListener("drop", (event) => { event.preventDefault(); delete panel.dataset.over; take(event.dataTransfer?.files?.[0]); });
    panel.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") { event.preventDefault(); close(null); return; }
      if (event.key === "Enter" && (event.target === alt || event.target === search)) { event.preventDefault(); if (event.target === alt) finish(); else { win.clearTimeout(timer); find(false); } return; }
      const at = [...grid.children].indexOf(event.target), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (at >= 0 && step) { event.preventDefault(); grid.children[Math.max(0, Math.min(grid.children.length - 1, at + step))].focus(); }
    });
    side = open(panel, () => close(null));
    (store.search ? search : upload).focus();
    find(false);
  });
}
