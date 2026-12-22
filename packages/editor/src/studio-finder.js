import { searchStudios, studioTitle } from "./studio-catalog.js";

// Enhance the host's links, keeping its routes (including custom Layout
// Studio paths) and a usable navigation bar without scripting.
export function mountStudioFinder(nav) {
  const doc = nav.ownerDocument;
  const create = (tag, text) => {
    const element = doc.createElement(tag);
    if (text) element.textContent = text;
    return element;
  };
  const dialog = create("dialog");
  if (typeof dialog.showModal !== "function") return () => {};
  const links = new Map();
  for (const link of nav.querySelectorAll("a[data-studio-kind]")) {
    links.set(link.dataset.studioKind, link);
  }
  const current = nav.querySelector('[aria-current="page"]');
  const trigger = create("button", "Browse Studios");
  trigger.type = "button";
  trigger.className = "opf-finder-open";
  trigger.setAttribute("aria-haspopup", "dialog");
  dialog.className = "opf-finder";
  dialog.setAttribute("aria-label", "Browse Studios");
  const bar = create("div");
  const search = create("input");
  search.type = "search";
  search.placeholder = "Search by name or task";
  search.setAttribute("aria-label", "Find a Studio");
  search.autofocus = true;
  const close = create("button", "Close");
  close.type = "button";
  close.onclick = () => dialog.close();
  bar.append(search, close);
  const status = create("p");
  status.setAttribute("role", "status");
  const results = create("div");
  results.className = "opf-finder-results";
  dialog.append(bar, status, results);

  function filter() {
    const matches = searchStudios(search.value).filter(({ kind }) => links.has(kind));
    status.textContent = matches.length === 0 ? "No Studios found. Try a word like crop or font."
      : matches.length === 1 ? "1 Studio" : matches.length + " Studios";
    const groups = new Map();
    results.replaceChildren();
    for (const { kind, family, description } of matches) {
      if (!groups.has(family)) {
        const group = create("section");
        group.append(create("h2", family));
        groups.set(family, group);
        results.append(group);
      }
      const original = links.get(kind);
      const link = create("a");
      link.href = original.href;
      if (original === current) link.setAttribute("aria-current", "true");
      link.append(create("strong", studioTitle(kind)), create("span", description));
      groups.get(family).append(link);
    }
    results.scrollTop = 0;
  }
  search.oninput = filter;
  search.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      results.querySelector("a")?.focus();
    } else if (event.key === "Enter" && search.value.trim()) {
      const choices = results.querySelectorAll("a");
      if (choices.length === 1) choices[0].click();
    }
  };
  trigger.onclick = () => {
    search.value = "";
    filter();
    dialog.showModal();
    search.focus();
  };
  for (const link of links.values()) link.hidden = link !== current;
  nav.append(trigger, dialog);
  return () => {
    dialog.close();
    dialog.remove();
    trigger.remove();
    for (const link of links.values()) link.hidden = false;
  };
}
