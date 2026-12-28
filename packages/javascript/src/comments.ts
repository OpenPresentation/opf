// Review comments (opf#1297): the deck's `comments` list.
//
// A comment names what it is about by id: `block` (a block, a nested group or an overlay shape) or `slide`; with neither it is about
// the whole deck. `locateComments` finds each target, for a panel, a canvas marker or an export. `moveComments` keeps the list right
// after an edit: the comment of a removed block moves to its slide, the comments of a removed slide go with it.
//
// `opf/comment-target-unknown` (warning): a target no slide or block of the document has. A warning, because an older tool that
// removes a block leaves its comment behind, and the deck still draws the same.
import { isRecord, visitContentPayloads } from "./content-walk.js";
import { DEFAULT_MATCH_THRESHOLD, matchArrays } from "./diff-match.js";
import type { JsonPatchOperation } from "./generated/types/finding.js";
import type { Comment } from "./generated/types/presentation.js";

export interface LocatedComment {
  /** Position in `comments`. */
  index: number;
  comment: Comment;
  /** What the comment is about. `unknown`: it names an id no slide or block of the document has. */
  about: "deck" | "slide" | "block" | "unknown";
  /** The slide the comment is on or whose block it is about; absent for the deck and for an unknown target. */
  slideIndex?: number;
  /** JSON Pointer of the slide, block or overlay shape. */
  pointer?: string;
}

interface Place { slideIndex: number; pointer: string }

const slidesOf = (document: unknown): unknown[] => (isRecord(document) && Array.isArray(document.slides) ? document.slides : []);
const commentsOf = (document: unknown): unknown[] => (isRecord(document) && Array.isArray(document.comments) ? document.comments : []);
const idOf = (node: unknown): string | undefined => (isRecord(node) && typeof node.id === "string" && node.id !== "" ? node.id : undefined);

/** Where every slide and every block, nested group and overlay shape with an id is. The first of two equal ids counts. */
function places(document: unknown): { slides: Map<string, Place>; blocks: Map<string, Place> } {
  const slides = new Map<string, Place>(), blocks = new Map<string, Place>();
  const note = (into: Map<string, Place>, node: unknown, slideIndex: number, pointer: string): void => {
    const id = idOf(node);
    if (id !== undefined && !into.has(id)) into.set(id, { slideIndex, pointer });
  };
  for (const [slideIndex, slide] of slidesOf(document).entries()) {
    if (!isRecord(slide)) continue;
    const base = `/slides/${slideIndex}`;
    note(slides, slide, slideIndex, base);
    visitContentPayloads(slide, base, (payload, path) => note(blocks, payload, slideIndex, path));
    if (Array.isArray(slide.shapes)) for (const [index, shape] of slide.shapes.entries()) note(blocks, shape, slideIndex, `${base}/shapes/${index}`);
  }
  return { slides, blocks };
}

function locate(comment: Record<string, unknown>, found: ReturnType<typeof places>): Omit<LocatedComment, "index" | "comment"> {
  if (comment.block !== undefined) {
    const place = found.blocks.get(String(comment.block));
    return place ? { about: "block", ...place } : { about: "unknown" };
  }
  if (comment.slide !== undefined) {
    const place = found.slides.get(String(comment.slide));
    return place ? { about: "slide", ...place } : { about: "unknown" };
  }
  return { about: "deck" };
}

/** Every comment of a deck with the place it is about, in the order of `comments`. */
export function locateComments(document: unknown): LocatedComment[] {
  const comments = commentsOf(document);
  if (!comments.length) return [];
  const found = places(document);
  return comments.flatMap((comment, index) => (isRecord(comment) ? [{ index, comment: comment as unknown as Comment, ...locate(comment, found) }] : []));
}

/**
 * The patch that keeps the comments of `after` on something that exists, `before` being the deck before the edit: the comment of a
 * removed block moves to the slide the block was on, and the comments of a removed slide (its blocks' included) are removed with it.
 * A slide without an `id` gets one, since a comment names its slide by id. Empty when nothing has to change. Apply it to `after`
 * together with the edit, so that one undo takes back both. A comment whose target was unknown before the edit is left alone.
 */
export function moveComments(before: unknown, after: unknown): JsonPatchOperation[] {
  const lost = locateComments(after).filter((entry) => entry.about === "unknown");
  if (!lost.length) return [];
  const was = places(before);
  const beforeSlides = slidesOf(before), afterSlides = slidesOf(after);
  const { pairs } = matchArrays(beforeSlides, afterSlides, { threshold: DEFAULT_MATCH_THRESHOLD });
  const now = new Map(pairs.map((pair) => [pair.a, pair.b]));
  const patch: JsonPatchOperation[] = [], removed: number[] = [];
  const minted = new Map<number, string>();
  const slideId = (index: number): string => {
    const own = idOf(afterSlides[index]) ?? minted.get(index);
    if (own !== undefined) return own;
    const taken = places(after), used = new Set([...taken.slides.keys(), ...taken.blocks.keys(), ...minted.values()]);
    let number = 1;
    while (used.has(`slide-${number}`)) number += 1;
    const id = `slide-${number}`;
    minted.set(index, id);
    patch.push({ op: "add", path: `/slides/${index}/id`, value: id });
    return id;
  };
  for (const { index, comment } of lost) {
    const place = comment.block !== undefined ? was.blocks.get(comment.block) : was.slides.get(String(comment.slide));
    if (!place) continue;
    const slide = now.get(place.slideIndex);
    if (slide === undefined) { removed.push(index); continue; }
    const id = slideId(slide);
    if (comment.block !== undefined) patch.push({ op: "remove", path: `/comments/${index}/block` }, { op: "add", path: `/comments/${index}/slide`, value: id });
    else patch.push({ op: "replace", path: `/comments/${index}/slide`, value: id });
  }
  if (removed.length && removed.length === commentsOf(after).length) return [...patch, { op: "remove", path: "/comments" }];
  for (const index of removed.reverse()) patch.push({ op: "remove", path: `/comments/${index}` });
  return patch;
}

/** Comments that name both a block and a slide (an error), as pointers. */
export function doubleCommentTargets(document: unknown): string[] {
  return commentsOf(document).flatMap((comment, index) => (isRecord(comment) && comment.block !== undefined && comment.slide !== undefined ? [`/comments/${index}/slide`] : []));
}

/** Comments whose target is unknown, with the ids they could have meant: `opf/comment-target-unknown`. */
export function unknownCommentTargets(document: unknown): { pointer: string; kind: "block" | "slide"; id: string; ids: string[] }[] {
  const lost = locateComments(document).filter((entry) => entry.about === "unknown");
  if (!lost.length) return [];
  const found = places(document);
  return lost.map(({ index, comment }) => {
    const kind = comment.block !== undefined ? "block" : "slide";
    return { pointer: `/comments/${index}/${kind}`, kind, id: String(comment[kind]), ids: [...found[`${kind}s`].keys()] };
  });
}
