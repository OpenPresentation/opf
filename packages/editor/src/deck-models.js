// The 3D models of the deck in the editor. The host opts in with `models: () => import("@openpresentation/opf-render/live-models")`, so a page
// without 3D models carries none of it: the module loads with the first model. The slide, the thumbnails, the exports and the show then draw from
// one handle, which stays the same while the files behind it are read.

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** The addresses of the models a deck shows, or "" for a deck without one. */
function modelKey(deck) {
  const found = new Set();
  const visit = (node) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (isObject(node)) for (const [key, child] of Object.entries(node)) {
      if (key === "model") found.add(JSON.stringify(typeof child === "string" ? child : child?.src));
      else if (key === "blocks") visit(child);
    }
  };
  visit(deck?.slides);
  return found.size ? JSON.stringify([[...found].sort(), deck.assets ?? null, deck.variables ?? null]) : "";
}

/** Reads a model file beside the page or at a web address. */
async function readFile(source, baseUrl) {
  let url;
  try { url = new URL(source, baseUrl); } catch { return null; }
  if (!["https:", "http:", "blob:"].includes(url.protocol)) return null;
  const response = await fetch(url.href, { credentials: "omit" });
  if (!response.ok) throw new Error(`The file did not load (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * `load` is the host's `models` option and `resolver(source)` its `modelResolver` (bytes, or nothing for a file beside the page). `models` is the
 * renderer's option; `update(deck)` reads the files of a deck when they changed and calls `onChange` once they are there.
 */
export function createDeckModels({ load, resolver, baseUrl, onChange }) {
  let current, key = "", token = 0, disposed = false, reading = Promise.resolve();
  const read = async (source) => (await resolver?.(source)) ?? readFile(source, baseUrl);
  return {
    models: {
      bytes: (source) => current?.bytes(source),
      file: (source) => current?.file(source),
      problem: (source) => (current ? current.problem(source) : { code: "model-missing", problem: "The file is being read." }),
      still: (...call) => current?.still(...call),
    },
    update(deck) {
      const next = modelKey(deck);
      if (disposed || next === key) return reading;
      key = next;
      const own = ++token;
      if (!next) { current = undefined; return (reading = Promise.resolve()); }
      reading = (async () => {
        let prepared;
        try { prepared = await (await load()).prepareModels(deck, { read }); } catch { /* the slide shows a sign and says why */ }
        if (disposed || own !== token) return;
        current = prepared;
        onChange?.();
      })();
      return reading;
    },
    dispose() { disposed = true; current = undefined; },
  };
}
