// The undo and redo steps of a session. A step is `{ patches, inversePatches, meta }`. When an edit from elsewhere arrives (another person's,
// from a server), the steps stay as they are and a mark `{ was }` is laid on them: the document they belong to, which the open document no
// longer is. A step under a mark is fitted to the open document only when it is needed, by a three-way merge of "what the step does to its own
// document" into the open one. Where both touched the same place the other person's value stays, so undo takes back only the person's own work.
import { applyPatch } from "@openpresentation/opf/patch";
import { diff, merge } from "@openpresentation/opf/diff";

const isMark = (item) => Object.hasOwn(item, "was");

export function createHistoryStacks() {
  const stacks = { undo: [], redo: [] };
  const other = { undo: "redo", redo: "undo" };
  const forth = (direction, step) => (direction === "undo" ? step.inversePatches : step.patches);
  const drop = (list) => { while (list.length && isMark(list.at(-1))) list.pop(); };

  /**
   * The top step of `direction` made to fit `document`: `{ step, rest, next }`, where `rest` is the stack without it and `next` the document after
   * it. Steps of which nothing is left (someone else changed or removed all they touched), or that would make a valid deck invalid, are passed over;
   * `step` is then undefined when none is left. The stacks are not changed.
   */
  function fit(direction, list, document, isValid) {
    const rest = [...list];
    let valid;
    while (rest.length) {
      if (!isMark(rest.at(-1))) {
        const step = rest.pop();
        return { step, rest, next: () => applyPatch(document, forth(direction, step)) };
      }
      // Steps lie under the mark, and each one leads from `was` to the document of the one below it.
      const { was } = rest.pop();
      while (rest.length && isMark(rest.at(-1))) rest.pop();
      const step = rest.pop();
      if (!step) break;
      const below = applyPatch(was, forth(direction, step));
      const next = merge(was, document, below, { prefer: "ours" }).merged;
      const there = diff(document, next).patch;
      const useful = there.length > 0 && ((valid ??= isValid(document)) === false || isValid(next));
      if (rest.length) rest.push({ was: below });
      if (!useful) continue;
      const back = diff(next, document).patch;
      return { step: { ...step, ...(direction === "undo" ? { inversePatches: there, patches: back } : { patches: there, inversePatches: back }) }, rest, next: () => next };
    }
    return { rest: [] };
  }

  return {
    depth: (direction) => stacks[direction].reduce((count, item) => count + (isMark(item) ? 0 : 1), 0),
    /** A new step of the person's own: it ends what could be redone. */
    add(step) { stacks.undo.push(step); stacks.redo.length = 0; },
    /** An edit from elsewhere changed the document that was `before`. */
    outside(before) {
      for (const list of Object.values(stacks)) if (list.length && !isMark(list.at(-1))) list.push({ was: before });
    },
    /** The step an undo or redo takes, and `take()` to move it to the other stack. Null when there is none. */
    find(direction, document, isValid) {
      const list = stacks[direction];
      if (!list.length) return null;
      const { step, rest } = fit(direction, list, document, isValid);
      return {
        entry: step,
        take() {
          stacks[direction] = rest;
          if (step) stacks[other[direction]].push(step);
        },
      };
    },
    /** Fit every step to `document`, so that no mark is left. Returns whether anything changed. */
    settle(document, isValid) {
      let changed = false;
      for (const direction of ["undo", "redo"]) {
        if (!stacks[direction].some(isMark)) continue;
        changed = true;
        const settled = [];
        let list = stacks[direction], at = document;
        while (list.length) {
          const { step, rest, next } = fit(direction, list, at, isValid);
          if (!step) break;
          settled.unshift(step);
          at = next();
          list = rest;
        }
        stacks[direction] = settled;
      }
      return changed;
    },
    all: () => stacks,
    replace(undo, redo) { stacks.undo = undo; stacks.redo = redo; },
  };
}
