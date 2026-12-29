// A text as readers see it: a filled deck keeps "Offer for {{client}}" in its file and shows "Offer for Globex". A template keeps its blanks.
import { deckNames } from "@openpresentation/opf";

export function shownText(presentation, text) {
  if (typeof text !== "string" || !text.includes("{{") || presentation?.template === true) return text;
  return deckNames({ ...presentation, name: text }).name ?? text;
}
