import { ensureIcons } from "@openpresentation/opf";
import { whenFontsReady } from "./font-gate.js";

const normalize = text => text.toLowerCase().replaceAll("%", "pct").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();

// Example names need not be unique (especially in release archives). Give
// the menu and gallery the same unambiguous choices without touching a deck.
export function indexStudioExamples(examples, initialSlide = 0, initialObject) {
  const labels = new Set(["Choose…"]);
  return examples.map(({ label, document, slideIndex, initialObject: featured }, index) => {
    let name = label;
    for (let n = 2; labels.has(name); n++) name = label + " (" + n + ")";
    labels.add(name);
    const requested = slideIndex ?? (index === 0 ? initialSlide : 0);
    const slide = Number.isSafeInteger(requested) && requested >= 0 && document.slides?.[requested] ? requested : 0;
    const title = document.slides?.[slide]?.title;
    const caption = [title, document.name].find(value => typeof value === "string" && value && value !== name) ?? "";
    const object = index === 0 ? initialObject ?? featured : featured;
    return { name, caption, document, slide, requested, object, search: normalize([name, caption, document.name].join(" ")) };
  });
}

// Resolve at open time, before the host can detach a saved revision.
// Two gallery cards can point at different objects on the same slide.
export function checkExampleSelection(adapter, entry) {
  if (entry.object === undefined) return;
  const targets = adapter.objects(entry.document, entry.slide);
  if (entry.requested !== entry.slide || targets.filter(item => item.path === entry.object).length !== 1) {
    throw Error("This example’s selection is unavailable. Choose another example.");
  }
}

export function matchingExamples(entries, query) {
  const words = normalize(query).split(" ");
  return entries.filter(entry => words.every(word => entry.search.includes(word)));
}

// Render only the advertised slide. In particular don't show a multi-slide
// handoff's cover when the chosen object is on a later slide.
export async function exampleSvg(entry, fonts, renderOptions, isCurrent = () => true) {
  if (!isCurrent()) return;
  const { toSvg } = await import("@openpresentation/opf-render/svg");
  if (!isCurrent()) return;
  await ensureIcons(entry.document, { catalogs: renderOptions.catalogs });
  if (!isCurrent()) return;
  let svg;
  await whenFontsReady(fonts, entry.document, {
    renderOptions, isCurrent,
    ready() {
      svg = toSvg(entry.document, entry.slide + 1, { ...renderOptions, fonts, text: "paths", trace: false });
    },
  });
  return svg;
}

export function createExampleGallery(root, entries, editor, renderOptions, choose) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const create = (tag, text) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    if (tag === "button") node.type = "button";
    return node;
  };
  const dialog = create("dialog");
  if (!dialog.showModal) return;
  dialog.className = "opf-finder opf-example-gallery";
  dialog.setAttribute("aria-label", "Example gallery");
  const bar = create("div");
  const search = create("input");
  search.type = "search";
  search.placeholder = "Search examples by name or topic";
  search.setAttribute("aria-label", "Search examples");
  search.autofocus = true;
  const close = create("button", "Close");
  close.onclick = () => dialog.close();
  bar.append(search, close);
  const count = create("p");
  count.setAttribute("role", "status");
  const results = create("div");
  results.className = "opf-example-results";
  dialog.append(bar, count, results);
  root.append(dialog);

  let generation = 0;
  let observer;
  let frame;
  const urls = new Map();
  function clear() {
    generation++;
    observer?.disconnect();
    win.cancelAnimationFrame(frame);
    results.replaceChildren();
  }
  function release() {
    clear();
    for (const url of urls.values()) win.URL.revokeObjectURL(url);
    urls.clear();
  }
  function filter() {
    clear();
    const token = generation;
    const current = () => dialog.open && token === generation;
    const matches = matchingExamples(entries, search.value);
    count.textContent = matches.length ? matches.length + (matches.length === 1 ? " example" : " examples") +
      " · Choose one to open an editable copy. Undo restores your work." : "No examples found. Try a shorter search.";
    const pending = new Map();
    let drawing = false;
    function schedule() {
      if (drawing || !pending.size || !current()) return;
      drawing = true;
      frame = win.requestAnimationFrame(async () => {
        const [card, entry] = pending.entries().next().value ?? [];
        if (!card || !current()) { drawing = false; return; }
        pending.delete(card);
        observer?.unobserve(card);
        const slot = card.firstElementChild;
        try {
          let url = urls.get(entry);
          if (!url) {
            await editor.ready;
            const svg = await exampleSvg(entry, editor.fonts, renderOptions, current);
            if (!current() || !svg) return;
            // Keep user-provided slide content out of the host DOM.
            url = win.URL.createObjectURL(new win.Blob([svg], { type: "image/svg+xml" }));
            urls.set(entry, url);
          }
          const image = create("img");
          image.alt = "";
          image.onerror = () => { slot.textContent = "Preview unavailable"; };
          image.src = url;
          slot.replaceChildren(image);
        } catch {
          if (current()) slot.textContent = "Preview unavailable";
        } finally {
          drawing = false;
          schedule();
        }
      });
    }
    observer = win.IntersectionObserver && new win.IntersectionObserver(changes => {
      if (!current()) return;
      for (const { target, isIntersecting } of changes) {
        if (isIntersecting) pending.set(target, matches[Number(target.dataset.example)]);
        else pending.delete(target);
      }
      schedule();
    }, { root: results, rootMargin: "120px" });
    for (const [index, entry] of matches.entries()) {
      const card = create("button");
      card.dataset.example = String(index);
      const preview = create("span", "Preparing preview…");
      preview.setAttribute("aria-hidden", "true");
      card.append(preview, create("strong", entry.name));
      if (entry.caption) card.append(create("small", entry.caption));
      card.onclick = () => { dialog.close(); choose(entry); };
      results.append(card);
      if (observer) observer.observe(card);
      else pending.set(card, entry);
    }
    results.scrollTop = 0;
    schedule();
  }
  search.oninput = filter;
  search.onkeydown = event => {
    if (event.isComposing) return;
    // A search input consumes Escape to clear a nonempty query in Chromium.
    // Dismiss the modal on the first keypress and return to its trigger.
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      results.querySelector("button")?.focus();
    }
    if (event.key === "Enter" && search.value.trim() && results.childElementCount === 1) {
      // Closing restores focus to Browse examples. Do not also activate it.
      event.preventDefault();
      results.firstElementChild.click();
    }
  };
  dialog.onclose = () => { if (!dialog.open) release(); };
  return {
    open() {
      search.value = "";
      dialog.showModal();
      filter();
      search.focus();
    },
    destroy() { dialog.close(); release(); dialog.remove(); },
  };
}
