// CE-10: the one place that decides whether a part of the deck may be edited. The host's rule answers for one part; `refusal` finds the
// parts an edit changes by comparing the document before and after it, so no control, shortcut or pasted source can go around the rule.
// It keeps honest people from changing what they should not; whoever stores the deck must still check what it receives.
import { formatPointer, jsonEqual, parsePointer } from "@openpresentation/opf/patch";
import { followedById, movedIds } from "./id-lists.js";

const DEFAULT_REASON = "You can't edit this part of the deck.";
const isContainer = (value) => value !== null && typeof value === "object";
const isObject = (value) => isContainer(value) && !Array.isArray(value);

/** `canEdit(path, { document, slide, slideIndex, block })` returns true, false, or the reason (a string) why not. */
export function createEditRule(canEdit) {
  if (canEdit === undefined || canEdit === null) return { active: false, allows: () => ({ allowed: true }), refusal: () => null };
  if (typeof canEdit !== "function") throw new TypeError("canEdit must be a function.");

  const allows = (document, path) => {
    const tokens = parsePointer(path);
    let slide, slideIndex, block, value = document;
    tokens.forEach((token, at) => {
      value = isContainer(value) ? value[token] : undefined;
      if (at === 1 && tokens[0] === "slides" && isObject(value)) { slide = value; slideIndex = Number(token); }
      if (at > 1 && tokens[0] === "slides" && tokens[at - 1] === "blocks" && isObject(value)) block = value;
    });
    const answer = canEdit(path, { document, slide, slideIndex, block });
    if (answer === true) return { allowed: true };
    return { allowed: false, reason: typeof answer === "string" && answer ? answer : DEFAULT_REASON };
  };

  const refusal = (before, after) => {
    let refused = null;
    // False once a part is refused, which ends the walk.
    const ask = (document, tokens) => {
      const path = formatPointer(tokens), answer = allows(document, path);
      if (!answer.allowed) refused = { path, reason: answer.reason };
      return answer.allowed;
    };
    // Removing a part removes everything in it, so each part in it is asked about as well.
    const askAll = (document, tokens, value) =>
      ask(document, tokens) && (!isContainer(value) || Object.entries(value).every(([key, entry]) => !isContainer(entry) || askAll(document, [...tokens, key], entry)));

    const compare = (a, b, tokens) => {
      if (a === b || jsonEqual(a, b)) return true;
      if (isObject(a) && isObject(b)) {
        return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => {
          const next = [...tokens, key];
          if (!Object.hasOwn(a, key)) return key === "id" || ask(after, next); // Giving a part its first id changes nothing a person sees.
          if (!Object.hasOwn(b, key)) return askAll(before, next, a[key]);
          return compare(a[key], b[key], next);
        });
      }
      if (Array.isArray(a) && Array.isArray(b)) {
        if (followedById(a) && followedById(b)) {
          const places = new Map(b.map((entry, index) => [entry.id, index])), known = new Set(a.map((entry) => entry.id));
          const moved = movedIds(a.map((entry) => entry.id), b.map((entry) => entry.id));
          const listChanged = moved.size > 0 || b.some((entry) => !known.has(entry.id)) || a.some((entry) => !places.has(entry.id));
          return (!listChanged || ask(before, tokens)) && a.every((entry, index) => {
            const next = [...tokens, String(index)];
            if (!places.has(entry.id)) return askAll(before, next, entry);
            return (!moved.has(entry.id) || ask(before, next)) && compare(entry, b[places.get(entry.id)], next);
          });
        }
        if (a.length === b.length) return a.every((entry, index) => compare(entry, b[index], [...tokens, String(index)]));
        return askAll(before, tokens, a);
      }
      return isContainer(a) ? askAll(before, tokens, a) : ask(before, tokens);
    };
    compare(before, after, []);
    return refused;
  };
  return { active: true, allows, refusal };
}
