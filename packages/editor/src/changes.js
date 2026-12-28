// CE-08 and CE-09: what differs between two versions of a deck, as changes a person can read, accept and reject. `deckChanges(before,
// after)` lists them (one per property of a slide or block, not one per JSON value); `createProposal(session, target)` lets a person take
// them one by one or all at once, each as an ordinary undoable edit. Nothing here draws: `./changes-panel` does, and a host can too.
import { embeddedData, merge, moveToAssetsPatch } from "@openpresentation/opf";
import { diff } from "@openpresentation/opf/diff";
import { assignIds } from "@openpresentation/opf/ids";
import { applyPatch, formatPointer, jsonEqual, parsePointer, readPointer, toIdPointer } from "@openpresentation/opf/patch";
import { CONTENT_KEYS, changesSummary, contentKeyOf, describeChange, valueText } from "./changes-text.js";
import { followedById, idOf, movedIds } from "./id-lists.js";
import { OPFEditorError } from "./index.js";
import { slideTitle } from "./rich-text.js";

export { changesSummary, describeChange } from "./changes-text.js";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const own = (value, key) => isObject(value) && Object.hasOwn(value, key);
const clone = (value) => (value === undefined ? undefined : structuredClone(value));
const withoutIds = (value) => JSON.parse(JSON.stringify(value, (key, entry) => (key === "id" ? undefined : entry)));
const pick = (value, keys) => Object.fromEntries(keys.filter((key) => own(value, key)).map((key) => [key, value[key]]));
/** Deck fields whose entries are changes of their own, and which other changes can depend on. */
const COLLECTIONS = ["assets", "datasets", "datasources", "variables", "icons"];

/** Keys whose text is the bare name of a dataset, data source or icon; elsewhere the same word is only a word. */
const NAME_KEYS = new Set(["dataset", "datasource", "source", "data", "icon", "asset"]);

/** Whether `value` uses the deck entry called `name`: `asset:name`, `{{name}}` or a field that names it. */
function uses(value, name, key) {
  if (typeof value === "string") return value === `asset:${name}` || (value === name && NAME_KEYS.has(key)) || value.split("{{").slice(1).some((part) => part.trimStart().startsWith(name));
  return value !== null && typeof value === "object" && Object.entries(value).some(([child, entry]) => uses(entry, name, Array.isArray(value) ? key : child));
}

/**
 * The changes that turn `before` into `after`: `[{ id, type, path, slide, title, before, after, needs }]`.
 *
 * - `type` is `added`, `removed`, `moved` or `changed`.
 * - `path` is the JSON Pointer by id (`/slides/@intro/title`), which stays true when slides and blocks move.
 * - `slide` is the id of the slide it is on (absent for the deck's own fields), `title` that slide's title.
 * - `needs` lists the changes that must be accepted with it (a new picture's file with the block that shows it).
 *
 * Slides and blocks are followed by `id`, so give both documents ids first (`createProposal` does). A list without ids (list items, table
 * rows) is one change. Swapping one kind of content for another is one change, since neither half is valid alone.
 */
export function deckChanges(before, after) {
  const changes = [];
  const add = (change) => changes.push({ id: `${change.type}:${change.path}`, needs: [], ...change });
  const compareObject = (a, b, tokens, where) => {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => key !== "id" && !(key === "blocks" && nested(a, b)));
    const content = keys.filter((key) => CONTENT_KEYS.has(key));
    // One kind of content became another: the removed and the added key belong together.
    const swapped = content.some((key) => !own(a, key)) && content.some((key) => !own(b, key));
    if (swapped) {
      add({ type: "changed", path: formatPointer(tokens), keys: content, before: clone(pick(a, content)), after: clone(pick(b, content)), ...where });
    }
    for (const key of keys) {
      if (swapped && content.includes(key)) continue;
      if (jsonEqual(a[key], b[key]) && own(a, key) === own(b, key)) continue;
      const type = !own(a, key) ? "added" : !own(b, key) ? "removed" : "changed";
      add({ type, path: formatPointer([...tokens, key]), property: true, before: clone(a[key]), after: clone(b[key]), ...where });
    }
    if (nested(a, b)) compareList(a.blocks, b.blocks, [...tokens, "blocks"], where);
  };
  const nested = (a, b) => followedById(a.blocks) && followedById(b.blocks);

  const compareList = (a, b, tokens, where) => {
    const slides = tokens.length === 1;
    const whereOf = (element) => (slides ? { slide: element.id, title: slideTitle(element) } : where);
    const old = new Map(a.map((entry) => [entry.id, entry])), fresh = new Map(b.map((entry) => [entry.id, entry]));
    const moved = movedIds([...old.keys()], [...fresh.keys()]);
    for (const entry of a) if (!fresh.has(entry.id)) add({ type: "removed", path: formatPointer([...tokens, `@${entry.id}`]), before: clone(entry), ...whereOf(entry) });
    b.forEach((entry, index) => {
      const path = formatPointer([...tokens, `@${entry.id}`]), after = index ? b[index - 1].id : null;
      if (!old.has(entry.id)) { add({ type: "added", path, after: clone(entry), follows: after, ...whereOf(entry) }); return; }
      if (moved.has(entry.id)) add({ type: "moved", path, follows: after, was: a.findIndex((item) => item.id === entry.id), now: index, ...whereOf(entry) });
      compareObject(old.get(entry.id), entry, [...tokens, `@${entry.id}`], whereOf(entry));
    });
  };

  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[key], b = after[key];
    if (own(before, key) === own(after, key) && jsonEqual(a, b)) continue;
    if (key === "slides" && followedById(a) && followedById(b)) { compareList(a, b, ["slides"]); continue; }
    if ((COLLECTIONS.includes(key) || key === "design") && isObject(a ?? {}) && isObject(b ?? {})) {
      for (const name of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
        if (own(a, name) && own(b, name) && jsonEqual(a[name], b[name])) continue;
        add({ type: !own(a, name) ? "added" : !own(b, name) ? "removed" : "changed", path: formatPointer([key, name]), property: true, before: clone(a?.[name]), after: clone(b?.[name]) });
      }
      continue;
    }
    add({ type: !own(before, key) ? "added" : !own(after, key) ? "removed" : "changed", path: formatPointer([key]), property: true, before: clone(a), after: clone(b) });
  }

  // What a change brings by name comes with it.
  const brought = changes.filter((change) => change.type === "added" && COLLECTIONS.includes(parsePointer(change.path)[0]));
  for (const change of brought) {
    const name = parsePointer(change.path)[1];
    for (const user of changes) {
      if (user !== change && uses(user.after, name, user.property ? parsePointer(user.path).at(-1) : undefined)) user.needs.push(change.id);
    }
  }
  return changes;
}

/**
 * `target` as it can be compared with `base`: its slides and blocks without an id take the id of the one they came from (whoever wrote the
 * suggestion may have left ids out), new ones get an id `base` does not use, and files written into it go to `assets`, as the editor
 * does with every edit.
 */
export function suggestedDeck(base, target) {
  const known = new Set(embeddedData(base).map(({ path }) => readPointer(base, path).value));
  const files = embeddedData(target).map(({ path }) => path).filter((path) => !known.has(readPointer(target, path).value));
  const deck = structuredClone(files.length ? applyPatch(target, moveToAssetsPatch(target, { only: files, keepOrder: true })) : target);

  const adoptBlocks = (from, to) => {
    if (!Array.isArray(from?.blocks) || !Array.isArray(to?.blocks)) return;
    const free = new Map(from.blocks.filter((block) => idOf(block) && !to.blocks.some((entry) => idOf(entry) === block.id)).map((block) => [block.id, block]));
    const take = (block, fits) => {
      if (!isObject(block) || idOf(block)) return;
      for (const [id, old] of free) if (fits(old, block)) { block.id = id; free.delete(id); return; }
    };
    for (const block of to.blocks) take(block, (old, entry) => jsonEqual({ ...old, id: undefined }, { ...entry, id: undefined }));
    for (const block of to.blocks) take(block, (old, entry) => contentKeyOf(old) === contentKeyOf(entry));
    const old = new Map(from.blocks.map((block) => [idOf(block), block]));
    for (const block of to.blocks) adoptBlocks(old.get(idOf(block)), block);
  };
  const slides = Array.isArray(deck.slides) ? deck.slides : [];
  const used = new Set(slides.map(idOf)), originals = (base.slides ?? []).filter((slide) => idOf(slide) && !used.has(slide.id)), nameless = slides.filter((slide) => isObject(slide) && !idOf(slide));
  if (nameless.length && originals.length) {
    // Matched by what is on them. Ids on one side only would count as a difference, so neither side shows any.
    for (const { aIndex, bIndex } of diff({ slides: withoutIds(originals) }, { slides: withoutIds(nameless) }).slides) {
      if (Number.isInteger(aIndex) && Number.isInteger(bIndex)) nameless[bIndex].id = originals[aIndex].id;
    }
  }
  const sources = new Map((base.slides ?? []).map((slide) => [idOf(slide), slide]));
  for (const slide of slides) if (idOf(slide)) adoptBlocks(sources.get(slide.id), slide);

  const taken = new Set();
  JSON.stringify([base.slides, slides], (key, value) => { if (key === "id" && typeof value === "string") taken.add(value); return value; });
  return assignIds(deck, {
    generate: ({ kind }) => {
      let number = 1;
      while (taken.has(`${kind}-${number}`)) number += 1;
      taken.add(`${kind}-${number}`);
      return `${kind}-${number}`;
    },
  }).document;
}

/** The JSON Patch that makes `change` in `document`, or null when what it was about has changed or gone since. */
export function changePatch(document, change) {
  const tokens = parsePointer(change.path), parentTokens = tokens.slice(0, -1);
  const read = (pointer) => readPointer(document, pointer);
  const target = read(change.path);
  if (change.keys) {
    if (!target.found) return null;
    if (!jsonEqual(pick(target.value, change.keys), change.before)) return null;
    return [
      ...Object.keys(change.before).filter((key) => !own(change.after, key)).map((key) => ({ op: "remove", path: `${change.path}${formatPointer([key])}` })),
      ...Object.entries(change.after).map(([key, value]) => ({ op: own(change.before, key) ? "replace" : "add", path: `${change.path}${formatPointer([key])}`, value: clone(value) })),
    ];
  }
  if (change.property) {
    const parent = parentTokens.length ? read(formatPointer(parentTokens)) : { found: true, value: document };
    if (change.type === "added") {
      if (target.found) return null;
      if (parent.found) return [{ op: "add", path: change.path, value: clone(change.after) }];
      // The first entry of a deck field (`assets`) makes the field.
      return parentTokens.length === 1 ? [{ op: "add", path: formatPointer(parentTokens), value: { [tokens.at(-1)]: clone(change.after) } }] : null;
    }
    if (!target.found || !jsonEqual(target.value, change.before)) return null;
    return [change.type === "removed" ? { op: "remove", path: change.path } : { op: "replace", path: change.path, value: clone(change.after) }];
  }
  if (change.type === "removed") return target.found && jsonEqual(target.value, change.before) ? [{ op: "remove", path: change.path }] : null;
  const list = read(formatPointer(parentTokens));
  if (!list.found || !Array.isArray(list.value)) return null;
  const others = change.type === "moved" ? list.value.filter((entry) => `@${idOf(entry)}` !== tokens.at(-1)) : list.value;
  const previous = change.follows === null ? -1 : others.findIndex((entry) => idOf(entry) === change.follows);
  // The neighbor it was placed after is gone: the end of the list is the honest place left.
  const index = change.follows !== null && previous < 0 ? others.length : previous + 1;
  const path = `${formatPointer(parentTokens)}/${index}`;
  if (change.type === "moved") return target.found ? [{ op: "move", from: change.path, path }] : null;
  return target.found ? null : [{ op: "add", path, value: clone(change.after) }];
}

/** Whether the deck already is as the change asks, from the deck itself, so undo, redo and edits by hand are all seen. */
function made(deck, change) {
  const found = readPointer(deck, change.path);
  if (change.keys) return found.found && jsonEqual(pick(found.value, change.keys), change.after);
  if (change.type === "removed") return !found.found;
  if (change.type === "moved") {
    if (!found.found) return false;
    const tokens = parsePointer(change.path);
    const list = readPointer(deck, tokens.slice(0, -1)).value;
    const index = list.findIndex((entry) => `@${idOf(entry)}` === tokens.at(-1));
    return change.follows === null ? index === 0 : idOf(list[index - 1]) === change.follows;
  }
  if (change.type === "added" && !change.property) return found.found;
  return found.found && jsonEqual(found.value, change.after);
}

/** The patch that makes `list` in `deck`, change by change, and what it could not make because the deck has changed there. */
function patchFor(deck, list) {
  const patch = [], accepted = [], skipped = [];
  for (const change of list) {
    if (made(deck, change)) continue;
    const operations = changePatch(deck, change);
    if (!operations) { skipped.push(change.id); continue; }
    deck = applyPatch(deck, operations);
    patch.push(...operations);
    accepted.push(change.id);
  }
  return { patch, accepted, skipped };
}

/**
 * Changes suggested to the open deck, which a person accepts or rejects one by one or all at once.
 *
 * `suggestion` is `{ document }` (the whole deck as suggested) or `{ patch }` (JSON Patch for the open deck), with an optional `title` and
 * `author`. Returns:
 *
 * - `changes`: the suggested changes (`deckChanges`), each with `status`: `pending`, `accepted`, `rejected`, or `outdated` when the person
 *   has since edited or removed what it was about.
 * - `accept(id)`, `acceptAll()`: make the change, or every pending one, as one undoable edit. Accepting brings what it `needs`. An undo
 *   makes it pending again. `accept` throws `suggestion-outdated` for an outdated change; `acceptAll` skips those and lists
 *   them in `skipped`.
 * - `reject(id)`, `rejectAll()`, `restore(id)`: decide without touching the deck, and take a rejection back.
 * - `update(suggestion)`: replace what is suggested while it is still arriving; decisions on changes that stay are kept.
 * - `subscribe(listener)`, `destroy()`.
 */
export function createProposal(session, suggestion) {
  if (typeof session?.applyPatch !== "function" || typeof session.assignIds !== "function") throw new OPFEditorError("invalid-editor", "Expected an editor session created by createEditorSession.");
  // Slides and blocks are followed by id, so the open deck gets them first.
  session.assignIds({}, { source: "suggestion", label: "Add ids" });
  const base = session.snapshot().presentation;
  const listeners = new Set(), rejected = new Set();
  let changes = [], title, author, destroyed = false;

  const targetOf = (value) => {
    if (value?.document !== undefined) return value.document;
    if (Array.isArray(value?.patch)) {
      try { return applyPatch(base, value.patch); } catch (error) { throw new OPFEditorError("invalid-suggestion", `The suggestion does not fit this deck: ${error.message}`, { cause: error }); }
    }
    throw new OPFEditorError("invalid-suggestion", "A suggestion is { document } or { patch }.");
  };
  const load = (value) => {
    const target = targetOf(value);
    title = value.title ?? title;
    author = value.author ?? author;
    changes = deckChanges(base, suggestedDeck(base, target));
    for (const id of rejected) if (!changes.some((change) => change.id === id)) rejected.delete(id);
  };
  const find = (id) => {
    const change = changes.find((entry) => entry.id === id);
    if (!change) throw new OPFEditorError("unknown-suggestion", `No suggested change ${JSON.stringify(id)}.`);
    return change;
  };

  const statusOf = (deck, change) => rejected.has(change.id) ? "rejected" : made(deck, change) ? "accepted" : changePatch(deck, change) ? "pending" : "outdated";

  const notify = () => { if (!destroyed) for (const listener of listeners) listener(proposal); };
  const stop = session.subscribe((event) => { if (event.type !== "catalogs") notify(); });

  // A change and what it needs, needs first, each once.
  const withNeeds = (change, seen = new Set()) => {
    if (seen.has(change.id)) return [];
    seen.add(change.id);
    return [...change.needs.flatMap((id) => withNeeds(find(id), seen)), change];
  };
  const commit = (list, label) => {
    const { patch, accepted, skipped } = patchFor(session.snapshot().presentation, list);
    // A suggestion that edits a catalog record means that record, so the edit is not turned into a copy of it.
    if (patch.length) session.applyPatch(patch, { source: "suggestion", label, suggestions: accepted, rejectInvalid: true, catalogRecordEdit: "in-place" });
    return { accepted, skipped };
  };

  const proposal = {
    get title() { return title; },
    get author() { return author; },
    /** The deck the suggestion was made for. */
    base,
    get changes() {
      const deck = session.snapshot().presentation;
      return changes.map((change) => ({ ...change, status: statusOf(deck, change), description: describeChange(change) }));
    },
    accept(id) {
      const change = find(id), deck = session.snapshot().presentation;
      if (!made(deck, change) && !changePatch(deck, change)) throw new OPFEditorError("suggestion-outdated", "This part of the deck has changed since the suggestion was made.", { id });
      const list = withNeeds(change);
      for (const entry of list) rejected.delete(entry.id);
      return commit(list, "Accept suggestion");
    },
    acceptAll() {
      const list = [...new Set(changes.filter((change) => !rejected.has(change.id)).flatMap((change) => withNeeds(change)))];
      return commit(list, "Accept suggestions");
    },
    reject(id) { rejected.add(find(id).id); notify(); },
    rejectAll() {
      const deck = session.snapshot().presentation;
      for (const change of changes) if (statusOf(deck, change) !== "accepted") rejected.add(change.id);
      notify();
    },
    restore(id) { rejected.delete(find(id).id); notify(); },
    update(next) { load(next); notify(); },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() { destroyed = true; stop(); listeners.clear(); },
  };
  load(suggestion);
  return proposal;
}

/**
 * Bring another version of the open deck into it (CE-15): `theirs` and the deck here both grew out of `base`. What only they changed can
 * be taken as it is; where both changed the same thing, the person chooses. Nothing changes until `apply`.
 *
 * - `changes`: what only they changed (`deckChanges` entries with a `description`).
 * - `conflicts`: `[{ id, path, slide, title, label, base, mine, theirs, message }]`, `mine` and `theirs` in words and `values` holding all three.
 * - `summary`: both in one sentence.
 * - `apply(choices)`: `choices` maps each conflict's id to `"mine"` or `"theirs"`. Everything goes in as one undoable edit. Throws
 *   `merge-undecided` (with the ids) while a conflict has no choice, and `merge-outdated` when the deck has been edited since.
 */
export function createMerge(session, { base, theirs }) {
  if (typeof session?.applyPatch !== "function") throw new OPFEditorError("invalid-editor", "Expected an editor session created by createEditorSession.");
  session.assignIds({}, { source: "merge", label: "Add ids" });
  const ours = session.snapshot().presentation;
  const start = suggestedDeck(ours, base), other = suggestedDeck(start, theirs);
  const keepMine = merge(start, ours, other, { prefer: "ours" }), takeTheirs = merge(start, ours, other, { prefer: "theirs" });
  const mine = new Map(deckChanges(ours, keepMine.merged).map((change) => [change.id, change]));
  const all = deckChanges(ours, takeTheirs.merged);
  const isClean = (change) => mine.has(change.id) && jsonEqual(mine.get(change.id).after, change.after);
  const messages = takeTheirs.conflicts.map((conflict) => ({ path: toIdPointer(takeTheirs.merged, conflict.path), message: conflict.message }));
  const clean = all.filter(isClean);
  const conflicts = all.filter((change) => !isClean(change));

  const list = conflicts.map((change) => {
    const { label, before, after } = describeChange(change);
    const was = readPointer(start, change.path);
    return {
      id: change.id, path: change.path, slide: change.slide, title: change.title, label, mine: before, theirs: after, base: was.found ? valueText(change.keys ? was.value[contentKeyOf(was.value)] : was.value) : "",
      values: { ...(was.found ? { base: clone(was.value) } : {}), mine: change.before, theirs: change.after },
      message: messages.find(({ path }) => path === change.path || path.startsWith(`${change.path}/`))?.message ?? "Both sides changed this differently.",
    };
  });
  return {
    changes: clean.map((change) => ({ ...change, description: describeChange(change) })),
    conflicts: list,
    summary: [clean.length ? changesSummary(clean) : "Nothing else changed.", conflicts.length ? `${conflicts.length === 1 ? "1 change needs" : `${conflicts.length} changes need`} your choice.` : ""].filter(Boolean).join(" "),
    apply(choices = {}) {
      const undecided = conflicts.filter((change) => choices[change.id] !== "mine" && choices[change.id] !== "theirs").map((change) => change.id);
      if (undecided.length) throw new OPFEditorError("merge-undecided", `${undecided.length === 1 ? "1 change still needs" : `${undecided.length} changes still need`} a choice between the two versions.`, { ids: undecided });
      if (!jsonEqual(session.snapshot().presentation, ours)) throw new OPFEditorError("merge-outdated", "The deck was edited after the versions were compared. Compare them again.");
      const left = new Set();
      const chosen = all.flatMap((change) => {
        if (isClean(change) || choices[change.id] === "theirs") return [change];
        for (const id of change.needs) left.add(id);
        // Where only part of this was in conflict, "mine" still takes their other changes to it.
        return mine.has(change.id) ? [mine.get(change.id)] : [];
      });
      const needed = new Set(chosen.flatMap((change) => change.needs));
      const { patch, accepted } = patchFor(ours, chosen.filter((change) => !left.has(change.id) || needed.has(change.id)));
      if (!patch.length) return null;
      return session.applyPatch(patch, { source: "merge", label: "Merge versions", merged: accepted, rejectInvalid: true, catalogRecordEdit: "in-place" });
    },
  };
}
