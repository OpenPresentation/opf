import { opfPathToJsonPointer } from "./index.js";

export const pointerOf = (target) => opfPathToJsonPointer(target.parts ?? target.path);

// The address belongs to this exact embedded deck. Compare to an adapter's
// actual targets; never walk an arbitrary path supplied by a link.
export function studioSelection(adapter, deck, params) {
  const slide = params.get("slide") ?? "0";
  const slideIndex = Number(slide);
  if (params.getAll("slide").length > 1 || params.getAll("object").length > 1 ||
      !/^(0|[1-9]\d*)$/.test(slide) || !Array.isArray(deck?.slides) || !deck.slides[slideIndex]) {
    throw Error("The Studio link has an invalid slide or selection.");
  }
  const pointer = params.get("object");
  const objects = adapter.objects(deck, slideIndex);
  const target = pointer == null ? objects[0] : objects.find(item => pointerOf(item) === pointer);
  if (!target) throw Error("The selected " + adapter.kind + " is missing from this Studio link.");
  return { slideIndex, initialObject: target.path };
}

export function studioSelectionParams(slideIndex, target) {
  return new URLSearchParams({ slide: String(slideIndex), object: pointerOf(target) });
}

// Cursor events also fire after programmatic edits, even with focus elsewhere.
export function followStudioCursor(editor, adapter, pointer) {
  const pane = editor.sourcePane?.element;
  if (!pointer || !pane?.contains(pane.ownerDocument.activeElement) ||
      editor.sourceState?.status.kind !== "valid" || editor.readSource().draft) return;
  const deck = editor.getDocument();
  const slide = /^\/slides\/(0|[1-9]\d*)(?:\/|$)/.exec(pointer);
  if (slide) {
    const index = Number(slide[1]);
    if (!deck.slides?.[index] || (index !== editor.slideIndex && !editor.setSlide(index))) return;
  }
  // A group and its child can both be editable. Prefer the closest enclosing
  // object, independent of traversal order and dots in custom record IDs.
  let best;
  let length = -1;
  for (const target of adapter.objects(deck, editor.slideIndex)) {
    const path = pointerOf(target);
    if (path.length > length && (pointer === path || pointer.startsWith(path + "/"))) {
      best = target;
      length = path.length;
    }
  }
  return best;
}

export function revealStudioObject(pane, target, focus = false) {
  const range = pane.revealPath(pointerOf(target), { flash: true });
  // Leave a caret, never a selection that could overwrite the whole object.
  if (range && focus) pane.revealPath({ from: range.from }, { focus: true, select: true });
  return range;
}

export function focusStudioError(editor) {
  const pane = editor.sourcePane;
  const problems = pane.getProblems();
  const index = problems.findIndex((problem) => problem.severity === "error");
  if (index >= 0 && pane.showProblem(index)) return problems[index].message;
  editor.focus("source");
}
